<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Staff Claims</h1><div class="sub">Staff claims. The Director approves, Finance checks, pays and attaches the proof of payment slip. Salary advances stay under HR.</div></div>
    </div>

    <div class="tabs" role="tablist" aria-label="Staff claims">
      <button type="button" role="tab" :aria-selected="String(tab === 'claims')" :class="{ on: tab === 'claims' }" @click="go('claims')">Claims</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'suppliers')" :class="{ on: tab === 'suppliers' }" @click="go('suppliers')">Suppliers</button>
    </div>
    <SupplierList v-if="tab === 'suppliers'" />

    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="toolbar" v-show="tab === 'claims'">
      <input class="input" type="search" placeholder="Search ref, staff or description" v-model="search" aria-label="Search claims">
      <OptionPicker v-model="fStatus" :options="statusOpts" label="Status" />
      <OptionPicker v-model="fType" :options="typeOpts" label="Claim type" />
      <OptionPicker v-model="fMonth" :options="monthOpts" label="Month spent" />
      <button class="btn" type="button" v-show="filtered" @click="clearFilters()">Clear</button>
      <!-- 1 Dec 2026: the Director's approval setting, as a switch at the right end of the search bar -->
      <div class="appr" v-if="isTop">
        <button type="button" class="toggle" :class="{ on: needDirector }" role="switch" :aria-checked="String(needDirector)" aria-labelledby="apprLbl" :disabled="busy" @click="setNeed(!needDirector)"></button>
        <div><b id="apprLbl">Director approval</b><span class="muted st"><span :class="{ off: !needDirector }">New claims wait for the Director</span><span :class="{ off: needDirector }">New claims go straight to Finance</span></span></div>
      </div>
    </div>

    <section class="card" v-show="tab === 'claims'">
      <div class="card-head"><h2>All claims</h2>
        <span class="help">{{ `Waiting for Director: ${count('submitted')} · New: ${count('checking')} · Pending: ${count('pending')} · Paid: ${count('paid')}` }}</span></div>
      <Paged :items="shown" v-slot="{ pageRows }">
        <!-- 18 Dec 2026: Select mode. Tick boxes only show after Select; a click on a row ticks it, Shift+click ticks the range -->
        <div class="selmode">
          <button class="btn" type="button" v-if="!selecting" @click="selecting = true">Select</button>
          <template v-else>
            <span class="selmode-hint muted">Click rows to tick them. Shift+click ticks a range.</span>
            <button class="btn" type="button" @click="pickPage(pageRows)">{{ pageAllOn(pageRows) ? 'Unselect page' : `Select page (${pageRows.length})` }}</button>
            <button class="btn" type="button" @click="doneSelect()">Done</button>
          </template>
        </div>
        <div class="table-wrap">
          <table class="table" :class="{ selecting }">
            <thead><tr><th class="pick" aria-hidden="true"></th><th>Ref</th><th>Staff</th><th>Date spent</th><th>Date added</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable m-row" v-for="c in pageRows" :key="c.id" :class="{ picked: selecting && isPicked(c) }" @click="rowClick(c, $event)">
                <td class="pick" :aria-hidden="!selecting"><div class="pk"><label><input type="checkbox" tabindex="-1" :aria-label="'Select ' + c.ref" :checked="isPicked(c)" readonly></label></div></td>
                <td>{{ c.ref }}</td><td>{{ c.name }}</td><td>{{ dmy(c.date) }}</td><td style="white-space:nowrap">{{ addedAt(c) }}</td><td>{{ typeLabel(c) }}</td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="st(c)[2]">{{ st(c)[0] }}</span></td>
                <td class="num"><button class="editlink open-btn" :tabindex="selecting ? -1 : 0" @click.stop="open(c)">Open</button></td>
                <!-- 3 Dec 2026 (Khairul): phone card -->
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><label class="mc-pick"><input type="checkbox" tabindex="-1" :aria-label="'Select ' + c.ref" :checked="isPicked(c)" readonly></label><span class="mc-title">{{ c.name }}</span><span class="mc-tags"><span class="pill" :class="st(c)[2]">{{ st(c)[0] }}</span></span></div>
                  <div class="mc-sub">{{ `${c.ref} · ${typeLabel(c)} · spent ${dmy(c.date)} · added ${addedAt(c)}` }}</div>
                  <div class="mc-sub cl-m-desc" v-if="c.description">{{ c.description }}</div>
                  <div class="mc-line"><span>Amount</span><b>{{ rm(c.amount) }}</b></div>
                </div></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="10" />
              <tr v-show="!loading && !shown.length"><td :colspan="10" class="muted">{{ filtered ? 'No claims match the search or filters.' : 'Nothing here.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <!-- 18 Dec 2026: the ticked claims as one claim form, or their files in one zip -->
      <div class="bulk" v-if="pickedList.length">
        <div class="bulk-sum">
          <b>{{ `${pickedList.length} ${pickedList.length === 1 ? 'claim' : 'claims'} selected · ${rm(pickedTotal)}` }}</b>
          <span v-if="pickedDead">{{ `Includes ${pickedDead} rejected or withdrawn` }}</span>
          <span v-if="zipNote" role="status">{{ zipNote }}</span>
        </div>
        <button class="btn" type="button" :disabled="!!zipping" @click="picked = []; zipNote = ''">Clear</button>
        <button class="btn" type="button" :disabled="!!zipping" @click="downloadAttachments()">{{ zipping || 'Download attachments' }}</button>
        <button class="btn btn-primary" type="button" @click="sheetFor = pickedList">Claim form (Excel)</button>
      </div>
    </section>

    <div class="modal-back" v-if="sel" @click.self="sel = null" v-esc="() => { sel = null }">
      <div class="modal" role="dialog" aria-label="Claim" style="max-width:1040px;width:calc(100% - 32px)">
        <h2>{{ sel.ref }}</h2>
        <div class="notice warn" v-if="canAct && own">This is your own claim. You can still act on it, but it will be on record that you approved or paid it yourself.</div>
        <div class="cols">
        <!-- Left column (14 Dec 2026, layout A): who and how much, where to pay, the pay form or proof, then the progress -->
        <div class="col">
        <ClaimSummary :claim="sel" :key="'s' + sel.id">
        <div class="box pay" v-if="canPay && sel.status === 'checking'">
          <h3>{{ `Pay ${rm(sel.amount)} to ${sel.name}` }}</h3>
          <div class="grid2">
            <div class="field"><label for="pDate" class="req">Payment date</label><DateInput id="pDate" v-model="pay.payDate" /></div>
            <div class="field"><label for="pMeth" class="req">Method</label>
              <select class="input" id="pMeth" v-model="pay.payMethod"><option value="" disabled>Pick one</option><option v-for="(l, k) in PAY_METHODS" :key="k" :value="k">{{ l }}</option></select></div>
          </div>
          <div class="field"><label for="pRef">Reference <span class="muted">(optional)</span></label><input class="input" id="pRef" maxlength="120" v-model="pay.payRef" placeholder="Bank reference or transaction no."></div>
          <div class="field"><label class="req">Proof of payment slip</label>
            <DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" :key="'s' + sel.id" @loaded="(n, l) => pay.paySlipLink = n ? l : ''" /></div>
        </div>
        <div class="field" v-if="sel.status === 'paid'"><label>Proof of payment</label>
          <div class="help">{{ [`Paid on ${dmy(sel.payDate)}`, PAY_METHODS[sel.payMethod] || sel.payMethod, sel.payRef].filter(Boolean).join(' · ') }}</div><DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" readonly :key="'p' + sel.id" /></div>
        </ClaimSummary>
        </div>

        <!-- Right column: expenses or receipts -->
        <div class="col">
        <div class="field" v-if="sel.items"><label>Expenses</label><ClaimLines :claim="sel" :key="'l' + sel.id" /></div>
        <div class="field" v-else><label>Receipts</label><DriveFiles kind="claims" :record-id="sel.id" :label="sel.ref" readonly :key="'r' + sel.id" /></div>
        </div>
        </div>

        <div class="box" v-if="rejecting">
          <div class="field"><label for="rWhy" class="req">Reason</label><textarea class="input" id="rWhy" rows="3" maxlength="1000" v-model="reason" placeholder="The staff member sees this"></textarea></div>
        </div>

        <div class="notice error" v-show="actErr" style="margin:12px 0 0">{{ actErr }}</div>
        <div class="modal-foot">
          <button class="btn csd-open" type="button" @click="sheetFor = [sel]">Claim form (Excel)</button>
          <button class="btn" type="button" @click="sel = null">Close</button>
          <template v-if="canAct">
            <template v-if="rejecting">
              <button class="btn" type="button" :disabled="busy" @click="rejecting = false; reason = ''; actErr = ''">Cancel</button>
              <button class="btn btn-danger" type="button" :disabled="busy" @click="reject()">Confirm reject</button>
            </template>
            <template v-else>
              <button class="btn" type="button" :disabled="busy" @click="reject()">Reject</button>
              <button class="btn btn-primary" type="button" v-if="sel.status === 'submitted'" :disabled="busy" @click="approve()">Approve</button>
              <button class="btn btn-primary" type="button" v-if="sel.status === 'checking'" :disabled="busy" @click="doPay()">{{ busy ? 'Saving…' : 'Mark as paid' }}</button>
            </template>
          </template>
        </div>
      </div>
    </div>
    <ClaimSheetDialog v-if="sheetFor" :claims="sheetFor" @close="sheetFor = null" />
  </main>
</template>

<script>
// Claims, Finance side (30 Nov 2026). Directors approve at "Waiting for Director"; Finance (Claims Full) checks, pays and attaches the
// proof of payment slip at "To check and pay". Everyone with the Claims tick can read all claims. Data shape and flow: lib/claims.js.
import { watchAllClaims, approveClaim, rejectClaim, payClaim, getClaimSettings, saveClaimSettings, claimTypes, claimMonths, typeLabel, markSeen, statusOf, statusKey, addedAt, TYPES, STATUS, PAY_METHODS, todayIso } from '@/lib/claims.js';
import DriveFiles from '@/components/DriveFiles.vue';
import ClaimLines from '@/components/claims/ClaimLines.vue';
import ClaimSummary from '@/components/claims/ClaimSummary.vue';
import ClaimSheetDialog from '@/components/claims/ClaimSheetDialog.vue';
import SupplierList from '@/components/claims/SupplierList.vue';
import { zipClaimFiles } from '@/lib/claim-attachments.js';
import { downloadBytes } from '@/lib/agreements/bytes.js';
import OptionPicker from '@/components/OptionPicker.vue';
import { can } from '@/lib/access.js';
import { friendlyError } from '@/lib/finance-data.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { askConfirm } from '@/lib/confirm.js';
import { liveMixin } from '@/lib/use-live.js';
import DateInput from '@/components/DateInput.vue';

const me = useSession();
const blankPay = () => ({ payDate: todayIso(), payMethod: '', payRef: '', paySlipLink: '' });

export default {
  components: { SupplierList, ClaimLines, ClaimSummary, ClaimSheetDialog, DateInput, DriveFiles, OptionPicker },
  mixins: [liveMixin],
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the search, filters and the open claim come back, with a half-filled
  // pay or reject form. If the claim moved on since (paid, rejected, edited), the draft is dropped with a warning.
  draft: {
    name: 'finance-claims', label: 'the claim you had open',
    when() { return !!this.sel || this.filtered; },
    save() { return { selId: this.sel?.id || '', pay: this.pay, rejecting: this.rejecting, reason: this.reason, search: this.search, fStatus: this.fStatus, fType: this.fType, fMonth: this.fMonth }; },
    stamp(d) {   // only matters with a pay or reject form typed; a claim just being looked at opens as it is now
      const typed = x => !!(x.pay?.payMethod || x.pay?.payRef || x.rejecting || x.reason);
      if (!typed(d || { pay: this.pay, rejecting: this.rejecting, reason: this.reason }) || !(d ? d.selId : this.sel)) return '';
      const id = d ? d.selId : this.sel?.id, c = id && this.list.find(x => x.id === id);
      return id ? (c ? `${c.id}:${c.status}:${c.updatedAt?.toMillis?.() || ''}` : 'gone') : '';
    },
    quiet(d) { return !(d.pay?.payMethod || d.pay?.payRef || d.rejecting || d.reason); },
    ready() { return !this.loading; },
    sending() { return this.busy; },
    restore(d) {
      Object.assign(this, { search: d.search || '', fStatus: d.fStatus || 'all', fType: d.fType || 'all', fMonth: d.fMonth || 'all' });
      const c = d.selId && this.list.find(x => x.id === d.selId);
      if (!c) return;
      this.open(c);
      this.pay = { ...blankPay(), ...(d.pay || {}) }; this.rejecting = !!d.rejecting; this.reason = d.reason || '';
    },
    discard() { this.sel = null; this.pay = blankPay(); this.rejecting = false; this.reason = ''; }
  },
  data() {
    const isDir = ['director', 'branchDirector'].includes(me.role);
    return { TYPES, PAY_METHODS, list: [], loading: true, loadErr: '', okMsg: '', sel: null, sheetFor: null, picked: [], selecting: false, lastPicked: '', zipping: '', zipNote: '', actErr: '', busy: false,
      isDir, isTop: me.role === 'director', canPay: can(me, 'claims.edit'), needDirector: true, pay: blankPay(), rejecting: false, reason: '',
      search: '', fStatus: 'all', fType: 'all', fMonth: 'all', tab: this.$route.query.tab === 'suppliers' ? 'suppliers' : 'claims' };
  },
  // The tab is kept in the address (?tab=suppliers) so a refresh lands on it
  watch: { '$route.query.tab'(t) { if (this.$route.path === '/Finance/claims') this.tab = t === 'suppliers' ? 'suppliers' : 'claims'; } },
  computed: {
    // One list (1 Dec 2026, was four tabs). Claims that need action come first: Director's, then Finance's, then the rest in their saved order.
    // 1 Dec 2026: search (ref, staff, description) and filters by status, type and month spent.
    shown() {
      const q = this.search.trim().toLowerCase(), rank = s => ({ submitted: 0, checking: 1 }[s] ?? 2);
      return this.list.filter(c => (this.fStatus === 'all' || statusKey(c) === this.fStatus) && (this.fType === 'all' || claimTypes(c).includes(this.fType))
          && (this.fMonth === 'all' || claimMonths(c).includes(this.fMonth))
          // A number only ("2", "0002") searches the ref; descriptions often hold numbers too and gave false matches
          && (!q || (/^\d+$/.test(q) ? String(c.ref || '').toLowerCase().includes(q)
            : [c.ref, c.name, c.description, ...claimTypes(c).map(t => TYPES[t]), ...(c.items || []).flatMap(x => [x.supplier, x.invoiceNo, x.unit])].some(v => String(v || '').toLowerCase().includes(q)))))
        .sort((a, b) => rank(a.status) - rank(b.status));
    },
    // Ticks stay when the page or a filter changes
    pickedList() { const ids = new Set(this.picked); return this.list.filter(c => ids.has(c.id)); },
    pickedTotal() { return this.pickedList.reduce((t, c) => t + (Number(c.amount) || 0), 0); },
    pickedDead() { return this.pickedList.filter(c => c.status === 'rejected' || c.status === 'withdrawn').length; },
    filtered() { return !!this.search.trim() || this.fStatus !== 'all' || this.fType !== 'all' || this.fMonth !== 'all'; },
    statusOpts() { return [{ value: 'all', label: 'All statuses' }, ...[['submitted', 'Waiting for Director'], ['checking', 'New'], ['pending', 'Pending'], ['paid', 'Paid'], ['rejected', 'Rejected'], ['withdrawn', 'Withdrawn']].map(([value, label]) => ({ value, label }))]; },
    typeOpts() { return [{ value: 'all', label: 'All types' }, ...Object.entries(TYPES).map(([k, l]) => ({ value: k, label: l }))]; },
    // Months that have claims, newest first, e.g. "Dec 2026"
    monthOpts() {
      const ms = [...new Set(this.list.flatMap(claimMonths).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
      return [{ value: 'all', label: 'All months' }, ...ms.map(m => ({ value: m, label: new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) }))];
    },
    // Directors act at "Waiting for Director"; Finance at "To check and pay". Reject: the Director at the first step, Finance at the second.
    canAct() { const s = this.sel?.status; return (s === 'submitted' && this.isDir) || (s === 'checking' && this.canPay); },
    // 1 Dec 2026: acting on your own claim is allowed (a sole Director must be able to), but warned and confirmed.
    own() { return !!this.sel && this.sel.uid === me.user?.uid; }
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
    rm, dmy, typeLabel, addedAt,
    go(t) { this.tab = t; this.$router.replace({ query: t === 'suppliers' ? { tab: t } : {} }); },
    count(s) { return this.list.filter(c => statusKey(c) === s).length; },
    clearFilters() { this.search = ''; this.fStatus = 'all'; this.fType = 'all'; this.fMonth = 'all'; },
    st(c) { return statusOf(c); },
    isPicked(c) { return this.picked.includes(c.id); },
    // 18 Dec 2026: Select mode. A row click ticks or unticks (Shift+click: every row between the last click and this one, in the
    // order shown). Select page ticks only the rows on this page. Done leaves the mode and clears the ticks.
    rowClick(c, e) {
      if (!this.selecting) return this.open(c);
      const ids = this.shown.map(x => x.id), a = ids.indexOf(this.lastPicked), b = ids.indexOf(c.id);
      if (e.shiftKey && a >= 0 && b >= 0) {
        const range = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
        this.picked = [...new Set([...this.picked, ...range])];
      } else this.picked = this.isPicked(c) ? this.picked.filter(id => id !== c.id) : [...this.picked, c.id];
      this.lastPicked = c.id;
    },
    pageAllOn(rows) { return !!rows.length && rows.every(c => this.isPicked(c)); },
    pickPage(rows) {
      const ids = rows.map(c => c.id);
      this.picked = this.pageAllOn(rows) ? this.picked.filter(id => !ids.includes(id)) : [...new Set([...this.picked, ...ids])];
    },
    doneSelect() { this.selecting = false; this.picked = []; this.lastPicked = ''; this.zipNote = ''; },
    async downloadAttachments() {
      this.zipping = 'Finding files…'; this.zipNote = '';
      try {
        const r = await zipClaimFiles(this.pickedList, (n, of) => { this.zipping = `Downloading ${n} of ${of}…`; });
        if (r.zip) downloadBytes(r.zip, `Claim attachments ${todayIso()}.zip`, 'application/zip');
        this.zipNote = r.failed.length ? `${r.failed.length} could not be downloaded${r.zip ? ', listed in the zip' : ''}: ${r.failed[0]}`
          : r.zip ? `${r.count} files downloaded.` : 'These claims have no files.';
      } catch (e) { this.zipNote = `The zip could not be made: ${e.message || e}`; }
      this.zipping = '';
    },
    open(c) {
      // 18 Dec 2026: Finance's first look turns New into Pending (best effort; a Director just looking does not count)
      if (this.canPay && c.status === 'checking' && !c.financeSeenAt) markSeen(me, c).catch(e => console.warn('Could not mark the claim as seen:', e));
      this.sel = c; this.actErr = ''; this.pay = blankPay(); this.rejecting = false; this.reason = ''; },
    async run(fn, done) {
      this.busy = true; this.actErr = '';
      try { await fn(); this.okMsg = done; this.sel = null; }
      catch (e) { this.actErr = e.code ? friendlyError(e, 'save it') : e.message; }
      this.busy = false;
    },
    async approve() {
      const c = this.sel;
      if (this.own && !await askConfirm({ title: 'Approve your own claim?', message: `${c.ref} (${rm(c.amount)}) is your own claim. It will be on record that you approved it yourself.`, confirmText: 'Approve' })) return;
      return this.run(() => approveClaim(me, c), `${c.ref} approved and sent to Finance.`);
    },
    async reject() {
      if (!this.rejecting) { this.rejecting = true; return; }
      const c = this.sel;
      await this.run(() => rejectClaim(me, c, this.reason), `${c.ref} rejected.`);
    },
    async doPay() {
      const c = this.sel, p = this.pay;
      // Ask only once the form is complete; otherwise payClaim's own message says what is missing.
      if (p.payDate && p.payMethod && p.paySlipLink) {
        const msg = `Pay ${rm(c.amount)} to ${c.name} by ${PAY_METHODS[p.payMethod]} on ${dmy(p.payDate)}. This can't be undone.` + (this.own ? ' This is your own claim.' : '');
        if (!await askConfirm({ title: `Mark ${c.ref} as paid?`, message: msg, confirmText: 'Mark as paid' })) return;
      }
      return this.run(() => payClaim(me, c, p), `${c.ref} marked as paid.`);
    },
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
/* 18 Dec 2026: the tick column is always there at zero width; Select opens it, so the rows slide to the right */
.table th.pick, .table td.pick { width: 0; padding-left: 0; padding-right: 0; transition: padding 0.28s cubic-bezier(0.23, 1, 0.32, 1); }
.table.selecting th.pick, .table.selecting td.pick { padding-left: 1rem; }
.pk { width: 0; overflow: hidden; opacity: 0; transition: width 0.28s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s ease; }
.table.selecting .pk { width: 1.5rem; opacity: 1; }
.pick label { display: inline-flex; padding: 0.25rem; cursor: pointer; }
.open-btn { transition: opacity 0.2s ease; }
.table.selecting .open-btn { opacity: 0; pointer-events: none; }
.mc-pick { display: inline-flex; width: 0; overflow: hidden; padding: 0; opacity: 0; transition: width 0.28s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s ease; }
.table.selecting .mc-pick { width: 1.625rem; opacity: 1; }
@media (prefers-reduced-motion: reduce) { .table th.pick, .table td.pick, .pk, .mc-pick, .open-btn { transition: none; } }
.mc-pick input { width: 1.125rem; height: 1.125rem; }
.mc-top .mc-title { flex: 1; }
.bulk { position: sticky; bottom: 0.75rem; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.75rem; padding: 0.625rem 0.875rem; border-radius: 0.625rem; background: var(--text); color: var(--surface); font-size: 0.8125rem; }
.bulk-sum { margin-right: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; }
.selmode { display: flex; align-items: center; justify-content: flex-end; gap: 0.5rem; margin-bottom: 0.5rem; }
.selmode-hint { margin-right: auto; font-size: 0.8125rem; }
.table.selecting { user-select: none; }
.table.selecting tr.clickable { cursor: pointer; }
.pick input { pointer-events: none; }
.mc-pick input { pointer-events: none; }
@media (max-width: 600px) { .selmode-hint { display: none; } .selmode .btn { flex: 1; } }
.modal-foot .csd-open { margin-right: auto; }   /* 15 Dec 2026: Claim form (Excel) sits on the left */
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; align-items: start; }
.col { min-width: 0; }
.col > .field:first-child { margin-top: 0; }
@media (max-width: 820px) { .cols { grid-template-columns: 1fr; } }
/* The right column starts with a field label (Expenses); this drops the left so the progress bar lines up with the tiles under it */
@media (min-width: 821px) { .cols > .col:first-child { padding-top: 1.625rem; } }
.box { margin-top: 14px; padding: 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--hover); }
.box h3 { font-size: 14px; margin: 0 0 8px; }
.box.pay { margin: 0 0 10px; }
.appr { margin-left: auto; display: flex; align-items: center; gap: 0.75rem; padding: 0.375rem 0.875rem; border: 1px solid var(--line); border-radius: 0.75rem; background: var(--surface); }
.appr .toggle { border: 0; padding: 0; cursor: pointer; flex: none; }   /* a <button>: drop the browser's own border and padding */
.appr .toggle:disabled { opacity: .5; cursor: default; }
.appr div { display: grid; gap: 0; font-size: 0.8125rem; line-height: 1.25; }
.appr .muted { font-size: 0.75rem; }
/* Both lines sit in the same cell, so the box keeps the width of the longer one whichever way the switch is */
.appr .st { display: grid; }
.appr .st > span { grid-area: 1 / 1; }
.appr .st > .off { visibility: hidden; }
/* 3 Dec 2026: phones: search on its own line, filters two across */
@media (max-width: 600px) {
  .toolbar { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .toolbar > .input { grid-column: 1 / -1; max-width: none; }
  .toolbar > * { min-width: 0; }
  .toolbar > :deep(.op), .toolbar > :deep(.op .op-btn) { width: 100%; max-width: 100%; }
  .toolbar > .appr { grid-column: 1 / -1; margin-left: 0; }
  .card-head { flex-wrap: wrap; gap: 2px; }
  .card-head .help { flex: 1 1 100%; }
  .cl-m-desc { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
}
</style>
