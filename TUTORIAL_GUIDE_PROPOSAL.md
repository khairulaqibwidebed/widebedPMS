# Tutorial Guide: build proposal

**Status:** proposal only. No project file has been changed. Nothing below is built until it is approved.
**Design preview:** https://claude.ai/artifact/LopNbsorFzACM7y3ZRvpAQ (private canvas, interactive)
**Date:** 14 Dec 2026

---

## 1. What we are building

A **Tutorial Guide** page inside the PMS. It lists step-by-step tutorials by department, and each tutorial plays as an **interactive walkthrough on the real page**:

1. It goes to the page.
2. It dims the screen and highlights the real button, field or panel.
3. A tooltip explains the step, with Back, Next, Skip and Exit, "Step X of N" and a progress bar.
4. A completion screen appears at the end.

Progress is saved per employee in Firestore, under their existing sign-in.

---

## 2. What the codebase already gives us (checked in `C:\dev\Widebed\widebedPMS`)

| Need | Already there | How we use it |
|---|---|---|
| Framework | Vue 3 + Vite + Pinia + vue-router 5, Vitest | Same stack, no new libraries |
| Departments | `src/nav.js`: sidebar groups (the file calls them "department groups"): Self Service, Portfolio, Sales & Leasing, Site Ops, Accounting, Performance, Staff Center, Company Settings | Tutorial categories = these groups, plus "Getting Started" (Dashboard and Issues) |
| Who sees what | `navFor(me)`, `canOpen(meta, me)`, `can(me, perm)`, `navPerm(path)` in `src/lib/access.js`; `meta.allow` (Aircon, Housekeeping) and `meta.topOnly` in `router.js` | A tutorial is shown **only if its route passes the same check the router uses**. No second permission list. |
| Roles | `ALLOWED_ROLES` in `src/lib/firebase.js`: director, branchDirector, finance, it, hr, operations, procurement, marketing, housekeeping (+ custom roles) | Nothing new. The `ai` role is excluded, as it is everywhere else |
| Signed-in user | `useSession()` in `src/stores/session.js` (`user`, `role`, `perms`) | `uid` for progress, `me` for access |
| Per-user Firestore docs | `userPrefs/{uid}` pattern (`src/lib/theme.js`) and the rule `anyStaff() && request.auth.uid == uid` | Same pattern for a new `tutorialProgress/{uid}` |
| Offline | `persistentLocalCache` is already on in `src/lib/firebase.js` | Progress writes queue offline and sync later |
| Shell | `src/components/AppShell.vue`: icon rail (`rail`), drawer under 1024 px (`menuOpen`), folding groups (`openGroup`), CommandPalette, What's New footer | The tour overlay mounts here once. The tour asks the shell to open the right group or drawer before highlighting a sidebar item |
| Reusable UI | `ProgressRing.vue`, `Icon.vue`/`NavIcons.js`, `.btn`/`.btn-primary`, the colours and `--ease` in `app.css` | The page and tooltip use these, so the look matches the PMS |

---

## 3. Files

### New files (all additive)

| File | Purpose |
|---|---|
| `src/data/tutorials.js` | Every tutorial as **data**: id, department, title, description, minutes, difficulty, route, steps |
| `src/lib/tutorials.js` | Pure helpers: `visibleTutorials(me)`, `statusOf(progress, t)`, `placeTooltip(rect, size, viewport, prefer)`. Unit-testable, no Vue |
| `src/lib/tutorial-progress.js` | Read and write `tutorialProgress/{uid}` (Firestore) and mirror it to localStorage for instant paint (same idea as `theme.js`) |
| `src/stores/tour.js` | Pinia store: the running tour (`tutorialId`, `stepIndex`, `status`), `start()`, `next()`, `back()`, `exit()` |
| `src/components/tour/TourOverlay.vue` | Dim layer with a cut-out around the target, the highlight ring, and the tooltip. Mounted once in AppShell |
| `src/components/tour/TourTooltip.vue` | The floating card: step count, segmented progress bar, title, text, optional tip or image, Back / Next / Skip / ✕ |
| `src/components/tour/TourComplete.vue` | Completion dialog: "Tutorial complete", Up next, Repeat, Back to Tutorial Guide |
| `src/pages/Playbook/TutorialGuide.vue` | The page: summary ring, "Pick up where you left off", department cards, search, status filters, tutorial cards |
| `src/lib/__tests__/tutorials.test.js` | Tests: visibility per role and tick, status and percent, tooltip placement and flipping, the progress merge |

