<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>My Claims</h1><div class="sub">{{ intern ? 'Claim back money you spent for the company.' : 'Claim back money you spent for the company, or ask HR for part of your salary early (Salary advance tab).' }}</div></div>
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
            <thead><tr><th>Ref</th><th>Date spent</th><th>Date added</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable" v-for="c in pageRows" :key="c.id" @click="sel = c; actErr = ''">
                <td>{{ c.ref }}</td><td>{{ dmy(c.date) }}</td><td style="white-space:nowrap">{{ addedAt(c) }}</td><td>{{ typeLabel(c) }}</td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="st(c)[2]">{{ st(c)[1] }}</span> <span class="pill gp" v-if="c.groupId && c.status === 'checking'">In a payment group</span></td>
                <td class="num"><button class="editlink" @click.stop="sel = c; actErr = ''">Open</button></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="7" />
              <tr v-show="!loading && !list.length"><td colspan="7" class="muted">You haven't sent a claim yet.</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>
    </div>

    <!-- New claim (14 Dec 2026, layout A: one card per expense, the fields of the Excel "Staff Claim Form") -->
    <div class="modal-back" v-if="newOpen" @click.self="closeNew()" v-esc="() => closeNew()">
      <form class="modal" role="dialog" aria-label="New claim" style="max-width:720px;width:calc(100% - 32px)" @submit.prevent="send()" novalidate>
        <h2>New claim</h2>
        <div class="notice draft-bar" v-if="draft">
          <span>{{ `You have a draft saved ${draft.when}${draft.label ? ` (${draft.label})` : ''}.` }}</span>
          <span class="draft-acts"><button type="button" class="btn btn-primary btn-sm" :disabled="draftBusy || !!uploading" @click="useDraft()">Continue draft</button>
            <button type="button" class="btn btn-sm" :disabled="draftBusy || !!uploading" @click="discardDraft()">Discard</button></span>
        </div>
        <!-- 14 Dec 2026: first claim (nothing remembered yet) = two stages, Payment details then Expenses. After that the
             details are remembered and fold into one row above the expenses. No review page. -->
        <StepStrip v-if="setup" class="claim-steps" :model-value="step" @update:model-value="goStep" :steps="steps" label="Claim steps" />
        <div class="payrow" v-if="!setup && !payOpen">
          <div class="pay-main"><b>{{ `${f.payee.holder} · ${f.payee.bank} ${f.payee.account}` }}</b><span class="help">{{ `${f.company} · I/C ${f.payee.ic}` }}</span></div>
          <button type="button" class="editlink" @click="payOpen = true">Edit</button>
        </div>
        <div v-show="setup ? step === 0 : payOpen">
          <div class="grid2">
            <div class="field"><label for="cCo" class="req">Company</label>
              <select class="input" id="cCo" v-model="f.company"><option v-for="c in COMPANIES" :key="c" :value="c">{{ c }}</option></select></div>
            <div class="field"><label for="cName">Employee</label><input class="input" id="cName" :value="myName" readonly></div>
            <div class="field"><label for="cIc" class="req">I/C no.</label><input class="input" id="cIc" maxlength="30" v-model="f.payee.ic"></div>
            <div class="field"><label for="cHolder" class="req">Account holder name</label><input class="input" id="cHolder" maxlength="120" v-model="f.payee.holder"></div>
            <div class="field"><label for="cBank" class="req">Bank name</label><input class="input" id="cBank" maxlength="60" v-model="f.payee.bank" placeholder="e.g. Maybank"></div>
            <div class="field"><label for="cAcct" class="req">Account number</label><input class="input" id="cAcct" maxlength="40" inputmode="numeric" v-model="f.payee.account"></div>
          </div>
          <div class="pay-done" v-if="!setup && payeeFull"><button type="button" class="editlink" @click="payOpen = false; rememberPayee()">Save</button></div>
        </div>

        <div v-show="!setup || step === 1">
        <h3 v-if="!setup">Expenses</h3>
        <datalist id="cUnits"><option value="HQ"></option><option v-for="u in unitCodes" :key="u" :value="u"></option></datalist>
        <div class="ex" :class="{ open: openKey === x.key }" v-for="(x, i) in f.items" :key="x.key">
          <div class="ex-top">
            <button type="button" class="ex-toggle" :aria-expanded="String(openKey === x.key)" @click="openKey = openKey === x.key ? '' : x.key">
              <span class="ex-main"><b>{{ openKey === x.key ? `Expense ${i + 1}` : x.supplier || `Expense ${i + 1}` }}</b>
                <span class="help" v-if="openKey !== x.key">{{ summary(x) }}</span></span>
              <b class="ex-amt">{{ rm(Number(x.amount) || 0) }}</b>
            </button>
            <button type="button" class="editlink" v-if="f.items.length > 1 && openKey === x.key" :disabled="!!uploading" @click="removeItem(i)">Remove</button>
          </div>
          <!-- v-show, not v-if: an upload keeps running when the card is closed. Three numbered sections (14 Dec, layout A). -->
          <div class="ex-body" v-show="openKey === x.key">
            <section class="ex-sec">
              <h4><i>1</i>What was bought</h4>
              <div class="grid2">
                <div class="field"><label :for="'d' + x.key" class="req">Date</label><DateInput :id="'d' + x.key" :max="todayIso()" v-model="x.date" /></div>
                <div class="field"><label :for="'a' + x.key" class="req">Amount (RM)</label><input class="input" :id="'a' + x.key" type="number" min="0.01" step="0.01" v-model="x.amount" placeholder="e.g. 45.50"></div>
              </div>
              <div class="field"><label :for="'w' + x.key" class="req">Description</label><input class="input" :id="'w' + x.key" maxlength="300" v-model="x.description" placeholder="What was bought"></div>
              <div class="field"><label :for="'p' + x.key" class="req">Purpose / remark</label><input class="input" :id="'p' + x.key" maxlength="300" v-model="x.purpose" placeholder="The business reason"></div>
              <div class="grid2">
                <div class="field"><label :for="'u' + x.key">Unit no. <span class="muted">optional</span></label><input class="input" :id="'u' + x.key" list="cUnits" maxlength="40" v-model="x.unit"></div>
                <div class="field"><label :for="'o' + x.key">Cost of owner / tenant <span class="muted">optional</span></label><select class="select" :id="'o' + x.key" v-model="x.cost"><option value="">N/A</option><option v-for="(label, k) in COST_OF" :key="k" :value="k">{{ label }}</option></select></div>
              </div>
            </section>

            <section class="ex-sec">
              <h4><i>2</i>Supplier</h4>
              <div class="grid2">
                <div class="field"><label :for="'s' + x.key" class="req">Supplier's name</label><SupplierPicker :id="'s' + x.key" :model-value="x.supplier" :suppliers="suppliers" @update:model-value="v => supplierTyped(x, v)" @pick="s => supplierPicked(x, s)" /></div>
                <div class="field"><label :for="'g' + x.key" class="req">Local or foreign</label>
                  <select class="input" :id="'g' + x.key" v-model="x.origin"><option v-for="(l, k) in ORIGINS" :key="k" :value="k">{{ l }}</option></select></div>
                <div class="field"><label :for="'n' + x.key" class="req">Invoice or receipt no.</label><input class="input" :id="'n' + x.key" maxlength="60" v-model="x.invoiceNo"></div>
              </div>
            </section>

            <section class="ex-sec">
              <h4><i>3</i>Documents</h4>
              <div class="field"><label class="req">Receipt</label>
                <ClaimFiles :claim-id="newId" :files="x.receipts" prefix="Receipt" @add="file => addFile(x, 'receipts', file)" @remove="file => dropFile(x, 'receipts', file)" @folder="l => f.receiptsLink = l" @busy="n => uploading += n" /></div>
              <div class="field"><label class="req">e-Invoice</label>
                <div class="seg yesno"><button type="button" :class="{ on: x.einvoice }" :aria-pressed="String(x.einvoice)" @click="x.einvoice = true">Yes</button><button type="button" :class="{ on: !x.einvoice }" :aria-pressed="String(!x.einvoice)" @click="x.einvoice = false">No</button></div></div>
              <template v-if="x.einvoice">
                <div class="grid2">
                  <div class="field"><label class="req">e-Invoice under name of</label>
                    <div class="seg"><button type="button" v-for="(l, k) in UNDER" :key="k" :class="{ on: x.einvoiceUnder === k }" :aria-pressed="String(x.einvoiceUnder === k)" @click="x.einvoiceUnder = k">{{ l }}</button></div></div>
                  <div class="field"><label :for="'e' + x.key" class="req">e-Invoice date</label><DateInput :id="'e' + x.key" :max="todayIso()" v-model="x.einvoiceDate" /></div>
                </div>
                <div class="field"><label :for="'i' + x.key">Supplier's TIN <span class="muted">optional</span></label><input class="input" :id="'i' + x.key" maxlength="40" v-model="x.tin" placeholder="e.g. C1234567890">
                  <div class="help">{{ tinHelp(x) }}</div></div>
              </template>
              <!-- v-show: switching to No while a file uploads must not drop it -->
              <div class="field" v-show="x.einvoice"><label class="req">e-Invoice file</label>
                <ClaimFiles :claim-id="newId" :files="x.einvoiceFiles" prefix="e-Invoice" @add="file => addFile(x, 'einvoiceFiles', file)" @remove="file => dropFile(x, 'einvoiceFiles', file)" @folder="l => f.receiptsLink = l" @busy="n => uploading += n" /></div>
            </section>
          </div>
        </div>
        <button class="btn" type="button" :disabled="f.items.length >= MAX_ITEMS" @click="addItem()">+ Add expense</button>

        <div class="total"><span>{{ `Total (${f.items.length} expense${f.items.length === 1 ? '' : 's'})` }}</span><span>{{ rm(itemTotal(f.items)) }}</span></div>
        </div>
        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="notice ok" v-show="draftMsg">{{ draftMsg }}</div>
        <div class="modal-foot">
          <button class="btn" type="button" v-if="setup && step === 1" @click="goStep(0)">Back</button>
          <button class="btn" type="button" v-else @click="closeNew()">Cancel</button>
          <button class="btn" type="button" :disabled="busy || draftBusy || !!uploading" title="Saves this claim on your account. Only you can see it." @click="saveDraft()">{{ draftBusy ? 'Saving…' : 'Save draft' }}</button>
          <button class="btn btn-primary" type="button" v-if="setup && step === 0" key="next" @click="next()">Save and continue</button>
          <button class="btn btn-primary" type="submit" v-else key="send" :disabled="busy || !!uploading">{{ busy ? 'Sending…' : uploading ? 'Uploading…' : 'Send claim' }}</button>
        </div>
      </form>
    </div>

    <!-- One claim (14 Dec 2026): the same two columns as Finance > Staff Claims -->
    <div class="modal-back" v-if="sel" @click.self="sel = null" v-esc="() => { sel = null }">
      <div class="modal" role="dialog" aria-label="Claim" style="max-width:1040px;width:calc(100% - 32px)">
        <h2>{{ sel.ref }}</h2>
        <div class="notice error" v-show="actErr">{{ actErr }}</div>
        <div class="cols">
          <div class="col">
            <ClaimSummary :claim="sel" mine :key="'s' + sel.id">
              <div class="field" v-if="sel.status === 'paid'"><label>Proof of payment</label>
                <div class="help">{{ [`Paid on ${dmy(sel.payDate)}`, PAY_METHODS[sel.payMethod] || sel.payMethod, sel.payRef].filter(Boolean).join(' · ') }}</div>
                <DriveFiles kind="claim-slips" :record-id="sel.groupId || sel.id" :label="sel.groupRef || sel.ref" readonly :key="'p' + sel.id" /></div>
              <div class="help" v-if="sel.groupId && sel.status === 'checking'">This claim is in a payment group with your other claims. Finance pays the group together, and you are told when it is paid. To change or withdraw it, ask Finance to take it out of the group.</div>
            </ClaimSummary>
          </div>
          <div class="col">
            <div class="field" v-if="sel.items"><label>Expenses</label><ClaimLines :claim="sel" :key="'l' + sel.id" /></div>
            <div class="field" v-else><label>Receipt(s)</label><DriveFiles kind="claims" :record-id="sel.id" :label="sel.ref" readonly :key="'r' + sel.id" /></div>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn csd-open" type="button" @click="sheetFor = sel">Claim form (Excel)</button>
          <button class="btn" type="button" v-if="['submitted', 'checking'].includes(sel.status) && !sel.groupId" :disabled="busy" @click="withdraw()">Withdraw</button>
          <button class="btn btn-primary" type="button" @click="sel = null">Close</button>
        </div>
      </div>
    </div>
    <ClaimSheetDialog v-if="sheetFor" :claim="sheetFor" @close="sheetFor = null" />
  </main>
