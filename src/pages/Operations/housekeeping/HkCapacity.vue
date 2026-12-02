<template>
  <!-- 2 Dec 2026 (Khairul): cleaning sessions per property (hkCapacity, lib/cleaning.js). Saved with "Save settings" on HkSettings
       (it calls saveAll() / reset() and listens to @dirty). Hard = a fixed number per session. Soft = housekeepers on the roster
       for that session, plus or minus a number. One day can be set differently on Housekeeping > Today.
       Three collapsible sections by the SAVED setting: Custom (Hard, not 2), Default (Hard 2) and Soft limit. A row stays in its
       section while being edited and moves after Save, so nothing jumps mid-edit. Default starts closed (the long one) and has a search. -->
  <section class="card hk-card">
    <div class="card-head"><h2>Cleanings per session</h2></div>
    <p class="hk-soft hk-cap-intro">How many cleanings tenants can book in one session (e.g. AM) at a property. Waiting and accepted requests both count.
      <b>Hard</b>: a fixed number. <b>Soft</b>: the housekeepers on duty that session, plus or minus a number (nobody on duty = no booking).
      Every property starts on Hard 2. To change one day only, use the Today tab.</p>

    <!-- One search for all three sections; sections with a match open while searching -->
    <input class="input hk-cap-q" type="search" v-model="q" placeholder="Search property" aria-label="Search property">
    <div class="hk-cap-sec" v-for="s in SECTIONS" :key="s.key" :class="['sec-' + s.key, { open: isOpen(s.key) }]">
      <button type="button" class="hk-cap-sh" :aria-expanded="String(isOpen(s.key))" @click="open[s.key] = !isOpen(s.key)">
        <span class="hk-cap-chev" :class="{ on: isOpen(s.key) }" aria-hidden="true">&#9656;</span>
        <b>{{ s.label }}</b><span class="hk-cap-count">{{ q.trim() ? shownOf(s.key).length + ' of ' + groups[s.key].length : groups[s.key].length }}</span>
        <span class="hk-soft hk-cap-sub">{{ s.sub }}</span>
        <span class="hk-cap-flag" v-if="groups[s.key].some(changed)">Changes not saved</span>
      </button>
      <!-- Opens and closes smoothly (grid rows 0fr <-> 1fr) -->
      <div class="hk-cap-body" :class="{ open: isOpen(s.key) }"><div class="hk-cap-inner">
        <div class="hk-cap-none" v-if="!groups[s.key].length">{{ s.empty }}</div>
        <div class="hk-cap-none" v-else-if="!shownOf(s.key).length">No property matches.</div>
        <div class="hk-cap-list" v-else>
          <div class="hk-cap-row" v-for="r in shownOf(s.key)" :key="r.id" :class="{ changed: changed(r) }">
            <span class="hk-cap-name" :title="r.name">{{ r.name }}
              <small class="hk-soft" v-if="r.dayCount">{{ r.dayCount }} day{{ r.dayCount === 1 ? '' : 's' }} set differently on Today</small></span>
            <div class="hk-cap-seg" :class="{ soft: r.mode === 'soft' }" role="group" :aria-label="'Rule for ' + r.name">
              <button type="button" :class="{ on: r.mode === 'hard' }" :aria-pressed="String(r.mode === 'hard')" @click="r.mode = 'hard'">Hard</button>
              <button type="button" :class="{ on: r.mode === 'soft' }" :aria-pressed="String(r.mode === 'soft')" @click="r.mode = 'soft'">Soft</button>
            </div>
            <span class="hk-cap-val">
              <template v-if="r.mode === 'hard'">
                <input class="input hk-cap-num" type="number" min="0" max="50" step="1" v-model.number="r.hard" :aria-label="'Cleanings per session at ' + r.name">
                <span class="hk-soft">per session</span>
              </template>
              <template v-else>
                <span class="hk-soft">On duty</span>
                <input class="input hk-cap-num" type="number" min="-50" max="50" step="1" v-model.number="r.offset" :aria-label="'Plus or minus housekeepers at ' + r.name">
              </template>
            </span>
            <span class="hk-cap-flag">{{ changed(r) ? 'Not saved' : '' }}</span>
            <span class="hk-cap-act">
              <button type="button" class="btn hk-cap-btn" v-if="changed(r)" @click="undo(r)">Undo</button>
              <button type="button" class="btn hk-cap-btn" v-if="!isDefault(r)" :aria-label="'Back to the default for ' + r.name" @click="toDefault(r)">Default</button>
            </span>
          </div>
        </div>
      </div></div>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { propRule, saveCapacity, myDay } from '@/lib/cleaning.js';

