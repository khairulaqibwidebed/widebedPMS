<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy || placesLoading"></div>
    <!-- 30 Nov 2026 (Khairul): Aircon Service records. Directors, Branch Directors, Operations and the "Maintenance" role
         (lib/aircon.js). Everyone here adds and edits; only Directors delete. Rules: airconServices (Draft 1.19).
         30 Nov 2026 (Khairul): no records table. Every property is a drop-down of its units: last service, by whom, next
         service (last + 6 months) and status. A unit opens its service history. -->
    <div class="page-head">
      <div>
        <h1>Aircon Service</h1>
        <div class="sub">Each unit's last aircon service, who did it and when the next is due (6 months later).</div>
      </div>
      <button class="btn btn-primary" @click="openForm()">+ Add service record</button>
    </div>

    <div class="notice error" v-show="error">{{ error }}</div>

    <!-- 30 Nov 2026 (Khairul): totals. One aircon per unit for now (a unit's "aircons" number, when staff add it later, counts instead).
         Serviced = OK + Due soon; Due for service = Overdue + Never serviced. A box filters the list below; click again to show all. -->
    <div class="kpis k3">
      <button type="button" class="card kpi kpi-link" :class="{ on: !filter }" @click="setFilter('')"><div class="label">Total aircons</div><div class="value">{{ totals.all }}</div><div class="hint">{{ totals.units + (totals.units === 1 ? ' unit in ' : ' units in ') + props.length + (props.length === 1 ? ' property' : ' properties') }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'serviced' }" @click="setFilter('serviced')"><div class="label">Serviced</div><div class="value">{{ totals.serviced }}</div><div class="hint">Serviced in the last 6 months</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'due' }" @click="setFilter('due')"><div class="label">Due for service</div><div class="value" :class="{ alert: totals.due }">{{ totals.due }}</div><div class="hint">{{ totals.overdue + ' overdue · ' + totals.never + ' never serviced' }}</div></button>
    </div>

    <section class="card">
      <div class="ac-tools">
        <input class="input search" type="search" placeholder="Search property or unit" v-model="search" aria-label="Search property or unit">
        <button type="button" class="btn" v-show="shownProps.length" @click="toggleAll()">{{ allOpen ? 'Close all' : 'Open all' }}</button>
      </div>
      <Transition name="ac-fade">
        <div class="ac-showing" v-if="filter">
          <span>{{ 'Showing: ' + (filter === 'due' ? 'Due for service' : 'Serviced') }}</span>
          <button type="button" class="btn btn-sm" @click="setFilter('')">Clear</button>
        </div>
      </Transition>

      <div class="muted ac-empty" v-if="placesLoading && !props.length">Loading properties…</div>
      <div class="muted ac-empty" v-else-if="!props.length">No properties on your staff record. Ask a Director to add them on Settings > Staff.</div>
      <div class="muted ac-empty" v-else-if="!shownProps.length">{{ filter && !q ? (filter === 'due' ? 'Nothing is due for service.' : 'No aircon has been serviced in the last 6 months.') : 'No property or unit matches this search.' }}</div>

      <!-- Animations (30 Nov 2026): properties fade in as a search or box brings them in; units slide open; rows come in one after another -->
      <TransitionGroup tag="div" name="ac-list">
      <div class="ac-prop" v-for="p in shownProps" :key="p.id" :class="{ open: isOpen(p.id) }">
        <button type="button" class="ac-prop-head" :aria-expanded="String(isOpen(p.id))" @click="toggle(p.id)">
          <svg class="ac-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
          <span class="ac-prop-name">{{ p.name }}</span>
          <span class="small ac-sum">{{ propLine(p.id) }}</span>
          <span class="ac-pills">
            <span class="pill red" v-if="countOf(p.id, 'overdue')">{{ countOf(p.id, 'overdue') + ' overdue' }}</span>
            <span class="pill amber" v-if="countOf(p.id, 'soon')">{{ countOf(p.id, 'soon') + ' due soon' }}</span>
            <span class="pill grey" v-if="countOf(p.id, 'never')">{{ countOf(p.id, 'never') + ' never serviced' }}</span>
          </span>
        </button>
        <Transition name="ac-drop">
        <div class="ac-units" v-if="isOpen(p.id)">
          <div class="ac-row ac-row-head" v-if="unitsOf(p).length"><span>Unit</span><span>Last service</span><span>By</span><span>Next service</span><span>Status</span></div>
          <!-- No aria-label: the hidden prefix plus the row's text is read out, so last / next service and status are heard too -->
          <button type="button" class="ac-row" v-for="(u, i) in unitsOf(p)" :key="u.id" @click="openUnit(u)" :style="{ '--i': Math.min(i, 12) }">
            <span class="strong ac-u" data-l="Unit"><span class="ac-sr">Service history of </span>{{ u.unitCode }}<span class="ac-qty" v-if="stateOf(u.id).total > 1">{{ ' · ' + stateOf(u.id).total + ' aircons' }}</span></span>
            <span class="ac-l" data-l="Last service">{{ lastOf(u.id) ? dmy(lastOf(u.id).serviceDate) : '—' }}</span>
            <span class="ac-b" data-l="By">{{ lastOf(u.id) ? staffNames(lastOf(u.id)) : '—' }}</span>
            <span class="ac-n" data-l="Next service">{{ stateOf(u.id).next ? dmy(stateOf(u.id).next) : '—' }}</span>
            <!-- The worst status among the unit's aircons; "2 of 5 serviced" when only some are done -->
            <span class="ac-s" data-l="Status"><span class="pill" :class="STATUS[statusOf(u.id)].color">{{ STATUS[statusOf(u.id)].label }}</span><span class="ac-part" v-if="partly(u.id)">{{ stateOf(u.id).serviced + ' of ' + stateOf(u.id).total + ' serviced' }}</span></span>
          </button>
          <div class="muted ac-empty" v-if="!unitsOf(p).length">{{ filter ? 'No units in this property match this filter.' : 'No units in this property.' }}</div>
        </div>
        </Transition>
      </div>
      </TransitionGroup>
    </section>

    <!-- One unit's service history (newest first): add, edit; Directors delete from the edit popup -->
    <div class="modal-back" v-show="hist" @click.self="hist = null" v-esc="() => { hist = null }">
      <template v-if="hist">
        <div class="modal ac-hist" role="dialog" aria-modal="true" aria-labelledby="acHistTitle">
          <h2 id="acHistTitle"><span class="ac-sr">Service history of </span>{{ hist.unitCode }}</h2>
          <!-- st = this unit's aircons; same = more than one aircon and all last serviced on the same day (then the dates show once, here) -->
          <template v-for="st in [stateOf(hist.id)]" :key="'st'">
          <template v-for="same in [st.list.length > 1 && !!st.list[0].last && st.list.every(a => a.last && a.last.serviceDate === st.list[0].last.serviceDate)]" :key="'same'">
          <div class="small ac-hist-sub">{{ propName(hist.propertyId) }}<template v-if="same">{{ ' · last service ' + dmy(st.list[0].last.serviceDate) + ' · next ' + dmy(st.list[0].next) }}</template><template v-else-if="st.next">{{ ' · next service ' + dmy(st.next) }}</template></div>
          <!-- 30 Nov 2026 (Khairul): two tabs, Service history first, then Aircons (histTab). Same underline tabs as the unit popup on Properties (app.css .tabs). -->
          <div class="tabs ac-tabs" role="tablist" aria-label="Unit details">
            <button type="button" role="tab" id="acTabHist" aria-controls="acPanelHist" :class="{ on: histTab === 'history' }" :aria-selected="String(histTab === 'history')" @click="histTab = 'history'">{{ 'Service history (' + histRows.length + ')' }}</button>
            <button type="button" role="tab" id="acTabAc" aria-controls="acPanelAc" :class="{ on: histTab === 'aircons' }" :aria-selected="String(histTab === 'aircons')" @click="histTab = 'aircons'">{{ 'Aircons (' + st.total + ')' }}</button>
          </div>
          <!-- 30 Nov 2026 (Khairul): the unit's aircons by name, each with its own last / next service (units/{id}.airconList, rules
               Draft 1.21). Directors, Branch Directors, Operations and Maintenance add, rename and remove them. -->
          <div class="ac-acs" v-if="histTab === 'aircons'" role="tabpanel" id="acPanelAc" aria-labelledby="acTabAc">
            <div class="ac-acs-head">
              <span class="small ac-acs-note">{{ acNote() }}</span>
              <button type="button" class="btn btn-sm ac-edit" v-if="!acEd" @click="editAircons()">Edit aircons</button>
            </div>
            <template v-if="!acEd">
              <div class="ac-ac" v-for="a in st.list" :key="a.id" :class="{ 'no-dates': same }">
                <span class="ac-ac-name">{{ a.name }}</span>
                <span class="small ac-ac-dates" v-if="!same">{{ a.last ? 'Last ' + dmy(a.last.serviceDate) + ' · next ' + dmy(a.next) : 'No service yet' }}</span>
                <span class="pill" :class="STATUS[a.status].color">{{ STATUS[a.status].label }}</span>
              </div>
            </template>
            <template v-else>
              <div class="notice error" v-show="acEd.error">{{ acEd.error }}</div>
              <div class="ac-ac-ed" v-for="(a, i) in acEd.list" :key="a.id">
                <input class="input" v-model="a.name" maxlength="40" placeholder="e.g. Master bedroom" aria-label="Aircon name">
                <button type="button" class="btn btn-sm ac-ed-btn" :disabled="acEd.list.length <= 1" @click="acEd.list.splice(i, 1)" :aria-label="'Remove ' + (a.name || 'this aircon')">Remove</button>
              </div>
              <div class="ac-ac-ed">
                <input class="input" v-model="acEd.newName" maxlength="40" placeholder="New aircon's name, e.g. Bedroom 2" aria-label="New aircon's name" @keydown.enter.prevent="addAircon()">
                <button type="button" class="btn btn-sm ac-ed-btn" :disabled="acEd.list.length >= MAX_AIRCONS" @click="addAircon()">+ Add aircon</button>
              </div>
              <div class="ac-acs-foot">
                <button type="button" class="btn btn-sm" @click="acEd = null">Cancel</button>
                <button type="button" class="btn btn-sm btn-primary" :disabled="busy" @click="saveAircons()">Save aircons</button>
              </div>
            </template>
          </div>
          <div v-else role="tabpanel" id="acPanelHist" aria-labelledby="acTabHist">
          <div class="ac-empty ac-soft" v-if="!histRows.length">No aircon service recorded for this unit yet.</div>
          <div class="ac-rec" v-for="(r, i) in histRows" :key="r.id" :style="{ '--i': Math.min(i, 8) }">
            <div class="ac-rec-top">
              <b>{{ dmy(r.serviceDate) }}</b>
              <span class="small ac-soft">{{ staffNames(r) }}</span>
              <button type="button" class="btn btn-sm ac-edit" @click="openForm(r)" :aria-label="'Edit record of ' + dmy(r.serviceDate)">Edit record</button>
            </div>
            <div class="small ac-soft ac-rec-acs">{{ recAircons(r) }}</div>
            <div class="ac-rec-notes" v-if="r.notes">{{ r.notes }}</div>
            <div class="small ac-soft">{{ 'Recorded by ' + (r.createdByName || '—') + (r.updatedByName && r.updatedBy !== r.createdBy ? ' · edited by ' + r.updatedByName : '') }}</div>
          </div>
          </div>
          </template>
          </template>
          <div class="modal-foot">
            <button type="button" class="btn" @click="hist = null">Close</button>
            <!-- Hidden while the aircons are being edited, so "Save aircons" is the only main button -->
            <button type="button" class="btn btn-primary" v-if="!acEd" @click="openForm(null, hist)">+ Add service</button>
          </div>
        </div>
      </template>
    </div>

    <!-- Add / edit popup -->
    <div class="modal-back" v-show="form" @click.self="closeForm()" v-esc="() => closeForm()">
      <template v-if="form">
        <form class="modal" role="dialog" aria-modal="true" aria-labelledby="acFormTitle" @submit.prevent="save()">
          <h2 id="acFormTitle">{{ form.id ? 'Edit service record' : 'Add service record' }}</h2>
          <div class="notice error" v-show="form.error">{{ form.error }}</div>
          <div class="field"><label class="req" id="acPropLbl">Property</label>
            <OptionPicker class="full-pick" v-model="form.propertyId" :options="propertyOptions" label="Property" searchable @change="propertyPicked()" aria-labelledby="acPropLbl" /></div>
          <div class="field"><label class="req" id="acUnitLbl">Unit</label>
            <OptionPicker class="full-pick" v-model="form.unitId" :options="unitOptions" label="Unit" searchable :disabled="!form.propertyId" aria-labelledby="acUnitLbl" /></div>
          <!-- One tick per aircon, all ticked to start: untick the ones not done (Draft 1.21) -->
          <div class="field" v-if="form.unitId && formAircons.length">
            <label class="req" id="acTickLbl">Aircons serviced</label>
            <div class="ac-ticks" role="group" aria-labelledby="acTickLbl">
              <label class="ac-tick" v-for="a in formAircons" :key="a.id"><input type="checkbox" :value="a.id" v-model="form.airconIds"> {{ a.name }}</label>
            </div>
            <div class="small ac-tick-note">{{ formAircons.length === 1 && formAircons[0].placeholder ? "Name this unit's aircons in its popup to tick them one by one." : 'Untick the ones not done.' }}</div>
          </div>
          <!-- Malaysia time: today by default, past dates allowed, never a future date -->
          <FormField id="acDate" label="Date of service" type="date" v-model="form.serviceDate" :max="today()" req />
          <div class="field"><label class="req" id="acStaffLbl">Staff doing the maintenance</label>
            <PeoplePicker v-model="form.staffUids" :people="staffFor" :known="form.known" placeholder="Search Maintenance staff" :empty-text="staffNote()" aria-labelledby="acStaffLbl" /></div>
          <div class="field"><label for="acNotes">Notes</label>
            <textarea class="input" id="acNotes" style="height:88px" v-model="form.notes" maxlength="1000" placeholder="e.g. Chemical wash, gas top-up in master bedroom"></textarea></div>
          <div class="modal-foot">
            <button type="button" class="btn btn-danger ac-del" v-if="form.id && canDelete" :disabled="busy" @click="remove()">Delete</button>
            <button type="button" class="btn" @click="closeForm()">Cancel</button>
            <button class="btn btn-primary" :disabled="busy">{{ form.id ? 'Save changes' : 'Add record' }}</button>
          </div>
        </form>
      </template>
    </div>
  </main>