</template>

<script>
// Staff: send a claim with receipts, follow it to Paid. The Director approves, Finance checks and pays (Finance > Claims).
// Data shape and flow: lib/claims.js.
import { createClaim, newClaimId, watchMyClaims, withdrawClaim, blankItem, itemTotal, itemError, loadPayee, savePayee, loadClaimDraft, saveClaimDraft, deleteClaimDraft, typeLabel, statusOf, addedAt, TYPES, STATUS, PAY_METHODS,
  COMPANIES, MAX_ITEMS, ORIGINS, UNDER, COST_OF, todayIso } from '@/lib/claims.js';
import ClaimFiles from '@/components/claims/ClaimFiles.vue';
import SupplierPicker from '@/components/claims/SupplierPicker.vue';
import { loadSuppliers, findSupplier } from '@/lib/claim-suppliers.js';
import ClaimLines from '@/components/claims/ClaimLines.vue';
import ClaimSummary from '@/components/claims/ClaimSummary.vue';
import ClaimSheetDialog from '@/components/claims/ClaimSheetDialog.vue';
import StepStrip from '@/components/StepStrip.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import { listFiles, removeFile, ensureFolders } from '@/lib/drive.js';
import { askConfirm } from '@/lib/confirm.js';
import SalaryAdvance from '@/pages/HR/SalaryAdvance.vue';
import { friendlyError, loadProperties, loadUnits } from '@/lib/finance-data.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';
import DateInput from '@/components/DateInput.vue';

