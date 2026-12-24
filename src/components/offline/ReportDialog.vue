<template>
  <template v-if="rep">
    <div class="modal-back" @click.self="rep = null" v-esc="() => { rep = null }">
      <div class="modal rep-modal" role="dialog" aria-label="Offline payments report">
        <div class="card-head"><h2 style="margin:0">Offline payments report</h2></div>
        <p class="help">A summary by property and every payment in the period, as Excel or CSV.</p>
        <div class="notice error" v-show="rep.error">{{ rep.error }}</div>
        <div class="grid">
          <div class="field"><label>Report</label>
            <OptionPicker class="fld-pick" v-model="rep.type" :options="[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }, { value: 'custom', label: 'Custom dates' }]" label="Report type" /></div>
          <div class="field"><label>Property</label>
            <PropertyPicker block class="fld-pick" v-model="rep.propertyId" :properties="properties" :before="[{ value: '', label: 'All properties' }]" /></div>
          <div class="field" v-if="rep.type === 'monthly'"><label>Month</label><MonthPicker v-model="rep.month" /></div>
          <div class="field" v-if="rep.type === 'yearly'"><label>Year</label>
            <OptionPicker class="fld-pick" v-model="rep.year" :options="yearOptions" label="Year" /></div>
          <template v-if="rep.type === 'custom'">
            <!-- 8 Dec 2026 (Khairul): the app's own calendar (with month and year jump) instead of the browser's date box -->
            <BookedDateField id="repFrom" label="From date" plain v-model="rep.from" :near="rep.to" />
            <BookedDateField id="repTo" label="To date" plain v-model="rep.to" :near="rep.from" />
          </template>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="rep = null">Close</button>
          <button type="button" class="btn" :disabled="rep.busy" @click="runReport('csv')">Download CSV</button>
          <button type="button" class="btn btn-primary" :disabled="rep.busy" @click="runReport('xlsx')">{{ rep.busy ? 'Preparing…' : 'Download Excel' }}</button>
        </div>
      </div>
    </div>
  </template>
</template>

<script>
// The offline payments report (Settings > Report): monthly, yearly or custom dates, as Excel or CSV
import { collection, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scopedOrBlank, getScoped } from '@/lib/property-scope.js';
import { toast } from '@/lib/toast.js';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import { loadProperties, friendlyError, loadXlsxLib, download, toCSV } from '@/lib/finance-data.js';
import MonthPicker from '@/components/MonthPicker.vue';
import BookedDateField from '@/components/BookedDateField.vue';
import { monthOffset } from '@/lib/format.js';
import { money, partsOf } from '@/lib/utility-bills.js';

// 25 Nov 2026: OTA (paid through the booking site), as on the booking form
const STATUSES = ['Checked', 'Pending', 'Unknown', 'Edited', 'Rejected'];   // Edited is set by saving an Unknown payment, never picked; Rejected (7 Dec 2026) asks for a reason

