<template>
  <div class="modal-back" @click.self="close" v-esc="close">
    <div class="modal pm" role="dialog" aria-label="Payment methods">
      <div class="pm-head"><h2>Payment methods</h2><button type="button" class="pm-x" aria-label="Close" :disabled="saving" @click="close">×</button></div>
      <p class="help">Shown in the Payment method list, in this order. Drag to reorder. Removing one does not change payments already saved.</p>
      <p class="help loading-line" v-if="loading">Loading…</p>
      <ul class="pm-list" v-else @dragover.prevent>
        <li v-for="(x, i) in list" :key="x" draggable="true" :class="{ drag: from === i, over: over === i && from !== i }"
          @dragstart="from = i; $event.dataTransfer.effectAllowed = 'move'" @dragenter.prevent="over = i" @dragend="from = over = -1" @drop.prevent="dropOn(i)">
          <span class="pm-grip" aria-hidden="true">⋮⋮</span><span class="pm-name">{{ x }}</span>
          <span class="pill grey" v-if="LOCKED.includes(x)">Locked</span>
          <button type="button" class="pm-x" v-else :aria-label="`Remove ${x}`" :disabled="saving" @click="list.splice(i, 1)">×</button>
        </li>
      </ul>
      <form class="pm-add" @submit.prevent="add">
        <input class="input" v-model="name" :maxlength="LEN" placeholder="e.g. Touch 'n Go" aria-label="New payment method">
        <button type="submit" class="btn" :disabled="loading || saving || !name.trim()">Add</button>
      </form>
      <div class="notice error" v-if="err" role="alert">{{ err }}</div>
      <div class="modal-foot">
        <button type="button" class="btn" :disabled="saving" @click="close">Cancel</button>
        <button type="button" class="btn btn-primary" :disabled="loading || saving || !changed" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
// Offline Payments > Settings > Payment methods (22 Dec 2026). Directors, or the "Payment methods" tick.
import { LOCKED_METHODS, METHOD_MAX, METHOD_LEN, loadPayMethods, savePayMethods } from '@/lib/pay-methods.js';
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

export default {
  emits: ['close', 'saved'],
  data() { return { LOCKED: LOCKED_METHODS, LEN: METHOD_LEN, list: [], start: [], name: '', loading: true, saving: false, err: '', from: -1, over: -1 }; },
  computed: {
    changed() { return JSON.stringify(this.list) !== JSON.stringify(this.start); }
  },
  async created() {
    const list = await loadPayMethods();
    this.list = [...list]; this.start = list; this.loading = false;
  },
  methods: {
    add() {
      const name = this.name.trim().replace(/\s+/g, ' ');
      if (!name || this.loading) return;
      if (this.list.some(x => x.toLowerCase() === name.toLowerCase())) { this.err = `${name} is already in the list.`; return; }
      if (this.list.length >= METHOD_MAX) { this.err = `At most ${METHOD_MAX} methods.`; return; }
      this.list.push(name); this.name = ''; this.err = '';
    },
    dropOn(i) {
      const from = this.from; this.from = this.over = -1;
      if (from < 0 || from === i) return;
      this.list.splice(i, 0, ...this.list.splice(from, 1));
    },
    async close() {
      if (this.saving) return;
      if (this.changed && !await askConfirm({ title: 'Discard your changes?', message: 'The payment methods are not saved.', confirmText: 'Discard', danger: true })) return;
      this.$emit('close');
    },
    async save() {
      this.saving = true; this.err = '';
      try {
        const list = await savePayMethods(useSession(), this.start, this.list);
        toast.ok('Payment methods saved');
        this.$emit('saved', list);
        this.$emit('close');
      } catch (e) { this.err = friendlyError(e, 'save the payment methods'); this.saving = false; }
    }
  }
};
</script>

<style scoped>
.pm { max-width: 28rem; width: calc(100% - 32px); }
.pm-head { display: flex; justify-content: space-between; align-items: center; }
.pm-head h2 { margin: 0; }
.pm-x { border: 0; background: transparent; font-size: 1.375rem; line-height: 1; color: var(--muted); cursor: pointer; min-width: 2.25rem; min-height: 2.25rem; }
.pm-list { list-style: none; margin: 0.75rem 0; padding: 0; display: grid; gap: 0.375rem; }
.pm-list li { display: flex; align-items: center; gap: 0.625rem; border: 1px solid var(--border); border-radius: 0.625rem; padding: 0.125rem 0.5rem 0.125rem 0.75rem; min-height: 2.75rem; cursor: grab; }
.pm-list li.drag { opacity: 0.4; }
.pm-list li.over { border-color: var(--accent); background: var(--accent-soft); }
.pm-grip { color: var(--muted); letter-spacing: -0.2em; }
.pm-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pm-add { display: flex; gap: 0.5rem; }
.pm-add .input { flex: 1; min-width: 0; }
</style>
