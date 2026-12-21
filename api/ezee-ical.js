// POST /api/ezee-ical   Authorization: Bearer <Firebase ID token>
//   body { propertyId }  -> { readAt, linked, units: { <unitId>: { periods: [{ start, end }], shared?, error? } } }
//   body { test: <url> } -> { periods: [{ start, end }] }   (Edit unit's Test link, before the link is saved)
// 21 Dec 2026: Next move-in / move-out on the Units tab from each unit's eZee iCal link (Room Type > iCal Feed URL).
// eZee's link only lists periods the room type can't be sold ("Not available", dates only: no booking number, guest,
// room or source; the event UID changes on every read), and it sends no CORS header, so the browser can't read it:
// this function reads it with the service account's access to units/{id}/private/ical and returns dates only.
// The link itself never goes back to the browser. A link saved on two or more units is a room type with several
// rooms, which can't say which room is booked: those units get `shared: true` and no periods.
import { HttpError, adminKey, googleToken, caller, getDoc, query, eq } from './push.js';
import { can } from '../src/lib/access.js';

// Who may see the dates (same people who see bookings on the Units tab) and who may test a link (same people the
// rules let save it: units/{id}/private/ical is under the finOrDir() private-part rule)
const READ_PERMS = ['bookings.view', 'bookings.edit', 'ezeeUpload.view', 'ezeeUpload.edit', 'portfolio.edit'];
const TEST_PERMS = ['ezeeUpload.edit', 'expenses.edit', 'monthEnd.edit', 'invoices.edit', 'offlinePayments.edit'];
const TTL = 5 * 60 * 1000;   // one read of each link per 5 minutes per server instance
const cache = new Map();     // url -> { at, periods }

// Only eZee's and Shortstay's own https links: this function must not fetch anything else for whoever calls it.
// 21 Dec 2026: also Shortstay (https://shortstay.com.my/ical/?ical=…), same iCal format.
export function ezeeUrl(raw) {
  let u; try { u = new URL(String(raw || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.port) return null;
  const ezee = /(^|\.)ipms247\.com$/i.test(u.hostname) && u.pathname.endsWith('/ical.php');
  const shortstay = /^(www\.)?shortstay\.com\.my$/i.test(u.hostname) && /^\/ical\/?$/.test(u.pathname) && !!u.searchParams.get('ical');
  return ezee || shortstay ? u.toString() : null;
}

// YYYYMMDD or YYYYMMDDTHHMMSSZ -> YYYY-MM-DD
const isoDay = v => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(v || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

// The VEVENTs of an .ics file as { start, end } (end = the day the room is free again), merged where they touch or
// overlap, sorted. Folded lines (RFC 5545: a line starting with a space continues the one before) are unfolded first.
export function parseIcs(text) {
  const lines = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out = []; let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') { if (ev?.start && ev.end && ev.end > ev.start) out.push(ev); ev = null; }
    else if (ev) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const name = line.slice(0, i).split(';')[0].toUpperCase(), value = line.slice(i + 1).trim();
      if (name === 'DTSTART') ev.start = isoDay(value);
      else if (name === 'DTEND') ev.end = isoDay(value);
    }
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  const merged = [];
  for (const p of out) {
    const last = merged[merged.length - 1];
    if (last && p.start <= last.end) { if (p.end > last.end) last.end = p.end; } else merged.push({ start: p.start, end: p.end });
  }
  return merged;
}

async function readLink(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.periods;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'text/calendar', 'User-Agent': 'Mozilla/5.0 (Widebed PMS calendar check)' } });
    const text = await r.text();
    if (!r.ok || !/BEGIN:VCALENDAR/.test(text)) throw new Error(r.ok ? 'not a calendar' : `the calendar answered ${r.status}`);
    const periods = parseIcs(text);
    cache.set(url, { at: Date.now(), periods });
    return periods;
  } finally { clearTimeout(timer); }
}

// At most `n` at a time, so a property with many units doesn't open 100 connections to eZee at once
async function eachLimited(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const x = items[i++]; await fn(x); } }));
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const uid = await caller(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const key = adminKey(), tok = await googleToken(key);
    const rec = await getDoc(key, tok, `users/${uid}`);
    if (!rec || rec.active === false || !rec.role) throw new HttpError(403, 'Not allowed.');
    const me = { role: rec.role, perms: rec.perms };

    if (body.test !== undefined) {
      if (!TEST_PERMS.some(p => can(me, p))) throw new HttpError(403, 'Only Directors and Accounting can link calendars.');
      const url = ezeeUrl(body.test);
      if (!url) throw new HttpError(400, 'Paste an iCal link from eZee (https://live.ipms247.com/…ical.php?…) or Shortstay (https://shortstay.com.my/ical/?ical=…).');
      try { cache.delete(url); res.status(200).json({ periods: await readLink(url) }); }
      catch (e) { throw new HttpError(502, `The calendar link could not be read (${e.name === 'AbortError' ? 'no answer in 10 seconds' : e.message}).`); }
      return;
    }

    const pid = String(body.propertyId || '');
    if (!pid) throw new HttpError(400, 'Choose the property.');
    if (!READ_PERMS.some(p => can(me, p))) throw new HttpError(403, 'Not allowed.');
    if (rec.role === 'branchDirector' && !(rec.properties || []).includes(pid)) throw new HttpError(403, 'Not one of your properties.');

    const units = (await query(key, tok, 'units', [eq('propertyId', pid)])).filter(u => u.active !== false);
    const links = {};
    await eachLimited(units, 10, async u => { const p = await getDoc(key, tok, `units/${u.id}/private/ical`); const url = ezeeUrl(p?.url); if (url) links[u.id] = url; });
    const usedBy = {};
    for (const [id, url] of Object.entries(links)) (usedBy[url] = usedBy[url] || []).push(id);

    // 21 Dec 2026: `site` says whose calendar it is (eZee / Shortstay); the link itself never goes back
    const siteOf = url => (/shortstay\.com\.my$/i.test(new URL(url).hostname) ? 'Shortstay' : 'eZee');
    const out = {};
    await eachLimited(Object.entries(links), 8, async ([id, url]) => {
      const site = siteOf(url);
      if (usedBy[url].length > 1) { out[id] = { periods: [], shared: true, site }; return; }
      try { out[id] = { periods: await readLink(url), site }; }
      catch (e) { out[id] = { periods: [], site, error: e.name === 'AbortError' ? 'the calendar did not answer' : e.message }; }
    });
    res.status(200).json({ readAt: new Date().toISOString(), linked: Object.keys(links).length, units: out });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not read the calendar links.' });
  }
}
