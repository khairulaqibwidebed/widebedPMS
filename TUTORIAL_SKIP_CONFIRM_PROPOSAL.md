# Proposal: confirm before skipping a tutorial, then show the same "done" screen

**Problem:** clicking **Skip tour** in a tutorial step exits straight away (`TourTooltip.vue` emits `skip` → `TourOverlay.onExit()` → `tour.exit()`). No confirmation, no summary — the tour just vanishes, unlike finishing a tutorial normally (which shows `TourComplete.vue`: "Tutorial complete", the step count, and **Repeat tutorial** / **Up next** / **Back to Tutorial Guide**).

**New behaviour:** clicking **Skip tour** asks "Skip this tutorial?" (the app's own themed confirm, `askConfirm`, same one used everywhere else — e.g. `DriveFiles.vue`, `MyClaims.vue`). On **No**, nothing changes, the step stays open. On **Yes**, the tour ends and shows the same completion screen as finishing does, with wording and a progress bar that reflect what was actually seen (not claimed 100% if steps were skipped), and the same three ways on: **Repeat tutorial**, **Up next** (if another tutorial in the department isn't done), **Back to Tutorial Guide**.

One small refinement: skipping on the **last** step (the person has read it, just didn't click Finish) completes the tutorial instead of leaving it one step short — there is nothing left to skip.

The **X** ("Exit tutorial") button and the **Esc** key are left as instant exits, same as today — only the **Skip tour** text link gets the confirm step. Say if you'd rather have X/Esc ask too.

---

## 1. `src/lib/confirm.js` — no change, reusing what's there

`askConfirm({ title, message, confirmText })` already returns a Promise<boolean>; that's all this needs.

## 2. `src/stores/tour.js` — a `skip` action

```js
    repeat() { const id = this.tutorialId; if (!id) return; this.tutorialId = id; this.index = 0; this.phase = 'running'; },
    // Skip tour, confirmed (TourOverlay.onSkip): ends the tour where it stands. Steps already passed stay recorded
    // by record() in next(); this does not mark the rest as seen, so the Tutorial Guide still shows it as in progress.
    skip() { if (this.phase === 'running') this.phase = 'done'; },
```
(added right after `repeat()`)

## 3. `src/components/tour/TourOverlay.vue`

Import `askConfirm` alongside the existing `confirmState` import:
```js
import { confirmState, askConfirm } from '../../lib/confirm.js';
```

Give the tooltip its own skip handler instead of reusing `onExit`, and pass the actual progress down to `TourComplete`:
```html
    <TourComplete v-if="tour.phase === 'done' && tour.tutorial && !confirmOpen" :title="tour.tutorial.title" :total="tour.total"
      :done-count="doneCount" :skipped="skipped"
      :next="upNext" :next-dept="upNextDept" @close="tour.exit()" @repeat="tour.repeat()" @start="startNext" @guide="toGuide" />
```
```html
          @next="onNext" @back="onBack" @skip="onSkip" @close="onExit" />
```
(was `@skip="onExit"`)

New computed properties, next to `upNext` / `upNextDept`:
```js
    // What the completion screen shows: the furthest step actually reached, and whether that is short of the end
    doneCount() {
      const t = this.tour.tutorial;
      return t ? statusOf(this.tour.progress[t.id], t).step : 0;
    },
    skipped() {
      const t = this.tour.tutorial;
      return t ? statusOf(this.tour.progress[t.id], t).status !== 'done' : false;
    }
```
(`statusOf` is already imported from `lib/tutorials.js` on this file's import line.)

New method, next to `onExit()`:
```js
    async onSkip() {
      if (!this.running) return;
      // Nothing left to skip on the last step: treat it as finishing, same as clicking Finish would.
      if (this.tour.index >= this.tour.total - 1) { this.tour.next(); return; }
      const ok = await askConfirm({ title: 'Skip this tutorial?', message: 'What you have already seen stays saved. Pick it up again any time from the Tutorial Guide.', confirmText: 'Skip tutorial' });
      if (ok) this.tour.skip();
    },
```

## 4. `src/components/tour/TourComplete.vue`

```js
  props: { title: String, total: Number, doneCount: { type: Number, default: 0 }, skipped: Boolean, next: Object, nextDept: String },
```
(was `props: { title: String, total: Number, next: Object, nextDept: String }`)

```html
      <div>
        <h2 id="tcTitle">{{ skipped ? 'Tutorial skipped' : 'Tutorial complete' }}</h2>
        <p v-if="!skipped">You finished <b>{{ title }}</b>. It now shows as completed in your Tutorial Guide, and you can repeat it any time.</p>
        <p v-else>You skipped the rest of <b>{{ title }}</b>. It stays where you left off — come back from the Tutorial Guide any time.</p>
      </div>
      <div class="tc-prog">
        <div class="tc-prog-row"><span>{{ `${doneCount} of ${total} steps` }}</span><b>{{ pct }}%</b></div>
        <div class="tc-track"><div class="tc-bar" :style="{ width: pct + '%' }"></div></div>
      </div>
```
(was the fixed `${total} of ${total} steps` / `100%` / full-width `.tc-bar`)

Computed, added to the `<script>` block:
```js
  computed: { pct() { return this.total ? Math.round((this.doneCount / this.total) * 100) : 0; } },
```

CSS: `.tc-bar` becomes the fill inside a track, instead of a fixed full-width bar:
```css
.tc-track { height: 6px; border-radius: 3px; background: var(--chip); overflow: hidden; }
.tc-bar { height: 100%; background: var(--green); transition: width var(--med, .22s) var(--ease, ease); }
```
(was `.tc-bar { height: 6px; border-radius: 3px; background: var(--green); }`)

---

Say the word and I'll apply this for real.