### Small edits to existing files (each listed in full in section 9)

| File | Change |
|---|---|
| `src/router.js` | One `page(...)` line for `/Playbook/tutorials`, open to `ALL` |
| `src/nav.js` | Add `P('Tutorial Guide', '/Playbook/tutorials', 'graduationCap')` to `READING` (Staff Center, after Business Model) |
| `src/components/NavIcons.js` | One icon (`graduationCap`), if no suitable one exists |
| `src/components/AppShell.vue` | Mount `<TourOverlay />`. Add a small `revealNav(label)` so the tour can open the right group, leave the icon rail or open the mobile drawer |
| Target pages (phase by phase) | Add `data-tour="…"` attributes to the elements a tutorial points at. These attributes do nothing else |
| `firestore.rules` | One new `match /tutorialProgress/{uid}` block (proposed text in section 6, for **you** to paste and deploy) |

---

## 4. Tutorial data (one structure, no page per tutorial)

```js
// src/data/tutorials.js
export const DEPARTMENTS = [
  { id: 'start', label: 'Getting Started', icon: 'dashboard' },
  { id: 'self', label: 'Self Service', icon: 'userCircle' },          // labels match nav.js groups
  { id: 'portfolio', label: 'Portfolio', icon: 'layers' },
  // … Sales & Leasing, Site Ops, Accounting, Performance, Staff Center, Company Settings
];

export const TUTORIALS = [
  {
    id: 'offline-booking',            // stable id: it is the progress key
    version: 1,                        // bump when steps change a lot; saved progress resets to step 0
    dept: 'portfolio',
    title: 'Add an offline booking',
    description: 'Record a walk-in or phone booking so the calendar stays right.',
    minutes: 5,
    level: 'beginner',                 // beginner | intermediate | advanced
    route: '/Portfolio/bookings',      // the access check runs on this route
    steps: [
      { target: 'nav:Bookings', title: 'Open Bookings', body: 'Bookings is in Portfolio in your sidebar.' },
      { target: '[data-tour="bookings-add"]', title: 'Click Add booking', body: '…', placement: 'bottom' },
      { route: '/Portfolio/bookings/new', target: '[data-tour="booking-form"]', title: 'Fill in the details', body: '…',
        tip: 'Fields marked * are required.', image: null },
      { target: '[data-tour="booking-save"]', title: 'Save booking', body: '…', placement: 'top' },
    ],
  },
];
```

Step fields:

- `target`: a CSS selector, or `nav:<sidebar label>` for a sidebar item. `null` shows a centred card for a step that only explains something.
- `route`: optional. The tour navigates there before the step.
- `placement`: optional preferred side: top, bottom, left or right. The tooltip flips if there is no room.
- `tip`, `image`: optional extra help.
- `need`: optional tick (for example `'bookings.edit'`). The step is skipped for someone without it, so a view-only user is never asked to press a button they don't have.

**Adding a tutorial = adding one object.** The engine, the page and progress tracking don't change.

---

## 5. The walkthrough engine

**Start:** `tour.start(id)` loads saved progress. It resumes at the last step reached, or starts at step 0 if the tutorial was completed (Repeat).

**For each step:**

