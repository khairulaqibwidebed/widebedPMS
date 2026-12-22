<template>
  <div class="dr" ref="root" @keydown.esc="close">
    <div class="dr-box" :class="{ set: from && to, open }">
      <button type="button" class="dr-main" aria-haspopup="dialog" :aria-expanded="String(open)" @click="open ? close() : show()">
        <span>{{ from && to ? shortText : placeholder }}</span>
        <svg v-if="!(from && to)" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
      <button type="button" class="dr-x" v-if="from && to" aria-label="Clear dates" @click="clear">×</button>
    </div>
    <Teleport to="body">
      <div class="dr-pop" ref="pop" v-if="open" role="dialog" :aria-label="placeholder + ' calendar'" :style="popStyle" @mousedown.stop @pointerdown.stop @touchstart.stop @click.stop @keydown.esc="close">
        <div class="dr-head" v-if="view === 'day'">
          <button type="button" class="dr-nav" @click="step(-1)" aria-label="Previous month">&lsaquo;</button>
          <button type="button" class="dr-title" @click="view = 'month'" title="Choose a month">{{ MON[m] + ' ' + y }}</button>
          <button type="button" class="dr-nav" @click="step(1)" aria-label="Next month">&rsaquo;</button>
        </div>
        <div class="dr-head" v-else>
          <button type="button" class="dr-nav" @click="y--" aria-label="Previous year">&lsaquo;</button>
          <b class="dr-title">{{ y }}</b>
          <button type="button" class="dr-nav" @click="y++" aria-label="Next year">&rsaquo;</button>
        </div>
        <div class="dr-mgrid" v-if="view === 'month'">
          <button type="button" v-for="(mn, i) in MON" :key="mn" class="dr-mo" :class="{ on: m === i }" @click="m = i; view = 'day'">{{ mn.slice(0, 3) }}</button>
        </div>
        <div class="dr-grid" v-else @mouseleave="over = ''">
          <span class="dr-wd" v-for="w in WD" :key="w">{{ w }}</span>
          <template v-for="(d, i) in days" :key="d.key || 'gap' + i">
            <button type="button" v-if="d.key" class="dr-day" :disabled="!!min && d.key < min" :aria-pressed="d.key === a || d.key === b"
              :class="{ now: d.key === todayKey, in: a && b && d.key > a && d.key < b, on: d.key === a || d.key === b }"
              @mouseenter="over = d.key" @click="pick(d.key)">{{ d.n }}</button>
            <span v-else></span>
          </template>
        </div>
        <div class="dr-foot">
          <span class="dr-hint">{{ !a ? (plain ? 'Pick the first date' : 'Pick check-in') : start || !to ? (plain ? 'Pick the last date' : 'Pick check-out') : shortText }}</span>
          <button type="button" class="dr-link" v-if="start || from" @click="clear">Clear</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script>
