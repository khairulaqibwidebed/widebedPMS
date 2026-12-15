// lib/ezee-templates.js (14 Dec 2026): Bulk Upload > New bookings (eZee) reads more than one eZee export. Which one a
// file is comes from its header row:
//   revenue  the Reservation report / Detail Revenue Report ("Reservation No", "Dept.", "All Room Charges ...")
//            -> readEzee (engine.js), unchanged
//   arrival  the Arrival List ("Res. No", "Guest", "Room", "Rate(RM)", "Arrival", "Departure", ... "Rate Type")
//            -> readArrivalList below
// Both give readEzee's { header, records }, so everything after reading (clash check, booking form, Save to pending
// confirm) is the same. The Arrival List has no revenue breakdown. From the KL account's December 2026 list:
//   Rate(RM) is the average rate per night before tax (160.00 x 4 nights x 1.08 SST = 691.20 Balance Due), so
//   allRoomCharges = Rate x Nights; Deposit + Balance Due is what the guest pays in all (tax, cleaning fee), so it is
//   totalInclTax. When Deposit + Balance Due is more than twice the room charges (a balance carried over from earlier
//   months, e.g. RM 72,679.72 on a 31-night stay at RM 116.12) or nothing, Rate x Nights is used instead.
//   "Online Failed Booking" rows (web bookings never paid, often several for one stay) are left out.
// Its bookings are marked fromArrivalList: true; the next Reservation / Detail Revenue report writes the full figures over it.
import { readEzee, isoDate, unitCodeOf, otaKeyOf } from '@/lib/engine.js';

const RES = /(?<![A-Za-z])([A-Z]{2,4})\s?RS\s?(\d{4,7})(?![0-9])/;
const cell = c => String(c ?? '').replace(/\s+/g, ' ').trim();
const money = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; };
const ARRIVAL_NEED = ['Res. No', 'Guest', 'Room', 'Arrival', 'Departure'];
const AMOUNT_KEYS = ['allRoomCharges', 'sst', 'cleaningFee', 'earlyCheckIn', 'roomUpgrade', 'tourismTax', 'securityDeposit', 'otherCharges', 'discount', 'totalInclTax', 'commission', 'otherPaymentMethod'];

const isArrivalHeader = r => { const h = r.map(cell); return ARRIVAL_NEED.every(n => h.includes(n)); };
const isRevenueHeader = r => r.some(c => cell(c) === 'Reservation No');

// 'revenue', 'arrival' or '' (not known: readEzee then says which columns are missing)
export function ezeeTemplateOf(rows) {
  for (const r of rows.slice(0, 20)) {
    if (isRevenueHeader(r)) return 'revenue';
    if (isArrivalHeader(r)) return 'arrival';
  }
  return '';
}

export function readArrivalList(rows) {
  const h = rows.slice(0, 20).findIndex(isArrivalHeader);
  if (h < 0) throw new Error('This is not eZee\'s Arrival List: no "Res. No", "Guest", "Room", "Arrival" and "Departure" columns.');
  const header = rows[h].map(cell), col = {};
  header.forEach((c, i) => { if (c && !(c in col)) col[c] = i; });
  const get = (r, n) => (col[n] === undefined ? '' : cell(r[col[n]]));
  const records = [];
  let failed = 0;
  for (const r of rows.slice(h + 1)) {
    const resRaw = get(r, 'Res. No');
    // Blank lines, the "Total Reservation" row and any date / group headings have no reservation number
    if (!resRaw || /^total\b/i.test(resRaw) || !/\d/.test(resRaw)) continue;
    if (/fail/i.test(get(r, 'Res.Type'))) { failed++; continue; }
    const m = RES.exec(resRaw.toUpperCase());
    const roomRaw = get(r, 'Room'), code = unitCodeOf(roomRaw);
    const arrival = isoDate(get(r, 'Arrival')), departure = isoDate(get(r, 'Departure'));
    const nights = money(get(r, 'Nights')) || (arrival && departure ? Math.round((Date.parse(departure) - Date.parse(arrival)) / 864e5) : 0);
    const source = get(r, 'Business Source');
    const room = Math.round(money(get(r, 'Rate(RM)')) * nights * 100) / 100;
    const paid = Math.round((money(get(r, 'Deposit(RM)')) + money(get(r, 'Balance Due(RM)'))) * 100) / 100;
    const total = paid > 0 && paid <= room * 2 + 500 ? paid : room;
    const rec = {
      reservationNo: m ? `${m[1]}RS${m[2]}` : resRaw, folioNo: '', invoiceNo: '',
      source, otaKey: otaKeyOf(source), rateType: get(r, 'Rate Type'),
      arrival, departure, departureMonth: departure ? departure.slice(0, 7) : null, nights, roomRaw,
      ...(code && code.building ? { building: code.building } : {}),
      propertyCode: code ? code.property : (m ? m[1] : null), unitCode: code ? code.unit : null,
      status: code ? 'active' : 'cancelled',
      private: { guestName: get(r, 'Guest') || null }, raw: {}, fromArrivalList: true
    };
    for (const k of AMOUNT_KEYS) rec[k] = 0;
    rec.allRoomCharges = room; rec.totalInclTax = total;
    records.push(rec);
  }
  if (!records.length) throw new Error(failed
    ? `No bookings in this file: its ${failed} reservation${failed > 1 ? 's are' : ' is'} Online Failed Booking${failed > 1 ? 's' : ''} (never paid), which are left out.`
    : 'No bookings in this file: the Arrival List has no reservations (eZee shows "Total Reservation #(0)"). Pick dates that have arrivals in eZee, export the Arrival List again and drop it here.');
  return { header, records, failed };
}

// Bulk Upload > New bookings (eZee), Excel / CSV: the file's template picks the reader
export function readEzeeSheet(rows) {
  return ezeeTemplateOf(rows) === 'arrival' ? readArrivalList(rows) : readEzee(rows);
}
