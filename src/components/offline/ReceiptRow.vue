<template>
<div class="v-item v-purpose"><span>Receipt</span>
            <div class="rc-tile">
              <div class="rc-ico" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l3 3v15l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2L6 21z"></path><path d="M9 9h6M9 13h6"></path></svg></div>
              <div class="rc-main" v-if="receipts.length">
                <div class="rc-no"><b>{{ rcNo(receipts[0]) }}</b><em class="rc-pill">Current</em></div>
                <div class="rc-sub">{{ `Made ${receiptWhen(receipts[0])}${receipts[0].byName ? ' by ' + receipts[0].byName : ''}${rcRecord(receipts[0])}` }}</div></div>
              <div class="rc-main" v-else>
                <div class="rc-no"><b>{{ receiptNo ? 'Loading…' : 'No receipt yet' }}</b></div>
                <div class="rc-sub">{{ receiptNo ? '' : 'Make one to give the guest. A new one can be made later; the old one is kept.' }}</div></div>
              <div class="rc-acts">
                <button type="button" class="btn btn-sm" v-if="receipts.length" :disabled="receiptBusy" @click="newReceiptFor(rows)">New receipt</button>
                <button type="button" class="btn btn-sm btn-primary" :disabled="receiptBusy || (!receipts.length && !!receiptNo)" @click="receipts.length ? showReceipt(rows, receipts[0].no, receipts[0]) : firstReceipt(rows)">{{ receiptBusy ? 'Preparing…' : receipts.length ? 'View PDF' : 'Make receipt' }}</button></div>
            </div>
            <details class="rc-old" v-if="receipts.length > 1"><summary>{{ `Earlier receipts (${receipts.length - 1})` }}</summary>
              <div class="rc-old-line" v-for="(x, i) in receipts.slice(1)" :key="x.no"><a href="#" @click.prevent="receiptBusy || showReceipt(rows, x.no, x)">{{ rcNo(x) }}</a>
                {{ `${receiptWhen(x)}${x.byName ? ' · ' + x.byName : ''} · replaced by ${rcNo(receipts[i])}${rcRecord(x)}` }}</div>
            </details></div>
</template>

<script>
// The receipt tile of a Checked payment, or of a whole group (lib/receipt-pdf.js)
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import { friendlyError } from '@/lib/finance-data.js';
import { newReceipt, savedReceipt, loadReceipts, canReceipt } from '@/lib/receipt-pdf.js';   // 11 Dec 2026: receipts

export default {
  props: { rows: { type: Array, required: true }, openPdf: { type: Function, required: true } },
  data() { return { receipts: [], receiptBusy: false }; },
  watch: {
    // the list is read when the popup opens, and again when a payment gets a new receipt number
    stampKey: { immediate: true, handler() { this.loadReceiptList(this.rows); } }
  },
  computed: {
    stampKey() { return this.rows.map(r => `${r.id}:${r.receiptNo || ''}`).join(); },
    // 11 Dec 2026: the current receipt (for a group, the newest number on any of its units)
    receiptNo() { return this.rows.map(m => m.receiptNo).filter(Boolean).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0] || ''; }
  },
  methods: {
    // 11 Dec 2026 (Khairul): receipts for a Checked payment, or one for a whole group (lib/receipt-pdf.js).
    // A new receipt gets a new number; the old ones stay in offlineReceipts and reprint exactly as they were.
    async loadReceiptList(rows) {
      this.receipts = [];
      const key = rows.map(r => r.id).join();
      try { const list = await loadReceipts(rows); if (key === this.receiptKey()) this.receipts = list; }
      catch (e) { console.error('Receipts did not load', e); }
    },
    // A template with its own numbering prints e.g. CSS72323; RC-xxxx stays the record's number
    rcNo(x) { return x.values?.no || x.no; },
    rcRecord(x) { return this.rcNo(x) === x.no ? '' : ` · record ${x.no}`; },
    receiptWhen(x) { return x.at.toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); },
    async receiptStep(rows, fn) {
      if (!canReceipt(rows)) { toast.error('Only a Checked payment can have a receipt.'); return; }
      this.receiptBusy = true;
      try { await fn(); } catch (e) { toast.error(friendlyError(e, 'make the receipt')); } finally { this.receiptBusy = false; }
    },
    // A saved receipt, as it was printed
    showReceipt(rows, no, known) { return this.receiptStep(rows, async () => this.openPdf(await savedReceipt(rows, no, known))); },
    // The first receipt (if someone else just made one, theirs opens)
    firstReceipt(rows) { return this.receiptStep(rows, () => this.makeNewReceipt(rows, true)); },
    async newReceiptFor(rows) {
      const old = rows.map(r => r.receiptNo).filter(Boolean).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
      if (!await askConfirm({ title: 'Make a new receipt?', message: `It gets a new number and shows the payment as it is now. ${old} is kept for reference.`, confirmText: 'Make new receipt' })) return;
      return this.receiptStep(rows, () => this.makeNewReceipt(rows, false));
    },
    async makeNewReceipt(rows, first) {
      const r = await newReceipt(useSession(), rows, { first });
      rows.forEach(x => { x.receiptNo = r.no; });   // the live list brings the rest; this keeps the buttons right meanwhile
      await this.openPdf(r.values || await savedReceipt(rows, r.no));
    },
    receiptKey() { return this.rows.map(r => r.id).join(); }
  }
};
</script>

<style scoped>
.v-purpose { grid-column: 1 / -1; }
.v-purpose b { white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 600; line-height: 1.5; }
/* 11 Dec 2026 (Khairul, mockup B on the "Offline payment receipt row mockups" canvas): the current receipt as a tinted tile,
   older ones folded under "Earlier receipts" */
.rc-tile { display: flex; align-items: center; gap: 1rem; margin-top: 0.25rem; padding: 0.875rem 1rem; border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent); background: var(--accent-soft); border-radius: 0.75rem; }
.rc-ico { width: 2.75rem; height: 2.75rem; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 0.625rem; background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent); color: var(--accent); }
.rc-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.125rem; }
.rc-no { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.v-item .rc-no b { font-size: 1.0625rem; font-weight: 700; }
.rc-pill { font-style: normal; font-size: 0.75rem; font-weight: 600; color: var(--green); background: var(--green-soft); padding: 0.125rem 0.5rem; border-radius: 999px; }
.rc-sub { font-size: 0.875rem; color: var(--muted); }
.rc-acts { display: flex; gap: 0.5rem; flex: none; }
.rc-old { margin-top: 0.5rem; padding: 0 0.25rem; font-size: 0.875rem; color: var(--muted); }
.rc-old summary { cursor: pointer; font-weight: 600; width: fit-content; }
.rc-old-line { padding: 0.25rem 0 0 1rem; }
/* 11 Dec 2026 (Khairul): an earlier receipt's number is orange and underlined, so it reads as something to click */
.v-item .rc-old-line a { font-weight: 600; margin-right: 0.375rem; color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
.v-item .rc-old-line a:hover { text-decoration-thickness: 2px; }
@media (max-width: 600px) {
  .rc-tile { flex-wrap: wrap; }
  .rc-acts { width: 100%; }
  .rc-acts .btn { flex: 1; }
}
.v-item { padding: 0.5rem 0; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
.v-item span { font-size: 0.75rem; color: var(--muted); font-weight: 500; text-transform: uppercase; letter-spacing: .03em; }
.v-item b { font-size: 0.9375rem; font-weight: 600; color: var(--text); overflow-wrap: anywhere; }
</style>
