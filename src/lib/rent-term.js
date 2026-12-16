import { leaseNights } from './lease-term.js';
// Type of rent (16 Nov 2026, Khairul). Saved on offline bookings as Daily / Monthly / Yearly (unchanged, so older
// bookings still read right); shown everywhere as Daily Lease / Monthly Lease / Yearly Lease (20 Nov 2026, Khairul;
// was Short term / Mid term / Long term).
export const RENT_TERMS = [
  { value: 'Daily', key: 'short', label: 'Daily Lease' },
  { value: 'Monthly', key: 'mid', label: 'Monthly Lease' },
  { value: 'Yearly', key: 'long', label: 'Yearly Lease' }
];
export const rentTermLabel = v => RENT_TERMS.find(x => x.value === v)?.label || v || '';
// A booking's term: its Type of rent; eZee bookings have none, so their nights decide (under 30 short, under 365 mid)
export function termOf(b) {
  const t = RENT_TERMS.find(x => x.value === b?.rentType);
  if (t) return t.key;
  // 16 Dec 2026: dates first, so a whole calendar month under 30 nights (31 Jan - 28 Feb) is Monthly
  const n = b?.arrival && b?.departure ? leaseNights(b.arrival, b.departure) : Number(b?.nights) || 0;
  return n < 30 ? 'short' : n < 365 ? 'mid' : 'long';
}