export default {
  components: { OptionPicker, PropertyPicker, MonthPicker, BookedDateField },
  data() { return { rep: null, properties: [] }; },
  computed: {
    yearOptions() { const y = new Date().getFullYear(); return Array.from({ length: 5 }, (_, i) => ({ value: String(y - i), label: String(y - i) })); }
  },
  methods: {
    // ---- report: monthly, yearly or custom dates; all properties or one ----
    async openReport() {
      const d = new Date();
      this.rep = { type: 'monthly', month: monthOffset(0), year: String(d.getFullYear()), from: '', to: '', propertyId: '', busy: false, error: '' };
      if (!this.properties.length) { try { this.properties = await loadProperties(); } catch { this.rep.error = 'Could not load the property list.'; } }
    },
    async runReport(kind) {
      const R = this.rep; R.error = '';
      let from, to, label;
      if (R.type === 'monthly') { const [y, m] = R.month.split('-').map(Number); from = `${R.month}-01`; to = `${R.month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; label = R.month; }
      else if (R.type === 'yearly') { from = `${R.year}-01-01`; to = `${R.year}-12-31`; label = R.year; }
      else { from = R.from; to = R.to; label = `${from}_to_${to}`; if (!from || !to) { R.error = 'Choose both dates.'; return; } if (to < from) { R.error = 'The end date is before the start date.'; return; } }
      R.busy = true;
      try {
        const snap = await getScoped(scopedOrBlank(query(collection(db, 'offlinePayments'), where('date', '>=', from), where('date', '<=', to), orderBy('date'))), { order: ['date', 'asc'] });
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => !R.propertyId || r.propertyId === R.propertyId)
          .sort((a, b) => String(a.propertyName || '').localeCompare(String(b.propertyName || '')) || String(a.date).localeCompare(String(b.date)));
        if (!list.length) { R.error = 'No offline payments in that period.'; R.busy = false; return; }
        const propName = R.propertyId ? (this.properties.find(p => p.id === R.propertyId)?.name || 'Property') : 'All properties';
        const money = n => Math.round((Number(n) || 0) * 100) / 100;
        const group = (keyOf) => { const m = new Map(); for (const r of list) { const k = keyOf(r), g = m.get(k) || { n: 0, total: 0 }; g.n++; g.total += money(r.amount); STATUSES.forEach(s => { g[s] = (g[s] || 0) + (r.status === s ? money(r.amount) : 0); }); m.set(k, g); } return m; };
        const rowsOf = m => [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([k, g]) => [k, g.n, money(g.total), ...STATUSES.map(s => money(g[s]))]);
        const head = ['', 'Payments', 'Total (RM)', ...STATUSES.map(s => `${s} (RM)`)];
        const sum = (rows) => ['Total', rows.reduce((a, r) => a + r[1], 0), ...head.slice(2).map((_, i) => money(rows.reduce((a, r) => a + r[2 + i], 0)))];
        const byProp = rowsOf(group(r => r.propertyName || '—')), byMonth = rowsOf(group(r => String(r.date).slice(0, 7)));
        // the top of the Summary sheet: the period's count and total, then each status with its share of the amount
        const total = money(list.reduce((a, r) => a + money(r.amount), 0));
        const share = n => `${(total ? n / total * 100 : 0).toFixed(1)}%`;
        const overview = [['Payments', list.length], ['Total (RM)', total], []];
        const byStatus = STATUSES.map(s => { const rows = list.filter(r => r.status === s), t = money(rows.reduce((a, r) => a + money(r.amount), 0)); return [s, rows.length, t, share(t)]; });
        byStatus.push(['Total', list.length, total, share(total)]);
        const when = t => t?.toDate ? t.toDate().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        const hasReceipt = r => (r.docsLink ? 'Yes' : 'No');
        const payHead = ['Payment Date', 'Booking no.', 'Property', 'Unit', 'Guest / tenant', 'Purpose', 'Payment for', 'Rental (RM)', 'Utilities (RM)', 'Charges (RM)', 'Amount (RM)', 'Status', 'Payment mode', 'Bank reference', 'Receipt uploaded', 'Documents link', 'Submitted by', 'Submitted on', 'Verified by', 'Verified date', 'Edited by', 'Edited on', 'Payment code', 'Payment ID', 'Booking ID'];
        const payRow = r => [r.date, r.bookingNo || '', r.propertyName || '', r.unitCode || '', r.guest || '', r.purpose || '', this.payFor(r), money(partsOf(r).rental), money(partsOf(r).utilities), money(partsOf(r).charges), money(r.amount), r.status || '', r.mode || '', r.bankRef || '', hasReceipt(r), r.docsLink || '', r.submittedByName || '', when(r.createdAt), r.verifiedByName || '', r.verifiedDate || '', r.editedByName || '', when(r.editedAt), r.remarks || '', r.id, r.bookingId || ''];
        const payments = [payHead, ...list.map(payRow)];
        const title = [[`Offline payments · ${propName} · ${from} to ${to}`], [`Made ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} by ${useSession().name || ''}`], []];
        const file = `Offline_payments_${propName.replace(/[^A-Za-z0-9]+/g, '_')}_${label}`;
        if (kind === 'csv') { download(`${file}.csv`, toCSV(payments), 'text/csv'); }
        else {
          const X = await loadXlsxLib(), wb = X.utils.book_new();
          const sheet = (rows, name, widths) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = widths.map(w => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name); };
          sheet([...title, ...overview, ['By status', 'Payments', 'Total (RM)', 'Share'], ...byStatus, [], ['By property', ...head.slice(1)], ...byProp, sum(byProp)], 'Summary', [34, 14, 16, 14, 14, 14, 14]);
          if (R.type !== 'monthly') sheet([...title, ['By month', ...head.slice(1)], ...byMonth, sum(byMonth)], 'By month', [14, 12, 14, 14, 14, 14, 14]);
          sheet(payments, 'Payments', [12, 12, 28, 14, 24, 40, 18, 12, 12, 12, 14, 12, 14, 18, 12, 30, 18, 20, 18, 14, 18, 20, 30, 24, 24]);
          const out = X.write(wb, { type: 'array', bookType: 'xlsx' });
          download(`${file}.xlsx`, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        }
        toast('Report downloaded');
      } catch (e) { R.error = friendlyError(e, 'make the report'); }
      R.busy = false;
    },
    // 24 Nov 2026: Payment for, for the Excel / CSV
    payFor(r) { const p = partsOf(r); return [['Rental', p.rental], ['Utilities', p.utilities], ['Charges', p.charges]].filter(([, v]) => v > 0).map(([k]) => k).join(' + ') || 'Rental'; }
  }
};
</script>

<style scoped>
.rep-modal { max-width: 40rem; }
/* 16 Nov 2026: every picker in the report popup fills its column, all the same height */
.rep-modal :deep(.op), .rep-modal :deep(.pp), .rep-modal :deep(.mp) { display: block; width: 100%; }
.rep-modal :deep(.op-btn), .rep-modal :deep(.op-input), .rep-modal :deep(.mp-btn) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; text-align: left; }
.rep-modal :deep(.op-pop) { max-width: none; width: 100%; }
.field label { display: block; font-size: 0.8125rem; color: var(--text-2); margin-bottom: 0.375rem; }
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn), .fld-pick :deep(.op-input) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.modal { max-width: 57.5rem; width: min(57.5rem, 100%); }
.modal { padding: 1.125rem 1.5rem 0; }
.modal .modal-foot { padding: 0.75rem 0 1.125rem; margin-top: 0.5rem; }
.modal .field { margin-bottom: 0; }
.modal .field label { margin-bottom: 0.25rem; }
/* 19 Nov 2026: :deep so the inputs and labels inside FormField / ComboInput match the pickers (44px, 14px labels) */
.modal :deep(.input) { min-height: 2.75rem; font-size: 0.9375rem; }
.modal :deep(.field label) { font-size: 0.875rem; margin-bottom: 0.25rem; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.625rem 1.25rem; margin-bottom: 0.75rem; }
@media (max-width: 640px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
}
/* 3 Dec 2026 (Khairul): New offline payment fits a 720p screen: two columns from 1024px (details and receipts on the right),
   and Cancel / Submit stay at the bottom of the screen while a long form scrolls */
/* 7 Dec 2026 (Khairul): Single booking and Personal back to one form with Purpose and Receipts at the bottom (two columns removed) */
@media (min-width: 1024px) {
  .modal-back:has(> .new-pay) { padding-top: 1rem; }
}
</style>
