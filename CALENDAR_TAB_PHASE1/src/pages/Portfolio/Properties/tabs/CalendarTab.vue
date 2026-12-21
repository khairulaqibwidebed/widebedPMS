<template>
  <div class="cal-wrap">
    <section class="card cal-card">
      <h2 class="t">{{ `Calendar · ${units.length} units` }}</h2>
      <p class="card-intro">Every booking on every unit, eZee and offline together. eZee bookings are as of the last eZee upload. Click a bar to see the booking.</p>

      <div class="toolbar tb-split">
        <div class="cal-nav">
          <button class="btn cal-step" aria-label="Earlier" @click="move(-step)">‹</button>
          <button class="btn" @click="goToday()">Today</button>
          <button class="btn cal-step" aria-label="Later" @click="move(step)">›</button>
          <span class="cal-range">{{ rangeLabel }}</span>
          <OptionPicker v-model="spanKey" :options="spanOptions" label="Days shown" />
        </div>
        <div class="pills" role="group" aria-label="Filter units">
          <button v-for="f in filters" :key="f.key" class="pill-btn" :class="{ on: filter === f.key }" :aria-pressed="filter === f.key" @click="filter = f.key">
            {{ f.label }} <span class="cal-count">{{ ready ? f.count : '…' }}</span>
          </button>
        </div>
      </div>

      <div class="cal-legend">
        <span v-for="s in legend" :key="s.label"><i :style="{ background: s.solid }"></i>{{ s.label }}</span>
        <span><i class="cal-dashed"></i>Reserved (not yet in house)</span>
        <span><i class="cal-pending"></i>Awaiting payment</span>
      </div>

      <div class="notice warn" v-if="error">{{ error }}</div>
      <div class="notice error" v-if="clashCount">{{ `${clashCount} unit${clashCount > 1 ? 's have' : ' has'} two bookings on the same night in these dates. They are marked "Double booked?" below.` }}</div>

      <div class="cal-scroll">
        <div class="cal-grid" :style="{ minWidth: (span > 14 ? 1180 : 940) + 'px', '--cols': span }">
          <div class="cal-row cal-head">
            <div class="cal-unit cal-unit-h">Unit</div>
            <div class="cal-days">
              <div v-for="d in days" :key="d.iso" class="cal-day" :class="{ wk: d.weekend, today: d.today }">
                <div class="cal-wd">{{ d.wk }}</div><div class="cal-dn">{{ d.num }}</div><div class="cal-mn" v-if="span <= 14 || d.num === 1 || d === days[0]">{{ d.mon }}</div>
              </div>
            </div>
          </div>

          <template v-if="ready">
            <div v-for="r in rows" :key="r.id" class="cal-row" :class="{ clash: r.clash }">
              <div class="cal-unit">
                <span class="cal-dot" :class="r.state" :title="STATE_LABEL[r.state]"></span>
                <div class="cal-unit-t">
                  <div class="strong">{{ r.unitCode }}</div>
                  <div class="cal-clash" v-if="r.clash">Double booked?</div>
                  <div class="owner-sub" v-else>{{ r.owner || (r.bars.length ? '' : 'No bookings in these dates') }}</div>
                </div>
              </div>
              <div class="cal-track" :style="{ height: (r.lanes * 42 + 14) + 'px' }">
                <div class="cal-cells"><div v-for="d in days" :key="d.iso" :class="{ wk: d.weekend, today: d.today }"></div></div>
                <button v-for="x in r.bars" :key="x.b.kind + x.b.id" class="cal-bar" :class="[x.state, { sel: sel && sel.b === x.b, cutl: x.cutLeft, cutr: x.cutRight }]"
                  :style="barStyle(x)" :aria-label="ariaOf(r, x)" @click="sel = { ...x, unit: r }">
                  <span v-if="x.cutLeft">◂</span><span class="cal-bar-t" v-if="x.span >= 1.3">{{ labelOf(x) }}</span><span class="cal-bar-e" v-if="x.cutRight">▸</span>
                </button>
              </div>
            </div>
            <div class="cal-row" v-if="!rows.length"><div class="cal-unit muted">No units match.</div></div>
          </template>
          <template v-else>
            <div v-for="n in Math.min(units.length || 6, 8)" :key="n" class="cal-row">
              <div class="cal-unit"><span class="cal-skel" style="width: 70px"></span></div>
              <div class="cal-track" style="height: 56px"><span class="cal-skel cal-skel-bar" :style="{ left: (n * 17 % 60) + '%', width: (20 + n * 9 % 30) + '%' }"></span></div>
            </div>
          </template>

          <div class="cal-row cal-foot">
            <div class="cal-unit cal-unit-h">Available units</div>
            <div class="cal-days"><div v-for="(t, i) in totals" :key="i" class="cal-day strong">{{ ready ? t.avail : '…' }}</div></div>
          </div>
          <div class="cal-row cal-foot">
            <div class="cal-unit cal-unit-h">Occupancy</div>
            <div class="cal-days">
              <div v-for="(t, i) in totals" :key="i" class="cal-day">
                <div class="cal-occ"><i :style="{ width: (ready ? t.occ : 0) + '%', background: t.occ >= 80 ? 'var(--red)' : t.occ >= 60 ? 'var(--amber)' : 'var(--green)' }"></i></div>
                <small>{{ ready ? t.occ + '%' : '' }}</small>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p class="help">{{ `Bars start in the afternoon of the check-in day and end in the morning of the check-out day. Cancelled bookings are left out. Today is ${dayLabel(today)}.` }}</p>
    </section>

    <!-- The booking picked on the chart -->
    <aside class="card cal-side" v-if="sel" aria-label="Booking">
      <div class="cal-side-h">
        <span class="muted">{{ refOf(sel.b) }}</span>
        <span class="pill" :class="PILL[sel.state]">{{ STATE_LABEL_B[sel.state] }}</span>
        <button class="icon-btn" aria-label="Close" @click="sel = null">×</button>
      </div>
      <div class="cal-side-u">{{ sel.unit.unitCode }}</div>
      <div class="muted">{{ termText(sel.b) }}</div>
      <dl class="cal-dl">
        <div><dt>Check-in</dt><dd>{{ dayLabel(sel.b.arrival) }}</dd></div>
        <div><dt>Check-out</dt><dd>{{ dayLabel(sel.b.departure) }}</dd></div>
        <div><dt>Nights</dt><dd>{{ daysBetween(sel.b.arrival, sel.b.departure) }}</dd></div>
        <div><dt>Source</dt><dd><i class="cal-sw" :style="{ background: colourOf(sel.source).solid }"></i>{{ sel.source }}</dd></div>
        <div class="wide"><dt>Rental amount</dt><dd>{{ rentText(sel.b) }}</dd></div>
        <div class="wide"><dt>Owner</dt><dd>{{ sel.unit.owner || '—' }}</dd></div>
      </dl>
      <RouterLink v-if="sel.b.kind === 'offline'" class="btn btn-primary cal-open" :to="`/Portfolio/bookings?property=${encodeURIComponent(property.id)}&id=${encodeURIComponent(sel.b.id)}`">Open booking</RouterLink>
      <p class="help" v-else>From the last eZee upload. eZee is the master for this booking: change it in eZee, then upload again.</p>
    </aside>
  </div>
