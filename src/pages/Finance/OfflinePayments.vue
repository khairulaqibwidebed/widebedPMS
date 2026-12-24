<template>
  <main class="content">
    <div class="page-head">
      <div>
        <h1>Offline Payments</h1>
        <div class="sub">Cash and bank transfers received outside the booking sites. Check each one against the bank and mark it Checked, Pending or Unknown. Unknown (no receipt) can be filled in by Operations, which makes it Edited.</div>
        <LiveStatus class="live-line" :status="liveStatus.list?.status" :last-updated="liveStatus.list?.lastUpdated" />
      </div>
      <div class="head-actions">
        <button type="button" class="btn btn-primary" v-if="canEdit || canPayUtil || canAddOwner" @click="$refs.newPay.openForm()">+ New offline payment</button>
        <button type="button" class="btn" v-if="canEdit || canMethods || canTemplates" @click="settings = true">⚙ Settings</button>
      </div>
    </div>

    <!-- 22 Dec 2026 (Khairul): the payment methods, templates and report are behind one Settings popup -->
    <div class="modal-back" v-if="settings" @click.self="settings = false" v-esc="() => { settings = false }">
      <div class="modal op-set" role="dialog" aria-label="Offline payment settings">
        <div class="op-set-head"><h2>Offline payment settings</h2><button type="button" class="op-set-x" aria-label="Close" @click="settings = false">×</button></div>
        <button type="button" class="op-set-row" v-if="canMethods" @click="settings = false; methodsOpen = true"><span><b>Payment methods</b><small>Add, remove and reorder the methods in the list</small></span><span aria-hidden="true">›</span></button>
        <button type="button" class="op-set-row" v-if="canTemplates" @click="settings = false; templatesOpen = true"><span><b>Receipt templates</b><small>Change the default, or add your own for owner payments</small></span><span aria-hidden="true">›</span></button>
        <button type="button" class="op-set-row" v-if="canEdit" @click="settings = false; $refs.report.openReport()"><span><b>Report</b><small>Make a payment report for a date range</small></span><span aria-hidden="true">›</span></button>
      </div>
    </div>
    <PayMethodsDialog v-if="methodsOpen" @close="methodsOpen = false" @saved="methods = $event" />
    <ReceiptTemplates v-if="templatesOpen" @close="templatesOpen = false" @changed="templatesChanged" />

    <section class="kpis">
      <!-- 19 Nov 2026: each card filters the list below by its status (the Status filter follows); Total shows them all -->
      <button type="button" class="card kpi kpi-link" :class="{ on: !status }" :aria-pressed="!status" @click="status = ''"><div class="label">Total submissions</div><div class="value">{{ listRows.length }}{{ hasOlder ? '+' : '' }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: status === 'Checked' }" :aria-pressed="status === 'Checked'" @click="pickStatus('Checked')"><div class="label">Checked</div><div class="value">{{ count('Checked') }}{{ hasOlder ? '+' : '' }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: status === 'Pending' }" :aria-pressed="status === 'Pending'" @click="pickStatus('Pending')"><div class="label">Pending</div><div class="value">{{ count('Pending') }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: status === 'Unknown' }" :aria-pressed="status === 'Unknown'" @click="pickStatus('Unknown')"><div class="label">Unknown</div><div class="value" :class="{ alert: count('Unknown') }">{{ count('Unknown') }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: status === 'Edited' }" :aria-pressed="status === 'Edited'" @click="pickStatus('Edited')"><div class="label">Edited</div><div class="value">{{ count('Edited') }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: status === 'Rejected' }" :aria-pressed="status === 'Rejected'" @click="pickStatus('Rejected')"><div class="label">Rejected</div><div class="value">{{ count('Rejected') }}{{ hasOlder ? '+' : '' }}</div></button>
    </section>

    <section class="card">
      <div class="filters">
        <!-- 24 Nov 2026 (Khairul): Status drop-down back (removed 20 Nov), right after Search; it and the status cards above set the same filter.
             Search fills the rest of the row. -->
        <div class="field f-search"><label>Search</label><input class="input" v-model="q" placeholder="Search by name, property, ref…"></div>
        <div class="field f-status"><label>Status</label><OptionPicker class="fld-pick" v-model="status" :options="STATUS_OPTS" label="Status" /></div>
        <div class="field f-status"><label>Type</label><OptionPicker class="fld-pick" v-model="type" :options="TYPE_OPTS" label="Type" /></div>
        <div class="field"><label>Month</label><MonthPicker v-model="month" all-label="All months" @change="pickMonth" /></div>
        <FormField label="From date" type="date" v-model="from" @input="month = ''" />
        <FormField label="To date" type="date" v-model="to" @input="month = ''" />
      </div>
      <div class="list-head">
        <p class="help">{{ loading ? 'Loading…' : `${shown.length} record${shown.length === 1 ? '' : 's'}` }}</p>
        <!-- 13 Nov 2026: table (default) or cards (one full-width card per payment, as a list); remembered on this browser -->
        <div class="seg slide layout-seg" role="radiogroup" aria-label="Show payments as" v-if="!isPhone">
          <button type="button" role="radio" :aria-checked="layout === 'table'" :class="{ on: layout === 'table' }" @click="setLayout('table')">Table</button>
          <button type="button" role="radio" :aria-checked="layout === 'cards'" :class="{ on: layout === 'cards' }" @click="setLayout('cards')">Cards</button>
        </div>
      </div>
      <LoadOlder v-if="hasOlder && q.trim()" :busy="olderBusy" :text="`${shown.length} found in what is loaded. Older payments are not searched.`" :buttons="[{ key: 1000, label: 'Search older payments' }]" @pick="loadOlder" />
      <Paged :items="shown" :size="15" keep-page v-slot="{ pageRows }" :key="q + status + type + from + to">
        <div class="pay-list" v-if="shownView === 'cards'">
          <div class="pay-card" v-for="r in pageRows" :key="r.id" role="button" tabindex="0" :aria-label="`View payment ${r.bookingNo || r.guest || ''}`"
            @click="openRow(r)" @keydown.enter.prevent="openRow(r)" @keydown.space.prevent="openRow(r)">
            <!-- 13 Nov 2026 hierarchy: who paid, then where, then what for, then the small print; amount and status on the right -->
            <div class="pc-main">
              <div class="pc-name">{{ r.guest || '—' }}</div>
              <div class="pc-place"><span>{{ [KIND_TAG[r.kind], r.propertyName, r.unitCode].filter(Boolean).join(' · ') || 'No property' }}</span></div>
              <div class="pc-meta">{{ [niceDate(r.date), r.mode, r.submittedByName || '', r.editedByName ? `Edited: ${r.editedByName}` : ''].filter(Boolean).join(' · ') }}</div>
            </div>
            <!-- 20 Nov 2026 (Khairul): what for, in the middle column (fixed width, centred); Payment code only when there is one -->
            <div class="pc-mid">
              <div class="pc-purpose clamp" :title="r.purpose"><span class="pc-k">Purpose</span>{{ r.purpose || '—' }}</div>
              <div class="pc-purpose pc-one" :title="r.remarks" v-if="r.remarks"><span class="pc-k">Payment Code</span>{{ r.remarks }}</div>
            </div>
            <div class="pc-side">
              <!-- 25 Nov 2026 (Khairul): status beside the amount so the card stays thin -->
              <div class="pc-top"><span class="tag" :class="'st-' + (r.status || '').toLowerCase()">{{ r.status }}</span><b class="pc-amt">{{ `RM ${Number(r.amount || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }}</b></div>
              <small class="who pc-parts" v-if="partsShort(r)">{{ partsShort(r) }}</small>
            </div>
            <ViewChevron label="Open payment" @click.stop="openRow(r)" />
          </div>
          <SkeletonRows v-if="loading && !pageRows.length" :cols="4" />
          <p class="muted empty" v-if="!loading && !pageRows.length">No offline payments found.</p>
        </div>
        <div class="table-wrap" v-else :style="pageRows.length ? null : { minHeight: '0' }"><table class="table op-table">
          <!-- 20 Nov 2026 (Khairul): fits a laptop screen: Unit under Property, Payment code under Purpose (only when there is one), whole row opens the payment, eye instead of View -->
          <colgroup><col style="width:112px"><col style="width:20%"><col style="width:16%"><col><col style="width:105px"><col style="width:110px"><col style="width:105px"><col style="width:40px"></colgroup>
          <thead><tr><th>Payment Date</th><th>Property · Unit</th><th>Guest</th><th>Purpose</th><th class="num">Amount (RM)</th><th>Status</th><th>Submitted by</th><th class="eye-col"></th></tr></thead>
          <tbody>
            <tr class="clickable" v-for="r in pageRows" :key="r.id" @click="openRow(r)">
              <td>{{ r.date }}</td>
              <td><div>{{ r.propertyName || (r.kind === 'personal' ? 'None' : '—') }}</div><div class="who" v-if="r.unitCode || KIND_TAG[r.kind]">{{ [r.kind === 'owner' ? 'Owner' : '', r.unitCode].filter(Boolean).join(' · ') || KIND_TAG[r.kind] }}</div></td>
              <td>{{ r.guest }}</td>
              <td class="purpose-cell"><span class="clamp" :title="r.purpose">{{ r.purpose || '—' }}</span><div class="op-code" v-if="r.remarks" :title="r.remarks"><span class="pc-k">Code</span>{{ r.remarks }}</div></td>
              <td class="num amt">{{ Number(r.amount || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}<div class="who" v-if="partsShort(r)">{{ partsShort(r) }}</div></td>
              <td><span class="tag" :class="'st-' + (r.status || '').toLowerCase()">{{ r.status }}</span><div class="who" v-if="r.editedByName">{{ `by ${r.editedByName}` }}</div></td>
              <td class="name-cell">{{ r.submittedByName || '—' }}</td>
              <td class="chev-col eye-col"><ViewChevron label="Open payment" @click.stop="openRow(r)" /></td>
            </tr>
            <SkeletonRows v-if="loading && !pageRows.length" table :cols="8" />
            <tr v-if="!loading && !pageRows.length"><td colspan="8" class="muted empty">No offline payments found.</td></tr>
          </tbody>
        </table></div>
      </Paged>
      <LoadOlder v-if="hasOlder && !q.trim()" :busy="olderBusy" :text="`Newest ${recentN} payments loaded, plus every Pending, Unknown and Edited one. Older ones are not in this list.`" :buttons="[{ key: 200, label: 'Load older' }]" @pick="loadOlder" />
    </section>

    <!-- The popups are in components/offline/ and stay mounted, so what they hold lives as long as this page -->
    <PaymentDetails ref="details" :view="view" :methods="methods" :open-pdf="openReceiptPdf" :removing="busy" @close="view = null" @status="setStatus" @remove="removePayment" @folder="(r, l) => patch(r, { docsLink: l }, 'docsLink', r.docsLink || '')" />
    <ReportDialog ref="report" />
    <GroupDetails :g-view="gView" :open-pdf="openReceiptPdf" @close="gKey = ''" @open="openMember" @status="setStatus" @folder="(r, l) => patch(r, { docsLink: l }, 'docsLink', r.docsLink || '')" />
    <NewPayment ref="newPay" :methods="methods" @done="saved" @receipt="autoReceiptFor" @reload="load" />

    <!-- 24 Nov 2026 (Khairul): picking Checked on a payment with no payment code asks for it here; code and status save together -->
    <div class="modal-back" v-if="chk" @click.self="chk.busy || (chk = null)" v-esc="() => { if (!chk.busy) chk = null }">
      <form class="modal chk-modal" role="dialog" aria-labelledby="chkTitle" @submit.prevent="confirmChecked" novalidate>
        <h2 id="chkTitle">Mark as Checked</h2>
        <p class="help">{{ `${chk.r.guest || 'This payment'} · RM ${Number(chk.r.amount || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Enter the payment code from the bank statement to mark it Checked.` }}</p>
        <div class="field"><label class="req" for="chkCode">Payment code</label>
          <input class="input" id="chkCode" ref="chkCode" v-model="chk.code" maxlength="300" autocomplete="off" placeholder="e.g. MB 30/10/26/NAME /200.00"></div>
        <div class="notice error" v-show="chk.error">{{ chk.error }}</div>
        <div class="modal-foot">
          <button type="button" class="btn" :disabled="chk.busy" @click="chk = null">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="chk.busy || !chk.code.trim()">{{ chk.busy ? 'Saving…' : 'Mark Checked' }}</button>
        </div>
      </form>
    </div>

    <!-- 7 Dec 2026 (Khairul): picking Rejected (wrong or unclear receipt, money not received) asks for the reason; it is shown to the tenant -->
    <div class="modal-back" v-if="rej" @click.self="rej.busy || (rej = null)" v-esc="() => { if (!rej.busy) rej = null }">
      <form class="modal chk-modal" role="dialog" aria-labelledby="rejTitle" @submit.prevent="confirmRejected" novalidate>
        <h2 id="rejTitle">Reject payment</h2>
        <p class="help">{{ `${rej.r.guest || 'This payment'} · RM ${Number(rej.r.amount || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. ${rejWho(rej.r)}` }}</p>
        <div class="field"><label class="req" for="rejReason">Reason</label>
          <textarea class="input" id="rejReason" ref="rejReason" rows="3" v-model="rej.reason" maxlength="500" placeholder="e.g. The receipt attached is for a different payment. Please upload the correct receipt."></textarea></div>
        <div class="notice error" v-show="rej.error">{{ rej.error }}</div>
        <div class="modal-foot">
          <button type="button" class="btn" :disabled="rej.busy" @click="rej = null">Cancel</button>
          <button type="submit" class="btn del-btn" :disabled="rej.busy || !rej.reason.trim()">{{ rej.busy ? 'Saving…' : 'Reject' }}</button>
        </div>
      </form>
    </div>
    <FileViewer ref="receiptViewer" />
  </main>
</template>

<script>
import { screenSize } from '@/lib/phone.js';
import { collection, doc, getDoc, limit, orderBy, query, where, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scopedOrBlank, sortMerged } from '@/lib/property-scope.js';
import { can } from '@/lib/access.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import Paged from '@/components/Paged.vue';
import { audit, friendlyError } from '@/lib/finance-data.js';
import MonthPicker from '@/components/MonthPicker.vue';
import { notifyUser } from '@/services/notificationService.js';
import { liveMixin } from '@/lib/use-live.js';
import { r2, blankUtil, linkBills, partsOf, billOf, newPayLine } from '@/lib/utility-bills.js';
import LiveStatus from '@/components/LiveStatus.vue';
import FileViewer from '@/components/FileViewer.vue';
import { buildReceiptPdf, autoReceipt } from '@/lib/receipt-pdf.js';   // 11 Dec 2026: receipts
import PayMethodsDialog from '@/components/PayMethodsDialog.vue';
import ReceiptTemplates from '@/components/receipts/ReceiptTemplates.vue';
import { newCharge } from '@/lib/owner-charges.js';
import { cleanMethods, loadPayMethods } from '@/lib/pay-methods.js';
import LoadOlder from '@/components/LoadOlder.vue';
import { watchMerged } from '@/lib/merged-live.js';
import shared from '@/components/offline/shared.js';
import PaymentDetails from '@/components/offline/PaymentDetails.vue';
import GroupDetails from '@/components/offline/GroupDetails.vue';
import NewPayment from '@/components/offline/NewPayment.vue';
import ReportDialog from '@/components/offline/ReportDialog.vue';

// 25 Nov 2026: OTA (paid through the booking site), as on the booking form
const STATUSES = ['Checked', 'Pending', 'Unknown', 'Edited', 'Rejected'];   // Edited is set by saving an Unknown payment, never picked; Rejected (7 Dec 2026) asks for a reason
const STATUS_OPTS = [{ value: '', label: 'All' }, ...STATUSES.map(s => ({ value: s, label: s }))];
const today = () => new Date().toISOString().slice(0, 10);
// Table or cards, remembered on this browser only (table when nothing is saved)
const LAYOUT_KEY = 'offlinePayments:layout';
const savedLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } };
// 16 Dec 2026 (Khairul): payment types: the tabs on New, the Type filter and the tag in the list
const KIND_TAG = { personal: 'Personal', owner: 'Owner' };
const PAY_TYPES = [{ key: 'single', label: 'Single booking' }, { key: 'group', label: 'Group booking' }, { key: 'owner', label: 'Owner' }, { key: 'personal', label: 'Personal' }];
const TYPE_OPTS = [{ value: '', label: 'All types' }, ...PAY_TYPES.map(t => ({ value: t.key, label: t.label }))];
const typeOf = r => (r.kind === 'owner' || r.kind === 'personal' ? r.kind : r.isGroup || r.groupPayId || r.groupId ? 'group' : 'single');
const blank = () => ({ renoId: '', renoCost: '', renoBilled: 0, items: [newCharge()], sstOn: false, receiptTemplate: '', ownerId: '', ownerName: '', oPropertyId: '', oUnits: [], gNew: { on: false }, gSameRent: true, gRent: '', gSameBills: true, gPeriods: {}, gSameCharge: true, gCharge: '', groupChargeNote: '', groupId: '', groupSearch: '', groupRows: [], groupMonths: [], groupLabels: {}, groupAuto: '', date: today(), amount: '', lines: [newPayLine()], u: blankUtil(), lastAuto: '', propertyId: '', unitCode: '', guest: '', purpose: '', mode: '', bankRef: '', docsLink: '', status: 'Pending', remarks: '', bookingId: '', bookingNo: '', forMonth: '', bookingMonths: [], monthNotes: {}, monthLabels: {} });

export default {
  components: { FormField, OptionPicker, Paged, MonthPicker, LiveStatus, FileViewer, PayMethodsDialog, ReceiptTemplates, LoadOlder, PaymentDetails, GroupDetails, NewPayment, ReportDialog },
  popups: { ok: 'done' },   // 16 Nov 2026: its messages show as corner popups (lib/page-popups.js)
  mixins: [liveMixin, shared],
  // 4 Dec 2026 (lib/drafts.js): after a reload or update these come back: the search and filters, a half-typed New payment
  // (same newId, so receipts already in Drive show again; bills are read again, not kept), and an open payment with its
  // edit form. If that payment was changed by someone else since, the draft is dropped with a warning.
  draft: {
    name: 'offline-payments', label: 'Offline payment',
    when() { const n = this.$refs.newPay; return !!(n?.open && n.newDirty()) || !!this.view || !!(this.q || this.from || this.to || this.month || this.status || this.type); },
    save() {
      const ed = this.$refs.details?.draftEdit() || null;
      return { q: this.q, from: this.from, to: this.to, month: this.month, status: this.status, type: this.type,
        newForm: this.$refs.newPay?.draftForm() || null, viewId: this.view?.id || '', editing: !!ed, ed };
    },
    stamp(d) {   // only matters while editing; a payment just being looked at simply opens as it is now
      if (!(d ? d.editing : this.view && this.$refs.details?.editing)) return '';
      const id = d ? d.viewId : this.view?.id, r = id && this.rows.find(x => x.id === id);
      return id ? (r ? `${r.id}:${r.status}:${r.editedAt?.toMillis?.() || r.updatedAt?.toMillis?.() || ''}` : 'gone') : '';
    },
    quiet(d) { return !d.newForm && !d.editing; },
    ready() { return !this.loading; },
    sending() { return this.busy || !!this.$refs.newPay?.busy || !!this.$refs.details?.busy || !!this.chk?.busy; },
    async restore(d) {
      Object.assign(this, { q: d.q || '', from: d.from || '', to: d.to || '', month: d.month || '', status: d.status || '', type: d.type || '' });
      if (d.newForm) return this.$refs.newPay.restoreForm(d);
      const r = d.viewId && this.rows.find(x => x.id === d.viewId);
      if (!r) return;
      this.openRow(r);
      if (!d.editing || !d.ed) return;
      await this.$nextTick();   // the details popup gets the payment first
      await this.$refs.details.restoreEdit(d);
    },
    discard() { this.$refs.newPay?.discard(); this.$refs.details?.discard(); this.view = null; }
  },
  data() { return { templatesOpen: false, type: '', TYPE_OPTS, KIND_TAG, recentN: 200, hasOlder: false, olderBusy: false, baseRows: [], groupRows: {}, methods: cleanMethods(), settings: false, methodsOpen: false, STATUS_OPTS, rows: [], loading: true, q: '', from: '', to: '', month: '', status: '', view: null, gKey: '', chk: null, rej: null, layout: savedLayout(), busy: false, error: '', done: '' }; },
  computed: {
    // 3 Dec 2026 (Khairul): no Table | Cards switch on phones; the saved choice is kept for bigger screens
    isPhone() { return screenSize.phone; },
    shownView() { return this.isPhone ? 'cards' : this.layout; },
    // Directors, or the "Payment methods" tick plus Offline Payments Full (rules Draft 1.74)
    canTemplates() { const me = useSession(); return me.role === 'director' || (can(me, 'receiptTpl.view') && can(me, 'offlinePayments.edit')); },
    canMethods() { const me = useSession(); return me.role === 'director' || (can(me, 'payMethods.view') && can(me, 'offlinePayments.edit')); },
    // 25 Nov 2026 (Khairul): a group booking's payment shows as ONE payment in the list. It is still saved as one record per
    // unit (each unit's booking reads its own), joined by groupPayId (older ones: same group, date and receipt folder).
    listRows() {
      const by = new Map(), out = [];
      this.rows.forEach(r => {
        const k = r.groupPayId || (r.groupId && r.docsLink ? `${r.groupId}|${r.date}|${r.docsLink}` : '');
        if (!k) { out.push(r); return; }
        if (!by.has(k)) { const g = { id: 'grp_' + k, isGroup: true, members: [] }; by.set(k, g); out.push(g); }
        by.get(k).members.push(r);
      });
      // 25 Nov 2026 (Khairul): newest created first (several property queries are merged, so sort here); payments imported
      // together share a created time, so those go by payment date, newest first
      // Imported rows were stamped with the payment date as it was in the sheet; a date fixed later (or a mistyped future year)
      // left that stamp behind, so imported rows (and any stamp in the future) go by the payment date as it is now.
      const byDate = r => Date.parse(`${r.date || '1970-01-01'}T12:00:00+08:00`) || 0, soon = Date.now() + 864e5;
      const at = r => {
        if (r.createdAt === null) return 9e15;   // just saved, not stamped yet
        const ms = r.createdAt?.toMillis?.() || (r.createdAt?.seconds ? r.createdAt.seconds * 1000 : 0);
        return r.source === 'excel-import' || ms > soon ? byDate(r) : ms;
      };
      return out.map(g => {
        if (!g.isGroup) return g;
        const m = [...g.members].sort((a, b) => String(a.unitCode || '').localeCompare(String(b.unitCode || ''))), r0 = m[0];
        if (m.length === 1) return r0;
        const st = new Set(m.map(x => x.status)), props = [...new Set(m.map(x => x.propertyName).filter(Boolean))];
        return { ...r0, id: g.id, isGroup: true, members: m, amount: r2(m.reduce((t, x) => t + (Number(x.amount) || 0), 0)),
          parts: m.flatMap(x => (Array.isArray(x.parts) && x.parts.length ? x.parts : [{ type: 'rental', amount: Number(x.amount) || 0 }])),
          propertyName: props.join(', '), unitCode: `${m.length} units: ${m.map(x => x.unitCode).filter(Boolean).join(', ')}`,
          bookingNo: m.map(x => x.bookingNo).filter(Boolean).join(', '), status: st.size === 1 ? r0.status : 'Mixed',
          remarks: [...new Set(m.map(x => x.remarks).filter(Boolean))].join(', ') };
      }).sort((x, y) => at(y) - at(x) || String(y.date || '').localeCompare(String(x.date || '')));
    },
    gView() { return this.gKey ? this.listRows.find(r => r.id === this.gKey) || null : null; },
    shown() {
      const q = this.q.trim().toLowerCase();
      return this.listRows.filter(r => (!this.status || r.status === this.status) && (!this.type || typeOf(r) === this.type) && (!this.from || r.date >= this.from) && (!this.to || r.date <= this.to)
        && (!q || [r.guest, r.propertyName, r.unitCode, r.bankRef, r.submittedByName, r.purpose, r.bookingNo].some(v => String(v || '').toLowerCase().includes(q))));
    }
  },
  // 24 Nov 2026 (Khairul): leaving with a half-typed new payment asks first (closing the popup, another page, closing the tab)
  async beforeRouteLeave() {
    if (!this.$refs.newPay?.newDirty()) return true;
    return askConfirm({ title: 'Leave this payment?', message: "What you've entered will be lost. Files already uploaded stay in Google Drive.", confirmText: 'Leave', danger: true });
  },
  async mounted() {
    loadPayMethods().then(list => { this.methods = list; });
    await this.load();
    // 23 Nov 2026: a bill's "Record payment" on the booking opens the form on Utilities with that bill ticked
    const q = this.$route?.query || {};
    if (q.record && (this.canEdit || this.canPayUtil)) { this.$refs.newPay.openForm({ bookingId: String(q.record), billId: String(q.bill || '') }); this.$router.replace({ query: {} }); }
  },
  methods: {
    // A status card: show only that status; clicking the card that is already on shows them all again
    pickStatus(s) { this.status = this.status === s ? '' : s; },
    count(s) { return this.listRows.filter(r => r.status === s).length; },
    setLayout(v) { this.layout = v; try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* not remembered */ } },
    openRow(r) { if (r.isGroup) { this.gKey = r.id; return; } this.view = r; this.$refs.details?.reset(); },
    // 23 Nov 2026: the Rental · Utilities split only when a payment has both
    // 24 Nov 2026: the split by type under the amount (a payment with several lines, or a Charges payment)
    partsShort(r) {
      if (!Array.isArray(r.parts) || !r.parts.length) return '';
      const p = partsOf(r), list = [['Rental', p.rental], ['Utilities', p.utilities], ['Charges', p.charges]].filter(([, v]) => v > 0);
      return r.parts.length > 1 || p.charges > 0 ? list.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ') : '';
    },
    openReceiptPdf(v) {
      return buildReceiptPdf(v).then(bytes => this.$refs.receiptViewer.openLocal(new Blob([bytes], { type: 'application/pdf' }), `Receipt ${v.no} (${v.guest || 'payment'}).pdf`));
    },
    // 15 Dec 2026 (Khairul): Checked makes the receipt by itself (lib/receipt-pdf.js autoReceipt). Runs after the save; if it
    // fails the payment stays Checked and "Make receipt" in its popup still works.
    async autoReceiptFor(ids) {
      try {
        const r = await autoReceipt(useSession(), ids);
        if (!r) return;
        toast(`Receipt ${r.printed} made`);
        const open = this.view ? [this.view] : this.gView ? this.gView.members : [];
        if (open.length && open.every(x => ids.includes(x.id))) open.forEach(x => { x.receiptNo = r.no; });   // the receipt tile reloads itself
      } catch (e) { toast.error(`The payment is Checked, but its receipt was not made (${friendlyError(e, 'make the receipt')}). Open it and press Make receipt.`); }
    },
    // Live (6 Nov 2026): new payments and status changes show without a refresh. 22 Dec 2026 (Firestore reads): the newest
    // recentN, plus every Pending, Unknown and Edited one however old; "Load older" raises recentN.
    // Calling it again does nothing while the listener runs.
    load() {
      if (this.liveStops.list) return;
      // Only my properties' payments, plus Unknown ones not given a property yet (lib/property-scope.js)
      const col = collection(db, 'offlinePayments'), n = this.recentN;
      this.liveUse('list', watchMerged([
        [scopedOrBlank(query(col, orderBy('createdAt', 'desc'), limit(n))), { order: ['createdAt', 'desc'], limit: n }],
        ...['Pending', 'Unknown', 'Edited'].map(x => [scopedOrBlank(query(col, where('status', '==', x)))])
      ], (rows, parts) => {
        this.baseRows = rows; this.hasOlder = parts[0].length >= n; this.olderBusy = false; this.loading = false;
        if (this.hasOlder) this.wholeGroups(rows, parts[0]);
        this.mergeRows();
      }, e => { this.error = e.friendly || friendlyError(e, 'load the offline payments'); this.loading = false; this.olderBusy = false; }, id => doc(db, 'offlinePayments', id)));
    },
    // A group paid together is one row with a total, so a group reaching past what is loaded is read whole
    wholeGroups(rows, recent) {
      const ms = r => r.createdAt?.toMillis?.() ?? Date.now(), oldest = Math.min(...recent.map(ms));
      for (const r of rows) {
        const field = r.groupPayId ? 'groupPayId' : r.groupId && r.docsLink ? 'groupId' : '';
        const key = field && `grp_${r[field]}`;
        if (!key || ms(r) > oldest || this.liveStops[key]) continue;
        this.live(key, scopedOrBlank(query(collection(db, 'offlinePayments'), where(field, '==', r[field]))), found => { this.groupRows[key] = found; this.mergeRows(); });
      }
    },
    mergeRows() {
      const all = new Map([...this.baseRows, ...Object.values(this.groupRows).flat()].map(r => [r.id, r]));
      this.rows = sortMerged([...all.values()], ['createdAt', 'desc']);
      this.fillUnits();
    },
    loadOlder(more) {
      this.recentN += Number(more); this.olderBusy = true;
      this.stopLive('list'); this.load();
    },
    async fillUnits() {
      // Each booking is read once and kept (the live list calls this on every change)
      const found = this.bookingUnits || (this.bookingUnits = {});
      const ids = [...new Set(this.rows.filter(r => !r.unitCode && r.bookingId && !(r.bookingId in found)).map(r => r.bookingId))];
      await Promise.all(ids.map(async id => { try { const b = await getDoc(doc(db, 'offlineBookings', id)); found[id] = b.exists() ? (b.data().unitCode || b.data().unitId || '') : ''; } catch { /* leave blank */ } }));
      if (!this.rows.some(r => !r.unitCode && found[r.bookingId])) return;
      this.rows = this.rows.map(r => (!r.unitCode && found[r.bookingId]) ? { ...r, unitCode: found[r.bookingId] } : r);
    },
    pickMonth() {
      if (!this.month) { this.from = ''; this.to = ''; return; }
      const [y, m] = this.month.split('-').map(Number);
      this.from = `${this.month}-01`; this.to = `${this.month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    },
    // Directors, or staff with the Delete payments tick: delete a payment for good. The audit line keeps what it was.
    async removePayment(r) {
      const what = `RM ${(+r.amount || 0).toFixed(2)} on ${r.date || 'no date'}${r.guest ? ` from ${r.guest}` : ''}${r.unitCode ? ` (${r.unitCode})` : ''}`;
      const ok = await askConfirm({ title: 'Delete this payment?', danger: true, confirmText: 'Delete payment',
        message: `${what} will be removed for good.${r.bookingId ? ` It is linked to booking ${r.bookingNo || r.bookingId}, so that booking will show less paid.` : ''}${(r.billIds || []).length ? ' The utility bills it paid go back to Unpaid or Partly paid.' : ''} Uploaded files stay in Google Drive. This cannot be undone.` });
      if (!ok) return;
      this.busy = true; this.error = '';
      try {
        const me = useSession(), batch = writeBatch(db);
        // 23 Nov 2026: the bills it paid go back to Unpaid / Partly paid in the same batch
        const was = partsOf(r).bills;
        if (Object.keys(was).length) await linkBills(batch, r.id, was, {});
        batch.delete(doc(db, 'offlinePayments', r.id));
        const keep = ['date', 'amount', 'propertyName', 'unitCode', 'guest', 'purpose', 'mode', 'bankRef', 'status', 'bookingNo', 'remarks'];
        audit(batch, me, { action: 'offlinePayment.delete', entity: `offlinePayments/${r.id}`, propertyId: r.propertyId || null, reason: `Deleted: ${what}`,
          changes: keep.filter(k => r[k] !== undefined && r[k] !== '' && r[k] !== null).map(k => ({ field: k, old: r[k], new: null })) });
        await batch.commit();
        this.rows = this.rows.filter(x => x.id !== r.id); this.view = null; toast('Payment deleted');
      } catch (e) { this.view = null; this.error = e.code === 'permission-denied' ? 'Deleting was refused. You need the Offline Payments · Delete payments access (Firestore rules Draft 1.30 must be published).' : friendlyError(e, 'delete the payment'); window.scrollTo(0, 0); }
      this.busy = false;
    },
    async patch(r, data, field, was, more = []) {
      this.error = ''; this.done = '';
      const me = useSession();
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'offlinePayments', r.id), data);
        audit(batch, me, { action: 'offlinePayment.update', entity: `offlinePayments/${r.id}`, propertyId: r.propertyId || null, changes: [{ field, old: was, new: data[field] }, ...more] });
        await batch.commit(); Object.assign(r, data); toast('Changes saved');
      } catch (e) { this.error = friendlyError(e, 'save the change'); }
    },
    async setStatus(r, v) {
      if (v === r.status) return;
      // 24 Nov 2026 (Khairul): a payment can't be Checked without its payment code; a small popup asks for it (confirmChecked)
      if (v === 'Checked' && !String(r.remarks || '').trim()) {
        this.chk = { r, code: '', error: '', busy: false };
        this.$nextTick(() => this.$refs.chkCode?.focus());
        return;
      }
      if (v === 'Rejected') {
        this.rej = { r, reason: '', error: '', busy: false };
        this.$nextTick(() => this.$refs.rejReason?.focus());
        return;
      }
      await this.applyStatus(r, v);
    },
    // 7 Dec 2026 (Khairul): reject a payment (wrong receipt etc.) with a reason. A tenant portal utility payment then frees its bills
    // (OwnerPortal api/_bills.js only holds Pending / Unknown / Edited), and the tenant sees the reason under Bills and can pay again.
    rejWho(r) {
      const m = r.isGroup ? r.members?.[0] : r;
      if (Array.isArray(m?.tenantBills) && m.tenantBills.length) return 'The tenant sees this reason under Bills on the tenant portal, and the bills can be paid again.';
      if (Array.isArray(m?.tenantRent) && m.tenantRent.length) return 'The tenant sees this reason on the rent month under Bills on the tenant portal, and can pay again.';   // 15 Dec 2026
      if (m?.kind === 'cleaning') return 'The tenant sees this reason on their cleaning request and can pay again by QR.';
      return 'The person who submitted it is told the reason.';
    },
    async confirmRejected() {
      const c = this.rej, reason = c.reason.trim();
      if (!reason) return this.$refs.rejReason?.focus();
      c.busy = true; c.error = '';
      const ok = await this.applyStatus(c.r, 'Rejected', { rejectReason: reason }, [{ field: 'rejectReason', old: c.r.rejectReason || '', new: reason }]);
      if (ok) this.rej = null; else { c.busy = false; c.error = this.error || 'Could not save. Try again.'; }
    },
    tellRejected(r, me) {
      const uid = r.createdBy;
      if (!uid || uid === me.user.uid) return;
      notifyUser({ recipientUid: uid, type: 'payment', refId: r.id, link: '/Finance/offline-payments', title: 'Offline payment rejected',
        message: `${me.name} rejected the RM ${Number(r.amount || 0).toFixed(2)} payment from ${r.guest || 'a guest'}${r.unitCode ? ' (' + r.unitCode + ')' : ''}: ${r.rejectReason || ''}`.slice(0, 600) })
        .catch(e => console.error('Notification failed', e));
    },
    async confirmChecked() {
      const c = this.chk, code = c.code.trim();
      if (!code) return this.$refs.chkCode?.focus();   // the button is off until a code is typed (Enter on an empty box does nothing)
      c.busy = true; c.error = '';
      const ok = await this.applyStatus(c.r, 'Checked', { remarks: code }, [{ field: 'remarks', old: c.r.remarks || '', new: code }]);
      if (ok) this.chk = null; else { c.busy = false; c.error = this.error || 'Could not save. Try again.'; }
    },
    // Saves a status change (plus any extra fields, e.g. the payment code) and sends the usual notifications. true when saved.
    async applyStatus(r, v, extra = {}, more = [], inGroup = false) {
      if (r.isGroup) {
        let ok = true; for (const x of r.members) if ((x.status !== v || extra.remarks || extra.rejectReason) && !(v === 'Rejected' && x.status === 'Checked')) ok = (await this.applyStatus(x, v, extra, more, true)) && ok;
        if (v === 'Checked' && r.members.every(x => x.status === 'Checked')) this.autoReceiptFor(r.members.map(x => x.id));   // 15 Dec 2026: one for the group
        return ok;
      }
      const me = useSession();
      const data = { ...(v !== 'Rejected' && r.rejectReason ? { rejectReason: '' } : {}), ...extra, status: v, verifiedByName: v === 'Pending' ? '' : me.name, verifiedDate: v === 'Pending' ? '' : today() };
      if (v === 'Checked' && this.tenantBillsWaiting(r)) await this.checkTenantBills(r, data, more);
      else await this.patch(r, data, 'status', r.status, more);
      if (r.status !== v) return false;   // not saved (the error is shown)
      if (v === 'Unknown') this.tellOperations(r);
      if (v === 'Checked') this.tellFiller(r, me);
      if (v === 'Rejected') this.tellRejected(r, me);
      if (v === 'Checked' && !inGroup) this.autoReceiptFor([r.id]);   // 15 Dec 2026
      return true;
    },
    // 7 Dec 2026 (Khairul): a tenant's utility bill payment from the tenant portal (OwnerPortal api/_bills.js) comes in Pending
    // with tenantBills [{ billId, amount }] and an empty Utilities part, so the bills stay Unpaid. Checked links it to those bills
    // in the same save (each capped at what the bill still has left, read fresh), and the bills turn Paid or Partly paid.
    // After that it is an ordinary payment that pays bills (edit or delete it as usual).
    tenantBillsWaiting(r) { return Array.isArray(r.tenantBills) && r.tenantBills.length > 0 && !(r.billIds || []).length; },
    async checkTenantBills(r, data, more = []) {
      this.error = ''; this.done = '';
      const me = useSession();
      try {
        const now = {};
        for (const x of r.tenantBills) {
          const s = await getDoc(doc(db, 'utilityBills', String(x.billId || '')));
          if (!s.exists()) continue;   // removed since: that part stays in the payment, not on a bill
          const b = billOf(s.id, s.data()), a = r2(Math.min(r2(x.amount), b.left));
          if (a > 0) now[b.id] = r2((now[b.id] || 0) + a);
        }
        const bills = Object.entries(now).map(([billId, amount]) => ({ billId, amount }));
        // 15 Dec 2026: a portal payment may also pay rent months (Rental lines with forMonth) in the same transfer: those lines are
        // kept as they are and only the Utilities part gets its bills. A utilities-only payment works as before.
        const was = Array.isArray(r.parts) ? r.parts : [], others = was.filter(p => p?.type !== 'utilities');
        const uAmt = others.length ? r2(was.filter(p => p?.type === 'utilities').reduce((t, p) => t + (Number(p.amount) || 0), 0)) : r2(r.amount);
        const upd = { ...data, parts: [...others, { type: 'utilities', amount: uAmt, bills }], billIds: bills.map(x => x.billId), billsAt: serverTimestamp() };
        const batch = writeBatch(db);
        if (bills.length) await linkBills(batch, r.id, {}, now);
        batch.update(doc(db, 'offlinePayments', r.id), upd);
        audit(batch, me, { action: 'offlinePayment.update', entity: `offlinePayments/${r.id}`, propertyId: r.propertyId || null,
          changes: [{ field: 'status', old: r.status, new: data.status }, { field: 'utilities', old: '', new: bills.map(x => `${x.billId} ${x.amount.toFixed(2)}`).join(', ') }, ...more] });
        await batch.commit();
        Object.assign(r, upd, { billsAt: Timestamp.now() });
        toast(bills.length ? `Checked. Linked to ${bills.length === 1 ? 'its utility bill' : bills.length + ' utility bills'}.` : 'Checked. The bills were already paid or removed, so none were changed.');
      } catch (e) { this.error = friendlyError(e, 'check the payment'); }
    },
    // Checked: the person who filled in an Unknown payment (Operations) hears that Finance checked it (3 Nov 2026)
    tellFiller(r, me) {
      const uid = r.editedByUid;
      if (!uid || uid === me.user.uid) return;
      notifyUser({ recipientUid: uid, type: 'payment', refId: r.id, link: '/Finance/offline-payments', title: 'Offline payment checked',
        message: `${me.name} checked the RM ${Number(r.amount || 0).toFixed(2)} payment from ${r.guest || 'a guest'}${r.unitCode ? ' (' + r.unitCode + ')' : ''} you filled in.` })
        .catch(e => console.error('Notification failed', e));
    },
    setRemarks(r, v) { if (v !== (r.remarks || '')) this.patch(r, { remarks: v.trim() }, 'remarks', r.remarks || ''); },
    // From the New payment popup
    saved(msg) { this.done = msg; },
    openMember(m) { this.gKey = ''; this.openRow(m); },
    templatesChanged() { this.$refs.newPay?.loadReceiptTemplates(); this.$refs.details?.loadReceiptTemplates(); }
  }
};
</script>

<style scoped>
.head-actions { display: flex; gap: 0.5rem; flex: none; margin-left: auto; }
/* .modal.op-set: the page's wider .modal rules further down would win over a single class */
.modal.op-set { max-width: 24rem; width: calc(100% - 2rem); padding: 1.25rem 1.25rem 1.5rem; }
.op-set-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.op-set-head h2 { margin: 0; }
.op-set-x { border: 0; background: transparent; font-size: 1.625rem; line-height: 1; color: var(--muted); cursor: pointer; min-width: 2.25rem; min-height: 2.25rem; }
.op-set-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; text-align: left; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 12px; padding: 14px; min-height: 5.25rem; margin-top: 10px; font: inherit; cursor: pointer; }
.op-set-row b { display: block; font-weight: 600; }
.op-set-row small { color: var(--muted); font-size: 0.8125rem; }
.op-set-row:hover, .op-set-row:focus-visible { border-color: var(--accent); background: var(--accent-soft); outline: none; }
.page-head > div:first-child { flex: 1 1 320px; min-width: 0; }
.live-line { margin-top: 0.375rem; }
.kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.75rem; }
.kpis .kpi { padding: 0.75rem 0.875rem; }
.kpis .kpi .label { font-size: 0.75rem; }
.kpis .kpi .value { font-size: 1.375rem; margin-top: 0.125rem; }
@media (max-width: 800px) {
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .head-actions { flex-wrap: wrap; flex: 1 1 100%; margin-left: 0; min-width: 0; }
}
/* Phones: the buttons share the width and wrap; + New offline payment takes its own full line (24 Nov 2026) */
@media (max-width: 600px) {
  .head-actions .btn { flex: 1 1 auto; }
  .head-actions .btn-primary { flex-basis: 100%; }
}
/* Phone cards: property and unit, purpose and payment code wrap onto more lines instead of being cut short with "…" */
@media (max-width: 600px) {
  .op-table td { flex-wrap: wrap; row-gap: 0.125rem; }
  .op-table td > div, .op-table td .clamp, .op-table td .op-code { white-space: normal; overflow: visible; text-overflow: clip; max-width: 100%; }
  .op-table td > div, .op-table td .op-code { flex: 0 1 auto; margin-left: auto; text-align: right; }
  .op-table td .clamp { -webkit-line-clamp: unset; line-clamp: unset; display: inline; }
}
.who { font-size: 0.6875rem; color: var(--muted); margin-top: 0.125rem; }
.tag.st-edited { background: var(--blue-soft); color: var(--blue); }
.clamp { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.4; }
.page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap; }
.filters { display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: flex-end; margin-bottom: 0.5rem; }
.filters .f-status { width: 10rem; }   /* wide enough for "Unknown" / "Edited" in its list (24 Nov 2026) */
.filters .f-search { flex: 1; min-width: 13.75rem; }   /* fills the rest of the row */
.field label { display: block; font-size: 0.8125rem; color: var(--text-2); margin-bottom: 0.375rem; }
/* 20 Nov 2026 (Khairul): fixed column widths so the table fits a laptop screen with no sideways scroll; long text ends in … */
.op-table { table-layout: fixed; width: 100%; }
/* Half screen and narrower (24 Nov 2026): the fixed columns need about 860px, else Purpose shrinks to nothing; scroll sideways in the box instead */
@media (min-width: 601px) and (max-width: 1024px) {
  .op-table { min-width: 860px; }
}
.op-table td, .op-table th { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-left: 0.625rem; padding-right: 0.625rem; }
.op-table td > div { overflow: hidden; text-overflow: ellipsis; }
.op-table td.purpose-cell { white-space: normal; }
.op-table td:first-child, .op-table th:first-child { padding-left: 1rem; }
.op-table .num { text-align: right; }
.op-table .amt { font-variant-numeric: tabular-nums; }
.op-table .eye-col { padding-left: 0; padding-right: 0.5rem; }
/* 20 Nov 2026 (Khairul): payment code readable: normal-size dark text on a light chip, one line, full text on hover */
.op-code { display: block; width: fit-content; max-width: 100%; margin-top: 0.25rem; padding: 0.125rem 0.375rem; border-radius: 0.25rem; background: var(--chip); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.75rem; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.op-code .pc-k { font-family: inherit; font-size: 0.625rem; margin-right: 0.375rem; }
.op-table .empty { text-align: center; padding: 1.75rem 1rem; }
.op-table td :deep(.op-btn) { min-width: 6.875rem; }
.tag { display: inline-block; padding: 0.125rem 0.625rem; border-radius: 6.1875rem; font-size: 0.75rem; font-weight: 500; background: var(--head); color: var(--muted); }
.tag.st-checked { background: var(--green-soft); color: var(--green); }
.tag.st-pending { background: var(--amber-soft); color: var(--amber); }
.tag.st-unknown { background: var(--chip); color: var(--text-2); }
.tag.st-rejected { background: var(--red-soft); color: var(--red); }
.tag.st-mixed { background: var(--chip); color: var(--text); }
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn), .fld-pick :deep(.op-input) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.table-wrap { min-height: 16.25rem; }
.list-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.5rem; }
.list-head .help { margin: 0; }
.layout-seg { margin: 0; width: 11.25rem; }
.pay-list { display: flex; flex-direction: column; gap: 0.625rem; }
/* 20 Nov 2026 (Khairul): same layout as Offline bookings cards: who | what for (fixed, centred) | amount | eye */
/* 23 Nov 2026 (Khairul): fixed amount and eye columns so the middle (Purpose) starts on the same line on every card */
.pay-card { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) 14.375rem 2rem; align-items: center; gap: 1.25rem;
  border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.875rem 1.125rem; cursor: pointer; background: var(--surface); transition: border-color var(--fast), box-shadow var(--fast); }
