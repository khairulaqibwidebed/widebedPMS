<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Company Property</h1><div class="sub">Acknowledgement of company property given to staff. Print it, then sign it in person.</div></div>
    </div>

    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="notice ok" v-show="okMsg">{{ okMsg }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="toolbar tb-split">
      <input class="input cp-search" type="search" placeholder="Search staff or item" v-model="search" aria-label="Search forms">
      <button class="btn btn-primary" type="button" @click="openForm(null)">+ New form</button>
    </div>

    <section class="card">
      <Paged :items="shown" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Staff</th><th>Department</th><th>Items</th><th>Date received</th><th></th></tr></thead>
            <tbody>
              <tr class="clickable m-row" v-for="r in pageRows" :key="r.id" @click="openForm(r)">
                <td>{{ r.name }}</td><td>{{ r.department }}</td><td>{{ itemNames(r) }}</td><td>{{ received(r) }}</td>
                <td class="num cp-acts">
                  <button class="btn btn-sm" type="button" :disabled="pdfBusy" @click.stop="view(r)">View PDF</button>
                  <button class="btn btn-sm" type="button" :disabled="pdfBusy" @click.stop="print(r)">Print</button>
                </td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-title">{{ r.name }}</div>
                  <div class="mc-sub">{{ [r.department, received(r)].filter(Boolean).join(' · ') }}</div>
                  <div class="mc-sub">{{ itemNames(r) }}</div>
                  <div class="cp-m-acts">
                    <button class="btn btn-sm" type="button" :disabled="pdfBusy" @click.stop="view(r)">View PDF</button>
                    <button class="btn btn-sm" type="button" :disabled="pdfBusy" @click.stop="print(r)">Print</button>
                  </div>
                </div></td>
              </tr>
              <SkeletonRows v-if="loading && !list.length" table :cols="5" />
              <tr v-show="!loading && !shown.length"><td colspan="5" class="muted">{{ search ? 'No forms match the search.' : 'No forms yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
    </section>

    <div class="modal-back" v-if="f" @click.self="close()" v-esc="close">
      <form class="modal" role="dialog" aria-label="Company property form" style="max-width:820px;width:calc(100% - 32px)" @submit.prevent="save(true)" novalidate>
        <h2>{{ old ? 'Company property form' : 'New company property form' }}</h2>
        <div class="field"><label for="cpName" class="req">Staff name</label>
          <ComboInput id="cpName" :model-value="f.name" :options="staffOptions" :max="120" placeholder="Search staff by name" empty-text="No staff matches. What you typed is kept." @update:model-value="typeName" @pick="pickStaff" /></div>
        <div class="cp-2">
          <div class="field"><label for="cpIc">NRIC</label><input class="input" id="cpIc" maxlength="40" v-model="f.ic"></div>
          <div class="field"><label for="cpDept">Department</label><input class="input" id="cpDept" maxlength="80" v-model="f.department"></div>
          <div class="field"><label for="cpPos">Position</label><input class="input" id="cpPos" maxlength="100" v-model="f.position"></div>
          <div class="field"><label for="cpCo">Company</label>
            <select class="input" id="cpCo" v-model="f.company"><option v-for="(c, k) in COMPANIES" :key="k" :value="k">{{ c.name }}</option></select></div>
        </div>

        <div class="cp-item cp-head"><span>No.</span><span>Name of item</span><span>Serial / identifying / IMEI 1 number</span><span>Date received</span><span></span></div>
        <div class="cp-item" v-for="(x, i) in f.items" :key="i">
          <span class="cp-no">{{ i + 1 }}</span>
          <input class="input cp-name" maxlength="120" v-model="x.name" placeholder="Name of item" :aria-label="`Item ${i + 1} name`">
          <input class="input cp-serial" maxlength="80" v-model="x.serial" placeholder="Serial or IMEI" :aria-label="`Item ${i + 1} serial number`">
          <div class="cp-date"><DateInput v-model="x.received" :aria-label="`Item ${i + 1} date received`" /></div>
          <button type="button" class="icon-btn cp-x" v-if="f.items.length > 1" :aria-label="`Remove item ${i + 1}`" @click="f.items.splice(i, 1)">×</button>
        </div>
        <button class="btn" type="button" :disabled="f.items.length >= MAX_ITEMS" @click="addItem()">+ Add item</button>

        <div class="notice error" v-show="err">{{ err }}</div>
        <div class="modal-foot">
          <button class="btn btn-danger cp-del" type="button" v-if="old" :disabled="busy" @click="remove()">Delete</button>
          <button class="btn" type="button" :disabled="busy" @click="close()">Cancel</button>
          <button class="btn" type="button" :disabled="busy" @click="save(false)">{{ busy ? 'Saving…' : 'Save' }}</button>
          <button class="btn btn-primary" type="submit" :disabled="busy">Save and view PDF</button>
        </div>
      </form>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// Staff Center > Company Property (16 Dec 2026, Khairul). HR and Directors. Data: lib/company-property.js.
import { watchForms, saveForm, deleteForm, blankItem, COMPANIES, MAX_ITEMS } from '@/lib/company-property.js';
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

const me = useSession();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const blank = () => ({ uid: '', name: '', ic: '', department: '', position: '', company: 'oneworld', items: [blankItem(today())] });

export default {
  components: { ComboInput, DateInput, FileViewer },
  mixins: [liveMixin],
  data() { return { COMPANIES, MAX_ITEMS, list: [], loading: true, loadErr: '', okMsg: '', search: '', staff: [], f: null, old: null, snap: '', err: '', busy: false, pdfBusy: false }; },
  computed: {
    shown() {
      const q = this.search.trim().toLowerCase();
      return q ? this.list.filter(r => [r.name, r.department, ...(r.items || []).flatMap(x => [x.name, x.serial])].some(v => String(v || '').toLowerCase().includes(q))) : this.list;
    },
    staffOptions() { return this.staff.map(s => ({ key: s.id, value: s.name, hint: s.department })); }
  },
  mounted() {
    this.liveUse('forms', watchForms(rows => { this.list = rows; this.loading = false; },
      e => { this.loadErr = e.friendly || friendlyError(e, 'load the forms'); this.loading = false; }));
    this.loadStaff();
  },
  methods: {
    itemNames(r) { return (r.items || []).map(x => x.name).join(', '); },
    received(r) { return [...new Set((r.items || []).map(x => x.received).filter(Boolean))].sort().map(dmy).join(', '); },
    async loadStaff() {
      try {
        const [snap, hr] = await Promise.all([getDocs(collection(db, 'users')), loadStaffHR()]);
        this.staff = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.active !== false && u.role && u.role !== 'ai')
          .map(u => ({ id: u.id, name: u.displayName || u.email || '', department: deptOf(u.role), ic: hr[u.id]?.ic || '', position: hr[u.id]?.position || '' }))
          .sort((a, b) => a.name.localeCompare(b.name));
      } catch (e) { this.loadErr = friendlyError(e, 'load the staff list'); }
    },
    openForm(r) {
      this.old = r; this.err = ''; this.okMsg = '';
      this.f = r ? { ...blank(), ...r, items: (r.items || []).map(x => ({ ...x })) } : blank();
      this.snap = JSON.stringify(this.f);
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
    view(r) { return this.pdfOf(r, blob => this.$refs.viewer.openLocal(blob, `Company property - ${r.name}.pdf`)); },
    // Printed from a hidden frame, so the page stays where it is
    print(r) {
      return this.pdfOf(r, blob => {
        this.frame?.remove();
        const frame = this.frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
        frame.onload = () => setTimeout(() => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { this.view(r); } }, 200);
        frame.src = URL.createObjectURL(blob);
        document.body.appendChild(frame);
      });
    }
  },
  unmounted() { this.frame?.remove(); }
};
</script>

<style scoped>
.cp-search { flex: 1 1 14rem; }
.cp-acts { white-space: nowrap; }
.cp-acts .btn + .btn { margin-left: 6px; }
.cp-m-acts { display: flex; gap: 8px; margin-top: 6px; }
.cp-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
.cp-item { display: grid; grid-template-columns: 1.5rem minmax(0, 1.3fr) minmax(0, 1.3fr) 11rem 2rem; gap: 8px; align-items: center; margin-bottom: 8px; }
.cp-head { font-size: 0.75rem; color: var(--muted); margin-bottom: 4px; }
.cp-no { grid-column: 1; color: var(--muted); }
.cp-x { grid-column: 5; }
.modal-foot .cp-del { margin-right: auto; }
.notice { margin-top: 12px; }
/* Phones: each item is its own card */
@media (max-width: 640px) {
  .cp-2 { grid-template-columns: minmax(0, 1fr); }
  .cp-head { display: none; }
  .cp-item { grid-template-columns: minmax(0, 1fr) 2.75rem; border: 1px solid var(--border); border-radius: 10px; padding: 10px; }
  .cp-no { grid-column: 1; grid-row: 1; font-weight: 600; }
  .cp-no::before { content: 'Item '; }
  .cp-x { grid-column: 2; grid-row: 1; }
  .cp-name, .cp-serial, .cp-date { grid-column: 1 / -1; }
}
</style>
