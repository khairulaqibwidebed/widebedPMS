<template>
  <section class="hk-pts">
    <!-- Points: each done cleaning gives the housekeeper it was assigned to the points of its cleaning type (Settings).
         Counted by the cleaning day. What points lead to is not decided yet (Khairul 30 Nov 2026).
         1 Dec 2026 (redesign): month switcher with arrows, Download, three stat boxes, rows open to show their cleanings. -->
    <div class="hk-pts-bar">
      <div class="hk-pts-month">
        <button type="button" class="btn" @click="step(-1)" aria-label="Previous month">‹ Prev</button>
        <MonthPicker v-model="month" />
        <button type="button" class="btn" @click="step(1)" aria-label="Next month">Next ›</button>
      </div>
      <div class="hk-pts-right">
        <input class="input hk-pts-search" type="search" v-model.trim="q" placeholder="Search housekeeper" aria-label="Search housekeeper">
        <button type="button" class="btn" @click="downloadCsv()">Download</button>
      </div>
    </div>

    <div class="kpis hk-pts-kpis">
      <div class="card kpi"><div class="label">Cleanings done this month</div><div class="value">{{ total.jobs }}</div></div>
      <div class="card kpi"><div class="label">Points earned</div><div class="value">{{ total.points }}</div></div>
      <div class="card kpi"><div class="label">Housekeepers</div><div class="value">{{ housekeepers.length }}</div>
        <div class="hint">{{ earners }} earned points this month</div></div>
    </div>

    <div class="table-wrap">
      <table class="table hk-pts-table">
        <thead><tr><th>Housekeeper</th><th class="num">Cleanings done</th><th class="num">Points</th><th class="hk-chev-col"><span class="sr-only">Details</span></th></tr></thead>
        <tbody>
          <tr v-if="!rows.length"><td colspan="4" class="muted">No housekeepers yet. HR adds them on Settings > Staff Accounts with the Housekeeping role.</td></tr>
          <tr v-if="rows.length && !shown.length"><td colspan="4" class="muted">No housekeeper matches "{{ q }}".</td></tr>
          <template v-for="p in shown" :key="p.uid">
            <!-- The whole row opens; the name is a button so Tab and Enter work too -->
            <tr class="hk-row" :class="{ zero: !p.jobs, open: open === p.uid }" @click="toggle(p.uid)">
              <td><button type="button" class="hk-link" :aria-expanded="String(open === p.uid)" :aria-controls="'hkPt' + p.uid" @click.stop="toggle(p.uid)">{{ p.name }}</button></td>
              <td class="num">{{ p.jobs }}</td>
              <td class="num strong">{{ p.points }}</td>
              <td class="hk-chev-col"><span class="hk-chev" aria-hidden="true">›</span></td>
            </tr>
            <tr v-if="open === p.uid" :id="'hkPt' + p.uid" class="hk-jobs-row">
              <td colspan="4">
                <div class="hk-none" v-if="!p.jobs">No cleanings done by {{ p.name }} in {{ monthText }}.</div>
                <ul class="hk-jobs" v-else>
                  <li v-for="r in jobsOf(p.uid)" :key="r.id">
                    <span class="hk-j-date">{{ dayLabel(r.date) }}</span>
                    <span class="hk-j-unit"><b>{{ r.unitCode }}</b> {{ r.propertyName || '' }}</span>
                    <span class="hk-j-type">{{ r.typeLabel }}</span>
                    <span class="hk-j-pts">{{ (r.points || 0) + ' pts' }}</span>
                  </li>
                </ul>
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot v-if="rows.length"><tr><td>Total</td><td class="num">{{ total.jobs }}</td><td class="num">{{ total.points }}</td><td></td></tr></tfoot>
      </table>
    </div>
    <p class="hk-rule">Only cleanings marked done in the month count. Each one goes to the housekeeper it was assigned to.</p>
  </section>
</template>

<script>
import { pointsByPerson, dayLabel, myDay } from '@/lib/cleaning.js';
import { download, toCSV } from '@/lib/finance-data.js';
import MonthPicker from '@/components/MonthPicker.vue';

const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };

