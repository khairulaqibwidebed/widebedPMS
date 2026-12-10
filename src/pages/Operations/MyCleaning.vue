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

    <!-- 2 Dec 2026 (redesign): numbers at the very top, then assigned cleanings, then Done recently (left) and the week (right) -->
    <div class="kpis k3">
      <div class="card kpi"><div class="label">Assigned</div><div class="value">{{ todo.length }}</div><div class="hint">{{ todayCount ? todayCount + ' today' : 'None today' }}</div></div>
      <div class="card kpi"><div class="label">Points this month</div><div class="value">{{ monthPoints.points }}</div><div class="hint">{{ monthPoints.jobs + (monthPoints.jobs === 1 ? ' cleaning done' : ' cleanings done') }}</div></div>
      <div class="card kpi"><div class="label">Points last month</div><div class="value">{{ lastPoints.points }}</div><div class="hint">{{ lastPoints.jobs + (lastPoints.jobs === 1 ? ' cleaning' : ' cleanings') }}</div></div>
    </div>

    <!-- 2 Dec 2026: assigned cleanings, full width -->
    <section class="card myc-sec myc-top">
      <div class="myc-head"><h2>Assigned cleanings</h2><span class="myc-count" v-if="todo.length">{{ todo.length }}</span></div>
      <div class="myc-empty" v-if="!todo.length">Nothing assigned to you right now.</div>
      <article class="myc-task" v-for="r in todo" :key="r.id" :class="{ late: r.date < today, now: r.date === today }">
        <div class="myc-date" aria-hidden="true">
          <span>{{ r.date === today ? 'Today' : weekday(r.date) }}</span><b>{{ +r.date.slice(8, 10) }}</b><small>{{ monthShort(r.date) }}</small>
        </div>
        <div class="myc-body">
          <div class="myc-unit">{{ r.unitCode }} <span class="myc-soft">· {{ r.propertyName }}</span></div>
          <div class="myc-when">
            {{ (r.date === today ? 'Today' : dayLabel(r.date)) + ', ' + r.slotLabel + (r.slotTime ? ' · ' + r.slotTime : '') }}
            <span class="pill red" v-if="r.date < today">Past day</span>
          </div>
          <div class="myc-tags">
            <span class="pill">{{ r.typeLabel }}</span>
            <span class="pill">{{ (r.points || 0) + ' points' }}</span>
            <span class="pill green" v-if="r.payMethod === 'qr' || r.payMethod === 'bank'">{{ r.payMethod === 'bank' ? 'Bank transfer' : 'QR' }}, already paid</span>
            <span class="pill amber" v-else-if="r.payMethod === 'cash'">{{ 'Collect ' + money(r.amount) + ' cash' }}</span>
          </div>
          <div class="myc-tenant">{{ r.tenantName }}<template v-if="r.phone"> · <a :href="'tel:' + r.phone">{{ r.phone }}</a></template></div>
          <div class="myc-notes" v-if="r.notes">{{ r.notes }}</div>
        </div>
        <div class="myc-act">
          <button type="button" class="btn btn-primary" @click="doneFor = { r, note: '', error: '', photos: 0, photoLink: '' }">Mark done</button>
        </div>
      </article>
    </section>

    <!-- 10 Dec 2026: every check-out at their properties, whoever it is assigned to -->
    <CheckoutList class="myc-top" />

    <div class="myc-grid">
      <div class="myc-main">

        <section class="card myc-sec">
          <div class="myc-head"><h2>Done recently</h2></div>
          <div class="myc-empty" v-if="!doneList.length">No cleanings done yet.</div>
          <div class="myc-done" v-for="r in doneList" :key="r.id">
            <span class="myc-done-d">{{ dayLabel(r.date) }}</span>
            <span class="myc-done-u"><b>{{ r.unitCode }}</b> <span class="myc-soft">{{ r.typeLabel }}</span></span>
            <b class="myc-plus">{{ '+' + (r.points || 0) }}</b>
          </div>
        </section>
      </div>

      <section class="card myc-sec myc-week">
        <div class="myc-head"><h2>My duty</h2><span class="myc-soft myc-small">Next 7 days</span></div>
        <div class="myc-strip" role="tablist" aria-label="Day">
          <button v-for="d in days" :key="d" type="button" role="tab" class="myc-chip" :class="{ on: d === dutyDay, off: !dutyOn(d).length }"
            :aria-selected="String(d === dutyDay)" @click="dutyDay = d">
            <span>{{ d === today ? 'Today' : weekday(d) }}</span><b>{{ +d.slice(8, 10) }}</b>
            <i :title="dutyOn(d).length ? dutyOn(d).length + ' places' : 'Off'">{{ dutyOn(d).length || '–' }}</i>
          </button>
        </div>
        <div class="myc-dayname">{{ (dutyDay === today ? 'Today, ' : '') + dayLabel(dutyDay) }}</div>
        <div class="myc-empty" v-if="!dutyOn(dutyDay).length">Off, no duty this day.</div>
        <ul class="myc-places" v-else>
          <li v-for="(e, i) in dutyOn(dutyDay)" :key="i"><span>{{ e.propertyName }}</span><span class="pill">{{ shiftLabel(e.shift) }}</span></li>
        </ul>
      </section>
    </div>

    <div class="modal-back" v-show="doneFor" @click.self="doneFor = null" v-esc="() => { doneFor = null }">
      <form class="modal dn" v-if="doneFor" role="dialog" aria-modal="true" aria-labelledby="hkDoneTitle" @submit.prevent="markIt()">
        <!-- 2 Dec 2026 (redesign): the cleaning on top, then optional photos and note, the cash payment last (required) -->
        <div class="dn-head">
          <div>
            <h2 id="hkDoneTitle">Mark as done</h2>
            <div class="dn-sub"><b>{{ doneFor.r.unitCode }}</b> · {{ doneFor.r.propertyName }}</div>
            <div class="dn-sub myc-soft">{{ dayLabel(doneFor.r.date) + ', ' + doneFor.r.slotLabel + ' · ' + doneFor.r.typeLabel }}</div>
          </div>
          <span class="pill green">{{ '+' + (doneFor.r.points || 0) + ' points' }}</span>
        </div>
        <div class="notice error" v-show="doneFor.error">{{ doneFor.error }}</div>

        <!-- Optional photos of the unit after cleaning, for every cleaning (QR, cash or none). Drive: Cleaning Photos.
             Operations see them in the request's popup. -->
        <section class="dn-sec">
          <div class="dn-h"><h3>Photos of the unit</h3><span class="dn-tag">Optional</span></div>
          <p class="dn-help">Photos of the cleaned rooms, or anything Operations should see.</p>
          <DriveFiles kind="cleaning-photos" :record-id="doneFor.r.id" :label="`${doneFor.r.unitCode} ${doneFor.r.date}`" />
        </section>

        <section class="dn-sec">
          <div class="dn-h"><h3><label for="hkDoneNote">Note</label></h3><span class="dn-tag">Optional</span></div>
          <input class="input" id="hkDoneNote" v-model="doneFor.note" maxlength="300" placeholder="e.g. Tenant not home, left key with guard">
        </section>

        <!-- Cash: a photo confirming the payment is required (Drive: Cleaning Cash Payments). The cash then goes to an
             Operations member, who banks it at the CDM and adds the offline payment. -->
        <section class="dn-sec dn-cash" v-if="doneFor.r.payMethod === 'cash'">
          <div class="dn-h"><h3>Cash payment</h3><span class="dn-tag req" :class="{ ok: !needPhoto }">{{ needPhoto ? 'Required' : 'Photo added' }}</span></div>
          <div class="dn-amt"><span>Collect from the tenant</span><b>{{ money(doneFor.r.amount) }}</b></div>
          <p class="dn-help">Take a photo of the cash received (or the tenant handing it over). You can mark it done once the photo is uploaded.</p>
          <DriveFiles kind="cleaning-cash" :record-id="doneFor.r.id" :label="`${doneFor.r.unitCode} ${doneFor.r.date}`"
            @loaded="(n, link) => { doneFor.photos = n; if (link) doneFor.photoLink = link; }" @folder="l => { doneFor.photoLink = l; doneFor.photos = Math.max(1, doneFor.photos); }" />
        </section>
        <div class="modal-foot">
          <button type="button" class="btn" @click="doneFor = null">Cancel</button>
          <!-- 2 Dec 2026: cash = cannot press until the cash photo is uploaded -->
          <button class="btn btn-primary" :disabled="busy || needPhoto" :title="needPhoto ? 'Upload the cash photo first' : ''">Mark done</button>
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
import CheckoutList from '@/pages/Operations/housekeeping/CheckoutList.vue';

