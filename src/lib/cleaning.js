// lib/cleaning.js (30 Nov 2026, Khairul): Housekeeping. Operations > Housekeeping (roster, requests, points, settings)
// and the housekeepers' own page (My Cleaning Tasks).
// 2 Dec 2026: tenants ask for a cleaning on the tenant portal (PMS-Assist, OwnerPortal api/_cleaning.js), not on links any more.
// The old cleaning links (/clean/<token>, cleaningLinks) were removed; their old requests stay.
//
// Who: Directors, Branch Directors and Operations run it (canHousekeeping, a fixed list like Aircon, not a tick).
// Housekeepers (role 'housekeeping') see the roster and their own tasks, and mark them done.
//
// Data (rules Draft 1.36, KEEP IN STEP WITH firebase/firestore.rules "Housekeeping"):
//   config/housekeeping       { slots [{ id, label, time }], days [ISO weekday 1..7], noticeDays, aheadDays,
//                               types [{ id, label, points }], placeMap { attendancePlaceName: propertyId }, note, updatedBy, updatedByName, updatedAt }
//   housekeepingRoster/{YYYY-MM-DD}  { date, entries [{ uid, name, propertyId, propertyName, shift, units }], updatedBy, updatedByName, updatedAt }
//     units (1 Dec 2026): unit ids of that property the person is assigned to; empty = the whole property
//                               shift = 'full' or a slot id. Who is planned where; the clock-in (attendance) shows where they really were.
//   hkCapacity/{propertyId}   (2 Dec 2026) how many cleanings one session takes: { mode 'hard' | 'soft', hard, offset,
//                               days { 'YYYY-MM-DD': { mode, hard, offset } } (that day only), updatedBy, updatedByName, updatedAt }
//                               KEEP IN STEP WITH capOf / slotCap in OwnerPortal api/_cleaning.js.
//   cleaningRequests/{id}     { linkId, source 'link' (old) | 'staff' | 'portal', status, propertyId, propertyName, unitId, unitCode, tenantName, phone, bookingRef,
//                               date, slotId, slotLabel, slotTime, typeId, typeLabel, points, notes, payMethod 'cash' | 'qr' | 'bank' (bank transfer, 7 Dec 2026), amount, offlinePaymentId,
//                               assignedUid, assignedName, assignedBy, assignedByName, assignedAt,
//                               rejectReason, closedBy, closedByName, closedAt, doneBy, doneByName, doneAt, doneNote,
//                               createdBy, createdByName, createdAt, updatedBy, updatedByName, updatedAt }
//     Portal requests: linkId 'bk_<bookingId>', source 'portal'. QR or bank transfer is paid only after a housekeeper is assigned (offlinePaymentId set by the portal server).
//   status: pending (waiting for Operations) -> assigned (a housekeeper picked) -> done (housekeeper or Operations).
//           pending/assigned -> rejected (with a reason) or cancelled. A tenant changing the day puts it back to pending.
// Points: a request carries its type's points (fixed when it is made or assigned); the housekeeper earns them when it is done.
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, query, where, documentId, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';
import { myDay } from '@/lib/maintenance.js';
import { notifyUser, notifyGroup } from '@/services/notificationService.js';
import { MY_TASKS_PATH } from '@/lib/cleaning-access.js';

