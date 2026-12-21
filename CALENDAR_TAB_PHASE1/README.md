# Calendar tab · Phase 1 (proposal, not applied)

21 Dec 2026. A read-only **Calendar** tab on Portfolio › Properties › one property, like eZee's room chart.
Design: the "Property · Calendar tab" artboard on the Property calendar view canvas.

Nothing in `src/` has been changed. Everything is in this folder for review.

## What's in this folder

| File | Goes to | What |
|---|---|---|
| `src/lib/calendar-data.js` | same path (new file) | Reads one property's eZee + offline bookings for the days on screen, lays them out per unit, works out per-night totals. |
| `src/pages/Portfolio/Properties/tabs/CalendarTab.vue` | same path (new file) | The tab: chart, filters, legend, available/occupancy rows, booking side panel. |
| `CHANGES_TO_EXISTING_FILES.md` | — | The exact edits for `portfolio-access.js` and `PropertyPage.vue` (about 6 lines). |

## How it works

- **Data:** the same reads as the Units tab (`UnitsTab.loadOcc`): `bookings` by `propertyId` + `departureMonth`
  (an index that already exists, so no new index) and `offlineBookings` by `propertyId`. Cancelled,
  `removedByHand` and "split rows" bookings are left out. It reads again when you move the dates, change
  2 weeks / 30 days, or switch property.
- **Bars:** they run from the afternoon of `arrival` to the morning of `departure`.
  - **Solid:** in house today, due out today, or already checked out.
  - **Dashed:** reserved for later.
  - **Dotted:** awaiting payment (`status: 'pending'`).
  - **Colour:** comes from the booking source (`bookingSource`, eZee `source`, otherwise Offline or eZee).
- **Double booked:** two bookings on the same night go in separate lanes. The row turns pink and says
  "Double booked?", and a red notice above the chart counts the clashes.
- **Side panel:** shows the booking number, lease type, dates, nights, source, rental amount and owner.
  - An offline booking has an **Open booking** button, which goes to `/Portfolio/bookings?property=…&id=…` (the
    same link the Dashboard uses).
  - An eZee booking is read only, because eZee is the master.
- **Guest names are not shown.** They are in private docs, and reading them per booking would be one extra read each.
- **Who sees it:** everyone who sees the Units tab's bookings. View-only roles still get Overview, Units and Owners
  only. Their units have no booking data, and the rules may not let them read bookings.

## Left for later

- Blocked dates and iCal bars (Phases 2–3).
- "+ Add booking" with the property and unit filled in: `NewBooking.vue` doesn't take a property in the address yet.
- Units tab using `calendar-data.js` too (so both share one read). Left out to keep Phase 1 to new files plus about 6 lines.
- A tutorial entry in `src/data/tutorials-pages.js`.

## How to try it

1. Copy the two new files to the same paths under `src/`.
2. Make the edits in `CHANGES_TO_EXISTING_FILES.md`.
3. `npm run dev`, open a property, click **Calendar**.
