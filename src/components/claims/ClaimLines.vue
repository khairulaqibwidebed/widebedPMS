<template>
  <div class="cl">
    <div class="sum">
      <div><span>Expenses</span><b>{{ claim.items.length }}</b></div>
      <div><span>Total</span><b>{{ rm(claim.amount) }}</b></div>
      <div><span>Owner / tenant</span><b>{{ rm(cost) }}</b></div>
      <div><span>Files</span><b>{{ fileCount }}</b></div>
    </div>
    <div class="ex" :class="{ open: open === i }" v-for="(x, i) in claim.items" :key="i">
      <button type="button" class="ex-toggle" :aria-expanded="String(open === i)" @click="open = open === i ? -1 : i">
        <span class="ex-main"><b>{{ x.supplier }}</b><span class="help">{{ open === i ? dmy(x.date) : [x.description, dmy(x.date)].filter(Boolean).join(' · ') }}</span></span>
        <b class="amt">{{ rm(x.amount) }}</b>
      </button>
      <div class="ex-body" v-if="open === i">
        <h4>What was bought</h4>
        <dl>
          <div><dt>Description</dt><dd>{{ x.description }}</dd></div>
          <div><dt>Purpose / remark</dt><dd>{{ x.purpose }}</dd></div>
          <div><dt>Unit no.</dt><dd :class="{ none: !x.unit }">{{ x.unit || 'N/A' }}</dd></div>
          <div><dt>Cost of owner / tenant</dt><dd :class="{ none: !x.cost }">{{ costText(x.cost, rm) || 'N/A' }}</dd></div>
        </dl>
        <h4>Supplier</h4>
        <dl>
          <div><dt>Name</dt><dd>{{ x.supplier }}</dd></div>
          <div><dt>Local or foreign</dt><dd>{{ ORIGINS[x.origin] }}</dd></div>
          <div><dt>Invoice or receipt no.</dt><dd>{{ x.invoiceNo }}</dd></div>
          <div><dt>TIN</dt><dd :class="{ none: !x.tin }">{{ x.tin || 'N/A' }}</dd></div>
        </dl>
        <h4>Documents</h4>
        <dl>
          <div><dt>e-Invoice</dt><dd>{{ x.einvoice ? `Yes, under ${UNDER[x.einvoiceUnder]}` : 'No' }}</dd></div>
          <div v-if="x.einvoice"><dt>e-Invoice date</dt><dd>{{ dmy(x.einvoiceDate) }}</dd></div>
        </dl>
        <ClaimThumbs :files="filesOf(x)" :claim-id="claim.id" />
      </div>
    </div>
    <a class="cl-folder" v-if="claim.receiptsLink" :href="claim.receiptsLink" target="_blank" rel="noopener">Open the Drive folder</a>
  </div>
</template>

<script>
// A sent claim's expense lines, read only (14 Dec 2026): a summary, then one card each, grouped as in the form. The first
// starts open. Used by My Claims and Finance > Staff Claims.
import { ORIGINS, UNDER, COST_OF, costText } from '@/lib/claims.js';
import { rm, dmy } from '@/lib/format.js';
import ClaimThumbs from '@/components/claims/ClaimThumbs.vue';

export default {
  components: { ClaimThumbs },
  props: { claim: { type: Object, required: true } },
  data() { return { ORIGINS, UNDER, open: 0 }; },
  computed: {
    // What the owner or tenant pays: the whole expense when one is picked; older claims typed an amount
    cost() { return this.claim.items.reduce((t, x) => t + (Number(x.cost === '1wss' ? 0 : COST_OF[x.cost] ? x.amount : x.cost) || 0), 0); },
    fileCount() { return this.claim.items.reduce((n, x) => n + this.filesOf(x).length, 0); }
  },
  methods: {
    costText,
    rm, dmy,
    filesOf(x) { return [...(x.receipts || []).map(f => ({ ...f, label: 'Receipt' })), ...(x.einvoiceFiles || []).map(f => ({ ...f, label: 'e-Invoice' }))]; }
  }
};
</script>

<style scoped>
.cl { min-width: 0; }
.sum { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
.sum div { background: var(--hover); border-radius: 10px; padding: 8px 10px; min-width: 0; }
.sum span { display: block; font-size: 12px; font-weight: 400; color: var(--muted); }
.sum b { font-size: 14px; overflow-wrap: anywhere; }
.ex { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 8px; overflow: hidden; }
.ex.open { border-color: var(--accent); }
.ex-toggle { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px; border: 0; background: none; padding: 11px 14px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
.ex-main { display: grid; min-width: 0; overflow-wrap: anywhere; }
.amt { white-space: nowrap; }
.ex-body { border-top: 1px solid var(--line); }
/* Ruled rows (14 Dec 2026, layout B): a shaded band per section, one field per line, value on the right */
h4 { font-size: 12.5px; margin: 0; padding: 7px 14px; background: var(--hover); color: var(--text-2); }
dl { margin: 0; padding: 0 14px; font-size: 13px; }
dl > div { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 8px 0; }
dl > div + div { border-top: 1px solid var(--line); }
dt { flex: none; max-width: 55%; font-weight: 400; color: var(--muted); }
dd { margin: 0; min-width: 0; text-align: right; font-weight: 600; overflow-wrap: anywhere; white-space: pre-wrap; }
dd.none { font-weight: 400; color: var(--muted); }
.thumbs { padding: 4px 14px 14px; }
.cl-folder { display: inline-block; color: var(--accent); font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 560px) { .sum { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
