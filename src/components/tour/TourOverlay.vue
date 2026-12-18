<template>
  <!-- Tutorial walkthrough on the real pages (14 Dec 2026). Mounted once in AppShell; plays whatever tutorial
       stores/tour.js says. Dims the screen, leaves a hole over the element the step is about (that element stays
       clickable) and puts the step's tooltip next to it. -->
  <Teleport to="body">
    <div v-if="running && !confirmOpen" class="tour" :class="{ sheet: isSheet, 'sheet-top': isSheet && sheetTop }">
      <svg class="tour-dim" aria-hidden="true" :viewBox="`0 0 ${vw} ${vh}`" preserveAspectRatio="none">
        <defs>
          <mask id="tourHoleMask" maskUnits="userSpaceOnUse" x="0" y="0" :width="vw" :height="vh">
            <rect x="0" y="0" :width="vw" :height="vh" fill="#fff" />
            <rect v-for="(h, i) in holes" :key="i" :x="h.x" :y="h.y" :width="h.w" :height="h.h" rx="10" ry="10" fill="#000" />
          </mask>
        </defs>
        <rect x="0" y="0" :width="vw" :height="vh" fill="rgba(10,12,16,.55)" mask="url(#tourHoleMask)" />
      </svg>
      <!-- Clicks outside the lit area do nothing while the tour is open (one box around all of a step's holes) -->
      <template v-if="hole">
        <div class="tour-block" :style="{ left: 0, top: 0, width: vw + 'px', height: Math.max(0, hole.y) + 'px' }"></div>
        <div class="tour-block" :style="{ left: 0, top: hole.y + hole.h + 'px', width: vw + 'px', height: Math.max(0, vh - hole.y - hole.h) + 'px' }"></div>
        <div class="tour-block" :style="{ left: 0, top: hole.y + 'px', width: Math.max(0, hole.x) + 'px', height: hole.h + 'px' }"></div>
        <div class="tour-block" :style="{ left: hole.x + hole.w + 'px', top: hole.y + 'px', width: Math.max(0, vw - hole.x - hole.w) + 'px', height: hole.h + 'px' }"></div>
        <div v-for="(h, i) in holes" :key="'r' + i" class="tour-ring" :style="{ transform: `translate(${h.x}px, ${h.y}px)`, width: h.w + 'px', height: h.h + 'px' }"></div>
      </template>
      <div v-else class="tour-block" style="inset: 0"></div>

      <div class="tour-tip" ref="tipBox" :style="tipStyle">
        <TourTooltip ref="tip" :key="tour.tutorialId + ':' + tour.index"
          :width="tipWidth" :title="step.title" :body="step.body" :tip="step.tip" :image="step.image" :more="step.more" :example="step.example" :next="step.next" :n="tour.index + 1" :total="tour.total"
          :side="isSheet ? 'center' : pos.side" :arrow="isSheet ? null : pos.arrow" :missing="missing" :searching="searching"
          @next="onNext" @back="onBack" @skip="onSkip" @close="onExit" />
      </div>
      <div class="sr-only" aria-live="polite">{{ live }}</div>
    </div>
    <TourComplete v-if="tour.phase === 'done' && tour.tutorial && !confirmOpen" :title="tour.tutorial.title" :total="tour.total"
      :done-count="doneCount" :skipped="skipped"
      :next="upNext" :next-dept="upNextDept" @close="tour.exit()" @repeat="tour.repeat()" @start="startNext" @guide="toGuide" />
  </Teleport>
</template>

<script>
import { nextTick } from 'vue';
import { useTour } from '../../stores/tour.js';
import { useSession } from '../../stores/session.js';
import { TUTORIALS, deptById } from '../../data/tutorials.js';
import { placeTooltip, statusOf, unionRect, forPerson } from '../../lib/tutorials.js';
import { confirmState, askConfirm } from '../../lib/confirm.js';
import { canOpen } from '../../lib/access.js';
import { ALLOWED_ROLES } from '../../lib/firebase.js';
import TourTooltip from './TourTooltip.vue';
import TourComplete from './TourComplete.vue';

const PAD = 6;              // space between the element and the edge of the hole
const WAIT_MS = 6000;       // how long a step waits for its element to appear (pages load their data first)
const GUIDE = '/Playbook/tutorials';

// "a, b" is tried in the order written (a first, b only if no a is on screen); commas inside () or [] are kept
function choices(sel) {
  const out = []; let depth = 0, cur = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  return out.concat(cur.trim()).filter(Boolean);
}
// Text targets: "btn:Add owner" = a button or link whose text starts with "Add owner" (any case, not in the sidebar);
// "tab:Salary advance" = a tab with that text; "text:<css>::<text>" = any element matching css with that text.
const TEXT_KINDS = { btn: 'button, a.btn, a[role="button"], [role="button"]', tab: '[role="tab"], .tabs button, .tabs a, .seg button' };
const norm = t => (t || '').replace(/\s+/g, ' ').trim().toLowerCase();
function byText(one) {
  const m = /^(btn|tab):(.+)$/.exec(one) || /^text:(.+?)::(.+)$/.exec(one);
  if (!m) return null;
  const css = TEXT_KINDS[m[1]] || m[1], want = norm(m[2]);
  let list;
  try { list = [...document.querySelectorAll(css)]; } catch { return []; }
  return list.filter(el => !el.closest('.sidebar') && norm(el.textContent).startsWith(want));
}
// The first element matching the selector that is actually on screen (not hidden, not in a closed sidebar group).
// A form control is widened to its whole field (label and box), so the step lights up the full box.
function findVisible(sel) {
  for (const one of choices(sel)) {
    let list = byText(one);
    if (!list) try { list = document.querySelectorAll(one); } catch { continue; }
    for (const el of list) {
      if (el.closest('[inert]') || el.closest('.tour')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el.closest('.field') || el;
    }
  }
  return null;
}
// Every selector of a step that is on screen now (a step's target can be one selector or a list)
const findAll = sels => sels.map(findVisible).filter(Boolean);
const toRect = r => ({ x: r.left, y: r.top, w: r.width, h: r.height });
// The sticky top bar covers what is scrolled under it, so for page content "on screen" starts below the bar.
// A tall area keeps 0: it can't fit under the bar anyway and would be scrolled again and again.
function topEdge(el, height) {
  if (height > window.innerHeight * 0.6 || el.closest('.topbar, .sidebar, .tabbar, .modal, .drawer')) return 0;
  const bar = document.querySelector('.topbar');
  return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
}
const POPUP = '.modal, .drawer';   // a field inside one of these: the tooltip goes beside the popup, not over it
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default {
  components: { TourTooltip, TourComplete },
  data: () => ({ vw: window.innerWidth, vh: window.innerHeight, rect: null, rects: [], avoid: null, tipW: 340, tipH: 220, missing: false, searching: false, live: '' }),
  computed: {
    tour: () => useTour(),
    me: () => useSession(),
    running() { return this.tour.phase === 'running' && !!this.step; },
    // A confirm box (e.g. "Leave this payment?") sits under the tour's layer: the tour steps aside until it is answered
    confirmOpen() { return confirmState.open; },
    step() { return this.tour.step; },
    isSheet() { return this.vw < 640; },
    // Bottom sheet on phones; at the top instead when the element is in the lower half of the screen
    sheetTop() { return !!this.rect && this.rect.y + this.rect.h / 2 > this.vh / 2; },
    // One lit hole per element of the step; hole = one box around them all (for the tooltip and click blocking)
    holes() { return this.rects.map(r => this.padded(r)); },
    hole() { return this.rect ? this.padded(this.rect) : null; },
    pos() {
      // Part not found: the bottom-right corner, not the middle, so the tip never covers a form or popup
      if (this.missing && !this.hole) return { top: Math.max(12, this.vh - this.tipH - 16), left: Math.max(12, this.vw - this.tipW - 16), side: 'center', arrow: null };
      const navStep = String(this.step?.target || '').startsWith('nav:');
      // In a popup form: beside it (right, else left), so the form stays readable; the arrow points at the field
      const placement = this.avoid ? (['left', 'right'].includes(this.step?.placement) ? this.step.placement : 'right')
        : this.step?.placement || (navStep ? 'right' : 'bottom');
      return placeTooltip(this.hole, { w: this.tipW, h: this.tipH }, { w: this.vw, h: this.vh }, placement, 14, 12, this.avoid);
    },
    // Beside a popup with a little less room than usual: a narrower tooltip (down to 260px) rather than covering the popup
    tipWidth() {
      if (!this.avoid || this.isSheet) return 340;
      const a = unionRect([this.hole, this.avoid]);   // the same box placeTooltip keeps clear of
      const room = Math.max(a.x, this.vw - (a.x + a.w)) - 14 - 12;
      return room >= 340 ? 340 : room >= 262 ? Math.floor(room) - 2 : 340;
    },
    tipStyle() { return this.isSheet ? {} : { transform: `translate(${this.pos.left}px, ${this.pos.top}px)` }; },
    // Completion: the next unfinished tutorial this person can open, in the same department
    upNext() {
      const t = this.tour.tutorial;
      if (!t) return null;
      return TUTORIALS.filter(x => x.dept === t.dept && x.id !== t.id && this.canSee(x))
        .map(x => forPerson(x, this.me, this.tour.facts))
        .find(x => x && statusOf(this.tour.progress[x.id], x).status !== 'done') || null;
    },
    upNextDept() { return deptById(this.tour.tutorial?.dept)?.label || ''; },
    // What the completion screen shows: the furthest step actually reached, and whether that is short of the end
    doneCount() {
      const t = this.tour.tutorial;
      return t ? statusOf(this.tour.progress[t.id], t).step : 0;
    },
    skipped() {
      const t = this.tour.tutorial;
      return t ? statusOf(this.tour.progress[t.id], t).status !== 'done' : false;
    }
  },
  watch: {
    // Another tutorial (or a fresh start): close whatever popup is still open, e.g. a form left by the last one
    'tour.tutorialId'(id) { this.closePopup(true); this.opener = -1; this.stayPaths = {}; if (id) this.show(); },
    // Back to (or before) the step whose Next opened a popup: close it, so that step shows the page again
    'tour.index'(i) { if (this.opener >= 0 && i <= this.opener) { this.closePopup(); this.opener = -1; } this.show(); },
    // Exit, Skip or Finish: close the popup the tour opened, so the page is left as it was
    'tour.phase'(v) { if (v === 'running') this.show(); else { this.stop(); if (this.opener >= 0) this.closePopup(); this.opener = -1; } }
  },
  created() { this.els = []; this.sels = []; this.opener = -1; this.stayPaths = {}; },
  mounted() {
    this.onKey = e => {
      if (e.tourSynthetic) return;
      if (confirmState.open) return;   // the confirm box handles its own keys
      if (this.tour.phase === 'done' && e.key === 'Escape') { e.stopImmediatePropagation(); this.tour.exit(); return; }
      if (!this.running) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); this.onExit(); }
      else if (!typing && e.key === 'ArrowRight') { e.preventDefault(); this.onNext(); }
      else if (!typing && e.key === 'ArrowLeft') { e.preventDefault(); this.onBack(); }
    };
    window.addEventListener('keydown', this.onKey, true);
    if (this.running) this.show();
  },
  unmounted() { window.removeEventListener('keydown', this.onKey, true); this.stop(); },
  methods: {
    canSee(t) { return canOpen(this.$router.resolve(t.route).meta, this.me, ALLOWED_ROLES); },
    // Open the step's page, find its element, scroll to it, then keep the hole and tooltip on it every frame.
    async show() {
      if (!this.running) return;
      const token = (this.token = (this.token || 0) + 1);
      const t = this.tour.tutorial, s = this.step;
      const target = Array.isArray(s.target) ? (s.target.length ? s.target : null) : s.target || null;
      const navLabel = typeof target === 'string' && target.startsWith('nav:') ? target.slice(4) : null;
      this.els = []; this.sels = []; this.rect = null; this.rects = []; this.avoid = null; this.missing = false; this.searching = !!target;
      this.live = `Step ${this.tour.index + 1} of ${this.tour.total}: ${s.title}. ${s.body}`;
      this.loop();

      // stay: the step is on the page an earlier Next opened (e.g. one master file)
      // Any step shown again (Back) returns to the exact page it was first shown on (a list before Open records, one record)
      const idx = this.tour.index, seen = this.stayPaths[idx];
      const route = seen || (s.stay ? null : s.route || (navLabel ? null : t.route));
      if (route && (seen || route.includes('?') ? this.$route.fullPath : this.$route.path) !== route) {
        try { await this.$router.push(route); } catch {}
        if (token !== this.token) return;
      }
      // Remembered once the step has settled (a link the last Next clicked may still be opening its page)
      const remember = () => { if (!seen && token === this.token) this.stayPaths[idx] = this.$route.fullPath; };
      // A step about the whole sidebar needs it open too: below 1025px it is a closed drawer (18 Dec 2026)
      this.tour.revealNav(navLabel || (String(target).startsWith('aside.sidebar') ? 'Dashboard' : null));
      if (!target) { this.searching = false; this.focusTip(); setTimeout(remember, 600); return; }

      const sels = navLabel ? [`[data-tour-nav="${CSS.escape(navLabel)}"]`] : [].concat(target);
      const els = await this.waitFor(sels, token);
      if (token !== this.token) return;
      this.searching = false;
      if (!els.length) { this.missing = true; this.focusTip(); return; }
      remember();
      this.sels = sels; this.els = els;
      // Scroll only when it is not fully on screen (scrolling a sidebar item used to shift the whole page)
      const r = unionRect(els.map(e => toRect(e.getBoundingClientRect())));
      if (r.y < topEdge(els[0], r.h) || r.y + r.h > window.innerHeight || r.x < 0 || r.x + r.w > window.innerWidth)
        els[0].scrollIntoView({ block: r.h > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
      this.focusTip();
    },
    // Waits until every selector is on screen (pages load their data first); after WAIT_MS, takes what it found
    waitFor(sels, token) {
      const until = Date.now() + WAIT_MS;
      return new Promise(done => {
        const look = () => {
          if (token !== this.token) return done([]);
          const els = findAll(sels);
          if (els.length === sels.length || Date.now() > until) return done(els);
          setTimeout(look, 100);
        };
        look();
      });
    },
    // One check per frame: the element can move (sidebar sliding open, page loading, scrolling, resizing)
    loop() {
      if (this.raf) return;
      const same = (a, b) => (!a && !b) || (a && b && Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) < .5 && Math.abs(a.w - b.w) < .5 && Math.abs(a.h - b.h) < .5);
      // Each check runs on the next frame, or after 120 ms if frames stall (a throttled or background tab)
      const next = () => { this.raf = requestAnimationFrame(tick); this.rafT = setTimeout(tick, 120); };
      const tick = () => {
        cancelAnimationFrame(this.raf); clearTimeout(this.rafT);
        if (!this.running) { this.raf = 0; return; }
        try {
          if (this.vw !== window.innerWidth) this.vw = window.innerWidth;
          if (this.vh !== window.innerHeight) this.vh = window.innerHeight;
          // The page re-drew an element (its data loaded): look for it again, every frame until it is back
          if (this.sels.length && (this.els.length < this.sels.length || this.els.some(e => !e.isConnected))) {
            const again = findAll(this.sels);
            if (again.length) this.els = again;
            else if (this.els.some(e => !e.isConnected)) this.els = [];
          }
          const rects = this.els.map(e => toRect(e.getBoundingClientRect()));
          const rect = unionRect(rects);
          if (!same(rect, this.rect) || rects.length !== this.rects.length || rects.some((r, i) => !same(r, this.rects[i]))) { this.rect = rect; this.rects = rects; }
          // Still off screen once it has stopped moving (a sidebar group sliding open, a page loading): scroll to it
          const off = rect && (rect.y < topEdge(this.els[0], rect.h) || rect.y + rect.h > window.innerHeight || rect.x < 0 || rect.x + rect.w > window.innerWidth);
          if (off && this.stillFrames > 8 && Date.now() - (this.scrolledAt || 0) > 800) {
            this.scrolledAt = Date.now();
            // The first scroll (in show) is smooth; still off screen after it (it was cut short), jump there instead
            this.els[0].scrollIntoView({ block: rect.h > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest', behavior: 'auto' });
          }
          this.stillFrames = same(rect, this.lastRect) ? (this.stillFrames || 0) + 1 : 0;
          this.lastRect = rect;
          const panel = this.els[0]?.closest(POPUP);
          const avoid = panel ? toRect(panel.getBoundingClientRect()) : null;
          if (!same(avoid, this.avoid)) this.avoid = avoid;
          // Measure the tooltip's own box (a plain element, so this works in dev and in the build)
          const box = this.$refs.tipBox?.firstElementChild;
          if (box) { const b = box.getBoundingClientRect(); if (Math.abs(b.width - this.tipW) > 1 || Math.abs(b.height - this.tipH) > 1) { this.tipW = b.width; this.tipH = b.height; } }
        } catch { /* keep going: one bad frame must not freeze the highlight */ }
        next();
      };
      next();
    },
    padded(r) {
      const x = Math.max(0, r.x - PAD), y = Math.max(0, r.y - PAD);
      return { x, y, w: Math.min(this.vw, r.x + r.w + PAD) - x, h: Math.min(this.vh, r.y + r.h + PAD) - y };
    },
    stop() { if (this.raf) cancelAnimationFrame(this.raf); clearTimeout(this.rafT); this.raf = 0; this.els = []; this.sels = []; this.rect = null; this.rects = []; this.avoid = null; this.token = (this.token || 0) + 1; },
    focusTip() { nextTick(() => this.$refs.tip?.focusNext()); },
    onNext() {
      if (!this.running) return;
      const el = this.els?.[0];
      if (this.step.clickOnNext && el && el.isConnected) {
        if (!document.querySelector(POPUP) && this.opener < 0) this.opener = this.tour.index;   // this Next opens a popup
        el.click();
      }
      this.tour.next();
    },
    onBack() {
      if (!this.running || this.tour.index === 0) return;
      this.tour.back();   // the index watcher closes the popup when Back goes past the step that opened it
    },
    onExit() { this.tour.exit(); },
    async onSkip() {
      if (!this.running) return;
      // Nothing left to skip on the last step: treat it as finishing, same as clicking Finish would.
      if (this.tour.index >= this.tour.total - 1) { this.tour.next(); return; }
      const ok = await askConfirm({ title: 'Skip this tutorial?', message: 'What you have already seen stays saved. Pick it up again any time from the Tutorial Guide.', confirmText: 'Skip tutorial' });
      if (ok) this.tour.skip();
    },
    // Closes the popup on top (every popup closes on Escape, v-esc). any: also one the tour did not open (a new tutorial)
    closePopup(any = false) {
      if (!document.querySelector(POPUP) || (!any && this.opener < 0)) return;
      const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      e.tourSynthetic = true;
      window.dispatchEvent(e);
    },
    toGuide() { this.tour.exit(); if (this.$route.path !== GUIDE) this.$router.push(GUIDE); },
    startNext(id) { this.tour.start(id); }
  }
};
</script>

<style scoped>
.tour { position: fixed; inset: 0; z-index: 9000; pointer-events: none; }
.tour-dim { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; animation: tour-fade var(--med, .22s) ease; }
.tour-block { position: fixed; pointer-events: auto; background: transparent; }
.tour-ring { position: fixed; left: 0; top: 0; border-radius: 10px; pointer-events: none;
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--brand);
  transition: transform var(--slow, .26s) var(--ease, ease), width var(--slow, .26s) var(--ease, ease), height var(--slow, .26s) var(--ease, ease); }
.tour-tip { position: fixed; left: 0; top: 0; pointer-events: auto; z-index: 1;
  transition: transform var(--slow, .26s) var(--ease, ease); }
.tour.sheet .tour-tip { left: 12px; right: 12px; top: auto; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); transform: none; transition: none; }
.tour.sheet.sheet-top .tour-tip { top: calc(12px + env(safe-area-inset-top, 0px)); bottom: auto; }
.tour.sheet .tour-tip :deep(.tt) { width: 100%; max-width: none; }
@keyframes tour-fade { from { opacity: 0; } to { opacity: 1; } }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) {
  .tour-dim { animation: none; }
  .tour-ring, .tour-tip { transition: none; }
}
</style>
