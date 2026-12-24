<template>
  <div class="oc">
    <div class="oc-reno" v-if="needsReno">
      <div class="field"><label class="req">Renovation</label>
        <div class="oc-pick"><OptionPicker class="fld-pick" v-model="form.renoId" :options="renoOptions" label="Renovation" />
          <button type="button" class="btn" @click="newReno">+ New renovation</button></div></div>
      <div class="field" v-if="form.renoId"><label class="req">Renovation cost (RM)</label>
        <input class="input" type="number" min="0" step="0.01" v-model="form.renoCost" @input="form.renoTouched = true" placeholder="0.00"></div>
      <p class="help" v-if="form.renoId === 'new'">It gets its ID (RN-…) when you submit.</p>
      <p class="help" v-if="loadError">{{ loadError }}</p>
      <template v-if="cost > 0">
        <div class="oc-bar"><i class="was" :style="{ width: share(form.renoBilled) }"></i><i class="now" :style="{ width: share(totals.reno) }"></i></div>
        <div class="oc-k"><div>Cost<b>RM {{ fmt(cost) }}</b></div><div>Billed before<b>RM {{ fmt(form.renoBilled || 0) }}</b></div>
          <div>This payment<b class="now">RM {{ fmt(totals.reno) }}</b></div><div>{{ left < 0 ? 'Over by' : 'Left after' }}<b :class="{ now: left < 0 }">RM {{ fmt(Math.abs(left)) }}</b></div></div>
      </template>
    </div>
    <div class="oc-line" v-for="(x, i) in form.items" :key="i">
      <div class="oc-head"><b>Payment {{ i + 1 }}</b><button type="button" v-if="form.items.length > 1" @click="form.items.splice(i, 1)">Remove</button></div>
      <div class="oc-seg" v-if="isReno(x)">
        <button type="button" :class="{ on: x.by === 'pct' }" @click="x.by = 'pct'">% of cost</button>
        <button type="button" :class="{ on: x.by !== 'pct' }" @click="x.by = 'amt'">Amount</button>
      </div>
      <div class="oc-two">
        <div class="field"><label class="req">Payment for</label>
          <OptionPicker v-if="setup.options.length" class="fld-pick" :model-value="x.for" @update:model-value="v => choose(x, v)" :options="optionsFor(x)" label="Payment for" />
          <input v-else class="input" v-model="x.for" maxlength="120" placeholder="e.g. Renovation first billing"></div>
        <div class="field" v-if="isReno(x) && x.by === 'pct'"><label class="req">Percentage (%)</label><input class="input" type="number" min="0" max="100" step="0.01" v-model="x.pct" placeholder="0"></div>
        <div class="field" v-else><label class="req">Amount (RM)</label><input class="input" type="number" min="0" step="0.01" v-model="x.amount" placeholder="0.00"></div>
      </div>
      <div class="oc-sum" v-if="isReno(x) && x.by === 'pct' && cost > 0"><span>{{ Number(x.pct) || 0 }}% of RM {{ fmt(cost) }}</span><b>RM {{ fmt(totals.items[i].amount) }}</b></div>
      <div class="field"><label>Note <span class="muted">(optional)</span></label><input class="input" v-model="x.note" maxlength="120" placeholder="e.g. *Partial"></div>
    </div>
    <div class="oc-foot">
      <button type="button" class="btn" :disabled="form.items.length >= setup.max" @click="add">+ Add another charge</button>
      <span class="muted" v-if="form.items.length >= setup.max">This template fits {{ setup.max }}.</span>
    </div>
    <label class="oc-tick" v-if="totals.base > 0 || form.sstOn"><input type="checkbox" v-model="form.sstOn"> Add SST {{ setup.rate }}%</label>
    <template v-if="totals.sst"><div class="oc-sum"><span>Charges</span><span>RM {{ fmt(totals.charges) }}</span></div>
      <div class="oc-sum"><span>SST {{ setup.rate }}%</span><span>RM {{ fmt(totals.sst) }}</span></div></template>
    <div class="oc-sum total"><span>Total</span><span>RM {{ fmt(totals.total) }}</span></div>
  </div>
</template>

<script>
// The Amount section of an owner payment (24 Dec 2026). form is the page's own form object and is changed here:
// items, sstOn, renoId ('', 'new' or RN-0001), renoCost and renoBilled (billed on other payments).
import OptionPicker from '@/components/OptionPicker.vue';
import { chargeTotals, carriesReno, newCharge } from '@/lib/owner-charges.js';
import { loadRenovations, billedFor } from '@/lib/renovations.js';

