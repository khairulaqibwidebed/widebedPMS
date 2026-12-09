<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>

    <div class="page-head">
      <div>
        <h1>Statement Approvals</h1>
        <div class="sub">Unit statements Accounting has sent to you. Approving completes the statement and locks it.</div>
      </div>
      <div class="head-tools">
        <PropertyPicker v-model="propertyId" :properties="properties" :before="[{ value: 'all', label: 'All properties' }]" @change="refilter()" />
        <MonthPicker :ahead="1" :model-value="tab === 'waiting' ? waitMonth : month" :all-label="tab === 'waiting' ? 'All months' : ''" @update:model-value="pickMonth" />
      </div>
    </div>


    <section class="kpis sa-kpis">
      <button type="button" class="card kpi kpi-link" :class="{ on: tab === 'waiting' }" @click="tab = 'waiting'"><div class="label">Waiting for you</div><div class="value" :class="{ alert: waiting.length }">{{ waiting.length }}</div><div class="hint">Sent by Accounting</div></button>
      <div class="card kpi"><div class="label">Sent back</div><div class="value">{{ returnedCount == null ? '…' : returnedCount }}</div><div class="hint">With Accounting to fix</div></div>
      <button type="button" class="card kpi kpi-link" :class="{ on: tab === 'history' }" @click="openHistory()"><div class="label">History</div><div class="value">{{ historyLoaded ? history.filter(h => h.status === 'approved').length + (historyMore ? '+' : '') : '—' }}</div><div class="hint">{{ historyLoaded ? `approved in ${monthName(month)}` : 'Open to see approved and sent back' }}</div></button>
    </section>

    <!-- Waiting, grouped by property and month -->
    <template v-if="tab === 'waiting'">
      <section class="card" v-if="!groups.length && !loading"><div class="empty">Nothing is waiting for approval.</div></section>
      <!-- 26 Nov 2026 (Khairul): each property month folds (click its title); the first one starts open -->
      <template v-for="(g, gi) in groups" :key="g.key">
        <section class="card sa-group" :class="{ shut: isShut(g, gi) }">
          <div class="card-head">
            <h2><button type="button" class="sa-fold" :aria-expanded="String(!isShut(g, gi))" @click="toggleGroup(g, gi)"><span class="sa-caret" aria-hidden="true">{{ isShut(g, gi) ? '▸' : '▾' }}</span>{{ `${g.propertyName} · ${monthName(g.month)}` }}</button> <span class="pill blue">{{ `${g.items.length} waiting` }}</span></h2>
            <button class="btn btn-primary" :disabled="busy" @click="askAll(g)">{{ `Approve all ${g.items.filter(x => !x.again).length}` }}</button>
          </div>
          <div class="table-wrap" v-if="!isShut(g, gi)">
            <table class="table">
              <thead><tr><th>Unit</th><th>Arrangement</th><th class="num">Total receivable</th><th class="num">Payout</th><th>Sent</th><th>Look at</th><th class="num"></th></tr></thead>
              <tbody>
                <template v-for="a in g.items" :key="a.id">
                  <tr class="clickable m-row" :class="{ 'hand-row': a.handChanges }" @click="view(a)">
                    <td><b>{{ a.unitCode }}</b></td>
                    <td>{{ a.snapshot?.arrangementLabel || '—' }}</td>
                    <td class="num">{{ amt(a.snapshot?.totals?.totalReceivable) }}</td>
                    <td class="num" :class="a.payout < 0 ? 'neg-amt' : ''"><b>{{ amt(a.payout) }}</b></td>
                    <td>{{ `${a.submittedByName || 'Accounting'} · ${stamp(a.submittedAt)}` }}</td>
                    <td><span class="pill red" v-if="a.payout < 0">Negative balance</span> <span class="pill amber" v-if="a.again">Revision after reopen</span> <span class="pill amber hand-pill" v-if="a.handChanges">{{ handText(a.handChanges) }}</span></td>
                    <td class="num"><button class="editlink" @click.stop="view(a)">Review</button></td>
                    <!-- 3 Dec 2026 (Khairul): phone card; tap to review -->
                    <td class="ct-m"><div class="mc-body">
                      <div class="mc-top"><span class="mc-title">{{ a.unitCode }}</span><b class="sa-m-amt" :class="a.payout < 0 ? 'neg-amt' : ''">{{ `RM ${amt(a.payout)}` }}</b></div>
                      <div class="mc-sub">{{ `${a.snapshot?.arrangementLabel || '—'} · receivable ${amt(a.snapshot?.totals?.totalReceivable)}` }}</div>
                      <div class="mc-sub">{{ `${a.submittedByName || 'Accounting'} · ${stamp(a.submittedAt)}` }}</div>
                      <div class="sa-m-tags" v-if="a.payout < 0 || a.again || a.handChanges"><span class="pill red" v-if="a.payout < 0">Negative balance</span><span class="pill amber" v-if="a.again">Revision after reopen</span><span class="pill amber hand-pill" v-if="a.handChanges">{{ handText(a.handChanges) }}</span></div>
                    </div></td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </template>

    <!-- History for the picked month -->
    <template v-else>
      <section class="card">
        <Paged :items="shownHistory" keep-page @page="onHistPage" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Unit</th><th>Property</th><th class="num">Payout</th><th>Result</th><th>When</th></tr></thead>
            <tbody>
              <template v-for="a in pageRows" :key="a.id">
                <tr class="m-row">
                  <td><b>{{ a.unitCode }}</b></td>
                  <td>{{ propertyName(a.propertyId) }}</td>
                  <td class="num">{{ amt(a.payout) }}</td>
                  <td><span class="pill" :class="a.status === 'approved' ? 'green' : 'amber'">{{ a.status === 'approved' ? `Approved by ${a.approvedByName || '—'}` : `Sent back: ${a.returnReason || ''}` }}</span></td>
                  <td>{{ stamp(a.status === 'approved' ? a.approvedAt : a.returnedAt) }}</td>
                  <td class="ct-m"><div class="mc-body">
                    <div class="mc-top"><span class="mc-title">{{ a.unitCode }}</span><b class="sa-m-amt">{{ `RM ${amt(a.payout)}` }}</b></div>
                    <div class="mc-sub">{{ `${propertyName(a.propertyId)} · ${stamp(a.status === 'approved' ? a.approvedAt : a.returnedAt)}` }}</div>
                    <div class="sa-m-tags"><span class="pill" :class="a.status === 'approved' ? 'green' : 'amber'">{{ a.status === 'approved' ? `Approved by ${a.approvedByName || '—'}` : `Sent back: ${a.returnReason || ''}` }}</span></div>
                  </div></td>
                </tr>
              </template>
              <tr v-show="!shownHistory.length"><td colspan="5" class="muted">{{ historyLoaded ? 'Nothing approved or sent back in this month.' : 'Loading…' }}</td></tr>
            </tbody>
          </table>
        </div>
        </Paged>
        <div class="card-foot" v-if="historyBusy && historyLoaded"><span class="help loading-line">Loading more…</span></div>
        <div class="card-foot" v-else-if="historyMore && shownHistory.length <= 10"><button class="btn" @click="loadHistory(true)">Load more</button></div>
      </section>
    </template>

    <!-- Review drawer: the frozen statement Finance sent -->
    <template v-if="sel">
      <div class="drawer-back" @click="close()"></div>
      <aside class="drawer wide" role="dialog" aria-label="Review statement" v-esc="close">
        <div class="drawer-head"><h2>{{ `${sel.unitCode} · ${monthName(sel.month)}` }}</h2><button class="icon-btn" @click="close()" aria-label="Close">×</button></div>
        <div class="drawer-body">
          <div class="notice error" v-show="drawerError">{{ drawerError }}</div>
          <p class="help" style="margin:0 0 12px">{{ `${propertyName(sel.propertyId)} · ${s.arrangementLabel || ''} · sent by ${sel.submittedByName || 'Accounting'}, ${stamp(sel.submittedAt)}. These numbers are frozen.` }}</p>
          <div class="sa-sum">
            <div class="row"><span>{{ s.fixed ? 'Fixed rent' : 'Total receivable' }}</span><span>{{ amt(s.totals.totalReceivable) }}</span></div>
            <template v-if="!s.fixed">
              <div class="row sub"><span>{{ `Service fee (${pct(s.rates.serviceFeePct)})` }}</span><span>{{ amt(-s.totals.serviceFee) }}</span></div>
              <div class="row sub" v-show="s.rates.utilityFeePct"><span>{{ `Utilities (${pct(s.rates.utilityFeePct)})` }}</span><span>{{ amt(-s.totals.utilityFee) }}</span></div>
              <div class="row sub" v-show="s.rates.sstOnFeePct"><span>{{ `SST on fee (${pct(s.rates.sstOnFeePct)})` }}</span><span>{{ amt(-s.totals.sstOnFee) }}</span></div>
            </template>
            <template v-for="e in (s.expenseLines || [])" :key="e.expenseId"><div class="row sub"><span>{{ e.description }}</span><span>{{ amt(e.amount) }}</span></div></template>
            <div class="row total" :class="{ 'neg-amt': s.totals.payout < 0 }"><span>{{ s.totals.payout < 0 ? 'Payout (negative, carried forward)' : 'Payout to owner' }}</span><span>{{ 'RM ' + amt(s.totals.payout) }}</span></div>
          </div>
          <div class="notice warn hand-note" v-if="sel.handChanges">
            <b>Bookings were changed by hand on this unit. Look at them before approving.</b>
            <div v-for="x in addedOnly(sel.handChanges)" :key="'a' + x">{{ `Added: ${x}` }}</div>
            <div v-for="x in (sel.handChanges.moved || [])" :key="'m' + x.reservationNo">{{ `Moved in: ${x.reservationNo} from ${x.from || 'another unit'}${x.reason ? ' (' + x.reason + ')' : ''}` }}</div>
            <div v-for="x in (sel.handChanges.movedOut || [])" :key="'o' + x.reservationNo">{{ `Moved out: ${x.reservationNo} to ${x.to || 'another unit'}${x.reason ? ' (' + x.reason + ')' : ''}` }}</div>
            <div v-for="x in (sel.handChanges.removed || [])" :key="'r' + x.reservationNo">{{ `Removed: ${x.reservationNo}${x.reason ? ' (' + x.reason + ')' : ''}` }}</div>
          </div>
          <h3 class="t">{{ `Bookings · ${(s.lines || []).length}` }}</h3>
          <div class="table-wrap">
            <table class="table sa-lines">
              <thead><tr><th>Reservation</th><th>Source</th><th>Check-in</th><th>Check-out</th><th class="num">Nights</th><th class="num">Guest paid</th><th class="num">Owner share</th></tr></thead>
              <tbody>
                <template v-for="l in (s.lines || [])" :key="l.reservationNo">
                  <tr class="m-row" :class="{ 'hand-line': l.manual || l.moved }"><td>{{ l.reservationNo }} <span class="pill amber" v-if="l.manual">Manual</span> <span class="pill amber" v-if="l.moved">{{ 'Moved from ' + l.moved }}</span></td><td>{{ l.source }}</td><td>{{ dmy(l.arrival) }}</td><td>{{ dmy(l.departure) }}</td><td class="num">{{ l.nights }}</td><td class="num">{{ amt(l.guestPaid) }}</td><td class="num"><b>{{ amt(l.pto) }}</b></td><td class="ct-m"><div class="mc-body"><div class="mc-top"><span class="mc-title">{{ l.reservationNo }}</span><span class="mc-tags"><span class="pill amber" v-if="l.manual">Manual</span><span class="pill amber" v-if="l.moved">{{ 'Moved from ' + l.moved }}</span></span></div><div class="mc-sub">{{ `${l.source} · ${l.nights} ${l.nights === 1 ? 'night' : 'nights'}` }}</div><div class="mc-sub">{{ `${dmy(l.arrival)} to ${dmy(l.departure)} · guest paid ${amt(l.guestPaid)}` }}</div><div class="mc-line"><span>Owner share</span><b>{{ `RM ${amt(l.pto)}` }}</b></div></div></td></tr>
                </template>
                <tr v-show="!(s.lines || []).length"><td colspan="7" class="muted">No bookings checked out this month.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="confirm-box" v-show="returning">
            <div class="field"><label for="saWhy">Why is it sent back? <span style="color:#d92d20">*required</span></label><input class="input" id="saWhy" v-model="returnReason" placeholder="e.g. Cleaning fee looks wrong"></div>
          </div>
        </div>
        <div class="drawer-foot">
          <button class="btn" v-show="!returning" @click="startReturn()" :disabled="busy">Send back</button>
          <button class="btn" v-show="returning" @click="returning = false" :disabled="busy">Cancel</button>
          <button class="btn btn-primary" v-show="returning" @click="sendBack()" :disabled="busy || !returnReason.trim()">Send back to Accounting</button>
          <button class="btn btn-primary" v-show="!returning" @click="approveOne()" :disabled="busy">{{ busy ? 'Approving…' : 'Approve' }}</button>
        </div>
      </aside>
    </template>
  </main>
