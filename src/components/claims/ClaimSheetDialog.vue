<!-- 15 Dec 2026 (Khairul): the claim as the company's Excel "Staff Claim Form". The preview draws the same sheet;
     Print prints it (A4 landscape), Download gives the .xlsx filled from public/templates/staff-claim.xlsx (lib/claim-sheet.js). -->
<template>
  <Teleport to="body">
    <div class="modal-back csd-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
      <div class="modal csd" role="dialog" aria-modal="true" :aria-label="title">
        <h2>{{ title }}</h2>
        <p class="help">As the Excel Staff Claim Form. Print it, or download the Excel file to print or keep.</p>
        <div class="notice error" v-if="error">{{ error }}</div>

        <!-- 18 Dec 2026: several claims for different people or payment details make one tab each -->
        <div class="tabs" role="tablist" v-if="sheets.length > 1">
          <button v-for="(x, i) in sheets" :key="x.tab" type="button" role="tab" :aria-selected="String(i === at)" :class="{ on: i === at }" @click="at = i">{{ x.tab }}</button>
        </div>
        <div class="csd-scroll">
          <div class="cs-sheet" ref="sheet" v-for="(m, n) in sheets" :key="m.tab" v-show="n === at">
            <table :style="{ width: totalW + 'px' }">
              <colgroup><col v-for="(w, i) in COLS" :key="i" :style="{ width: px(w) + 'px' }"></colgroup>
              <tr>
                <td colspan="2" class="cs-camb cs-b">Company Name</td><td colspan="4" class="cs-camb cs-b">: {{ m.company }}</td>
                <td></td><td class="cs-title">Staff Claim Form</td><td colspan="3"></td>
                <td class="cs-camb cs-b">Acc Holder Name:</td><td class="cs-camb">{{ m.holder }}</td>
              </tr>
              <tr>
                <td colspan="2" class="cs-camb cs-b">Employee Name</td><td colspan="4" class="cs-camb cs-b">: {{ m.name }}</td>
                <td></td><td class="cs-camb cs-c">{{ m.ref ? 'Claim no. ' + m.ref : '' }}</td><td colspan="3"></td>
                <td class="cs-camb cs-b">Acc Number:</td><td class="cs-camb">{{ m.account }}</td>
              </tr>
              <tr>
                <td colspan="2" class="cs-camb cs-b">I/C No.</td><td colspan="4" class="cs-camb cs-b">: {{ m.ic }}</td>
                <td colspan="4"></td><td></td><td class="cs-camb cs-b">Bank Name:</td><td class="cs-camb">{{ m.bank }}</td>
              </tr>
              <tr><td colspan="13" style="height:18px"></td></tr>
              <tr class="cs-red cs-b cs-c"><td colspan="9"></td><td>N1, N2</td><td>N3</td><td>N4</td><td></td></tr>
              <tbody class="cs-grid">
                <tr class="cs-head">
                  <td class="cs-g">N0.</td><td class="cs-g">DATE</td><td class="cs-g">Supplier's Name</td><td class="cs-g">{{ 'e-Invoice\n(Yes / No)' }}</td>
                  <td class="cs-g">{{ 'e-Invoice under name of\n(Company / Staff)' }}</td><td class="cs-g">e-Invoice Date</td><td class="cs-g">{{ 'Supplier\n(Local / Foreign)' }}</td>
                  <td class="cs-g">{{ 'Invoice or\nReceipt No.' }}</td><td class="cs-g">Description</td><td class="cs-g">Unit No.</td><td class="cs-g">{{ 'Cost of\nOwner / Tenant' }}</td>
                  <td class="cs-g">Purpose / Remark</td><td class="cs-g">{{ 'AMOUNT\n(RM)' }}</td>
                </tr>
                <tr v-for="(x, i) in lines(m)" :key="i" class="cs-c">
                  <td class="cs-g">{{ i + 1 }}</td><td class="cs-g">{{ dmy(x.date) }}</td><td class="cs-g">{{ x.supplier }}</td><td class="cs-g">{{ x.einvoice }}</td>
                  <td class="cs-g">{{ x.under }}</td><td class="cs-g">{{ dmy(x.einvoiceDate) }}</td><td class="cs-g">{{ x.origin }}</td><td class="cs-g">{{ x.invoiceNo }}</td>
                  <td class="cs-g">{{ x.description }}</td><td class="cs-g">{{ x.unit }}</td><td class="cs-g">{{ typeof x.cost === 'string' ? x.cost : x.cost == null ? '' : money(x.cost) }}</td>
                  <td class="cs-g">{{ x.purpose }}</td><td class="cs-g cs-amt">{{ x.amount == null ? '' : money(x.amount) }}</td>
                </tr>
                <tr><td class="cs-g" v-for="n in 12" :key="n" style="height:20px"></td><td class="cs-g cs-amt"></td></tr>
              </tbody>
              <tr class="cs-total"><td colspan="11"></td><td class="cs-c">Total</td><td class="cs-r cs-amt">{{ money(m.total) }}</td></tr>
              <tr><td colspan="13" style="height:30px"></td></tr>
              <tr><td colspan="13" class="cs-red cs-b" style="font-size:14pt">Note :</td></tr>
              <tr class="cs-red"><td class="cs-b cs-c">N1</td><td colspan="12">Unit No. = HQ when the expenses incurred for office</td></tr>
              <tr class="cs-red"><td></td><td colspan="12">Unit No. = HQ when it is a transportation expense</td></tr>
              <tr class="cs-red"><td class="cs-b cs-c">N2</td><td colspan="12">Please quantify the amount for each unit, so that Accounts can assign the unit cost accurately</td></tr>
              <tr class="cs-red"><td class="cs-b cs-c">N3</td><td colspan="12">Please quantify the amount for cost of owner VS tenant, so that Accounts can record accurately</td></tr>
              <tr>
                <td class="cs-red cs-b cs-c">N4</td><td colspan="7" class="cs-red">Expenses must be clearly for business/operation purpose and not for personal use</td>
                <td class="cs-camb cs-b">Prepared by :</td><td colspan="2">{{ m.preparedBy }}</td><td class="cs-camb cs-b">Approved by :</td><td></td>
              </tr>
              <tr>
                <td></td><td colspan="7" class="cs-red">- Please use the space as much as you need to provide a better explanation</td>
                <td class="cs-camb cs-b">Date :</td><td colspan="2">{{ dmy(m.preparedOn) }}</td><td class="cs-camb cs-b">Date :</td><td></td>
              </tr>
              <tr><td colspan="13" style="height:40px"></td></tr>
              <tr><td colspan="13" class="cs-red cs-small">** Please fill up before submitting the claim (No need to fill up if the info available previously)</td></tr>
            </table>
            <table class="cs-sup" :style="{ width: px(COLS[0] + COLS[1] + COLS[2] + COLS[3] + COLS[4]) + 'px' }">
              <colgroup><col :style="{ width: px(COLS[0]) + 'px' }"><col :style="{ width: px(COLS[1] + COLS[2]) + 'px' }"><col :style="{ width: px(COLS[3] + COLS[4]) + 'px' }"></colgroup>
              <tr><th>No.</th><th>Supplier's Name</th><th>Supplier's TIN</th></tr>
              <tr v-for="(s, i) in sups(m)" :key="i"><td class="cs-c cs-camb cs-b">{{ i + 1 }}</td><td>{{ s.name }}</td><td class="cs-c">{{ s.tin }}</td></tr>
            </table>
          </div>
        </div>

        <div class="modal-foot">
          <button type="button" class="btn" @click="$emit('close')">Close</button>
          <button type="button" class="btn" @click="print">Print</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="download">{{ busy ? 'Making…' : 'Download Excel' }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script>
import { claimSheets, claimXlsx, claimsFileName, dmy, COLS, SHEET_CSS, PRINT_CSS } from '@/lib/claim-sheet.js';
import { downloadBytes } from '@/lib/agreements/bytes.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export default {
  name: 'ClaimSheetDialog',
  props: { claim: { type: Object, default: null }, claims: { type: Array, default: null } },   // one claim, or several as one form
  emits: ['close'],
  data: () => ({ busy: false, error: '', at: 0, COLS }),
  computed: {
    list() { return this.claims || [this.claim]; },
    sheets() { return claimSheets(this.list); },
    title() { return this.list.length > 1 ? `Claim form, ${this.list.length} claims` : `Claim form ${this.sheets[0].ref}`; },
    totalW() { return COLS.reduce((t, w) => t + this.px(w), 0); },
  },
  created() {
    if (!document.getElementById('claim-sheet-css')) {
      const s = document.createElement('style'); s.id = 'claim-sheet-css'; s.textContent = SHEET_CSS; document.head.appendChild(s);
    }
  },
  methods: {
    dmy,
    px: w => Math.round(w * 7 + 5),
    // At least 5 expense rows and 8 supplier rows, as on the paper form
    lines: m => [...m.rows, ...Array(Math.max(0, 5 - m.rows.length)).fill({ amount: null })],
    sups: m => [...m.suppliers, ...Array(Math.max(0, 8 - m.suppliers.length)).fill({})],
    money: n => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    async download() {
      this.busy = true; this.error = '';
      try { downloadBytes(await claimXlsx(this.list), claimsFileName(this.list), XLSX_MIME); }
      catch (e) { this.error = `The Excel file could not be made: ${e.message || e}`; }
      finally { this.busy = false; }
    },
    // Prints the preview on its own page (A4 landscape) from a hidden frame, so the app around it is not printed
    print() {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      document.body.appendChild(f);
      const d = f.contentWindow.document;
      d.open();
      // Every tab is printed, each from a new page
      const pages = this.$refs.sheet.map(el => { const c = el.cloneNode(true); c.style.display = ''; return c.outerHTML; }).join('');
      d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${claimsFileName(this.list).replace(/\.xlsx$/, '')}</title><style>${SHEET_CSS}${PRINT_CSS}</style></head><body>${pages}</body></html>`);
      d.close();
      const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
      if (d.readyState === 'complete') setTimeout(go, 50); else f.onload = go;
    },
  },
};
</script>

<style scoped>
.csd-back { z-index: 1200; }
.csd { max-width: 1200px; width: calc(100% - 32px); }
.csd-scroll { overflow: auto; max-height: calc(100vh - 260px); border: 1px solid var(--line, #e5e7eb); border-radius: 8px; background: #fff; padding: 16px; }
</style>
