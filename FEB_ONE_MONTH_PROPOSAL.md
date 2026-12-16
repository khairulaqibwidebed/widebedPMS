# Proposal: a whole calendar month counts as a month (even February)

**Problem:** 31 Jan 2027 → 28 Feb 2027 is 28 nights, so the app calls it **Daily Lease**. The rule is "30 nights or more = month", copied into about 8 places.

**New rule:** a stay is a Monthly Lease if it has **30+ nights, or it reaches the same date next month**. Month-end check-ins count up to the next month's last day, the way `anniversary()` in `booking-invoice.js` already works:

| Stay | Nights | Now | After |
|---|---|---|---|
| 31 Jan → 28 Feb 2027 | 28 | Daily | **Monthly** |
| 1 Feb → 1 Mar 2027 | 28 | Daily | **Monthly** |
| 29 Jan → 28 Feb 2027 | 30 | Monthly | Monthly |
| 31 Jan → 27 Feb 2027 | 27 | Daily | Daily |
| 15 Mar → 10 Apr | 26 | Daily | Daily |

When this applies, the help line says **"28 nights · Monthly Lease (one full calendar month)"**. The real night count stays visible and is still the one saved.

The money side follows it too: monthly rent field, lease months, invoice, Payments tab and bulk upload. If it didn't, the form would say Monthly Lease but still ask for a daily rental. A 28-night February lease is charged **1 full month of rent**, not rent / 30 × 28.

---

## 1. `src/lib/lease-term.js`: one shared helper

Add at the top:

```js
// 16 Dec 2026: a stay that reaches the same date next month is a whole month even under 30 nights (31 Jan - 28 Feb,
// 1 Feb - 1 Mar). Month-end check-ins run to next month's last day (same as anniversary() in booking-invoice.js).
const iso = d => d.toISOString().slice(0, 10);
export function oneMonthOn(arrival) {
  const [y, m, d] = String(arrival).slice(0, 10).split('-').map(Number);
  const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();   // days in month mm (1-based)
  const day = d === last(y, m) ? last(y, m + 1) : Math.min(d, last(y, m + 1));
  return iso(new Date(Date.UTC(y, m, day)));
}
export const nightsBetween = (a, d) => (a && d ? Math.max(0, Math.round((Date.parse(d) - Date.parse(a)) / 864e5)) : 0);
// Nights the lease rules go by: the real nights, or 30 when a shorter stay still covers a whole calendar month
export const leaseNights = (a, d) => { const n = nightsBetween(a, d); return n > 0 && n < 30 && a && d && String(d).slice(0, 10) >= oneMonthOn(a) ? 30 : n; };
export const isFullMonth = (a, d) => { const n = nightsBetween(a, d); return n < 30 && leaseNights(a, d) === 30; };
```

Change `bookingNights` so lists and the dashboard go by dates when they have them:

```js
export const bookingNights = b => {
  if (b?.arrival && b?.departure) return leaseNights(b.arrival, b.departure);
  return Number(b?.nights) > 0 ? Number(b.nights) : 0;
};
```

(Used only for labels and term counts: BookingsPage, SalesLeads, dashboard-data. BookingsPage shows its own `nights(row)` for the count, so it still reads "28 nights".)

## 2. `src/lib/rent-term.js`, `termOf`

```js
import { leaseNights } from './lease-term.js';
...
const n = b?.arrival && b?.departure ? leaseNights(b.arrival, b.departure) : Number(b?.nights) || 0;
```

This also makes **Type of rent** pick Monthly on its own for 31 Jan → 28 Feb.

## 3. `src/lib/booking-invoice.js`

- Import `leaseNights` from `./lease-term.js`.
- `leaseMonths`: `const n = leaseNights(b?.arrival, b?.departure);`
- `invoiceMonthKeys`: `const nights = leaseNights(arrival, departure);`
- `invoiceOf`: `const nights = b.arrival && b.departure ? leaseNights(b.arrival, b.departure) : null;`
- `monthsRaw` (monthly branch): a stay under 30 nights that got this far is a whole month. Add before the `for` loop:
  ```js
  if (total < 30) return [{ label: 'Month 1', from: arrival, to: departure, days: 0, rent: num(rent) }];
  ```

## 4. `src/pages/Operations/booking-forms/ReservationForm.vue`

- Import `leaseNights, isFullMonth` from `@/lib/lease-term.js`.
- New computed: `termNights() { return leaseNights(this.bk.arrival, this.bk.departure); },`
- `longTerm()`: `return this.termNights >= LONG_TERM_NIGHTS;`
- `autoDeposit()`: `return leaseTerm(this.termNights) === 'long';`
- Line ~1085 (`n >= LONG_TERM_NIGHTS`): use `leaseNights(arrival, departure)` for that stay instead of `n`.
- `commNeeded()`: `commissionRequired(this.bk.rentType, this.termNights)`.
- Help line (line ~135), keep `nights` as the count and use `termNights` for the label:
  ```
  `${nights} night${nights === 1 ? '' : 's'} · ${leaseLabel(termNights)} (${isFullMonth(bk.arrival, bk.departure) ? 'one full calendar month' : leaseHint(termNights)})`
  ```
- Line ~148 and the review row (~744): `leaseLabel(termNights)`.
- **Leave `nights: this.nights` in the saved booking as is** (it stays 28). Only `longTerm` changes.

## 5. `src/pages/Portfolio/Bookings/BookingDrawer.vue`

- Line ~517 `isLong()`: `return leaseNights(f.arrival, f.departure) >= 30;`
- Line ~930: `longTerm = leaseNights(f.arrival, f.departure) >= 30` (keep `nights` as is).

## 6. `src/pages/Portfolio/BulkUpload.vue`, line ~1116

`const longTerm = leaseNights(d.checkIn, d.checkOut) >= 30;`

## Not changed

- `src/lib/engine.js:200` (eZee rate engine): nights only, no calendar dates from the booking side there. Tell me if eZee stays should follow this too.
- `LEASE_HINT` / BookingsPage KPI hints ("30 to 364 nights"): could become "30 to 364 nights, or one full month". Say if you want that wording.
- Bookings already saved with `longTerm: false` for a Feb stay keep that until they are opened and saved again. Labels in the list update right away, since they read the dates.
