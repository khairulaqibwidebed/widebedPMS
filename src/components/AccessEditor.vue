<template>
  <!-- 28 Dec 2026 (Khairul): the page access editor on Roles and Staff accounts. Groups down the left (folding sections on
       phones), one button per level, search, "Given only", Set all per group and Copy from role. -->
  <div class="ae">
    <div class="ae-tools">
      <input type="search" class="input ae-search" v-model="q" placeholder="Search pages" aria-label="Search pages" @keydown.enter.prevent>
      <div class="ae-chips" role="group" aria-label="Which pages to show">
        <button type="button" :class="{ on: !givenOnly }" :aria-pressed="String(!givenOnly)" @click="givenOnly = false">All</button>
        <button type="button" :class="{ on: givenOnly }" :aria-pressed="String(givenOnly)" @click="givenOnly = true">{{ `Given only (${given})` }}</button>
      </div>
      <OptionPicker v-if="copyOptions.length && !disabled" class="ae-copy" model-value="" :options="copyOptions" display="Copy from role" label="Copy from role" searchable @update:model-value="copy($event)" />
    </div>

    <p class="help" v-if="!shown.length">{{ q ? 'No page matches.' : 'No page is given yet.' }}</p>
    <div class="ae-main" :class="{ filtering }" v-else>
      <nav class="ae-nav" v-if="!filtering" aria-label="Page groups">
        <button type="button" v-for="g in shown" :key="g.name" :class="{ on: g.name === current }" :aria-current="g.name === current ? 'true' : null" @click="active = g.name">
          <span>{{ g.name }}</span><small>{{ `${g.given} of ${g.total}` }}</small>
        </button>
      </nav>
      <div class="ae-pane">
        <section v-for="g in shown" :key="g.name" class="ae-sec" :class="{ active: g.name === current, open: filtering || open === g.name }">
          <button type="button" class="ae-acc" :aria-expanded="String(filtering || open === g.name)" @click="open = open === g.name ? '' : g.name">
            <span>{{ g.name }}</span><small>{{ `${g.given} of ${g.total}` }}</small>
          </button>
          <div class="ae-body">
            <div class="ae-head">
              <h4>{{ g.name }}</h4>
              <div class="ae-all" v-if="!disabled">
                <span>Set all:</span>
                <button type="button" class="link" @click="setAll(g, 'none')">None</button>
                <button type="button" class="link" @click="setAll(g, 'view')">View</button>
                <button type="button" class="link" @click="setAll(g, 'full')">Full</button>
              </div>
            </div>
            <p class="help ae-note" v-if="notes[g.name]">{{ notes[g.name] }}</p>
            <div class="ae-row" v-for="row in g.rows" :key="row.id" :class="{ on: levelOf(row) !== 'none', sub: row.sub }">
              <div class="ae-text">
                <b>{{ row.label }}</b>
                <small v-if="row.help">{{ row.help }}</small>
                <small class="ae-mark" v-if="base && level(modelValue, row) !== level(base, row)">{{ `Changed (role: ${text(row, level(base, row))})` }}</small>
                <small class="ae-mark" v-if="included[row.id]">Included by role</small>
                <small class="ae-mark" v-else-if="locked[row.id]">{{ locked[row.id] }}</small>
              </div>
              <div class="ae-seg" :class="{ fixed: included[row.id] }" role="radiogroup" :aria-label="`${row.label} access`">
                <button type="button" role="radio" v-for="lv in levelsOf(row)" :key="lv" :aria-checked="String(levelOf(row) === lv)" :class="{ on: levelOf(row) === lv, none: lv === 'none' }"
                  :disabled="disabled || !!included[row.id] || !!locked[row.id]" @click="set(row, lv)">{{ text(row, lv) }}</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script>
import OptionPicker from '@/components/OptionPicker.vue';
import { PAGES, levelsOf, rowLevel, setRowLevel } from '@/lib/access.js';

