<template>
  <section>
    <!-- Duty calendar: one row per housekeeper, one column per day. Each cell: where they are planned (roster) and where they
         clocked in (attendance app). Green = clocked in where planned, amber = somewhere else, red = planned but no clock-in. -->
    <div class="hk-bar">
      <div class="hk-week">
        <button type="button" class="btn btn-sm" @click="move(-7)" aria-label="Previous week">‹ Prev</button>
        <button type="button" class="btn btn-sm" @click="thisWeek()" :disabled="monday === mondayOf(today)">This week</button>
        <button type="button" class="btn btn-sm" @click="move(7)" aria-label="Next week">Next ›</button>
        <b class="hk-wk-label">{{ weekLabel(monday) }}</b>
      </div>
      <button type="button" class="btn btn-sm" :disabled="busy" @click="copyLast()">Copy last week's roster</button>
    </div>
    <div class="notice error" v-show="error">{{ error }}</div>
    <div class="notice warn" v-show="actualError">{{ actualError }}</div>

    <div class="table-wrap">
      <table class="table hk-grid">
        <thead>
          <tr>
            <th class="hk-name">Housekeeper</th>
            <th v-for="d in days" :key="d" :class="{ today: d === today }">
              <div>{{ dayLabel(d) }}</div>
              <div class="hk-dcount" v-if="jobsOn(d)">{{ jobsOn(d) + (jobsOn(d) === 1 ? ' cleaning' : ' cleanings') }}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!people.length"><td :colspan="8" class="muted">No housekeepers yet. HR adds them on Settings > Staff Accounts with the Housekeeping role.</td></tr>
          <tr v-for="p in people" :key="p.uid">
            <td class="hk-name strong">{{ p.name }}</td>
            <td v-for="d in days" :key="d" class="hk-cell" :class="{ today: d === today }">
              <button type="button" class="hk-cell-btn" @click="openEdit(p, d)" :aria-label="'Edit duty of ' + p.name + ' on ' + dayLabel(d)">
                <span class="hk-plan" v-for="(e, i) in planned(p.uid, d)" :key="i">{{ propName(e.propertyId, e.propertyName) + ' · ' + shiftLabel(e.shift) }}</span>
                <span class="hk-off" v-if="!planned(p.uid, d).length">Off</span>
                <span class="hk-act" :class="actual(p.uid, d).state" v-if="actual(p.uid, d).text">{{ actual(p.uid, d).text }}</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="small hk-legend">
      <span><i class="dot ok"></i> Clocked in where planned</span><span><i class="dot diff"></i> Clocked in somewhere else</span>
      <span><i class="dot miss"></i> Planned but no clock-in</span><span>Click a box to change the duty.</span>
    </div>

    <!-- Edit one person's duty on one day (and copy it to other days of the week) -->
    <div class="modal-back" v-show="edit" @click.self="edit = null" v-esc="() => { edit = null }">
      <form class="modal" v-if="edit" role="dialog" aria-modal="true" aria-labelledby="hkEditTitle" @submit.prevent="saveEdit()">
        <h2 id="hkEditTitle">{{ edit.name + ' · ' + dayLabel(edit.day) }}</h2>
        <div class="notice error" v-show="edit.error">{{ edit.error }}</div>
        <div class="hk-row" v-for="(r, i) in edit.rows" :key="i">
          <OptionPicker class="hk-prop" v-model="r.propertyId" :options="propOptions" label="Property" searchable />
          <OptionPicker class="hk-shift" v-model="r.shift" :options="shiftOptions" label="Shift" />
          <button type="button" class="btn btn-sm" @click="edit.rows.splice(i, 1)" :aria-label="'Remove row ' + (i + 1)">Remove</button>
        </div>
        <div class="muted small" v-if="!edit.rows.length">Off this day. Add a property to put them on duty.</div>
        <button type="button" class="btn btn-sm hk-add" @click="edit.rows.push({ propertyId: '', shift: 'full' })">+ Add property</button>
        <div class="field hk-also">
          <label>Same duty on other days this week</label>
          <div class="hk-ticks">
            <label class="hk-tick" v-for="d in days" :key="d" v-show="d !== edit.day"><input type="checkbox" :value="d" v-model="edit.also"> {{ dayLabel(d) }}</label>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="edit = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">Save duty</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { clock } from '@/pages/HR/attendance.js';
import { loadRoster, saveRosterDay, copyWeek, loadActual, propertyOfPlace, myDay, mondayOf, weekOf, addDays, dayLabel, weekLabel } from '@/lib/cleaning.js';
import OptionPicker from '@/components/OptionPicker.vue';

const me = useSession();

