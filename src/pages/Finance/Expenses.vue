<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>

    <div class="page-head">
      <div>
        <h1>Expenses & Others</h1>
        <div class="sub">{{ `${propName()} · ${monthName(month)} · add them as they happen; each line goes onto its unit's statement` }}</div>
      </div>
      <div class="head-tools">
        <!-- All properties only on the Maintenance tab (expense lines are one property at a time) -->
        <PropertyPicker v-model="propertyId" :properties="properties" :before="tab === 'maintenance' ? [{ value: 'all', label: 'All properties' }] : []" @change="load()" />
        <MonthPicker :ahead="1" v-model="month" @change="monthChanged()" />
      </div>
    </div>

    <div class="notice warn" v-show="completed">This month is completed, so its lines are read-only. Add new costs to the next open month.</div>
    <div class="notice warn" v-show="!loading && !properties.length">No properties yet. Upload an eZee report first; it creates the property and its units.</div>

    <!-- 18 Nov 2026: Maintenance tab (Accounting and Directors): completed Customer tickets, charge the owner -->
    <!-- 3 Dec 2026: the shared page tabs (app.css .tabs), same as Leave -->
    <div class="tabs" role="tablist" aria-label="Expenses" v-if="billing">
      <button type="button" role="tab" :aria-selected="String(tab === 'lines')" :class="{ on: tab === 'lines' }" @click="setTab('lines')">Expense lines</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'maintenance')" :class="{ on: tab === 'maintenance' }" @click="setTab('maintenance')">Maintenance</button>
    </div>
    <MaintenancePanel v-if="billing && tab === 'maintenance'" :property-id="propertyId" :property-name="propName()" :month="month" @charged="load()" />

    <section class="card" v-show="tab === 'lines'">
      <div class="card-head">
        <h2>{{ `${monthName(month)} · ${live().length} line${live().length === 1 ? '' : 's'}` }}</h2>
        <button class="btn btn-primary" @click="openAdd()" :disabled="completed || !units.length">+ Add line</button>
      </div>
      <p class="card-intro">Add an expense or reimbursement on the day it happens, for any unit, fixed rent included. Expenses are deducted on the unit's statement; reimbursements are money back to the owner and are added. Lines can be edited with a reason until that unit's statement for the month is completed.</p>
      <div class="toolbar ex-tools">
        <input class="input" type="search" placeholder="Search unit, e.g. DM 14-02" v-model="search" aria-label="Search" style="max-width:220px">
        <OptionPicker v-model="filter" :options="filters.map(f => ({ value: f.key, label: f.label }))" label="Type" />
      </div>
      <Paged :items="shown()" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Date</th><th>Unit</th><th>Type</th><th>Description</th><th>Added by</th><th class="num">Amount (RM)</th><th></th></tr></thead>
          <tbody>
            <template v-for="e in pageRows" :key="e.id">
              <tr class="m-row" :class="{ bf: e.kind === 'broughtForward' }">
                <td>{{ ddmm(e.date) }}</td>
                <td>{{ unitCode(e.unitId) }}</td>
                <td>{{ typeLabel(e.type) }}</td>
                <td>{{ e.description }}</td>
                <td class="muted">{{ e.auto ? 'System' : (e.createdByName || '') }}</td>
                <td class="num" :class="e.kind === 'reimburse' ? 'pos-amt' : 'neg-amt'">{{ (e.kind === 'reimburse' ? '+' : '-') + amt(e.amount) }}</td>
                <td class="row-end">
                  <span class="auto-chip" v-show="e.auto">{{ `Auto · from ${prevShort()}` }}</span>
                  <span class="auto-chip" v-if="e.source && e.source.issueId" :title="'Maintenance charge, invoice ' + (e.invoiceNo || '') + (e.note ? ' · ' + e.note : '') + '. Change it on the Maintenance tab.'">{{ e.source.issueId + (e.invoiceNo ? ' · ' + e.invoiceNo : '') }}</span>
                  <span class="clip" v-show="(e.files || []).length" title="Files">{{ (e.files || []).length }}</span>
                  <button class="editlink" v-show="canEdit(e)" @click="openEdit(e)">Edit</button>
                </td>
                <!-- 3 Dec 2026 (Khairul): phone card; tap it to edit when the line can still be changed -->
                <td class="ct-m"><div class="mc-body" :role="canEdit(e) ? 'button' : null" :tabindex="canEdit(e) ? 0 : -1" @click="canEdit(e) && openEdit(e)" @keydown.enter.prevent="canEdit(e) && openEdit(e)">
                  <div class="mc-top"><span class="mc-title">{{ unitCode(e.unitId) }}</span><b class="ex-m-amt" :class="e.kind === 'reimburse' ? 'pos-amt' : 'neg-amt'">{{ (e.kind === 'reimburse' ? '+' : '-') + 'RM ' + amt(e.amount) }}</b></div>
                  <div class="mc-sub ex-m-desc" v-if="e.description">{{ e.description }}</div>
                  <div class="mc-sub">{{ [typeLabel(e.type), ddmm(e.date), e.auto ? 'System' : (e.createdByName || '')].filter(Boolean).join(' · ') }}</div>
                  <div class="ex-m-tags" v-if="e.auto || (e.source && e.source.issueId) || (e.files || []).length">
                    <span class="auto-chip" v-if="e.auto">{{ `Auto · from ${prevShort()}` }}</span>
                    <span class="auto-chip" v-if="e.source && e.source.issueId">{{ String(e.description || '').includes(e.source.issueId) ? (e.invoiceNo ? `Invoice ${e.invoiceNo}` : 'Maintenance charge') : e.source.issueId + (e.invoiceNo ? ' · ' + e.invoiceNo : '') }}</span>
                    <span class="auto-chip" v-if="(e.files || []).length">{{ `${e.files.length} ${e.files.length === 1 ? 'file' : 'files'}` }}</span>
                  </div>
                </div></td>
              </tr>
            </template>
            <SkeletonRows v-if="loading && !shown().length" table :cols="7" />
            <tr v-show="!loading && !shown().length"><td colspan="7" class="muted">No lines for this month yet.</td></tr>
          </tbody>
          <tfoot v-show="live().length">
            <tr class="m-row"><td colspan="2"></td><td colspan="3">Total expenses</td><td class="num neg-amt">{{ '-' + amt(total('expense') + total('broughtForward')) }}</td><td></td>
              <td class="ct-m"><div class="mc-body">
                <div class="mc-line"><span>Total expenses</span><b class="neg-amt">{{ '-RM ' + amt(total('expense') + total('broughtForward')) }}</b></div>
                <div class="mc-line"><span>Total reimbursements</span><b class="pos-amt">{{ '+RM ' + amt(total('reimburse')) }}</b></div>
              </div></td></tr>
            <tr class="ex-total2"><td colspan="2"></td><td colspan="3">Total reimbursements</td><td class="num pos-amt">{{ '+' + amt(total('reimburse')) }}</td><td></td></tr>
          </tfoot>
        </table>
      </div>
      </Paged>
      <p class="card-foot" style="display:block">Brought forward is added by the PMS when a unit's statement is completed with a negative balance, so nobody types it and it can't be edited here. For fixed-rent units, expense lines make up the Deduction and reimbursements make up Reimburse on Month-end payout.</p>
    </section>

    <!-- Add / Edit panel -->
    <template v-if="panelOpen">
      <div>
        <div class="drawer-back" @click="close()"></div>
        <aside class="drawer" role="dialog" :aria-label="panel.id ? 'Edit line' : 'Add line'" v-esc="() => { close() }">
          <div class="drawer-head">
            <div><h2>{{ panel.id ? 'Edit line' : 'Add line' }}</h2>
              <div class="help" style="margin-top:6px">Goes onto the unit's statement for the statement month, as its own line.</div></div>
            <button class="icon-btn" @click="close()" aria-label="Close">×</button>
          </div>
          <form class="drawer-body" id="expForm" @submit.prevent="save()">
            <div class="notice error" v-show="panel.error">{{ panel.error }}</div>
            <div class="seg">
              <button type="button" :class="{ on: panel.kind === 'expense' }" @click="panel.kind = 'expense'">Expense (deduct)</button>
              <button type="button" :class="{ on: panel.kind === 'reimburse' }" @click="panel.kind = 'reimburse'">Reimbursement (add)</button>
            </div>
            <div class="field">
              <label for="eUnit">Unit</label>
              <OptionPicker class="unit-pick" searchable v-model="panel.unitId" :options="unitOptions()" label="Unit" />
            </div>
            <div class="grid-fields">
              <FormField id="eDate" label="Date" type="date" v-model="panel.date" required />
              <div class="field">
                <label for="eMonth">Statement month</label>
                <select class="input" id="eMonth" v-model="panel.month" :disabled="!!panel.id">
                  <template v-for="m in months" :key="m"><option :value="m" :selected="m === panel.month">{{ monthName(m) }}</option></template>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="eType">Type</label>
              <select class="input" id="eType" v-model="panel.type">
                <template v-for="t in TYPES" :key="t[0]"><option :value="t[0]" :selected="t[0] === panel.type">{{ t[1] }}</option></template>
              </select>
            </div>
            <FormField id="eDesc" label="Description" v-model="panel.description" placeholder="e.g. Replace bathroom tap" required />
            <div class="grid-fields">
              <FormField id="eCost" label="Cost (RM)" type="number" step="0.01" min="0.01" v-model="panel.cost" placeholder="What it actually cost" required />
              <div class="field">
                <label for="eMargin">Margin</label>
                <div class="margin-row">
                  <div class="seg mini">
                    <button type="button" :class="{ on: panel.marginType === 'pct' }" @click="panel.marginType = 'pct'">%</button>
                    <button type="button" :class="{ on: panel.marginType === 'rm' }" @click="panel.marginType = 'rm'">RM</button>
                  </div>
                  <input class="input" id="eMargin" type="number" step="0.01" min="0" v-model="panel.marginValue" placeholder="0">
                </div>
              </div>
            </div>
            <div class="field">
              <label class="req" for="eAmt">Amount (RM)</label>
              <input class="input readonly" id="eAmt" :value="amountOf(panel) ? amt(amountOf(panel)) : ''" readonly tabindex="-1" placeholder="Cost + Margin">
              <div class="help">{{ amountOf(panel) ? `Cost ${amt(panel.cost)} + margin ${panel.marginType === 'pct' ? (Number(panel.marginValue) || 0) + '%' : 'RM ' + amt(panel.marginValue || 0)}. Shown on the statement as ${panel.kind === 'reimburse' ? '+' : '-'}${amt(amountOf(panel))}.` : 'Worked out from Cost + Margin; it can\'t be typed.' }}</div>
            </div>
            <div class="field">
              <label for="eFile">Receipt</label>
              <div class="rcpt" v-for="(fl, fi) in panel.files" :key="fl.link">
                <span class="rcpt-ico"><Icon name="clip" /></span>
                <div class="rcpt-name"><b>{{ fl.name || 'Receipt' }}</b><small>Saved in Google Drive</small></div>
                <button type="button" class="ico-btn" title="View receipt" aria-label="View receipt" @click="$refs.viewer.open({ name: fl.name || 'Receipt', url: fl.link, kind: 'expenses' })"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
                <button type="button" class="ico-btn danger" title="Remove receipt" aria-label="Remove receipt" @click="panel.files.splice(fi, 1)"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
              </div>
              <UploadFile kind="expenses" :record-id="panel.id || panel.rid" :folder-label="`${panel.date} ${panel.description || panel.type}`" :label="panel.files.length ? '＋ Add another receipt' : '⬆ Upload receipt'" @done="f => addReceipts(f)" />
              <div class="help">Receipts are saved to the company Google Drive; the PMS keeps only the link.</div>
            </div>
            <template v-if="panel.id">
              <div class="field"><label for="eReason">Reason for the change (audit log)</label>
                <textarea class="input" id="eReason" v-model="panel.reason" placeholder="e.g. Wrong amount typed, receipt says 543.40"></textarea></div>
            </template>
          </form>
          <div class="drawer-foot">
            <button class="btn" v-show="panel.id" @click="remove()" :disabled="panel.busy" style="margin-right:auto">Remove</button>
            <button class="btn" @click="close()">Cancel</button>
            <button class="btn btn-primary" type="submit" form="expForm" :disabled="panel.busy">{{ panel.busy ? 'Saving…' : 'Save line' }}</button>
          </div>
        </aside>
      </div>
    </template>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { loadProperties, loadUnits, loadExpenses, monthDoc, completedUnitIds, audit, friendlyError } from '@/lib/finance-data.js';