// 22 Dec 2026 (Khairul): one box for a stay, looking like DateInput. The first click is check-in, the second check-out.
//   <DateRange v-model:from="from" v-model:to="to" :min="today" />
// plain = a date filter rather than a stay: one day may be both ends, and no nights are counted.
// Both values are 'YYYY-MM-DD' or ''. They are only sent once both are picked, so a half-picked range changes nothing.
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = n => String(n).padStart(2, '0');
const keyOf = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export default {
  props: { from: { type: String, default: '' }, to: { type: String, default: '' }, min: { type: String, default: '' }, placeholder: { type: String, default: 'Check availability' }, plain: { type: Boolean, default: false } },
  emits: ['update:from', 'update:to'],
  data() { return { WD, MON, open: false, view: 'day', y: 0, m: 0, start: '', over: '', popStyle: {}, todayKey: keyOf(new Date()) }; },
  computed: {
    // The two ends to highlight: the pick in progress (following the pointer), else the saved range
    a() { return this.start || this.from; },
    b() { return this.start ? (this.over > this.start ? this.over : '') : this.to; },
    // The month's days, with blanks before the 1st
    days() {
      const gap = new Date(this.y, this.m, 1).getDay(), last = new Date(this.y, this.m + 1, 0).getDate();
      return [...Array.from({ length: gap }, () => ({ key: '' })), ...Array.from({ length: last }, (_, i) => ({ key: keyOf(new Date(this.y, this.m, i + 1)), n: i + 1 }))];
    },
    shortText() {
      if (!this.from || !this.to) return '';
      const day = k => `${+k.slice(8, 10)} ${MON[+k.slice(5, 7) - 1].slice(0, 3)}`, yr = this.to.slice(0, 4);
      if (this.plain) {
        const y = k => (k.slice(0, 4) === this.todayKey.slice(0, 4) ? '' : ' ' + k.slice(0, 4));
        return this.from === this.to ? day(this.from) + y(this.from) : `${day(this.from)}${y(this.from) === y(this.to) ? '' : y(this.from)} → ${day(this.to)}${y(this.to)}`;
      }
      const nights = Math.round((Date.parse(this.to) - Date.parse(this.from)) / 864e5);
      return `${day(this.from)} → ${day(this.to)}${yr === this.todayKey.slice(0, 4) ? '' : ' ' + yr} · ${nights} night${nights === 1 ? '' : 's'}`;
    }
  },
  mounted() { document.addEventListener('mousedown', this.away); },
  beforeUnmount() { this.unwatchPlace(); document.removeEventListener('mousedown', this.away); },
  methods: {
    show() {
      const base = this.from || this.todayKey;
      this.y = +base.slice(0, 4); this.m = +base.slice(5, 7) - 1; this.view = 'day'; this.start = ''; this.over = '';
      this.open = true;
      window.addEventListener('scroll', this.place, true); window.addEventListener('resize', this.place);
      this.place();
    },
    close() { this.open = false; this.start = ''; this.over = ''; this.unwatchPlace(); },
    clear() { this.$emit('update:from', ''); this.$emit('update:to', ''); this.close(); },
    // A second click on or before the first one starts again from there
    pick(k) {
      if (!this.start || k < this.start || (k === this.start && !this.plain)) { this.start = k; this.over = ''; return; }
      this.$emit('update:from', this.start); this.$emit('update:to', k); this.close();
    },
    step(n) { const d = new Date(this.y, this.m + n, 1); this.y = d.getFullYear(); this.m = d.getMonth(); },
    away(e) { if (this.open && !this.$refs.root?.contains(e.target) && !this.$refs.pop?.contains(e.target)) this.close(); },
    // Under the box, kept on screen; above it when there is no room below
    place() {
      this.$nextTick(() => {
        const box = this.$refs.root, pop = this.$refs.pop; if (!box || !pop) return;
        const r = box.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight, gap = 8;
        const pw = pop.offsetWidth, ph = pop.offsetHeight;
        const top = r.bottom + 6 + ph <= h - gap ? r.bottom + 6 : r.top - ph - 6 >= gap ? r.top - ph - 6 : Math.max(gap, h - ph - gap);
        this.popStyle = { top: Math.round(top) + 'px', left: Math.round(Math.min(Math.max(gap, r.left), Math.max(gap, w - pw - gap))) + 'px' };
      });
    },
    unwatchPlace() { window.removeEventListener('scroll', this.place, true); window.removeEventListener('resize', this.place); }
  }
};
</script>

<style scoped>
.dr { min-width: 0; }
.dr-box { display: flex; align-items: center; height: 40px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.dr-box.open, .dr-box:hover, .dr-box:focus-within { border-color: var(--accent); }
.dr-box.set { border-color: var(--accent); background: var(--accent-soft); font-weight: 700; }
.dr-main { flex: 1; min-width: 0; height: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 12px; border: 0; background: none; color: var(--muted); font: inherit; font-size: 13px; text-align: left; white-space: nowrap; cursor: pointer; }
.dr-box.set .dr-main { color: var(--text); }
.dr-x { width: 32px; height: 32px; margin-right: 4px; border: 0; border-radius: 7px; background: none; color: var(--muted); font-size: 18px; cursor: pointer; }
.dr-x:hover { color: var(--accent); }
.dr-pop { position: fixed; z-index: 1000; width: 300px; max-width: calc(100vw - 16px); box-sizing: border-box; padding: 12px; font-size: 14px; color: var(--text);
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .14); }
.dr-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.dr-nav { width: 30px; height: 30px; padding: 0; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 18px; line-height: 1; cursor: pointer; }
.dr-nav:hover { border-color: var(--accent); color: var(--accent); }
.dr-title { border: 0; background: none; padding: 4px 8px; border-radius: 6px; font: inherit; font-size: 15px; font-weight: 700; color: var(--text); }
button.dr-title { cursor: pointer; }
button.dr-title:hover { background: var(--accent-soft); color: var(--accent); }
.dr-grid { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 3px; user-select: none; }
.dr-wd { text-align: center; font-size: 11px; font-weight: 600; color: var(--muted); padding: 2px 0 4px; }
.dr-day { height: 34px; padding: 0; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.dr-day:hover { background: var(--accent-soft); color: var(--accent); }
.dr-day.now { border-color: var(--border); font-weight: 700; }
.dr-day.in { background: var(--accent-soft); border-radius: 0; }
.dr-day.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.dr-day:disabled { opacity: .3; cursor: not-allowed; background: none; color: var(--muted); }
.dr-mgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.dr-mo { height: 44px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text); font: inherit; cursor: pointer; }
.dr-mo:hover { background: var(--accent-soft); color: var(--accent); }
.dr-mo.on { background: var(--accent); color: #fff; font-weight: 700; }
.dr-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 12px; }
.dr-hint { color: var(--muted); }
.dr-link { background: none; border: 0; padding: 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); cursor: pointer; }
</style>
