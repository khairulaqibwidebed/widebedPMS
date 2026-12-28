// 28 Dec 2026 (Khairul): Swap unit. Moves one booking to a free unit of the same property; only the unit changes.
// Follows the booking to the new unit: its payments, utility bills not yet paid, unpaid agent commission lines and open
// cleaning requests. Printed receipts, paid commission and finished cleanings keep the old unit. Door passcodes are cleared.
// Rules Draft 1.85 (firebase/firestore.rules) lets Bookings Full make these changes.
import { doc, getDocs, query, where, collection, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit } from '@/lib/finance-data.js';

export const PASSCODES = ['mainDoorPasscode', 'currentExpiryDate', 'nextDoorPasscode', 'nextExpiryDate'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const started = (b, now = today()) => !!b.arrival && b.arrival <= now;
// The nights the new unit has to be free: the whole stay, or from today once the stay has started
export const rangeOf = (b, now = today()) => ({ from: started(b, now) ? now : b.arrival, to: b.departure });

// { unitId: { no, arrival, departure } } = the first stay holding a night in from..to. Unpaid counts as taken; a guest
// leaving on `from` or arriving on `to` does not. `self` = the booking being moved (its id and eZee reservation no.).
export function takenUnits(stays, from, to, self = {}) {
  const out = {};
  for (const s of stays) {
    if (!s.unitId || s.status === 'cancelled' || s.removedByHand || s.supersededBy || !s.arrival || !s.departure) continue;
    if (s.id === self.id || (self.ezeeNo && s.reservationNo === self.ezeeNo)) continue;
    const a = s.arrival.slice(0, 10), d = s.departure.slice(0, 10);
    if (!(a < to && d > from)) continue;
    if (!out[s.unitId] || a < out[s.unitId].arrival) out[s.unitId] = { no: s.no, arrival: a, departure: d };
  }
  return out;
}

// Every departure month a stay overlapping from..to could be filed under (eZee bookings are stored by departure month)
function monthsFrom(from, to) {
  const out = [], end = to.slice(0, 7);
  let y = +from.slice(0, 4), m = +from.slice(5, 7), past = false;
  while (out.length < 30 && !past) {
    const k = `${y}-${String(m).padStart(2, '0')}`; out.push(k); past = k > end;
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

// { taken, ownerChecked }. Throws when the offline or eZee bookings can't be read (a unit is never shown free by guess).
export async function loadTaken(b) {
  const { from, to } = rangeOf(b), pid = where('propertyId', '==', b.propertyId);
  const [off, ez, own] = await Promise.all([
    getDocs(query(collection(db, 'offlineBookings'), pid)),
    getDocs(query(collection(db, 'bookings'), pid, where('departureMonth', 'in', monthsFrom(from, to)))),
    getDocs(query(collection(db, 'ownerBookingRequests'), pid, where('status', '==', 'confirmed'))).catch(e => { console.warn('Could not check owner bookings:', e.code || e.message); return null; })
  ]);
  const stays = [
    ...off.docs.map(d => ({ ...d.data(), id: d.id, no: d.data().bookingNo || d.id })),
    ...ez.docs.map(d => ({ ...d.data(), id: d.id, no: d.data().reservationNo || d.id })),
    ...(own ? own.docs.map(d => ({ ...d.data(), id: d.id, status: '', no: 'Owner booking' })) : [])
  ];
  return { taken: takenUnits(stays, from, to, { id: b.id, ezeeNo: String(b.ezeeReservationNo || '').trim() }), ownerChecked: !!own };
}

// Cleaning requests of this booking still to be done: asked on the tenant portal, or added by staff from the booking
async function openCleanings(b) {
  const snap = await getDocs(query(collection(db, 'cleaningRequests'), where('propertyId', '==', b.propertyId), where('unitId', '==', b.unitId)));
  return snap.docs.filter(d => {
    const r = d.data();
    return ['pending', 'assigned'].includes(r.status) && (r.linkId === `bk_${b.id}` || (!!b.bookingNo && r.bookingRef === b.bookingNo));
  });
}

// b = the booking as loaded in the drawer (with payments, bills and private fields), unit = the new unit
export async function swapUnit(me, b, unit) {
  if (unit.propertyId !== b.propertyId) throw new Error('Pick a unit of the same property.');
  if (b.payments === null || b.bills === null) throw new Error("You can't see this booking's payments or utility bills, so ask Accounting or a Director to swap the unit.");
  if ((await loadTaken(b)).taken[unit.id]) throw new Error(`${unit.unitCode} has just been booked for these dates. Pick another unit.`);
  const [cleanings, lines] = await Promise.all([
    openCleanings(b),
    // read directly: loadBookingLines gives [] when the read fails, which would leave the commission on the old unit
    b.agentId ? getDocs(query(collection(db, 'agentCommissions'), where('bookingId', '==', b.id))) : { docs: [] }
  ]);

  const oldCode = b.unitCode || b.unitId || '', unitCode = unit.unitCode;
  const main = { unitId: unit.id, unitCode };
  const by = { updatedAt: serverTimestamp(), updatedBy: me.user.uid }, name = (me.name || '').slice(0, 120);
  const onOld = x => !x.unitCode || x.unitCode === oldCode;   // a payment naming several units keeps its text
  const batch = writeBatch(db), ref = doc(db, 'offlineBookings', b.id);
  batch.update(ref, { ...main, ...by });
  // Passcodes belong to a door. Written blind when this person can't see them.
  if (!b.hasPrivate || PASSCODES.some(k => b.f[k])) batch.set(doc(ref, 'private', 'main'), Object.fromEntries(PASSCODES.map(k => [k, ''])), { merge: true });
  const pays = b.payments.filter(onOld), bills = b.bills.filter(x => x.status !== 'paid');
  pays.forEach(p => batch.update(doc(db, 'offlinePayments', p.id), { unitCode }));
  bills.forEach(x => batch.update(doc(db, 'utilityBills', x.id), { unitCode, ...by, updatedByName: name }));
  lines.docs.filter(d => d.data().status === 'unpaid').forEach(d => batch.update(d.ref, { ...main, ...by }));
  cleanings.forEach(d => batch.update(d.ref, { ...main, ...by, updatedByName: name }));
  audit(batch, me, { action: 'offlineBooking.unit', entity: `offlineBookings/${b.id}`, propertyId: b.propertyId,
    changes: [{ field: 'unitCode', old: oldCode, new: unitCode }, { field: 'unitId', old: b.unitId || '', new: unit.id }], reason: 'Swap unit' });
  await batch.commit();
  return main;
}
