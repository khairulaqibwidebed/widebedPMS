<template>
  <section>
    <!-- Tenant cleaning requests. Operations review each one, then assign a housekeeper (people on duty at that property that
         day are listed first), or reject it with a reason the tenant sees on the tenant portal.
         2 Dec 2026: requests from the tenant portal (source 'portal'). Adding or moving one into a full session asks first
         (sessions per property: Settings > Cleanings per session, one day: Today). -->
    <div class="hk-bar">
      <div class="pills" role="group" aria-label="Show">
        <button v-for="f in FILTERS" :key="f.key" type="button" class="pill-btn" :class="{ on: filter === f.key }" @click="filter = f.key">
          {{ f.label + (f.key !== 'all' ? ' (' + countOf(f.key) + ')' : '') }}
        </button>
      </div>
      <div class="hk-tools">
        <input class="input" type="search" v-model="search" placeholder="Search unit, property or tenant" aria-label="Search requests">
        <button type="button" class="btn btn-primary" @click="openAdd()">+ Add request</button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Day</th><th>Unit</th><th>Tenant</th><th>Cleaning</th><th>Status</th><th>Housekeeper</th><th></th></tr></thead>
        <tbody>
          <tr v-if="!shown.length"><td colspan="7" class="muted">{{ filter === 'pending' ? 'No requests waiting for review.' : 'Nothing to show.' }}</td></tr>
          <tr v-for="r in shown" :key="r.id">
            <td><b>{{ dayLabel(r.date) }}</b><div class="small hk-soft">{{ r.slotLabel + (r.slotTime ? ' · ' + r.slotTime : '') }}</div></td>
            <td><b>{{ r.unitCode }}</b><div class="small hk-soft">{{ r.propertyName }}</div></td>
            <td>{{ r.tenantName }}<div class="small hk-soft" v-if="r.phone">{{ r.phone }}</div></td>
            <td>{{ r.typeLabel }}<div class="small hk-soft" v-if="r.payMethod">{{ payLine(r) }}<span class="pill green hk-paid" v-if="isPaid(r)">Paid</span></div><div class="small hk-soft hk-notes" v-if="r.notes">{{ r.notes }}</div></td>
            <td><span class="pill" :class="STATUS[r.status]?.color">{{ STATUS[r.status]?.short || r.status }}</span>
              <div class="small hk-soft">{{ sourceText(r) }}</div></td>
            <td>{{ r.assignedName || '—' }}</td>
            <td><button type="button" class="btn btn-sm" @click="openReview(r)">{{ OPEN.includes(r.status) ? 'Review' : 'View' }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Review: assign, change the day, reject, cancel, mark done -->
    <div class="modal-back" v-show="rv" @click.self="rv = null" v-esc="() => { rv = null }">
      <div class="modal hk-rv" v-if="rv" role="dialog" aria-modal="true" aria-labelledby="hkRvTitle">
        <h2 id="hkRvTitle">{{ rv.r.unitCode + ' · ' + rv.r.propertyName }}</h2>
        <div class="notice error" v-show="rv.error">{{ rv.error }}</div>
        <dl class="hk-dl">
          <dt>Tenant</dt><dd>{{ rv.r.tenantName + (rv.r.phone ? ' · ' + rv.r.phone : '') + (rv.r.bookingRef ? ' · booking ' + rv.r.bookingRef : '') }}</dd>
          <dt>From</dt><dd>{{ sourceText(rv.r) }}</dd>
          <dt>Asked for</dt><dd>{{ dayLabel(rv.r.date) + ', ' + rv.r.slotLabel + (rv.r.slotTime ? ' (' + rv.r.slotTime + ')' : '') + ' · ' + rv.r.typeLabel }}</dd>
          <!-- 2 Dec 2026 (Khairul): QR = the Offline Payments record from the tenant's screenshot; Cash = the housekeeper's photo on Mark done -->
          <template v-if="rv.r.payMethod"><dt>Payment</dt><dd>{{ payLine(rv.r) }}
            <template v-if="rv.r.payMethod === 'qr' && rv.r.offlinePaymentId"> · <span class="pill" :class="rv.payStatus === 'Checked' ? 'green' : 'amber'">{{ rv.payStatus === 'Checked' ? 'Paid (checked by Finance)' : rv.payStatus || 'Sent to Offline Payments' }}</span>
              <RouterLink v-if="rv.payOpen" class="hk-paylink" :to="{ path: '/Finance/offline-payments' }">Offline Payments</RouterLink></template>
            <template v-else-if="rv.r.cashPhoto"> · <a :href="rv.r.cashPhoto" target="_blank" rel="noopener">Cash photo</a></template>
            <template v-else-if="rv.r.status === 'done'"> · <span class="hk-soft">no cash photo</span></template></dd></template>
          <dt v-if="rv.r.notes">Notes</dt><dd v-if="rv.r.notes" class="hk-notes">{{ rv.r.notes }}</dd>
          <dt>Status</dt><dd><span class="pill" :class="STATUS[rv.r.status]?.color">{{ STATUS[rv.r.status]?.label }}</span></dd>
          <template v-if="rv.r.assignedName"><dt>Housekeeper</dt><dd>{{ rv.r.assignedName + (rv.r.assignedByName ? ' (assigned by ' + rv.r.assignedByName + ')' : '') }}</dd></template>
          <template v-if="rv.r.status === 'done'"><dt>Done</dt><dd>{{ 'By ' + (rv.r.doneByName || '—') + ' · ' + (rv.r.points || 0) + ' points' + (rv.r.doneNote ? ' · ' + rv.r.doneNote : '') }}</dd></template>
          <template v-if="rv.r.rejectReason"><dt>Reason</dt><dd>{{ rv.r.rejectReason }}</dd></template>
          <template v-if="['rejected', 'cancelled'].includes(rv.r.status)"><dt>Closed by</dt><dd>{{ rv.r.closedByName || '—' }}</dd></template>
        </dl>

        <template v-if="OPEN.includes(rv.r.status) && !rv.rejecting">
          <div class="notice warn" v-if="rv.r.payMethod === 'qr' && rv.payStatus && rv.payStatus !== 'Checked'">Finance has not checked this QR payment yet. You can still assign the cleaning.</div>
          <div class="notice warn" v-if="rv.r.source === 'portal' && rv.r.payMethod === 'qr' && !rv.r.offlinePaymentId">The tenant pays by QR on the tenant portal after you assign a housekeeper.</div>
          <div class="notice warn" v-if="rv.full">{{ rv.full }}</div>
          <div class="hk-form">
            <FormField id="hkRvDate" label="Day" type="date" v-model="rv.date" req />
            <div class="field"><label id="hkRvSlot">Time slot</label><OptionPicker v-model="rv.slotId" :options="slotOptions" label="Time slot" aria-labelledby="hkRvSlot" /></div>
            <div class="field"><label id="hkRvType">Cleaning</label><OptionPicker v-model="rv.typeId" :options="typeOptions" label="Cleaning" aria-labelledby="hkRvType" /></div>
            <div class="field"><label class="req" id="hkRvWho">Housekeeper</label>
              <OptionPicker v-model="rv.uid" :options="whoOptions" label="Housekeeper" searchable aria-labelledby="hkRvWho" />
              <div class="small hk-soft">{{ rv.rosterLoading ? 'Checking the roster…' : dutyNote }}</div></div>
          </div>
        </template>
        <div class="field" v-if="rv.rejecting"><label class="req" for="hkRvWhy">Reason (the tenant sees it)</label>
          <textarea class="input" id="hkRvWhy" v-model="rv.reason" maxlength="300" style="height:80px" placeholder="e.g. No housekeeper free that day, please pick another day"></textarea>
          <div class="small hk-soft" v-if="paidQr(rv.r)">The tenant already paid by QR, so they will be asked to pick another day.</div></div>
        <div class="field" v-if="rv.doneMode"><label for="hkRvDone">Note (optional)</label>
          <input class="input" id="hkRvDone" v-model="rv.doneNote" maxlength="300" placeholder="e.g. Done by Siti, tenant not home"></div>

        <div class="modal-foot">
          <template v-if="rv.rejecting">
            <button type="button" class="btn" @click="rv.rejecting = false">Back</button>
            <button type="button" class="btn btn-danger" :disabled="busy" @click="close('rejected')">Reject request</button>
          </template>
          <template v-else-if="rv.doneMode">
            <button type="button" class="btn" @click="rv.doneMode = false">Back</button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="done()">Mark done</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-danger hk-left" v-if="rv.r.status === 'pending'" @click="rv.rejecting = true">Reject</button>
            <button type="button" class="btn hk-left" v-if="rv.r.status === 'assigned'" :disabled="busy" @click="close('cancelled')">Cancel cleaning</button>
            <button type="button" class="btn" v-if="rv.r.status === 'assigned'" @click="rv.doneMode = true">Mark done</button>
            <button type="button" class="btn" @click="rv = null">Close</button>
            <button type="button" class="btn btn-primary" v-if="OPEN.includes(rv.r.status)" :disabled="busy" @click="assign()">{{ rv.r.status === 'assigned' ? 'Save changes' : 'Assign' }}</button>
          </template>
        </div>
      </div>
    </div>

    <!-- Add a request by hand (a tenant who called or messaged) -->
    <div class="modal-back" v-show="add" @click.self="add = null" v-esc="() => { add = null }">
      <form class="modal" v-if="add" role="dialog" aria-modal="true" aria-labelledby="hkAddTitle" @submit.prevent="saveAdd()">
        <h2 id="hkAddTitle">Add a cleaning request</h2>
        <div class="notice error" v-show="add.error">{{ add.error }}</div>
        <div class="field"><label class="req" id="hkAddProp">Property</label><OptionPicker v-model="add.propertyId" :options="propOptions" label="Property" searchable aria-labelledby="hkAddProp" @change="add.unitId = ''" /></div>
        <div class="field"><label class="req" id="hkAddUnit">Unit</label><OptionPicker v-model="add.unitId" :options="unitOptions" label="Unit" searchable :disabled="!add.propertyId" aria-labelledby="hkAddUnit" /></div>
        <FormField id="hkAddName" label="Tenant's name" v-model="add.tenantName" req />
        <FormField id="hkAddPhone" label="Phone" v-model="add.phone" />
        <FormField id="hkAddDate" label="Day" type="date" v-model="add.date" :min="today" req />
        <div class="field"><label class="req" id="hkAddSlot">Time slot</label><OptionPicker v-model="add.slotId" :options="slotOptions" label="Time slot" aria-labelledby="hkAddSlot" /></div>
        <div class="field"><label class="req" id="hkAddType">Cleaning</label><OptionPicker v-model="add.typeId" :options="typeOptions" label="Cleaning" aria-labelledby="hkAddType" /></div>
        <div class="field"><label for="hkAddNotes">Notes</label><textarea class="input" id="hkAddNotes" v-model="add.notes" maxlength="500" style="height:70px"></textarea></div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="add = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">Add request</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { notifyUser } from '@/services/notificationService.js';
import { askConfirm } from '@/lib/confirm.js';
import { STATUS, OPEN, dayLabel, myDay, loadRoster, addRequest, assignRequest, closeRequest, markDone, MY_TASKS_PATH, capOf, slotCap, usedFor } from '@/lib/cleaning.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';

const me = useSession();
const FILTERS = [{ key: 'pending', label: 'Waiting' }, { key: 'assigned', label: 'Assigned' }, { key: 'done', label: 'Done' }, { key: 'closed', label: 'Rejected / cancelled' }, { key: 'all', label: 'All' }];
const inFilter = (r, f) => f === 'all' || (f === 'closed' ? ['rejected', 'cancelled'].includes(r.status) : r.status === f);

export default {
  components: { FormField, OptionPicker },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true }, units: { type: Array, required: true },
    housekeepers: { type: Array, required: true }, requests: { type: Array, required: true }, cap: { type: Object, default: () => ({}) } },
  data() { return { STATUS, OPEN, FILTERS, filter: 'pending', search: '', rv: null, add: null, busy: false, today: myDay(), rosterCache: {}, payStat: {}, payLoading: false }; },
  computed: {
    shown() {
      const q = this.search.trim().toLowerCase();
      const list = this.requests.filter(r => inFilter(r, this.filter)
        && (!q || [r.unitCode, r.propertyName, r.tenantName].some(x => String(x || '').toLowerCase().includes(q))));
      // Open ones soonest first; closed ones newest first
      const open = ['pending', 'assigned'].includes(this.filter);
      return list.sort((a, b) => (open ? 1 : -1) * ((a.date || '').localeCompare(b.date || '') || (a.slotLabel || '').localeCompare(b.slotLabel || '')));
    },
    slotOptions() { return this.cfg.slots.map(s => ({ value: s.id, label: s.label + (s.time ? ' (' + s.time + ')' : '') })); },
    typeOptions() { return this.cfg.types.map(t => ({ value: t.id, label: `${t.label} (${t.points} pts)` })); },
    propOptions() { return [{ value: '', label: 'Choose the property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))]; },
    unitOptions() { return [{ value: '', label: 'Choose the unit' }, ...this.units.filter(u => u.propertyId === this.add?.propertyId).map(u => ({ value: u.id, label: u.unitCode }))]; },
    // Roster of the review's day: who is on duty at this property (and which shift)
    onDuty() {
      if (!this.rv) return {};
      const out = {};
      for (const e of this.rosterCache[this.rv.date] || []) if (e.propertyId === this.rv.r.propertyId) out[e.uid] = (out[e.uid] ? out[e.uid] + ', ' : '') + this.shiftLabel(e.shift);
      return out;
    },
    // On duty here first (with their shift), then everyone else; plus jobs they already have that day
    whoOptions() {
      const jobs = uid => this.requests.filter(r => r.id !== this.rv?.r.id && r.assignedUid === uid && r.date === this.rv?.date && r.status === 'assigned').length;
      const list = this.housekeepers.map(p => {
        const duty = this.onDuty[p.uid], n = jobs(p.uid);
        return { value: p.uid, label: p.name + (duty ? ` · on duty here (${duty})` : '') + (n ? ` · ${n} ${n === 1 ? 'job' : 'jobs'} that day` : ''), duty: !!duty, name: p.name };
      }).sort((a, b) => (b.duty - a.duty) || a.name.localeCompare(b.name));
      // Someone assigned before who is no longer a housekeeper
      if (this.rv?.r.assignedUid && !list.some(o => o.value === this.rv.r.assignedUid)) list.push({ value: this.rv.r.assignedUid, label: this.rv.r.assignedName || 'Former staff' });
      return [{ value: '', label: 'Choose the housekeeper' }, ...list];
    },
    dutyNote() {
      const n = Object.keys(this.onDuty).length;
      return n ? `${n} ${n === 1 ? 'housekeeper is' : 'housekeepers are'} on duty at this property that day (listed first).` : 'Nobody is on the roster at this property that day.';
    }
  },
  watch: {
    'rv.date'(d) { if (d) this.loadDay(d); this.checkFull(); },
    // Show when the chosen session is already full
    'rv.slotId'() { this.checkFull(); }, rosterCache() { this.checkFull(); }, requests() { this.checkFull(); this.loadPayStats(); }
  },
  mounted() { this.loadPayStats(); },
  methods: {
    dayLabel,
    paidQr: r => r.payMethod === 'qr' && !!r.offlinePaymentId,
    sourceText(r) { return r.source === 'portal' ? 'Tenant portal' : r.source === 'staff' ? 'Added by ' + (r.createdByName || 'staff') : 'Tenant link (old)'; },
    // Free places in a session: { cap, used } (roster of that day must be loaded)
    room(pid, date, slotId, skip) {
      const hk = new Set(this.housekeepers.map(p => p.uid));
      return { cap: slotCap(capOf(this.cap[pid], date), this.rosterCache[date] || [], hk, pid, slotId), used: usedFor(this.requests, pid, date, slotId, skip) };
    },
    fullText(pid, date, slotId, skip) {
      const { cap, used } = this.room(pid, date, slotId, skip);
      if (used < cap) return '';
      const slot = this.cfg.slots.find(s => s.id === slotId)?.label || 'This session';
      return cap ? `${slot} on ${dayLabel(date)} is full at this property (${used} of ${cap} booked).` : `${slot} on ${dayLabel(date)} has no places at this property (nobody on the duty calendar, or the limit is 0).`;
    },
    // Only when the day or time is being changed: a request already in its session keeps its place
    checkFull() {
      const v = this.rv; if (!v) return;
      v.full = v.date && v.slotId && OPEN.includes(v.r.status) && (v.date !== v.r.date || v.slotId !== v.r.slotId) && this.rosterCache[v.date] ? this.fullText(v.r.propertyId, v.date, v.slotId, v.r.id) : '';
    },
    countOf(f) { return this.requests.filter(r => inFilter(r, f)).length; },
    shiftLabel(s) { return s === 'full' ? 'Full day' : this.cfg.slots.find(x => x.id === s)?.label || s; },
    async loadDay(d) {
      if (this.rosterCache[d] || !this.rv) return;
      this.rv.rosterLoading = true;
      try { const r = await loadRoster([d]); this.rosterCache = { ...this.rosterCache, [d]: r[d] || [] }; }
      catch (e) { console.warn('Roster:', e); }
      if (this.rv) this.rv.rosterLoading = false;
    },
    openReview(r) {
      this.rv = { r, date: r.date, slotId: r.slotId, typeId: r.typeId, uid: r.assignedUid || '', rejecting: false, reason: '', doneMode: false, doneNote: '', error: '', rosterLoading: false, payStatus: '', payOpen: false, full: '' };
      this.loadDay(r.date);
      this.loadPayStatus(r);
    },
    // 2 Dec 2026: Paid = Finance ticked the QR payment Checked on Offline Payments
    isPaid(r) { return r.payMethod === 'qr' && !!r.offlinePaymentId && this.payStat[r.offlinePaymentId] === 'Checked'; },
    // "QR · RM 100.00" / "Cash after cleaning · RM 100.00"
    payLine(r) {
      const amt = Number.isFinite(r.amount) ? ' · RM ' + r.amount.toFixed(2) : '';
      return (r.payMethod === 'qr' ? (this.isPaid(r) ? 'QR' : r.offlinePaymentId ? 'QR, paid (to check)' : r.status === 'assigned' ? 'QR, waiting for the tenant to pay' : 'QR, pays after you assign') : 'Cash after cleaning') + amt;
    },
    // The Offline Payments status of every QR payment not yet Checked (read again when the list changes; Checked ones stay).
    // No access to Offline Payments: nothing shows, as before.
    async loadPayStats() {
      if (this.payLoading) return;
      const ids = [...new Set(this.requests.filter(r => r.payMethod === 'qr' && r.offlinePaymentId && this.payStat[r.offlinePaymentId] !== 'Checked').map(r => r.offlinePaymentId))].slice(0, 100);
      if (!ids.length) return;
      this.payLoading = true;
      const got = await Promise.all(ids.map(id => getDoc(doc(db, 'offlinePayments', id)).then(s => [id, s.exists() ? s.data().status || 'Pending' : '']).catch(() => [id, ''])));
      this.payStat = { ...this.payStat, ...Object.fromEntries(got.filter(([, v]) => v)) };
      this.payLoading = false;
    },
    // The QR payment's status on Offline Payments (Pending / Checked). Not everyone may read Offline Payments: then it stays blank.
    async loadPayStatus(r) {
      if (r.payMethod !== 'qr' || !r.offlinePaymentId) return;
      try {
        const s = await getDoc(doc(db, 'offlinePayments', r.offlinePaymentId));
        if (s.exists()) this.payStat = { ...this.payStat, [r.offlinePaymentId]: s.data().status || 'Pending' };
        if (this.rv?.r.id === r.id && s.exists()) { this.rv.payStatus = s.data().status || 'Pending'; this.rv.payOpen = true; }
      } catch { /* no access: "Sent to Offline Payments" shows */ }
    },
    async assign() {
      const v = this.rv; v.error = '';
      const name = this.housekeepers.find(p => p.uid === v.uid)?.name || (v.uid === v.r.assignedUid ? v.r.assignedName : '');
      const changedPerson = v.uid !== v.r.assignedUid;
      if (v.full && !(await askConfirm({ title: 'This session is full', message: v.full + ' Assign it anyway?', confirmText: 'Assign anyway' }))) return;
      this.busy = true;
      try {
        await assignRequest(v.r, { uid: v.uid, name, date: v.date, slotId: v.slotId, typeId: v.typeId }, this.cfg, me);
        // Tell the housekeeper (best effort)
        if (changedPerson) notifyUser({ recipientUid: v.uid, title: `Cleaning: ${v.r.unitCode}, ${dayLabel(v.date)}`, message: `${v.r.propertyName} · ${this.cfg.slots.find(s => s.id === v.slotId)?.label || ''}`, type: 'cleaning', link: MY_TASKS_PATH, refId: v.r.id }).catch(() => {});
        toast(v.r.status === 'assigned' ? 'Changes saved' : `Assigned to ${name}`);
        this.rv = null;
      } catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'assign the cleaning'); }
      this.busy = false;
    },
    async close(status) {
      const v = this.rv; v.error = '';
      if (status === 'cancelled' && this.paidQr(v.r) && !(await askConfirm({ title: 'Cancel a paid cleaning?', message: 'The tenant already paid by QR. Tenants cannot get a refund on the portal, so sort out the refund with Finance yourself.', confirmText: 'Cancel cleaning', danger: true }))) return;
      this.busy = true;
      try { await closeRequest(v.r, status, v.reason, me); toast(status === 'rejected' ? 'Request rejected' : 'Cleaning cancelled'); this.rv = null; }
      catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'update the request'); }
      this.busy = false;
    },
    async done() {
      const v = this.rv; v.error = '';
      this.busy = true;
      try { await markDone(v.r, v.doneNote, me); toast('Marked done'); this.rv = null; }
      catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'mark it done'); }
      this.busy = false;
    },
    openAdd() {
      this.add = { propertyId: '', unitId: '', tenantName: '', phone: '', date: '', slotId: this.cfg.slots[0]?.id || '', typeId: this.cfg.types[0]?.id || '', notes: '', error: '' };
    },
    async saveAdd() {
      const f = this.add; f.error = '';
      const p = this.properties.find(x => x.id === f.propertyId), u = this.units.find(x => x.id === f.unitId);
      this.busy = true;
      try {
        // A full session: ask first (option A, 2 Dec 2026)
        if (f.propertyId && f.date && f.slotId) {
          if (!this.rosterCache[f.date]) { const r = await loadRoster([f.date]); this.rosterCache = { ...this.rosterCache, [f.date]: r[f.date] || [] }; }
          const full = this.fullText(f.propertyId, f.date, f.slotId);
          if (full && !(await askConfirm({ title: 'This session is full', message: full + ' Add the request anyway?', confirmText: 'Add anyway' }))) { this.busy = false; return; }
        }
        await addRequest({ ...f, propertyName: p?.name, unitCode: u?.unitCode }, this.cfg, me); toast('Request added'); this.add = null; this.filter = 'pending'; }
      catch (e) { f.error = e.message && !e.code ? e.message : friendlyError(e, 'add the request'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-paid { margin-left: 6px; }
.hk-paylink { margin-left: 6px; font-size: 13px; }
.hk-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-tools { display: flex; gap: 8px; flex-wrap: wrap; }
.hk-tools .input { width: 260px; max-width: 100%; }
.hk-soft { color: var(--text-2); }
.hk-notes { white-space: pre-line; overflow-wrap: anywhere; max-width: 280px; }
.hk-rv { max-width: 560px; }
.hk-dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0 0 14px; font-size: 14px; }
.hk-dl dt { color: var(--text-2); }
.hk-dl dd { margin: 0; }
.hk-left { margin-right: auto; }
.hk-left + .hk-left { margin-right: 0; }
@media (max-width: 640px) {
  .hk-dl { grid-template-columns: 1fr; gap: 2px; }
  .hk-dl dd { margin-bottom: 6px; }
}
</style>
