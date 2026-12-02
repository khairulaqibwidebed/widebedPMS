<template>
  <form class="hk-set" @submit.prevent="save()">
    <!-- 1 Dec 2026 (redesign): stacked cards, labelled inputs, day toggle buttons. Settings is the only tab with Save. -->
    <div class="notice error" v-show="error">{{ error }}</div>

    <section class="card hk-card">
      <div class="card-head"><h2>Time slots</h2></div>
      <p class="hk-soft">What tenants pick on the tenant portal, and the shifts on the duty calendar.</p>
      <div class="hk-slot" v-for="(s, i) in f.slots" :key="'s' + i">
        <div class="field"><label :for="'hkSlotN' + i">Name</label>
          <input class="input" :id="'hkSlotN' + i" v-model="s.label" maxlength="40" placeholder="e.g. AM"></div>
        <div class="field"><label :for="'hkSlotT' + i">Time</label>
          <input class="input" :id="'hkSlotT' + i" v-model="s.time" maxlength="60" placeholder="e.g. 9:00 AM to 1:00 PM"></div>
        <button type="button" class="btn hk-remove" :disabled="f.slots.length <= 1" @click="f.slots.splice(i, 1)" :aria-label="'Remove slot ' + (s.label || i + 1)">Remove</button>
      </div>
      <button type="button" class="btn" :disabled="f.slots.length >= 10" @click="f.slots.push({ label: '', time: '' })">+ Add slot</button>
    </section>

    <section class="card hk-card">
      <div class="card-head"><h2>Days tenants can pick</h2></div>
      <p class="hk-soft">Highlighted days are open for cleaning. Click a day to open or close it.</p>
      <div class="hk-days" role="group" aria-label="Days tenants can pick">
        <button type="button" class="hk-day" v-for="d in 7" :key="d" :class="{ on: f.days.includes(d) }" :aria-pressed="String(f.days.includes(d))" @click="toggleDay(d)">
          <b>{{ DAY_SHORT[d] }}</b><span>{{ f.days.includes(d) ? 'Open' : 'Closed' }}</span>
        </button>
      </div>
    </section>

    <section class="card hk-card">
      <div class="card-head"><h2>Booking window</h2></div>
      <div class="hk-two">
        <div class="field"><label for="hkNotice">Days of notice</label>
          <input class="input" id="hkNotice" type="number" min="0" max="14" v-model.number="f.noticeDays" aria-describedby="hkNoticeHint">
          <span class="hk-hint" id="hkNoticeHint">1 = tomorrow at the earliest. 0 = the same day.</span></div>
        <div class="field"><label for="hkAhead">How far ahead (days)</label>
          <input class="input" id="hkAhead" type="number" min="1" max="60" v-model.number="f.aheadDays" aria-describedby="hkAheadHint">
          <span class="hk-hint" id="hkAheadHint">The latest day a tenant can pick, counted from today.</span></div>
      </div>
      <span class="hk-hint">Tenants can only pick days during their stay (check-in day to check-out day), and can change or cancel up to 24 hours before the session starts.</span>
      <div class="field"><label for="hkNote">Note on the tenant's page (optional)</label>
        <textarea class="input hk-note" id="hkNote" v-model="f.note" maxlength="500" placeholder="e.g. Please keep valuables away. Our housekeeper will WhatsApp you before arriving."></textarea></div>
    </section>

    <!-- 2 Dec 2026: saved with Save settings below -->
    <HkCapacity ref="capCard" :properties="properties" :cap="cap" @cap="(id, d) => $emit('cap', id, d)" @dirty="v => capDirty = v" />

    <section class="card hk-card">
      <div class="card-head"><h2>Cleaning types and points</h2></div>
      <p class="hk-soft">The housekeeper gets these points when the cleaning is done.</p>
      <div class="hk-type" v-for="(t, i) in f.types" :key="'t' + i">
        <div class="field"><label :for="'hkTypeN' + i">Cleaning type</label>
          <input class="input" :id="'hkTypeN' + i" v-model="t.label" maxlength="60" placeholder="e.g. Standard cleaning"></div>
        <div class="field hk-pts"><label :for="'hkTypeP' + i">Points</label>
          <input class="input" :id="'hkTypeP' + i" type="number" min="0" max="1000" v-model.number="t.points"></div>
        <button type="button" class="btn hk-remove" :disabled="f.types.length <= 1" @click="f.types.splice(i, 1)" :aria-label="'Remove type ' + (t.label || i + 1)">Remove</button>
      </div>
      <button type="button" class="btn" :disabled="f.types.length >= 10" @click="f.types.push({ label: '', points: 10 })">+ Add type</button>
    </section>

    <section class="card hk-card">
      <div class="card-head"><h2>Attendance locations</h2></div>
      <p class="hk-soft">Which property each attendance app location is, so the duty calendar can tell if a housekeeper clocked in where they were planned.
        Locations with the same name as a property are matched by themselves.</p>
      <div class="hk-soft" v-if="placesLoading">Loading locations…</div>
      <div class="hk-soft" v-else-if="!places.length">No extra locations in the attendance settings.</div>
      <div class="hk-place-row" v-for="pl in places" :key="pl">
        <span class="hk-place strong">{{ pl }}</span>
        <OptionPicker class="hk-pick" :model-value="f.placeMap[pl] || ''" @update:modelValue="v => setPlace(pl, v)" :options="placeOptions(pl)" label="Property" searchable />
      </div>
    </section>

    <div class="hk-foot">
      <span class="hk-soft" v-if="dirty">You have changes that are not saved.</span>
      <span class="hk-soft" v-else-if="cfg.updatedByName">Last saved by {{ cfg.updatedByName }}</span>
      <span class="hk-foot-btns">
        <button type="button" class="btn" :disabled="busy || !dirty" @click="discard()">Discard changes</button>
        <button class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save settings' }}</button>
      </span>
    </div>
  </form>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import { loadConfig as loadAttendanceConfig } from '@/pages/HR/attendance.js';
