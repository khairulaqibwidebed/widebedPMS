<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Claims</h1><div class="sub">Staff claims. The Director approves, Finance checks, pays and attaches the proof of payment slip. Salary advances stay under HR.</div></div>
    </div>

    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="notice ok" v-show="okMsg">{{ okMsg }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="tabs">
      <button type="button" :class="{ on: tab === 'director' }" @click="tab = 'director'">Waiting for Director ({{ count('submitted') }})</button>
      <button type="button" :class="{ on: tab === 'pay' }" @click="tab = 'pay'">To check and pay ({{ count('checking') }})</button>
      <button type="button" :class="{ on: tab === 'paid' }" @click="tab = 'paid'">Paid</button>
      <button type="button" :class="{ on: tab === 'all' }" @click="tab = 'all'">All</button>
    </div>

    <section class="card" v-if="isTop">
      <label class="check"><input type="checkbox" :checked="needDirector" :disabled="busy" @change="setNeed($event.target.checked)">
        <span>Claims need the Director's approval before Finance checks them. Untick to send new claims straight to Finance.</span></label>
    </section>

    <section class="card">
      <div class="card-head"><h2>{{ { director: 'Waiting for Director', pay: 'To check and pay', paid: 'Paid', all: 'All claims' }[tab] }}</h2>
        <span class="help">{{ shown.length ? `${shown.length} claim${shown.length === 1 ? '' : 's'}` : '' }}</span></div>
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Ref</th><th>Staff</th><th>Date spent</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable" v-for="c in pageRows" :key="c.id" @click="open(c)">
                <td>{{ c.ref }}</td><td>{{ c.name }}</td><td>{{ dmy(c.date) }}</td><td>{{ TYPES[c.type] || c.type }}</td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="st(c)[2]">{{ st(c)[0] }}</span></td>
                <td class="num"><button class="editlink" @click.stop="open(c)">Open</button></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="7" />
              <tr v-show="!loading && !shown.length"><td colspan="7" class="muted">Nothing here.</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>

    <div class="modal-back" v-if="sel" @click.self="sel = null" v-esc="() => { sel = null }">
      <div class="modal" role="dialog" aria-label="Claim" style="max-width:640px;width:calc(100% - 32px)">
        <h2>{{ `${sel.ref} · ${rm(sel.amount)}` }}</h2>
        <div class="notice error" v-show="actErr">{{ actErr }}</div>
        <div class="kv"><span>Status</span><span><span class="pill" :class="st(sel)[2]">{{ st(sel)[0] }}</span></span></div>
        <div class="kv"><span>Staff</span><span>{{ sel.name }}</span></div>
        <div class="kv"><span>For</span><span>{{ TYPES[sel.type] || sel.type }}</span></div>
        <div class="kv"><span>Date spent</span><span>{{ dmy(sel.date) }}</span></div>
        <div class="kv" v-if="sel.approvedByName"><span>Approved by</span><span>{{ sel.approvedByName }}</span></div>
        <div class="kv" v-if="sel.payDate"><span>Paid</span><span>{{ dmy(sel.payDate) + ' · ' + (PAY_METHODS[sel.payMethod] || '') + (sel.payRef ? ' · ' + sel.payRef : '') + (sel.paidByName ? ' · by ' + sel.paidByName : '') }}</span></div>
        <div class="field" style="margin-top:12px"><label>Description</label><div class="detail">{{ sel.description }}</div></div>
        <div class="field" v-if="sel.rejectReason"><label>Reason it was not approved</label><div class="detail">{{ sel.rejectReason }}</div></div>
        <div class="field"><label>Receipt(s)</label><DriveFiles kind="claims" :record-id="sel.id" :label="TYPES[sel.type]" readonly :key="'r' + sel.id" /></div>

        <!-- Finance: pay, with the proof of payment slip -->
        <div class="box" v-if="canPay && sel.status === 'checking'">
          <h3>Pay this claim</h3>
          <div class="grid2">
            <div class="field"><label for="pDate" class="req">Payment date</label><input class="input" id="pDate" type="date" v-model="pay.payDate"></div>
            <div class="field"><label for="pMeth" class="req">How</label>
              <select class="input" id="pMeth" v-model="pay.payMethod"><option value="" disabled>Pick one</option><option v-for="(l, k) in PAY_METHODS" :key="k" :value="k">{{ l }}</option></select></div>
          </div>
          <div class="field"><label for="pRef">Reference <span class="muted">(optional)</span></label><input class="input" id="pRef" maxlength="120" v-model="pay.payRef" placeholder="Bank reference or transaction no."></div>
          <div class="field"><label class="req">Proof of payment slip</label>
            <DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" :list-on-load="false" :key="'s' + sel.id" @folder="l => pay.paySlipLink = l" /></div>
        </div>
        <div class="field" v-if="sel.status === 'paid'"><label>Proof of payment</label><DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" readonly :key="'p' + sel.id" /></div>

        <div class="box" v-if="rejecting">
          <div class="field"><label for="rWhy" class="req">Reason</label><textarea class="input" id="rWhy" rows="3" maxlength="1000" v-model="reason" placeholder="The staff member sees this"></textarea></div>
        </div>

        <div class="field"><label>History</label>
          <ol class="hist"><li v-for="(h, i) in sel.history || []" :key="i"><b>{{ STEP[h.action] || h.action }}</b> · {{ h.byName }} · {{ when(h.at) }}{{ h.note ? ' · ' + h.note : '' }}</li></ol></div>

        <div class="modal-foot">
          <button class="btn" type="button" @click="sel = null">Close</button>
          <template v-if="canAct">
            <button class="btn" type="button" :disabled="busy" @click="reject()">{{ rejecting ? 'Confirm reject' : 'Reject' }}</button>
            <button class="btn btn-primary" type="button" v-if="sel.status === 'submitted'" :disabled="busy || rejecting" @click="approve()">Approve</button>
            <button class="btn btn-primary" type="button" v-if="sel.status === 'checking'" :disabled="busy || rejecting" @click="doPay()">{{ busy ? 'Saving…' : 'Mark as paid' }}</button>
          </template>
        </div>
      </div>
    </div>
  </main>
</template>

<script>
// Claims, Finance side (30 Nov 2026). Directors approve at "Waiting for Director"; Finance (Claims Full) checks, pays and attaches the
// proof of payment slip at "To check and pay". Everyone with the Claims tick can read all claims. Data shape and flow: lib/claims.js.
import { watchAllClaims, approveClaim, rejectClaim, payClaim, getClaimSettings, saveClaimSettings, TYPES, STATUS, STEP, PAY_METHODS, todayIso } from '@/lib/claims.js';
import DriveFiles from '@/components/DriveFiles.vue';
import { can } from '@/lib/access.js';
import { friendlyError } from '@/lib/finance-data.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';

const me = useSession();
const blankPay = () => ({ payDate: todayIso(), payMethod: '', payRef: '', paySlipLink: '' });

export default {
  components: { DriveFiles },
  mixins: [liveMixin],
  data() {
    const isDir = ['director', 'branchDirector'].includes(me.role);
    return { TYPES, STEP, PAY_METHODS, list: [], loading: true, loadErr: '', okMsg: '', tab: isDir ? 'director' : 'pay', sel: null, actErr: '', busy: false,
      isDir, isTop: me.role === 'director', canPay: can(me, 'claims.edit'), needDirector: true, pay: blankPay(), rejecting: false, reason: '' };
  },
  computed: {
    shown() { return this.tab === 'all' ? this.list : this.list.filter(c => c.status === { director: 'submitted', pay: 'checking', paid: 'paid' }[this.tab]); },
    // Directors act at "Waiting for Director"; Finance at "To check and pay". Reject: the Director at the first step, Finance at the second.
    canAct() { const s = this.sel?.status; return (s === 'submitted' && this.isDir) || (s === 'checking' && this.canPay); }
  },
  mounted() {
    getClaimSettings().then(s => { this.needDirector = s.directorApproval; }).catch(() => {});
    this.liveUse('all', watchAllClaims(rows => {
      this.list = rows; this.loading = false;
      if (this.sel) { const n = rows.find(r => r.id === this.sel.id); if (n) this.sel = n; else this.sel = null; }
      const id = this.$route.query.id;
      if (id && !this.sel) { const c = rows.find(r => r.id === id); if (c) this.open(c); }
    }, e => { this.loadErr = e.friendly || friendlyError(e, 'load the claims'); this.loading = false; }));
  },
  methods: {
    rm, dmy,
    count(s) { return this.list.filter(c => c.status === s).length; },
    st(c) { return STATUS[c.status] || STATUS.submitted; },
    when(t) { return t?.toDate ? t.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Just now'; },
    open(c) { this.sel = c; this.actErr = ''; this.pay = blankPay(); this.rejecting = false; this.reason = ''; },
    async run(fn, done) {
      this.busy = true; this.actErr = '';
      try { await fn(); this.okMsg = done; this.sel = null; }
      catch (e) { this.actErr = e.code ? friendlyError(e, 'save it') : e.message; }
      this.busy = false;
    },
    approve() { const c = this.sel; return this.run(() => approveClaim(me, c), `${c.ref} approved and sent to Finance.`); },
    async reject() {
      if (!this.rejecting) { this.rejecting = true; return; }
      const c = this.sel;
      await this.run(() => rejectClaim(me, c, this.reason), `${c.ref} rejected.`);
    },
    doPay() { const c = this.sel; return this.run(() => payClaim(me, c, this.pay), `${c.ref} marked as paid.`); },
    async setNeed(on) {
      this.busy = true;
      try { await saveClaimSettings(me, { directorApproval: on }); this.needDirector = on; this.okMsg = on ? 'New claims now wait for the Director.' : 'New claims now go straight to Finance.'; }
      catch (e) { this.loadErr = friendlyError(e, 'save the setting'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
.detail { white-space: pre-wrap; font-size: 13px; background: var(--hover); border: 1px solid var(--line); border-radius: 8px; padding: 12px; }
.hist { margin: 0; padding-left: 18px; font-size: 13px; display: grid; gap: 4px; }
.box { margin-top: 14px; padding: 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--hover); }
.box h3 { font-size: 14px; margin: 0 0 8px; }
.check { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); margin-top: 2px; flex: none; }
</style>