1. If `step.route` differs from the current route, `router.push(step.route)`. The router's own `canOpen` guard still applies.
2. If the target is a `nav:` item, `AppShell.revealNav(label)` opens its group. On desktop it leaves the icon rail; under 1024 px it opens the drawer.
3. **Wait for the element**, because pages load lazily and read Firestore first. A `MutationObserver` plus `requestAnimationFrame` checks for up to 6 s. If it never appears, the step shows as a centred card saying "This part isn't on your screen right now". The tour never breaks.
4. Scroll the element into view (`block: 'center'`, smooth).
5. **Spotlight:** a fixed full-screen layer, `rgba(17,20,26,.6)`, with a rounded cut-out over the element's rectangle (SVG mask) and a 3 px `--brand` ring. Clicks outside the cut-out are blocked, and the highlighted element stays clickable.
6. **Tooltip placement:** use the preferred side if it fits. Otherwise flip to the opposite side, then try the other two. Keep it 16 px inside the viewport. Under 640 px wide it becomes a bottom sheet. An arrow points at the target.
7. Recalculate on `resize`, on `scroll` (capture), and through a `ResizeObserver` on the target.

**Controls:**

- Next, Back, Skip tour and ✕ (Skip and ✕ both exit and keep progress).
- Keys: `Esc` exits; `←` and `→` go back and forward (only while the tour is open, using the existing `v-esc` pattern).
- Focus moves into the tooltip; `aria-live="polite"` reads each new step.

**Saving:** after each Next, progress is saved as `max(saved, step + 1)`. After the last step it is marked done, and `TourComplete` suggests the next unfinished tutorial in the same department.

**Motion:** `--med` and `--ease` from `app.css`. With `prefers-reduced-motion`, there is no slide, only a fade.

---

## 6. Progress per employee (Firestore)

**Document:** `tutorialProgress/{uid}`

```js
{
  items: {
    'offline-booking': { step: 2, done: false, version: 1, updatedAt: <timestamp> },
    'submit-claim':    { step: 4, done: true,  version: 1, completedAt: <timestamp>, updatedAt: <timestamp> }
  },
  updatedAt: <serverTimestamp>
}
```

- **One doc per person, keyed by their Firebase Auth uid,** so progress never mixes between employees. It survives refresh and log-out.
- **Reads:** one `getDoc` when the guide or a tour opens, mirrored in localStorage per uid so the page paints at once.
- **Writes:** `setDoc(…, { merge: true })` on Next, Exit and Finish, at most one per step. Offline writes queue through the existing `persistentLocalCache`.
- **Repeat:** a completed tutorial stays `done: true` while it is replayed. Replaying never un-completes it.
- **Why not `userPrefs/{uid}`:** that doc holds appearance settings. A separate doc keeps both small and lets the rules check this shape.

**Proposed rule** (for you to review, paste into `firestore.rules` near `userPrefs`, and deploy):

```
// Tutorial Guide progress: tutorialProgress/{uid} = { items: { <tutorialId>: { step, done, version, ... } }, updatedAt }.
// Each person reads and writes only their own. No deletes (Repeat keeps history).
match /tutorialProgress/{uid} {
  allow read: if anyStaff() && request.auth.uid == uid;
  allow create, update: if anyStaff() && !isAI() && request.auth.uid == uid
    && request.resource.data.keys().hasOnly(['items', 'updatedAt'])
    && request.resource.data.items is map
    && request.resource.data.items.size() <= 200
    && request.resource.data.updatedAt == request.time;
  allow delete: if false;
}
```

Optional later: let HR and Directors read everyone's progress for an onboarding report (`|| hrOrDir()` on read). This is **not** in this proposal unless you want it.

---

## 7. Who sees which tutorials

```js
// src/lib/tutorials.js
import { router } from '@/router.js';
import { canOpen } from '@/lib/access.js';
import { ALLOWED_ROLES } from '@/lib/firebase.js';

export const canSeeTutorial = (t, me) => canOpen(router.resolve(t.route).meta, me, ALLOWED_ROLES);
export const visibleTutorials = (list, me) => list.filter(t => canSeeTutorial(t, me));
```

- This is the **same rule the router uses** to open the page. A Housekeeper sees My Cleaning Tasks; HR sees Staff Complaints; only a top Director sees Roles and Brand Logos (`topOnly`). Ticks given on Staff accounts add tutorials automatically, and unticking removes them.
- Department cards show only departments with at least one visible tutorial.
- Steps with `need` are skipped for people without that tick.

---

## 8. The page (`/Playbook/tutorials`, sidebar: Staff Center › Tutorial Guide)