</template>

<script>
// Aircon Service (30 Nov 2026, Khairul). Records in airconServices (lib/aircon.js has the fields).
// Live list through use-live (one listener per 30 properties, scoped()). Properties and units load like Issues
// units4raise(). Maintenance staff can't list properties, so their property names are read one by one from their staff
// record (rules Draft 1.19 let them read their own properties and units).
import { collection, doc, getDoc, addDoc, updateDoc, deleteDoc, query, limit, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scoped, getScoped, myProperties, NO_PROPERTY } from '@/lib/property-scope.js';
import { maintenanceStaff, myDay } from '@/lib/maintenance.js';
import { canDeleteAircon, nextService, airconsOf, unitAircons, airconListProblem, newAirconId, MAX_AIRCONS } from '@/lib/aircon.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { dmy } from '@/lib/format.js';
import { liveMixin } from '@/lib/use-live.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PeoplePicker from '@/components/PeoplePicker.vue';

const me = useSession();
const STATUS = {
  overdue: { label: 'Overdue', color: 'red' }, soon: { label: 'Due soon', color: 'amber' },
  ok: { label: 'OK', color: 'green' }, never: { label: 'Never serviced', color: 'grey' }
};
// Totals: Serviced = OK + Due soon, Due for service = Overdue + Never serviced
const groupOf = s => (s === 'overdue' || s === 'never' ? 'due' : 'serviced');
const NO_STATE = { list: [], status: 'never', next: '', total: 0, serviced: 0 };

