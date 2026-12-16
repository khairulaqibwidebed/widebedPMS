// Lease terms by nights (19 Nov 2026, Khairul): 29 nights or less = short term, 30 to 364 = monthly lease, 365 or more = long-term lease.
// Same cut-offs as termOf in rent-term.js (Type of rent); this one goes by nights only.
// Labels only: the money side (monthly rent, 2-month deposit, month-by-month paid status) still applies from 30 nights (booking.longTerm).
// 16 Dec 2026: a stay that reaches the same date next month is a whole month even under 30 nights (31 Jan - 28 Feb,
// 1 Feb - 1 Mar). Month-end check-ins run to next month's last day (same as anniversary() in booking-invoice.js).
// leaseNights gives such a stay 30 so every ">= 30" rule (labels and money side) treats it as a Monthly Lease.
const iso = d => d.toISOString().slice(0, 10);
export function oneMonthOn(arrival) {
  const [y, m, d] = String(arrival).slice(0, 10).split('-').map(Number);
  const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();   // days in month mm (1-based)
  const day = d === last(y, m) ? last(y, m + 1) : Math.min(d, last(y, m + 1));
  return iso(new Date(Date.UTC(y, m, day)));
}
export const nightsBetween = (a, d) => (a && d ? Math.max(0, Math.round((Date.parse(d) - Date.parse(a)) / 864e5)) : 0);
// Nights the lease rules go by: the real nights, or 30 when a shorter stay still covers a whole calendar month
export const leaseNights = (a, d) => { const n = nightsBetween(a, d); return n > 0 && n < 30 && String(d).slice(0, 10) >= oneMonthOn(a) ? 30 : n; };
export const isFullMonth = (a, d) => nightsBetween(a, d) < 30 && leaseNights(a, d) === 30;
export const leaseTerm = n => (Number(n) >= 365 ? 'long' : Number(n) >= 30 ? 'monthly' : 'short');
// 20 Nov 2026 (Khairul): named Daily / Monthly / Yearly Lease, the same as Type of rent (lib/rent-term.js)
export const LEASE_LABEL = { short: 'Daily Lease', monthly: 'Monthly Lease', long: 'Yearly Lease' };
export const LEASE_HINT = { short: '29 nights or less', monthly: '30 to 364 nights', long: '365 nights or more' };
export const leaseLabel = n => LEASE_LABEL[leaseTerm(n)];
// A booking's nights for its lease term: from its dates (a whole calendar month counts as 30), else its saved nights
export const bookingNights = b => {
  if (b?.arrival && b?.departure) return leaseNights(b.arrival, b.departure);
  return Number(b?.nights) > 0 ? Number(b.nights) : 0;
};