const me = useSession();
const prevMonth = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

export default {
  components: { DriveFiles, CheckoutList },
  mixins: [liveMixin],
  data() {
    const today = myDay();
    return { today, dutyDay: today, days: Array.from({ length: 7 }, (_, i) => addDays(today, i)), rows: [], roster: {}, cfg: null, loading: true, busy: false, error: '', doneFor: null };
  },
  computed: {
    todo() { return this.rows.filter(r => r.status === 'assigned').sort((a, b) => a.date.localeCompare(b.date) || (a.slotLabel || '').localeCompare(b.slotLabel || '')); },
    todayCount() { return this.todo.filter(r => r.date === this.today).length; },
    doneList() { return this.rows.filter(r => r.status === 'done').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20); },
    monthPoints() { return pointsByPerson(this.rows, this.today.slice(0, 7))[me.user?.uid] || { jobs: 0, points: 0 }; },
    // Cash cleaning: Mark done stays off until a photo of the cash is uploaded
    needPhoto() { const f = this.doneFor; return !!f && f.r.payMethod === 'cash' && (!f.photos || !f.photoLink); },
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
    weekday: d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
    monthShort: d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }),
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
/* 2 Dec 2026 (redesign): theme colours only */
.kpis.k3 { grid-template-columns: repeat(3, minmax(0,1fr)); }
.myc-soft { color: var(--text-2); }
.myc-small { font-size: 13px; }
.myc-grid { display: grid; grid-template-columns: minmax(0, 1fr) min(360px, 38%); gap: 16px; align-items: start; }
.myc-main { min-width: 0; }
.myc-sec { margin-bottom: 16px; }
.myc-top { margin-bottom: 1.5rem; }
.myc-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.myc-head h2 { font-size: 16px; margin: 0; }
.myc-head .myc-small { margin-left: auto; }
.myc-count { min-width: 22px; padding: 1px 8px; border-radius: 999px; background: var(--head, #eef0f2); color: var(--text-2); font-size: 12px; font-weight: 700; text-align: center; }
.myc-empty { padding: 18px; border: 1px dashed var(--border); border-radius: 10px; color: var(--text-2); font-size: 14px; text-align: center; }

/* Cleanings to do */
.myc-task { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 16px; border: 1px solid var(--border); border-left: 3px solid var(--border);
  border-radius: 12px; margin-bottom: 10px; transition: box-shadow .15s ease; }
.myc-task:hover { box-shadow: 0 4px 14px rgba(0,0,0,.05); }
.myc-task.now { border-left-color: var(--accent); }
.myc-task.late { border-left-color: var(--red); }
.myc-date { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 64px; border-radius: 10px; background: var(--head, #f3f4f6); line-height: 1.1; }
.myc-date span, .myc-date small { font-size: 11px; color: var(--text-2); }
.myc-date b { font-size: 22px; }
.myc-task.now .myc-date { background: var(--accent-soft); color: var(--accent); }
.myc-task.now .myc-date span, .myc-task.now .myc-date small { color: var(--accent); }
.myc-body { min-width: 0; display: grid; gap: 5px; }
.myc-unit { font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.myc-unit .myc-soft { font-weight: 400; }
.myc-when { font-size: 14px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.myc-tags { display: flex; gap: 6px; flex-wrap: wrap; }
.myc-tenant { font-size: 13px; color: var(--text-2); }
.myc-notes { font-size: 13px; padding: 8px 10px; border-radius: 8px; background: var(--head, #f6f7f9); white-space: pre-line; overflow-wrap: anywhere; }

/* Done recently */
.myc-done { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: 14px; }
.myc-done:last-child { border-bottom: 0; }
.myc-done-d { color: var(--text-2); font-size: 13px; }
.myc-done-u { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.myc-plus { color: var(--green); }

/* My duty: day strip + the chosen day's places */
.myc-week { position: sticky; top: 16px; }
.myc-strip { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-bottom: 14px; }
.myc-chip { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 0; border: 1px solid var(--border); border-radius: 10px; background: var(--surface, #fff);
  font: inherit; color: var(--text); cursor: pointer; transition: background .15s ease, border-color .15s ease; }
.myc-chip span { font-size: 10px; color: var(--text-2); }
.myc-chip b { font-size: 16px; }
.myc-chip i { font-style: normal; font-size: 11px; font-weight: 600; color: var(--accent); }
.myc-chip.off i { color: var(--muted, #9aa0a6); }
.myc-chip:hover { border-color: var(--accent); }
.myc-chip.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.myc-chip.on span, .myc-chip.on i { color: #fff; }
.myc-dayname { font-size: 13px; font-weight: 700; margin-bottom: 8px; }
.myc-places { list-style: none; margin: 0; padding: 0; }
.myc-places li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--border); font-size: 14px; }
.myc-places li:last-child { border-bottom: 0; }
.myc-places li > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.myc-places .pill { flex: none; }
/* Mark done popup (2 Dec 2026) */
.dn { max-width: 600px; }
.dn-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 14px; margin-bottom: 4px; border-bottom: 1px solid var(--border); }
.dn-head h2 { margin: 0 0 4px; }
.dn-sub { font-size: 14px; }
.dn-sec { padding: 14px 0; border-bottom: 1px solid var(--border); }
.dn-sec:last-of-type { border-bottom: 0; }
.dn-h { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.dn-h h3 { margin: 0; font-size: 15px; font-weight: 700; }
.dn-h label { font: inherit; color: inherit; margin: 0; }
.dn-tag { padding: 1px 8px; border-radius: 999px; background: var(--head, #eef0f2); color: var(--text-2); font-size: 11px; font-weight: 600; }
.dn-tag.req { background: var(--accent-soft); color: var(--accent); }
.dn-tag.req.ok { background: var(--green-soft); color: var(--green); }
.dn-help { margin: 0 0 8px; font-size: 13px; color: var(--text-2); }
.dn-cash { margin-top: 6px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface, #fff); }
.dn-amt { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin: 2px 0 8px; padding: 10px 12px; border-radius: 10px; background: var(--head, #f6f7f9); font-size: 13px; color: var(--text-2); }
.dn-amt b { font-size: 20px; color: var(--text); }
.hk-photo-help { margin: 0 0 6px; }
.hk-soft { color: var(--text-2); }

@media (max-width: 980px) {
  .myc-grid { grid-template-columns: 1fr; }
  .myc-week { position: static; order: -1; }
}
@media (max-width: 600px) {
  .kpis.k3 > .kpi:nth-child(3) { grid-column: 1 / -1; }
  .myc-task { grid-template-columns: 56px minmax(0, 1fr); padding: 14px; gap: 12px; }
  .myc-date { height: 56px; }
  .myc-act { grid-column: 1 / -1; }
  .myc-act .btn { width: 100%; }
  .myc-done { grid-template-columns: 1fr auto; }
  .myc-done-d { grid-column: 1 / -1; }
}
@media (prefers-reduced-motion: reduce) { .myc-task, .myc-chip { transition: none; } }
</style>