const me = useSession();
const isDefault = r => r.mode === 'hard' && r.hard === 2;
const SECTIONS = [
  { key: 'custom', label: 'Custom', sub: 'Hard, a number other than 2', empty: 'No property has a custom number. Open Default to change one.' },
  { key: 'def', label: 'Default', sub: 'Hard, 2 per session', empty: 'No property is on the default.' },
  { key: 'soft', label: 'Soft limit', sub: 'Housekeepers on duty, plus or minus a number', empty: 'No property uses Soft. Open Default or Custom and switch one to Soft.' }
];
// Which section a SAVED setting belongs to
const secOf = rule => (rule.mode === 'soft' ? 'soft' : rule.hard === 2 ? 'def' : 'custom');

export default {
  props: { properties: { type: Array, required: true }, cap: { type: Object, required: true } },
  emits: ['cap', 'dirty'],
  data() { return { SECTIONS, rows: [], q: '', open: { custom: true, def: false, soft: false }, openBefore: { custom: true, def: false, soft: false } }; },
  computed: {
    dirty() { return this.rows.some(r => this.changed(r)); },
    groups() {
      const g = { custom: [], def: [], soft: [] };
      for (const r of this.rows) g[secOf(r.saved)].push(r);
      return g;
    }
  },
  watch: {
    // A new search re-opens the sections with matches; clearing it goes back to how they were
    q(v, old) {
      if (!!v.trim() === !!old.trim()) return;
      if (v.trim()) { this.openBefore = { ...this.open }; this.open = { custom: null, def: null, soft: null }; } else this.open = { ...this.openBefore };
    },
    cap: { handler() { this.fill(); }, immediate: true },
    properties() { this.fill(); },
    dirty: { handler(v) { this.$emit('dirty', v); }, immediate: true }
  },
  methods: {
    isDefault,
    // While searching, a section with a match is open (the arrow still closes it)
    isOpen(key) { return this.q.trim() ? this.open[key] !== false && this.shownOf(key).length > 0 : !!this.open[key]; },
    shownOf(key) {
      const q = this.q.trim().toLowerCase();
      return q ? this.groups[key].filter(r => r.name.toLowerCase().includes(q)) : this.groups[key];
    },
    // Rows from the saved settings (A to Z); rows still being edited keep their edits, unless reset
    fill(keep = true) {
      const today = myDay(), old = Object.fromEntries(this.rows.map(r => [r.id, r]));
      this.rows = this.properties.map(p => {
        const c = this.cap[p.id], saved = propRule(c), o = keep ? old[p.id] : null;
        const cur = o && this.changed(o) ? { mode: o.mode, hard: o.hard, offset: o.offset } : saved;
        return { id: p.id, name: p.name, ...cur, saved, dayCount: Object.keys(c?.days || {}).filter(d => d >= today).length };
      }).sort((a, b) => a.name.localeCompare(b.name));
    },
    changed(r) { return r.mode !== r.saved.mode || (r.mode === 'hard' ? r.hard !== r.saved.hard : r.offset !== r.saved.offset); },
    toDefault(r) { r.mode = 'hard'; r.hard = 2; },
    undo(r) { r.mode = r.saved.mode; r.hard = r.saved.hard; r.offset = r.saved.offset; },
    reset() { this.fill(false); },
    // Save every changed row (called by Save settings). Throws the first problem (message names the property).
    async saveAll() {
      let n = 0;
      for (const r of this.rows.filter(x => this.changed(x))) {
        let data;
        try { data = await saveCapacity(r.id, { mode: r.mode, hard: r.hard, offset: r.offset }, this.cap[r.id], me); }
        catch (e) { e.message = `${r.name}: ${e.message}`; throw e; }
        this.$emit('cap', r.id, data);
        n++;
      }
      return n;
    }
  }
};
</script>

<style scoped>
.hk-card { margin-bottom: 16px; }
.hk-soft { color: var(--text-2); }
.hk-cap-intro { margin: 0 0 14px; font-size: 13px; }
/* Sections: plain cards in the PMS neutrals; the theme colour only on the Hard | Soft switch and "not saved" (2 Dec 2026) */
.hk-cap-sec { border: 1px solid var(--border); border-radius: 12px; margin-bottom: 10px; overflow: hidden; background: var(--surface); }
.hk-cap-sh { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 14px; border: 0; background: none; font: inherit; font-size: 14px; text-align: left; cursor: pointer;
  color: var(--text); transition: background .15s ease; }
