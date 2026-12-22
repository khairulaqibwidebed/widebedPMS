// 22 Dec 2026: next move-out / move-in of each unit for the property's Units tab, from the bookings in the PMS
// (eZee uploads and offline bookings). Dates are YYYY-MM-DD text; `today` is the Malaysia date.
const dayNo = iso => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 864e5);
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const SOON_DAYS = 6;   // "next 7 days" = today and the 6 days after it
export const daysTo = (iso, today) => dayNo(iso) - dayNo(today);
export const nightsOf = b => dayNo(b.departure) - dayNo(b.arrival);

// "28 Dec 2026"
export const dayName = iso => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${+d} ${MON[+m - 1]} ${y}`; };
// "Mon 28 Dec"; the year only when it isn't this year
export function dayShort(iso, today) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${WD[new Date(dayNo(iso) * 864e5).getUTCDay()]} ${+d} ${MON[+m - 1]}${y === today.slice(0, 4) ? '' : ' ' + y}`;
}
// "22 to 28 Dec", "29 Dec to 4 Jan": the days the Moving out / Moving in counts cover
export function weekText(today) {
  const end = new Date((dayNo(today) + SOON_DAYS) * 864e5), m = +today.slice(5, 7) - 1, em = end.getUTCMonth();
  return `${+today.slice(8, 10)}${m === em ? '' : ' ' + MON[m]} to ${end.getUTCDate()} ${MON[em]}`;
}
export function leftText(n) { return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `in ${n} days`; }
export function agoText(iso, today) { const n = -daysTo(iso, today); return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }

// { unitId: { now, next, last } }
//   now   the booking in the unit today. A stay that ends today is still "now", so its move-out shows as Today
//   next  the next move-in. One arriving today is shown here for the day, so its move-in shows as Today
//   last  the last stay that ended before today ("Vacant since")
// Cancelled and hand-removed bookings are left out; an unpaid (pending) booking never counts as a stay that ended.
export function occupancy(bookings, today) {
  const by = {};
  for (const b of bookings) {
    if (!b.unitId || b.status === 'cancelled' || b.removedByHand || !b.arrival || !b.departure) continue;
    const o = by[b.unitId] || (by[b.unitId] = { staying: null, leaving: null, arriving: null, later: null, last: null });
    const a = b.arrival.slice(0, 10), d = b.departure.slice(0, 10);
    if (d < today) { if (b.status !== 'pending' && (!o.last || d > o.last.departure)) o.last = b; }
    else if (d === today) { if (b.status !== 'pending') o.leaving = b; }
    else if (a < today) { if (!o.staying || d > o.staying.departure) o.staying = b; }
    else if (a === today) { if (!o.arriving || d > o.arriving.departure) o.arriving = b; }
    else if (!o.later || a < o.later.arrival) o.later = b;
  }
  const out = {};
  for (const [id, o] of Object.entries(by)) out[id] = { now: o.staying || o.leaving || o.arriving, next: o.arriving || o.later, last: o.last };
  return out;
}

// Days to a unit's soonest move; null = no move booked
export function soonestOf(o, today) {
  const n = [o?.now?.departure, o?.next?.arrival].filter(Boolean).map(x => daysTo(x, today));
  return n.length ? Math.min(...n) : null;
}
export const GROUPS = ['Today', 'Next 7 days', 'Later', 'No move booked'];
export const groupOf = n => (n === null ? GROUPS[3] : n <= 0 ? GROUPS[0] : n <= SOON_DAYS ? GROUPS[1] : GROUPS[2]);