export default {
  components: { OptionPicker },
  props: { form: { type: Object, required: true }, setup: { type: Object, required: true }, ownerId: { type: String, default: '' }, paymentId: { type: String, default: '' } },
  data() { return { list: [], loadError: '' }; },
  computed: {
    totals() { return chargeTotals(this.form.items, this.form.sstOn, this.setup, this.form.renoCost); },
    cost() { return Number(this.form.renoCost) || 0; },
    left() { return Math.round((this.cost - (this.form.renoBilled || 0) - this.totals.reno) * 100) / 100; },
    needsReno() { return this.form.items.some(x => this.isReno(x)); },
    renoOptions() {
      const list = this.list.map(r => ({ value: r.id, label: [r.id, r.unitCode || r.propertyName].filter(Boolean).join(' · ') }));
      return [{ value: '', label: 'Choose' }, ...list, ...(this.form.renoId === 'new' ? [{ value: 'new', label: 'New renovation' }] : [])];
    }
  },
  watch: {
    ownerId: { immediate: true, handler() { this.load(); } },
    'form.renoId'(id) { this.pickReno(id); },
    needsReno(v) { if (v) this.preselect(); }
  },
  methods: {
    isReno(x) { return carriesReno(x, this.setup.options); },
    async load() {
      const owner = this.ownerId; this.list = []; this.loadError = '';
      if (!owner) { this.form.renoId = ''; return; }
      try {
        const list = await loadRenovations(owner);
        if (owner !== this.ownerId) return;
        this.list = list;
      } catch (e) { console.warn('Renovations:', e.code || e.message); this.loadError = 'Earlier renovations could not be loaded.'; return; }
      const id = this.form.renoId;
      if (id && id !== 'new' && !this.list.some(r => r.id === id)) this.form.renoId = '';
      else if (id && id !== 'new') this.loadBilled(id);
      if (this.needsReno) this.preselect();
    },
    preselect() { if (!this.form.renoId && this.list.length) this.form.renoId = this.list[0].id; },
    newReno() { this.form.renoId = 'new'; this.form.renoCost = ''; this.form.renoBilled = 0; },
    pickReno(id) {
      const r = this.list.find(x => x.id === id);
      if (!r) { this.form.renoBilled = 0; if (!id) this.form.renoCost = ''; return; }
      this.form.renoCost = r.cost; this.form.renoTouched = false;
      this.loadBilled(id);
    },
    async loadBilled(id) {
      try { const n = await billedFor(id, this.paymentId); if (this.form.renoId === id) this.form.renoBilled = n; }
      catch (e) { console.warn('Billed so far:', e.code || e.message); this.loadError = 'What was billed before could not be loaded.'; }
    },
    add() { this.form.items.push(newCharge()); },
    // A renovation item starts as a percentage, with the usual one from the template
    choose(x, name) {
      x.for = name;
      const o = this.setup.options.find(y => y.name === name);
      if (o?.reno) { x.by = 'pct'; x.pct = o.pct || ''; }
    },
    // An item saved before the list changed stays choosable
    optionsFor(x) {
      const names = this.setup.options.map(o => o.name);
      if (x.for && !names.includes(x.for)) names.push(x.for);
      return [{ value: '', label: 'Choose' }, ...names.map(n => ({ value: n, label: n }))];
    },
    share(v) { return `${Math.min(Math.max((Number(v) || 0) / this.cost * 100, 0), 100)}%`; },
    fmt(v) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  }
};
</script>

<style scoped>
.oc { display: grid; gap: 0.75rem; min-width: 0; }
.oc-reno { display: grid; gap: 0.75rem; border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.875rem; }
.oc-pick { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.oc-pick > :first-child { flex: 1; min-width: 12rem; }
.oc-bar { display: flex; height: 0.5rem; border-radius: 0.25rem; overflow: hidden; background: var(--border); }
.oc-bar i.was { background: var(--muted); }
.oc-bar i.now { background: #C2452B; }
.oc-k { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: 0.5rem; font-size: 0.75rem; color: var(--muted); }
.oc-k b { display: block; font-size: 0.875rem; color: var(--text); }
.oc-k b.now { color: #C2452B; }
.oc-line { display: grid; gap: 0.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.875rem; }
.oc-head { display: flex; justify-content: space-between; }
.oc-head button { border: 0; background: transparent; color: var(--muted); font: inherit; cursor: pointer; }
.oc-seg { display: inline-flex; justify-self: start; border: 1px solid var(--border); border-radius: 0.5rem; overflow: hidden; }
.oc-seg button { border: 0; background: transparent; color: var(--muted); font: inherit; font-size: 0.8125rem; font-weight: 600; padding: 0.375rem 0.75rem; cursor: pointer; }
.oc-seg button.on { background: rgba(194,69,43,.12); color: #C2452B; }
.oc-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.75rem; }
.oc .field { margin: 0; min-width: 0; }
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.oc .input { width: 100%; min-height: 2.75rem; }
.oc-foot { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.oc-tick { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; }
.oc-sum { display: flex; justify-content: space-between; color: var(--text-2); }
.oc-sum.total { border-top: 1px solid var(--border); padding-top: 0.5rem; color: var(--text); font-weight: 700; font-size: 1.0625rem; }
</style>
