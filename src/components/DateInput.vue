<template>
  <div class="di" ref="root" @keydown.esc="open = false">
    <!-- A plain text box (dd/mm/yyyy), so no browser picker opens; a click opens our calendar -->
    <input class="input di-input" :class="$attrs.class" :id="id" type="text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" v-model="text"
      :disabled="disabled" :required="required" :aria-label="ariaLabel || undefined" @click="show" @change="typed" @keydown.enter.prevent="typed">
    <button type="button" class="di-btn" :aria-label="'Open calendar' + (ariaLabel ? ' for ' + ariaLabel : '')" :aria-expanded="String(open)" :disabled="disabled"
      @click.prevent="open ? (open = false) : show()" tabindex="-1">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    </button>
    <!-- The calendar floats over the page (fixed, moved to <body>), so tables, drawers and scrolling popups never cut it off -->
    <Teleport to="body">
      <div class="di-pop" ref="pop" v-if="open" role="dialog" :aria-label="(ariaLabel || 'Date') + ' calendar'" :style="popStyle" @mousedown.stop @pointerdown.stop @touchstart.stop @click.stop @keydown.esc="open = false">
        <div class="di-head" v-if="view === 'day'">
          <button type="button" class="di-nav" @click="step(-1)" aria-label="Previous month">&lsaquo;</button>
          <button type="button" class="di-title" @click="view = 'month'" title="Choose a month">{{ MON[m] + ' ' + y }}</button>
          <button type="button" class="di-nav" @click="step(1)" aria-label="Next month">&rsaquo;</button>
        </div>
        <div class="di-head" v-else-if="view === 'month'">
          <button type="button" class="di-nav" @click="y--" aria-label="Previous year">&lsaquo;</button>
          <button type="button" class="di-title" @click="ys = y - 5; view = 'year'" title="Choose a year">{{ y }}</button>
          <button type="button" class="di-nav" @click="y++" aria-label="Next year">&rsaquo;</button>
        </div>
        <div class="di-head" v-else>
          <button type="button" class="di-nav" @click="ys -= 12" aria-label="Earlier years">&lsaquo;</button>
          <b class="di-title">{{ ys + ' to ' + (ys + 11) }}</b>
          <button type="button" class="di-nav" @click="ys += 12" aria-label="Later years">&rsaquo;</button>
        </div>
        <div class="di-mgrid" v-if="view === 'month'">
          <button type="button" v-for="(mn, i) in MON" :key="mn" class="di-mo" :class="{ on: val.slice(0, 7) === y + '-' + pad(i + 1), now: todayKey.slice(0, 7) === y + '-' + pad(i + 1) }"
            @click="m = i; view = 'day'">{{ mn.slice(0, 3) }}</button>
        </div>
        <div class="di-mgrid" v-else-if="view === 'year'">
          <button type="button" v-for="k in 12" :key="k" class="di-mo" :class="{ on: +val.slice(0, 4) === ys + k - 1, now: +todayKey.slice(0, 4) === ys + k - 1 }"
            @click="y = ys + k - 1; view = 'month'">{{ ys + k - 1 }}</button>
        </div>
        <div class="di-grid" v-else>
          <span class="di-wd" v-for="w in WD" :key="w">{{ w }}</span>
          <button type="button" v-for="d in days" :key="d.key" class="di-day" :disabled="outOfRange(d.key)"
            :class="{ out: !d.inMonth, now: d.key === todayKey, on: d.key === val, booked: d.booked.length }"
            :title="d.booked.length ? `Booked: ${d.booked.join('; ')}` : ''" @click="pick(d.key)">{{ d.n }}</button>
        </div>
        <template v-if="!plain && view === 'day'">
          <p class="di-note" v-if="loading">Checking booked dates…</p>
          <p class="di-note" v-else-if="!hasUnit">Choose the unit to see its booked dates.</p>
        </template>
        <div class="di-foot">
          <button type="button" class="di-link" v-if="view !== 'day'" @click="view = 'day'">Back to days</button>
          <span class="di-key" v-else-if="!plain && hasUnit && !loading"><i></i>Booked (hover for details)</span><span v-else></span>
          <span class="di-links">
            <button type="button" class="di-link" :disabled="outOfRange(todayKey)" @click="pick(todayKey)">Today</button>
            <button type="button" class="di-link" v-if="!required" @click="pick('')">Clear</button>
          </span>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script>