.hk-cap-sh:hover { background: var(--head, #f6f7f9); }
.hk-cap-sh:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.hk-cap-chev { display: inline-block; width: 12px; color: var(--text-2); transition: transform .25s cubic-bezier(.2,.8,.2,1); }
.hk-cap-chev.on { transform: rotate(90deg); }
.hk-cap-count { min-width: 24px; padding: 1px 8px; border-radius: 999px; background: var(--head, #eef0f2); color: var(--text-2); font-size: 12px; font-weight: 600; text-align: center; }
.hk-cap-sub { font-size: 13px; color: var(--text-2); }
.hk-cap-sh .hk-cap-flag { margin-left: auto; }
.hk-cap-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .3s cubic-bezier(.2,.8,.2,1); }
.hk-cap-body.open { grid-template-rows: 1fr; border-top: 1px solid var(--border); }
.hk-cap-inner { min-height: 0; overflow: hidden; }
.hk-cap-body .hk-cap-row { opacity: 0; transition: opacity .25s ease; }
.hk-cap-body.open .hk-cap-row { opacity: 1; }
.hk-cap-q { display: block; width: 280px; height: 2.25rem; margin: 0 0 12px; }
.hk-cap-none { padding: 16px 14px; color: var(--text-2); font-size: 13px; }
/* Rows */
.hk-cap-row { display: grid; grid-template-columns: minmax(0, 1fr) auto 200px 70px 150px; align-items: center; gap: 12px; padding: 8px 14px; }
.hk-cap-row + .hk-cap-row { border-top: 1px solid var(--border); }
.hk-cap-row:hover { background: var(--head, #fafafa); }
.hk-cap-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 600; }
.hk-cap-name small { display: block; font-weight: 400; font-size: 12px; }
.hk-cap-row.changed .hk-cap-name { color: var(--accent); }
/* Hard | Soft switch: a theme-coloured pill that slides */
.hk-cap-seg { position: relative; display: inline-grid; grid-template-columns: 1fr 1fr; padding: 3px; border-radius: 10px; background: var(--head, #eef0f2); border: 1px solid var(--border); }
.hk-cap-seg::before { content: ''; position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc(50% - 3px); border-radius: 7px; background: var(--accent);
  box-shadow: 0 2px 6px color-mix(in srgb, var(--accent) 35%, transparent); transition: transform .25s cubic-bezier(.2,.8,.2,1); }
.hk-cap-seg.soft::before { transform: translateX(100%); }
.hk-cap-seg button { position: relative; z-index: 1; min-width: 52px; border: 0; background: none; padding: 5px 12px; border-radius: 7px; font: inherit; font-size: 13px;
  color: var(--text-2); cursor: pointer; transition: color .2s ease; }
.hk-cap-seg button.on { color: #fff; font-weight: 600; }
.hk-cap-seg button:not(.on):hover { color: var(--accent); }
.hk-cap-seg button:active { transform: scale(.96); }
.hk-cap-val { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
.hk-cap-num { width: 70px; height: 2.25rem !important; padding-top: 0; padding-bottom: 0; font-size: 14px !important; transition: border-color .15s ease, box-shadow .15s ease; }
.hk-cap-num:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.hk-cap-flag { font-size: 12px; font-weight: 600; color: var(--accent); white-space: nowrap; animation: hkFade .25s ease; }
.hk-cap-act { display: flex; gap: 6px; justify-content: flex-end; }
.hk-cap-btn { height: 2.25rem !important; padding: 0 0.75rem !important; font-size: 13px !important; }
@keyframes hkFade { from { opacity: 0; transform: translateY(2px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .hk-cap-body, .hk-cap-body .hk-cap-row, .hk-cap-seg::before, .hk-cap-chev, .hk-cap-flag { transition: none; animation: none; }
}
@media (max-width: 700px) {
  .hk-cap-row { grid-template-columns: minmax(0, 1fr) auto; }
  .hk-cap-name { grid-column: 1 / -1; }
  .hk-cap-sub { display: none; }
  .hk-cap-q { width: 100%; }
}
</style>
