<template>
  <div class="sp">
    <div class="sp-box">
      <input class="input" :id="id" maxlength="120" autocomplete="off" role="combobox" :aria-expanded="String(show)" :aria-controls="id + '-list'"
        :value="modelValue" placeholder="Search or type a new name"
        @input="type($event.target.value)" @focus="open = true" @blur="open = false" @keydown="key">
      <span class="sp-saved" v-if="saved && !show">Saved</span>
    </div>
    <!-- Floats over the form, so the fields beside and under it stay put -->
    <div class="sp-menu" :id="id + '-list'" role="listbox" v-if="show" @mousedown.prevent>
      <button type="button" role="option" class="sp-row" :class="{ hi: hi === i }" :aria-selected="String(hi === i)" v-for="(s, i) in matches" :key="s.id" @click="choose(s)">
        <span>{{ s.name }}</span><small>{{ `TIN ${s.tin}` }}</small>
      </button>
      <button type="button" role="option" class="sp-row sp-new" v-if="!saved" @click="open = false">{{ `+ Use "${modelValue.trim()}" as a new supplier` }}</button>
    </div>
  </div>
</template>

<script>
// Supplier's name with the saved suppliers under it (16 Dec 2026). Any name can still be typed.
import { supplierKey, findSupplier } from '@/lib/claim-suppliers.js';

export default {
  props: { id: { type: String, required: true }, modelValue: { type: String, default: '' }, suppliers: { type: Array, default: () => [] } },
  emits: ['update:modelValue', 'pick'],
  data() { return { open: false, hi: -1 }; },
  computed: {
    saved() { return findSupplier(this.suppliers, this.modelValue); },
    matches() {
      const k = supplierKey(this.modelValue);
      return k ? this.suppliers.filter(s => s.id.includes(k) || String(s.tin).toLowerCase().includes(k)).slice(0, 6) : [];
    },
    // Nothing to offer once the name typed is the only match
    show() { return this.open && this.matches.length > 0 && !(this.matches.length === 1 && this.matches[0].name === this.modelValue); }
  },
  methods: {
    type(v) { this.open = true; this.hi = -1; this.$emit('update:modelValue', v); },
    choose(s) { this.open = false; this.hi = -1; this.$emit('pick', s); },
    key(e) {
      if (!this.show) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const n = this.matches.length;
        this.hi = e.key === 'ArrowDown' ? (this.hi + 1) % n : (this.hi <= 0 ? n : this.hi) - 1;
      } else if (e.key === 'Enter') {   // never sends the claim while the list is open
        e.preventDefault();
        if (this.matches[this.hi]) this.choose(this.matches[this.hi]); else this.open = false;
      } else if (e.key === 'Escape') { e.stopPropagation(); this.open = false; }
    }
  }
};
</script>

<style scoped>
.sp { position: relative; display: grid; min-width: 0; }
.sp-box { position: relative; display: grid; }
.sp-saved { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-size: 11px; font-weight: 600; border-radius: 999px; padding: 2px 8px; background: var(--green-soft); color: var(--green); pointer-events: none; }
.sp-menu { position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 20; max-height: 18rem; overflow-y: auto; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); box-shadow: 0 10px 26px rgba(20,28,40,.12); }
.sp-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 2px 10px; width: 100%; min-height: 2.5rem; padding: 8px 12px; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
.sp-row + .sp-row { border-top: 1px solid var(--line); }
.sp-row span { min-width: 0; overflow-wrap: anywhere; }
.sp-row small { color: var(--muted); }
.sp-row:hover, .sp-row.hi { background: var(--accent-soft); }
.sp-new { color: var(--accent); font-weight: 600; justify-content: flex-start; }
</style>
