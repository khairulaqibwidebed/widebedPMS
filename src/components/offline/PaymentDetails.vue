<template>
  <template v-if="view">
    <div class="modal-back" @click.self="$emit('close')" v-esc="() => { $emit('close') }">
      <div class="modal view-modal" role="dialog" aria-label="Offline payment details">
        <div class="v-head">
          <div><div class="v-title">Offline payment</div><div class="v-sub">{{ view.date }} · submitted by {{ view.submittedByName || '—' }}<template v-if="view.editedByName">{{ ` · edited by ${view.editedByName}${view.editedAt?.toDate ? ' on ' + view.editedAt.toDate().toLocaleDateString('en-GB') : ''}` }}</template></div></div>
          <div class="v-status" v-if="canEdit"><OptionPicker class="fld-pick" :model-value="view.status" :options="statusOptions(view.status)" label="Status" @update:modelValue="v => setStatus(view, v)" /></div>
          <span class="tag" v-else :class="'st-' + (view.status || '').toLowerCase()">{{ view.status }}</span>
        </div>
        <!-- 7 Dec 2026 (Khairul): why it was rejected (wrong receipt etc.); the tenant portal shows the same reason -->
        <div class="notice error" v-if="view.status === 'Rejected' && !editing"><b>Rejected{{ view.verifiedByName ? ` by ${view.verifiedByName}` : '' }}{{ view.verifiedDate ? ` on ${view.verifiedDate}` : '' }}.</b> {{ view.rejectReason || 'No reason given.' }}</div>
        <div class="notice" v-if="opsEdit(view) && !editing">This payment has no receipt. Add the missing details or the receipt, then save. It becomes Edited and Accounting is told.</div>
        <div class="v-amount"><span>Amount</span><b>RM {{ Number(view.amount || 0).toFixed(2) }}</b></div>
        <!-- 23 Nov 2026: Rental / Utilities parts and the bills paid -->
        <div class="v-parts" v-if="viewParts(view).length && !editing">
          <div class="v-part" v-for="x in viewParts(view)" :key="x.k"><span>{{ x.label }}</span><b>{{ money(x.amount) }}</b>
            <div class="v-bill" v-for="bl in x.bills || []" :key="bl.id"><span>{{ bl.name }}</span><span>{{ money(bl.amount) }}</span></div></div>
        </div>
        <div class="v-grid" v-if="!editing">
          <div class="v-item"><span>Property</span><b>{{ view.propertyName || (view.kind === 'personal' ? 'None (Personal)' : '—') }}</b></div>
          <div class="v-item"><span>Unit</span><b>{{ view.unitCode || '—' }}</b></div>
          <div class="v-item"><span>{{ view.kind === 'owner' ? 'Owner' : 'Guest / tenant' }}</span><b>{{ view.guest || '—' }}</b></div>
          <div class="v-item"><span>Payment method</span><b>{{ view.mode || '—' }}</b></div>
          <div class="v-item"><span>Bank reference</span><b>{{ view.bankRef || '—' }}</b></div>
          <div class="v-item"><span>Documents</span><b><a v-if="view.docsLink" :href="view.docsLink" target="_blank" rel="noopener">Open link</a><template v-else>None</template></b></div>
          <div class="v-item" v-if="(view.docsLinks || []).length > 1"><span>Receipts (old sheet)</span><b><template v-for="(l, i) in view.docsLinks" :key="l"><a :href="l" target="_blank" rel="noopener">{{ `Receipt ${i + 1}` }}</a>{{ i < view.docsLinks.length - 1 ? ' · ' : '' }}</template></b></div>
          <div class="v-item"><span>Verified by</span><b>{{ view.verifiedByName || '—' }}</b></div>
          <div class="v-item"><span>Verified date</span><b>{{ view.verifiedDate || '—' }}</b></div>
          <div class="v-item v-purpose" v-if="view.bookingNo"><span>Booking</span><b>{{ view.bookingNo }}{{ view.forMonth ? ` · for ${monthLabel(view.forMonth)}` : '' }}</b></div>
          <div class="v-item" v-if="view.roomType"><span>Room type (old sheet)</span><b>{{ view.roomType }}</b></div>
          <div class="v-item v-purpose"><span>Purpose</span><b>{{ view.purpose || '—' }}</b></div>
          <div class="v-item v-purpose" v-if="view.items"><span>Charges</span><b class="pre">{{ chargeText(view) }}</b></div>
          <div class="v-item" v-if="view.renovationId"><span>Renovation</span><b>{{ `${view.renovationId} · cost RM ${Number(view.renoCost || 0).toFixed(2)}` }}</b></div>
          <div class="v-item v-purpose"><span>Payment code</span><b>{{ view.remarks || '—' }}</b></div>
          <ReceiptRow v-if="view.status === 'Checked'" :rows="[view]" :open-pdf="openPdf" />
        </div>
        <div class="v-edit-grid" v-else>
          <div class="notice error" ref="edErr" v-show="formError" style="grid-column: 1 / -1">{{ formError }}</div>
          <FormField label="Payment Date" req type="date" v-model="ed.date" />
          <FormField v-if="!ed.bookingId && view.kind !== 'owner'" label="Amount (RM)" :req="view.kind !== 'personal'" type="number" min="0" step="0.01" v-model="ed.amount" />
          <OwnerCharges v-if="view.kind === 'owner'" style="grid-column: 1 / -1" :form="ed" :setup="setupFor(ed.receiptTemplate, view.sstRate)" :owner-id="view.ownerId || ''" :payment-id="view.id" />
          <div class="field"><label>Payment method</label>
            <OptionPicker class="fld-pick" v-model="ed.mode" :options="edModes" label="Payment method" /></div>
          <FormField label="Bank reference" v-model="ed.bankRef" placeholder="Reference no. on the bank slip" />
          <div class="field"><label :class="{ req: view.kind !== 'personal' }">Property</label>
            <PropertyPicker block class="fld-pick" v-model="ed.propertyId" :properties="properties" :before="[{ value: '', label: view.kind === 'personal' ? 'None' : 'Choose property' }, ...(view.kind === 'personal' ? [{ value: HQ, label: 'HQ' }] : [])]" @change="editProperty" /></div>
          <div class="field" v-if="view.kind === 'owner' && canEdit"><label>Receipt template</label>
            <OptionPicker class="fld-pick" v-model="ed.receiptTemplate" :options="templateOptions(ed.receiptTemplate)" label="Receipt template" /></div>
          <FormField v-if="view.kind === 'owner'" label="Units" v-model="ed.unitCode" placeholder="e.g. A-12-03, A-12-05" />
          <div class="field" v-else><label>Unit</label>
            <OptionPicker class="fld-pick" v-model="ed.unitCode" :disabled="!ed.propertyId || ed.propertyId === HQ" :options="[{ value: '', label: 'Choose unit' }, ...units.map(x => ({ value: x.unitCode, label: x.unitCode }))]" label="Unit" searchable /></div>
          <!-- 1 Dec 2026 (Khairul): an unlinked payment can search bookings here too (fills name, property and unit; not linked) -->
          <div class="field" v-if="view.kind === 'owner'"><label>Owner</label><input class="input readonly" :value="ed.guest" readonly tabindex="-1"></div>
          <div class="field" v-else-if="!ed.bookingId"><label class="req" for="edGuest">Guest / tenant name</label>
            <ComboInput id="edGuest" v-model="ed.guest" :options="bookingOptions" :max="80" placeholder="Search bookings or type the name" empty-text="No booking matches. What you typed is kept as it is." @pick="pickEditBooking" /></div>
          <FormField v-else label="Guest / tenant name" req v-model="ed.guest" placeholder="Full name as on IC / passport" />
          <!-- 24 Nov 2026 (Khairul): a booking's payment is edited as its lines (Rental / Utilities / Charges); bills follow the change -->
          <PaymentLines v-if="ed.bookingId && ed.u" class="wide" :lines="ed.lines" :u="ed.u" booked :month-opts="editMonthOpts" :can-edit="canEdit" :allow-add="false" />
          <FormField v-if="canEdit" label="Payment code" v-model="ed.remarks" placeholder="Add payment code" />
          <div class="field wide" v-if="view.kind !== 'owner'"><label class="req">Purpose</label><textarea class="input purpose-box" rows="3" maxlength="1000" v-model="ed.purpose"></textarea></div>
        </div>
        <DriveFiles class="v-files" kind="offline-payments" :record-id="view.groupPayId || view.id" :label="nameOf(view)" :readonly="!(canEdit || opsEdit(view))" :key="view.id" @folder="l => saveFolder(view, l)" />
