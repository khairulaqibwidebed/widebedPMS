// 21 Dec 2026: Portfolio › Properties › Calendar tab (Phase 1). One property's bookings for a range of days, eZee and
// offline together, laid out per unit. Same reads as UnitsTab.loadOcc(): eZee `bookings` by propertyId + departureMonth
// (an index that already exists) and `offlineBookings` by propertyId. Cancelled, removed-by-hand and split-row bookings
// are left out, as on the Units tab. Guest names are not read: they sit in private docs.
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { termOf } from '@/lib/rent-term.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const TERM_LABEL = { short: 'Daily Lease', mid: 'Monthly Lease', long: 'Yearly Lease' };

// ---- days (all as YYYY-MM-DD strings, no time zones) ----
const toDate = iso => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
const toIso = d => d.toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400e3);
export const dayLabel = iso => iso ? `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : '—';

// The columns: one per day from `start`, with what the header needs
export function dayColumns(start, count, today) {
  return Array.from({ length: count }, (_, i) => {
    const iso = addDays(start, i), d = toDate(iso), wd = d.getUTCDay();
    return { iso, wk: WEEKDAYS[wd], num: d.getUTCDate(), mon: MONTHS[d.getUTCMonth()], weekend: wd === 0 || wd === 6, today: iso === today };
  });
}

// The months whose departures can touch [start, end): eZee bookings are found by departureMonth. A stay that ends
// after the range is found through its own (later) departure month, so we read up to 13 months past the end
// (yearly leases). `in` takes at most 30 values.
function monthsFor(start, end) {
  const out = []; let y = +start.slice(0, 4), m = +start.slice(5, 7);
  const stop = toDate(addDays(end, 395));
  while (out.length < 30) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++; if (m > 12) { m = 1; y++; }
    if (Date.UTC(y, m - 1, 1) > stop) break;
  }
  return out;
}

const live = b => b.unitId && b.arrival && b.departure && b.status !== 'cancelled' && !b.removedByHand && b.supersededBy !== 'split rows';

// Where it came from: the offline booking form's source, or eZee's Source (same as UnitsTab.sourceOf)
export const sourceOf = b => b.bookingSource || (b.source && !['direct', 'import'].includes(b.source) && b.source) || (b.reservationNo ? 'eZee' : 'Offline');

// What the tenant pays us (same as UnitsTab.rentOf)
export function rentOf(b) {
  if (b.longTerm && +b.monthlyRent > 0) return { amount: +b.monthlyRent, per: ' / month' };
  const v = b.reservationNo ? +b.allRoomCharges : +b.rental;
  return v > 0 ? { amount: v, per: ' total' } : null;
}

// Every live booking of the property that overlaps [start, end) (end = the day after the last column).
// Returns { list, error } and never throws: a failed read is reported and the rest still shows.
export async function loadCalendarBookings(propertyId, start, end) {
  let error = '';
  const read = (q, kind) => getDocs(q).then(s => s.docs.map(d => ({ ...d.data(), id: d.id, kind }))).catch(e => {
    console.warn('Calendar:', e.code || e.message);
    error = 'Some bookings could not be read, so the calendar may be incomplete.';
    return [];
  });
  const months = monthsFor(start, end);
  const [ez, off] = await Promise.all([
    read(query(collection(db, 'bookings'), where('propertyId', '==', propertyId), where('departureMonth', 'in', months)), 'ezee'),
    read(query(collection(db, 'offlineBookings'), where('propertyId', '==', propertyId)), 'offline')
  ]);
  const list = [...ez, ...off].filter(b => live(b) && b.arrival < end && b.departure > start);
  return { list, error };
}

// The source colours: Offline and eZee fixed, channel sources (Airbnb, Booking.com…) by name, others grey-blue.
const SOURCE_COLOURS = [
  [/^offline$/i, { solid: '#C2452B', soft: '#FDEBE6', text: '#9A3520' }],
  [/^ezee$/i, { solid: '#7A4FC9', soft: '#EFEAFB', text: '#5A3A9E' }],
  [/airbnb/i, { solid: '#2563A8', soft: '#E5EFFA', text: '#1D4F86' }],
  [/booking\.?com/i, { solid: '#17705F', soft: '#E1F2EE', text: '#125A4C' }],
  [/agoda/i, { solid: '#A66300', soft: '#FDF3DC', text: '#7A4A00' }]
];
const OTHER = { solid: '#4A5363', soft: '#EEF0F3', text: '#4A5363' };
export const colourOf = source => (SOURCE_COLOURS.find(([re]) => re.test(source)) || [null, OTHER])[1];

// Status of one booking on `today`: in house, due out (leaves today), reserved (later), awaiting payment, past
export function stateOf(b, today) {
  if (b.status === 'pending') return 'pending';
  if (b.departure === today) return 'dueout';
  if (b.arrival <= today && today < b.departure) return 'inhouse';
  return b.arrival > today ? 'reserved' : 'past';
}

// Status of one unit today, for the dot and the filters
export function unitStateOf(list, today) {
  if (list.some(b => b.departure === today && b.status !== 'pending')) return 'dueout';
  if (list.some(b => b.arrival <= today && today < b.departure && b.status !== 'pending')) return 'occupied';
  if (list.some(b => b.arrival > today || b.status === 'pending')) return 'reserved';
  return 'vacant';
}

// Lay the bookings out on the columns. A bar starts half a day in on its arrival day and ends half a day in on its
// departure day (check-in afternoon, check-out morning), so a same-day turnover shows as two bars meeting in one cell.
// Two bookings on the same night go in separate lanes, so neither hides the other (and the row is marked).
export function layoutUnit(list, start, count, today) {
  const sorted = [...list].sort((a, b) => a.arrival.localeCompare(b.arrival));
  const lanes = [];   // last night (exclusive day index) used in each lane
  let clash = false;
  const bars = sorted.map(b => {
    const s = daysBetween(start, b.arrival), e = daysBetween(start, b.departure);
    let lane = lanes.findIndex(end => end <= s);
    if (lane < 0) { lane = lanes.length; lanes.push(e); if (lane > 0) clash = true; } else lanes[lane] = e;
    const L = s + 0.5, R = e + 0.5, Lc = Math.max(L, 0), Rc = Math.min(R, count);
    return { b, lane, left: Lc / count * 100, width: (Rc - Lc) / count * 100, span: Rc - Lc,
      cutLeft: L < 0, cutRight: R > count, state: stateOf(b, today), source: sourceOf(b) };
  });
  return { bars, lanes: Math.max(lanes.length, 1), clash };
}

// Per night: booked units and occupancy (pending bookings count as booked: the unit is held)
export function nightTotals(byUnit, days, unitCount) {
  return days.map(d => {
    let booked = 0;
    for (const list of byUnit.values()) if (list.some(b => b.arrival <= d.iso && d.iso < b.departure)) booked++;
    return { avail: unitCount - booked, occ: unitCount ? Math.round(booked / unitCount * 100) : 0 };
  });
}

export { termOf };