export default {
  components: { OptionPicker },
  props: {
    modelValue: { type: Array, default: () => [] },
    rows: { type: Array, required: true },               // ACCESS_ROWS or AI_ROWS
    notes: { type: Object, default: () => ({}) },        // group name > one line
    base: { type: Array, default: null },                // the role's usual ticks, to mark what is changed for one person
    disabled: { type: Boolean, default: false },
    locked: { type: Object, default: () => ({}) },       // row id > why it can't be changed here
    included: { type: Object, default: () => ({}) },     // row id > level the role already gives, whatever is ticked
    copyOptions: { type: Array, default: () => [] }      // [{ value, label, perms }]
  },
  emits: ['update:modelValue'],
  data() { return { q: '', givenOnly: false, active: '', open: '' }; },
  computed: {
    filtering() { return !!this.q.trim() || this.givenOnly; },
    given() { return this.rows.filter(r => this.levelOf(r) !== 'none').length; },
    shown() {
      const k = this.q.trim().toLowerCase(), groups = [];
      for (const row of this.rows) {
        let g = groups.find(x => x.name === row.group);
        if (!g) groups.push(g = { name: row.group, rows: [], total: 0, given: 0 });
        g.total++;
        if (this.levelOf(row) !== 'none') g.given++;
        if (k && !`${row.label} ${row.help || ''} ${row.group}`.toLowerCase().includes(k)) continue;
        if (this.givenOnly && this.levelOf(row) === 'none') continue;
        g.rows.push(row);
      }
      return groups.filter(g => g.rows.length);
    },
    current() { return this.shown.some(g => g.name === this.active) ? this.active : this.shown[0]?.name || ''; }
  },
  methods: {
    levelsOf,
    level: rowLevel,
    levelOf(row) { return this.included[row.id] || rowLevel(this.modelValue, row); },
    // A page with one level reads "Full": opening it is full use
    text(row, lv) {
      if (lv === 'none') return 'None';
      if (lv === 'edit') return 'Full';
      return !row.ai && PAGES.find(p => p.key === row.keys[0])?.viewOnly ? 'Full' : 'View';
    },
    set(row, lv) { this.$emit('update:modelValue', setRowLevel(this.modelValue, row, lv)); },
    // None and Full apply to every row; View only to rows that have a separate View level
    setAll(g, to) {
      let perms = this.modelValue;
      for (const row of g.rows) {
        if (this.locked[row.id] || this.included[row.id]) continue;
        const lv = levelsOf(row);
        const target = to === 'none' ? 'none' : to === 'full' ? lv[lv.length - 1] : (row.ai || lv.length === 3) ? 'view' : null;
        if (target) perms = setRowLevel(perms, row, target);
      }
      this.$emit('update:modelValue', perms);
    },
    // Replace the ticks with another role's usual pages; locked rows stay as they are
    copy(id) {
      const from = this.copyOptions.find(o => o.value === id); if (!from) return;
      let perms = this.modelValue;
      for (const row of this.rows) {
        if (this.locked[row.id]) continue;
        perms = setRowLevel(perms, row, rowLevel(from.perms, row));
      }
      this.$emit('update:modelValue', perms);
    }
  }
};
</script>

<style scoped>
.ae-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.ae-search { flex: 1 1 180px; width: auto; min-width: 0; }
.ae-chips { display: flex; gap: 4px; }
.ae-chips button { border: 1px solid var(--border); background: var(--surface); color: var(--text-2); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.ae-chips button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.ae-copy { flex: 0 1 190px; }
.ae-main { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 16px; align-items: start; }
.ae-main.filtering { grid-template-columns: minmax(0, 1fr); }
.ae-nav { position: sticky; top: 0; display: flex; flex-direction: column; gap: 2px; }
.ae-nav button { display: flex; justify-content: space-between; align-items: center; gap: 8px; border: 0; background: none; border-radius: 8px; padding: 8px 10px; font: inherit; font-size: 13px; text-align: left; color: var(--text-2); cursor: pointer; }
.ae-nav button:hover { background: var(--hover); }
.ae-nav button.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.ae-nav small, .ae-acc small { font-size: 11px; font-weight: 400; color: var(--muted); white-space: nowrap; }
.ae-acc { display: none; }
.ae-main:not(.filtering) .ae-sec:not(.active) { display: none; }
.ae-main.filtering .ae-sec + .ae-sec { margin-top: 16px; }
.ae-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 12px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
.ae-head h4 { margin: 0; font-size: 14px; }
.ae-all { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); }
.ae-note { margin: 6px 0 0; }
.ae-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.ae-row:last-child { border-bottom: 0; }
.ae-row.sub { padding-left: 24px; }
.ae-text { min-width: 0; overflow-wrap: anywhere; }
.ae-text b { display: block; font-size: 13px; font-weight: 500; }
.ae-row.on .ae-text b { font-weight: 600; }
.ae-text small { display: block; font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.35; }
.ae-text .ae-mark { color: var(--accent); font-size: 11px; }
.ae-seg { display: flex; flex: none; background: var(--chip); border-radius: 8px; padding: 3px; gap: 2px; }
.ae-seg button { border: 0; background: none; border-radius: 6px; min-width: 52px; padding: 5px 8px; font: inherit; font-size: 12px; font-weight: 500; color: var(--text-2); cursor: pointer; }
.ae-seg button.on { background: var(--accent); color: #fff; font-weight: 600; }
.ae-seg button.on.none { background: var(--surface); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,.12); }
.ae-seg button:disabled { cursor: not-allowed; opacity: .55; }
.ae-seg.fixed { background: none; border: 1px dashed var(--border); padding: 2px; }
@media (max-width: 720px) {
  .ae-copy { flex: 1 1 100%; }
  .ae-main { display: block; }
  .ae-nav { display: none; }
  .ae-main:not(.filtering) .ae-sec:not(.active), .ae-sec { display: block; }
  .ae-sec { border: 1px solid var(--border); border-radius: 10px; margin-top: 8px; }
  .ae-main.filtering .ae-sec + .ae-sec { margin-top: 8px; }
  .ae-acc { display: flex; justify-content: space-between; align-items: center; width: 100%; border: 0; background: none; padding: 12px; font: inherit; font-size: 13px; font-weight: 600; color: var(--text); cursor: pointer; }
  .ae-body { display: none; padding: 0 12px 4px; }
  .ae-sec.open .ae-body { display: block; }
  .ae-head h4 { display: none; }
  .ae-row { flex-wrap: wrap; gap: 8px; }
  .ae-row.sub { padding-left: 12px; }
  .ae-seg button { min-height: 34px; }
}
</style>