export default {
  components: { OptionPicker },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true }, housekeepers: { type: Array, required: true }, requests: { type: Array, required: true } },
  data() {
    const today = myDay();
    return { today, monday: mondayOf(today), roster: {}, actualMap: {}, error: '', actualError: '', busy: false, edit: null };
  },
  computed: {
    days() { return weekOf(this.monday); },
    // Housekeepers, plus anyone on this week's roster who is no longer one (so their duty still shows)
    people() {
      const list = [...this.housekeepers], seen = new Set(list.map(p => p.uid));
      for (const d of this.days) for (const e of this.roster[d] || []) if (!seen.has(e.uid)) { seen.add(e.uid); list.push({ uid: e.uid, name: e.name || 'Former staff' }); }
      return list;
    },
    propOptions() { return [{ value: '', label: 'Choose the property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))]; },
    shiftOptions() { return [{ value: 'full', label: 'Full day' }, ...this.cfg.slots.map(s => ({ value: s.id, label: s.label }))]; }
  },
  watch: { monday: { handler() { this.load(); }, immediate: true } },
  methods: {
    dayLabel, weekLabel, mondayOf,
    move(n) { this.monday = addDays(this.monday, n); },
    thisWeek() { this.monday = mondayOf(this.today); },
    async load() {
      const days = this.days;
      this.error = ''; this.actualError = '';
      try { const r = await loadRoster(days); if (days[0] === this.monday) this.roster = r; }
      catch (e) { this.error = friendlyError(e, 'load the roster'); }
      // Clock-ins: only days up to today have any
      const past = days.filter(d => d <= this.today);
      if (!past.length) { this.actualMap = {}; return; }
      try { const a = await loadActual(past); if (days[0] === this.monday) this.actualMap = a; }
      catch (e) { this.actualMap = {}; this.actualError = 'Clock-ins could not be read (' + friendlyError(e, 'read attendance') + '). Rules Draft 1.25 must be published.'; }
    },
    propName(id, fallback = '') { return this.properties.find(p => p.id === id)?.name || fallback || 'Unknown property'; },
    shiftLabel(s) { return s === 'full' ? 'Full day' : this.cfg.slots.find(x => x.id === s)?.label || s; },
    planned(uid, d) { return (this.roster[d] || []).filter(e => e.uid === uid); },
    // Cleanings that day (not rejected or cancelled)
    jobsOn(d) { return this.requests.filter(r => r.date === d && ['pending', 'assigned', 'done'].includes(r.status)).length; },
    // Where they clocked in: text and state (ok | diff | miss | '')
    actual(uid, d) {
      const list = this.actualMap[`${uid}_${d}`] || [], plan = this.planned(uid, d);
      if (!list.length) return plan.length && d < this.today ? { text: 'No clock-in', state: 'miss' } : { text: '', state: '' };
      const where = list.map(s => {
        const pid = propertyOfPlace(s.place, this.cfg.placeMap, this.properties);
        return { pid, text: (pid ? this.propName(pid) : s.inArea === false ? 'Off-site' : (s.place || 'Unknown place')) + ' ' + clock(s.clockIn) };
      });
      const state = !plan.length ? '' : where.some(w => w.pid && plan.some(e => e.propertyId === w.pid)) ? 'ok' : 'diff';
      return { text: 'In: ' + where.map(w => w.text).join(', '), state };
    },
    openEdit(p, d) {
      this.edit = { uid: p.uid, name: p.name, day: d, rows: this.planned(p.uid, d).map(e => ({ propertyId: e.propertyId, shift: e.shift || 'full' })), also: [], error: '' };
    },
    async saveEdit() {
      const e = this.edit; e.error = '';
      if (e.rows.some(r => !r.propertyId)) { e.error = 'Choose a property on every row, or remove the empty row.'; return; }
      const rows = e.rows.map(r => ({ uid: e.uid, name: e.name, propertyId: r.propertyId, propertyName: this.propName(r.propertyId), shift: r.shift || 'full' }));
      this.busy = true;
      try {
        // Read the days again first, so a change someone else just made to other people is kept
        const targets = [e.day, ...e.also];
        const fresh = await loadRoster(targets);
        for (const d of targets) await saveRosterDay(d, [...(fresh[d] || []).filter(x => x.uid !== e.uid), ...rows], me);
        this.edit = null;
        toast('Duty saved');
        await this.load();
      } catch (err) { e.error = friendlyError(err, 'save the duty'); }
      this.busy = false;
    },
    async copyLast() {
      const ok = await askConfirm({ title: "Copy last week's roster?", message: 'Days of this week that already have a roster are left as they are. Only empty days are filled.', confirmText: 'Copy' });
      if (!ok) return;
      this.busy = true;
      try { const n = await copyWeek(addDays(this.monday, -7), this.monday, me); toast(n ? `${n} ${n === 1 ? 'day' : 'days'} copied` : 'Nothing to copy'); await this.load(); }
      catch (e) { this.error = friendlyError(e, 'copy the roster'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-week { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.hk-wk-label { margin-left: 6px; }
.hk-grid th, .hk-grid td { vertical-align: top; }
.hk-grid th.today, .hk-grid td.today { background: var(--accent-soft); }
.hk-name { position: sticky; left: 0; background: var(--surface); z-index: 1; min-width: 140px; }
thead .hk-name { background: var(--head); }
.hk-dcount { font-size: 11.5px; color: var(--text-2); font-weight: 400; margin-top: 2px; }
.hk-cell { padding: 4px !important; min-width: 130px; }
.hk-cell-btn { display: flex; flex-direction: column; gap: 3px; width: 100%; min-height: 52px; padding: 6px 8px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--text); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.hk-cell-btn:hover { border-color: var(--border); background: var(--surface); }
.hk-plan { font-weight: 600; }
.hk-off { color: var(--muted); }
.hk-act { font-size: 11.5px; color: var(--text-2); }
.hk-act.ok { color: var(--green); }
.hk-act.diff { color: var(--amber); }
.hk-act.miss { color: var(--red); }
.hk-legend { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 10px; color: var(--text-2); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; }
.dot.ok { background: var(--green); } .dot.diff { background: var(--amber); } .dot.miss { background: var(--red); }
.hk-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.hk-prop { flex: 2; min-width: 0; }
.hk-shift { flex: 1; min-width: 0; }
.hk-add { margin: 4px 0 14px; }
.hk-also { margin-top: 6px; }
.hk-ticks { display: flex; flex-wrap: wrap; gap: 6px; }
.hk-tick { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; font-size: 13px; }
.hk-tick:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
@media (max-width: 640px) {
  .hk-row { flex-wrap: wrap; }
  .hk-prop { flex-basis: 100%; }
}
</style>
