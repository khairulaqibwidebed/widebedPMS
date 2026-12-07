<template>
  <div class="modal-back" @click.self="tryClose" v-esc="tryClose">
  <form class="modal hk-set" role="dialog" aria-modal="true" aria-labelledby="hkSetTitle" @submit.prevent="save()">
    <!-- 1 Dec 2026 (redesign): labelled inputs, day toggle buttons.
         2 Dec 2026: a popup opened by the Settings gear (Housekeeping.vue). One section at a time under tabs (same look as
         Today / Plan / Points); Save settings saves every tab (a dot = changes not saved there). Closing with changes asks first. -->
    <div class="hk-set-head">
      <h2 id="hkSetTitle">Housekeeping settings</h2>
      <button type="button" class="icon-btn" aria-label="Close" @click="tryClose">&times;</button>
    </div>
    <div class="tabs hk-secs" role="tablist" aria-label="Housekeeping settings">
      <button v-for="x in SECS" :key="x.key" type="button" role="tab" :class="{ on: sec === x.key }" :aria-selected="String(sec === x.key)" @click="sec = x.key">
        {{ x.label }}<span class="hk-dot" v-if="secDirty[x.key]" aria-label="not saved"></span>
      </button>
    </div>
    <div class="hk-set-body">
    <div class="notice error" v-show="error">{{ error }}</div>

    <section class="card hk-card hk-when" v-show="sec === 'when'">
      <h3 class="hk-sub-h">Time slots</h3>
      <p class="hk-soft">What tenants pick on the tenant portal, and the shifts on the duty calendar.</p>
      <div class="hk-slot" v-for="(s, i) in f.slots" :key="'s' + i">
        <!-- 2 Dec 2026: "Name" / "Time" labels only on the first row (the rest have them for screen readers) -->
        <div class="field"><label v-if="i === 0" :for="'hkSlotN' + i">Name</label>
          <input class="input" :id="'hkSlotN' + i" v-model="s.label" maxlength="40" placeholder="e.g. AM" :aria-label="'Slot ' + (i + 1) + ' name'"></div>
        <div class="field"><label v-if="i === 0" :for="'hkSlotT' + i">Time</label>
          <input class="input" :id="'hkSlotT' + i" v-model="s.time" maxlength="60" placeholder="e.g. 9:00 AM to 1:00 PM" :aria-label="'Time for ' + (s.label || 'slot ' + (i + 1))"></div>
        <button type="button" class="hk-trash" :disabled="f.slots.length <= 1" @click="f.slots.splice(i, 1)" :aria-label="'Remove slot ' + (s.label || i + 1)" :title="f.slots.length <= 1 ? 'Keep at least one' : 'Remove'"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
      </div>
      <button type="button" class="btn" :disabled="f.slots.length >= 10" @click="f.slots.push({ label: '', time: '' })">+ Add slot</button>
    </section>

    <section class="card hk-card hk-when" v-show="sec === 'when'">
      <h3 class="hk-sub-h">Days tenants can pick</h3>
      <p class="hk-soft">Highlighted days are open for cleaning. Click a day to open or close it.</p>
      <div class="hk-days" role="group" aria-label="Days tenants can pick">
        <button type="button" class="hk-day" v-for="d in [7, 1, 2, 3, 4, 5, 6]" :key="d" :class="{ on: f.days.includes(d) }" :aria-pressed="String(f.days.includes(d))" @click="toggleDay(d)">
          <b>{{ DAY_SHORT[d] }}</b><span>{{ f.days.includes(d) ? 'Open' : 'Closed' }}</span>
        </button>
      </div>
    </section>

    <section class="card hk-card hk-when" v-show="sec === 'when'">
      <h3 class="hk-sub-h">Booking window</h3>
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
    <!-- In a div: v-show on the component itself did not hide it (its template starts with a comment, so it has no single root) -->
    <div v-show="sec === 'capacity'"><HkCapacity ref="capCard" :properties="properties" :cap="cap" @cap="(id, d) => $emit('cap', id, d)" @dirty="v => capDirty = v" /></div>

    <section class="card hk-card" v-show="sec === 'types'">
      <div class="card-head"><h2>Cleaning types and points</h2></div>
      <!-- 2 Dec 2026: price. Standard cleaning = the base (the branch's price for the unit type, Branch Management), locked.
           Other types: base + their price (a minus number takes it off). -->
      <p class="hk-soft">Standard cleaning is the base price: the branch's price for the unit type (Settings &gt; Branch Management), e.g. RM100, or RM150 for 3+ bedrooms. To change it, open a branch there, then Payment.
        Other types add their price to it; a minus number takes it off. The housekeeper gets the points when the cleaning is done.</p>
      <div class="hk-type" v-for="(t, i) in f.types" :key="'t' + i" :class="{ base: t.id === BASE_TYPE }">
        <!-- 2 Dec 2026: the labels only on the first row (the rest have them for screen readers) -->
        <div class="field"><label v-if="i === 0" :for="'hkTypeN' + i">Cleaning type</label>
          <input class="input" :id="'hkTypeN' + i" v-model="t.label" maxlength="60" placeholder="e.g. Deep clean" :disabled="t.id === BASE_TYPE" :aria-label="'Cleaning type ' + (i + 1)"></div>
        <!-- Hover tooltip on the price (2 Dec 2026) -->
        <div class="field hk-price" :data-tip="t.id === BASE_TYPE ? 'The base price for the unit type, set in Branch Management. Click to change it.'
          : 'Type 50 to add RM50 to the base price, or -20 to take RM20 off. You can also click the + or - to switch.'"><label v-if="i === 0" :for="'hkTypeR' + i">Price (RM)</label>
          <!-- 2 Dec 2026: the base is set per branch and unit type in Branch Management (Payment tab). Same tab; unsaved changes ask first. -->
          <!-- 2 Dec 2026: Standard shows the base range (click: Branch Management) -->
          <button type="button" class="hk-base hk-total" v-if="t.id === BASE_TYPE" :id="'hkTypeR' + i" @click="goBase"><b>{{ rangeText(0) }}</b></button>
          <!-- Other types: the amount added to the base (50) or taken off (-20), typed straight in -->
          <!-- 2 Dec 2026: a bold + or - in front (click it to switch); the box holds the amount. Typing a minus number also switches to -. -->
          <div class="hk-sign" v-else>
            <button type="button" class="hk-sign-btn" :class="{ neg: isNeg(t, i) }" @click="flipSign(t, i)"
              :aria-label="(isNeg(t, i) ? 'Takes off the base price' : 'Adds to the base price') + ', click to switch'">{{ isNeg(t, i) ? '-' : '+' }}</button>
            <!-- While typing, the box keeps exactly what is typed (-50 stays -50); after, it shows the amount next to the sign -->
            <input class="input" :id="'hkTypeR' + i" type="number" min="-1000" max="1000" step="0.01" placeholder="0"
              :value="typing.i === i ? typing.raw : (t.price ? Math.abs(t.price) : '')"
              @focus="typing = { i, raw: t.price ? String(t.price) : '' }" @blur="typing = { i: null, raw: '' }"
              @input="setPrice(t, i, $event.target.value)" :aria-label="'Amount for ' + (t.label || 'cleaning type ' + (i + 1))"></div></div>
        <div class="field hk-pts"><label v-if="i === 0" :for="'hkTypeP' + i">Points</label>
          <input class="input" :id="'hkTypeP' + i" type="number" min="0" max="1000" v-model.number="t.points" :aria-label="'Points for ' + (t.label || 'cleaning type ' + (i + 1))"></div>
        <button type="button" class="hk-trash" :disabled="t.id === BASE_TYPE" @click="f.types.splice(i, 1)" :aria-label="'Remove type ' + (t.label || i + 1)" :title="t.id === BASE_TYPE ? 'The base price, cannot be removed' : 'Remove'"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
      </div>
      <button type="button" class="btn" :disabled="f.types.length >= 10" @click="f.types.push({ label: '', points: 10, price: 0 })">+ Add type</button>
    </section>

    <section class="card hk-card" v-show="sec === 'places'">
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

    </div>
    <div class="hk-foot">
      <span class="hk-soft" v-if="dirty">You have changes that are not saved.</span>
      <span class="hk-soft" v-else-if="cfg.updatedByName">Last saved by {{ cfg.updatedByName }}</span>
      <span class="hk-foot-btns">
        <button type="button" class="btn" :disabled="busy || !dirty" @click="discard()">Discard changes</button>
        <button class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save settings' }}</button>
      </span>
    </div>
  </form>
  </div>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import { loadConfig as loadAttendanceConfig } from '@/pages/HR/attendance.js';
import { saveHkConfig, propertyOfPlace, DAY_SHORT, BASE_TYPE } from '@/lib/cleaning.js';
import { loadBaseRange } from '@/lib/branch-pay.js';
import OptionPicker from '@/components/OptionPicker.vue';
import HkCapacity from './HkCapacity.vue';

const me = useSession();
const copy = c => JSON.parse(JSON.stringify(c));
// 2 Dec 2026: Time slots, Days tenants can pick and Booking window share one tab ("When tenants can book")
const SECS = [{ key: 'when', label: 'When tenants can book' },
  { key: 'capacity', label: 'Cleanings per session' }, { key: 'types', label: 'Types and points' }, { key: 'places', label: 'Attendance locations' }];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Which tab a save error is about, so it opens there
const errSec = m => (/^[^:]+: The (hard|soft)/.test(m) ? 'capacity' : /slot/i.test(m) ? 'when' : /cleaning type|Points for|Price for/i.test(m) ? 'types'
  : /day of the week|notice|ahead/i.test(m) ? 'when' : '');

export default {
  components: { OptionPicker, HkCapacity },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true }, cap: { type: Object, default: () => ({}) } },
  emits: ['saved', 'cap', 'close'],
  data() { return { DAY_SHORT, BASE_TYPE, f: copy(this.cfg), places: [], placesLoading: true, busy: false, error: '', capDirty: false, SECS, sec: 'when', base: { min: 100, max: 150 }, negRow: {}, typing: { i: null, raw: '' } }; },
  computed: {
    // Anything changed since the last save (or since the page opened)
    cfgDirty() { return JSON.stringify(this.f) !== JSON.stringify(this.cfg); },
    dirty() { return this.cfgDirty || this.capDirty; },
    secDirty() {
      const f = this.f, c = this.cfg;
      return { when: !same(f.slots, c.slots) || !same(f.days, c.days) || f.noticeDays !== c.noticeDays || f.aheadDays !== c.aheadDays || f.note !== c.note,
        capacity: this.capDirty, types: !same(f.types, c.types), places: !same(f.placeMap, c.placeMap) };
    }
  },
  async created() {
    loadBaseRange().then(r => { this.base = r; }).catch(() => {});   // the totals' base range (2 Dec 2026)
    try { const a = await loadAttendanceConfig(); this.places = (a.places || []).map(p => p.name).filter(Boolean); }
    catch (e) { console.warn('Attendance locations:', e); }
    this.placesLoading = false;
  },
  // 3 Dec 2026: on a phone the tab row scrolls sideways; keep the chosen tab fully in view
  watch: { sec() { this.$nextTick(this.showTab); } },
  methods: {
    showTab() {
      const row = this.$el?.querySelector?.('.hk-secs'), on = row?.querySelector('.on');
      if (!row || !on || row.scrollWidth <= row.clientWidth) return;
      const r = row.getBoundingClientRect(), b = on.getBoundingClientRect();
      if (b.left < r.left || b.right > r.right) row.scrollBy({ left: b.left - r.left - (r.width - b.width) / 2, behavior: 'smooth' });
    },
    // Open or close a day (kept in Mon to Sun order)
    toggleDay(d) { this.f.days = this.f.days.includes(d) ? this.f.days.filter(x => x !== d) : [...this.f.days, d].sort((a, b) => a - b); },
    setPlace(pl, v) { this.f.placeMap = { ...this.f.placeMap, [pl]: v }; if (!v) delete this.f.placeMap[pl]; },
    // "Matched by name: X" as the empty choice when the name matches a property
    placeOptions(pl) {
      const auto = propertyOfPlace(pl, {}, this.properties), name = this.properties.find(p => p.id === auto)?.name;
      return [{ value: '', label: name ? `Matched by name: ${name}` : 'Not a property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))];
    },
    // Close the popup; with unsaved changes, ask first
    async tryClose() {
      if (this.busy) return;
      if (this.dirty && !(await askConfirm({ title: 'Discard your changes?', message: 'You have settings that are not saved.', confirmText: 'Discard', danger: true }))) return;
      this.$emit('close');
    },
    // Go to Branch Management (where the base prices are); with unsaved changes, ask first
    // "RM150" or "RM150 to RM200" (base range + the type's price, never below 0)
    rangeText(add) {
      const a = Number(add) || 0, lo = Math.max(0, this.base.min + a), hi = Math.max(0, this.base.max + a);
      const rm = n => 'RM' + (Number.isInteger(n) ? n : n.toFixed(2));
      return lo === hi ? rm(lo) : rm(lo) + ' to ' + rm(hi);
    },
    // Price sign: + adds to the base, - takes off (negRow keeps a - chosen while the amount is still empty)
    isNeg(t, i) { const n = Number(t.price) || 0; return n < 0 || (n === 0 && !!this.negRow[i]); },
    flipSign(t, i) { const neg = !this.isNeg(t, i); this.negRow = { ...this.negRow, [i]: neg }; const n = Math.abs(Number(t.price) || 0); t.price = n ? (neg ? -n : n) : 0;
      if (this.typing.i === i) this.typing = { i, raw: t.price ? String(t.price) : '' }; },
    setPrice(t, i, v) {
      if (this.typing.i === i) this.typing = { i, raw: v };
      if (v === '' || v == null) { t.price = 0; return; }
      const n = Number(v); if (!Number.isFinite(n)) return;
      // What is typed decides: a minus number = take off, a normal number = add (2 Dec 2026)
      this.negRow = { ...this.negRow, [i]: n < 0 };
      t.price = n;
    },
    async goBase() {
      if (this.busy) return;
      if (this.dirty && !(await askConfirm({ title: 'Leave without saving?', message: 'You have settings that are not saved. They will be lost.', confirmText: 'Leave', danger: true }))) return;
      this.$router.push('/Settings/branches');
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
      } catch (e) {
        this.error = e.message && !e.code ? e.message : friendlyError(e, 'save the settings');
        const s = errSec(e.message || ''); if (s) this.sec = s;
      }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-set { font-size: 14px; max-width: 1100px; display: flex; flex-direction: column; height: min(720px, calc(100vh - 8vh - 2rem)); padding: 0; overflow: hidden; }
.hk-set-head { display: flex; justify-content: space-between; align-items: center; padding: 1.25rem 1.5rem 0.25rem; }
.hk-set-head h2 { margin: 0; }
.hk-set .hk-secs { margin: 0; padding: 0 1rem; overflow-x: auto; flex: none; flex-wrap: nowrap; }
.hk-set .hk-secs button { white-space: nowrap; flex: none; }
.hk-set-body { flex: 1; min-height: 0; overflow-y: auto; padding: 1.25rem 1.5rem; }
/* Inside the popup the sections are plain (no card in a card); the tab already names the section */
.hk-set-body :deep(.hk-card) { border: 0; box-shadow: none; padding: 0; margin: 0; background: none; }
.hk-set-body :deep(.card-head) { display: none; }
/* The three parts of "When tenants can book": a heading each, a line between them */
.hk-sub-h { margin: 0 0 4px; font-size: 15px; }
.hk-set-body .hk-when + .hk-when { margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--border); }
.hk-set .btn { height: 2.5rem; font-size: 14px; }
.hk-set .field label { font-size: 14px; }
.hk-set .input { font-size: 14px; }
.hk-card { margin-bottom: 16px; }
.hk-secs { margin-bottom: 14px; flex-wrap: wrap; }
.hk-dot { display: inline-block; width: 7px; height: 7px; margin-left: 6px; border-radius: 50%; background: var(--accent); vertical-align: middle; }
.hk-card .card-head { margin-bottom: 4px; }
.hk-soft { color: var(--text-2); }
.hk-card > p { margin: 0 0 14px; }
.hk-hint { font-size: 14px; color: var(--muted); }
/* Time slots and cleaning types: labelled inputs side by side, Remove at the end */
.hk-slot, .hk-type { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto; gap: 12px; align-items: end; margin-bottom: 4px; }
.hk-type { grid-template-columns: minmax(0, 1fr) minmax(8rem, 210px) minmax(6rem, 120px) auto; }   /* 3 Dec 2026: price and points shrink on tablets */
/* Price: Standard = "Base price" (locked); others +/- RM */
.hk-base { width: 100%; font-family: inherit; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 2.75rem; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px;
  color: var(--accent); font-size: 13px; font-weight: 600; background: var(--surface, #fff); text-decoration: none; white-space: nowrap; transition: border-color .15s ease, background .15s ease; }
.hk-base:hover { border-color: var(--accent); background: var(--accent-soft); }
/* After saving, the PMS flashes the button green with a tick (app.css .btn.is-done). Here it keeps the theme colour (2 Dec 2026). */
.hk-foot .btn-primary.is-done { background: var(--accent) !important; border-color: var(--accent) !important; }
.hk-sign { display: flex; align-items: stretch; }
.hk-sign-btn { flex: none; width: 2.75rem; border: 1px solid var(--border); border-right: 0; border-radius: 10px 0 0 10px; background: var(--head, #f6f7f9);
  font: inherit; font-size: 18px; font-weight: 800; color: var(--accent); cursor: pointer; transition: background .15s ease; }
.hk-sign-btn:hover { background: var(--accent-soft); }
.hk-sign .input { border-radius: 0 10px 10px 0; min-width: 0; }
.hk-total { color: var(--text); font-weight: 400; justify-content: flex-start; }   /* the total only (2 Dec 2026) */
/* Tooltip above the price box on hover / focus */
.hk-price { position: relative; }
.hk-price::after { content: attr(data-tip); position: absolute; left: 50%; bottom: calc(100% - 4px); transform: translate(-50%, 4px); z-index: 20; width: 240px; padding: 8px 10px;
  border-radius: 8px; background: var(--text, #1f2937); color: var(--surface, #fff); font-size: 12px; font-weight: 400; line-height: 1.4; text-align: left;
  opacity: 0; pointer-events: none; transition: opacity .15s ease, transform .15s ease; }
.hk-price:hover::after, .hk-price:focus-within::after { opacity: 1; transform: translate(-50%, 0); }
.hk-total b { font-weight: 700; font-size: 13px; }
.hk-total small { font-size: 12px; color: var(--text-2); }
.hk-total:hover small { color: var(--accent); }
.hk-rm { position: relative; }
.hk-rm span { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-2); font-size: 12px; pointer-events: none; }
.hk-rm .input { padding-left: 38px; }
.hk-type.base .input:disabled { background: var(--head, #f6f7f9); color: var(--text); }
.hk-remove { margin-bottom: 1rem; }
/* 2 Dec 2026: Remove is a small bin icon */
.hk-trash { width: 2.25rem; height: 2.25rem; margin-bottom: calc(1rem + 2px); display: inline-grid; place-items: center; border: 0; border-radius: 8px; background: none; color: var(--text-2); cursor: pointer; transition: background .15s ease, color .15s ease; }
.hk-trash:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); }
.hk-trash:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.hk-trash:disabled { opacity: .35; cursor: default; }
.hk-type .hk-trash, .hk-slot .hk-trash { margin-bottom: calc(8px + 2px); }
/* Types: labels on the first row only, so the rows sit closer together */
.hk-type .field, .hk-slot .field { margin-bottom: 8px; } .hk-type .hk-remove { margin-bottom: 8px; }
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
.hk-pick { flex: none; width: 340px; max-width: 100%; }
/* The picker button sizes to its text by default; keep every one 340px, open or closed */
.hk-pick :deep(.op-btn) { width: 100%; }
.hk-pick :deep(.op-val) { max-width: none; display: block; }
.hk-pick :deep(.op-pop) { width: 100%; max-width: none; }
/* Save bar stays in view at the bottom while scrolling */
.hk-foot { flex: none; border-radius: 0 !important; border-width: 1px 0 0 !important; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 12px 16px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
.hk-foot-btns { display: flex; gap: 8px; margin-left: auto; }
@media (max-width: 640px) {
  .hk-slot, .hk-type { grid-template-columns: 1fr; gap: 0; padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid var(--border); }
  .hk-remove { width: 100%; margin-bottom: 0; }
  .hk-trash { justify-self: end; margin-bottom: 0; }
  .hk-days { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .hk-two { grid-template-columns: 1fr; gap: 0; }
  .hk-place-row { flex-wrap: wrap; }
  .hk-place { flex-basis: 100%; }
  .hk-foot-btns { width: 100%; }
  .hk-foot-btns .btn { flex: 1; }
}
</style>
