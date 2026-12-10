// What counts as paid on a booking (19 Nov 2026, Khairul): only offline payments Finance has Checked.
// Long-term months take the payment's "For month" (forMonth, YYYY-MM); older payments without one count in their Payment Date's month.
export const payCounts = p => p?.status === 'Checked';
// 1 Dec 2026: For month may also be a lease month's start date 'YYYY-MM-DD' (lib/booking-invoice.js leaseKey), for the second
// lease month starting in one calendar month; leaseSlot places it, a calendar-month check uses its first 7 characters.
const MONTH_KEY = /^\d{4}-\d{2}(-\d{2})?$/;
export const payMonth = p => (MONTH_KEY.test(p?.forMonth || '') ? p.forMonth : String(p?.date || '').slice(0, 7));

// Carry forward (23 Nov 2026, Khairul): a lease's months in order; once a month's total is reached, what is paid over it goes to
// the next month (and on). Nothing is saved: it is worked out from the Checked payments each time.
// months: [{ m, paid, due }] (paid = that month's own Checked payments, due = rent + that month's charges)
// returns the same rows plus carryIn, carryOut, have (paid + carryIn) and status ('paid' | 'part' | 'unpaid').
// A month with nothing due passes everything on. The last month's carryOut is what was paid over the whole stay.
export function withCarry(months) {
  let carry = 0;
  return months.map(x => {
    const carryIn = carry, have = Math.round((x.paid + carryIn) * 1000) / 1000;
    const out = x.due > 0 ? Math.max(0, have - x.due) : have;
    carry = Math.round(out * 1000) / 1000;
    const status = x.due > 0 ? (have >= x.due - 0.005 ? 'paid' : have > 0 ? 'part' : 'unpaid') : (x.paid > 0 ? 'paid' : 'unpaid');
    return { ...x, carryIn, carryOut: carry, have, status };
  });
}
// Rental / Utilities (23 Nov 2026, Khairul): a payment may pay rent and utility bills in one transfer (parts, lib/utility-bills.js).
// Only its Rental part counts towards the rent; a payment with no parts is all Rental (older payments, no data change).
// Several payment types in one payment (24 Nov 2026, Khairul): a payment may hold several Rental lines, each for its own month.
// The Rental part(s) as [{ m, amount }]; a Rental line with no month, or a payment with no parts, counts in payMonth.
export function rentalParts(p) {
  if (!Array.isArray(p?.parts) || !p.parts.length) return [{ m: payMonth(p), amount: Number(p?.amount) || 0 }];
  return p.parts.filter(x => x.type === 'rental').map(x => ({ m: MONTH_KEY.test(x.forMonth || '') ? x.forMonth : payMonth(p), amount: Number(x.amount) || 0 }));
}
export const rentalOf = p => (Array.isArray(p?.parts) && p.parts.length
  ? Math.round(p.parts.filter(x => x.type === 'rental').reduce((a, x) => a + (Number(x.amount) || 0), 0) * 1000) / 1000
  : Number(p?.amount) || 0);
// 10 Dec 2026 (Khairul): the agent commission the tenant pays is a month charge, so its Charges line counts towards that
// month's total (which includes the charge). Use these wherever "paid" is compared with what is due; the rent itself
// stays rentalParts / rentalOf.
export const isCommissionPart = x => x?.type === 'charges' && /^\s*agent comm?ission\s*$/i.test(x.note || '');   // typed by hand on Offline Payments too
export function duePaidParts(p) {
  const extra = (Array.isArray(p?.parts) ? p.parts : []).filter(isCommissionPart);
  return [...rentalParts(p), ...extra.map(x => ({ m: MONTH_KEY.test(x.forMonth || '') ? x.forMonth : payMonth(p), amount: Number(x.amount) || 0 }))];
}
export const duePaidOf = p => Math.round(duePaidParts(p).reduce((a, x) => a + x.amount, 0) * 1000) / 1000;
