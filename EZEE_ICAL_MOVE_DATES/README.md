# Next move-in / move-out from eZee's calendar link (proposal, not applied)

21 Dec 2026. Design: page "eZee iCal move dates" on the Property calendar view canvas.
Nothing in `src/`, `api/` or `vite.config.js` has been changed. Everything is in this folder.

## What it does

- **Edit unit** (Unit tab, under "Other eZee names") gets an **eZee calendar link (iCal)** box with **Test link**.
  Paste the iCal Feed URL from eZee's Room Type page. Only Directors and Accounting see it.
- **Units tab:** Next move-out / Next move-in follow the link between eZee uploads. Under each date a small line says
  where it came from:
  - **eZee:** the upload and the link agree.
  - **eZee · dates changed:** the stay was shortened in eZee after the last upload.
  - **Booked in eZee · not uploaded:** the link shows the unit booked, but the upload has no booking on those dates yet.
  - **Offline:** an offline booking.
  - **eZee upload:** the unit has no link, so the date comes from the upload, as today.
- **Click a move date:** a small panel shows the booking (number, dates, nights, source, amount), what the link and
  the upload each say, and **Open booking** for offline bookings.
- A line under the table says when eZee was last read, for how many units, and which links failed or are shared.

## What eZee's link holds (read on 21 Dec)

One "Not available" period per stretch the room type can't be sold, with dates only. There is no booking number,
guest, room or source, and the event ID changes on every read. So:

- **Which booking:** found by matching the period to the uploaded eZee and offline bookings on that unit.
- **Back-to-back stays:** eZee shows them as one period. The upload's bookings inside it give the move-out between
  them. If the upload doesn't have the second stay yet, it shows as "Booked in eZee · not uploaded".
- **Cancelled in eZee:** an uploaded eZee booking whose dates the link no longer shows stops counting as a move date.
- **Room types with several rooms** (e.g. Flexus Signature Suite): the link can't say which room. If the same link is
  saved on two or more units, the server ignores it for those units and they use the upload.
- **Offline leases also blocked in eZee** stay "Offline", with their own dates.
- **Not handled:** an eZee stay that was **extended** after the upload shows as the old move-out plus "Booked in eZee"
  from that date, because the link can't tell an extension from a new booking. The next upload puts it right.

## Files

| File | Goes to | What |
|---|---|---|
| `api/ezee-ical.js` | same path (new) | Server function. Checks the caller, reads each unit's saved link with the service account, fetches eZee (eZee links only, 10 s timeout, 5 min cache, 8 at a time), returns periods per unit. Test link mode for Edit unit. The link never goes back to the browser. |
| `src/lib/ezee-ical.js` | same path (new) | Calls the function, reads and saves the link (`units/{id}/private/ical`) with an audit line that says linked, changed or removed (never the link), and matches periods to bookings (`movesFor`, `split`). |
| `src/pages/Portfolio/Properties/tabs/UnitsTab.vue` | replaces the file | `loadOcc()` also reads the links and uses `movesFor` for linked units. Move dates become buttons with the source line. Adds the booking panel and the status line. |
| `src/pages/Portfolio/Properties/UnitDrawer.vue` | replaces the file | The link box and Test link. Save writes the link after the unit (if only the link changed, the unit itself isn't saved again). |
| `vite.config.js` | replaces the file | Adds `'ezee-ical'` to the list of api files `npm run dev` runs locally (one word). |

**No Firestore rules change.** `units/{id}/private/ical` is already covered by the existing
`match /{parent=**}/private/{docId}` rule: read and write for `finOrDir()` only.

**No new Vercel settings.** It uses the `FIREBASE_ADMIN_JSON` and `FIREBASE_API_KEY` that `api/checkouts.js` already uses.

**Who sees the dates:** the Units tab already reads them only for non-view-only roles. The server also checks the
caller has Bookings, eZee upload or Portfolio Edit access. Branch Directors only get their own properties.

## Tested (21 Dec)

- **Reading the link:** the server function read your real eZee link (1 period, 21 Dec 2026 – 5 Jan 2027).
  Firestore and sign-in were faked for this. It also:
  - refused a link that isn't eZee's (it never fetched it)
  - marked a link shared by 2 units as `shared`
  - didn't let Operations use Test link
- **Link checks:** `http://` links and look-alike hosts are refused.
- **Matching (8 cases):**
  - nothing uploaded
  - back-to-back stays split by the upload
  - a new booking right after an uploaded stay
  - shortened in eZee
  - cancelled in eZee
  - offline lease also blocked in eZee
  - offline stay plus a later eZee period
  - the access rule for who may link
- **Compiling:** `UnitsTab.vue` and `UnitDrawer.vue` compile with no template errors.
- **Not tested in the app:** that needs signing in, and the files applied to `src/`.

## To apply

1. Copy `api/ezee-ical.js` and `src/lib/ezee-ical.js` to the same paths.
2. Replace `UnitsTab.vue`, `UnitDrawer.vue` and `vite.config.js` with the copies here. They were copied from the
   current files on 21 Dec, and `git status` showed no other changes in them.
3. `npm run dev`, sign in as a Director, open a unit, paste its eZee iCal link, click **Test link**, then save
   with a reason.
4. On the Units tab, check that the unit's move dates have a source line and that clicking a date opens the panel.
