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
      <button class="btn btn-primary" v-if="canEdit" @click="openForm()">+ Add service record</button>
    </div>

    <div class="notice error" v-show="error">{{ error }}</div>

    <!-- 30 Nov 2026 (Khairul): totals. One aircon per unit for now (a unit's "aircons" number, when staff add it later, counts instead).
         Serviced = OK + Due soon; Due for service = Overdue + Never serviced. A box filters the list below; click again to show all. -->
    <div class="kpis k3">
      <button type="button" class="card kpi kpi-link" :class="{ on: !filter }" @click="setFilter('')"><div class="label">Total aircons</div><div class="value">{{ totals.all }}</div><div class="hint">{{ totals.units + (totals.units === 1 ? ' unit in ' : ' units in ') + props.length + (props.length === 1 ? ' property' : ' properties') }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'serviced' }" @click="setFilter('serviced')"><div class="label">Serviced</div><div class="value">{{ totals.serviced }}</div><div class="hint">{{ 'In the last 6 months · ' + totals.soon + ' due soon' }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'due' }" @click="setFilter('due')"><div class="label">Due for service</div><div class="value" :class="{ alert: totals.due }">{{ totals.due }}</div><div class="hint">{{ totals.overdue + ' overdue · ' + totals.never + ' never serviced' }}</div></button>
    </div>

    <section class="card ac-wrap">
      <div class="ac-tools">
        <input class="input search" type="search" placeholder="Search property or unit" v-model="search" aria-label="Search property or unit">
        <!-- 3 Dec 2026 (Khairul): status filter beside the search. Keeps units whose Status pill matches; works with the boxes above. -->
        <OptionPicker class="ac-status full-pick" v-model="status" :options="statusOptions" label="Status" />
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
      <div class="muted ac-empty" v-else-if="!shownProps.length">{{ status && !q && !filter ? 'No unit is ' + STATUS[status].label.toLowerCase() + '.' : filter && !q ? (filter === 'due' ? 'Nothing is due for service.' : 'No aircon has been serviced in the last 6 months.') : 'No property or unit matches this search.' }}</div>

      <!-- Animations (30 Nov 2026): properties fade in as a search or box brings them in; units slide open; rows come in one after another -->
      <TransitionGroup tag="div" name="ac-list">
      <div class="ac-prop" v-for="p in shownProps" :key="p.id" :class="{ open: isOpen(p.id) }">
        <button type="button" class="ac-prop-head" :aria-expanded="String(isOpen(p.id))" @click="toggle(p.id)">
          <svg class="ac-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
          <!-- 2 Dec 2026 (Khairul): name with "4 units · 11 aircons" under it; overdue / due soon pills; a bar of how many aircons are serviced
               (green OK, amber due soon, red overdue, grey never serviced) -->
          <template v-for="st in [propStats[p.id] || NO_PSTAT]" :key="'ps'">
          <span class="ac-prop-main">
            <span class="ac-prop-name">{{ p.name }}</span>
            <span class="small ac-sum">{{ st.units + (st.units === 1 ? ' unit · ' : ' units · ') + st.all + (st.all === 1 ? ' aircon' : ' aircons') }}</span>
          </span>
          <span class="ac-pills" v-if="st.overdue || st.soon">
            <span class="pill red" v-if="st.overdue">{{ st.overdue + ' overdue' }}</span>
            <span class="pill amber" v-if="st.soon">{{ st.soon + ' due soon' }}</span>
          </span>
          <span class="ac-prog" v-if="st.all">
            <span class="ac-prog-txt"><b>{{ st.ok + st.soon }}</b>{{ ' of ' + st.all + ' serviced' }}<span class="ac-sr">{{ ', ' + st.never + ' never serviced' }}</span></span>
            <span class="ac-bar" aria-hidden="true">
              <i class="ok" :style="{ width: pct(st.ok, st.all) }"></i><i class="soon" :style="{ width: pct(st.soon, st.all) }"></i><i class="late" :style="{ width: pct(st.overdue, st.all) }"></i>
            </span>
          </span>
          </template>
        </button>
        <Transition name="ac-drop">
        <div class="ac-units" v-if="isOpen(p.id)">
          <!-- 2 Dec 2026 (Khairul): own Aircons column, staff pictures beside their names, Partly serviced status -->
          <div class="ac-row ac-row-head" v-if="unitsOf(p).length"><span>Unit</span><span class="ac-c">Aircons</span><span>By</span><span>Last service</span><span>Next service</span><span>Status</span></div>
          <!-- No aria-label: the hidden prefix plus the row's text is read out, so last / next service and status are heard too -->
          <button type="button" class="ac-row" v-for="(u, i) in unitsOf(p)" :key="u.id" @click="openUnit(u)" :style="{ '--i': Math.min(i, 12) }">
            <span class="strong ac-u" data-l="Unit"><span class="ac-sr">Service history of </span>{{ u.unitCode }}</span>
            <!-- 2 Dec 2026: an aircon icon and the number (was a grey circle) -->
            <span class="ac-c" data-l="Aircons"><span class="ac-count"><svg class="ac-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="9" rx="2" /><path d="M6 11h12M8 17.5c0 1 .8 1.5 0 2.5M12 17.5c0 1 .8 1.5 0 2.5M16 17.5c0 1 .8 1.5 0 2.5" /></svg>{{ stateOf(u.id).total }}</span></span>
            <span class="ac-b" data-l="By">
              <span class="ac-people" v-if="lastOf(u.id) && (lastOf(u.id).staff || []).length">
                <span class="ac-person" v-for="s in lastOf(u.id).staff" :key="s.uid"><Avatar :uid="s.uid" :name="s.name" :role="staffRole" :size="24" /><span class="ac-pname">{{ s.name }}</span></span>
              </span>
              <span class="ac-none" v-else>—</span>
            </span>
            <span class="ac-l" data-l="Last service" :class="{ 'ac-none': !lastOf(u.id) }">{{ lastOf(u.id) ? dmy(lastOf(u.id).serviceDate) : '—' }}</span>
            <!-- Next service in red when overdue, amber when due soon -->
            <span class="ac-n" data-l="Next service" :class="{ 'ac-none': !stateOf(u.id).next, 'ac-late': unitStatus(u.id) === 'overdue', 'ac-soon': unitStatus(u.id) === 'soon' }">{{ stateOf(u.id).next ? dmy(stateOf(u.id).next) : '—' }}</span>
            <!-- The worst status among the unit's aircons; Partly serviced = some done, the rest never serviced. "1 of 3 serviced" under it. -->
            <span class="ac-s" data-l="Status"><span class="pill" :class="STATUS[unitStatus(u.id)].color">{{ STATUS[unitStatus(u.id)].label }}</span><span class="ac-part" v-if="partly(u.id)">{{ stateOf(u.id).serviced + ' of ' + stateOf(u.id).total + ' serviced' }}</span></span>
          </button>
          <div class="muted ac-empty" v-if="!unitsOf(p).length">{{ filter || status ? 'No units in this property match this filter.' : 'No units in this property.' }}</div>
        </div>
        </Transition>
      </div>
      </TransitionGroup>
    </section>

    <!-- One unit's service history (newest first): add, edit; Directors delete from the edit popup -->
    <div class="modal-back" v-show="hist" @click.self="closeHist()" v-esc="() => closeHist()">
      <template v-if="hist">
        <div class="modal ac-hist" role="dialog" aria-modal="true" aria-labelledby="acHistTitle">
          <!-- 2 Dec 2026 (Khairul): redesigned. Unit code with its status pill, the property under it, then three boxes:
               Aircons, Last service, Next service. st = this unit's aircons. -->
          <template v-for="st in [stateOf(hist.id)]" :key="'st'">
          <div class="ac-h-head">
            <h2 id="acHistTitle"><span class="ac-sr">Service history of </span>{{ hist.unitCode }}</h2>
            <span class="pill" :class="STATUS[unitStatus(hist.id)].color">{{ STATUS[unitStatus(hist.id)].label }}</span>
          </div>
          <div class="small ac-hist-sub">{{ propName(hist.propertyId) }}</div>
          <div class="ac-h-stats">
            <div class="ac-h-stat"><span class="ac-h-lbl">Aircons</span><b>{{ st.serviced + ' of ' + st.total }}</b><span class="ac-h-hint">serviced</span></div>
            <div class="ac-h-stat"><span class="ac-h-lbl">Last service</span><b>{{ lastOf(hist.id) ? dmy(lastOf(hist.id).serviceDate) : '—' }}</b><span class="ac-h-hint">{{ lastOf(hist.id) ? staffNames(lastOf(hist.id)) : 'None yet' }}</span></div>
            <div class="ac-h-stat" :class="{ late: unitStatus(hist.id) === 'overdue', soon: unitStatus(hist.id) === 'soon' }"><span class="ac-h-lbl">Next service</span><b>{{ st.next ? dmy(st.next) : '—' }}</b><span class="ac-h-hint">{{ st.next ? dueIn(st.next) + (st.list.filter(a => a.next).length > 1 ? ' · earliest aircon' : '') : 'After the first service' }}</span></div>
          </div>
          <!-- 30 Nov 2026 (Khairul): two tabs, Service history first, then Aircons (histTab). Same underline tabs as the unit popup on Properties (app.css .tabs). -->
          <div class="tabs ac-tabs" role="tablist" aria-label="Unit details">
            <button type="button" role="tab" id="acTabHist" aria-controls="acPanelHist" :class="{ on: histTab === 'history' }" :aria-selected="String(histTab === 'history')" :disabled="!!acEd" :title="acEd ? 'Save or cancel the aircons first' : null" @click="histTab = 'history'">{{ 'Service history (' + histRows.length + ')' }}</button>
            <button type="button" role="tab" id="acTabAc" aria-controls="acPanelAc" :class="{ on: histTab === 'aircons' }" :aria-selected="String(histTab === 'aircons')" @click="histTab = 'aircons'">{{ 'Aircons (' + st.total + ')' }}</button>
          </div>
          <!-- 30 Nov 2026 (Khairul): the unit's aircons by name, each with its own last / next service (units/{id}.airconList, rules
               Draft 1.21). Directors, Branch Directors, Operations and Maintenance add, rename and remove them. -->
          <div class="ac-acs" v-if="histTab === 'aircons'" role="tabpanel" id="acPanelAc" aria-labelledby="acTabAc">
            <div class="ac-acs-head">
              <span class="small ac-acs-note">{{ acEd ? 'Save or cancel before going back to Service history.' : acNote() }}</span>
              <button type="button" class="btn btn-sm ac-edit" v-if="!acEd && canEdit" @click="editAircons()">Edit aircons</button>
            </div>
            <!-- One card row per aircon: icon, name, last / next under it, status -->
            <div class="ac-list" v-if="!acEd">
              <div class="ac-ac" v-for="a in st.list" :key="a.id">
                <span class="ac-ac-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="9" rx="2" /><path d="M6 11h12M8 17.5c0 1 .8 1.5 0 2.5M12 17.5c0 1 .8 1.5 0 2.5M16 17.5c0 1 .8 1.5 0 2.5" /></svg></span>
                <span class="ac-ac-txt">
                  <span class="ac-ac-name">{{ a.name }}</span>
                  <!-- 2 Dec 2026 (Khairul): the last service is the quiet line under the name; the next service stands out on the right -->
                  <span class="ac-dt"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>{{ a.last ? 'Serviced ' + dmy(a.last.serviceDate) : 'Not serviced yet' }}</span>
                </span>
                <!-- Next service: "in 6 months" big (the quick view), the date under it; amber when due soon, red when overdue -->
                <span class="ac-due" :class="{ late: a.status === 'overdue', soon: a.status === 'soon', none: !a.next }">
                  <span class="ac-due-lbl">Next service</span>
                  <b>{{ a.next ? dueIn(a.next) : '—' }}</b>
                  <span class="ac-due-date" v-if="a.next">{{ dmy(a.next) }}</span>
                </span>
                <!-- 3 Dec 2026: "Serviced" on one aircon; "Fully serviced" stays for the unit -->
                <span class="pill" :class="STATUS[a.status].color">{{ a.status === 'ok' ? 'Serviced' : STATUS[a.status].label }}</span>
              </div>
            </div>
            <!-- Edit: a name box per aircon with a small remove (x) button; a dashed row to add one -->
            <template v-else>
              <div class="notice error" v-show="acEd.error">{{ acEd.error }}</div>
              <div class="ac-list ac-list-ed">
                <div class="ac-ac-ed" v-for="(a, i) in acEd.list" :key="a.id">
                  <span class="ac-ed-no" aria-hidden="true">{{ i + 1 }}</span>
                  <input class="input" v-model="a.name" maxlength="40" placeholder="e.g. Master bedroom" :aria-label="'Aircon ' + (i + 1) + ' name'">
                  <button type="button" class="ac-x" :disabled="acEd.list.length <= 1" @click="acEd.list.splice(i, 1)" :aria-label="'Remove ' + (a.name || 'this aircon')" :title="acEd.list.length <= 1 ? 'A unit keeps at least one aircon' : 'Remove'">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              </div>
              <div class="ac-add" v-if="acEd.list.length < MAX_AIRCONS">
                <input class="input" v-model="acEd.newName" maxlength="40" placeholder="New aircon, e.g. Bedroom 2" aria-label="New aircon's name" @keydown.enter.prevent="addAircon()">
                <button type="button" class="btn btn-sm" @click="addAircon()">+ Add</button>
              </div>
              <div class="small ac-soft" v-else>{{ 'A unit can have up to ' + MAX_AIRCONS + ' aircons.' }}</div>
            </template>
          </div>
          <!-- Service history: newest first, each record a card -->
          <div v-else role="tabpanel" id="acPanelHist" aria-labelledby="acTabHist">
          <div class="ac-empty-box" v-if="!histRows.length">No aircon service recorded for this unit yet. Use + Add service record below.</div>
          <!-- 2 Dec 2026 (Khairul): each record folds; closed to start. The top line (date, staff, how many aircons) opens it. -->
          <div class="ac-rec" v-for="(r, i) in histRows" :key="r.id" :class="{ open: recOpen[r.id] }" :style="{ '--i': Math.min(i, 8) }">
            <div class="ac-rec-top">
              <button type="button" class="ac-rec-tog" :aria-expanded="String(!!recOpen[r.id])" :aria-controls="'acRec-' + r.id" @click="recOpen = { ...recOpen, [r.id]: !recOpen[r.id] }">
                <svg class="ac-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                <b class="ac-rec-date">{{ dmy(r.serviceDate) }}</b>
                <span class="ac-people">
                  <span class="ac-person" v-for="s in r.staff || []" :key="s.uid"><Avatar :uid="s.uid" :name="s.name" :role="staffRole" :size="22" /><span class="ac-pname">{{ s.name }}</span></span>
                </span>
                <span class="small ac-soft ac-rec-count">{{ recCount(r) }}</span>
              </button>
              <button type="button" class="btn btn-sm" v-if="canEdit" @click="openForm(r)" :aria-label="'Edit record of ' + dmy(r.serviceDate)">Edit</button>
            </div>
            <Transition name="ac-drop">
              <div class="ac-rec-body" v-if="recOpen[r.id]" :id="'acRec-' + r.id">
                <!-- 2 Dec 2026 (Khairul): a checklist of the unit's aircons under its own label (like NOTES): done = green tick, not done = grey -->
                <div class="ac-rec-sec">
                  <span class="ac-h-lbl">Aircons</span>
                  <ul class="ac-cl">
                    <li v-for="a in recAcs(r)" :key="a.id" :class="{ off: !a.done }">
                      <span class="ac-cl-ico" aria-hidden="true">
                        <svg v-if="a.done" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                        <svg v-else viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 12h12" /></svg>
                      </span>
                      <span>{{ a.name }}</span><span class="ac-sr">{{ a.done ? ' (serviced)' : ' (not done)' }}</span>
                    </li>
                  </ul>
                </div>
                <div class="ac-rec-notes" v-if="r.notes"><span class="ac-h-lbl">Notes</span>{{ r.notes }}</div>
                <div class="small ac-soft ac-rec-by">{{ 'Recorded by ' + (r.createdByName || '—') + (r.updatedByName && r.updatedBy !== r.createdBy ? ' · edited by ' + r.updatedByName : '') }}</div>
              </div>
            </Transition>
          </div>
          </div>
          </template>
          <!-- While the aircons are being edited, the footer is Cancel / Save aircons (no second row of buttons) -->
          <div class="modal-foot" v-if="acEd">
            <button type="button" class="btn" @click="acEd = null">Cancel</button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="saveAircons()">Save aircons</button>
          </div>
          <div class="modal-foot" v-else>
            <button type="button" class="btn" @click="hist = null">Close</button>
            <button type="button" class="btn btn-primary" v-if="canEdit" @click="openForm(null, hist)">+ Add service record</button>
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
            <!-- 2 Dec 2026 (Khairul): tiles with their own tick (the real checkbox stays for keyboards and screen readers); "3 of 5 ticked" and All / None -->
            <div class="ac-tick-head">
              <label class="req" id="acTickLbl">Aircons serviced</label>
              <span class="small ac-soft">{{ form.airconIds.length + ' of ' + formAircons.length + ' ticked' }}</span>
              <!-- 2 Dec 2026 (Khairul): one button, "All" until every aircon is ticked, then "Clear" -->
              <span class="ac-tick-all" v-if="formAircons.length > 1">
                <button type="button" class="ac-link" v-if="form.airconIds.length === formAircons.length" @click="form.airconIds = []">Clear</button>
                <button type="button" class="ac-link" v-else @click="form.airconIds = formAircons.map(a => a.id)">All</button>
              </span>
            </div>
            <div class="ac-ticks" role="group" aria-labelledby="acTickLbl">
              <label class="ac-tick" v-for="a in formAircons" :key="a.id">
                <input class="ac-tick-in" type="checkbox" :value="a.id" v-model="form.airconIds">
                <span class="ac-box" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg></span>
                <span class="ac-tick-name">{{ a.name }}</span>
              </label>
            </div>
            <div class="small ac-tick-note">{{ formAircons.length === 1 && formAircons[0].placeholder ? "Name this unit's aircons on its Aircons tab to tick them one by one." : 'Tick the aircons that were serviced.' }}</div>
            <!-- 3 Dec 2026: aircons this record serviced that were removed from the unit later; they stay on the record -->
            <div class="small ac-tick-note" v-if="formRemoved.length">{{ 'Also on this record (removed from the unit since): ' + formRemoved.map(a => a.name).join(', ') }}</div>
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
import { collection, doc, getDoc, addDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scoped, getScoped, myProperties, NO_PROPERTY } from '@/lib/property-scope.js';
import { maintenanceStaff, maintenanceRoleId, myDay } from '@/lib/maintenance.js';
import { canDeleteAircon, canEditAircon, isMaintenanceRole, recordCovers, nextService, airconsOf, unitAircons, airconListProblem, newAirconId, MAX_AIRCONS } from '@/lib/aircon.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { syncAircon } from '@/lib/tms.js';
import { dmy } from '@/lib/format.js';
import { liveMixin } from '@/lib/use-live.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PeoplePicker from '@/components/PeoplePicker.vue';
import Avatar from '@/components/Avatar.vue';

