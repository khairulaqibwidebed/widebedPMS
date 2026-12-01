<template>
  <div class="pc">
    <div class="pc-head">
      <div class="pc-now">
        <span class="pc-big">{{ rmText(last?.price) }}</span>
        <span class="pc-chg" :class="trend.tone" v-if="trend.text">{{ trend.text }}</span>
      </div>
      <div class="pc-toggle" role="group" aria-label="Show">
        <button type="button" :aria-pressed="String(mode === 'each')" :class="{ on: mode === 'each' }" @click="mode = 'each'">Every purchase</button>
        <button type="button" :aria-pressed="String(mode === 'year')" :class="{ on: mode === 'year' }" @click="mode = 'year'">Yearly average</button>
        <button type="button" :aria-pressed="String(mode === 'table')" :class="{ on: mode === 'table' }" @click="mode = 'table'">Table</button>
      </div>
    </div>

    <p class="muted pc-empty" v-if="!points.length">No prices yet. Enter the price paid when you receive stock, or set a price on the item, and the line starts here.</p>

    <div class="pc-plot" v-else-if="mode !== 'table'" ref="plot" @mousemove="hover" @mouseleave="at = -1">
      <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" role="img" :aria-label="ariaText" class="pc-svg">
        <g class="pc-grid">
          <line v-for="t in yTicks" :key="'g' + t" :x1="L" :x2="W - R" :y1="y(t)" :y2="y(t)" />
        </g>
        <polyline v-if="series.length > 1" class="pc-line" :points="series.map(p => `${x(p.t)},${y(p.price)}`).join(' ')" />
        <line v-if="at >= 0" class="pc-cross" :x1="x(series[at].t)" :x2="x(series[at].t)" :y1="T" :y2="H - B" />
        <circle v-for="(p, i) in series" :key="i" :cx="x(p.t)" :cy="y(p.price)" :r="i === at ? 6 : 4.5" class="pc-dot" :class="{ hot: i === at }" />
      </svg>
      <!-- Axis text in HTML so it isn't stretched with the drawing -->
      <span class="pc-ylab" v-for="t in yTicks" :key="'y' + t" :style="{ top: `${(y(t) / H) * 100}%` }">{{ t === 0 ? '0' : t.toFixed(t < 10 ? 2 : 0) }}</span>
      <span class="pc-xlab" v-for="t in xTicks" :key="'x' + t.t" :style="{ left: posX(t.t) }">{{ t.label }}</span>
      <span class="pc-end" v-if="series.length" :style="{ left: posX(series[series.length - 1].t), top: `${(y(series[series.length - 1].price) / H) * 100}%` }">{{ rmText(series[series.length - 1].price) }}</span>
      <div class="pc-tip" v-if="at >= 0" :style="tipStyle">
        <b>{{ rmText(series[at].price) }}</b>
        <span>{{ mode === 'year' ? `${series[at].label} average · ${series[at].n} price${series[at].n > 1 ? 's' : ''}` : dateText(series[at].t) }}</span>
        <span class="muted" v-if="mode === 'each'">{{ [SOURCE[series[at].source], series[at].qty ? `${series[at].qty} bought` : '', series[at].by].filter(Boolean).join(' · ') }}</span>
        <span :class="changeAt(at).tone" v-if="changeAt(at).text">{{ changeAt(at).text }}</span>
      </div>
    </div>

    <div class="table-wrap pc-table" v-else>
      <table class="table">
        <thead><tr><th>Year</th><th class="num">Average price</th><th class="num">Lowest</th><th class="num">Highest</th><th class="num">Change on the year before</th></tr></thead>
        <tbody>
          <tr v-for="(y, i) in years" :key="y.label"><td>{{ y.label }}</td><td class="num"><b>{{ rmText(y.price) }}</b></td><td class="num">{{ rmText(y.min) }}</td><td class="num">{{ rmText(y.max) }}</td>
            <td class="num" :class="pctOf(years[i - 1]?.price, y.price).tone">{{ pctOf(years[i - 1]?.price, y.price).text || '—' }}</td></tr>
        </tbody>
      </table>
      <table class="table pc-all">
        <thead><tr><th>Date</th><th class="num">Price</th><th>From</th><th class="num">Qty</th><th>By</th></tr></thead>
        <tbody><tr v-for="(p, i) in [...points].reverse()" :key="i"><td>{{ dateText(p.t) }}</td><td class="num">{{ rmText(p.price) }}</td><td>{{ SOURCE[p.source] || p.source }}</td><td class="num">{{ p.qty || '' }}</td><td class="muted">{{ p.by }}</td></tr></tbody>
      </table>
    </div>
  </div>
</template>

<script>
// Price we pay per unit over time (Inventory item page). points = priceHistory(item): [{ t, price, source, qty, by }], oldest first.
// One series, so no legend: the card title names it. Hover shows the price, date, source and the change on the point before.
import { rmText } from '@/lib/inventory.js';

