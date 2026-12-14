<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>My Claims</h1><div class="sub">Claim back money you spent for the company, or ask HR for part of your salary early (Salary advance tab).</div></div>
    </div>

    <div class="tabs" v-if="!intern">
      <button type="button" :class="{ on: tab === 'claims' }" @click="go('claims')">Claims</button>
      <button type="button" :class="{ on: tab === 'advances' }" @click="go('advances')">Salary advance</button>
    </div>

    <!-- 30 Nov 2026: the staff side of Salary Advance (pages/HR/SalaryAdvance.vue, embedded). HR still works the requests under HR. -->
    <SalaryAdvance v-if="tab === 'advances'" embedded />

    <div v-show="tab === 'claims'">
    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <section class="card">
      <div class="card-head"><h2>My claims</h2>
        <span class="head-r"><span class="help">{{ list.length ? `${list.length} claim${list.length === 1 ? '' : 's'}` : '' }}</span>
          <button class="btn btn-primary" type="button" data-tour="claims-new" :disabled="loading || !!loadErr" @click="openNew()">New claim</button></span></div>
      <Paged :items="list" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Ref</th><th>Date spent</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable" v-for="c in pageRows" :key="c.id" @click="sel = c; actErr = ''">
                <td>{{ c.ref }}</td><td>{{ dmy(c.date) }}</td><td>{{ TYPES[c.type] || c.type }}</td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="st(c)[2]">{{ st(c)[1] }}</span></td>
                <td class="num"><button class="editlink" @click.stop="sel = c; actErr = ''">Open</button></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="6" />
              <tr v-show="!loading && !list.length"><td colspan="6" class="muted">You haven't sent a claim yet.</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>
    </div>

    <!-- New claim -->
    <div class="modal-back" v-if="newOpen" @click.self="closeNew()" v-esc="() => closeNew()">
      <form class="modal" role="dialog" aria-label="New claim" style="max-width:560px;width:calc(100% - 32px)" @submit.prevent="send()">
        <h2>New claim</h2>
        <div class="grid2">
          <div class="field"><label for="cType" class="req">What is it for</label>
            <select class="input" id="cType" v-model="f.type"><option value="" disabled>Pick one</option><option v-for="(l, k) in TYPES" :key="k" :value="k">{{ l }}</option></select></div>
          <div class="field"><label for="cAmt" class="req">Amount (RM)</label>
            <input class="input" id="cAmt" type="number" min="0.01" step="0.01" v-model="f.amount" placeholder="e.g. 45.50"></div>
        </div>
        <div class="field"><label for="cDate" class="req">Date you spent it</label>
          <DateInput id="cDate" :max="todayIso()" v-model="f.date" /></div>
        <div class="field"><label for="cWhy" class="req">Description</label>
          <textarea class="input" id="cWhy" rows="3" maxlength="1000" v-model="f.description" placeholder="e.g. Grab to Cyberjaya for the Villa X handover"></textarea></div>
        <div class="field"><label class="req">Receipt(s)</label>
          <DriveFiles kind="claims" :record-id="newId" :label="f.type ? TYPES[f.type] : 'Claim'" :list-on-load="restored" @folder="l => f.receiptsLink = l" /></div>
        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn" type="button" @click="closeNew()">Cancel</button>
          <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Sending…' : 'Send claim' }}</button>
        </div>
      </form>
    </div>

    <!-- One claim -->
    <div class="modal-back" v-if="sel" @click.self="sel = null" v-esc="() => { sel = null }">
      <div class="modal" role="dialog" aria-label="Claim" style="max-width:600px;width:calc(100% - 32px)">
        <h2>{{ `${sel.ref} · ${rm(sel.amount)}` }}</h2>
        <div class="notice error" v-show="actErr">{{ actErr }}</div>
        <div class="kv"><span>Status</span><span><span class="pill" :class="st(sel)[2]">{{ st(sel)[1] }}</span></span></div>
        <div class="kv"><span>For</span><span>{{ TYPES[sel.type] || sel.type }}</span></div>
        <div class="kv"><span>Date spent</span><span>{{ dmy(sel.date) }}</span></div>
        <div class="kv" v-if="sel.payDate"><span>Paid</span><span>{{ dmy(sel.payDate) + ' · ' + (PAY_METHODS[sel.payMethod] || '') + (sel.payRef ? ' · ' + sel.payRef : '') }}</span></div>
        <div class="field" style="margin-top:12px"><label>Description</label><div class="detail">{{ sel.description }}</div></div>
        <div class="field" v-if="sel.rejectReason"><label>Reason it was not approved</label><div class="detail">{{ sel.rejectReason }}</div></div>
        <div class="field"><label>Receipt(s)</label><DriveFiles kind="claims" :record-id="sel.id" :label="sel.ref" readonly :key="'r' + sel.id" /></div>
        <div class="field" v-if="sel.status === 'paid'"><label>Proof of payment</label><DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" readonly :key="'p' + sel.id" /></div>
        <div class="field"><label>History</label>
          <ol class="hist"><li v-for="(h, i) in sel.history || []" :key="i"><b>{{ STEP[h.action] || h.action }}</b> · {{ h.byName }} · {{ when(h.at) }}</li></ol></div>
        <div class="modal-foot">
          <button class="btn" type="button" v-if="['submitted', 'checking'].includes(sel.status)" :disabled="busy" @click="withdraw()">Withdraw</button>
          <button class="btn btn-primary" type="button" @click="sel = null">Close</button>
        </div>
      </div>
    </div>
  </main>