export default {
  components: { MonthPicker },
  props: { requests: { type: Array, required: true }, housekeepers: { type: Array, required: true } },
  data() { return { month: myDay().slice(0, 7), open: '', q: '' }; },
  computed: {
    // Every housekeeper (0 when none done), plus anyone else who earned points that month
    rows() {
      const got = pointsByPerson(this.requests, this.month || '');
      const list = this.housekeepers.map(p => got[p.uid] ? { ...got[p.uid], name: p.name } : { uid: p.uid, name: p.name, jobs: 0, points: 0 });
      for (const uid in got) if (!list.some(p => p.uid === uid)) list.push(got[uid]);
      return list.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    },
    total() { return this.rows.reduce((t, p) => ({ jobs: t.jobs + p.jobs, points: t.points + p.points }), { jobs: 0, points: 0 }); },
    // Search by name (the stat boxes and the Total stay for everyone)
    shown() { const q = this.q.toLowerCase(); return q ? this.rows.filter(p => (p.name || '').toLowerCase().includes(q)) : this.rows; },
    earners() { return this.rows.filter(p => p.points > 0).length; },
    monthText() { return this.month ? new Date(this.month + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''; }
  },
  watch: { month() { this.open = ''; } },
  methods: {
    dayLabel,
    toggle(uid) { this.open = this.open === uid ? '' : uid; },
    step(n) { this.month = shiftMonth(this.month || myDay().slice(0, 7), n); },
    jobsOf(uid) { return this.requests.filter(r => r.status === 'done' && r.assignedUid === uid && (r.date || '').startsWith(this.month)).sort((a, b) => a.date.localeCompare(b.date)); },
    // The table as shown (one row per housekeeper and the total) as a CSV file
    downloadCsv() {
      const aoa = [['Housekeeper', 'Cleanings done', 'Points'], ...this.rows.map(p => [p.name, p.jobs, p.points]), ['Total', this.total.jobs, this.total.points]];
      download(`housekeeping-points-${this.month}.csv`, toCSV(aoa));
    }
  }
};
</script>

<style scoped>
.hk-pts { font-size: 14px; }
.hk-pts .btn { height: 2.125rem; padding: 0 0.75rem; font-size: 14px; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.hk-pts-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-pts-right { display: flex; align-items: center; gap: 8px; }
.hk-pts-search { width: 220px; height: 2.125rem; font-size: 14px; }
.hk-pts-month { display: flex; align-items: center; gap: 8px; }
.hk-pts-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.hk-pts-kpis .card { padding: 10px 14px; }
.hk-pts-kpis .value { font-size: 22px; }
.hk-pts-kpis .label, .hk-pts-kpis .hint { font-size: 14px; }
.hk-pts-table th { font-size: 14px; padding: 8px 12px; }
.hk-pts-table td { font-size: 14px; padding: 4px 12px; }
.num { text-align: right; }
.hk-row { cursor: pointer; }
.hk-row:hover td, .hk-row.open td { background: var(--hover); }
.hk-row.zero td, .hk-row.zero .hk-link { color: var(--muted); }
.hk-link { border: 0; background: none; padding: 4px 0; min-height: 32px; font: inherit; color: var(--text); font-weight: 600; cursor: pointer; text-align: left; }
.hk-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.hk-chev-col { width: 40px; text-align: center; }
.hk-chev { display: inline-block; font-size: 20px; line-height: 1; color: var(--text-2); transition: transform var(--fast); }
.hk-row.open .hk-chev { transform: rotate(90deg); }
.hk-jobs-row td { background: var(--head); }
.hk-none { color: var(--text-2); }
.hk-jobs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.hk-jobs li { display: grid; grid-template-columns: 110px minmax(0, 1.4fr) minmax(0, 1fr) auto; gap: 12px; padding: 8px 0; color: var(--text-2); }
.hk-jobs li + li { border-top: 1px solid var(--border); }
.hk-j-unit b { color: var(--text); }
.hk-j-pts { font-weight: 600; color: var(--text); text-align: right; }
.hk-rule { margin: 12px 0 0; color: var(--text-2); font-size: 14px; }
@media (max-width: 640px) {
  .hk-pts-bar, .hk-pts-month { width: 100%; }
  .hk-pts-month { justify-content: space-between; }
  .hk-pts-right { width: 100%; }
  .hk-pts-search { flex: 1; width: auto; }
  .hk-pts-kpis { grid-template-columns: 1fr; gap: 10px; }
  .hk-jobs li { grid-template-columns: 1fr auto; gap: 2px 12px; }
}
</style>
