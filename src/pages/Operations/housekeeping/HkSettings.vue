<template>
  <form @submit.prevent="save()">
    <div class="notice error" v-show="error">{{ error }}</div>

    <section class="card hk-card">
      <h2>Time slots</h2>
      <p class="hk-soft small">What tenants pick on their link, and the shifts on the duty calendar.</p>
      <div class="hk-line" v-for="(s, i) in f.slots" :key="'s' + i">
        <input class="input" v-model="s.label" maxlength="40" placeholder="Name, e.g. AM" aria-label="Slot name">
        <input class="input" v-model="s.time" maxlength="60" placeholder="Time, e.g. 9:00 AM to 1:00 PM" aria-label="Slot time">
        <button type="button" class="btn btn-sm" :disabled="f.slots.length <= 1" @click="f.slots.splice(i, 1)">Remove</button>
      </div>
      <button type="button" class="btn btn-sm" :disabled="f.slots.length >= 10" @click="f.slots.push({ label: '', time: '' })">+ Add slot</button>
    </section>

    <section class="card hk-card">
      <h2>Days tenants can pick</h2>
      <div class="hk-ticks">
        <label class="hk-tick" v-for="d in 7" :key="d"><input type="checkbox" :value="d" v-model="f.days"> {{ DAY_SHORT[d] }}</label>
      </div>
      <div class="hk-two">
        <FormField id="hkNotice" label="Days of notice (1 = tomorrow at the earliest)" type="number" min="0" max="14" v-model.number="f.noticeDays" />
        <FormField id="hkAhead" label="How far ahead (days)" type="number" min="1" max="60" v-model.number="f.aheadDays" />
      </div>
      <div class="field"><label for="hkNote">Note on the tenant's page (optional)</label>
        <textarea class="input" id="hkNote" v-model="f.note" maxlength="500" style="height:70px" placeholder="e.g. Please keep valuables away. Our housekeeper will WhatsApp you before arriving."></textarea></div>
    </section>

    <section class="card hk-card">
      <h2>Cleaning types and points</h2>
      <p class="hk-soft small">The housekeeper gets these points when the cleaning is done.</p>
      <div class="hk-line" v-for="(t, i) in f.types" :key="'t' + i">
        <input class="input" v-model="t.label" maxlength="60" placeholder="Name, e.g. Standard cleaning" aria-label="Cleaning type">
        <input class="input hk-pts" type="number" min="0" max="1000" v-model.number="t.points" aria-label="Points">
        <span class="hk-soft small">points</span>
        <button type="button" class="btn btn-sm" :disabled="f.types.length <= 1" @click="f.types.splice(i, 1)">Remove</button>
      </div>
      <button type="button" class="btn btn-sm" :disabled="f.types.length >= 10" @click="f.types.push({ label: '', points: 10 })">+ Add type</button>
    </section>

    <section class="card hk-card">
      <h2>Attendance locations</h2>
      <p class="hk-soft small">Which property each attendance app location is, so the duty calendar can tell if a housekeeper clocked in where they were planned.
        Locations with the same name as a property are matched by themselves.</p>
      <div class="muted small" v-if="placesLoading">Loading locations…</div>
      <div class="muted small" v-else-if="!places.length">No extra locations in the attendance settings.</div>
      <div class="hk-line" v-for="pl in places" :key="pl">
        <span class="hk-place strong">{{ pl }}</span>
        <OptionPicker class="hk-pick" :model-value="f.placeMap[pl] || ''" @update:modelValue="v => setPlace(pl, v)" :options="placeOptions(pl)" label="Property" searchable />
      </div>
    </section>

    <div class="hk-foot">
      <span class="small hk-soft" v-if="cfg.updatedByName">Last saved by {{ cfg.updatedByName }}</span>
      <button class="btn btn-primary" :disabled="busy">Save settings</button>
    </div>
  </form>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { loadConfig as loadAttendanceConfig } from '@/pages/HR/attendance.js';
import { saveHkConfig, propertyOfPlace, DAY_SHORT } from '@/lib/cleaning.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';

const me = useSession();
const copy = c => JSON.parse(JSON.stringify(c));

export default {
  components: { FormField, OptionPicker },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true } },
  emits: ['saved'],
  data() { return { DAY_SHORT, f: copy(this.cfg), places: [], placesLoading: true, busy: false, error: '' }; },
  async created() {
    try { const a = await loadAttendanceConfig(); this.places = (a.places || []).map(p => p.name).filter(Boolean); }
    catch (e) { console.warn('Attendance locations:', e); }
    this.placesLoading = false;
  },
  methods: {
    setPlace(pl, v) { this.f.placeMap = { ...this.f.placeMap, [pl]: v }; if (!v) delete this.f.placeMap[pl]; },
    // "Matched by name: X" as the empty choice when the name matches a property
    placeOptions(pl) {
      const auto = propertyOfPlace(pl, {}, this.properties), name = this.properties.find(p => p.id === auto)?.name;
      return [{ value: '', label: name ? `Matched by name: ${name}` : 'Not a property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))];
    },
    async save() {
      this.error = '';
      this.busy = true;
      try {
        const saved = await saveHkConfig(this.f, me);
        this.$emit('saved', { ...saved, updatedByName: me.name || '' });
        this.f = copy({ ...saved, updatedByName: me.name || '' });
        toast('Settings saved');
      } catch (e) { this.error = e.message && !e.code ? e.message : friendlyError(e, 'save the settings'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-card { margin-bottom: 14px; }
.hk-card h2 { font-size: 16px; margin: 0 0 4px; }
.hk-soft { color: var(--text-2); }
.hk-card p { margin: 0 0 12px; }
.hk-line { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.hk-line .input { flex: 1; min-width: 0; }
.hk-line .hk-pts { flex: 0 0 90px; }
.hk-place { flex: 0 0 180px; overflow-wrap: anywhere; }
.hk-pick { flex: 1; min-width: 0; }
.hk-ticks { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.hk-tick { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; font-size: 13.5px; }
.hk-tick:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
.hk-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hk-foot { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
@media (max-width: 640px) {
  .hk-two { grid-template-columns: 1fr; gap: 0; }
  .hk-line { flex-wrap: wrap; }
  .hk-place { flex-basis: 100%; }
}
</style>
