<template>
  <div class="field bdf" ref="root" @keydown.esc="open = false">
    <label :class="{ req }" :for="id">{{ label }}</label>
    <div class="bdf-box">
      <!-- a plain text box (dd/mm/yyyy), so no browser picker opens (Firefox ignored the hide rule); a click opens our calendar -->
      <input class="input bdf-input" :id="id" type="text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" v-model="text"
        @click="show" @change="typed" @keydown.enter.prevent="typed">
      <button type="button" class="bdf-btn" :aria-label="`Open calendar for ${label}`" :aria-expanded="String(open)" @click="open ? (open = false) : show()">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    <div class="bdf-pop" ref="pop" v-if="open" role="dialog" :aria-label="`${label} calendar`" :class="{ down }" :style="nudge ? { translate: nudge + 'px 0' } : null">
      <div class="bdf-head">
        <button type="button" class="bdf-nav" @click="step(-1)" aria-label="Previous month">&lsaquo;</button>
        <b>{{ title }}</b>
        <button type="button" class="bdf-nav" @click="step(1)" aria-label="Next month">&rsaquo;</button>
      </div>
      <div class="bdf-grid">
        <span class="bdf-wd" v-for="w in WD" :key="w">{{ w }}</span>
        <button type="button" v-for="d in days" :key="d.key" class="bdf-day"
          :class="{ out: !d.inMonth, now: d.key === todayKey, on: d.key === modelValue, booked: d.booked.length }"
          :title="d.booked.length ? `Booked: ${d.booked.join('; ')}` : ''" @click="pick(d.key)">{{ d.n }}</button>
      </div>
      <p class="bdf-note" v-if="loading">Checking booked dates…</p>
      <p class="bdf-note" v-else-if="!hasUnit">Choose the unit to see its booked dates.</p>
      <div class="bdf-foot">
        <span class="bdf-key" v-if="hasUnit && !loading"><i></i>Booked (hover for details)</span><span v-else></span>
        <span class="bdf-links"><button type="button" class="link" @click="pick(todayKey)">Today</button><button type="button" class="link" @click="pick('')">Clear</button></span>
      </div>
    </div>
    </div>
  </div>
</template>

