// 21 Dec 2026: Next move-in / move-out from each unit's eZee iCal link (api/ezee-ical.js reads the links).
// eZee's link only gives "Not available" periods (dates, nothing else), so which booking a date belongs to comes from
// matching it to the eZee upload and offline bookings the Units tab already reads.
// The link is kept in units/{id}/private/ical { url, updatedAt, updatedBy }. The rules' private-part catch-all lets
// Directors and Accounting (finOrDir) read and write it; nobody else sees it.
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';
import { can } from '@/lib/access.js';

// Same people the rules let read and save the link
export const canLinkEzee = me => ['ezeeUpload.edit', 'expenses.edit', 'monthEnd.edit', 'invoices.edit', 'offlinePayments.edit'].some(p => can(me, p));

async function post(body, what) {
  const token = await auth.currentUser.getIdToken();
  const r = await fetch('/api/ezee-ical', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Could not ${what}.`);
  return j;
}
// { readAt, linked, units: { unitId: { periods, shared?, error? } } }
export const loadEzeeCalendars = propertyId => post({ propertyId }, 'read the eZee calendars');
// [{ start, end }]
export const testEzeeLink = url => post({ test: url }, 'read the eZee link').then(j => j.periods || []);

// 21 Dec 2026: eZee's iCal Feed URL, or Shortstay's (https://shortstay.com.my/ical/?ical=…)
export const looksLikeEzeeLink = v => /^https:\/\/([a-z0-9-]+\.)*ipms247\.com\/.*ical\.php\?/i.test(String(v || '').trim())
  || /^https:\/\/(www\.)?shortstay\.com\.my\/ical\/?\?(.*&)?ical=\w/i.test(String(v || '').trim());

export async function loadEzeeLink(unitId) {
  const s = await getDoc(doc(db, 'units', unitId, 'private', 'ical'));
  return s.exists() ? s.data().url || '' : '';
}
// Saved on its own after the unit (the audit line says linked / changed / removed, never the link: it works like a password)
export async function saveEzeeLink(me, { unitId, propertyId, url, old, reason }) {
  const b = writeBatch(db);
  b.set(doc(db, 'units', unitId, 'private', 'ical'), { url: url || '', updatedAt: serverTimestamp(), updatedBy: me.user.uid });
  const word = !url ? 'removed' : old ? 'changed' : 'linked';
  audit(b, me, { action: 'unit.update', entity: `units/${unitId}`, propertyId, changes: [{ field: 'Calendar link (iCal)', old: old ? 'linked' : null, new: word }], reason });
  await b.commit();
}

// ---- matching ----
// list = the unit's live bookings (eZee upload + offline, as the Units tab reads them), periods = from the link.
// Returns { now, next, nowFrom, nextFrom } where now/next are bookings (real, or made from a period: kind 'ical') and
// *From is how the date was found: 'offline' | 'ezee' (upload and link agree) | 'changed' (link's dates differ from
// the upload's) | 'icalOnly' (booked in eZee, not uploaded yet) | 'upload' (no link on this unit).
export function movesFor(list, periods, today) {
  const isOff = b => !b.reservationNo;
  const sorted = [...list].sort((a, b) => a.arrival.localeCompare(b.arrival));
  // Offline stays are ours: they keep their own dates, and if they are also blocked in eZee they fill that part of
  // the period. eZee upload rows only count where the link still shows the unit booked (else cancelled or moved).
  const segs = periods.flatMap(p => split(p, sorted));
  for (const b of sorted.filter(isOff)) if (!segs.some(s => s.b.id === b.id && s.b.kind === b.kind)) segs.push({ b, from: 'offline' });
  for (const s of segs) if (isOff(s.b) && s.b.kind !== 'ical') { s.from = 'offline'; s.b = list.find(x => x.id === s.b.id && x.kind === s.b.kind) || s.b; }
  segs.sort((a, b) => a.b.arrival.localeCompare(b.b.arrival));
  const cur = segs.filter(s => s.b.arrival <= today && today < s.b.departure).sort((a, b) => b.b.departure.localeCompare(a.b.departure))[0] || null;
  const nxt = segs.find(s => s.b.arrival > today) || null;
  return { now: cur?.b || null, nowFrom: cur?.from || '', next: nxt?.b || null, nextFrom: nxt?.from || '' };
}

// One "Not available" period cut into the bookings it holds. eZee joins back-to-back stays into one period, so the
// upload's bookings inside it say where one guest leaves and the next arrives. An uploaded stay that sticks out of
// the period was shortened in eZee: the link's date wins ('changed'). A part of the period with no uploaded booking
// is booked in eZee but not uploaded yet ('icalOnly'): a new booking, or a stay extended since the upload, which the
// link can't tell apart. `upload` keeps the upload's own dates for the panel.
export function split(p, ez) {
  const out = [], gap = (a, d) => out.push({ b: { kind: 'ical', arrival: a, departure: d, bookingSource: 'eZee' }, from: 'icalOnly' });
  let cursor = p.start;
  for (const b of ez.filter(x => x.arrival < p.end && x.departure > p.start)) {
    const a = b.arrival > cursor ? b.arrival : cursor, d = b.departure < p.end ? b.departure : p.end;
    if (d <= a) continue;   // inside a stay already placed (a duplicate row)
    if (a > cursor) gap(cursor, a);
    out.push({ b: { ...b, arrival: a, departure: d, upload: { arrival: b.arrival, departure: b.departure } },
      from: a === b.arrival && d === b.departure ? 'ezee' : 'changed' });
    cursor = d;
  }
  if (cursor < p.end) gap(cursor, p.end);
  return out;
}

// What the Units tab shows under a move date
export const FROM_LABEL = { offline: 'Offline', ezee: 'eZee', changed: 'eZee · dates changed', icalOnly: 'Booked · not uploaded', upload: 'eZee upload' };