import { markDirty } from '@/lib/summary-data.js';
import { rm, amt, dmy, ddmm, monthName, shortMonth, monthOffset, dayOffset } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { withState } from '@/lib/states.js';
import { lastProperty, rememberProperty } from '@/lib/last-property.js';

const me = useSession();

const KINDS = { expense: 'Expense', reimburse: 'Reimburse', broughtForward: 'Brought forward' };
const TYPES = [['maintenance', 'Maintenance (repair work)'], ['sewerage', 'Sewerage (IWK)'], ['internet', 'Internet'], ['mfsf', 'Maintenance fee & sinking fund (MFSF)'],
  ['insurance', 'Fire & general insurance'], ['electricity', 'Electricity (TNB)'], ['water', 'Water'], ['ownerInvoice', 'Owner invoice (OWSS)'],
  ['procurement', 'Item bought for owner'], ['reimburse', 'Reimbursement'], ['broughtForward', 'Brought forward'], ['other', 'Other']];
let params = new URLSearchParams(location.search);

import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import MonthPicker from '@/components/MonthPicker.vue';
import UploadFile from '@/components/UploadFile.vue';
import FileViewer from '@/components/FileViewer.vue';
import MaintenancePanel from '@/components/MaintenancePanel.vue';
import { canBill } from '@/lib/maintenance.js';
const MONTH_KEY = 'wb.expenses.month';
const savedMonth = () => { try { const m = localStorage.getItem(MONTH_KEY) || ''; return /^\d{4}-\d{2}$/.test(m) ? m : ''; } catch { return ''; } };
export default {
  components: { PropertyPicker, FormField, OptionPicker, MonthPicker, UploadFile, FileViewer, MaintenancePanel },
  beforeCreate() { params = new URLSearchParams(location.search); },
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the search, filter and an open Add or Edit line popup (with its
  // receipts list) come back, for the same property and month. An edited line changed or deleted by someone else since is
  // dropped with a warning. (The Maintenance tab keeps its own, components/MaintenancePanel.vue.)
  draft: {
    name() { return `expenses:${this.propertyId}:${this.month}`; },
    label: 'the expense line',
    when() { return !!(this.search || this.filter !== 'all' || this.panelDraft()); },
    save() { return { search: this.search, filter: this.filter, panel: this.panelDraft() }; },
    stamp(d) {
      const id = d ? d.panel?.id : this.panelOpen && this.panel.id;
      if (!id) return '';
      const e = this.expenses.find(x => x.id === id);
      return e && !e.deleted ? String(e.updatedAt?.toMillis?.() || e.updatedAt?.seconds || '') : 'gone';
    },
    quiet(d) { return !d.panel; },
    ready() { return !this.loading; },
    sending() { return !!this.panel?.busy; },
    restore(d) {
      this.search = d.search || ''; this.filter = d.filter || 'all';
      const p = d.panel;
      if (!p) return;
      if (p.id) { const e = this.expenses.find(x => x.id === p.id); if (!e || !this.canEdit(e)) return; this.openEdit(e); }
      else { if (this.completed) return; this.openAdd(); }
      Object.assign(this.panel, p, { busy: false, error: '' });
    },
    discard() { this.panelOpen = false; }
  },
  data() {
    return {
      KINDS, TYPES, rm, amt, dmy, ddmm, monthName,
      properties: [], units: [], expenses: [],
      // The month picked last is kept (this browser) and in the address (18 Nov 2026)
      propertyId: params.get('property') || lastProperty(canBill(me) && params.get('tab') === 'maintenance'), month: params.get('month') || savedMonth() || monthOffset(-1),
      months: Array.from({ length: 13 }, (_, i) => monthOffset(1 - i)),
      completed: false, doneUnits: [], loading: true, error: '', okMsg: '',
      search: '', filter: 'all',
      filters: [{ key: 'all', label: 'All' }, { key: 'expense', label: 'Expenses' }, { key: 'reimburse', label: 'Reimbursements' }, { key: 'broughtForward', label: 'Brought forward' }],
      panel: {}, panelOpen: false,
      billing: canBill(me), tab: canBill(me) && params.get('tab') === 'maintenance' ? 'maintenance' : 'lines'
    };
  },
  // Remember the property for the next page (see lib/last-property.js)
  watch: {
    propertyId(v) { rememberProperty(v); },
    // The page stays open on tab changes, so it follows the address (3 Dec 2026)
    '$route.query.tab'(t) { if (this.$route.path !== '/Finance/expenses') return; const v = t === 'maintenance' ? 'maintenance' : 'lines'; if (v !== this.tab) this.setTab(v); }
  },
  async mounted() {
    try {
      this.properties = await loadProperties();
      if (!(this.propertyId === 'all' && this.tab === 'maintenance') && !this.properties.some(p => p.id === this.propertyId)) this.propertyId = lastProperty() || this.properties[0]?.id || '';
      if (!this.properties.some(p => p.id === this.propertyId) && this.propertyId !== 'all') this.propertyId = this.properties[0]?.id || '';
      if (!this.months.includes(this.month)) this.months.push(this.month);
      await this.load();
      if (params.has('add')) this.openAdd();
    } catch (e) { this.error = friendlyError(e, 'load the page'); this.loading = false; }
  },
  computed: {
    propertyOptions() { return [...this.properties.map(p => ({ value: p.id, label: p.name }))]; }
  },
  methods: {
    async load() {
      if (!this.propertyId || this.propertyId === 'all') { this.loading = false; return; }   // 'all': Maintenance tab only
      this.loading = true; this.error = '';
      try {
        const [units, expenses, m, done] = await Promise.all([loadUnits(this.propertyId), loadExpenses(this.propertyId, this.month), monthDoc(this.propertyId, this.month),
          completedUnitIds(this.propertyId, this.month)]);
        this.units = units; this.expenses = expenses; this.completed = m.status === 'completed'; this.doneUnits = [...done];
      } catch (e) { this.error = friendlyError(e, 'load expenses'); }
      this.loading = false;
    },
    propName() { return this.propertyId === 'all' ? 'All properties' : this.properties.find(p => p.id === this.propertyId)?.name || ''; },
    monthChanged() {
      try { localStorage.setItem(MONTH_KEY, this.month); } catch { /* private window */ }
      this.$router.replace({ query: { ...this.$route.query, month: this.month } });
      this.load();
    },
    prevShort() { const [y, m] = this.month.split('-').map(Number); return shortMonth(m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`); },
    // Amount is never typed: Cost + Margin (% of cost, or RM), rounded to the sen.
    amountOf(p) {
      const cost = Number(p.cost) || 0, mv = Number(p.marginValue) || 0;
      if (!(cost > 0)) return 0;
      return Math.round((p.marginType === 'pct' ? cost * (1 + mv / 100) : cost + mv) * 100) / 100;
    },
    unitCode(id) { return this.units.find(u => u.id === id)?.unitCode || id; },
    typeLabel(t) { return (TYPES.find(x => x[0] === t) || [, t])[1]; },
    live() { return this.expenses.filter(e => !e.deleted); },
    total(kind) { return this.live().filter(e => e.kind === kind).reduce((s, e) => s + Number(e.amount || 0), 0); },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.live()
        .filter(e => this.filter === 'all' || e.kind === this.filter)
        .filter(e => !q || this.unitCode(e.unitId).toLowerCase().includes(q) || (e.description || '').toLowerCase().includes(q))
        .sort((a, b) => this.unitCode(a.unitId).localeCompare(this.unitCode(b.unitId), 'en', { numeric: true }) || (a.date || '').localeCompare(b.date || ''));
    },
    // Completion is per unit: a completed unit's lines for this month are read-only, other units stay open.
    unitDone(id) { return this.doneUnits.includes(id); },
    unitOptions() {
      const closed = this.panel && this.panel.month === this.month;
      return [{ value: '', label: 'Choose a unit' }, ...this.units.map(o => { const done = closed && this.unitDone(o.id); return { value: o.id, label: o.unitCode + (done ? ' (completed)' : ''), disabled: done }; })];
    },
    // Maintenance charges (source.issueId) are changed on the Maintenance tab, so the ticket and the line stay the same
    canEdit(e) { return !this.completed && !this.unitDone(e.unitId) && !e.auto && !e.source?.issueId; },
    setTab(t) {
      this.tab = t; const q = { ...this.$route.query }; if (t === 'maintenance') q.tab = t; else delete q.tab; this.$router.replace({ query: q });
      // Expense lines need one property: back to the last one picked
      if (t === 'lines' && this.propertyId === 'all') { const one = lastProperty(); this.propertyId = this.properties.some(p => p.id === one) ? one : this.properties[0]?.id || ''; this.load(); }
    },

    // 4 Dec 2026: the open Add / Edit popup as a draft (an Add popup only once something is in it), else null
    panelDraft() {
      const p = this.panel;
      if (!this.panelOpen || !p) return null;
      if (!p.id && !(p.unitId || p.description.trim() || String(p.cost) || String(p.marginValue) || p.files.length)) return null;
      const { original, busy, error, ...rest } = p;
      return rest;
    },
    addReceipts(list) { for (const f of list) if (!this.panel.files.some(x => x.link === f.url)) this.panel.files.push({ name: f.name, link: f.url }); },
    openAdd() {
      this.okMsg = '';
      const today = dayOffset(0);
      this.panel = { id: null, rid: (globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 20), kind: 'expense', unitId: '', date: today.slice(0, 7) === this.month ? today : `${this.month}-01`, month: this.month,
        type: 'maintenance', description: '', cost: '', marginType: 'pct', marginValue: '', files: [], reason: '', busy: false, error: '' };
      this.panelOpen = true;
    },
    openEdit(e) {
      this.okMsg = '';
      this.panel = { id: e.id, original: e, kind: e.kind, unitId: e.unitId, date: e.date, month: e.month, type: e.type, description: e.description || '',
        cost: e.cost ?? e.amount, marginType: e.marginType || 'pct', marginValue: e.marginValue ?? '', files: (e.files || []).map(x => ({ name: x.name, link: x.link })), reason: '', busy: false, error: '' };
      this.panelOpen = true;
    },
    close() { if (!this.panel.busy) this.panelOpen = false; },

    async save() {
      const p = this.panel; p.error = '';
      const amount = this.amountOf(p);
      if (!p.unitId) return p.error = 'Choose the unit.';
      if (!(amount > 0)) return p.error = 'Enter the cost (above zero). Pick Reimbursement for money paid back to the owner.';
      if ((Number(p.marginValue) || 0) < 0) return p.error = 'The margin can\'t be below zero.';
      if (!p.description.trim()) return p.error = 'Add a description, e.g. the invoice number.';
      if (p.month === this.month ? this.unitDone(p.unitId) : (await completedUnitIds(this.propertyId, p.month)).has(p.unitId))
        return p.error = `${this.unitCode(p.unitId)} is completed for ${monthName(p.month)}. Pick an open month.`;
      const data = { propertyId: this.propertyId, unitId: p.unitId, date: p.date, month: p.month, kind: p.kind, type: p.type,
        description: p.description.trim(), amount,
        cost: Math.round(Number(p.cost) * 100) / 100, marginType: p.marginType, marginValue: Number(p.marginValue) || 0 };
      const keep = p.files.map(x => ({ name: x.name || 'Receipt', link: x.link, addedBy: me.name, addedAt: dayOffset(0) }));
      p.busy = true;
      try {
        const b = writeBatch(db);
        if (!p.id) {
          const ref = doc(collection(db, 'expenses'));
          b.set(ref, await withState(this.propertyId, { ...data, auto: false, sourceStatementId: null, files: keep, deleted: false,
            createdBy: me.user.uid, createdByName: me.name, createdAt: serverTimestamp() }));   // carries its property's state
          audit(b, me, { action: 'expense.create', entity: `expenses/${ref.id}`, propertyId: this.propertyId, month: p.month,
            changes: [{ field: 'amount', old: null, new: amount }] });
          markDirty(b, this.propertyId, p.month, [p.unitId]);   // that unit's month summary is worked out again
        } else {
          const o = { ...p.original, cost: p.original.cost ?? p.original.amount, marginType: p.original.marginType || 'pct', marginValue: p.original.marginValue ?? 0 };
          const changes = Object.keys(data).filter(k => String(o[k] ?? '') !== String(data[k] ?? '')).map(k => ({ field: k, old: o[k] ?? null, new: data[k] }));
          const oldLinks = (o.files || []).map(x => x.link), newLinks = keep.map(x => x.link);
          if (oldLinks.join('|') !== newLinks.join('|')) {
            // Files already saved keep who added them and when; only new ones get stamped now
            data.files = keep.map(x => (o.files || []).find(y => y.link === x.link) || x);
            changes.push({ field: 'files', old: oldLinks.join(', ') || null, new: newLinks.join(', ') || null });
          }
          if (!changes.length) { p.busy = false; this.panelOpen = false; return; }
          if (!p.reason.trim()) { p.busy = false; return p.error = 'Add a short reason. It goes in the audit log.'; }
          b.update(doc(db, 'expenses', p.id), { ...data, updatedBy: me.user.uid, updatedByName: me.name, updatedAt: serverTimestamp() });
          audit(b, me, { action: 'expense.update', entity: `expenses/${p.id}`, propertyId: this.propertyId, month: p.month, changes, reason: p.reason.trim() });
          // Both units' summaries when the line moved to another unit (or month)
          markDirty(b, this.propertyId, p.month, [p.unitId, ...(p.original.month === p.month ? [p.original.unitId] : [])]);
          if (p.original.month !== p.month) markDirty(b, p.original.propertyId || this.propertyId, p.original.month, [p.original.unitId]);
        }
        await b.commit();
        this.okMsg = `${p.id ? 'Updated' : 'Added'}: ${this.unitCode(p.unitId)}, ${p.description.trim()}, RM ${amt(amount)}` + (p.month !== this.month ? ` (on ${monthName(p.month)})` : '') + '.';
        p.busy = false; this.panelOpen = false;
        await this.load();
      } catch (e) { p.busy = false; p.error = friendlyError(e, 'save'); }
    },

    // Nothing is hard-deleted: the line is marked removed, with a reason.
    async remove() {
      const p = this.panel; p.error = '';
      if (!p.reason.trim()) return p.error = 'Type the reason for removing it first.';
      p.busy = true;
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'expenses', p.id), { deleted: true, deletedReason: p.reason.trim(), updatedBy: me.user.uid, updatedByName: me.name, updatedAt: serverTimestamp() });
        audit(b, me, { action: 'expense.remove', entity: `expenses/${p.id}`, propertyId: this.propertyId, month: p.original.month,
          changes: [{ field: 'deleted', old: false, new: true }], reason: p.reason.trim() });
        markDirty(b, p.original.propertyId || this.propertyId, p.original.month, [p.original.unitId]);
        await b.commit();
        this.okMsg = 'Line removed.';
        p.busy = false; this.panelOpen = false;
        await this.load();
      } catch (e) { p.busy = false; p.error = friendlyError(e, 'remove'); }
    }
  }
};
</script>

<style scoped>
    .unit-pick { display: block; width: 100%; }
    .unit-pick :deep(.op-btn) { width: 100%; min-height: 40px; }
    .unit-pick :deep(.op-pop) { max-width: none; width: 100%; }
    .table tr.bf td { background: color-mix(in srgb, var(--amber-soft) 45%, var(--surface)); }
    .pos-amt { color: var(--green); }
    .table tfoot td { font-weight: 600; }
    .row-end { text-align: right; white-space: nowrap; }
    .row-end > * { margin-left: 10px; vertical-align: middle; }
    .auto-chip { font-size: 11px; font-weight: 500; color: var(--accent); background: var(--accent-soft); border-radius: 6px; padding: 3px 8px; }
    .clip { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; color: var(--accent); background: var(--accent-soft); border-radius: 6px; padding: 3px 8px; }
    .clip::before { content: "\1F4CE"; font-size: 11px; }
    .margin-row { display: flex; gap: 8px; }
    .seg.mini { margin: 0; flex: none; padding: 3px; }
    .seg.mini button { height: 34px; width: 40px; }
    .input.readonly { background: var(--chip); color: var(--text); font-weight: 600; cursor: default; }
    .drawer .seg { margin-bottom: 18px; }
.rcpt { margin-bottom: 8px; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
.rcpt-ico { width: 32px; height: 32px; border-radius: 8px; background: var(--accent-soft); display: grid; place-items: center; flex: none; }
.rcpt-name { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 13px; }
.rcpt-name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rcpt-name small { color: var(--muted); }
.ico-btn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--accent); cursor: pointer; flex: none; }
.ico-btn.danger { color: var(--muted); }
@media (hover: hover) { .ico-btn:hover { background: var(--accent-soft); border-color: var(--accent); } .ico-btn.danger:hover { color: var(--danger); border-color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, transparent); } }
.file-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
/* 3 Dec 2026: phones */
@media (max-width: 600px) {
  .ex-tools { flex-wrap: nowrap; }
  .ex-tools > .input { flex: 1 1 auto; min-width: 0; max-width: none !important; }
  .ex-m-amt { flex: none; white-space: nowrap; font-size: 0.9375rem; font-variant-numeric: tabular-nums; }
  .ex-m-desc { color: var(--text); }
  .ex-m-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .table tfoot tr.ex-total2 { display: none; }   /* both totals are in the one card */
}
</style>
