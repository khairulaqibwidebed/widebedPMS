// GET-like POST /api/checkouts   Authorization: Bearer <Firebase ID token>   body { date: 'YYYY-MM-DD' }
// 10 Dec 2026 (Khairul): the units checking out on a day ('checkout') and the units with a guest arriving the next day
// ('makeup', a touch-up), for Housekeeping > Today and My Cleaning Tasks.
// Housekeepers cannot read bookings (they hold money figures and the rules cannot hide single fields), so this
// reads them with the service account and returns only unit, property, kind of job and its status.
import { HttpError, adminKey, googleToken, caller, getDoc, query, listAll, eq } from './push.js';

const ALLOWED = ['director', 'branchDirector', 'operations', 'housekeeping'];
const live = b => b.status !== 'cancelled' && b.supersededBy !== 'split rows';
const unitKey = b => `${b.propertyId}|${b.unitId || b.unitCode || ''}`;

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only.');
    const uid = await caller(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const date = String(body.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Choose the day.');
    const key = adminKey(), tok = await googleToken(key);
    const me = await getDoc(key, tok, `users/${uid}`);
    // 28 Dec 2026: also anyone ticked for Housekeeping (their own list, else their role's saved list on the Roles page)
    let ticked = false;
    if (me && me.role && !ALLOWED.includes(me.role)) ticked = (me.perms || (await getDoc(key, tok, `roles/${me.role}`))?.perms || []).includes('housekeeping.view');
    if (!me || me.active === false || !(ALLOWED.includes(me.role) || ticked)) throw new HttpError(403, 'Not allowed.');
    const mine = me.role === 'director' ? null : new Set(me.properties || []);

    const next = new Date(Date.parse(date + 'T00:00:00Z') + 86400e3).toISOString().slice(0, 10);
    const read = (col, field, day = date) => query(key, tok, col, [eq(field, day)]);
    const [ezeeOut, offOut, ezeeNext, offNext, props, jobs] = await Promise.all([
      read('bookings', 'departure'), read('offlineBookings', 'departure'), read('bookings', 'arrival', next), read('offlineBookings', 'arrival', next),
      listAll(key, tok, 'properties'), read('cleaningRequests', 'date')
    ]);
    const names = Object.fromEntries(props.map(p => [p.id, p.name || p.code || p.id]));
    const jobOf = Object.fromEntries(jobs.filter(j => ['checkout', 'makeup'].includes(j.slotId) && !['cancelled', 'rejected'].includes(j.status)).map(j => [`${j.slotId}|${unitKey(j)}`, j]));

    const rows = new Map();   // one per unit, even when eZee and an offline booking both end today
    // Check-outs first, so a unit that also has a guest arriving tomorrow shows once, as a check-out
    for (const [list, source, kind] of [[ezeeOut, 'eZee', 'checkout'], [offOut, 'Offline', 'checkout'], [ezeeNext, 'eZee', 'makeup'], [offNext, 'Offline', 'makeup']]) {
      for (const b of list.filter(live)) {
        const k = unitKey(b);
        if (!b.propertyId || rows.has(k) || (mine && !mine.has(b.propertyId))) continue;
        const job = jobOf[`${kind}|${k}`];
        rows.set(k, { propertyId: b.propertyId, propertyName: names[b.propertyId] || '', unitId: b.unitId || '', unitCode: b.unitCode || '(no unit)', source, kind,
          status: job?.status || '', assignedName: job?.assignedName || '' });
      }
    }
    const checkouts = [...rows.values()].sort((a, b) => a.propertyName.localeCompare(b.propertyName) || a.unitCode.localeCompare(b.unitCode, undefined, { numeric: true }));
    res.status(200).json({ checkouts });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not load the check-outs.' });
  }
}