const me = useSession();
const STATUS = {
  overdue: { label: 'Overdue', color: 'red' }, soon: { label: 'Due soon', color: 'amber' },
  ok: { label: 'Fully serviced', color: 'green' },   // 2 Dec 2026 (Khairul): was "OK"
  never: { label: 'Never serviced', color: 'grey' },
  partly: { label: 'Partly serviced', color: 'blue' }   // 2 Dec 2026: unit only (some aircons done, the rest never serviced)
};
// Totals: Serviced = OK + Due soon, Due for service = Overdue + Never serviced
const groupOf = s => (s === 'overdue' || s === 'never' ? 'due' : 'serviced');
const NO_STATE = { list: [], status: 'never', next: '', total: 0, serviced: 0 };
const NO_PSTAT = { units: 0, all: 0, ok: 0, soon: 0, overdue: 0, never: 0 };

export default {
  mixins: [liveMixin],
  components: { FormField, OptionPicker, PeoplePicker, Avatar },
  data() {
    return { STATUS, MAX_AIRCONS, NO_PSTAT, chunks: [], loading: true, busy: false, error: '', search: '', form: null, hist: null, backTo: null,
      props: [], units: [], placesLoading: false, loaded: false, staffFor: [], staffLoading: false, opened: {}, filter: '', status: '', formStart: '', acEd: null, histTab: 'history', staffRole: null, recOpen: {}, tmsSent: false, tmsWarned: false };
  },
  watch: {
    // 3 Dec 2026: once records, properties and units are in, the due units go to the task system (once per visit)
    readyForTms(v) { if (v) this.syncDueToTms(); },
    // Another unit in the popup: drop any half-done aircon edit
    hist() { this.acEd = null; this.recOpen = {}; },   // records start folded each time a unit opens
    // Another unit picked on the form: start with nothing ticked (2 Dec 2026, Khairul: staff tick what they did; was all ticked)
    'form.unitId'(n, o) { if (this.form && o !== undefined && n !== o) { this.form.airconIds = []; this.autoTick(); } }
  },
  computed: {
    formAircons() { const u = this.form?.unitId && this.units.find(x => x.id === this.form.unitId); return u ? airconsOf(u) : []; },
    // 3 Dec 2026: editing a record that ticked an aircon since removed from the unit: [{ id, name }]. Kept on save
    // (was dropped), so the record's history stays whole. Only while the unit is the record's own.
    formRemoved() {
      const f = this.form, r = f?.id && this.rows.find(x => x.id === f.id);
      if (!r || r.unitId !== f.unitId || !Array.isArray(r.airconIds)) return [];
      const ids = new Set(this.formAircons.map(a => a.id));
      return r.airconIds.map((id, i) => ({ id, name: (r.airconNames || [])[i] || 'Aircon' })).filter(a => !ids.has(a.id));
    },
    canDelete() { return canDeleteAircon(me); },
    canEdit() { return canEditAircon(me); },   // Base (view) only looks (28 Dec 2026)
    readyForTms() { return !this.loading && this.loaded && !this.error && !this.tmsSent && this.canEdit; },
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
    // propertyId -> { units, all, ok, soon, overdue, never } (aircons by their own status), for the property headers
    propStats() {
      const m = {};
      for (const [pid, list] of Object.entries(this.unitsByProp)) {
        const s = { ...NO_PSTAT, units: list.length };
        for (const u of list) for (const a of this.stateOf(u.id).list) { s.all++; s[a.status]++; }
        m[pid] = s;
      }
      return m;
    },
    // Totals over every property on the list (not cut by the search or the box picked)
    totals() {
      const t = { units: 0, all: 0, serviced: 0, due: 0, overdue: 0, never: 0, soon: 0 };
      // Each aircon counts by its own status
      for (const p of this.props) for (const u of this.unitsByProp[p.id] || []) {
        t.units++;
        for (const a of this.stateOf(u.id).list) {
          t.all++;
          if (groupOf(a.status) === 'due') t.due++; else t.serviced++;
          if (a.status === 'overdue') t.overdue++; else if (a.status === 'never') t.never++; else if (a.status === 'soon') t.soon++;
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
      if (this.filter || this.status) list = list.filter(p => this.unitsOf(p).length);
      return list;
    },
    // Status drop-down: each unit status with how many units have it (all my properties, not cut by search or boxes)
    statusOptions() {
      const n = {};
      for (const p of this.props) for (const u of this.unitsByProp[p.id] || []) { const k = this.unitStatus(u.id); n[k] = (n[k] || 0) + 1; }
      return [{ value: '', label: 'All statuses' },
        ...['overdue', 'soon', 'never', 'partly', 'ok'].map(k => ({ value: k, label: STATUS[k].label + ' (' + (n[k] || 0) + ')' }))];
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
    // Staff on a record are Maintenance staff (the form only offers them): their letter circle uses that role's colour
    maintenanceRoleId().then(id => { this.staffRole = id; }).catch(() => {});
    // No properties on my staff record: nothing to list (the rules would refuse the query)
    if (this.noProps()) { this.loading = false; return; }
    const qs = scoped(collection(db, 'airconServices'));
    this.chunks = qs.map(() => []);
    let waiting = qs.length;
    // 3 Dec 2026: no limit. limit(1000) with no order cut records in id order (random), so past 1000 a unit could show an older
    // service or "Never serviced". Every record I can see is read once per visit.
    qs.forEach((q, i) => this.live('ac' + i, q, rows => {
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
    // The unit's pill: "Partly serviced" when some aircons are done and the rest were never serviced (an overdue one still shows Overdue)
    unitStatus(unitId) { const s = this.statusOf(unitId); return s === 'never' && this.stateOf(unitId).serviced > 0 ? 'partly' : s; },
    // Width of one part of the header bar
    pct(n, all) { return all ? (n / all * 100).toFixed(2) + '%' : '0%'; },
    // A property's units; when the search matches unit codes (not the property name), only those units; then the box picked
    unitsOf(p) {
      let list = this.unitsByProp[p.id] || [];
      if (this.q && !p.name.toLowerCase().includes(this.q)) list = list.filter(u => u.unitCode.toLowerCase().includes(this.q));
      // A box picked: units with at least one aircon in it (a partly serviced unit is in both)
      if (this.filter) list = list.filter(u => this.stateOf(u.id).list.some(a => groupOf(a.status) === this.filter));
      // The status drop-down: the unit's own pill (worst aircon; Partly serviced = some done, the rest never)
      if (this.status) list = list.filter(u => this.unitStatus(u.id) === this.status);
      return list;
    },
    // Clicking the box already picked shows everything again
    setFilter(key) { this.filter = this.filter === key ? '' : key; },
    // 3 Dec 2026 (Khairul): the Status drop-down does not open them (properties stay closed, like a search).
    // A picked box opens every property it finds. A search does not (30 Nov 2026): matching properties stay closed, open them by clicking.
    isOpen(pid) { return !!this.opened[pid] || (!!this.filter && this.opened[pid] !== false); },
    toggle(pid) { this.opened = { ...this.opened, [pid]: !this.isOpen(pid) }; },
    toggleAll() { const to = !this.allOpen; const o = { ...this.opened }; for (const p of this.shownProps) o[p.id] = to; this.opened = o; },
    // A unit opens on its Service history tab (also after saving a service, save() below)
    openUnit(u) { this.hist = u; this.histTab = 'history'; },
    // The unit's aircons: note beside the heading
    acNote() {
      const u = this.hist; if (!u) return '';
      if (!Array.isArray(u.airconList) || !u.airconList.length) return 'Not named yet: click Edit aircons to name them';
      return u.airconsByName ? 'Set by ' + u.airconsByName : '';
    },
    // "In 6 months", "In 12 days", "Today", "3 days overdue" (Malaysia dates)
    dueIn(ymd) {
      if (!ymd) return '';
      const d = Math.round((Date.parse(ymd + 'T00:00:00Z') - Date.parse(myDay() + 'T00:00:00Z')) / 86400e3);
      if (d === 0) return 'Today';
      const a = Math.abs(d), months = Math.round(a / 30.44);
      const span = a < 45 ? a + (a === 1 ? ' day' : ' days') : months + (months === 1 ? ' month' : ' months');
      return d > 0 ? 'In ' + span : span + ' overdue';
    },
    // Folded record line: "All 5 aircons" or "2 of 5 aircons"
    // 3 Dec 2026: counted from the same list as the record's checklist (recAcs), so an aircon removed from the unit since
    // still counts and one added later is not counted as done (was: ticks against the unit's aircons today)
    recCount(r) {
      const list = this.recAcs(r), total = list.length, n = list.filter(a => a.done).length;
      return n >= total ? (total > 1 ? 'All ' + total + ' aircons' : '1 aircon') : n + ' of ' + total + ' aircons';
    },
    // The unit's aircons for one record: [{ id, name, done }], done first. An aircon removed from the unit since then still
    // shows (from the record's saved names). Older records with no ticks covered every aircon (recordCovers).
    recAcs(r) {
      const list = airconsOf(this.units.find(u => u.id === r.unitId) || {});
      const out = list.map(a => ({ id: a.id, name: a.name, done: recordCovers(r, a) }));
      if (Array.isArray(r.airconIds)) r.airconIds.forEach((id, i) => { if (!list.some(a => a.id === id)) out.push({ id, name: (r.airconNames || [])[i] || 'Aircon', done: true }); });
      return [...out.filter(a => a.done), ...out.filter(a => !a.done)];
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

    // Task system (TMS) "Aircon Services" link (3 Dec 2026, Khairul). Units with an aircon Overdue or Due soon get a card on
    // their property's board there (never-serviced units do not); the TMS reads the units and records itself with my sign-in.
    // Best effort: nothing here waits on it, and a failure is shown once per visit.
    // On opening the page: each property with a due unit, one at a time.
    async syncDueToTms() {
      this.tmsSent = true;
      const due = this.props.filter(p => (this.unitsByProp[p.id] || []).some(u => this.stateOf(u.id).list.some(a => a.status === 'overdue' || a.status === 'soon')));
      for (const p of due) if (!(await this.tmsSync(p.id))) break;   // stop at the first refusal (e.g. no workspace yet)
    },
    // One property; after a record is saved or deleted too. Resolves false when the task system refused or could not be reached.
    async tmsSync(pid) {
      if (!pid) return true;
      try { await syncAircon(pid); return true; }
      catch (e) {
        console.error('Task system aircon sync failed:', e);
        if (!this.tmsWarned) { this.tmsWarned = true; toast.warn(`The task system was not updated: ${e.message}`); }
        return false;
      }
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
          // A record from before ticks covered every aircon, except ones added by name later (3 Dec 2026: was every aircon)
          airconIds: Array.isArray(r.airconIds) ? [...r.airconIds]
            : airconsOf(this.units.find(u => u.id === r.unitId) || {}).filter(a => recordCovers(r, a)).map(a => a.id) }
        : { id: null, propertyId: pre?.propertyId || '', unitId: pre?.id || '', serviceDate: myDay(), staffUids: [], known: [], notes: '', error: '',
          airconIds: [] };   // a new record starts with nothing ticked
      if (!r) { this.addMe(); this.autoTick(); }
      this.formStart = this.formSig();
      this.staffFor = [];
      this.loadPlaces().then(() => {
        // A record for a property or unit no longer on my list still shows its name in the picker
        if (r && r.propertyId && !this.props.some(p => p.id === r.propertyId)) this.props = [...this.props, { id: r.propertyId, name: r.propertyName || r.propertyId }];
        if (r && r.unitId && !this.units.some(u => u.id === r.unitId)) this.units = [...this.units, { id: r.unitId, propertyId: r.propertyId, unitCode: r.unitCode || r.unitId }];
      });
      if (this.form.propertyId) this.loadStaff(this.form.propertyId);
    },
    // Back to the unit's history when the form came from there
    // 3 Dec 2026 (review): Cancel, Esc and a click outside ask first when something was changed (was: closed at once)
    async closeForm(force = false) {
      if (!force && this.form && this.formSig() !== this.formStart
        && !(await askConfirm({ title: 'Discard your changes?', message: 'What you entered on this record is not saved.', confirmText: 'Discard', danger: true }))) return;
      this.form = null; this.hist = this.backTo; this.backTo = null;
    },
    // The form's fields as text, to see if anything changed since it opened
    formSig() { const f = this.form; return f ? JSON.stringify([f.propertyId, f.unitId, f.serviceDate, f.staffUids, f.notes, [...f.airconIds].sort()]) : ''; },
    // The unit popup: Esc or a click outside while the aircon names are being edited asks first
    async closeHist() {
      if (this.acEd && !(await askConfirm({ title: 'Discard aircon changes?', message: 'The aircon names you changed are not saved.', confirmText: 'Discard', danger: true }))) return;
      this.hist = null;
    },
    // A unit with one aircon: it is ticked for a new record (3 Dec 2026, review)
    autoTick() { if (this.form && !this.form.id && this.formAircons.length === 1) this.form.airconIds = [this.formAircons[0].id]; },
    propertyPicked() {
      this.form.unitId = '';
      this.form.staffUids = [];
      if (!this.form.id) this.addMe();
      this.loadStaff(this.form.propertyId);
    },
    // 3 Dec 2026 (Khairul): only Maintenance staff are offered (Operations do not do repairs)
    // 2 Dec 2026 (Khairul): a Maintenance person adding a record is put in "Staff doing the maintenance" (they can remove themself)
    addMe() {
      const f = this.form;
      if (!f || !isMaintenanceRole(me.role) || !me.user?.uid || f.staffUids.includes(me.user.uid)) return;
      f.staffUids.push(me.user.uid);
      if (!f.known.some(p => p.uid === me.user.uid)) f.known.push({ uid: me.user.uid, name: me.name || 'Me', role: me.role });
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
      // Aircons removed from the unit since this record was made stay on it (rules: at most 20)
      ticked.push(...this.formRemoved.slice(0, Math.max(0, MAX_AIRCONS - ticked.length)));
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
      const wasProp = f.id ? this.rows.find(x => x.id === f.id)?.propertyId : '';   // an edit that moved the record: both properties
      this.busy = true;
      try {
        if (f.id) await updateDoc(doc(db, 'airconServices', f.id), data);
        else await addDoc(collection(db, 'airconServices'), { ...data, createdBy: me.user.uid, createdByName: me.name || '', createdAt: serverTimestamp() });
        toast(f.id ? 'Service record saved' : 'Service record added');
        this.tmsSync(f.propertyId).then(() => (wasProp && wasProp !== f.propertyId ? this.tmsSync(wasProp) : null));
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
      const pid = this.rows.find(x => x.id === f.id)?.propertyId || f.propertyId;
      try { await deleteDoc(doc(db, 'airconServices', f.id)); toast('Service record deleted'); this.tmsSync(pid); this.closeForm(true); }
      catch (e) { f.error = friendlyError(e, 'delete the service record'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.kpis.k3 { grid-template-columns: repeat(3, minmax(0,1fr)); }
.ac-tools { display: flex; gap: 10px; margin-bottom: 12px; }
.ac-tools .search { flex: 1; max-width: 420px; min-width: 0; }
/* 3 Dec 2026: status drop-down beside the search, a fixed width (full-pick makes the button and its list fill it) */
.ac-status { flex: 0 0 14.5rem; width: 14.5rem; }
@media (max-width: 640px) { .ac-tools { flex-wrap: wrap; } .ac-tools .search { flex-basis: 100%; max-width: none; } .ac-status { flex: 1 1 auto; width: auto; } }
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
/* 3 Dec 2026 (Khairul): hover in the theme colour: a bar on the left on a light grey. Names stay in the text colour (review:
   red names looked like Overdue, and dark mode keeps the dark accent, hard to read). Mouse only, so a tap doesn't leave it on. */
.ac-prop-head:focus-visible, button.ac-row:focus-visible, .ac-rec-tog:focus-visible { background: var(--hover); box-shadow: inset 3px 0 0 var(--accent); }
@media (hover: hover) {
  .ac-prop-head:hover, button.ac-row:hover, .ac-rec-tog:hover { background: var(--hover); box-shadow: inset 3px 0 0 var(--accent); }
}
/* The record line is rounded: square its left side so the bar runs straight */
.ac-rec-tog:hover, .ac-rec-tog:focus-visible { border-top-left-radius: 0; border-bottom-left-radius: 0; }
.ac-chev { flex: 0 0 auto; color: var(--muted); transition: transform var(--med, .2s); }
.ac-prop.open .ac-chev { transform: rotate(90deg); }
/* Name with "4 units · 11 aircons" under it */
.ac-prop-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; }
.ac-prop-name { font-weight: 700; font-size: 15px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ac-sum { color: var(--text-2); white-space: nowrap; font-size: 12.5px; }
.ac-pills { display: flex; gap: 6px; flex: none; }
/* "0 of 11 serviced" over a thin bar: green OK, amber due soon, red overdue; the grey rest is never serviced */
.ac-prog { display: flex; flex-direction: column; gap: 5px; flex: 0 0 11rem; }
.ac-prog-txt { font-size: 12.5px; color: var(--text-2); text-align: right; font-variant-numeric: tabular-nums; }
.ac-prog-txt b { color: var(--text); font-weight: 700; }
.ac-bar { display: flex; height: 6px; border-radius: 999px; overflow: hidden; background: var(--chip); }
.ac-bar i { display: block; height: 100%; transition: width var(--med, .2s) var(--ease, ease); }
.ac-bar .ok { background: var(--green); }
.ac-bar .soon { background: var(--amber); }
.ac-bar .late { background: var(--red); }

/* Its units: Unit · Aircons · Last service · By · Next service · Status */
.ac-units { border-top: 1px solid var(--border); }
/* 2 Dec 2026: fixed widths for the short columns, so By no longer leaves a wide gap before Next service */
/* Unit · Aircons · By · Last service · Next service · Status (By before Last service, 2 Dec 2026); wider gaps between columns */
.ac-row { display: grid; grid-template-columns: minmax(6rem, 1fr) 5rem minmax(10rem, 1.6fr) 7.5rem 7.5rem 10rem; gap: 12px 24px; align-items: center; width: 100%; padding: 10px 14px 10px 42px;
  border: 0; border-bottom: 1px solid var(--border); background: transparent; color: var(--text); font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.ac-row:last-child { border-bottom: 0; }
.ac-row-head { cursor: default; background: var(--chip); color: var(--text-2); font-size: 12.5px; font-weight: 600; }
/* Aircons column: a small aircon icon in the accent colour, then the number */
.ac-count { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-variant-numeric: tabular-nums; }
.ac-ico { flex: none; color: var(--accent); }
/* By: each person's picture (or letter) beside their name; several people wrap */
.ac-people { display: flex; flex-wrap: wrap; gap: 6px 14px; }
.ac-person { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.ac-pname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Empty cells: a soft dash */
.ac-none { color: var(--muted); }
.ac-l, .ac-n { font-variant-numeric: tabular-nums; }
.ac-n.ac-late { color: var(--red); font-weight: 600; }
.ac-n.ac-soon { color: var(--amber); font-weight: 600; }
.ac-units .ac-empty { padding: 12px 14px 12px 42px; }

/* Unit popup (redesigned 2 Dec 2026): code + status pill, property, three stat boxes, then the tabs */
.ac-hist { max-width: 680px; }   /* 2 Dec 2026: was 600px (room for the stat box hints and history cards) */
.ac-h-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ac-h-head h2 { margin: 0; }
.ac-hist-sub { margin: 4px 0 14px; color: var(--text-2); }
.ac-h-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
.ac-h-stat { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); min-width: 0; }
.ac-h-stat b { font-size: 15px; font-variant-numeric: tabular-nums; }
.ac-h-stat.late { border-color: var(--red); background: var(--red-soft); }
.ac-h-stat.late b { color: var(--red); }
.ac-h-stat.soon { border-color: var(--amber); background: var(--amber-soft); }
.ac-h-stat.soon b { color: var(--amber); }
.ac-h-lbl { display: block; font-size: 11.5px; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; color: var(--text-2); }
.ac-h-hint { font-size: 12.5px; color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Small text that must stay readable (--text-2, not --muted) */
.ac-soft { color: var(--text-2); }
/* Service history | Aircons: underline tabs as the Properties unit popup (UnitDrawer .ud-tabs) */
.ac-tabs { margin: 0 0 14px; overflow: visible; }
.ac-tabs button { padding: 10px 14px; cursor: pointer; font: inherit; font-size: 14px; }
.ac-tabs button:disabled { opacity: .45; cursor: not-allowed; }   /* 3 Dec 2026: Service history while aircons are edited */
/* Aircons tab: "Set by ..." and Edit aircons, then one bordered list */
.ac-acs { padding: 0 0 4px; font-size: 14px; }
.ac-acs-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; min-height: 30px; }
.ac-acs-note, .ac-ac-dates, .ac-tick-note { color: var(--text-2); }
.ac-list { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.ac-ac { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 7.25rem; gap: 14px; align-items: center; padding: 10px 12px; border-bottom: 1px solid var(--border); }
.ac-ac:last-child { border-bottom: 0; }
.ac-ac-ico { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 8px; background: var(--accent-soft); color: var(--accent); }
.ac-ac-txt { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
/* Under the name: "[tick] Serviced 02/12/2026", small and quiet */
.ac-dt { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ac-dt svg { flex: none; opacity: .8; }
/* Right side: NEXT SERVICE / "In 6 months" (bold) / 02/06/2027 */
.ac-ac > .pill { justify-self: end; }   /* pills sit at the right edge, not stretched; the column fits the widest one */
.ac-due { display: flex; flex-direction: column; align-items: flex-end; min-width: 6.5rem; text-align: right; line-height: 1.25; }
.ac-due-lbl { font-size: 10.5px; font-weight: 600; letter-spacing: .03em; text-transform: uppercase; color: var(--text-2); }
.ac-due b { font-size: 14.5px; color: var(--text); }
.ac-due-date { font-size: 12px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.ac-due.soon b { color: var(--amber); }
.ac-due.late b { color: var(--red); }
.ac-due.none b { color: var(--muted); font-weight: 400; }
.ac-ac-name { font-weight: 600; overflow-wrap: anywhere; }
/* Edit: number, name box, small x */
.ac-list-ed { padding: 6px 10px; }
.ac-ac-ed { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
.ac-ac-ed .input { flex: 1; min-width: 0; }
.ac-ed-no { flex: 0 0 22px; text-align: center; font-size: 12.5px; font-weight: 600; color: var(--text-2); font-variant-numeric: tabular-nums; }
.ac-x { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--surface); color: var(--text-2); cursor: pointer; }
.ac-x:hover:not(:disabled) { color: var(--red); border-color: var(--red); background: var(--red-soft); }
.ac-x:disabled { opacity: .4; cursor: not-allowed; }
.ac-add { display: flex; gap: 8px; margin-top: 10px; padding: 8px 10px 8px 40px; border: 1px dashed var(--border); border-radius: 10px; }
.ac-add .input { flex: 1; min-width: 0; }
/* Service history: one card per record */
.ac-empty-box { padding: 18px; border: 1px dashed var(--border); border-radius: 10px; text-align: center; color: var(--text-2); font-size: 14px; }
.ac-rec { padding: 8px 10px 8px 6px; border: 1px solid var(--border); border-radius: 10px; margin-bottom: 8px; }
.ac-rec:last-of-type { margin-bottom: 0; }
.ac-rec-top { display: flex; align-items: center; gap: 8px; }
/* The fold button: chevron, date, staff, "All 5 aircons" (the Edit button sits beside it, not inside) */
.ac-rec-tog { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; padding: 4px 6px; border: 0; border-radius: 8px;
  background: transparent; color: var(--text); font: inherit; text-align: left; cursor: pointer; transition: background var(--fast) var(--ease); }
.ac-rec.open .ac-chev { transform: rotate(90deg); }
.ac-rec-count { margin-left: auto; white-space: nowrap; padding-left: 8px; }
.ac-rec-body { padding: 0 6px 4px 34px; }
.ac-rec-date { font-size: 15px; font-variant-numeric: tabular-nums; }
.ac-edit { margin-left: auto; }
/* Opened record: AIRCONS checklist, two columns (one on phones); done = green tick circle, not done = grey dash and grey text */
.ac-rec-sec { margin-top: 6px; }
.ac-rec-sec .ac-h-lbl { margin-bottom: 6px; }
.ac-cl { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px; }
.ac-cl li { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text); min-width: 0; }
.ac-cl li > span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ac-cl-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: var(--green); color: #fff; }
.ac-cl li.off { color: var(--text-2); }
.ac-cl li.off .ac-cl-ico { background: var(--chip); color: var(--muted); }
.ac-rec-notes { margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: var(--chip); font-size: 14px; color: var(--text); white-space: pre-line; overflow-wrap: anywhere; }
.ac-rec-notes .ac-h-lbl { margin-bottom: 2px; }
.ac-rec-by { margin-top: 6px; text-align: right; font-size: 11.5px; }   /* small, bottom right (2 Dec 2026) */
/* Service form: one tick per aircon */
/* Label, "3 of 5 ticked", All / None on one line */
.ac-tick-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px; }
.ac-tick-head label { margin: 0; }
.ac-tick-all { margin-left: auto; display: inline-flex; gap: 12px; }
.ac-link { border: 0; background: none; padding: 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--accent); cursor: pointer; }
.ac-link:disabled { color: var(--muted); cursor: default; }
/* Tiles, two or three per row; ticked = accent border, soft fill and a filled tick box */
.ac-ticks { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 8px; }
.ac-tick { position: relative; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1.5px solid var(--border); border-radius: 10px;
  background: var(--surface); color: var(--text-2); cursor: pointer; font-size: 14px; user-select: none;
  transition: border-color var(--fast) var(--ease), background var(--fast) var(--ease), color var(--fast) var(--ease); }
.ac-tick:hover { border-color: var(--accent); }
.ac-tick-in { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }
.ac-box { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border: 1.5px solid var(--border);
  border-radius: 6px; background: var(--surface); color: transparent; transition: background var(--fast) var(--ease), border-color var(--fast) var(--ease); }
.ac-tick-name { min-width: 0; overflow-wrap: anywhere; line-height: 1.3; }
.ac-tick:has(.ac-tick-in:checked) { border-color: var(--accent); background: var(--accent-soft); color: var(--text); font-weight: 600; }
.ac-tick:has(.ac-tick-in:checked) .ac-box { background: var(--accent); border-color: var(--accent); color: #fff; }
.ac-tick:has(.ac-tick-in:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.ac-tick-note { margin-top: 6px; }
.ac-part { display: block; margin-top: 2px; font-size: 12.5px; color: var(--text-2); }

/* Phones (app.css puts the boxes two per row at 600px): the third box takes the full width */
@media (max-width: 600px) {
  .kpis.k3 > .kpi:nth-child(3) { grid-column: 1 / -1; }
}
/* Phones: property header on two lines (chevron + name, then summary + pills); each unit a small card:
   unit code and status on top, then "Label  value" lines */
/* 3 Dec 2026 (agy review): the unit table needs about 920px. Below that width of the list itself (tablets, half-screen
   windows, phones) each unit is a small card, so Next service and Status are never cut off. */
.ac-wrap { container: aclist / inline-size; }
@container aclist (max-width: 940px) {
  /* Narrow list: chevron + name / units line on top; pills and the bar on a second line under the name */
  .ac-prop-head { flex-wrap: wrap; row-gap: 8px; }
  .ac-prop-main { flex: 1 1 calc(100% - 28px); }
  .ac-sum { white-space: normal; }
  .ac-pills { flex-wrap: wrap; margin-left: 28px; }
  .ac-prog { flex: 1 1 8rem; margin-left: auto; }
  .ac-row-head { display: none; }
  .ac-row { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'u s' 'c c' 'b b' 'l l' 'n n'; gap: 4px 12px; padding: 10px 14px; }
  .ac-u { grid-area: u; } .ac-s { grid-area: s; } .ac-c { grid-area: c; } .ac-l { grid-area: l; } .ac-b { grid-area: b; } .ac-n { grid-area: n; }
  .ac-row > .ac-c, .ac-row > .ac-l, .ac-row > .ac-b, .ac-row > .ac-n { display: flex; justify-content: space-between; align-items: center; gap: 12px; text-align: left; }
  .ac-row > .ac-c::before, .ac-row > .ac-l::before, .ac-row > .ac-b::before, .ac-row > .ac-n::before { content: attr(data-l); color: var(--text-2); font-size: 12.5px; font-weight: 500; }
  .ac-row .ac-people { justify-content: flex-end; }
  .ac-u { font-size: 15px; }
  .ac-s { text-align: right; }
  .ac-u { align-self: start; padding-top: 2px; }
}
@media (max-width: 640px) {
  /* Popup on phones (2 Dec 2026): the three boxes stay on one row, smaller; the add row not indented */
  .ac-h-stats { gap: 6px; }
  .ac-h-stat { padding: 8px 9px; border-radius: 9px; }
  .ac-h-stat b { font-size: 13.5px; }
  .ac-h-lbl { font-size: 10.5px; }
  .ac-h-hint { font-size: 11.5px; }
  /* A record's line: date and staff on top, "2 of 5 aircons" under the date; Edit stays at the right, never covering it */
  .ac-rec-tog { flex-wrap: wrap; row-gap: 2px; }
  .ac-rec-tog .ac-people { flex: 1 1 auto; min-width: 0; }
  .ac-rec-tog .ac-pname { max-width: 9rem; }
  .ac-rec-count { flex-basis: 100%; margin-left: 0; padding-left: 26px; }
  .ac-rec-top .btn { flex: none; align-self: center; }
  .ac-rec-body { padding-left: 32px; }
  .ac-add { padding-left: 10px; }
  /* Aircon rows: icon · name · next service; the pill goes under the name */
  .ac-ac { grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 6px; }
  .ac-ac > .pill { grid-column: 2; grid-row: 2; justify-self: start; }
  .ac-due { grid-row: 1 / span 2; grid-column: 3; }
  .ac-cl { grid-template-columns: minmax(0, 1fr); }
  .ac-dt { white-space: normal; }
}
/* Animations (app.css timing: --fast .15s, --med .22s, --ease). Hover colours ease in. */
.ac-prop-head, .ac-row, .ac-rec-tog { transition: background var(--fast) var(--ease), box-shadow var(--fast) var(--ease); }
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
  .ac-chev, .ac-prop-head, .ac-row, .ac-rec-tog, .ac-fade-enter-active, .ac-fade-leave-active { transition: none; }
  .ac-list-enter-active, .ac-drop-enter-active, .ac-drop-leave-active, .ac-units .ac-row:not(.ac-row-head), .ac-rec { animation: none; }
}
</style>