import { saveHkConfig, propertyOfPlace, DAY_SHORT } from '@/lib/cleaning.js';
import OptionPicker from '@/components/OptionPicker.vue';
import HkCapacity from './HkCapacity.vue';

const me = useSession();
const copy = c => JSON.parse(JSON.stringify(c));

export default {
  components: { OptionPicker, HkCapacity },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true }, cap: { type: Object, default: () => ({}) } },
  emits: ['saved', 'cap'],
  data() { return { DAY_SHORT, f: copy(this.cfg), places: [], placesLoading: true, busy: false, error: '', capDirty: false }; },
  computed: {
    // Anything changed since the last save (or since the page opened)
    cfgDirty() { return JSON.stringify(this.f) !== JSON.stringify(this.cfg); },
    dirty() { return this.cfgDirty || this.capDirty; }
  },
  async created() {
    try { const a = await loadAttendanceConfig(); this.places = (a.places || []).map(p => p.name).filter(Boolean); }
    catch (e) { console.warn('Attendance locations:', e); }
    this.placesLoading = false;
  },
  methods: {
    // Open or close a day (kept in Mon to Sun order)
    toggleDay(d) { this.f.days = this.f.days.includes(d) ? this.f.days.filter(x => x !== d) : [...this.f.days, d].sort((a, b) => a - b); },
    setPlace(pl, v) { this.f.placeMap = { ...this.f.placeMap, [pl]: v }; if (!v) delete this.f.placeMap[pl]; },
    // "Matched by name: X" as the empty choice when the name matches a property
    placeOptions(pl) {
      const auto = propertyOfPlace(pl, {}, this.properties), name = this.properties.find(p => p.id === auto)?.name;
      return [{ value: '', label: name ? `Matched by name: ${name}` : 'Not a property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))];
    },
    async discard() {
      const ok = await askConfirm({ title: 'Discard your changes?', message: 'The settings go back to the last saved version.', confirmText: 'Discard', danger: true });
      if (!ok) return;
      this.f = copy(this.cfg); this.$refs.capCard?.reset(); this.error = '';
    },
    async save() {
      this.error = '';
      this.busy = true;
      try {
        // One button saves everything: the settings (if changed) and every changed "Cleanings per session" row
        if (this.cfgDirty) {
          const saved = await saveHkConfig(this.f, me);
          this.$emit('saved', { ...saved, updatedByName: me.name || '' });
          this.f = copy({ ...saved, updatedByName: me.name || '' });
        }
        await this.$refs.capCard?.saveAll();
        toast('Settings saved');
      } catch (e) { this.error = e.message && !e.code ? e.message : friendlyError(e, 'save the settings'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-set { font-size: 14px; }
.hk-set .btn { height: 2.5rem; font-size: 14px; }
.hk-set .field label { font-size: 14px; }
.hk-set .input { font-size: 14px; }
.hk-card { margin-bottom: 16px; }
.hk-card .card-head { margin-bottom: 4px; }
.hk-soft { color: var(--text-2); }
.hk-card > p { margin: 0 0 14px; }
.hk-hint { font-size: 14px; color: var(--muted); }
/* Time slots and cleaning types: labelled inputs side by side, Remove at the end */
.hk-slot, .hk-type { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto; gap: 12px; align-items: end; margin-bottom: 4px; }
.hk-type { grid-template-columns: minmax(0, 1fr) 120px auto; }
.hk-remove { margin-bottom: 1rem; }
/* Days: Mon to Sun toggle buttons, highlighted = open */
.hk-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.hk-day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 56px; padding: 6px 4px; border: 1px solid var(--border);
  border-radius: 10px; background: var(--surface); color: var(--text-2); font: inherit; font-size: 14px; cursor: pointer; }
.hk-day b { font-size: 15px; color: var(--text); }
.hk-day:hover { border-color: var(--accent); }
.hk-day.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 600; box-shadow: inset 0 0 0 1px var(--accent); }
.hk-day.on b { color: var(--accent); }
.hk-day:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.hk-two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.hk-note { height: 80px; padding-top: 8px; }
.hk-place-row { display: flex; gap: 12px; align-items: center; margin-bottom: 8px; }
.hk-place { flex: 0 0 200px; overflow-wrap: anywhere; }
.hk-pick { flex: 1; min-width: 0; }
/* Save bar stays in view at the bottom while scrolling */
.hk-foot { position: sticky; bottom: 0; z-index: 2; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 12px 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
.hk-foot-btns { display: flex; gap: 8px; margin-left: auto; }
@media (max-width: 640px) {
  .hk-slot, .hk-type { grid-template-columns: 1fr; gap: 0; padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid var(--border); }
  .hk-remove { width: 100%; margin-bottom: 0; }
  .hk-days { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .hk-two { grid-template-columns: 1fr; gap: 0; }
  .hk-place-row { flex-wrap: wrap; }
  .hk-place { flex-basis: 100%; }
  .hk-foot-btns { width: 100%; }
  .hk-foot-btns .btn { flex: 1; }
}
</style>