<div class="hist" v-if="hist.length && showHist">
          <h4>Change history</h4>
          <ul>
            <li v-for="h in hist" :key="h.id">
              <div class="h-top"><b>{{ h.what }}</b><span class="muted">{{ h.when }} · {{ h.userName }}{{ h.role ? ' (' + h.role + ')' : '' }}</span></div>
              <div class="h-chg" v-for="(c, i) in h.changes" :key="i">{{ c.text }}</div>
            </li>
          </ul>
        </div>
        <div class="modal-foot" v-if="!editing">
          <!-- 16 Nov 2026: Directors only (Firestore rules 0.72) -->
          <button type="button" class="btn del-btn" v-if="canDelete" @click="removePayment(view)" :disabled="busy || removing">Delete</button>
          <button type="button" class="btn" @click="$emit('close')">Close</button>
          <button type="button" class="btn" v-if="hist.length" @click="showHist = !showHist">{{ showHist ? 'Hide history' : 'Change history' }}</button>
          <button type="button" class="btn btn-primary" v-if="canEdit || opsEdit(view)" @click="startEdit">{{ opsEdit(view) ? 'Add details' : 'Edit details' }}</button>
        </div>
        <div class="modal-foot" v-else>
          <button type="button" class="btn" @click="editing = false">Discard changes</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="saveEdit">{{ busy ? 'Saving…' : 'Save changes' }}</button>
        </div>
      </div>
    </div>
  </template>