</template>

<script>
import { collection, doc, getCountFromServer, getDoc, getDocs, query, where, limit, orderBy, startAfter, documentId, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { loadProperties, audit, friendlyError } from '@/lib/finance-data.js';
import { completeStatement } from '@/lib/statement-approve.js';
import { monthEndFromSummaries } from '@/lib/summaries.js';
import { propertyMonth, canWriteSummaries } from '@/lib/summary-data.js';
import { paymentSummary } from '@/lib/engine.js';
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { amt, pct, dmy, stamp, monthName, monthOffset } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { askConfirm } from '@/lib/confirm.js';
import Paged from '@/components/Paged.vue';
import MonthPicker from '@/components/MonthPicker.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import { liveMixin } from '@/lib/use-live.js';
import { scoped, getScoped, countScoped, myProperties } from '@/lib/property-scope.js';

const me = useSession();
const msOf = t => (t?.toMillis ? t.toMillis() : 0);

const HISTORY_PAGE = 30;   // the history is an audit log: 30 entries per read, only when the History tab is opened, more on request
export default {
  mixins: [liveMixin],
  components: { PropertyPicker, MonthPicker, OptionPicker, Paged },
  data() {
    return {
      amt, pct, dmy, stamp, monthName,
      tab: 'waiting', groupShut: {}, properties: [], propertyId: 'all', month: monthOffset(-1), waitMonth: '',
      HISTORY_PAGE, historyMore: false, historyLast: null, historyBusy: false, waiting: [], returnedCount: null, history: [], historyLoaded: false,
      loading: true, busy: false, error: '', okMsg: '',
      sel: null, drawerError: '', returning: false, returnReason: '', overrideReason: ''
    };
  },
  computed: {
    propertyOptions() { return [{ value: 'all', label: 'All properties' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))]; },
    s() { return this.sel.snapshot; },
    shownHistory() {
      return this.history.filter(h => this.propertyId === 'all' || h.propertyId === this.propertyId)
        .sort((a, b) => msOf(b.approvedAt || b.returnedAt) - msOf(a.approvedAt || a.returnedAt));
    },
    // One group per property and month, oldest month first, so the Director clears the oldest first.
    groups() {
      const m = new Map();
      for (const a of this.waiting) {
        if (this.propertyId !== 'all' && a.propertyId !== this.propertyId) continue;
        if (this.waitMonth && a.month !== this.waitMonth) continue;
        const key = `${a.propertyId}|${a.month}`;
        if (!m.has(key)) m.set(key, { key, propertyId: a.propertyId, propertyName: this.propertyName(a.propertyId), month: a.month, items: [] });
        m.get(key).items.push(a);
      }
      return [...m.values()].map(g => ({ ...g, items: g.items.sort((x, y) => (x.unitCode || '').localeCompare(y.unitCode || '', undefined, { numeric: true })) }))
        .sort((x, y) => x.month.localeCompare(y.month) || x.propertyName.localeCompare(y.propertyName));
    }
  },
  async created() { await this.load(); },
  methods: {
    // A booking moved in shows only as Moved in, even if it was first added by hand on the other unit (statements sent before 3 Nov listed it twice)
    addedOnly(h) { return (h?.added || []).filter(x => !(h.moved || []).some(m => m.reservationNo === x)); },
    handText(h) { const add = this.addedOnly(h); return [add.length ? `${add.length} added` : '', h.moved?.length ? `${h.moved.length} moved in` : '', h.movedOut?.length ? `${h.movedOut.length} moved out` : '', h.removed?.length ? `${h.removed.length} removed` : ''].filter(Boolean).join(' · '); },
    isShut(g, i) { return g.key in this.groupShut ? this.groupShut[g.key] : i > 0; },
    toggleGroup(g, i) { this.groupShut = { ...this.groupShut, [g.key]: !this.isShut(g, i) }; },
    propertyName(id) { return this.properties.find(p => p.id === id)?.name || id; },
    // On Waiting the month is an optional filter (all months until one is picked); on History it picks the month to read
    pickMonth(m) { if (this.tab === 'waiting') this.waitMonth = m; else { this.month = m; this.loadHistory(); } },
    refilter() { /* the lists are filtered by propertyId in the computed values */ },
    async load() {
      this.loading = true; this.error = '';
      try {
        this.properties = await loadProperties();
      } catch (e) { this.error = friendlyError(e, 'load the approvals'); this.loading = false; return; }
      // Live (6 Nov 2026): statements sent, approved or returned by someone else show without a refresh.
      // If the open one is approved or returned elsewhere, its drawer closes with a note.
      this.live('waiting', scoped(query(collection(db, 'approvals'), where('status', '==', 'submitted'))), rows => {   // my properties only
        this.waiting = rows; this.loading = false;
        if (this.sel && !this.busy && this.tab === 'waiting' && !rows.some(r => r.id === this.sel.id)) {
          this.sel = null; this.okMsg = 'That statement was just approved or returned by someone else.';
        }
        this.countReturned();
      }, { onError: e => { this.error = e.friendly || friendlyError(e, 'load the approvals'); this.loading = false; } });
    },
    // Returned count for the tab (a count costs one read per 1,000)
    countReturned() {
      countScoped(scoped(query(collection(db, 'approvals'), where('status', '==', 'returned')))).then(n => { this.returnedCount = n; }).catch(() => {});
    },
    // Reaching the last loaded page fetches the next 30 (nothing is read ahead of time)
    onHistPage({ page, last }) { if (page >= last && this.historyMore && !this.historyBusy) this.loadHistory(true); },
    async openHistory() { this.tab = 'history'; if (!this.historyLoaded) await this.loadHistory(); },
    async loadHistory(more = false) {
      if (!more) { this.historyLoaded = false; this.history = []; this.historyLast = null; this.historyMore = false; }
      this.historyBusy = true;
      try {
        // Staff: the whole month for my properties at once (two statuses x 15 properties per query, Firestore's 30 limit)
        if (myProperties()) {
          const all = await getScoped(scoped(query(collection(db, 'approvals'), where('month', '==', this.month), where('status', 'in', ['approved', 'returned'])), 'propertyId', { per: 15 }));
          this.history = all.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
          this.historyMore = false; this.historyBusy = false; this.historyLoaded = true;
          return;
        }
        const q = query(collection(db, 'approvals'), where('month', '==', this.month), where('status', 'in', ['approved', 'returned']),
          orderBy(documentId()), ...(more && this.historyLast ? [startAfter(this.historyLast)] : []), limit(HISTORY_PAGE));
        const snap = await getDocs(q);
        this.history = [...this.history, ...snap.docs.map(d => ({ id: d.id, ...d.data() }))];
        this.historyLast = snap.docs[snap.docs.length - 1] || this.historyLast;
        this.historyMore = snap.docs.length === HISTORY_PAGE;
      } catch (e) { this.error = friendlyError(e, 'load the history'); }
      this.historyBusy = false;
      this.historyLoaded = true;
    },
    view(a) { this.sel = a; this.drawerError = ''; this.returning = false; this.returnReason = ''; this.overrideReason = ''; },
    close() { if (!this.busy) this.sel = null; },
    startReturn() { this.returning = true; this.$nextTick(() => document.getElementById('saWhy')?.focus()); },

    // The month's units, who is done and the totals, the same way Month-end payout works them out.
    async monthContext(propertyId, month) {
      const ps = await getDoc(doc(db, 'properties', propertyId));
      const prop = { id: propertyId, ...(ps.exists() ? ps.data() : {}) };
      const pm = await propertyMonth(prop, month, { me, canWrite: canWriteSummaries(me), unitSummaries: true });
      const { rows } = monthEndFromSummaries(pm.units, month);
      return { unitIds: rows.map(r => r.unitId), doneIds: new Set(rows.filter(r => r.status === 'completed').map(r => r.unitId)),
        summary: paymentSummary(rows.map(r => ({ fixed: r.fixed, payout: r.totals.payout, totalReceivable: r.totals.totalReceivable }))) };
    },
    async approve(a, ctx, overrideReason = '') {
      const res = await completeStatement({ r: a.snapshot, propertyId: a.propertyId, month: a.month, me, unitIds: ctx.unitIds, doneIds: ctx.doneIds,
        summary: ctx.summary, overrideReason, approval: a });
      ctx.doneIds.add(a.unitId);
      this.waiting = this.waiting.filter(x => x.id !== a.id);
      this.history = this.history.filter(x => x.id !== a.id);
      if (a.month === this.month) this.history.push({ ...a, status: 'approved', approvedByName: me.name, approvedAt: null });
      return res;
    },
    async approveOne() {
      const a = this.sel; if (!a || this.busy) return;
      const ok = await askConfirm({ title: `Approve ${a.unitCode}?`,
        message: `This completes and locks ${a.unitCode} for ${monthName(a.month)}. Payout to owner: RM ${amt(a.payout)}.`, confirmText: 'Approve & complete' });
      if (!ok) return;
      this.busy = true; this.drawerError = '';
      try {
        const ctx = await this.monthContext(a.propertyId, a.month);
        await this.approve(a, ctx, this.overrideReason);
        this.okMsg = `${a.unitCode} approved and completed for ${monthName(a.month)}.`;
        this.sel = null;
        this.tellApproved([a]);
      } catch (e) { this.drawerError = e.code ? friendlyError(e, 'approve the statement') : e.message; }
      this.busy = false;
    },
    async askAll(g) {
      const list = g.items.filter(x => !x.again);
      const skipped = g.items.length - list.length;
      if (!list.length) { this.error = 'Every statement here was reopened, so each needs its own reason. Open them one by one.'; return; }
      const ok = await askConfirm({ title: `Approve ${list.length} statements?`,
        message: `${g.propertyName} · ${monthName(g.month)}. Each one is completed and locked, and negative balances carry forward into next month.` + (skipped ? ` ${skipped} reopened statement${skipped === 1 ? '' : 's'} will be left for you to open one by one.` : ''),
        confirmText: `Approve ${list.length}` });
      if (!ok) return;
      this.busy = true; this.error = ''; this.okMsg = '';
      let done = 0;
      try {
        const ctx = await this.monthContext(g.propertyId, g.month);
        for (const a of list) { await this.approve(a, ctx); done++; }
        this.okMsg = `${done} statement${done === 1 ? '' : 's'} approved for ${g.propertyName} · ${monthName(g.month)}.`;
      } catch (e) {
        this.tellApproved(list.slice(0, done));
        this.error = `${done} approved, then it stopped: ` + (e.code ? friendlyError(e, 'approve the statements') : e.message);
      }
      if (done === list.length) this.tellApproved(list);
      this.busy = false;
    },
    // Approved (3 Nov 2026): the person who sent each statement is told (one notice per person, however many units),
    // and Finance gets "Owner payment due" for the units with money to pay. Best effort, never blocks the approval.
    tellApproved(list) {
      if (!list.length) return;
      const jobs = [], bySender = new Map();
      for (const a of list) if (a.submittedBy && a.submittedBy !== me.user.uid) bySender.set(a.submittedBy, [...(bySender.get(a.submittedBy) || []), a]);
      for (const [uid, items] of bySender) {
        const a = items[0];
        jobs.push(notifyUser({ recipientUid: uid, type: 'statement', refId: a.id, link: `/Finance/month-end?property=${a.propertyId}&month=${a.month}`,
          title: items.length === 1 ? 'Statement approved' : `${items.length} statements approved`,
          message: `${items.map(x => x.unitCode).join(', ').slice(0, 300)} · ${monthName(a.month)} approved by ${me.name}.` }));
      }
      const due = list.filter(a => Number(a.payout) > 0.004);
      if (due.length) {
        const a = due[0];
        jobs.push(notifyGroup({ perm: 'invoices.edit', propertyId: a.propertyId || null, type: 'statement', refId: a.id, link: `/Finance/invoices?property=${a.propertyId}&month=${a.month}`,
          title: 'Owner payment due',
          message: (due.length === 1 ? `${a.unitCode} · ${monthName(a.month)}: RM ${amt(a.payout)} to pay the owner.` : `${due.length} units · ${monthName(a.month)}: ${due.map(x => x.unitCode).join(', ')}`.slice(0, 500)) }));
      }
      Promise.allSettled(jobs).then(r => r.forEach(x => { if (x.status === 'rejected') console.warn('Notification not sent:', x.reason); }));
    },
    async sendBack() {
      const a = this.sel; if (!a || this.busy || !this.returnReason.trim()) return;
      this.busy = true; this.drawerError = '';
      try {
        const reason = this.returnReason.trim();
        const b = writeBatch(db);
        b.update(doc(db, 'approvals', a.id), { status: 'returned', returnReason: reason, returnedBy: me.user.uid, returnedByName: me.name, returnedAt: serverTimestamp() });
        audit(b, me, { action: 'statement.return', entity: `approvals/${a.id}`, propertyId: a.propertyId, month: a.month,
          changes: [{ field: 'status', old: 'submitted', new: 'returned' }], reason });
        await b.commit();
        // To the person who sent it (3 Nov 2026); to all of Finance only for an old record with no sender
        const back = { title: 'Statement sent back', message: `${a.unitCode} · ${monthName(a.month)}: ${reason}`,
          type: 'statement', link: `/Finance/month-end?property=${a.propertyId}&month=${a.month}`, refId: a.id };
        (a.submittedBy ? (a.submittedBy !== me.user.uid ? notifyUser({ ...back, recipientUid: a.submittedBy }) : Promise.resolve()) : notifyGroup({ ...back, perm: 'monthEnd.edit', propertyId: a.propertyId || null }))
          .catch(e => console.warn('Accounting notification not sent:', e));
        this.waiting = this.waiting.filter(x => x.id !== a.id);
        if (this.returnedCount != null) this.returnedCount++;
        this.okMsg = `${a.unitCode} sent back to Accounting.`;
        this.sel = null;
      } catch (e) { this.drawerError = friendlyError(e, 'send the statement back'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.sa-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.sa-group { margin-bottom: 16px; }
.sa-group.shut .card-head { margin-bottom: 0; }
.sa-fold { background: none; border: 0; padding: 0; font: inherit; color: inherit; cursor: pointer; display: inline-flex; align-items: center; }
.sa-fold:hover { color: var(--accent); }
.sa-caret { display: inline-block; width: 18px; color: var(--muted); font-size: 14px; }
.sa-group .card-head h2 { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sa-sum { margin-bottom: 18px; }
.sa-sum .row { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.sa-sum .row.sub { color: var(--text-2); font-size: 13px; padding-left: 12px; }
.sa-sum .row.total { font-weight: 700; font-size: 15px; border-bottom: 0; }
h3.t { font-size: 14px; margin: 4px 0 8px; }
@media (max-width: 700px) { .sa-kpis { grid-template-columns: 1fr; } }
  .hand-row td:first-child { box-shadow: inset 4px 0 0 #E8A100; }
  .hand-pill { font-weight: 700; }
  .hand-note { margin-bottom: 12px; }
  .hand-note div { font-size: 13px; margin-top: 2px; }
  .hand-line td { background: rgba(232, 161, 0, .12); }
  /* 3 Dec 2026: phones */
  @media (max-width: 600px) {
    .sa-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
    .sa-kpis .kpi { padding: 10px; }
    .sa-kpis .hint { display: none; }
    .sa-group .card-head { flex-wrap: wrap; gap: 8px; }
    .sa-group .card-head .btn { width: 100%; }
    .sa-m-amt { flex: none; white-space: nowrap; font-size: 0.9375rem; font-variant-numeric: tabular-nums; }
    .sa-m-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .sa-m-tags .pill { white-space: normal; }
    .hand-row td.ct-m { box-shadow: none; }
    .table tr.hand-row, .table tr.hand-line { border-left: 4px solid #E8A100; }
    .hand-line td.ct-m { background: transparent; }
  }
</style>
