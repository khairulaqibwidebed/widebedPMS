<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <!-- 30 Nov 2026 (Khairul): a housekeeper's own page. Their duty for the next 7 days (roster), the cleanings assigned to
         them, and their points. They mark a cleaning done here; the points are theirs once it is done. -->
    <div class="page-head">
      <div>
        <h1>My Cleaning Tasks</h1>
        <div class="sub">Where you are on duty, the cleanings assigned to you, and your points.</div>
      </div>
    </div>
    <div class="notice error" v-show="error">{{ error }}</div>

    <div class="kpis k3">
      <div class="card kpi"><div class="label">Points this month</div><div class="value">{{ monthPoints.points }}</div><div class="hint">{{ monthPoints.jobs + (monthPoints.jobs === 1 ? ' cleaning done' : ' cleanings done') }}</div></div>
      <div class="card kpi"><div class="label">To do</div><div class="value">{{ todo.length }}</div><div class="hint">{{ todayCount ? todayCount + ' today' : 'None today' }}</div></div>
      <div class="card kpi"><div class="label">Points last month</div><div class="value">{{ lastPoints.points }}</div><div class="hint">{{ lastPoints.jobs + (lastPoints.jobs === 1 ? ' cleaning' : ' cleanings') }}</div></div>
    </div>

    <section class="card hk-sec">
      <h2>My duty this week</h2>
      <div class="hk-days">
        <div class="hk-day" v-for="d in days" :key="d" :class="{ today: d === today }">
          <div class="hk-dname">{{ d === today ? 'Today' : dayLabel(d) }}</div>
          <div v-if="dutyOn(d).length"><div class="hk-duty" v-for="(e, i) in dutyOn(d)" :key="i">{{ e.propertyName + ' · ' + shiftLabel(e.shift) }}</div></div>
          <div class="hk-soft" v-else>Off</div>
        </div>
      </div>
    </section>

    <section class="card hk-sec">
      <h2>Cleanings to do</h2>
      <div class="hk-soft" v-if="!todo.length">Nothing assigned to you right now.</div>
      <div class="hk-task" v-for="r in todo" :key="r.id" :class="{ late: r.date < today }">
        <div class="hk-task-top">
          <b>{{ (r.date === today ? 'Today' : dayLabel(r.date)) + ', ' + r.slotLabel }}</b>
          <span class="small hk-soft" v-if="r.slotTime">{{ r.slotTime }}</span>
          <span class="pill red" v-if="r.date < today">Past day</span>
        </div>
        <div class="hk-task-unit">{{ r.unitCode + ' · ' + r.propertyName }}</div>
        <div class="small">{{ r.typeLabel + ' · ' + (r.points || 0) + ' points' }}</div>
        <div class="small" v-if="r.payMethod"><b>{{ r.payMethod === 'qr' ? 'Payment: QR (already paid)' : `Collect ${money(r.amount)} cash after cleaning` }}</b></div>
        <div class="small hk-soft">{{ 'Tenant: ' + r.tenantName }}<template v-if="r.phone"> · <a :href="'tel:' + r.phone">{{ r.phone }}</a></template></div>
        <div class="small hk-notes" v-if="r.notes">{{ r.notes }}</div>
        <div class="hk-task-act">
          <button type="button" class="btn btn-primary btn-sm" @click="doneFor = { r, note: '', error: '', photos: 0, photoLink: '' }">Mark done</button>
        </div>
      </div>
    </section>

    <section class="card hk-sec">
      <h2>Done recently</h2>
      <div class="hk-soft" v-if="!doneList.length">No cleanings done yet.</div>
      <div class="hk-done small" v-for="r in doneList" :key="r.id">{{ dayLabel(r.date) + ' · ' + r.unitCode + ' · ' + r.typeLabel }}<b>{{ '+' + (r.points || 0) }}</b></div>
    </section>

    <div class="modal-back" v-show="doneFor" @click.self="doneFor = null" v-esc="() => { doneFor = null }">
      <form class="modal" v-if="doneFor" role="dialog" aria-modal="true" aria-labelledby="hkDoneTitle" @submit.prevent="markIt()">
        <h2 id="hkDoneTitle">{{ 'Done: ' + doneFor.r.unitCode }}</h2>
        <div class="notice error" v-show="doneFor.error">{{ doneFor.error }}</div>
        <!-- 2 Dec 2026 (Khairul): Cash: a photo confirming the payment is required (Drive: Cleaning Cash Payments). The cash then goes
             to an Operations member, who banks it at the CDM and adds the offline payment himself. -->
        <div class="field" v-if="doneFor.r.payMethod === 'cash'"><label class="req">{{ `Photo of the cash payment (${money(doneFor.r.amount)})` }}</label>
          <p class="small hk-soft hk-photo-help">Take a photo of the cash received (or the tenant handing it over).</p>
          <DriveFiles kind="cleaning-cash" :record-id="doneFor.r.id" :label="`${doneFor.r.unitCode} ${doneFor.r.date}`"
            @loaded="(n, link) => { doneFor.photos = n; if (link) doneFor.photoLink = link; }" @folder="l => { doneFor.photoLink = l; doneFor.photos = Math.max(1, doneFor.photos); }" /></div>
        <div class="field"><label for="hkDoneNote">Note (optional)</label>
          <input class="input" id="hkDoneNote" v-model="doneFor.note" maxlength="300" placeholder="e.g. Tenant not home, left key with guard"></div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="doneFor = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">Mark done</button>
        </div>
      </form>
    </div>
  </main>