const SOURCE = { receive: 'Received stock', edit: 'Set on the item', upload: 'Bulk upload' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default {
  props: { points: { type: Array, default: () => [] } },
  data() { return { SOURCE, mode: 'each', at: -1, W: 640, H: 220, L: 10, R: 56, T: 14, B: 26, tipX: 0, tipY: 0 }; },
  computed: {
    years() {
      const by = {};
      this.points.forEach(p => { const yr = new Date(p.t).getFullYear(); (by[yr] ||= []).push(p.price); });
      return Object.keys(by).sort().map(yr => {
        const l = by[yr];
        return { label: yr, t: new Date(+yr, 6, 1).getTime(), price: Math.round(l.reduce((s, v) => s + v, 0) / l.length * 100) / 100, min: Math.min(...l), max: Math.max(...l), n: l.length };
      });
    },
    series() { return this.mode === 'year' ? this.years : this.points; },
    last() { return this.points[this.points.length - 1]; },
    // Since the first price
    trend() { return this.points.length > 1 ? this.pctOf(this.points[0].price, this.last.price, `since ${this.dateText(this.points[0].t)}`) : { text: '', tone: '' }; },
    range() {
      const ts = this.series.map(p => p.t), lo = Math.min(...ts), hi = Math.max(...ts);
      const pad = hi === lo ? 30 * 864e5 : (hi - lo) * 0.04;
      return { lo: lo - pad, hi: hi + pad, top: this.niceTop(Math.max(...this.series.map(p => p.price)) * 1.15) };
    },
    yTicks() { const t = this.range.top; return [0, t / 2, t]; },
    xTicks() {
      const { lo, hi } = this.range, a = new Date(lo), b = new Date(hi), out = [];
      const years = b.getFullYear() - a.getFullYear();
      if (years >= 1 || this.mode === 'year') { for (let y = a.getFullYear() + (a.getMonth() > 0 ? 1 : 0); y <= b.getFullYear(); y++) out.push({ t: new Date(y, this.mode === 'year' ? 6 : 0, 1).getTime(), label: String(y) }); }
      else { const d = new Date(a.getFullYear(), a.getMonth() + 1, 1); while (d.getTime() <= hi && out.length < 8) { out.push({ t: d.getTime(), label: MONTHS[d.getMonth()] }); d.setMonth(d.getMonth() + 1); } }
      return out.filter(t => t.t >= lo && t.t <= hi);
    },
    ariaText() { return `Price we pay, ${this.series.map(p => `${this.mode === 'year' ? p.label : this.dateText(p.t)} ${rmText(p.price)}`).join('; ')}`; },
    tipStyle() { return { left: `${this.tipX}px`, top: `${this.tipY}px` }; }
  },
  methods: {
    rmText,
    // Left edge of a time in the plot box (the drawing starts after the 34px y-axis column)
    posX(t) { return `calc(34px + ${(this.x(t) / this.W).toFixed(4)} * (100% - 34px))`; },
    niceTop(v) { if (!(v > 0)) return 1; const m = 10 ** Math.floor(Math.log10(v)); const f = v / m; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * m; },
    x(t) { const { lo, hi } = this.range; return this.L + (t - lo) / (hi - lo || 1) * (this.W - this.L - this.R); },
    y(v) { return this.T + (1 - v / this.range.top) * (this.H - this.T - this.B); },
    dateText(t) { return new Date(t).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }); },
    pctOf(a, b, tail = '') {
      if (!(a > 0) || b == null) return { text: '', tone: '' };
      const p = (b - a) / a * 100;
      if (Math.abs(p) < 0.05) return { text: `No change${tail ? ' ' + tail : ''}`, tone: 'flat' };
      return { text: `${p > 0 ? '▲ +' : '▼ −'}${Math.abs(p).toFixed(1)}%${tail ? ' ' + tail : ''}`, tone: p > 0 ? 'up' : 'down' };
    },
    changeAt(i) { return i > 0 ? this.pctOf(this.series[i - 1].price, this.series[i].price, this.mode === 'year' ? 'on the year before' : 'on the price before') : { text: 'First price', tone: 'flat' }; },
    // Nearest point to the pointer (by x); the hit area is the whole plot
    hover(e) {
      const box = this.$refs.plot.getBoundingClientRect();
      const pw = box.width - 34, px = (e.clientX - box.left - 34) / pw * this.W;
      let best = -1, d = Infinity;
      this.series.forEach((p, i) => { const dd = Math.abs(this.x(p.t) - px); if (dd < d) { d = dd; best = i; } });
      this.at = best;
      if (best >= 0) {
        const sx = 34 + this.x(this.series[best].t) / this.W * pw, sy = this.y(this.series[best].price) / this.H * box.height;
        this.tipX = Math.min(Math.max(sx + 12, 0), box.width - 200); this.tipY = Math.max(sy - 70, 0);
      }
    }
  }
};
</script>

<style scoped>
.pc { display: grid; gap: 12px; }
.pc-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.pc-now { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.pc-big { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
.pc-chg { font-size: 13px; font-weight: 600; }
.up { color: var(--red); } .down { color: var(--green); } .flat { color: var(--muted); }
.pc-toggle { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
.pc-toggle button { border: 0; background: var(--surface); color: var(--text-2); font-size: 13px; padding: 6px 12px; cursor: pointer; }
.pc-toggle button + button { border-left: 1px solid var(--border); }
.pc-toggle button.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.pc-empty { font-size: 13px; margin: 0; }
.pc-plot { position: relative; height: 230px; padding-left: 34px; }
.pc-svg { width: 100%; height: 100%; display: block; overflow: visible; }
.pc-grid line { stroke: var(--line); stroke-width: 1; vector-effect: non-scaling-stroke; }
.pc-line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.pc-cross { stroke: var(--border); stroke-width: 1; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; }
.pc-dot { fill: var(--accent); stroke: var(--surface); stroke-width: 2; vector-effect: non-scaling-stroke; }
.pc-dot.hot { fill: var(--accent); }
.pc-ylab { position: absolute; left: 0; transform: translateY(-50%); font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.pc-xlab { position: absolute; bottom: 0; transform: translateX(-50%); font-size: 11px; color: var(--muted); }
.pc-end { position: absolute; transform: translate(6px, -50%); font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap; }
.pc-tip { position: absolute; z-index: 3; width: 190px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, .12);
  padding: 8px 10px; display: grid; gap: 2px; font-size: 12px; pointer-events: none; }
.pc-tip b { font-size: 14px; }
.pc-table { display: grid; gap: 12px; border: 0; }
.pc-all { margin-top: 4px; }
</style>