</template>

<script>
// One offline payment: its details, receipt, documents, history and the edit form. Status changes and Delete go to the list page.
import { collection, doc, getDoc, getDocs, limit, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { stateFor } from '@/lib/states.js';
import { can } from '@/lib/access.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import { loadProperties, loadUnits, audit, friendlyError } from '@/lib/finance-data.js';
import ComboInput from '@/components/ComboInput.vue';
import PaymentLines from '@/components/PaymentLines.vue';
import { leaseMonths, leaseSpan, leaseKey } from '@/lib/booking-invoice.js';   // 24 Nov 2026: lease months
import { loadAllBookings, guestNames } from '@/lib/booking-search.js';
import { r2, money, blankUtil, linkBills, partsOf, billOf, newPayLine } from '@/lib/utility-bills.js';
import OwnerCharges from '@/components/receipts/OwnerCharges.vue';
import { chargeTotals, newCharge } from '@/lib/owner-charges.js';
import { methodOptions } from '@/lib/pay-methods.js';
import shared from '@/components/offline/shared.js';
import ReceiptRow from './ReceiptRow.vue';

const today = () => new Date().toISOString().slice(0, 10);
// Every month from one date's month to another's (YYYY-MM), at most 60
const monthsBetween = (a, b) => {
  if (!/^\d{4}-\d{2}/.test(a || '')) return [];
  const out = [], last = /^\d{4}-\d{2}/.test(b || '') ? b.slice(0, 7) : a.slice(0, 7);
  let [y, m] = a.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < 60; i++) { const k = `${y}-${String(m).padStart(2, '0')}`; if (k > last) break; out.push(k); if (++m > 12) { m = 1; y++; } }
  return out;
};
// 23 Nov 2026: rental (Rental tab), u (Utilities tab, lib/utility-bills.js blankUtil); amount is only typed for Unknown payments
// 1 Dec 2026 (Khairul): Personal payments at HQ: the picker's value; saved as propertyId '' and propertyName 'HQ' (not a property)
const HQ = 'hq-office';
const blank = () => ({ renoId: '', renoCost: '', renoBilled: 0, items: [newCharge()], receiptTemplate: '', ownerId: '', ownerName: '', oPropertyId: '', oUnits: [], gNew: { on: false }, gSameRent: true, gRent: '', gSameBills: true, gPeriods: {}, gSameCharge: true, gCharge: '', groupChargeNote: '', groupId: '', groupSearch: '', groupRows: [], groupMonths: [], groupLabels: {}, groupAuto: '', date: today(), amount: '', lines: [newPayLine()], u: blankUtil(), lastAuto: '', propertyId: '', unitCode: '', guest: '', purpose: '', mode: '', bankRef: '', docsLink: '', status: 'Pending', remarks: '', bookingId: '', bookingNo: '', forMonth: '', bookingMonths: [], monthNotes: {}, monthLabels: {} });