// 8 Dec 2026 (Khairul): the app's date box, without a label. Same calendar as the Booking Form (Sun to Sat, six weeks,
// click the title for months, then years). Use it wherever a raw <input type="date"> was:
//   <DateInput v-model="f.date" id="pDate" :min="from" :max="to" :disabled="locked" aria-label="Payment date" @change="run()" />
// Value is 'YYYY-MM-DD' or ''. class="..." goes to the text box (so table cell classes still size it).
// Booked dates (Booking Form): :booked="[{ from, to, label }]" :loading :has-unit; plain hides the booked note and key.
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = n => String(n).padStart(2, '0');
const keyOf = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export default {
  inheritAttrs: false,
  props: {
    modelValue: { type: String, default: '' }, id: { type: String, default: undefined }, ariaLabel: { type: String, default: '' },
    min: { type: String, default: '' }, max: { type: String, default: '' }, disabled: { type: Boolean, default: false }, required: { type: Boolean, default: false },
    near: { type: String, default: '' },   // the month to open on when the box is empty
    booked: { type: Array, default: () => [] }, loading: { type: Boolean, default: false }, hasUnit: { type: Boolean, default: true }, plain: { type: Boolean, default: true }
  },
  emits: ['update:modelValue', 'change'],
  data() { return { WD, MON, view: 'day', ys: 0, text: '', open: false, y: 0, m: 0, popStyle: {}, todayKey: keyOf(new Date()) }; },
  computed: {
    val() { return typeof this.modelValue === 'string' ? this.modelValue : ''; },
    // 6 weeks from the Sunday on or before the 1st; each day with the booked stays that cover that night
    days() {
      const start = new Date(this.y, this.m, 1); start.setDate(1 - start.getDay());
      return Array.from({ length: 42 }, (_, i) => {
        const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = keyOf(dt);
        const booked = this.booked.length ? [...new Set(this.booked.filter(b => b.from && (b.from === b.to ? k === b.from : k >= b.from && k < (b.to || '9999'))).map(b => b.label))] : [];
        return { key: k, n: dt.getDate(), inMonth: dt.getMonth() === this.m, booked };
      });
    }
  },
  watch: {
    modelValue: { handler() { this.text = this.display(this.val); }, immediate: true },
    disabled(v) { if (v) this.open = false; }
  },
  mounted() { document.addEventListener('mousedown', this.away); },
  beforeUnmount() { this.unwatchPlace(); document.removeEventListener('mousedown', this.away); },
  methods: {
    pad,
    show() {
      if (this.disabled) return;
      let base = this.val || this.near || this.todayKey;
      if (!this.val && this.min && base < this.min) base = this.min;
      if (!this.val && this.max && base > this.max) base = this.max;
      this.y = +base.slice(0, 4); this.m = +base.slice(5, 7) - 1; this.view = 'day';
      if (!this.open) { this.open = true; this.watchPlace(); }
      this.place();
    },
    display(k) { return /^\d{4}-\d{2}-\d{2}$/.test(k || '') ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : ''; },
    // A typed date: d/m/yyyy (or with - . or spaces), or yyyy-mm-dd. Anything else (or outside min / max) goes back.
    typed() {
      const t = this.text.trim();
      if (!t) return this.pick('');
      let m = t.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/), y, mo, d;
      if (m) [, d, mo, y] = m.map(Number); else if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, mo, d] = m.map(Number);
      const dt = m ? new Date(y, mo - 1, d) : null;
      if (!dt || dt.getMonth() !== mo - 1 || dt.getDate() !== d) { this.text = this.display(this.val); return; }
      const k = keyOf(dt);
      if (this.outOfRange(k)) { this.text = this.display(this.val); return; }
      this.text = this.display(k);
      this.set(k);
      if (this.open) { this.y = dt.getFullYear(); this.m = dt.getMonth(); }
    },
    step(n) { const d = new Date(this.y, this.m + n, 1); this.y = d.getFullYear(); this.m = d.getMonth(); },
    outOfRange(k) { return !!k && ((!!this.min && k < this.min) || (!!this.max && k > this.max)); },
    pick(k) { if (this.outOfRange(k)) return; this.open = false; this.unwatchPlace(); this.text = this.display(k); this.set(k); },
    set(k) { if (k === this.val) return; this.$emit('update:modelValue', k); this.$emit('change', k); },
    away(e) {
      if (!this.open) return;
      if (this.$refs.root?.contains(e.target) || this.$refs.pop?.contains(e.target)) return;
      this.open = false; this.unwatchPlace();
    },
    // Fixed position next to the box: above it when there is room (as the Booking Form), else below; kept on screen
    place() {
      this.$nextTick(() => {
        const box = this.$refs.root, pop = this.$refs.pop; if (!box || !pop) return;
        const r = box.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight, gap = 8;
        const pw = pop.offsetWidth, ph = pop.offsetHeight;
        const top = r.top - ph - 6 >= gap ? r.top - ph - 6 : Math.min(r.bottom + 6, Math.max(gap, h - ph - gap));
        const left = Math.min(Math.max(gap, r.left), Math.max(gap, w - pw - gap));
        this.popStyle = { top: Math.round(top) + 'px', left: Math.round(left) + 'px' };
      });
    },
    watchPlace() { window.addEventListener('scroll', this.place, true); window.addEventListener('resize', this.place); },
    unwatchPlace() { window.removeEventListener('scroll', this.place, true); window.removeEventListener('resize', this.place); }
  }
};
</script>

