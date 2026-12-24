// POST /api/property-map   Authorization: Bearer <Firebase ID token>   body { fresh?: true }
// Every active property for the map on Portfolio > Properties: name, area, location, number of units, number vacant today.
// Only for staff who can open Properties (the 'portfolio.view' tick), the same test as the page itself.
// Some of them cannot read every booking (they hold prices and guests, and the rules cannot hide single fields), so this counts
// them with the service account, like api/checkouts.js, and returns the counts only. Never add names, dates or money here.
//
// The answer is kept 30 minutes in serverCache/propertyMap (only the server reads or writes it: no rule opens it), so
// many people opening the map do not read every booking again. "fresh" (the Refresh button) works after 1 minute.
// Vercel variables: FIREBASE_ADMIN_JSON and FIREBASE_API_KEY, both already set.
import { HttpError, adminKey, googleToken, caller, getDoc } from './push.js';
import { occupiedUnitIds } from '../src/lib/occupied.js';
import { can, DIRECTOR_ROLES } from '../src/lib/access.js';

const KEEP_MS = 30 * 60000, FRESH_MS = 60000, PAGE = 1000, CACHE = 'serverCache/propertyMap';
const base = key => `https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents`;
// Vercel runs on UTC: "today" is Malaysia's date
const todayKL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());

// push.js's own reader leaves out decimals and grouped fields, which a location needs
const val = v => 'doubleValue' in v ? v.doubleValue : 'integerValue' in v ? Number(v.integerValue) : 'mapValue' in v ? fieldsOf(v.mapValue.fields)
  : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : null;
const fieldsOf = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, val(v)]));

// Every record, page by page. push.js query() stops at 500 without saying so, which would show occupied units as vacant.
// from = { field, value }: only records where the field is that value or later.
async function readAll(key, tok, collectionId, fields, from = null) {
  const out = []; let after = null;
  const order = from ? [from.field, '__name__'] : ['__name__'];
  for (;;) {
    const structuredQuery = { from: [{ collectionId }], select: { fields: fields.map(fieldPath => ({ fieldPath })) },
      orderBy: order.map(fieldPath => ({ field: { fieldPath }, direction: 'ASCENDING' })), limit: PAGE };
    if (from) structuredQuery.where = { fieldFilter: { field: { fieldPath: from.field }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: from.value } } };
    if (after) structuredQuery.startAt = { values: after, before: false };
    const r = await fetch(`${base(key)}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery }) });
    if (!r.ok) throw new HttpError(502, r.status === 429 ? 'The daily database limit is used up. Try again later.' : `Firestore refused (${r.status}).`);
    const docs = (await r.json()).filter(x => x.document).map(x => x.document);
    for (const d of docs) out.push({ id: d.name.split('/').pop(), ...fieldsOf(d.fields) });
    if (docs.length < PAGE) return out;
    const last = docs[docs.length - 1];
    after = [...(from ? [last.fields[from.field]] : []), { referenceValue: last.name }];
  }
}

// Only what the map may show. Anything not listed here never leaves the server.
export function mapRows(properties, units, bookings, today) {
  const busy = occupiedUnitIds(bookings, today), count = {};
  for (const u of units) {
    if (u.active === false || !u.propertyId) continue;
    const c = count[u.propertyId] ||= { units: 0, vacant: 0 };
    c.units++; if (!busy.has(u.id)) c.vacant++;
  }
  return properties.filter(p => p.active !== false).map(p => {
    const l = p.location, ok = l && Number.isFinite(l.lat) && Number.isFinite(l.lng);
    return { id: p.id, name: p.name || p.id, code: p.code || '', area: [...new Set([p.info?.city, p.state || p.info?.state])].filter(Boolean).join(' · '),
      location: ok ? { lat: l.lat, lng: l.lng, approx: l.approx === true } : null, ...(count[p.id] || { units: 0, vacant: 0 }) };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// The person's own ticks, else their role's list from the Roles page, else the role's preset (as api/_audience.js)
async function canOpenProperties(key, tok, me) {
  let perms = Array.isArray(me.perms) ? me.perms : null;
  if (!perms && !DIRECTOR_ROLES.includes(me.role)) {
    const role = await getDoc(key, tok, `roles/${encodeURIComponent(me.role)}`);
    if (Array.isArray(role?.perms)) perms = role.perms;
  }
  return can({ role: me.role, perms }, 'portfolio.view');
}

async function saveCache(key, tok, data) {
  await fetch(`${base(key)}/${CACHE}`, { method: 'PATCH', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(data) } } }) });
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const uid = await caller(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const key = adminKey(), tok = await googleToken(key);
    const me = await getDoc(key, tok, `users/${uid}`);
    // Active staff who can open Properties, never the AI Agent
    if (!me || me.active === false || !me.role || me.role === 'ai' || !(await canOpenProperties(key, tok, me))) throw new HttpError(403, 'Not allowed.');

    const today = todayKL();
    let data = null;
    try { data = JSON.parse((await getDoc(key, tok, CACHE))?.json || 'null'); } catch { /* read again below */ }
    const age = data ? Date.now() - data.at : Infinity;
    if (!data || data.day !== today || age > (body.fresh === true ? FRESH_MS : KEEP_MS)) {
      const from = { field: 'departure', value: today }, stay = ['unitId', 'status', 'removedByHand', 'arrival', 'departure'];
      const [properties, units, ezee, offline] = await Promise.all([
        readAll(key, tok, 'properties', ['name', 'code', 'state', 'info.city', 'info.state', 'active', 'location']),
        readAll(key, tok, 'units', ['propertyId', 'active']),
        readAll(key, tok, 'bookings', stay, from), readAll(key, tok, 'offlineBookings', stay, from)]);
      data = { day: today, at: Date.now(), properties: mapRows(properties, units, [...ezee, ...offline], today) };
      await saveCache(key, tok, data).catch(e => console.warn('[property-map] not cached:', e.message));
    }
    res.status(200).json({ countedAt: data.at, properties: data.properties });
  } catch (e) {
    if (!e.status) console.error('[property-map]', e);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not load the property map.' });
  }
}