</template>

<script>
// My Cleaning Tasks (30 Nov 2026, Khairul): the housekeeping role. Rules Draft 1.25 let a housekeeper read the requests
// assigned to them (the query must filter assignedUid == me) and change only assigned -> done on them.
import { collection, query, where, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { loadHkConfig, loadRoster, markDone, pointsByPerson, myDay, addDays, dayLabel } from '@/lib/cleaning.js';
import DriveFiles from '@/components/DriveFiles.vue';

const me = useSession();
const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

export default {
  components: { DriveFiles },
  mixins: [liveMixin],
  data() {
    const today = myDay();
    return { today, days: Array.from({ length: 7 }, (_, i) => addDays(today, i)), rows: [], roster: {}, cfg: null, loading: true, busy: false, error: '', doneFor: null };
  },
  computed: {
    todo() { return this.rows.filter(r => r.status === 'assigned').sort((a, b) => a.date.localeCompare(b.date) || (a.slotLabel || '').localeCompare(b.slotLabel || '')); },
    todayCount() { return this.todo.filter(r => r.date === this.today).length; },
    doneList() { return this.rows.filter(r => r.status === 'done').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20); },
    monthPoints() { return pointsByPerson(this.rows, this.today.slice(0, 7))[me.user?.uid] || { jobs: 0, points: 0 }; },
    lastPoints() { return pointsByPerson(this.rows, prevMonth(this.today.slice(0, 7)))[me.user?.uid] || { jobs: 0, points: 0 }; }
  },
  async created() {
    this.live('mine', query(collection(db, 'cleaningRequests'), where('assignedUid', '==', me.user.uid), limit(300)), rows => { this.rows = rows; this.loading = false; },
      { onError: e => { this.loading = false; this.error = e.friendly || friendlyError(e, 'load your cleanings'); } });
    try {
      const [cfg, roster] = await Promise.all([loadHkConfig(), loadRoster(this.days)]);
      this.cfg = cfg; this.roster = roster;
    } catch (e) { this.error = friendlyError(e, 'load your duty'); }
  },
  methods: {
    dayLabel,
    money(a) { return Number.isFinite(a) ? 'RM ' + a.toFixed(2) : 'the amount'; },
    dutyOn(d) { return (this.roster[d] || []).filter(e => e.uid === me.user?.uid); },
    shiftLabel(s) { return s === 'full' ? 'Full day' : this.cfg?.slots.find(x => x.id === s)?.label || s; },
    async markIt() {
      const f = this.doneFor; f.error = '';
      const cash = f.r.payMethod === 'cash';
      if (cash && (!f.photos || !f.photoLink)) { f.error = 'Upload a photo of the cash payment first.'; return; }
      this.busy = true;
      try { await markDone(f.r, f.note, me, cash ? f.photoLink : ''); toast(`Done. +${f.r.points || 0} points`); this.doneFor = null; }
      catch (e) { f.error = e.message && !e.code ? e.message : friendlyError(e, 'mark it done'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.kpis.k3 { grid-template-columns: repeat(3, minmax(0,1fr)); }
.hk-sec { margin-bottom: 14px; }
.hk-sec h2 { font-size: 16px; margin: 0 0 10px; }
.hk-soft { color: var(--text-2); }
.hk-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.hk-day { border: 1px solid var(--border); border-radius: 8px; padding: 8px; font-size: 13px; min-width: 0; }
.hk-day.today { border-color: var(--accent); background: var(--accent-soft); }
.hk-dname { font-weight: 700; margin-bottom: 4px; }
.hk-duty { font-weight: 600; overflow-wrap: anywhere; }
.hk-task { border: 1px solid var(--border); border-radius: 10px; padding: 12px; margin-bottom: 10px; }
.hk-task.late { border-color: var(--red); }
.hk-task-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hk-task-unit { font-size: 15px; font-weight: 600; margin: 4px 0 2px; }
.hk-notes { margin-top: 4px; white-space: pre-line; overflow-wrap: anywhere; }
.hk-task-act { margin-top: 10px; }
.hk-photo-help { margin: 0 0 6px; }
.hk-done { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.hk-done b { color: var(--green); }
@media (max-width: 700px) { .hk-days { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .kpis.k3 > .kpi:nth-child(3) { grid-column: 1 / -1; } }
</style>