<style scoped>
.di { position: relative; width: 100%; min-width: 0; }
.di-input { width: 100%; padding-right: 36px; }
.di-btn { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 28px; height: 28px; display: grid; place-items: center;
  border: 0; border-radius: 7px; background: none; color: var(--muted); cursor: pointer; }
.di-btn:hover:not(:disabled) { color: var(--accent); background: var(--accent-soft); }
.di-btn:disabled { cursor: default; opacity: .5; }
.di-pop { position: fixed; z-index: 1000; width: 300px; max-width: calc(100vw - 16px); box-sizing: border-box; padding: 12px; font-size: 14px; color: var(--text);
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .14); }
.di-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; font-size: 15px; }
.di-nav { width: 30px; height: 30px; padding: 0; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 18px; line-height: 1; cursor: pointer; }
.di-nav:hover { border-color: var(--accent); color: var(--accent); }
.di-title { border: 0; background: none; padding: 4px 8px; border-radius: 6px; font: inherit; font-size: 15px; font-weight: 700; color: var(--text); }
button.di-title { cursor: pointer; }
button.di-title:hover { background: var(--accent-soft); color: var(--accent); }
.di-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; user-select: none; }
.di-wd { text-align: center; font-size: 11px; font-weight: 600; color: var(--muted); padding: 2px 0 4px; }
.di-day { height: 34px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.di-day:hover { background: var(--accent-soft); color: var(--accent); }
.di-day.out { color: var(--muted); opacity: .6; }
.di-day.now { border-color: var(--border); font-weight: 700; }
.di-day.booked { background: var(--red-soft); color: var(--red); text-decoration: line-through; text-decoration-thickness: 1px; }
.di-day.booked:hover { background: color-mix(in srgb, var(--red) 22%, var(--surface)); }
.di-day.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; text-decoration: none; opacity: 1; }
.di-day:disabled { opacity: .3; cursor: not-allowed; background: none; color: var(--muted); }
.di-mgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.di-mo { height: 44px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 14px; cursor: pointer; }
.di-mo:hover { background: var(--accent-soft); color: var(--accent); }
.di-mo.now { border-color: var(--border); font-weight: 700; }
.di-mo.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; }
.di-note { margin: 8px 0 0; font-size: 12px; color: var(--muted); }
.di-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 12px; }
.di-key { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
.di-key i { width: 14px; height: 14px; border-radius: 4px; background: var(--red-soft); border: 1px solid color-mix(in srgb, var(--red) 40%, transparent); }
.di-links { display: inline-flex; gap: 14px; }
.di-link { background: none; border: 0; cursor: pointer; padding: 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); }
.di-link:disabled { opacity: .4; cursor: not-allowed; }
</style>