const me = useSession();
const blank = () => ({ company: COMPANIES[0], payee: { ic: '', holder: '', bank: '', account: '' }, items: [blankItem()], receiptsLink: '' });
// Anything typed or uploaded yet? (company, payee and unit are filled in for the person, so they don't count)
const started = f => f.items.length > 1 || f.items.some(x => x.date || x.amount || x.supplier || x.description || x.receipts.length || x.einvoiceFiles.length);

export default {
  components: { StepStrip, SupplierPicker, ClaimFiles, ClaimLines, ClaimSummary, ClaimSheetDialog, DateInput, DriveFiles, SalaryAdvance },
  mixins: [liveMixin],
  // 4 Dec 2026: the New claim popup comes back after a reload or update (lib/drafts.js). Files already uploaded stay in
  // the claim's Drive folder and on their expense line.
  draft: { name: 'my-claim-lines', label: 'New claim', keys: ['newOpen', 'newId', 'f', 'openKey', 'payOpen', 'setup', 'step', 'draftClaim', 'savedJson'],
    when() { return this.newOpen && started(this.f); },
    save() { return { newOpen: true, newId: this.newId, f: this.f, openKey: this.openKey, payOpen: this.payOpen, setup: this.setup, step: this.step, draftClaim: this.draftClaim, savedJson: this.savedJson }; },
    ready() { return !this.loading; }, sending() { return this.busy || !!this.uploading; } },
  data() { return { intern: !!me.intern, tab: !me.intern && this.$route.query.tab === 'advances' ? 'advances' : 'claims', TYPES, PAY_METHODS, COMPANIES, MAX_ITEMS, ORIGINS, UNDER, COST_OF,
    myName: me.name || '', list: [], loading: true, loadErr: '', okMsg: '', newOpen: false, newId: '', f: blank(), openKey: '', payOpen: false, setup: false, step: 0, savedPayee: null, uploading: 0, draft: null, draftClaim: '', savedJson: '', draftMsg: '', draftBusy: false, unitCodes: [], suppliers: [], err: '', busy: false, sel: null, sheetFor: null, actErr: '' }; },
  watch: { '$route.query.tab'(t) { if (this.$route.path === '/Claims') this.tab = !this.intern && t === 'advances' ? 'advances' : 'claims'; },
    newOpen(open) { if (open) { this.loadUnitCodes(); this.loadSupplierList(); } } },
  computed: {
    payeeFull() { return ['ic', 'holder', 'bank', 'account'].every(k => String(this.f.payee[k] || '').trim()); },
    // The two stages of a first claim (components/StepStrip.vue, lib/steps.js)
    steps() {
      const need = (label, v) => ({ label, filled: !!String(v || '').trim() }), p = this.f.payee;
      return [{ key: 'pay', label: 'Payment details', required: [need('I/C no.', p.ic), need('Account holder name', p.holder), need('Bank name', p.bank), need('Account number', p.account)] },
        { key: 'exp', label: 'Expenses', required: this.f.items.map((x, i) => ({ label: `Expense ${i + 1}`, filled: !itemError(x) })) }];
    }
  },
  mounted() {
    this.payeeLoad = loadPayee(me.user.uid).then(p => { this.savedPayee = p; }).catch(e => console.warn('Saved payment details not loaded:', e));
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
    st(c) { return statusOf(c); },
    addedAt,
    typeLabel, itemTotal,
    // The bank details, I/C and company are the saved ones (else the last claim's), so they are typed once
    async openNew() {
      await this.payeeLoad;
      if (this.newOpen) return;
      const p = this.savedPayee, last = p ? { company: p.company, payee: { ic: p.ic, holder: p.holder, bank: p.bank, account: p.account } } : this.list.find(c => c.payee);
      this.f = blank();
      this.f.payee = { ...this.f.payee, holder: me.name || '', ...(last?.payee || {}) };
      if (COMPANIES.includes(last?.company)) this.f.company = last.company;
      this.openKey = this.f.items[0].key;
      this.setup = !this.payeeFull;
      this.step = 0;
      this.payOpen = false;
      this.err = ''; this.okMsg = ''; this.uploading = 0; this.newId = newClaimId(); this.newOpen = true;
      ensureFolders();
      this.draft = null; this.draftClaim = ''; this.savedJson = ''; this.draftMsg = '';
      this.findDraft();
    },
    // ---------- Draft (one per person). draftClaim = the claim id of the stored one; savedJson = the form as last saved. ----------
    async findDraft() {
      const id = this.newId;
      try {
        const d = await loadClaimDraft(me.user.uid);
        if (!d || this.newId !== id || this.draftClaim) return;
        const at = d.savedAt;
        this.draft = { ...d, when: at ? `on ${at.getDate()} ${at.toLocaleDateString('en-GB', { month: 'short' })}, ${at.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}` : 'earlier' };
        this.draftClaim = d.claimId;
      } catch (e) { console.warn('Claim draft not loaded:', e); }
    },
    async useDraft() {
      if (started(this.f) && !await askConfirm({ title: 'Continue the draft?', message: 'It replaces what you have typed here.', confirmText: 'Continue draft' })) return;
      const d = this.draft, base = blank();
      this.f = { ...base, ...d.f, payee: { ...base.payee, ...d.f.payee }, items: d.f.items.map(x => ({ ...blankItem(), ...x })) };
      this.newId = d.claimId; this.draft = null;
      this.openKey = this.f.items[0].key;
      this.setup = !this.payeeFull; this.step = 0; this.payOpen = false; this.err = '';
      this.savedJson = JSON.stringify(this.f);
    },
    async saveDraft() {
      if (this.draft && !await askConfirm({ title: 'Replace the saved draft?', message: `The draft saved ${this.draft.when} is replaced by this claim.`, confirmText: 'Replace' })) return;
      this.err = ''; this.draftBusy = true;
      try {
        await saveClaimDraft(me.user.uid, this.newId, this.f);
        this.draft = null; this.draftClaim = this.newId; this.savedJson = JSON.stringify(this.f);
        this.draftMsg = `Draft saved at ${new Date().toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}. Open New claim again to continue it.`;
      } catch (e) { this.err = e.code ? friendlyError(e, 'save the draft') : e.message; }
      this.draftBusy = false;
    },
    async discardDraft() {
      if (!await askConfirm({ title: 'Discard draft?', message: 'The saved draft is deleted and its uploaded files are moved to the Drive trash.', confirmText: 'Discard', danger: true })) return;
      const files = this.draft.f.items.flatMap(x => [...(x.receipts || []), ...(x.einvoiceFiles || [])]);
      this.draftBusy = true;
      try {
        await deleteClaimDraft(me.user.uid);
        this.draft = null; this.draftClaim = '';
        files.forEach(file => removeFile('claims', file.id).catch(e => console.warn('File not removed:', e)));
      } catch (e) { this.err = friendlyError(e, 'discard the draft'); }
      this.draftBusy = false;
    },
    // A file removed from the claim in the saved draft: save again, so the draft never lists a trashed file
    keepDraftFiles() {
      if (this.draftClaim !== this.newId) return;
      this.savedJson = JSON.stringify(this.f);
      saveClaimDraft(me.user.uid, this.newId, this.f).catch(e => console.warn('Claim draft not updated:', e));
    },
    // Unit no. suggestions. Not every role may read units: the box then just offers HQ and takes typing.
    async loadUnitCodes() {
      if (this.unitCodes.length) return;
      try {
        const props = await loadProperties();
        const all = await Promise.all(props.map(p => loadUnits(p.id).catch(() => [])));
        this.unitCodes = [...new Set(all.flat().map(u => u.unitCode).filter(Boolean))];
      } catch (e) { console.warn('Unit list not loaded:', e); }
    },
    // Saved suppliers (lib/claim-suppliers.js). If they can't load, the name is simply typed.
    async loadSupplierList() {
      try { this.suppliers = await loadSuppliers(); }
      catch (e) { console.warn('Supplier list not loaded:', e); }
    },
    supplierPicked(x, s) { x.supplier = s.name; x.origin = s.origin; x.tin = s.tin; },
    // A TIN filled from the list leaves with its supplier; a name that matches a saved one brings its TIN
    supplierTyped(x, name) {
      const was = findSupplier(this.suppliers, x.supplier), now = findSupplier(this.suppliers, name);
      x.supplier = name;
      if (was && now?.id !== was.id && x.tin === was.tin) x.tin = '';
      if (now && !x.tin) { x.tin = now.tin; x.origin = now.origin; }
    },
    tinHelp(x) {
      const s = findSupplier(this.suppliers, x.supplier), tin = String(x.tin || '').trim();
      if (!s) return 'With a TIN, this supplier is saved for next time when you send the claim.';
      return tin === s.tin ? 'From the supplier list.' : `The saved TIN for this supplier is ${s.tin}. Finance can change it.`;
    },
    summary(x) {
      const n = (l, t) => (l.length ? `${t} ${l.length}` : '');
      return [x.date ? dmy(x.date) : '', x.description, x.unit, n(x.receipts, 'receipt'), x.einvoice ? n(x.einvoiceFiles, 'e-Invoice') : ''].filter(Boolean).join(' · ');
    },
    addItem() { const x = blankItem(); this.f.items.push(x); this.openKey = x.key; },
    async removeItem(i) {
      const x = this.f.items[i], files = [...x.receipts, ...x.einvoiceFiles];
      if (files.length && !await askConfirm({ title: `Remove expense ${i + 1}?`, message: 'Its uploaded files are moved to the Drive trash.', confirmText: 'Remove', danger: true })) return;
      this.f.items.splice(i, 1);
      this.openKey = this.f.items[Math.max(0, i - 1)].key;
      files.forEach(file => removeFile('claims', file.id).catch(e => console.warn('File not removed:', e)));
      if (files.length) this.keepDraftFiles();
    },
    addFile(x, list, file) { x[list].push(file); },
    dropFile(x, list, file) { x[list] = x[list].filter(f => f.id !== file.id); this.keepDraftFiles(); },
    async closeNew() {
      if (this.busy || this.uploading) return;
      if (started(this.f) && JSON.stringify(this.f) !== this.savedJson && !await askConfirm({ title: 'Close without saving?', message: 'What you typed since the last saved draft will be lost.', confirmText: 'Discard', danger: true })) return;
      this.newOpen = false;
    },
    next() {
      if (!this.payeeFull) { this.err = 'Fill in your I/C no., account holder name, bank name and account number.'; return; }
      this.goStep(1);
    },
    // Moving on with complete details saves them and switches to the one-line layout
    goStep(i) {
      this.err = '';
      if (i === 1 && this.payeeFull) { this.setup = false; this.payOpen = false; this.step = 0; this.rememberPayee(); }
      else this.step = i;
    },
    // Best effort: if it can't be saved, the details still come from the last sent claim
    rememberPayee() {
      this.savedPayee = { company: this.f.company, ...this.f.payee };
      savePayee(me, this.f.company, this.f.payee).catch(e => console.warn('Payment details not saved:', e));
    },
    async send() {
      if (this.busy || this.uploading) return;
      if (this.setup && this.step === 0) return this.next();   // Enter on the first stage
      this.err = ''; this.busy = true;
      try {
        const no = await createClaim(me, this.newId, this.f);
        this.rememberPayee();
        // Sent from the draft: it has done its job. Another, older draft is left alone.
        if (this.draftClaim === this.newId) deleteClaimDraft(me.user.uid).catch(e => console.warn('Claim draft not cleared:', e));
        // 1 Dec 2026: rename the claim's Drive folder from "Claim" to its ref (Claims / CL-0003 (xxxxx)). Best effort.
        listFiles('claims', this.newId, no).catch(e => console.warn('Claim folder not renamed:', e));
        this.okMsg = `Sent as ${no}. You get a notification at each step.`;
        this.newOpen = false;
      } catch (e) {
        this.err = e.code ? friendlyError(e, 'send the claim') : e.message;
        if (e.item >= 0) this.openKey = this.f.items[e.item].key;
        else if (!this.payeeFull) { if (this.setup) this.step = 0; else this.payOpen = true; }
      }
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
.gp { background: var(--accent-soft); color: var(--accent); margin-left: 4px; }
.modal-foot .csd-open { margin-right: auto; }   /* 15 Dec 2026: Claim form (Excel) sits on the left */
.head-r { display: flex; align-items: center; gap: 12px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: minmax(0, 1fr); } }
h3 { font-size: 14px; margin: 4px 0 8px; }
.payrow { display: flex; justify-content: space-between; align-items: center; gap: 12px; background: var(--hover); border-radius: 12px; padding: 11px 14px; margin-bottom: 14px; }
.pay-main { display: grid; min-width: 0; overflow-wrap: anywhere; }
.pay-done { display: flex; justify-content: flex-end; margin: -6px 0 12px; }
.claim-steps { margin-bottom: 14px; }
.draft-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.625rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
.draft-acts { display: flex; gap: 0.5rem; }
@media (min-width: 601px) { .claim-steps :deep(.ss-cards) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.ex { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 8px; }
.ex.open { border-color: var(--accent); }
.ex-top { display: flex; align-items: center; gap: 10px; }
.ex-top > .editlink { margin-right: 14px; }
.ex-toggle { flex: 1; min-width: 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; border: 0; background: none; padding: 11px 14px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
.ex-main { display: grid; min-width: 0; overflow-wrap: anywhere; }
.ex-body { border-top: 1px solid var(--line); }
.ex-sec { padding: 14px 14px 0; }
.ex-sec + .ex-sec { border-top: 1px solid var(--line); }
.ex-sec h4 { display: flex; align-items: center; gap: 10px; font-size: 15px; margin: 0 0 12px; }
.ex-sec h4 i { font-style: normal; width: 24px; height: 24px; flex: none; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: 12.5px; display: grid; place-items: center; }
.ex-amt { white-space: nowrap; }
.ex-body .seg { margin: 0; }
.ex-body .seg.yesno { max-width: 200px; }
.total { display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; padding: 12px 2px; border-top: 2px solid var(--text); margin-top: 14px; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; align-items: start; }
.col { min-width: 0; }
@media (max-width: 820px) { .cols { grid-template-columns: 1fr; } }
/* As in Finance: the progress bar lines up with the tiles under the Expenses label */
@media (min-width: 821px) { .cols > .col:first-child { padding-top: 1.625rem; } }
</style>