It matches the preview:

- **Header:** title, one-line intro, `ProgressRing` with "X of Y completed", chips for in progress and not started.
- **Resume banner:** the most recent unfinished tutorial, with Continue.
- **Department cards:** "All departments" plus each visible department, with tutorial count, how many are done, and a mini progress bar.
- **Search:** title, description, page and department name.
- **Filters:** All tutorials, Not started, In progress, Completed, with counts.
- **Tutorial cards:** difficulty, status chip, title, description, minutes, step count, "Group › Page", progress bar, and a **Start**, **Continue · step N** or **Repeat** button.
- **Empty state:** shown when nothing matches.
- **Mobile:** cards go to one column, filters wrap, the tooltip becomes a bottom sheet.

It also appears in Ctrl K automatically, because CommandPalette reads the same nav groups.

---

## 9. Exact edits to existing files (for approval)

**`src/router.js`**: add next to the other Playbook pages:
```js
page('/Playbook/tutorials', () => import('./pages/Playbook/TutorialGuide.vue'), 'Tutorial Guide', ALL),
```

**`src/nav.js`**: extend `READING`. Every role's Staff Center already includes it:
```js
const READING = [P('SOPs', '/HR/sops', 'scrollText'), P('Onboarding', '/Playbook/onboarding', 'book'),
  P('Business Model', '/Playbook/business-model', 'briefcase'), P('Tutorial Guide', '/Playbook/tutorials', 'graduationCap')];
```

**`src/components/AppShell.vue`**:
```html
<TourOverlay />   <!-- after <CommandPalette …/> -->
```
```js
// method used by the tour store: open the group holding `label`, leave the rail, open the drawer on small screens
revealNav(label) { /* sets openGroup, rail=false (desktop) or menuOpen=true (<1024px); returns the NavItem element */ }
```
The store reaches it through a tiny `provide`/registration, so the shell's own logic is unchanged.

**Target pages:** only `data-tour="…"` attributes are added, for example:
```html
<button class="btn btn-primary" data-tour="bookings-add" @click="add">Add booking</button>
```

---

## 10. Rollout

| Phase | Scope |
|---|---|
| **1. Engine and page** | Data file, store, overlay, tooltip, completion, page, Firestore progress, rule, tests. **8 flagship tutorials**, one per department: Dashboard tour, Submit a claim, Add an offline booking, Log a tenant lead, Report an issue, Upload the eZee report, Check my performance, Create a staff account |
| **2. Full coverage** | The remaining tutorials from the preview (54 in total), one sidebar page at a time, each adding its `data-tour` attributes |
| **3. Nice to have** | "New tutorials" badge in What's New; HR onboarding report of who finished what; a first-login prompt ("Take the 2-minute tour?") |

Each phase follows the project workflow: `npm test`, then `npm run build`, then a list of changed files ready for Codex review. All git work stays with you.

---

## 11. Tests

- **Visibility:** each built-in role, a Branch Director (`topOnly` pages hidden), a custom role with ticks, the AI role (nothing).
- **Status:** not started, in progress and completed; percent; resume step; Repeat keeps `done`; a `version` bump resets progress.
- **Placement:** fits preferred side; flips when there's no room; clamps inside the viewport; bottom sheet under 640 px.
- **Progress merge:** never goes backwards; ignores unknown ids.
- **Data check:** every tutorial's `route` resolves to a real route (not the `/home` fallback), ids are unique, steps aren't empty.

---

## 12. Decisions needed from you

1. **Departments:** use the sidebar groups, as in the preview, or the six from the first brief (Front Office, Housekeeping, Management, Finance, Maintenance, HR)? The groups match how the PMS is organised today.
2. **Address and place:** `/Playbook/tutorials` under Staff Center, or a top-level item under Dashboard and Issues?
3. **HR visibility:** should HR and Directors see staff progress (adds `|| hrOrDir()` on read)?
4. **Phase 1 list:** are the 8 flagship tutorials the right ones?
5. **Step text:** do you or the department leads want to review the wording before each phase goes live?