export default {
  components: { FormField, OptionPicker, PropertyPicker, DriveFiles, ComboInput, PaymentLines, OwnerCharges, ReceiptRow },
  mixins: [shared],
  props: { view: { type: Object, default: null }, methods: { type: Array, required: true }, openPdf: { type: Function, required: true }, removing: Boolean },
  emits: ['close', 'status', 'remove', 'folder'],
  data() { return { editing: false, ed: {}, hist: [], showHist: false, viewBills: {}, pendingLink: '', activeBookings: [], names: guestNames, properties: [], units: [], templates: [], defaultTpl: null, busy: false, formError: '', HQ }; },
  watch: {
    view(r) { this.reset(); this.loadHistory(r); this.loadViewBills(r); }
  },
  computed: {
    // Edit: For month list (12 months either side of the payment date, plus every month already on its lines)
    editMonthOpts() {
      // 1 Dec 2026 (Khairul): a lease booking's payment offers the lease months (Month 1 · dates ...), the same as New, plus any
      // month already saved on its lines that is not one of them; other payments keep the calendar months around the date
      const keys = this.ed.leaseKeys || [];
      if (keys.length) {
        const list = [...keys];
        (this.ed.lines || []).forEach(x => { if (x.forMonth && !list.includes(x.forMonth)) list.push(x.forMonth); });
        return [{ value: '', label: 'Choose month' }, ...list.map(m => ({ value: m, label: this.ed.leaseLabels[m] || this.monthLabel(m) }))];
      }
      const list = this.monthsAround(this.ed.date, '');
      (this.ed.lines || []).forEach(x => { if (x.forMonth && !list.includes(x.forMonth)) list.push(x.forMonth); });
      return this.monthOptions(list.sort());
    },
    // 2 Dec 2026: Directors, or the "Offline Payments · Delete payments" tick with Offline Payments Full (rules Draft 1.30)
    canDelete() { const me = useSession(); return this.isDirector || (can(me, 'offlinePayDelete.view') && can(me, 'offlinePayments.edit')); },
    edModes() { return methodOptions(this.methods, this.ed?.mode); }
  },
  methods: {
    // Booking Form payments made before the unit was saved on them: read the unit from the booking
    // What was added or changed on this payment, from the audit log (Finance and Director can read it)
    async loadHistory(r) {
      this.hist = []; this.showHist = false;
      if (!r?.id) return;
      try {
        const snap = await getDocs(query(collection(db, 'auditLog'), where('entity', '==', `offlinePayments/${r.id}`), limit(50)));
        const FIELD = { date: 'Payment date', amount: 'Amount', propertyId: 'Property', propertyName: 'Property', unitCode: 'Unit', guest: 'Guest', purpose: 'Purpose', bankRef: 'Bank reference', receiptTemplate: 'Receipt template', sst: 'SST', sstRate: 'SST rate', items: 'Charges', renovationId: 'Renovation', renoCost: 'Renovation cost', mode: 'Payment method', docsLink: 'Documents', status: 'Status', remarks: 'Payment code', rejectReason: 'Reject reason' };
        const val = v => (v === '' || v == null) ? 'blank' : (v === true ? 'yes' : String(v));
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
        if (this.view?.id !== r.id) return;
        this.hist = list.map(h => ({ id: h.id, userName: h.userName || '', role: h.role || '',
          when: h.at?.toDate ? h.at.toDate().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '',
          what: h.action === 'offlinePayment.create' ? 'Added' : 'Edited',
          changes: (h.changes || []).filter(c => h.action === 'offlinePayment.create' || c.field !== 'propertyName').map(c => ({ text: h.action === 'offlinePayment.create' ? `${FIELD[c.field] || c.field}: ${val(c.new)}` : `${FIELD[c.field] || c.field}: ${val(c.old)} → ${val(c.new)}` })) }));
      } catch { /* not allowed to read the audit log, or offline: the history stays hidden */ }
    },
    // View: the dates of the bills a payment paid
    async loadViewBills(r) {
      this.viewBills = {};
      const ids = partsOf(r || {}).bills; if (!r || !Object.keys(ids).length) return;
      const out = {};
      await Promise.all(Object.keys(ids).map(async id => { try { const sn = await getDoc(doc(db, 'utilityBills', id)); if (sn.exists()) out[id] = billOf(id, sn.data()); } catch { /* not readable: the id shows */ } }));
      if (this.view?.id === r.id) this.viewBills = out;
    },
    // An owner payment's charges for Edit; an older one is a single line from its purpose
    itemsOf(r) {
      if (r.items?.length) return r.items.map(x => ({ ...x, by: x.pct ? 'pct' : 'amt', pct: x.pct || '', sst: !!r.sst && !!x.sst }));   // saved without SST: no tick
      return [{ for: String(r.purpose || '').slice(0, 120), amount: r2((Number(r.amount) || 0) - (r.sst || 0)), note: '', by: 'amt', pct: '', sst: !!r.sst }];
    },
    saveFolder(r, link) {
      if (!link || link === r.docsLink) return;
      if (this.canEdit) this.$emit('folder', r, link);
      else this.pendingLink = link;   // Operations: saved together with their edit
    },
    async startEdit() {
      const r = this.view;
      const pp = partsOf(r);
      if (r.kind === 'owner') this.loadReceiptTemplates();
      this.ed = { renoId: r.renovationId || '', renoCost: r.renoCost || '', renoBilled: 0, items: this.itemsOf(r), receiptTemplate: r.receiptTemplate || '', date: r.date, amount: r.amount, propertyId: r.propertyId || (r.kind === 'personal' && r.propertyName === 'HQ' ? HQ : ''), unitCode: r.unitCode || '', guest: r.guest, purpose: r.purpose, mode: r.mode || '', bankRef: r.bankRef || '', remarks: r.remarks || '', forMonth: r.forMonth || pp.forMonth || '', bookingId: r.bookingId || '', bookingNo: r.bookingNo || '',
        u: null, lines: [], leaseKeys: [], leaseLabels: {} };
      this.ed.itemsStart = JSON.stringify(this.chargeState(this.ed));
      if (r.bookingId) this.loadEditLease(r.bookingId);
      // 24 Nov 2026 (Khairul): a booking's payment is edited as its lines; an older one-amount payment is one Rental line
      if (r.bookingId) this.ed.lines = Array.isArray(r.parts) && r.parts.length ? r.parts.map(x => newPayLine(x.type, x)) : [newPayLine('rental', { amount: r.amount, forMonth: r.forMonth })];
      // 23 Nov 2026: a booking's payment can pay its utility bills too; the bills it pays now start ticked
      if (r.bookingId) { const u = blankUtil(pp.bills); u.amount = pp.utilities ? pp.utilities.toFixed(2) : ''; u.touched = true; this.ed.u = u; this.loadBookingBills({ id: r.bookingId, propertyId: r.propertyId }, this.ed.u); }
      this.formError = ''; this.editing = true;   // a receipt uploaded before pressing Add details is kept
      if (!r.bookingId && !this.activeBookings.length) this.loadActiveBookings();
      try {
        if (!this.properties.length) this.properties = await loadProperties();
        this.units = this.ed.propertyId && this.ed.propertyId !== HQ ? await loadUnits(this.ed.propertyId) : [];
      } catch { this.formError = 'Could not load the property list.'; }
    },
    // 1 Dec 2026: a booking picked while editing an unlinked payment fills the name, property and unit only
    async pickEditBooking(o) {
      const b = this.activeBookings.find(x => x.id === o.key), e = this.ed; if (!b) return;
      if (b.stay === 'Cancelled' && !await askConfirm({ title: 'This booking is cancelled', message: `${b.bookingNo || b.id} was cancelled. Link this payment to it anyway?`, confirmText: 'Use this booking' })) { e.guest = ''; return; }
      e.guest = this.names[b.id] || e.guest || b.bookingNo || '';
      if (b.propertyId && e.propertyId !== b.propertyId) {
        e.propertyId = b.propertyId; this.units = [];
        try { this.units = await loadUnits(e.propertyId); } catch { this.formError = 'Could not load the units.'; }
      }
      e.unitCode = b.unitCode || b.unitId || e.unitCode;
      if (e.unitCode && !this.units.some(u => u.unitCode === e.unitCode)) this.units = [...this.units, { unitCode: e.unitCode }];
      // linked: from now it is edited as a booking payment (the amount becomes one Rental line)
      e.bookingId = b.id; e.bookingNo = b.bookingNo || b.id;
      e.lines = [newPayLine('rental', { amount: e.amount, forMonth: e.forMonth })];
      const u = blankUtil({}); u.touched = true; e.u = u; this.loadBookingBills({ id: b.id, propertyId: b.propertyId || e.propertyId }, e.u);
      this.loadEditLease(b.id);
    },
    // 1 Dec 2026: Edit's lease months for its booking (empty for a short stay or a booking that can't be found: calendar months then)
    async loadEditLease(id) {
      let b = this.activeBookings.find(x => x.id === id);
      if (!b) { try { b = (await loadAllBookings()).find(x => x.id === id); } catch { b = null; } }
      const e = this.ed; if (e.bookingId !== id || !b?.longTerm) return;
      const lease = leaseMonths(b, Number(b.monthlyRent) || 0); if (!lease.length) return;
      const keys = lease.map((_, i) => leaseKey(lease, i));
      e.leaseLabels = Object.fromEntries(lease.map((x, i) => [keys[i], `${x.label} · ${leaseSpan(x)}`]));
      e.leaseKeys = keys;
    },
    async editProperty() {
      this.ed.unitCode = ''; this.units = [];
      if (!this.ed.propertyId || this.ed.propertyId === HQ) return;
      try { this.units = await loadUnits(this.ed.propertyId); } catch { this.formError = 'Could not load the units.'; }
    },
    async saveEdit() {
      const e = this.ed, r = this.view;
      // An owner payment's amount and purpose come from its charges, only when they (or the template) were changed
      let own = null;
      if (r.kind === 'owner' && JSON.stringify(this.chargeState(e)) !== e.itemsStart) {
        own = chargeTotals(e.items, this.setupFor(e.receiptTemplate, r.sstRate), e.renoCost);
        if (own.error) { this.formError = own.error; return this.showError('edErr'); }
        e.amount = own.total; e.purpose = own.purpose;
      }
      // 23 Nov 2026: a booking's payment is Rental + Utilities; the bills it pays follow the change
      const pp = partsOf(r), withBills = !!e.bookingId && !!e.u;
      // 24 Nov 2026 (Khairul): a booking's payment is its lines (Rental / Utilities / Charges)
      const L = withBills ? this.readLines(e.lines, e.u, true) : null;
      const personal = r.kind === 'personal';   // 1 Dec 2026: Personal payments: amount and property optional
      const total = withBills ? L.total : (personal && (e.amount === '' || e.amount == null) ? 0 : r2(e.amount)), alloc = withBills ? L.alloc : [];
      this.formError = !e.date ? 'Choose the payment date.' : withBills && L.error ? L.error : personal ? (!(total >= 0) ? 'The amount cannot be negative.' : '') || (!String(e.guest).trim() ? 'Enter the name.' : '') || (!String(e.purpose).trim() ? 'Enter the purpose.' : '') : !(total > 0) ? 'Enter the amount.' : !e.propertyId ? 'Choose the property.' : !String(e.guest).trim() ? 'Enter the guest name.' : !String(e.purpose).trim() ? 'Enter the purpose.'
        : (this.canEdit && r.status === 'Checked' && !String(e.remarks || '').trim()) ? 'A Checked payment needs its payment code.' : '';
      if (this.formError) return this.showError('edErr');
      const hq = personal && e.propertyId === HQ, prop = hq ? null : this.properties.find(p => p.id === e.propertyId);
      // Personal: None clears the place, HQ saves propertyName 'HQ' with no propertyId
      const data = { date: e.date, amount: total, propertyId: hq ? '' : e.propertyId, propertyName: hq ? 'HQ' : personal ? (prop?.name || '') : (prop?.name || r.propertyName || ''), unitCode: hq ? '' : e.unitCode,
        guest: String(e.guest).trim(), purpose: String(e.purpose).trim(), mode: e.mode || '', bankRef: String(e.bankRef).trim(), ...(this.canEdit ? { remarks: String(e.remarks || '').trim() } : {}), ...(e.bookingId ? { forMonth: withBills ? L.firstMonth : (r.forMonth || '') } : {}), ...(e.bookingId && !r.bookingId ? { bookingId: e.bookingId, bookingNo: e.bookingNo } : {}) };
      const now = Object.fromEntries(alloc.map(x => [x.billId, x.amount]));
      const billsChanged = withBills && JSON.stringify(Object.entries(pp.bills).sort()) !== JSON.stringify(Object.entries(now).sort());
      if (withBills && this.needsParts(L.parts, Array.isArray(r.parts) && r.parts.length > 0)) { data.parts = L.parts; data.billIds = alloc.map(x => x.billId); }
      if (r.kind === 'owner' && (e.receiptTemplate || '') !== (r.receiptTemplate || '')) data.receiptTemplate = e.receiptTemplate || '';
      if (own) Object.assign(data, { items: own.items, sst: own.sst, sstRate: own.sst ? own.rate : 0 });
      const ops = this.opsEdit(r);
      if (ops && this.pendingLink) data.docsLink = this.pendingLink;
      const same = k => (k === 'parts' || k === 'billIds' || k === 'items' ? JSON.stringify(r[k] || []) === JSON.stringify(data[k]) : (r[k] ?? '') === data[k]);
      const changes = Object.keys(data).filter(k => !same(k)).map(k => (k === 'parts' ? { field: 'parts', old: this.partsText(r), new: this.partsText(data) }
        : k === 'billIds' ? { field: 'utilities', old: Object.entries(pp.bills).map(([id, a]) => `${id} ${a.toFixed(2)}`).join(', '), new: alloc.map(x => `${x.billId} ${x.amount.toFixed(2)}`).join(', ') }
        : k === 'items' ? { field: k, old: this.chargeText(r), new: this.chargeText(data) }
        : k === 'receiptTemplate' ? { field: k, old: this.templateName(r[k]), new: this.templateName(data[k]) }
        : { field: k, old: r[k] ?? '', new: data[k] }));
      if (!changes.length && !(own && e.renoId === 'new')) { this.editing = false; return; }
      if (own && !(await this.okOverCost(e, own))) return;
      this.busy = true;
      try {
        const me = useSession(), batch = writeBatch(db);
        if (own) {
          const reno = await this.keepRenovation(e, own, { ownerId: r.ownerId, ownerName: data.guest, propertyId: data.propertyId, propertyName: data.propertyName, unitCode: data.unitCode });
          const next = { renovationId: reno.renovationId || '', renoCost: reno.renoCost || 0 };
          if (next.renovationId !== (r.renovationId || '') || next.renoCost !== (r.renoCost || 0)) {
            Object.assign(data, next);
            changes.push({ field: 'renovationId', old: r.renovationId || '', new: next.renovationId }, { field: 'renoCost', old: r.renoCost || 0, new: next.renoCost });
          }
        }
        // Who edited and when is kept on the payment; an Operations edit of an Unknown payment turns it into Edited
        const meta = { editedByName: me.name, editedByUid: me.user.uid, editedAt: serverTimestamp(), ...(ops ? { status: 'Edited' } : {}), ...(billsChanged ? { billsAt: serverTimestamp() } : {}) };
        if (billsChanged) await linkBills(batch, r.id, pp.bills, now);
        // Moved to another property: its state follows
        const st = data.propertyId && data.propertyId !== r.propertyId ? await stateFor(data.propertyId) : '';
        batch.update(doc(db, 'offlinePayments', r.id), { ...data, ...meta, ...(st ? { state: st } : {}) });
        if (ops) changes.push({ field: 'status', old: 'Unknown', new: 'Edited' });
        audit(batch, me, { action: 'offlinePayment.update', entity: `offlinePayments/${r.id}`, propertyId: data.propertyId || null, changes });
        await batch.commit(); Object.assign(r, data, meta, { editedAt: null, billsAt: null }); this.editing = false; toast('Changes saved'); this.loadViewBills(r);
        if (ops) this.tellFinance(r, me.name);
      } catch (err) { this.formError = friendlyError(err, 'save the changes'); }
      this.busy = false;
    },
    // Edit: 12 months either side of the payment date, plus the saved month
    monthsAround(date, cur) {
      const d = /^\d{4}-\d{2}/.test(date || '') ? date : today(), y = +d.slice(0, 4), m = +d.slice(5, 7);
      const from = `${m === 12 ? y : y - 1}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`, to = `${y + 1}-${d.slice(5, 7)}`;
      const list = monthsBetween(from + '-01', to + '-01');
      return cur && !list.includes(cur) ? [cur, ...list].sort() : list;
    },
    setStatus(r, v) { this.$emit('status', r, v); },
    removePayment(r) { this.$emit('remove', r); },
    reset() { this.editing = false; this.pendingLink = ''; },
    // ---- kept by the page's draft (lib/drafts.js) ----
    draftEdit() {
      if (!(this.view && this.editing)) return null;
      const ed = JSON.parse(JSON.stringify(this.ed)); if (ed.u) delete ed.u.bills;
      return ed;
    },
    async restoreEdit(d) {
      await this.startEdit();
      const { u, ...rest } = d.ed;
      Object.assign(this.ed, rest);
      if (u && this.ed.u) Object.assign(this.ed.u, { ticks: u.ticks || {}, amount: u.amount ?? '', touched: !!u.touched, add: u.add || this.ed.u.add });
      if (rest.propertyId && rest.propertyId !== HQ) { try { this.units = await loadUnits(rest.propertyId); } catch { /* keep */ } }
    },
    discard() { this.editing = false; }
  }
};
</script>