</template>

<script>
// 21 Dec 2026: Portfolio › Properties › Calendar (Phase 1, read only). A day-by-day chart of the property's units with
// every eZee and offline booking as a bar, like eZee's room view. Reads with lib/calendar-data.js when the property,
// the start day or the number of days changes. Directors, Accounting and other roles that see the Units tab's bookings.
import OptionPicker from '@/components/OptionPicker.vue';
import { dayOffset, amt } from '@/lib/format.js';
import { ownerLabel } from '@/lib/portfolio-data.js';
import { loadCalendarBookings, dayColumns, addDays, daysBetween, dayLabel, layoutUnit, unitStateOf, nightTotals,
  colourOf, rentOf, termOf, TERM_LABEL } from '@/lib/calendar-data.js';

const STATE_LABEL = { vacant: 'Vacant today', occupied: 'Occupied today', reserved: 'Reserved later', dueout: 'Due out today' };
const STATE_LABEL_B = { inhouse: 'In house', dueout: 'Due out today', reserved: 'Reserved', pending: 'Awaiting payment', past: 'Checked out' };
const PILL = { inhouse: 'green', dueout: 'amber', reserved: 'blue', pending: 'amber', past: 'grey' };

export default {
  components: { OptionPicker },
  props: {
    property: { type: Object, required: true },
    units: { type: Array, required: true },
    owners: { type: Array, required: true },
    acc: { type: Object, required: true }
  },
  data() {
    const today = dayOffset(0);
    return { STATE_LABEL, STATE_LABEL_B, PILL, today, start: today, spanKey: '14', filter: 'all', sel: null,
      list: [], ready: false, error: '', seq: 0,
      spanOptions: [{ value: '14', label: '2 weeks' }, { value: '30', label: '30 days' }] };
  },
  watch: {
    'property.id': { immediate: true, handler() { this.sel = null; this.load(); } },
    start() { this.load(); },
    spanKey() { this.load(); }
  },
  computed: {
    span() { return +this.spanKey; },
    step() { return this.span > 14 ? 14 : 7; },
    end() { return addDays(this.start, this.span); },   // the day after the last column
    days() { return dayColumns(this.start, this.span, this.today); },
    rangeLabel() { return `${dayLabel(this.start)} – ${dayLabel(addDays(this.end, -1))}`; },
    // Bookings per unit id (units the property no longer has are left out)
    byUnit() {
      const m = new Map(this.units.map(u => [u.id, []]));
      for (const b of this.list) m.get(b.unitId)?.push(b);
      return m;
    },
    allRows() {
      return this.units.map(u => {
        const list = this.byUnit.get(u.id) || [];
        const { bars, lanes, clash } = layoutUnit(list, this.start, this.span, this.today);
        return { id: u.id, unitCode: u.unitCode, owner: ownerLabel(this.owners, u.ownerId, this.acc.viewOnly), state: unitStateOf(list, this.today), bars, lanes, clash };
      }).sort((a, b) => (a.unitCode || '').localeCompare(b.unitCode || '', undefined, { numeric: true }));
    },
    rows() { return this.filter === 'all' ? this.allRows : this.allRows.filter(r => r.state === this.filter); },
    filters() {
      const n = k => this.allRows.filter(r => r.state === k).length;
      return [{ key: 'all', label: 'All', count: this.allRows.length }, { key: 'vacant', label: 'Vacant', count: n('vacant') },
        { key: 'occupied', label: 'Occupied', count: n('occupied') }, { key: 'reserved', label: 'Reserved', count: n('reserved') },
        { key: 'dueout', label: 'Due out', count: n('dueout') }];
    },
    clashCount() { return this.ready ? this.allRows.filter(r => r.clash).length : 0; },
    totals() { return nightTotals(this.byUnit, this.days, this.units.length); },
    // The sources on screen, Offline and eZee first
    legend() {
      const seen = new Set(['Offline', 'eZee']);
      this.allRows.forEach(r => r.bars.forEach(x => seen.add(x.source)));
      return [...seen].map(label => ({ label, solid: colourOf(label).solid }));
    }
  },
  methods: {
    async load() {
      const pid = this.property?.id, seq = ++this.seq;
      if (!pid) return;
      this.ready = false; this.error = '';
      const r = await loadCalendarBookings(pid, this.start, this.end);
      if (seq !== this.seq) return;   // a newer read started meanwhile
      this.list = r.list; this.error = r.error; this.ready = true;
      if (this.sel && !this.list.includes(this.sel.b)) this.sel = null;
    },
    move(n) { this.start = addDays(this.start, n); },
    goToday() { this.today = dayOffset(0); this.start = this.today; },
    barStyle(x) {
      const c = colourOf(x.source), solid = x.state === 'inhouse' || x.state === 'dueout' || x.state === 'past';
      return {
        left: `calc(${x.left}% + 2px)`, width: `calc(${x.width}% - 4px)`, top: (7 + x.lane * 42) + 'px',
        background: solid ? c.solid : c.soft, color: solid ? '#fff' : c.text,
        borderColor: c.solid, borderStyle: x.state === 'pending' ? 'dotted' : 'dashed', borderWidth: solid ? '0' : '1.5px'
      };
    },
    refOf(b) { return b.kind === 'ezee' ? `eZee #${b.reservationNo || b.id}` : (b.bookingNo || b.id); },
    termText(b) { return TERM_LABEL[termOf(b)] || ''; },
    labelOf(x) { const t = this.termText(x.b), r = this.refOf(x.b); return x.span > 3 ? `${t} · ${x.source} · ${r}` : x.span > 2 ? `${t} · ${x.source}` : x.source; },
    rentText(b) { const r = rentOf(b); return r ? `RM ${amt(r.amount)}${r.per}` : '—'; },
    ariaOf(r, x) { return `${r.unitCode}, ${x.source}, ${STATE_LABEL_B[x.state]}, ${dayLabel(x.b.arrival)} to ${dayLabel(x.b.departure)}`; },
    dayLabel, daysBetween, colourOf
  }
};
</script>