</template>

<script>
// Staff: send a claim with receipts, follow it to Paid. The Director approves, Finance checks and pays (Finance > Claims).
// Data shape and flow: lib/claims.js.
import { createClaim, newClaimId, watchMyClaims, withdrawClaim, TYPES, STATUS, STEP, PAY_METHODS, todayIso } from '@/lib/claims.js';
import DriveFiles from '@/components/DriveFiles.vue';
import { listFiles } from '@/lib/drive.js';
import SalaryAdvance from '@/pages/HR/SalaryAdvance.vue';
import { friendlyError } from '@/lib/finance-data.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';
import DateInput from '@/components/DateInput.vue';

const me = useSession();
const blank = () => ({ type: '', amount: '', date: '', description: '', receiptsLink: '' });

export default {
  components: { DateInput, DriveFiles, SalaryAdvance },
  mixins: [liveMixin],
  // 4 Dec 2026: the New claim popup comes back after a reload or update (lib/drafts.js). Receipts already uploaded stay in
  // the claim's Drive folder (same newId), so the box lists them again (restored).
  draft: { name: 'my-claim', label: 'New claim', keys: ['newOpen', 'newId', 'f', 'restored'],
    when() { return this.newOpen && !!(this.f.type || this.f.amount || this.f.date || this.f.description); },
    save() { return { newOpen: true, newId: this.newId, f: this.f, restored: true }; },
    ready() { return !this.loading; }, sending() { return this.busy; } },
  data() { return { intern: !!me.intern, tab: !me.intern && this.$route.query.tab === 'advances' ? 'advances' : 'claims', TYPES, STEP, PAY_METHODS, list: [], loading: true, loadErr: '', okMsg: '', newOpen: false, newId: '', f: blank(), err: '', busy: false, sel: null, actErr: '', restored: false }; },
  watch: { '$route.query.tab'(t) { if (this.$route.path === '/Claims') this.tab = !this.intern && t === 'advances' ? 'advances' : 'claims'; } },
  mounted() {
    this.liveUse('mine', watchMyClaims(me.user.uid, rows => {
      this.list = rows; this.loading = false;
      if (this.sel) this.sel = rows.find(r => r.id === this.sel.id) || null;
      const id = this.$route.query.id;
      if (id && !this.sel) this.sel = rows.find(r => r.id === id) || null;
    }, e => { this.loadErr = e.friendly || friendlyError(e, 'load your claims'); this.loading = false; }));
  },
  methods: {
    rm, dmy, todayIso,
    // The tab is kept in the address (?tab=advances) so a refresh or a notification lands on it
    go(t) { this.tab = t; this.$router.replace({ query: t === 'advances' ? { tab: t } : {} }); },
    st(c) { return STATUS[c.status] || STATUS.submitted; },
    when(t) { return t?.toDate ? t.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Just now'; },
    openNew() { this.f = blank(); this.err = ''; this.okMsg = ''; this.newId = newClaimId(); this.restored = false; this.newOpen = true; },
    closeNew() { if (this.busy) return; this.newOpen = false; },
    async send() {
      this.err = ''; this.busy = true;
      try {
        const no = await createClaim(me, this.newId, this.f);
        // 1 Dec 2026: rename the claim's Drive folder from the claim type to its ref (Claims / CL-0003 (xxxxx)). Best effort: it is also renamed whenever the claim is opened.
        listFiles('claims', this.newId, no).catch(e => console.warn('Claim folder not renamed:', e));
        this.okMsg = `Sent as ${no}. You get a notification at each step.`;
        this.newOpen = false;
      } catch (e) { this.err = e.code ? friendlyError(e, 'send the claim') : e.message; }
      this.busy = false;
    },
    async withdraw() {
      this.busy = true; this.actErr = '';
      try { await withdrawClaim(me, this.sel); this.okMsg = `${this.sel.ref} withdrawn.`; this.sel = null; }
      catch (e) { this.actErr = e.code ? friendlyError(e, 'withdraw it') : e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.head-r { display: flex; align-items: center; gap: 12px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
.detail { white-space: pre-wrap; font-size: 13px; background: var(--hover); border: 1px solid var(--line); border-radius: 8px; padding: 12px; }
.hist { margin: 0; padding-left: 18px; font-size: 13px; display: grid; gap: 4px; }
</style>