export default {
  mixins: [liveMixin],
  components: { FormField, OptionPicker, PeoplePicker },
  data() {
    return { STATUS, MAX_AIRCONS, chunks: [], loading: true, busy: false, error: '', search: '', form: null, hist: null, backTo: null,
      props: [], units: [], placesLoading: false, loaded: false, staffFor: [], staffLoading: false, opened: {}, filter: '', acEd: null, histTab: 'history' };
  },
  watch: {
    // Another unit in the popup: drop any half-done aircon edit
    hist() { this.acEd = null; },
    // A unit picked on the form: tick all its aircons (the form opened for a record sets its own ticks)
    'form.unitId'(n, o) { if (this.form && o !== undefined && n !== o) this.form.airconIds = this.formAircons.map(a => a.id); }
  },
  computed: {
    formAircons() { const u = this.form?.unitId && this.units.find(x => x.id === this.form.unitId); return u ? airconsOf(u) : []; },
    canDelete() { return canDeleteAircon(me); },
    rows() {
      const seen = new Set(), out = [];
      for (const list of this.chunks) for (const r of list || []) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
      // Newest service date first; same date: the one recorded last first
      const ms = v => (v?.toMillis ? v.toMillis() : 0);
      return out.sort((a, b) => (b.serviceDate || '').localeCompare(a.serviceDate || '') || ms(b.createdAt) - ms(a.createdAt));
    },
    // unitId -> its newest record (rows are newest first)
    lastByUnit() {
      const m = {};
      for (const r of this.rows) if (r.unitId && !m[r.unitId]) m[r.unitId] = r;
      return m;
    },
    unitsByProp() {
      const m = {};
      for (const u of this.units) (m[u.propertyId] = m[u.propertyId] || []).push(u);
      return m;
    },
    // unitId -> { list: its aircons with last / next / status, status (worst), next (earliest), total, serviced } (lib/aircon.js)
    stateByUnit() {
      const byUnit = {}, m = {}, today = myDay();
      for (const r of this.rows) if (r.unitId) (byUnit[r.unitId] = byUnit[r.unitId] || []).push(r);
      for (const u of this.units) m[u.id] = unitAircons(u, byUnit[u.id] || [], today);
      return m;
    },
    // Totals over every property on the list (not cut by the search or the box picked)
    totals() {
      const t = { units: 0, all: 0, serviced: 0, due: 0, overdue: 0, never: 0 };
      // Each aircon counts by its own status
      for (const p of this.props) for (const u of this.unitsByProp[p.id] || []) {
        t.units++;
        for (const a of this.stateOf(u.id).list) {
          t.all++;
          if (groupOf(a.status) === 'due') t.due++; else t.serviced++;
          if (a.status === 'overdue') t.overdue++; else if (a.status === 'never') t.never++;
        }
      }
      return t;
    },
    q() { return this.search.trim().toLowerCase(); },
    // Properties A to Z; a search keeps a property when its name or one of its unit codes matches.
    // A box picked (Serviced / Due for service) keeps only properties with a unit in it.
    shownProps() {
      let list = this.props;
      if (this.q) list = list.filter(p => p.name.toLowerCase().includes(this.q) || (this.unitsByProp[p.id] || []).some(u => u.unitCode.toLowerCase().includes(this.q)));
      if (this.filter) list = list.filter(p => this.unitsOf(p).length);
      return list;
    },
    allOpen() { return this.shownProps.length > 0 && this.shownProps.every(p => this.isOpen(p.id)); },
    histRows() { return this.hist ? this.rows.filter(r => r.unitId === this.hist.id) : []; },
    propertyOptions() { return [{ value: '', label: 'Choose the property' }, ...this.props.map(p => ({ value: p.id, label: p.name }))]; },
    unitOptions() {
      const list = this.unitsByProp[this.form?.propertyId] || [];
      return [{ value: '', label: list.length || !this.form?.propertyId ? 'Choose the unit' : 'No units in this property' }, ...list.map(u => ({ value: u.id, label: u.unitCode }))];
    }
  },
  created() {
    this.loadPlaces();
    // No properties on my staff record: nothing to list (the rules would refuse the query)
    if (this.noProps()) { this.loading = false; return; }
    const qs = scoped(collection(db, 'airconServices'));
    this.chunks = qs.map(() => []);
    let waiting = qs.length;
    qs.forEach((q, i) => this.live('ac' + i, query(q, limit(1000)), rows => {
      this.chunks[i] = rows;
      if (waiting > 0 && --waiting === 0) this.loading = false;
    }, { onError: e => { this.loading = false; this.error = e.friendly || friendlyError(e, 'load the service records'); } }));
  },
  methods: {
    dmy, nextService,
    today() { return myDay(); },
    noProps() { const m = myProperties(me); return !!m && m.every(id => id === NO_PROPERTY); },
    propName(id) { return this.props.find(p => p.id === id)?.name || ''; },
    staffNames(r) { return (r.staff || []).map(p => p.name).join(', ') || '—'; },
    lastOf(unitId) { return this.lastByUnit[unitId] || null; },
    stateOf(unitId) { return this.stateByUnit[unitId] || NO_STATE; },
    statusOf(unitId) { return this.stateOf(unitId).status; },
    partly(unitId) { const st = this.stateOf(unitId); return st.serviced > 0 && st.serviced < st.total; },
    // Aircons (not units) in a property with this status
    countOf(pid, status) { return (this.unitsByProp[pid] || []).reduce((n, u) => n + this.stateOf(u.id).list.filter(a => a.status === status).length, 0); },
    // "10 aircons · 6 serviced · 4 due"
    propLine(pid) {
      const list = this.unitsByProp[pid] || [];
      let all = 0, due = 0;
      for (const u of list) for (const a of this.stateOf(u.id).list) { all++; if (groupOf(a.status) === 'due') due++; }
      return all + (all === 1 ? ' aircon' : ' aircons') + (all ? ' · ' + (all - due) + ' serviced · ' + due + ' due' : '');
    },
    // A property's units; when the search matches unit codes (not the property name), only those units; then the box picked
    unitsOf(p) {
      let list = this.unitsByProp[p.id] || [];
      if (this.q && !p.name.toLowerCase().includes(this.q)) list = list.filter(u => u.unitCode.toLowerCase().includes(this.q));
      // A box picked: units with at least one aircon in it (a partly serviced unit is in both)
      if (this.filter) list = list.filter(u => this.stateOf(u.id).list.some(a => groupOf(a.status) === this.filter));
      return list;
    },
    // Clicking the box already picked shows everything again
    setFilter(key) { this.filter = this.filter === key ? '' : key; },
    // A picked box opens every property it finds. A search does not (30 Nov 2026): matching properties stay closed, open them by clicking.
    isOpen(pid) { return !!this.opened[pid] || (!!this.filter && this.opened[pid] !== false); },
    toggle(pid) { this.opened = { ...this.opened, [pid]: !this.isOpen(pid) }; },
    toggleAll() { const to = !this.allOpen; const o = { ...this.opened }; for (const p of this.shownProps) o[p.id] = to; this.opened = o; },
    // A unit opens on its Service history tab (also after saving a service, save() below)
    openUnit(u) { this.hist = u; this.histTab = 'history'; },
    // The unit's aircons: note beside the heading
    acNote() {
      const u = this.hist; if (!u) return '';
      if (!Array.isArray(u.airconList) || !u.airconList.length) return 'Not named yet: click Edit to name them';
      return u.airconsByName ? 'Set by ' + u.airconsByName : '';
    },
    // Which aircons a record covered
    recAircons(r) {
      if (!Array.isArray(r.airconIds)) return 'Aircons: all';
      const names = r.airconNames || [], total = this.stateOf(r.unitId).total;
      return 'Aircons: ' + (total > 1 && names.length === total ? 'all ' + total : names.join(', ') || '—');
    },
    editAircons() {
      this.acEd = { list: airconsOf(this.hist).map(a => ({ id: a.id, name: a.name, ...(a.added ? { added: a.added } : {}) })), newName: '', error: '' };
    },
    // A new aircon needs its name; it has no service history (old records without ticks don't count for it)
    addAircon() {
      const e = this.acEd, name = e.newName.trim();
      e.error = '';
      if (!name) { e.error = "Type the new aircon's name first."; return; }
      e.list.push({ id: newAirconId(), name, added: myDay() });
      e.newName = '';
    },
    // Only airconList / aircons / airconsAt / airconsBy / airconsByName change on the unit (rules Draft 1.21)
    async saveAircons() {
      const e = this.acEd, u = this.hist;
      if (e.newName.trim()) this.addAircon();
      const list = e.list.map(a => ({ id: a.id, name: (a.name || '').trim(), ...(a.added ? { added: a.added } : {}) }));
      e.error = airconListProblem(list);
      if (e.error) return;
      const name = (me.name || '').slice(0, 80);
      this.busy = true;
      try {
        await updateDoc(doc(db, 'units', u.id), { airconList: list, aircons: list.length, airconsAt: serverTimestamp(), airconsBy: me.user.uid, airconsByName: name });
        u.airconList = list; u.aircons = list.length; u.airconsByName = name;   // the units list is read once per visit, so update it here too
        this.acEd = null;
        toast('Aircons saved');
      } catch (err) { e.error = friendlyError(err, 'save the aircons'); }
      this.busy = false;
    },

    // Properties and units, once per page visit (only my properties, lib/property-scope.js)
    async loadPlaces() {
      if (this.loaded || this.placesLoading) return;
      if (this.noProps()) { this.loaded = true; return; }
      this.placesLoading = true;
      try {
        let props;
        try {
          const ps = await getScoped(scoped(collection(db, 'properties'), '__id'));
          props = ps.docs.map(d => ({ id: d.id, name: d.data().name || '', active: d.data().active !== false }));
        } catch (e) {
          if (e.code !== 'permission-denied') throw e;
          // Maintenance: no Properties access, so read each of my own properties by id
          const ids = (myProperties(me) || []).filter(id => id && id !== NO_PROPERTY);
          const snaps = await Promise.all(ids.map(id => getDoc(doc(db, 'properties', id)).catch(() => null)));
          props = snaps.filter(s => s?.exists()).map(s => ({ id: s.id, name: s.data().name || '', active: s.data().active !== false }));
        }
        this.props = props.filter(p => p.name && p.active).sort((a, b) => a.name.localeCompare(b.name));
        const us = await getScoped(scoped(collection(db, 'units')));
        this.units = us.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.active !== false && u.unitCode)
          .sort((a, b) => a.unitCode.localeCompare(b.unitCode, 'en', { numeric: true }));
        this.loaded = true;
      } catch (e) {
        this.error = friendlyError(e, 'load the properties and units');
      }
      this.placesLoading = false;
    },
    // r = a record to edit; pre = a unit to add for (from its history popup)
    openForm(r = null, pre = null) {
      this.backTo = this.hist; this.hist = null;
      this.form = r
        ? { id: r.id, propertyId: r.propertyId || '', unitId: r.unitId || '', serviceDate: r.serviceDate || myDay(), staffUids: [...(r.staffUids || [])],
          known: (r.staff || []).map(p => ({ ...p, role: '' })), notes: r.notes || '', error: '',
          // A record from before ticks covered every aircon
          airconIds: Array.isArray(r.airconIds) ? [...r.airconIds] : airconsOf(this.units.find(u => u.id === r.unitId) || {}).map(a => a.id) }
        : { id: null, propertyId: pre?.propertyId || '', unitId: pre?.id || '', serviceDate: myDay(), staffUids: [], known: [], notes: '', error: '',
          airconIds: pre ? airconsOf(pre).map(a => a.id) : [] };
      this.staffFor = [];
      this.loadPlaces().then(() => {
        // A record for a property or unit no longer on my list still shows its name in the picker
        if (r && r.propertyId && !this.props.some(p => p.id === r.propertyId)) this.props = [...this.props, { id: r.propertyId, name: r.propertyName || r.propertyId }];
        if (r && r.unitId && !this.units.some(u => u.id === r.unitId)) this.units = [...this.units, { id: r.unitId, propertyId: r.propertyId, unitCode: r.unitCode || r.unitId }];
      });
      if (this.form.propertyId) this.loadStaff(this.form.propertyId);
    },
    // Back to the unit's history when the form came from there
    closeForm() { this.form = null; this.hist = this.backTo; this.backTo = null; },
    propertyPicked() {
      this.form.unitId = '';
      this.form.staffUids = [];
      this.loadStaff(this.form.propertyId);
    },
    async loadStaff(pid) {
      this.staffFor = []; if (!pid) return;
      this.staffLoading = true;
      try { const list = await maintenanceStaff(pid); if (this.form?.propertyId === pid) this.staffFor = list; }
      catch (e) { console.error('Maintenance staff:', e); }
      this.staffLoading = false;
    },
    staffNote() {
      if (!this.form?.propertyId) return 'Choose the property first.';
      return this.staffLoading ? 'Loading…' : 'No Maintenance staff have access to this property.';
    },
    async save() {
      const f = this.form; f.error = '';
      if (!f.propertyId) return f.error = 'Choose the property.';
      if (!f.unitId) return f.error = 'Choose the unit.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.serviceDate || '')) return f.error = 'Enter the date of service.';
      if (f.serviceDate > myDay()) return f.error = 'The date of service cannot be in the future.';
      if (!f.staffUids.length) return f.error = 'Pick the staff who did the service.';
      const ticked = this.formAircons.filter(a => f.airconIds.includes(a.id));
      if (!ticked.length) return f.error = 'Tick at least one aircon that was serviced.';
      const prop = this.props.find(p => p.id === f.propertyId), unit = this.units.find(u => u.id === f.unitId);
      const known = [...this.staffFor, ...f.known];
      const data = {
        propertyId: f.propertyId, propertyName: (prop?.name || '').slice(0, 120), unitId: f.unitId, unitCode: (unit?.unitCode || '').slice(0, 60),
        serviceDate: f.serviceDate, staffUids: [...f.staffUids],
        airconIds: ticked.map(a => a.id), airconNames: ticked.map(a => a.name.slice(0, 40)),
        staff: f.staffUids.map(uid => ({ uid, name: (known.find(p => p.uid === uid)?.name || 'Staff').slice(0, 80) })),
        notes: f.notes.trim().slice(0, 1000),
        updatedBy: me.user.uid, updatedByName: me.name || '', updatedAt: serverTimestamp()
      };
      this.busy = true;
      try {
        if (f.id) await updateDoc(doc(db, 'airconServices', f.id), data);
        else await addDoc(collection(db, 'airconServices'), { ...data, createdBy: me.user.uid, createdByName: me.name || '', createdAt: serverTimestamp() });
        toast(f.id ? 'Service record saved' : 'Service record added');
        // Show the unit's history afterwards (the one just saved is in it)
        this.form = null; this.backTo = null;
        this.hist = unit || null; this.histTab = 'history';
      } catch (e) { f.error = friendlyError(e, 'save the service record'); }
      this.busy = false;
    },
    async remove() {
      const f = this.form;
      const ok = await askConfirm({ title: 'Delete this service record?', message: 'It is removed for everyone and cannot be undone.', confirmText: 'Delete', danger: true });
      if (!ok) return;
      this.busy = true;
      try { await deleteDoc(doc(db, 'airconServices', f.id)); toast('Service record deleted'); this.closeForm(); }
      catch (e) { f.error = friendlyError(e, 'delete the service record'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.kpis.k3 { grid-template-columns: repeat(3, minmax(0,1fr)); }
.ac-tools { display: flex; gap: 10px; margin-bottom: 12px; }
.ac-tools .search { flex: 1; max-width: 420px; }
.ac-empty { padding: 12px 4px; font-size: 14px; }
.ac-del { margin-right: auto; }
/* Hidden on screen, read by screen readers */
.ac-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
/* "Showing: Due for service  [Clear]" when a box is picked */
.ac-showing { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; font-size: 14px; color: var(--text-2); }

/* One property: a header that opens its units; properties split by a single line */
.ac-prop { border-bottom: 1px solid var(--border); }
.ac-prop:last-child { border-bottom: 0; }
.ac-prop-head { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 14px; border: 0; background: transparent; color: var(--text);
  font: inherit; text-align: left; cursor: pointer; }
.ac-prop-head:hover { background: var(--accent-soft); }
.ac-chev { flex: 0 0 auto; color: var(--muted); transition: transform var(--med, .2s); }
.ac-prop.open .ac-chev { transform: rotate(90deg); }
.ac-prop-name { font-weight: 700; font-size: 15px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ac-sum { color: var(--text-2); white-space: nowrap; }
.ac-pills { display: flex; gap: 6px; margin-left: auto; }

/* Its units: Unit · Last service · By · Next service · Status */
.ac-units { border-top: 1px solid var(--border); }
.ac-row { display: grid; grid-template-columns: 1.1fr 1fr 1.6fr 1fr 1fr; gap: 12px; align-items: center; width: 100%; padding: 10px 14px 10px 42px;
  border: 0; border-bottom: 1px solid var(--border); background: transparent; color: var(--text); font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.ac-row:last-child { border-bottom: 0; }
button.ac-row:hover { background: var(--accent-soft); }
.ac-row-head { cursor: default; background: var(--chip); color: var(--text-2); font-size: 12.5px; font-weight: 600; }
.ac-units .ac-empty { padding: 12px 14px 12px 42px; }

/* History popup */
.ac-hist { max-width: 560px; }
.ac-hist-sub { margin: -6px 0 12px; color: var(--text-2); }
/* Popup section headings: "Aircons", "Service history" */
.ac-sec { margin: 0; font-size: 14px; font-weight: 700; color: var(--text); }
.ac-sec-hist { margin-top: 14px; }
/* Small text that must stay readable (--text-2, not --muted) */
.ac-soft { color: var(--text-2); }
/* Edit mode: Remove and + Add aircon the same width, so they line up */
.ac-ed-btn { flex: 0 0 7.5rem; justify-content: center; text-align: center; }
/* All aircons serviced the same day: dates are in the subtitle, rows show name and status */
.ac-ac.no-dates { grid-template-columns: minmax(0, 1fr) auto; }
/* "Aircons in this unit [ 2 ] Save  Set by ..." */
/* The unit's aircons: name · last / next · status; Edit turns them into name boxes */
.ac-acs { padding: 0 0 4px; font-size: 14px; }
/* Service history | Aircons: underline tabs as the Properties unit popup (UnitDrawer .ud-tabs) */
.ac-tabs { margin: -6px 0 14px; overflow: visible; }
.ac-tabs button { padding: 10px 14px; cursor: pointer; font: inherit; font-size: 14px; }
.ac-acs-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.ac-acs-note, .ac-ac-dates, .ac-rec-acs, .ac-tick-note { color: var(--text-2); }
.ac-ac { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 0; }
.ac-ac-name { font-weight: 600; overflow-wrap: anywhere; }
.ac-ac-ed { display: flex; gap: 8px; margin-bottom: 8px; }
.ac-ac-ed .input { flex: 1; min-width: 0; }
.ac-acs-foot { display: flex; justify-content: flex-end; gap: 8px; }
.ac-rec-acs { margin-top: 2px; }
/* Service form: one tick per aircon */
.ac-ticks { display: flex; flex-wrap: wrap; gap: 8px; }
.ac-tick { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; font-size: 14px; }
.ac-tick:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
.ac-tick-note { margin-top: 6px; }
.ac-part { display: block; margin-top: 2px; font-size: 12.5px; color: var(--text-2); }
.ac-qty { font-weight: 400; color: var(--text-2); font-size: 13px; }
.ac-rec { padding: 10px 0; border-bottom: 1px solid var(--border); }
.ac-rec:last-of-type { border-bottom: 0; }
.ac-rec-top { display: flex; align-items: center; gap: 10px; }
.ac-edit { margin-left: auto; }
.ac-rec-notes { margin: 4px 0; font-size: 14px; color: var(--text); white-space: pre-line; overflow-wrap: anywhere; }

/* Phones (app.css puts the boxes two per row at 600px): the third box takes the full width */
@media (max-width: 600px) {
  .kpis.k3 > .kpi:nth-child(3) { grid-column: 1 / -1; }
}
/* Phones: property header on two lines (chevron + name, then summary + pills); each unit a small card:
   unit code and status on top, then "Label  value" lines */
@media (max-width: 640px) {
  .ac-prop-head { flex-wrap: wrap; row-gap: 6px; }
  .ac-prop-name { flex: 1 1 calc(100% - 28px); }
  .ac-sum { white-space: normal; margin-left: 28px; }
  .ac-pills { flex-wrap: wrap; justify-content: flex-end; }
  .ac-row-head { display: none; }
  .ac-row { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'u s' 'l l' 'b b' 'n n'; gap: 4px 12px; padding: 10px 14px; }
  .ac-u { grid-area: u; } .ac-s { grid-area: s; } .ac-l { grid-area: l; } .ac-b { grid-area: b; } .ac-n { grid-area: n; }
  .ac-row > .ac-l, .ac-row > .ac-b, .ac-row > .ac-n { display: flex; justify-content: space-between; gap: 12px; }
  .ac-row > .ac-l::before, .ac-row > .ac-b::before, .ac-row > .ac-n::before { content: attr(data-l); color: var(--text-2); font-size: 12.5px; font-weight: 500; }
  .ac-u { font-size: 15px; }
  .ac-s { text-align: right; }
  .ac-ac { grid-template-columns: minmax(0, 1fr) auto; }
  .ac-ac-dates { grid-column: 1 / -1; grid-row: 2; }
  .ac-ed-btn { flex-basis: 6.5rem; }
  .ac-rec-top { flex-wrap: wrap; }
}
/* Animations (app.css timing: --fast .15s, --med .22s, --ease). Hover colours ease in. */
.ac-prop-head, .ac-row { transition: background var(--fast) var(--ease); }
/* A property that a search or box brings in fades up (removed ones go straight away, no jumping) */
.ac-list-enter-active { animation: ac-rise var(--med) var(--ease); }
/* Units: open by sliding down from the header, close by folding back up */
.ac-drop-enter-active { animation: ac-open var(--med) var(--ease); }
.ac-drop-leave-active { animation: ac-open var(--fast) ease-in reverse; }
/* Each unit row and history record comes in a moment after the one above it (capped at 12, so long lists don't wait) */
.ac-units .ac-row:not(.ac-row-head), .ac-rec { animation: ac-rise .26s var(--ease) both; animation-delay: calc(var(--i, 0) * 18ms); }
/* "Showing: ..." line */
.ac-fade-enter-active, .ac-fade-leave-active { transition: opacity var(--fast) var(--ease), transform var(--fast) var(--ease); }
.ac-fade-enter-from, .ac-fade-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes ac-rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes ac-open { from { opacity: 0; clip-path: inset(0 0 100% 0); transform: translateY(-6px); } to { opacity: 1; clip-path: inset(0); transform: none; } }

/* Reduced motion: no movement (app.css also shortens every animation) */
@media (prefers-reduced-motion: reduce) {
  .ac-chev, .ac-prop-head, .ac-row, .ac-fade-enter-active, .ac-fade-leave-active { transition: none; }
  .ac-list-enter-active, .ac-drop-enter-active, .ac-drop-leave-active, .ac-units .ac-row:not(.ac-row-head), .ac-rec { animation: none; }
}
</style>
