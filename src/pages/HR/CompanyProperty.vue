<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Company Property</h1><div class="sub">Company property given to staff. Create the form, upload it signed, then close it out on return.</div></div>
    </div>

    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="notice ok" v-show="okMsg">{{ okMsg }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="toolbar tb-split">
      <div class="cp-filters">
        <input class="input cp-search" type="search" placeholder="Search staff or item" v-model="search" aria-label="Search forms">
        <div class="seg cp-seg" role="radiogroup" aria-label="Status">
          <button type="button" role="radio" v-for="s in STATES" :key="s" :aria-checked="String(state === s)" :class="{ on: state === s }" @click="state = s">{{ s }}</button>
        </div>
      </div>
      <button class="btn btn-primary" type="button" @click="openForm(null)">+ New form</button>
    </div>

    <section class="card">
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Staff</th><th>Items</th><th>Date received</th><th>Date returned</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable m-row" v-for="r in pageRows" :key="r.id" @click="openForm(r)">
                <td>{{ r.name }}<small class="cp-small">{{ r.department }}</small></td><td>{{ itemNames(r) }}</td><td>{{ received(r) }}</td>
                <td>{{ returnedOn(r) }}<small class="cp-small">{{ partly(r) }}</small></td>
                <td><span class="pill" :class="TONE[statusOf(r)]">{{ statusOf(r) }}</span></td>
                <td class="num cp-acts">
                  <button class="btn btn-sm cp-eye" type="button" title="View PDF" :aria-label="`View PDF for ${r.name}`" :disabled="pdfBusy" @click.stop="view(r)">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
                  <button class="btn btn-sm btn-primary cp-back" type="button" v-if="!isReturned(r) && !r.handover" @click.stop="openConfirm(r)">Confirm</button>
                  <button class="btn btn-sm btn-primary cp-back" type="button" v-else :class="{ none: isReturned(r) }" :disabled="isReturned(r)" @click.stop="openReturn(r)">Return</button>
                </td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><span class="mc-title">{{ r.name }}</span><span class="mc-tags"><span class="pill" :class="TONE[statusOf(r)]">{{ statusOf(r) }}</span></span></div>
                  <div class="mc-sub">{{ [r.department, isReturned(r) ? `returned ${returnedOn(r)}` : `received ${received(r)}`, partly(r)].filter(Boolean).join(' · ') }}</div>
                  <div class="mc-sub">{{ itemNames(r) }}</div>
                  <div class="cp-m-acts">
                    <button class="btn btn-sm cp-eye" type="button" title="View PDF" :aria-label="`View PDF for ${r.name}`" :disabled="pdfBusy" @click.stop="view(r)">
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
                    <button class="btn btn-sm btn-primary cp-back" type="button" v-if="!isReturned(r) && !r.handover" @click.stop="openConfirm(r)">Confirm</button>
                    <button class="btn btn-sm btn-primary cp-back" type="button" v-else :class="{ none: isReturned(r) }" :disabled="isReturned(r)" @click.stop="openReturn(r)">Return</button>
                  </div>
                </div></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="6" />
              <tr v-show="!loading && !shown.length"><td colspan="6" class="muted">{{ search || state !== 'All' ? 'No forms match.' : 'No forms yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>

    <div class="modal-back" v-if="f" @click.self="close()" v-esc="close">
      <form class="modal cp-box" ref="box" tabindex="-1" role="dialog" aria-label="Company property form" style="max-width:820px;width:calc(100% - 32px)" @submit.prevent="save(true)" novalidate>
        <h2 class="cp-title">{{ old ? 'Company property form' : 'New company property form' }}<span class="pill" v-if="old" :class="TONE[statusOf(old)]">{{ statusOf(old) }}</span></h2>
        <fieldset class="cp-set" :disabled="locked">
        <div class="field"><label for="cpName" class="req">Staff name</label>
          <ComboInput id="cpName" :model-value="f.name" :options="staffOptions" :max="120" placeholder="Search staff by name" empty-text="No staff matches. What you typed is kept." @update:model-value="typeName" @pick="pickStaff" /></div>
        <div class="cp-2">
          <div class="field"><label for="cpIc">NRIC</label><input class="input" id="cpIc" maxlength="40" v-model="f.ic"></div>
          <div class="field"><label for="cpDept">Department</label><input class="input" id="cpDept" maxlength="80" v-model="f.department"></div>
          <div class="field"><label for="cpPos">Position</label><input class="input" id="cpPos" maxlength="100" v-model="f.position"></div>
          <div class="field"><label for="cpCo">Company</label>
            <select class="input" id="cpCo" v-model="f.company"><option v-for="(c, k) in COMPANIES" :key="k" :value="k">{{ c.name }}</option></select></div>
        </div>

        <div class="cp-item cp-head" :class="{ ret: showRet }"><span>No.</span><span>Name of item</span><span>Serial / identifying / IMEI 1 number</span><span>Date received</span><span v-if="showRet">Date returned</span><span></span></div>
        <div class="cp-item" :class="{ ret: showRet }" v-for="(x, i) in f.items" :key="x.id">
          <span class="cp-no">{{ i + 1 }}</span>
          <input class="input cp-name" maxlength="120" v-model="x.name" :disabled="!!x.returned" placeholder="Name of item" :aria-label="`Item ${i + 1} name`">
          <input class="input cp-serial" maxlength="80" v-model="x.serial" :disabled="!!x.returned" placeholder="Serial or IMEI" :aria-label="`Item ${i + 1} serial number`">
          <div class="cp-date"><span class="cp-lab" v-if="showRet">Received</span><input class="input" v-if="x.returned" :value="dmy(x.received)" disabled><DateInput v-else v-model="x.received" :aria-label="`Item ${i + 1} date received`" /></div>
          <div class="cp-date" v-if="showRet"><span class="cp-lab">Returned</span><input class="input" :value="x.returned ? dmy(x.returned) : ''" placeholder="Not returned" disabled :aria-label="`Item ${i + 1} date returned`"></div>
          <button type="button" class="icon-btn cp-x" v-if="!locked && f.items.length > 1 && !x.returned" :aria-label="`Remove item ${i + 1}`" @click="f.items.splice(i, 1)">×</button>
        </div>
        <button class="btn" type="button" v-if="!locked" :disabled="f.items.length >= MAX_ITEMS" @click="addItem()">+ Add item</button>
        </fieldset>

        <section class="cp-ret" v-if="old?.handover">
          <b>Signed and sent out</b><span class="help">{{ old.handover.byName ? `Confirmed by ${old.handover.byName}` : '' }}</span>
          <ClaimFiles kind="company-property" :claim-id="old.id" :files="old.handover.signed" readonly />
        </section>
        <section class="cp-ret" v-for="ret in (old?.returns || [])" :key="ret.id">
          <b>{{ `Returned ${dmy(ret.date)}` }}</b><span class="help">{{ ret.byName ? `Recorded by ${ret.byName}` : '' }}</span>
          <div class="field" v-for="x in old.items.filter(i => i.returnId === ret.id)" :key="x.id"><label>{{ `Photo: ${x.name}` }}</label>
            <ClaimFiles kind="company-property" :claim-id="old.id" :files="x.photos" readonly /></div>
          <div class="field" v-if="ret.signed?.length"><label>Signed at return</label><ClaimFiles kind="company-property" :claim-id="old.id" :files="ret.signed" readonly /></div>
        </section>

        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn btn-danger cp-del" type="button" v-if="old" :disabled="busy" @click="remove()">Delete</button>
          <template v-if="locked">
            <button class="btn" type="button" :disabled="pdfBusy" @click="view(old)">View PDF</button>
            <button class="btn btn-primary" type="button" @click="close()">Close</button>
          </template>
          <template v-else>
            <button class="btn" type="button" :disabled="busy" @click="close()">Cancel</button>
            <button class="btn" type="button" :disabled="busy" @click="save(false)">{{ busy ? 'Saving…' : 'Save' }}</button>
            <button class="btn btn-primary" type="submit" :disabled="busy">Save and view PDF</button>
          </template>
        </div>
      </form>
    </div>

    <div class="modal-back" v-if="ret" @click.self="closeRet()" v-esc="closeRet">
      <form class="modal" role="dialog" aria-label="Return items" style="max-width:640px;width:calc(100% - 32px)" @submit.prevent="finishReturn()" novalidate>
        <h2>{{ `Return items: ${ret.form.name}` }}</h2>

        <h3 class="cp-step"><i>1</i>Items and date</h3>
        <label class="cp-pick" v-for="x in ret.form.items.filter(i => !i.returned)" :key="x.id" :class="{ on: ret.ids.includes(x.id) }">
          <input type="checkbox" :value="x.id" v-model="ret.ids">
          <span>{{ x.name }}<small class="cp-small">{{ [x.serial, `received ${dmy(x.received)}`].filter(Boolean).join(' · ') }}</small></span>
        </label>
        <div class="field"><label for="cpRet" class="req">Date returned</label><DateInput id="cpRet" :max="today()" v-model="ret.date" /></div>

        <h3 class="cp-step"><i>2</i>Photos</h3>
        <div class="field" v-for="x in picked" :key="x.id"><label class="req">{{ `Photo: ${x.name}` }}</label>
          <ClaimFiles kind="company-property" label="Company property" :claim-id="ret.form.id" :files="ret.photos[x.id] || []" prefix="Item"
            @add="file => addPhoto(x.id, file)" @remove="file => dropPhoto(x.id, file)" @busy="n => uploading += n" /></div>

        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn" type="button" :disabled="busy" @click="closeRet()">Cancel</button>
          <button class="btn" type="button" :disabled="busy || !!uploading" @click="keepReturn()">Save for later</button>
          <button class="btn btn-primary" type="submit" :disabled="busy || !!uploading || !complete">{{ busy ? 'Saving…' : uploading ? 'Uploading…' : 'Mark as returned' }}</button>
        </div>
      </form>
    </div>
    <div class="modal-back" v-if="hand" @click.self="closeHand()" v-esc="closeHand">
      <form class="modal" role="dialog" aria-label="Confirm handover" style="max-width:640px;width:calc(100% - 32px)" @submit.prevent="finishHand()" novalidate>
        <h2>{{ `Confirm handover: ${hand.form.name}` }}</h2>
        <h3 class="cp-step"><i>1</i>Print and sign</h3>
        <p class="help">Print the form and have both sides sign it.</p>
        <button class="btn" type="button" :disabled="pdfBusy" @click="view(hand.form)">View form</button>
        <h3 class="cp-step"><i>2</i>Upload the signed form</h3>
        <ClaimFiles kind="company-property" label="Company property" :claim-id="hand.form.id" :files="hand.signed" prefix="Signed"
          @add="file => hand.signed.push(file)" @remove="file => hand.signed = hand.signed.filter(y => y.id !== file.id)" @busy="n => uploading += n" />
        <p class="help">After this the form can no longer be edited.</p>
        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn" type="button" :disabled="busy" @click="closeHand()">Cancel</button>
          <button class="btn btn-primary" type="submit" :disabled="busy || !!uploading || !hand.signed.length">{{ busy ? 'Saving…' : uploading ? 'Uploading…' : 'Confirm sent out' }}</button>
        </div>
      </form>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// Staff Center > Company Property (16 Dec 2026, Khairul). HR and Directors. Data: lib/company-property.js.
import { watchForms, saveForm, deleteForm, confirmHandover, saveReturnDraft, closeReturn, blankItem, statusOf, isReturned, returnedCount, COMPANIES, MAX_ITEMS } from '@/lib/company-property.js';
import ClaimFiles from '@/components/claims/ClaimFiles.vue';
import { buildPropertyPdf } from '@/lib/company-property-pdf.js';
import { loadStaffHR, deptOf } from '@/pages/HR/advances.js';
import { db } from '@/lib/firebase.js';
import { collection, getDocs } from 'firebase/firestore';
import ComboInput from '@/components/ComboInput.vue';
import DateInput from '@/components/DateInput.vue';
import FileViewer from '@/components/FileViewer.vue';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { liveMixin } from '@/lib/use-live.js';
import { staffSnap } from '@/lib/staff-list.js';

const me = useSession();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const blank = () => ({ uid: '', name: '', ic: '', department: '', position: '', company: 'oneworld', items: [blankItem(today())] });

export default {
  components: { ClaimFiles, ComboInput, DateInput, FileViewer },
  mixins: [liveMixin],
  data() { return { COMPANIES, MAX_ITEMS, STATES: ['All', 'Pending', 'Received', 'Returned'], TONE: { Pending: 'grey', Received: 'amber', Returned: 'green' }, state: 'All', hand: null, ret: null, retSnap: '', uploading: 0, list: [], loading: true, loadErr: '', okMsg: '', search: '', staff: [], f: null, old: null, snap: '', err: '', busy: false, pdfBusy: false }; },
  computed: {
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.list.filter(r => (this.state === 'All' || statusOf(r) === this.state)
        && (!q || [r.name, r.department, ...(r.items || []).flatMap(x => [x.name, x.serial])].some(v => String(v || '').toLowerCase().includes(q))));
    },
    // Signed (or already returned): read only
    locked() { return !!this.old && (!!this.old.handover || isReturned(this.old)); },
    showRet() { return this.locked || (!!this.old && returnedCount(this.old) > 0); },
    picked() { return this.ret.form.items.filter(x => !x.returned && this.ret.ids.includes(x.id)); },
    complete() { return !!this.ret.date && this.picked.length > 0 && this.picked.every(x => this.ret.photos[x.id]?.length); },
    staffOptions() { return this.staff.map(s => ({ key: s.id, value: s.name, hint: s.department })); }
  },
  mounted() {
    this.liveUse('forms', watchForms(rows => { this.list = rows; this.loading = false; },
      e => { this.loadErr = e.friendly || friendlyError(e, 'load the forms'); this.loading = false; }));
    this.loadStaff();
  },
  methods: {
    dmy, today, statusOf, isReturned,
    openConfirm(r) { this.err = ''; this.okMsg = ''; this.uploading = 0; this.hand = { form: r, signed: [] }; },
    async closeHand() {
      if (this.busy || this.uploading || !this.hand) return;
      if (this.hand.signed.length && !await askConfirm({ title: 'Close without confirming?', message: 'The uploaded form is not saved on this record.', confirmText: 'Discard', danger: true })) return;
      this.hand = null;
    },
    async finishHand() {
      if (this.busy || this.uploading || !this.hand?.signed.length) return;
      this.busy = true; this.err = '';
      try { await confirmHandover(me, this.hand.form, this.hand.signed); this.okMsg = `Handover to ${this.hand.form.name} confirmed.`; this.hand = null; }
      catch (e) { this.err = e.code ? friendlyError(e, 'confirm the handover') : e.message; }
      this.busy = false;
    },
    returnedOn(r) { return [...new Set((r.items || []).map(x => x.returned).filter(Boolean))].sort().map(dmy).join(', '); },
    partly(r) { const n = returnedCount(r); return n && n < r.items.length ? `${n} of ${r.items.length} items` : ''; },
    // Carries on from a return saved for later
    openReturn(r) {
      const d = r.draftReturn, left = r.items.filter(x => !x.returned);
      this.err = ''; this.okMsg = ''; this.uploading = 0;
      this.ret = { form: r, date: d?.date || today(), ids: d ? d.ids.filter(id => left.some(x => x.id === id)) : left.length === 1 ? [left[0].id] : [],
        photos: JSON.parse(JSON.stringify(d?.photos || {})) };
      this.retSnap = JSON.stringify(this.ret);
    },
    addPhoto(id, file) { this.ret.photos = { ...this.ret.photos, [id]: [...(this.ret.photos[id] || []), file] }; },
    dropPhoto(id, file) { this.ret.photos = { ...this.ret.photos, [id]: this.ret.photos[id].filter(y => y.id !== file.id) }; },
    async closeRet() {
      if (this.busy || this.uploading || !this.ret) return;
      if (JSON.stringify(this.ret) !== this.retSnap && !await askConfirm({ title: 'Close without saving?', message: 'Use Save for later to keep the date and files.', confirmText: 'Discard', danger: true })) return;
      this.ret = null;
    },
    async saveRet(fn, done) {
      this.busy = true; this.err = '';
      try { await fn(me, this.ret.form, this.ret); this.okMsg = done; this.ret = null; }
      catch (e) { this.err = e.code ? friendlyError(e, 'save the return') : e.message; }
      this.busy = false;
    },
    keepReturn() { return this.saveRet(saveReturnDraft, `Return for ${this.ret.form.name} saved for later.`); },
    finishReturn() { if (this.complete && !this.uploading && !this.busy) return this.saveRet(closeReturn, `Items returned by ${this.ret.form.name}.`); },
    itemNames(r) { return (r.items || []).map(x => x.name).join(', '); },
    received(r) { return [...new Set((r.items || []).map(x => x.received).filter(Boolean))].sort().map(dmy).join(', '); },
    async loadStaff() {
      try {
        const [snap, hr] = await Promise.all([staffSnap(), loadStaffHR()]);
        this.staff = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.active !== false && u.role && u.role !== 'ai')
          .map(u => ({ id: u.id, name: u.displayName || u.email || '', department: deptOf(u.role), ic: hr[u.id]?.ic || '', position: hr[u.id]?.position || '' }))
          .sort((a, b) => a.name.localeCompare(b.name));
      } catch (e) { this.loadErr = friendlyError(e, 'load the staff list'); }
    },
    openForm(r) {
      this.old = r; this.err = ''; this.okMsg = '';
      this.f = r ? { ...blank(), ...r, items: r.items.map(x => ({ ...x })) } : blank();
      this.snap = JSON.stringify(this.f);
      // A saved form opens with nothing focused: the name search would drop its list open (lib/dialogs.js focuses the first box)
      if (r) this.$nextTick(() => this.$refs.box?.focus({ preventScroll: true }));
    },
    // Another name: the details filled for the person picked before leave with them
    typeName(v) {
      if (this.f.uid && v !== this.f.name) Object.assign(this.f, { uid: '', ic: '', department: '', position: '' });
      this.f.name = v;
    },
    pickStaff(o) {
      const s = this.staff.find(x => x.id === o.key);
      if (s) Object.assign(this.f, { uid: s.id, name: s.name, ic: s.ic, department: s.department, position: s.position });
    },
    addItem() { this.f.items.push(blankItem(this.f.items.at(-1)?.received || today())); },
    async close() {
      if (this.busy || !this.f) return;
      if (JSON.stringify(this.f) !== this.snap && !await askConfirm({ title: 'Close without saving?', message: 'What you typed will be lost.', confirmText: 'Discard', danger: true })) return;
      this.f = null;
    },
    async save(andView) {
      if (this.busy) return;
      this.busy = true; this.err = '';
      try {
        const saved = await saveForm(me, this.old, this.f);
        this.f = null; this.okMsg = `Form for ${saved.name} saved.`;
        if (andView) this.view(saved);
      } catch (e) { this.err = e.code ? friendlyError(e, 'save the form') : e.message; }
      this.busy = false;
    },
    async remove() {
      const r = this.old;
      if (!await askConfirm({ title: 'Delete this form?', message: `The company property form for ${r.name} is removed for good.`, confirmText: 'Delete', danger: true })) return;
      this.busy = true;
      try { await deleteForm(me, r); this.f = null; this.okMsg = 'Form deleted.'; }
      catch (e) { this.err = friendlyError(e, 'delete the form'); }
      this.busy = false;
    },
    async pdfOf(r, then) {
      this.pdfBusy = true;
      try { then(new Blob([await buildPropertyPdf(r)], { type: 'application/pdf' })); }
      catch (e) { toast.error(friendlyError(e, 'make the PDF')); }
      this.pdfBusy = false;
    },
    view(r) { return this.pdfOf(r, blob => this.$refs.viewer.openLocal(blob, `Company property - ${r.name}.pdf`)); }
  }
};
</script>

<style scoped>
.cp-search { flex: 1 1 14rem; max-width: 20rem; }
.cp-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; flex: 1; }
.cp-seg { margin: 0; }
.cp-seg button { padding-left: 14px; padding-right: 14px; }
.cp-small { display: block; font-size: 0.75rem; color: var(--muted); }
.cp-title { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.cp-box:focus { outline: none; }
.cp-set { border: 0; padding: 0; margin: 0; min-width: 0; }
.cp-ret { border-top: 1px solid var(--line); margin-top: 14px; padding-top: 12px; display: grid; gap: 6px; }
.cp-ret .field { margin: 0; }
.cp-step { display: flex; align-items: center; gap: 10px; font-size: 15px; margin: 16px 0 10px; }
.cp-step i { font-style: normal; width: 24px; height: 24px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: 12.5px; display: grid; place-items: center; }
.cp-pick { display: flex; gap: 10px; align-items: center; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; cursor: pointer; }
.cp-pick.on { border-color: var(--accent); background: var(--accent-soft); }
.cp-pick input { accent-color: var(--accent); width: 17px; height: 17px; flex: none; }
.cp-acts { white-space: nowrap; }
.cp-acts .btn + .btn { margin-left: 8px; }
.cp-eye { padding: 0 0.5rem; vertical-align: middle; }
.cp-back { vertical-align: middle; min-width: 6rem; }
.cp-back.none { visibility: hidden; }   /* keeps the eyes in one column */
.cp-m-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
.cp-m-acts .cp-back.none { display: none; }
.cp-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
.cp-item { display: grid; grid-template-columns: 1.5rem minmax(0, 1.3fr) minmax(0, 1.3fr) 11rem 2rem; gap: 8px; align-items: center; margin-bottom: 8px; }
.cp-item.ret { grid-template-columns: 1.5rem minmax(0, 1fr) minmax(0, 1fr) 9.5rem 9.5rem 2rem; }
.cp-lab { display: none; }
.cp-head { font-size: 0.75rem; color: var(--muted); margin-bottom: 4px; }
.cp-no { grid-column: 1; color: var(--muted); }
.cp-x { grid-column: 5; }
.cp-item.ret .cp-x { grid-column: 6; }
.modal-foot .cp-del { margin-right: auto; }
.notice { margin-top: 12px; }
/* Phones: each item is its own card */
@media (max-width: 640px) {
  .cp-2 { grid-template-columns: minmax(0, 1fr); }
  .cp-head { display: none; }
  .cp-item, .cp-item.ret { grid-template-columns: minmax(0, 1fr) 2.75rem; border: 1px solid var(--border); border-radius: 10px; padding: 10px; }
  .cp-no { grid-column: 1; grid-row: 1; font-weight: 600; }
  .cp-no::before { content: 'Item '; }
  .cp-x, .cp-item.ret .cp-x { grid-column: 2; grid-row: 1; }
  .cp-lab { display: block; font-size: 0.75rem; color: var(--muted); margin-bottom: 2px; }
  .cp-name, .cp-serial, .cp-date { grid-column: 1 / -1; }
}
</style>