<style scoped>
.cal-wrap { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
.cal-card { flex: 999 1 760px; min-width: 0; }
.cal-side { flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 6px; position: sticky; top: 16px; }
.cal-nav { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cal-step { min-width: 2.75rem; font-size: 1.1rem; }
.cal-range { font-weight: 600; padding: 0 6px; }
.pills { display: flex; flex-wrap: wrap; gap: 6px; }
.cal-count { opacity: .75; margin-left: 2px; }
.cal-legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 0.8125rem; color: var(--text-2); margin-bottom: 12px; }
.cal-legend span { display: inline-flex; align-items: center; gap: 6px; }
.cal-legend i { width: 14px; height: 14px; border-radius: 4px; display: inline-block; }
.cal-legend .cal-dashed { border: 1.5px dashed var(--blue); background: var(--blue-soft); box-sizing: border-box; }
.cal-legend .cal-pending { border: 1.5px dotted var(--amber); background: var(--amber-soft); box-sizing: border-box; }
.cal-scroll { overflow-x: auto; border: 1px solid var(--border); border-radius: 12px; }
.cal-row { display: grid; grid-template-columns: 200px minmax(0, 1fr); border-bottom: 1px solid var(--line); }
.cal-row:last-child { border-bottom: 0; }
.cal-row.clash { background: color-mix(in srgb, var(--red-soft) 45%, transparent); }
.cal-head, .cal-foot { background: var(--head); }
.cal-head { border-bottom-color: var(--border); }
.cal-unit { padding: 8px 14px; display: flex; align-items: center; gap: 10px; min-width: 0; }
.cal-unit-h { font-size: 0.8125rem; font-weight: 600; color: var(--text-2); }
.cal-unit-t { min-width: 0; }
.cal-unit-t .owner-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 0.75rem; color: var(--muted); }
.cal-clash { font-size: 0.75rem; font-weight: 700; color: var(--red); }
.cal-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--muted); }
.cal-dot.occupied { background: var(--accent); } .cal-dot.reserved { background: var(--blue); } .cal-dot.dueout { background: var(--amber); }
.cal-days, .cal-cells { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); }
.cal-day { text-align: center; border-left: 1px solid var(--line); padding: 6px 0; font-size: 0.875rem; }
.cal-day.wk { background: color-mix(in srgb, var(--chip) 60%, transparent); }
.cal-day.today { background: var(--accent-soft); color: var(--accent); }
.cal-wd { font-size: 0.6875rem; font-weight: 600; letter-spacing: .04em; color: var(--muted); }
.cal-day.today .cal-wd { color: var(--accent); }
.cal-dn { font-weight: 700; }
.cal-mn { font-size: 0.6875rem; color: var(--muted); }
.cal-track { position: relative; }
.cal-cells { position: absolute; inset: 0; }
.cal-cells > div { border-left: 1px solid var(--line); }
.cal-cells > .wk { background: color-mix(in srgb, var(--chip) 35%, transparent); }
.cal-cells > .today { background: color-mix(in srgb, var(--accent-soft) 55%, transparent); }
.cal-bar { position: absolute; height: 36px; border-radius: 8px; padding: 0 8px; display: flex; align-items: center; gap: 6px; font-size: 0.8125rem;
  font-weight: 600; text-align: left; overflow: hidden; white-space: nowrap; box-sizing: border-box; cursor: pointer; font-family: inherit;
  transition: box-shadow var(--fast) var(--ease), transform var(--fast) var(--ease); }