<script>
// 4 Dec 2026 (Khairul): a date box whose calendar shades the nights already booked (Booking Form check-in and check-out).
//   <BookedDateField id="bIn" label="Check-in" req v-model="bk.arrival" :booked="ranges" :loading="busy" has-unit />
// booked: [{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' (check-out, not a booked night), label }]. Booked dates can still be picked.
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = n => String(n).padStart(2, '0');
const keyOf = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export default {
  props: { modelValue: { type: String, default: '' }, label: { type: String, default: '' }, req: { type: Boolean, default: false }, id: { type: String, default: undefined },
    booked: { type: Array, default: () => [] }, loading: { type: Boolean, default: false }, hasUnit: { type: Boolean, default: true },
    near: { type: String, default: '' } },   // the month to open on when the box is empty (e.g. check-out opens on the check-in month)
  emits: ['update:modelValue'],
  data() { return { WD, text: '', open: false, down: false, y: 0, m: 0, nudge: 0, todayKey: keyOf(new Date()) }; },
  computed: {
    title() { return `${MON[this.m]} ${this.y}`; },
    // 6 weeks from the Sunday on or before the 1st; each day with the booked stays that cover that night
    days() {
      const start = new Date(this.y, this.m, 1); start.setDate(1 - start.getDay());
      return Array.from({ length: 42 }, (_, i) => {
        const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = keyOf(dt);
        const booked = [...new Set(this.booked.filter(b => b.from && (b.from === b.to ? k === b.from : k >= b.from && k < (b.to || '9999'))).map(b => b.label))];
        return { key: k, n: dt.getDate(), inMonth: dt.getMonth() === this.m, booked };
      });
    }
  },
  watch: { modelValue: { handler(v) { this.text = this.display(v); }, immediate: true } },
  mounted() { document.addEventListener('mousedown', this.away); },
  beforeUnmount() { document.removeEventListener('mousedown', this.away); },
  methods: {
    show() {
      const base = this.modelValue || this.near || this.todayKey;
      this.y = +base.slice(0, 4); this.m = +base.slice(5, 7) - 1; this.open = true; this.keepOnScreen();
    },
    display(k) { return /^\d{4}-\d{2}-\d{2}$/.test(k || '') ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : ''; },
    // A typed date: d/m/yyyy (or with - . or spaces), or yyyy-mm-dd. Anything else goes back to the saved date.
    typed() {
      const t = this.text.trim();
      if (!t) return this.pick('');
      let m = t.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/), y, mo, d;
      if (m) [, d, mo, y] = m.map(Number); else if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, mo, d] = m.map(Number);
      const dt = m ? new Date(y, mo - 1, d) : null;
      if (!dt || dt.getMonth() !== mo - 1 || dt.getDate() !== d) { this.text = this.display(this.modelValue); return; }
      const k = keyOf(dt); this.text = this.display(k);
      if (k !== this.modelValue) this.$emit('update:modelValue', k);
      if (this.open) { this.y = dt.getFullYear(); this.m = dt.getMonth(); }
    },
    step(n) { const d = new Date(this.y, this.m + n, 1); this.y = d.getFullYear(); this.m = d.getMonth(); },
    pick(k) { this.open = false; if (k !== this.modelValue) this.$emit('update:modelValue', k); },
    away(e) { if (this.open && !this.$refs.root.contains(e.target)) this.open = false; },
    keepOnScreen() {
      this.nudge = 0; this.down = false;
      this.$nextTick(() => {
        const pop = this.$refs.pop; if (!pop) return;
        const r = pop.getBoundingClientRect(), w = document.documentElement.clientWidth, gap = 8;
        // 4 Dec 2026 (Khairul): opens upwards; only drops below the box when there is no room above (under the top bar)
        if (r.top < 90) this.down = true;
        this.nudge = Math.round(r.left < gap ? gap - r.left : r.right > w - gap ? w - gap - r.right : 0);
      });
    }
  }
};
</script>

<style scoped>
.bdf { position: relative; }
.bdf-box { position: relative; }
.bdf-input { width: 100%; padding-right: 42px; }
.bdf-btn { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; display: grid; place-items: center;
  border: 0; border-radius: 8px; background: none; color: var(--muted); cursor: pointer; }
.bdf-btn:hover { color: var(--accent); background: var(--accent-soft); }
.bdf-pop { position: absolute; left: 0; bottom: 100%; margin-bottom: 6px; z-index: 30; width: 300px; max-width: calc(100vw - 16px); padding: 12px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .12); }
.bdf-pop.down { bottom: auto; top: 100%; margin: 6px 0 0; }
.bdf-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; font-size: 15px; }
.bdf-nav { width: 30px; height: 30px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 18px; cursor: pointer; }
.bdf-nav:hover { border-color: var(--accent); color: var(--accent); }
.bdf-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; user-select: none; }
.bdf-wd { text-align: center; font-size: 11px; font-weight: 600; color: var(--muted); padding: 2px 0 4px; }
.bdf-day { height: 34px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.bdf-day:hover { background: var(--accent-soft); color: var(--accent); }
.bdf-day.out { color: var(--muted); opacity: .6; }
.bdf-day.now { border-color: var(--border); font-weight: 700; }
.bdf-day.booked { background: var(--red-soft); color: var(--red); text-decoration: line-through; text-decoration-thickness: 1px; }
.bdf-day.booked:hover { background: color-mix(in srgb, var(--red) 22%, var(--surface)); }
.bdf-day.on { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 700; text-decoration: none; }
.bdf-note { margin: 8px 0 0; font-size: 12px; color: var(--muted); }
.bdf-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 12px; }
.bdf-key { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
.bdf-key i { width: 14px; height: 14px; border-radius: 4px; background: var(--red-soft); border: 1px solid color-mix(in srgb, var(--red) 40%, transparent); }
.bdf-links { display: inline-flex; gap: 14px; }
.bdf-links .link { background: none; border: 0; cursor: pointer; padding: 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); }
</style>