// 9 Dec 2026 (Khairul): housekeeping notifications. Best effort: never blocks or undoes a save.
const quietly = p => p.catch(e => console.warn('Notification not sent:', e));
const shortDay = d => { const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${+d.slice(8, 10)} ${M[+d.slice(5, 7) - 1]}` : d || ''; };
// One person's duty that day, as text ("Cove Suites (Morning), Robertson (Full day)"), to compare and show
const dutyText = (entries, uid) => entries.filter(e => e.uid === uid)
  .map(e => `${e.propertyName || 'a property'} (${e.shift === 'full' || !e.shift ? 'Full day' : e.shift}${e.units?.length ? ', ' + e.units.length + ' unit' + (e.units.length > 1 ? 's' : '') : ''})`).sort().join(', ');
// Who's duty changed between two lists of entries: [{ uid, before, after }]
function dutyChanges(oldList, newList) {
  const uids = [...new Set([...oldList, ...newList].map(e => e.uid))];
  return uids.map(uid => ({ uid, before: dutyText(oldList, uid), after: dutyText(newList, uid) })).filter(x => x.before !== x.after);
}

export { HK_PATH, CR_PATH, MY_TASKS_PATH, canHousekeeping, isHousekeeper } from '@/lib/cleaning-access.js';
export { myDay };

export const DEFAULT_HK_CFG = Object.freeze({
  slots: [{ id: 'am', label: 'AM', time: '9:00 AM to 1:00 PM' }, { id: 'pm', label: 'PM', time: '2:00 PM to 6:00 PM' }],
  types: [{ id: 'standard', label: 'Standard cleaning', points: 10, price: 0 }],
  days: [1, 2, 3, 4, 5, 6], noticeDays: 1, aheadDays: 14, placeMap: {}, note: ''
});
// ---------- Price (2 Dec 2026) ----------
// Standard cleaning is the base: the branch's price for the unit type (Settings > Branch Management, e.g. RM100, RM150 for
// 3+ bedrooms). Every other type adds its own price to it (a minus number takes it off). Never below RM0.
// KEEP IN STEP with OwnerPortal api/_cleaning.js (BASE_TYPE, typeAdd, priceWith, withBase).
export const BASE_TYPE = 'standard';
const r2 = n => Math.round(n * 100) / 100;
export const typeAdd = t => (!t || t.id === BASE_TYPE ? 0 : r2(Number(t.price) || 0));
export const priceWith = (base, t) => (base == null || !Number.isFinite(Number(base)) ? null : Math.max(0, r2(Number(base) + typeAdd(t))));
// "+RM50.00" / "-RM20.00" / "Base price"
export const addText = t => (!t || t.id === BASE_TYPE ? 'Base price' : (typeAdd(t) < 0 ? '-' : '+') + 'RM' + Math.abs(typeAdd(t)).toFixed(2));
// Standard cleaning always there and first
export const withBase = types => {
  const list = (types || []).filter(t => t && t.id !== BASE_TYPE);
  const base = (types || []).find(t => t && t.id === BASE_TYPE);
  return [{ id: BASE_TYPE, label: 'Standard cleaning', points: Number.isInteger(base?.points) ? base.points : 10, price: 0 }, ...list];
};
export const STATUS = {
  pending: { label: 'Waiting for review', short: 'Pending', color: 'amber' },
  assigned: { label: 'Assigned', short: 'Assigned', color: 'blue' },
  done: { label: 'Done', short: 'Done', color: 'green' },
  rejected: { label: 'Rejected', short: 'Rejected', color: 'red' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', color: 'grey' }
};
export const OPEN = ['pending', 'assigned'];
export const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- Dates ('YYYY-MM-DD', Malaysia) ----------
export const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
export const isoDow = ymd => { const d = new Date(ymd + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };
export const mondayOf = ymd => addDays(ymd, 1 - isoDow(ymd));
export const weekOf = monday => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
// "Tue 2 Dec"
export const dayLabel = ymd => (ymd ? `${DAY_SHORT[isoDow(ymd)]} ${+ymd.slice(8, 10)} ${MON[+ymd.slice(5, 7) - 1]}` : '');
// "1 Dec to 7 Dec 2026"
export const weekLabel = monday => { const s = addDays(monday, 6); return `${+monday.slice(8, 10)} ${MON[+monday.slice(5, 7) - 1]} to ${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`; };

// ---------- Settings ----------
const slug = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
export async function loadHkConfig() {
  const s = await getDoc(doc(db, 'config', 'housekeeping')).catch(() => null);
  const c = s?.exists() ? s.data() : {};
  return {
    slots: Array.isArray(c.slots) && c.slots.length ? c.slots : DEFAULT_HK_CFG.slots.map(x => ({ ...x })),
    types: withBase(Array.isArray(c.types) ? c.types : []),
    days: Array.isArray(c.days) && c.days.length ? c.days : [...DEFAULT_HK_CFG.days],
    noticeDays: Number.isInteger(c.noticeDays) ? c.noticeDays : DEFAULT_HK_CFG.noticeDays,
    aheadDays: Number.isInteger(c.aheadDays) ? c.aheadDays : DEFAULT_HK_CFG.aheadDays,
    placeMap: c.placeMap && typeof c.placeMap === 'object' ? c.placeMap : {},
    note: typeof c.note === 'string' ? c.note : '',
    updatedByName: c.updatedByName || ''
  };
}
// Tidy and check before saving (throws a message Operations can read)
export function cleanHkConfig(c) {
  const ids = new Set();
  const slots = (c.slots || []).map(s => {
    const label = String(s.label || '').trim().slice(0, 40);
    if (!label) throw new Error('Give every time slot a name, e.g. AM.');
    let id = s.id || slug(label) || 'slot';
    while (ids.has(id) || id === 'full') id += 'x';
    ids.add(id);
    return { id, label, time: String(s.time || '').trim().slice(0, 60) };
  });
  if (!slots.length) throw new Error('Keep at least one time slot.');
  if (slots.length > 10) throw new Error('10 time slots at most.');
  const tids = new Set();
  // Standard cleaning (the base) is locked: always first, same name, no price of its own (2 Dec 2026)
  const types = withBase(c.types).map(t => {
    const base = t.id === BASE_TYPE;
    const label = base ? 'Standard cleaning' : String(t.label || '').trim().slice(0, 60);
    if (!label) throw new Error('Give every cleaning type a name.');
    const points = Number(t.points);
    if (!Number.isInteger(points) || points < 0 || points > 1000) throw new Error(`Points for "${label}" must be a whole number from 0 to 1000.`);
    const price = base ? 0 : t.price === '' || t.price == null ? 0 : Number(t.price);
    if (!Number.isFinite(price) || price < -1000 || price > 1000) throw new Error(`Price for "${label}" must be from -1000 to 1000 (RM, added to the base).`);
    let id = base ? BASE_TYPE : (t.id && t.id !== BASE_TYPE ? t.id : slug(label) || 'type');
    while (!base && (tids.has(id) || id === BASE_TYPE)) id += 'x';
    tids.add(id);
    return { id, label, points, price: r2(price) };
  });
  if (!types.length) throw new Error('Keep at least one cleaning type.');
  if (types.length > 10) throw new Error('10 cleaning types at most.');
  const days = [...new Set((c.days || []).map(Number))].filter(d => d >= 1 && d <= 7).sort();
  if (!days.length) throw new Error('Tick at least one day of the week tenants can pick.');
  const noticeDays = Number(c.noticeDays), aheadDays = Number(c.aheadDays);
  if (!Number.isInteger(noticeDays) || noticeDays < 0 || noticeDays > 14) throw new Error('Days of notice must be 0 to 14.');
  if (!Number.isInteger(aheadDays) || aheadDays < 1 || aheadDays > 60) throw new Error('How far ahead must be 1 to 60 days.');
  if (aheadDays < noticeDays) throw new Error('How far ahead must be at least the days of notice.');
  const placeMap = Object.fromEntries(Object.entries(c.placeMap || {}).filter(([k, v]) => k && v).slice(0, 60).map(([k, v]) => [String(k).slice(0, 60), String(v)]));
  return { slots, types, days, noticeDays, aheadDays, placeMap, note: String(c.note || '').trim().slice(0, 500) };
}
export async function saveHkConfig(c, me) {
  const data = { ...cleanHkConfig(c), updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp() };
  const b = writeBatch(db);
  b.set(doc(db, 'config', 'housekeeping'), data);
  audit(b, me, { action: 'housekeeping.settings', entity: 'config/housekeeping',
    changes: [{ field: 'time slots', to: data.slots.map(s => s.label).join(', ') }, { field: 'cleaning types', to: data.types.map(t => `${t.label} (${addText(t)}, ${t.points} pts)`).join(', ') },
      { field: 'days', to: data.days.map(d => DAY_SHORT[d]).join(', ') }, { field: 'notice / ahead', to: `${data.noticeDays} / ${data.aheadDays} days` }] });
  await b.commit();
  return data;
}

// ---------- Housekeepers ----------
// Active staff with the housekeeping role (users are readable by every staff member)
export async function loadHousekeepers() {
  const snap = await getDocs(query(collection(db, 'users'), where('role', '==', 'housekeeping')));
  return snap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.active !== false)
    .map(u => ({ uid: u.uid, name: u.displayName || u.name || u.email || 'Housekeeper', role: 'housekeeping', properties: u.properties || [] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
// 1 Dec 2026: active staff of any role (used for Maintenance on the duty calendar). [{ uid, name, role }]
export async function loadRoleStaff(roleId, fallback = 'Staff') {
  if (!roleId) return [];
  const snap = await getDocs(query(collection(db, 'users'), where('role', '==', roleId)));
  return snap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.active !== false)
    .map(u => ({ uid: u.uid, name: u.displayName || u.name || u.email || fallback, role: roleId }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Roster ----------
const chunks = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };
// { 'YYYY-MM-DD': [entries] } for the days given
export async function loadRoster(days) {
  const out = Object.fromEntries(days.map(d => [d, []]));
  for (const part of chunks(days, 30)) {
    const snap = await getDocs(query(collection(db, 'housekeepingRoster'), where(documentId(), 'in', part)));
    snap.docs.forEach(d => { out[d.id] = Array.isArray(d.data().entries) ? d.data().entries : []; });
  }
  return out;
}
const cleanEntry = e => ({ uid: String(e.uid), name: String(e.name || '').slice(0, 120), propertyId: String(e.propertyId), propertyName: String(e.propertyName || '').slice(0, 120), shift: String(e.shift || 'full').slice(0, 20),
  units: Array.isArray(e.units) ? [...new Set(e.units.map(String))].slice(0, 100) : [] });
// Replace one day's list. 9 Dec 2026: the staff whose duty changed (today or later) are told; tell: false = the caller does it
// (Copy last week sends one message per person). Returns the changes [{ uid, before, after }].
export async function saveRosterDay(date, entries, me, { tell = true } = {}) {
  const list = entries.filter(e => e.uid && e.propertyId).map(cleanEntry);
  if (list.length > 200) throw new Error('200 entries a day at most.');
  const old = date >= myDay() ? await getDoc(doc(db, 'housekeepingRoster', date)).then(s => (s.exists() && Array.isArray(s.data().entries) ? s.data().entries : [])).catch(() => []) : null;
  await setDoc(doc(db, 'housekeepingRoster', date), { date, entries: list, updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp() });
  const changes = old ? dutyChanges(old, list).filter(c => c.uid !== me.user.uid).map(c => ({ ...c, date })) : [];
  if (tell) tellDuties(changes, me);
  return changes;
}
// Tell each person once about their duty changes (one day: the details; several days: the days). changes = [{ uid, date, before, after }]
export function tellDuties(changes, me) {
  const by = {};
  for (const c of changes) (by[c.uid] = by[c.uid] || []).push(c);
  for (const [uid, list] of Object.entries(by)) {
    const who = me.name || 'Operations';
    if (list.length === 1) {
      const c = list[0], day = shortDay(c.date);
      quietly(notifyUser({ recipientUid: uid, type: 'cleaning', link: MY_TASKS_PATH, refId: c.date,
        title: !c.after ? `Duty removed: ${day}` : !c.before ? `New duty: ${day}` : `Duty changed: ${day}`,
        message: !c.after ? `${who} took you off duty on ${day} (was ${c.before}).` : `${day}: ${c.after}.${c.before ? ' Was ' + c.before + '.' : ''} Changed by ${who}.` }));
    } else {
      const days = [...new Set(list.map(c => c.date))].sort();
      quietly(notifyUser({ recipientUid: uid, type: 'cleaning', link: MY_TASKS_PATH, refId: days[0],
        title: `Duty changed on ${days.length} days`, message: `${who} changed your duty on ${days.map(shortDay).join(', ')}. Open My Cleaning Tasks for the details.`.slice(0, 600) }));
    }
  }
}
// Copy the week before into this week, only into days that are still empty. Returns how many days were filled.
export async function copyWeek(fromMonday, toMonday, me) {
  const src = await loadRoster(weekOf(fromMonday)), dst = await loadRoster(weekOf(toMonday));
  let n = 0;
  const all = [];
  for (let i = 0; i < 7; i++) {
    const from = addDays(fromMonday, i), to = addDays(toMonday, i);
    if ((dst[to] || []).length || !(src[from] || []).length) continue;
    all.push(...await saveRosterDay(to, src[from], me, { tell: false }));
    n++;
  }
  tellDuties(all, me);   // 9 Dec 2026: one message per person for the whole week
  return n;
}

// ---------- Where they really were (attendance) ----------
// Housekeepers' clock-ins on these days: { 'uid_YYYY-MM-DD': [{ place, inArea, clockIn, clockOut }] }.
// Rules Draft 1.25 let Directors and Operations read attendance records whose role is 'housekeeping' (the query must say so).
// Draft 1.29: role can also be the Maintenance custom role id (read separately, so a failure there never hides housekeepers).
export async function loadActual(days, role = 'housekeeping') {
  const out = {};
  for (const part of chunks(days, 30)) {
    const snap = await getDocs(query(collection(db, 'attendance'), where('role', '==', role), where('date', 'in', part)));
    for (const d of snap.docs) {
      const r = d.data(), k = `${r.uid}_${r.date}`;
      (out[k] = out[k] || []).push({ place: String(r.clockInPlace || '').trim(), inArea: r.clockInInArea, clockIn: r.clockIn || null, clockOut: r.clockOut || null, session: r.session || 1, late: r.late === true || r.status === 'late' });
    }
  }
  for (const k in out) out[k].sort((a, b) => a.session - b.session);
  return out;
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Attendance place name -> property id: the saved match on Settings first, else a property whose name is the same
// (ignoring capitals, spaces and dots). '' when unknown (the main office "WIDEBED", off-site, or no match).
export function propertyOfPlace(place, placeMap, props) {
  if (!place) return '';
  if (placeMap?.[place]) return placeMap[place];
  const n = norm(place);
  return n ? (props.find(p => norm(p.name) === n || norm(p.code) === n)?.id || '') : '';
}

// ---------- Requests ----------
const by = me => ({ updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp() });
// Operations add one by hand (a tenant who called or messaged)
export async function addRequest(f, cfg, me) {
  if (!f.propertyId || !f.unitId) throw new Error('Choose the property and unit.');
  if (!String(f.tenantName || '').trim()) throw new Error("Enter the tenant's name.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) throw new Error('Choose the day.');
  const slot = cfg.slots.find(s => s.id === f.slotId); if (!slot) throw new Error('Choose the time slot.');
  const type = cfg.types.find(t => t.id === f.typeId); if (!type) throw new Error('Choose the type of cleaning.');
  return addDoc(collection(db, 'cleaningRequests'), {
    linkId: '', source: 'staff', status: 'pending',
    propertyId: f.propertyId, propertyName: String(f.propertyName || '').slice(0, 120), unitId: f.unitId, unitCode: String(f.unitCode || '').slice(0, 60),
    tenantName: f.tenantName.trim().slice(0, 120), phone: String(f.phone || '').trim().slice(0, 30), bookingRef: String(f.bookingRef || '').slice(0, 40),   // 2 Dec 2026: from Find the tenant
    date: f.date, slotId: slot.id, slotLabel: slot.label, slotTime: slot.time || '', typeId: type.id, typeLabel: type.label, points: type.points,
    notes: String(f.notes || '').trim().slice(0, 500),
    createdBy: me.user.uid, createdByName: (me.name || '').slice(0, 120), createdAt: serverTimestamp(), ...by(me)
  });
}
// Assign (or re-assign) a housekeeper. The day, slot and type may be changed at the same time.
export async function assignRequest(r, { uid, name, date, slotId, typeId }, cfg, me) {
  if (!uid) throw new Error('Choose the housekeeper.');
  if (!OPEN.includes(r.status)) throw new Error('This request is already closed.');
  const slot = cfg.slots.find(s => s.id === slotId) || { id: r.slotId, label: r.slotLabel, time: r.slotTime };
  const type = cfg.types.find(t => t.id === typeId) || { id: r.typeId, label: r.typeLabel, points: r.points };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Choose the day.');
  // 2 Dec 2026: a new type changes the price (base + the type's price), unless the tenant already sent a QR payment
  const extra = {};
  if (type.id !== r.typeId && Number.isFinite(r.amount) && !r.offlinePaymentId) {
    const old = cfg.types.find(t => t.id === r.typeId);
    extra.amount = Math.max(0, r2(r.amount - typeAdd(old) + typeAdd(type)));
  }
  await updateDoc(doc(db, 'cleaningRequests', r.id), { ...extra,
    status: 'assigned', assignedUid: uid, assignedName: String(name || '').slice(0, 120),
    assignedBy: me.user.uid, assignedByName: (me.name || '').slice(0, 120), assignedAt: serverTimestamp(),
    date, slotId: slot.id, slotLabel: slot.label, slotTime: slot.time || '', typeId: type.id, typeLabel: type.label, points: Number(type.points) || 0, ...by(me)
  });
  // 9 Dec 2026: the housekeeper it was taken from is told; the same housekeeper is told when the day or session moved
  // (the new housekeeper is told by the Requests page)
  const was = r.status === 'assigned' ? r.assignedUid : '';
  if (was && was !== me.user.uid && was !== uid) quietly(notifyUser({ recipientUid: was, type: 'cleaning', link: MY_TASKS_PATH, refId: r.id,
    title: `Cleaning moved: ${r.unitCode || ''}`.trim(), message: `${me.name || 'Operations'} gave the cleaning on ${shortDay(r.date)} (${r.slotLabel || ''}) to someone else. It is no longer yours.` }));
  else if (was && was === uid && was !== me.user.uid && (date !== r.date || slot.id !== r.slotId)) quietly(notifyUser({ recipientUid: was, type: 'cleaning', link: MY_TASKS_PATH, refId: r.id,
    title: `Cleaning moved: ${r.unitCode || ''}`.trim(), message: `${r.propertyName || ''}: now ${shortDay(date)} (${slot.label || ''}), was ${shortDay(r.date)} (${r.slotLabel || ''}).` }));
}
// Reject (with a reason the tenant sees) or cancel
export async function closeRequest(r, status, reason, me) {
  if (!OPEN.includes(r.status)) throw new Error('This request is already closed.');
  const why = String(reason || '').trim();
  if (status === 'rejected' && why.length < 3) throw new Error('Write the reason (the tenant sees it).');
  await updateDoc(doc(db, 'cleaningRequests', r.id), {
    status, rejectReason: why.slice(0, 300), closedBy: me.user.uid, closedByName: (me.name || '').slice(0, 120), closedAt: serverTimestamp(), ...by(me)
  });
  // 9 Dec 2026: the housekeeper it was given to is told
  if (r.status === 'assigned' && r.assignedUid && r.assignedUid !== me.user.uid) quietly(notifyUser({ recipientUid: r.assignedUid, type: 'cleaning', link: MY_TASKS_PATH, refId: r.id,
    title: `Cleaning cancelled: ${r.unitCode || ''}`.trim(), message: `${me.name || 'Operations'} cancelled the cleaning on ${shortDay(r.date)} (${r.slotLabel || ''}).${why ? ' Reason: ' + why.slice(0, 200) : ''}` }));
}
// Done: by the housekeeper it was assigned to, or by Operations for them. The points go to the assigned housekeeper.
// cashPhoto (2 Dec 2026): the Drive folder of the housekeeper's photo of a cash payment (rules Draft 1.33)
export async function markDone(r, note, me, cashPhoto = '') {
  if (r.status !== 'assigned') throw new Error('Only an assigned cleaning can be marked done.');
  await updateDoc(doc(db, 'cleaningRequests', r.id), {
    status: 'done', doneBy: me.user.uid, doneByName: (me.name || '').slice(0, 120), doneAt: serverTimestamp(), doneNote: String(note || '').trim().slice(0, 300),
    ...(cashPhoto ? { cashPhoto: String(cashPhoto).slice(0, 300) } : {}), ...by(me)
  });
  // 9 Dec 2026: Operations with that property are told when the housekeeper marks it done
  if (me.user.uid === r.assignedUid) quietly(notifyGroup({ roles: ['operations'], propertyId: r.propertyId || null, type: 'cleaning', link: '/Operations/housekeeping/requests', refId: r.id,
    title: `Cleaning done: ${r.unitCode || ''}`.trim(), message: `${me.name || 'The housekeeper'} finished the cleaning at ${r.propertyName || 'the property'} (${shortDay(r.date)}, ${r.slotLabel || ''}).${cashPhoto ? ' Cash collected (photo uploaded).' : ''}` }));
}

// ---------- Sessions per property (hkCapacity) ----------
// Hard: a fixed number per session. Soft: the housekeepers on the roster for that session, plus the offset (no roster = 0).
// KEEP IN STEP WITH OwnerPortal api/_cleaning.js (DEFAULT_CAP, capOf, slotCap).
export const DEFAULT_CAP = Object.freeze({ mode: 'hard', hard: 2, offset: 0 });
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const capRule = c => (c && (c.mode === 'hard' || c.mode === 'soft') ? { mode: c.mode, hard: int(c.hard, 0, 50, 2), offset: int(c.offset, -50, 50, 0) } : null);
export const propRule = capDoc => capRule(capDoc) || { ...DEFAULT_CAP };
// The rule for one property on one day: the day's override, else the property's, else hard 2
export function capOf(capDoc, date) {
  const o = capRule(capDoc?.days?.[date]);
  return o ? { ...o, override: true } : { ...propRule(capDoc), override: false };
}
// How many cleanings one session can take. hk = Set of housekeeper uids (the roster can also hold Maintenance staff).
export function slotCap(rule, entries, hk, propertyId, slotId) {
  if (rule.mode === 'hard') return rule.hard;
  const ids = new Set();
  for (const e of entries || []) if (e && e.propertyId === propertyId && hk.has(e.uid) && ((e.shift || 'full') === 'full' || e.shift === slotId)) ids.add(e.uid);
  return ids.size ? Math.max(0, ids.size + rule.offset) : 0;
}
// Waiting and accepted requests in one session (skip = the request being looked at, so it does not count itself)
export const usedFor = (requests, propertyId, date, slotId, skip = '') =>
  requests.filter(r => r.id !== skip && OPEN.includes(r.status) && r.propertyId === propertyId && r.date === date && r.slotId === slotId).length;
export const ruleText = r => (r.mode === 'hard' ? `Hard: ${r.hard} per session` : `Soft: housekeepers on duty ${r.offset >= 0 ? '+' : '-'} ${Math.abs(r.offset)}`);
// { propertyId: capDoc } (missing = default)
export async function loadCapacity(propertyIds) {
  const out = {};
  for (const part of chunks([...new Set(propertyIds)].filter(Boolean), 30)) {
    const snap = await getDocs(query(collection(db, 'hkCapacity'), where(documentId(), 'in', part)));
    snap.docs.forEach(d => { out[d.id] = d.data(); });
  }
  return out;
}
function checkRule(r) {
  const mode = r.mode === 'soft' ? 'soft' : 'hard', hard = Number(r.hard), offset = Number(r.offset);
  if (mode === 'hard' && (!Number.isInteger(hard) || hard < 0 || hard > 50)) throw new Error('The hard limit must be a whole number from 0 to 50.');
  if (mode === 'soft' && (!Number.isInteger(offset) || offset < -50 || offset > 50)) throw new Error('The soft adjustment must be a whole number from -50 to 50.');
  return { mode, hard: mode === 'hard' ? hard : int(hard, 0, 50, 2), offset: mode === 'soft' ? offset : int(offset, -50, 50, 0) };
}
// The property's default. Keeps the day overrides (drops past ones).
export async function saveCapacity(propertyId, rule, old, me) {
  const r = checkRule(rule), today = myDay();
  const days = Object.fromEntries(Object.entries(old?.days || {}).filter(([d]) => d >= today).slice(0, 120));
  const data = { ...r, days, ...by(me) };
  await setDoc(doc(db, 'hkCapacity', propertyId), data);
  return { ...data, updatedByName: (me.name || '').slice(0, 120) };
}
// That day only (rule null = back to the property default)
export async function setDayCapacity(propertyId, date, rule, old, me) {
  const today = myDay();
  const days = Object.fromEntries(Object.entries(old?.days || {}).filter(([d]) => d >= today && d !== date));
  if (rule) days[date] = checkRule(rule);
  if (Object.keys(days).length > 120) throw new Error('Too many one-day settings for this property (120 at most). Clear some first.');
  const data = { ...propRule(old), days, ...by(me) };
  await setDoc(doc(db, 'hkCapacity', propertyId), data);
  return { ...data, updatedByName: (me.name || '').slice(0, 120) };
}

// ---------- Points ----------
// Done cleanings in a month ('YYYY-MM', by the cleaning day): { uid: { name, jobs, points } }
export function pointsByPerson(requests, month) {
  const out = {};
  for (const r of requests) {
    if (r.status !== 'done' || !r.assignedUid || !(r.date || '').startsWith(month)) continue;
    const p = out[r.assignedUid] = out[r.assignedUid] || { uid: r.assignedUid, name: r.assignedName || 'Housekeeper', jobs: 0, points: 0 };
    p.jobs++; p.points += Number(r.points) || 0;
  }
  return out;
}