<style scoped>
.v-parts { display: grid; gap: 0.375rem; margin: -0.25rem 0 0.75rem; }
.v-part { display: grid; grid-template-columns: 1fr auto; gap: 0.125rem 0.625rem; padding: 0.5rem 0.75rem; border: 1px solid var(--border); border-radius: 0.5rem; font-size: 0.875rem; }
.v-bill { grid-column: 1 / -1; display: flex; justify-content: space-between; font-size: 0.8125rem; color: var(--muted); padding-left: 0.625rem; }
.tag.st-edited { background: var(--blue-soft); color: var(--blue); }
.v-purpose { grid-column: 1 / -1; }
.v-purpose b { white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 600; line-height: 1.5; }
.purpose-box { min-height: 13.125rem !important;   /* 23 Nov 2026 (Khairul): fits the numbered bill lines (about 8 lines) */ resize: vertical; line-height: 1.5; padding-top: 0.625rem; }
.field label { display: block; font-size: 0.8125rem; color: var(--text-2); margin-bottom: 0.375rem; }
.tag { display: inline-block; padding: 0.125rem 0.625rem; border-radius: 6.1875rem; font-size: 0.75rem; font-weight: 500; background: var(--head); color: var(--muted); }
.tag.st-checked { background: var(--green-soft); color: var(--green); }
.tag.st-pending { background: var(--amber-soft); color: var(--amber); }
.tag.st-unknown { background: var(--chip); color: var(--text-2); }
.tag.st-rejected { background: var(--red-soft); color: var(--red); }
.tag.st-mixed { background: var(--chip); color: var(--text); }
.pre { white-space: pre-line; }
.v-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
.v-title { font-size: 1.125rem; font-weight: 600; }
.v-sub { font-size: 0.8125rem; color: var(--muted); margin-top: 0.125rem; }
.v-status { width: 9.375rem; flex: none; }
.v-head > div:first-child { flex: 1; min-width: 0; }
.v-amount { margin: 0.625rem 0; padding: 0.5rem 0.875rem; border-radius: 0.625rem; background: var(--accent-soft); display: flex; justify-content: space-between; align-items: baseline; }
.v-amount span { font-size: 0.8125rem; color: var(--muted); }
.v-amount b { font-size: 1.125rem; }
.v-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1.25rem; }
.hist { margin-top: 0.875rem; }
.hist h4 { margin: 0 0 0.375rem; font-size: 0.8125rem; }
.hist ul { list-style: none; margin: 0; padding: 0; max-height: 12.5rem; overflow-y: auto; }
.hist li { padding: 0.5rem 0.625rem; margin-bottom: 0.375rem; border: 1px solid var(--line); border-radius: 0.625rem; font-size: 0.8125rem; }
.h-top { display: flex; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
.h-chg { color: var(--muted); overflow-wrap: anywhere; }
.v-item { padding: 0.5rem 0; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
.v-item span { font-size: 0.75rem; color: var(--muted); font-weight: 500; text-transform: uppercase; letter-spacing: .03em; }
.v-item b { font-size: 0.9375rem; font-weight: 600; color: var(--text); overflow-wrap: anywhere; }
.wide { grid-column: 1 / -1; }
.v-files { margin-top: 0.875rem; }
.v-edit-grid, .v-edit { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.625rem 1.25rem; margin-top: 0.875rem; }
@media (max-width: 640px) {
  .v-grid, .v-edit, .v-edit-grid { grid-template-columns: minmax(0, 1fr); }
}
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn), .fld-pick :deep(.op-input) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.modal { max-width: 57.5rem; width: min(57.5rem, 100%); }
.modal { padding: 1.125rem 1.5rem 0; }
.modal .modal-foot { padding: 0.75rem 0 1.125rem; margin-top: 0.5rem; }
.del-btn { margin-right: auto; color: var(--danger); }
.del-btn:hover:not(:disabled) { background: var(--danger) !important; border-color: var(--danger) !important; color: #fff !important; }
.modal .field { margin-bottom: 0; }
.modal .field label { margin-bottom: 0.25rem; }
/* 19 Nov 2026: :deep so the inputs and labels inside FormField / ComboInput match the pickers (44px, 14px labels) */
.modal :deep(.input) { min-height: 2.75rem; font-size: 0.9375rem; }
.modal :deep(.field label) { font-size: 0.875rem; margin-bottom: 0.25rem; }
/* 3 Dec 2026 (Khairul): New offline payment fits a 720p screen: two columns from 1024px (details and receipts on the right),
   and Cancel / Submit stay at the bottom of the screen while a long form scrolls */
/* 7 Dec 2026 (Khairul): Single booking and Personal back to one form with Purpose and Receipts at the bottom (two columns removed) */
@media (min-width: 1024px) {
  .modal-back:has(> .new-pay) { padding-top: 1rem; }
}
</style>