.cal-bar:hover { box-shadow: 0 4px 12px rgba(27, 35, 48, .18); transform: translateY(-1px); }
.cal-bar:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cal-bar.sel { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--text); }
.cal-bar.cutl { border-top-left-radius: 0; border-bottom-left-radius: 0; }
.cal-bar.cutr { border-top-right-radius: 0; border-bottom-right-radius: 0; }
.cal-bar-t { overflow: hidden; text-overflow: ellipsis; }
.cal-bar-e { margin-left: auto; }
.cal-occ { height: 5px; margin: 4px 8px; border-radius: 3px; background: var(--border); overflow: hidden; }
.cal-occ i { display: block; height: 100%; }
.cal-skel { display: inline-block; height: 12px; border-radius: 6px; background: var(--chip); }
.cal-skel-bar { position: absolute; top: 14px; height: 28px; border-radius: 8px; }
.cal-side-h { display: flex; align-items: center; gap: 8px; }
.cal-side-h .pill { margin-left: auto; }
.cal-side-u { font-size: 1.375rem; font-weight: 700; }
.cal-dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 10px 0; padding: 14px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.cal-dl .wide { grid-column: 1 / -1; }
.cal-dl dt { font-size: 0.75rem; color: var(--muted); }
.cal-dl dd { margin: 0; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.cal-sw { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.cal-open { text-align: center; justify-content: center; text-decoration: none; }
@media (prefers-reduced-motion: reduce) { .cal-bar { transition: none; } .cal-bar:hover { transform: none; } }
@media (max-width: 640px) { .cal-row { grid-template-columns: 110px minmax(0, 1fr); } .cal-side { position: static; } }
</style>