.pay-card:hover, .pay-card:focus-visible { border-color: color-mix(in srgb, var(--accent) 45%, transparent); box-shadow: 0 4px 14px rgba(0, 0, 0, .07); outline: none; }
/* Level 1: guest and amount. Level 2: booking and place. Level 3: purpose. Level 4: date, method, who. */
.pc-main { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.pc-name { font-size: 1rem; font-weight: 700; color: var(--text); line-height: 1.3; }
.pc-place { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; font-size: 0.8125rem; font-weight: 500; color: var(--text-2); }
.pc-purpose { font-size: 0.8125rem; color: var(--text); }
.pc-one { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }   /* long bank refs stay on one line; full text on hover */
.pc-mid { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.pc-k { font-size: 0.6875rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin-right: 0.375rem; }
.pc-meta { font-size: 0.75rem; color: var(--muted); margin-top: 0.125rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pc-side { display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; }
.pc-top { display: flex; align-items: center; gap: 0.5rem; }
.pc-parts { text-align: right; line-height: 1.35; }
.pc-amt { font-size: 1.125rem; font-weight: 700; color: var(--text); white-space: nowrap; font-variant-numeric: tabular-nums; }
/* 25 Nov 2026 (Khairul): chevron instead of the eye; theme colour + 2px nudge when the card is hovered or focused */
.pay-card .view-chev { justify-self: end; }
.pay-card:hover .view-chev, .pay-card:focus-visible .view-chev { color: var(--theme-color, var(--brand)); transform: translateX(2px); }
.pay-list .empty { text-align: center; padding: 1.75rem 1rem; }
@media (max-width: 640px) {
  .pay-card { grid-template-columns: minmax(0, 1fr) auto; gap: 0.75rem; }
  .pc-main, .pc-mid { grid-column: 1; }
  .pc-side { grid-column: 2; grid-row: 1 / span 2; }
  .pay-card .view-chev { grid-column: 1 / -1; justify-self: start; }
}
/* 3 Dec 2026: phone card: who and the arrow on top, then purpose, then amount and status on their own full line */
@media (max-width: 600px) {
  .pay-card { grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; padding: 0.75rem 0.875rem; }
  .pay-card .pc-main { grid-column: 1; grid-row: 1; }
  .pay-card .view-chev { grid-column: 2; grid-row: 1; justify-self: end; align-self: center; }
  .pay-card .pc-mid { grid-column: 1 / -1; align-items: stretch; text-align: left; }
  .pay-card .pc-purpose { text-align: left; }
  .pay-card .pc-meta { white-space: normal; }
  .pay-card .pc-side { grid-column: 1 / -1; grid-row: auto; align-items: stretch; }
  .pay-card .pc-top { flex-direction: row-reverse; justify-content: space-between; }
  .pay-card .pc-parts { text-align: left; }
}
.modal { max-width: 57.5rem; width: min(57.5rem, 100%); }
.modal { padding: 1.125rem 1.5rem 0; }
.modal .modal-foot { padding: 0.75rem 0 1.125rem; margin-top: 0.5rem; }
.chk-modal { max-width: 27.5rem; }
.chk-modal h2 { margin-bottom: 0.375rem; }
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
