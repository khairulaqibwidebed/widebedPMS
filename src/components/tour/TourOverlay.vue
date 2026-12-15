<template>
  <!-- Tutorial walkthrough on the real pages (14 Dec 2026). Mounted once in AppShell; plays whatever tutorial
       stores/tour.js says. Dims the screen, leaves a hole over the element the step is about (that element stays
       clickable) and puts the step's tooltip next to it. -->
  <Teleport to="body">
    <div v-if="running" class="tour" :class="{ sheet: isSheet, 'sheet-top': isSheet && sheetTop }">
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
          :width="tipWidth" :title="step.title" :body="step.body" :tip="step.tip" :image="step.image" :n="tour.index + 1" :total="tour.total"
          :side="isSheet ? 'center' : pos.side" :arrow="isSheet ? null : pos.arrow" :missing="missing" :searching="searching"
          @next="onNext" @back="onBack" @skip="onExit" @close="onExit" />
      </div>
      <div class="sr-only" aria-live="polite">{{ live }}</div>
    </div>
    <TourComplete v-if="tour.phase === 'done' && tour.tutorial" :title="tour.tutorial.title" :total="tour.total"
      :next="upNext" :next-dept="upNextDept" @close="tour.exit()" @repeat="tour.repeat()" @start="startNext" @guide="toGuide" />
  </Teleport>
</template>

<script>
import { nextTick } from 'vue';
import { useTour } from '../../stores/tour.js';
import { useSession } from '../../stores/session.js';
import { TUTORIALS, deptById } from '../../data/tutorials.js';
import { placeTooltip, statusOf, unionRect } from '../../lib/tutorials.js';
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
// The first element matching the selector that is actually on screen (not hidden, not in a closed sidebar group).
// A form control is widened to its whole field (label and box), so the step lights up the full box.
function findVisible(sel) {
  for (const one of choices(sel)) {
    let list;
    try { list = document.querySelectorAll(one); } catch { continue; }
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
const POPUP = '.modal, .drawer';   // a field inside one of these: the tooltip goes beside the popup, not over it
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default {
  components: { TourTooltip, TourComplete },
  data: () => ({ vw: window.innerWidth, vh: window.innerHeight, rect: null, rects: [], avoid: null, tipW: 340, tipH: 220, missing: false, searching: false, live: '' }),
  computed: {
    tour: () => useTour(),
    me: () => useSession(),
    running() { return this.tour.phase === 'running' && !!this.step; },
    step() { return this.tour.step; },
    isSheet() { return this.vw < 640; },
    // Bottom sheet on phones; at the top instead when the element is in the lower half of the screen
    sheetTop() { return !!this.rect && this.rect.y + this.rect.h / 2 > this.vh / 2; },
    // One lit hole per element of the step; hole = one box around them all (for the tooltip and click blocking)
    holes() { return this.rects.map(r => this.padded(r)); },
    hole() { return this.rect ? this.padded(this.rect) : null; },
    pos() {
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
      return TUTORIALS.find(x => x.dept === t.dept && x.id !== t.id && this.canSee(x) && statusOf(this.tour.progress[x.id], x).status !== 'done') || null;
    },
    upNextDept() { return deptById(this.tour.tutorial?.dept)?.label || ''; }
  },
  watch: {
    'tour.tutorialId'() { this.show(); },
    'tour.index'() { this.show(); },
    'tour.phase'(v) { if (v === 'running') this.show(); else this.stop(); }
  },
  created() { this.els = []; this.sels = []; },
  mounted() {
    this.onKey = e => {
      if (e.tourSynthetic) return;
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

      const route = s.route || (navLabel ? null : t.route);
      if (route && this.$route.path !== route) {
        try { await this.$router.push(route); } catch {}
        if (token !== this.token) return;
      }
      this.tour.revealNav(navLabel);
      if (!target) { this.searching = false; this.focusTip(); return; }

      const sels = navLabel ? [`[data-tour-nav="${CSS.escape(navLabel)}"]`] : [].concat(target);
      const els = await this.waitFor(sels, token);
      if (token !== this.token) return;
      this.searching = false;
      if (!els.length) { this.missing = true; this.focusTip(); return; }
      this.sels = sels; this.els = els;
      // Scroll only when it is not fully on screen (scrolling a sidebar item used to shift the whole page)
      const r = unionRect(els.map(e => toRect(e.getBoundingClientRect())));
      if (r.y < 0 || r.y + r.h > window.innerHeight || r.x < 0 || r.x + r.w > window.innerWidth)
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
      const tick = () => {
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
          const off = rect && (rect.y < 0 || rect.y + rect.h > window.innerHeight || rect.x < 0 || rect.x + rect.w > window.innerWidth);
          if (off && this.stillFrames > 8 && Date.now() - (this.scrolledAt || 0) > 800) {
            this.scrolledAt = Date.now();
            this.els[0].scrollIntoView({ block: rect.h > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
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
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    },
    padded(r) {
      const x = Math.max(0, r.x - PAD), y = Math.max(0, r.y - PAD);
      return { x, y, w: Math.min(this.vw, r.x + r.w + PAD) - x, h: Math.min(this.vh, r.y + r.h + PAD) - y };
    },
    stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.els = []; this.sels = []; this.rect = null; this.rects = []; this.avoid = null; this.token = (this.token || 0) + 1; },
    focusTip() { nextTick(() => this.$refs.tip?.focusNext()); },
    onNext() {
      if (!this.running) return;
      const el = this.els?.[0];
      if (this.step.clickOnNext && el && el.isConnected) el.click();
      this.tour.next();
    },
    onBack() {
      if (!this.running || this.tour.index === 0) return;
      if (this.step.closeOnBack) {   // close the popup an earlier Next opened (every popup closes on Escape, v-esc)
        const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
        e.tourSynthetic = true;
        window.dispatchEvent(e);
      }
      this.tour.back();
    },
    onExit() { this.tour.exit(); },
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
