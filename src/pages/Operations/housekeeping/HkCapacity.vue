<template>
  <!-- 2 Dec 2026 (Khairul): cleaning sessions per property (hkCapacity, lib/cleaning.js). Saved with "Save settings" on HkSettings
       (it calls saveAll() / reset() and listens to @dirty). Hard = a fixed number per session. Soft = housekeepers on the roster
       for that session, plus or minus a number. One day can be set differently on Housekeeping > Today. -->
  <section class="card hk-card">
    <div class="card-head"><h2>Cleanings per session</h2></div>
    <p class="hk-soft">How many cleanings tenants can book in one session (e.g. AM) at each property. Waiting and accepted requests both count.
      <b>Hard</b>: a fixed number, however many housekeepers are on duty. <b>Soft</b>: the housekeepers on the duty calendar for that session, plus or minus a number;
      with nobody planned, tenants cannot book that session. Properties not set here use Hard 2. To change one day only, use the Today tab.</p>
    <div class="hk-soft" v-if="!rows.length">No properties.</div>
    <div class="hk-cap-row" v-for="r in rows" :key="r.id" :class="{ changed: changed(r) }">
      <span class="hk-cap-name strong">{{ r.name }}</span>
      <select class="input hk-cap-mode" v-model="r.mode" :aria-label="'Limit type for ' + r.name">
        <option value="hard">Hard</option><option value="soft">Soft</option>
      </select>
      <input v-if="r.mode === 'hard'" class="input hk-cap-num" type="number" min="0" max="50" step="1" v-model.number="r.hard" :aria-label="'Cleanings per session at ' + r.name">
      <input v-else class="input hk-cap-num" type="number" min="-50" max="50" step="1" v-model.number="r.offset" :aria-label="'Plus or minus housekeepers at ' + r.name">
      <span class="hk-soft hk-cap-txt">{{ r.mode === 'hard' ? 'per session' : 'on duty ' + (Number(r.offset) >= 0 ? '+ ' : '- ') + Math.abs(Number(r.offset) || 0) }}</span>
      <span class="hk-soft hk-cap-days" v-if="r.dayCount">{{ r.dayCount }} day{{ r.dayCount === 1 ? '' : 's' }} set differently</span>
      <span class="hk-cap-flag" v-if="changed(r)">Not saved</span>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { propRule, saveCapacity, myDay } from '@/lib/cleaning.js';

const me = useSession();

export default {
  props: { properties: { type: Array, required: true }, cap: { type: Object, required: true } },
  emits: ['cap', 'dirty'],
  data() { return { rows: [] }; },
  computed: { dirty() { return this.rows.some(r => this.changed(r)); } },
  watch: {
    cap: { handler() { this.fill(); }, immediate: true },
    properties() { this.fill(); },
    dirty: { handler(v) { this.$emit('dirty', v); }, immediate: true }
  },
  methods: {
    // Rows from the saved settings; rows still being edited keep their edits (unless reset)
    fill(keep = true) {
      const today = myDay(), old = Object.fromEntries(this.rows.map(r => [r.id, r]));
      this.rows = this.properties.map(p => {
        const c = this.cap[p.id], saved = propRule(c), o = old[p.id];
        const cur = keep && o && this.changed(o) ? { mode: o.mode, hard: o.hard, offset: o.offset } : saved;
        return { id: p.id, name: p.name, ...cur, saved, dayCount: Object.keys(c?.days || {}).filter(d => d >= today).length };
      });
    },
    changed(r) { return r.mode !== r.saved.mode || (r.mode === 'hard' ? r.hard !== r.saved.hard : r.offset !== r.saved.offset); },
    reset() { this.fill(false); },
    // Save every changed row (called by Save settings). Throws the first problem (message names the property).
    async saveAll() {
      let n = 0;
      for (const r of this.rows.filter(x => this.changed(x))) {
        let data;
        try { data = await saveCapacity(r.id, { mode: r.mode, hard: r.hard, offset: r.offset }, this.cap[r.id], me); }
        catch (e) { e.message = `${r.name}: ${e.message}`; throw e; }
        this.$emit('cap', r.id, data);
        n++;
      }
      return n;
    }
  }
};
</script>

<style scoped>
.hk-card { margin-bottom: 16px; }
.hk-card > p { margin: 0 0 14px; }
.hk-soft { color: var(--text-2); }
.hk-cap-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 0; border-top: 1px solid var(--border); }
.hk-cap-name { flex: 0 0 200px; overflow-wrap: anywhere; }
.hk-cap-mode { width: 100px; }
.hk-cap-num { width: 90px; }
.hk-cap-txt { min-width: 110px; }
.hk-cap-days { font-size: 13px; }
.hk-cap-flag { margin-left: auto; font-size: 13px; font-weight: 600; color: var(--accent); }
@media (max-width: 640px) { .hk-cap-name { flex-basis: 100%; } }
</style>
