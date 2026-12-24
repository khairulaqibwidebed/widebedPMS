<template>
  <div>
    <div class="notice warn" v-show="!acc.viewOnly && notSetUp && (property.code || '').toUpperCase() === 'DM'">
      <span>{{ `${notSetUp} units aren't set up yet.` }}</span> <button class="link" style="margin-left:8px" @click="$emit('starter')" :disabled="busy">{{ `Load D'Majestic starter settings from ${monthName(asOf)}` }}</button>
    </div>
    <section class="card">
      <h2 class="t">{{ `Units · ${units.length}` }}</h2>
      <p class="card-intro" v-if="acc.viewOnly">{{ `Every unit in this property with its owner code, type and rooms. ${acc.canAdd ? 'You can add a unit; changes to' : 'Changes to'} units, fees and rent are made by Accounting and Directors.` }}</p>
      <p class="card-intro" v-else>{{ `Today is ${dayShort(today, today)} ${today.slice(0, 4)}. ${view === 'unit' ? 'Units in number order.' : 'The next move comes first.'} Click a date to see its booking, or a unit to change its settings.` }}</p>
      <!-- 22 Dec 2026: how many units move this week; a click shows only those -->
      <div class="uv-tiles" v-if="!acc.viewOnly" role="group" aria-label="Show units">
        <button type="button" class="uv-tile" v-for="t in tiles" :key="t.key" :class="[t.key, { on: show === t.key }]" :aria-pressed="show === t.key" @click="show = t.key">
          <b>{{ t.n }}</b><span>{{ t.label }}</span><small>{{ t.sub }}</small></button>
      </div>
      <div class="toolbar">
        <input class="input" type="search" placeholder="Search unit or owner" v-model="search" aria-label="Search unit">
        <!-- 16 Nov 2026 (Khairul): filter by the term of today's booking (Type of rent on the booking form), or vacant -->
        <OptionPicker class="uf-pick" v-if="!acc.viewOnly && view === 'unit' && !ranged" v-model="term" :options="termOptions" label="Filter units" />
        <!-- 22 Dec 2026 (Khairul): pick the stay in one calendar and every unit is marked Free or Taken -->
        <DateRange class="uv-range" v-if="!acc.viewOnly" v-model:from="from" v-model:to="to" :min="today" />
        <!-- 22 Dec 2026 (Khairul, mockup A): with dates picked, the order switch gives way to All / Free / Taken -->
        <div class="seg slide light inline uv-view" role="group" aria-label="Show free or taken units" v-if="!acc.viewOnly && ranged">
          <button type="button" v-for="o in availOptions" :key="o.key" :class="{ on: avail === o.key }" :aria-pressed="avail === o.key" @click="avail = o.key">{{ o.label }} <span class="uv-n">{{ o.n }}</span></button>
        </div>
        <div class="seg slide light inline uv-view" role="group" aria-label="Order of units" v-else-if="!acc.viewOnly">
          <button type="button" :class="{ on: view === 'unit' }" :aria-pressed="view === 'unit'" @click="view = 'unit'">Unit number</button>
          <button type="button" :class="{ on: view === 'soon' }" :aria-pressed="view === 'soon'" @click="view = 'soon'">Soonest move</button>
        </div>
      </div>
      <p class="uv-free" v-if="ranged && !acc.viewOnly && (!occReady || occError)" aria-live="polite">{{ occError ? 'Some bookings could not be read, so availability is not shown.' : 'Reading the bookings…' }}</p>
      <Paged v-if="acc.viewOnly" :items="shown" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table uf-table">
          <thead><tr><th>Unit</th><th>Owner</th><th>Type</th><th class="num">Bedrooms</th><th class="num">Bathrooms</th><th class="num">Size (sq ft)</th><template v-if="acc.bkView"><th class="uv-mid">Rent status</th><th>Next move-out</th><th>Next move-in</th><th>Vacant since</th></template></tr></thead>
          <tbody>
            <tr v-for="row in pageRows" :key="row.id" :class="{ clickable: acc.canEdit }" @click="acc.canEdit && $emit('open', row)">
              <td class="strong">{{ row.unitCode }}</td>
              <td>{{ labelOf(row.ownerId) || '—' }}</td>
              <td>{{ row.info?.type || '—' }}</td>
              <td class="num">{{ row.info?.bedrooms ?? '—' }}</td>
              <td class="num">{{ row.info?.bathrooms ?? '—' }}</td>
              <td class="num">{{ row.info?.sizeSqft ?? '—' }}</td>
              <!-- 24 Dec 2026 (Khairul): rent status for view-only roles who may read bookings; no rent amount or booking details -->
              <template v-if="acc.bkView">
                <td class="uv-mid"><span class="muted" v-if="!occReady">…</span><template v-else><span class="pill" :class="occOf(row).now ? 'green' : 'grey'">{{ occOf(row).now ? 'Tenanted' : 'Vacant' }}</span><small class="muted term-tag" v-if="occOf(row).now">{{ TERM_LABEL[termOf(occOf(row).now)] }}</small></template></td>
                <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else-if="occOf(row).now?.departure"><b>{{ dayShort(occOf(row).now.departure, today) }}</b> <span class="uv-tag" :class="soon(occOf(row).now.departure) && 'out'">{{ leftText(daysTo(occOf(row).now.departure, today)) }}</span></template><span class="dash" v-else>—</span></td>
                <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else-if="occOf(row).next?.arrival"><b>{{ dayShort(occOf(row).next.arrival, today) }}</b> <span class="uv-tag" :class="soon(occOf(row).next.arrival) && 'in'">{{ leftText(daysTo(occOf(row).next.arrival, today)) }}</span><small class="muted uv-pend" v-if="occOf(row).next.status === 'pending'">awaiting payment</small></template><span class="dash" v-else>—</span></td>
                <td class="nw"><span class="muted" v-if="!occReady">…</span><span class="dash" v-else-if="occOf(row).now">—</span><template v-else-if="occOf(row).last">{{ dayShort(occOf(row).last.departure, today) }}<small class="muted uv-sub">{{ agoText(occOf(row).last.departure, today) }}</small></template><template v-else>Never booked</template></td>
              </template>
            </tr>
            <SkeletonRows v-if="loading && !shown.length" table :cols="acc.bkView ? 10 : 6" />
            <tr v-show="!loading && !shown.length"><td :colspan="acc.bkView ? 10 : 6" class="muted">No units match.</td></tr>
          </tbody>
        </table>
      </div>
      </Paged>
      <!-- 22 Dec 2026: two views of the same units. Unit number = one table; Soonest move = a table per group. Phones get cards. -->
      <Paged v-else-if="ranged" :key="'free' + avail + show + from + to" :items="shown" v-slot="{ pageRows }">
      <div class="uv-list">
        <div class="uv-group" v-for="g in freeGroups(pageRows)" :key="g.name">
          <h3 class="uv-ghead">{{ g.name }} <span class="muted">· {{ g.count }}</span></h3>
          <div class="table-wrap uv-wide">
            <table class="table uf-table uv-table">
              <colgroup><col style="width:26%"><col style="width:33%"><col style="width:16%"><col style="width:17%"><col style="width:8%"></colgroup>
              <thead><tr><th class="uv-gname"><b>{{ g.name }}</b> · {{ g.count }}</th><th>{{ g.head }}</th><th class="uv-mid">Status</th><th>Current rent</th><th></th></tr></thead>
              <tbody>
                <tr class="clickable" v-for="row in g.rows" :key="row.id" @click="$emit('open', row)">
                  <td class="strong">{{ row.unitCode }}<div class="owner-sub">{{ labelOf(row.ownerId) || 'No owner linked' }}</div></td>
                  <td><b class="uv-main">{{ freeOf(row).main }}</b><span class="uv-tag" :class="freeOf(row).tagCls" v-if="freeOf(row).tag">{{ freeOf(row).tag }}</span></td>
                  <td class="uv-mid"><span class="pill" :class="freeOf(row).cls">{{ freeOf(row).label }}</span></td>
                  <td><template v-if="occReady && rentText(occOf(row).now)">{{ rentText(occOf(row).now) }}</template><span class="dash" v-else>—</span></td>
                  <td class="num nw"><button type="button" class="editlink" :aria-label="`Edit ${row.unitCode}`" @click.stop="$emit('open', row)">Edit</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="uv-cards">
            <div class="uv-card" v-for="row in g.rows" :key="row.id" @click="$emit('open', row)">
              <div class="uv-chead"><button type="button" class="uv-code" :aria-label="`Edit ${row.unitCode}`" @click.stop="$emit('open', row)">{{ row.unitCode }}</button>
                <span class="pill" :class="freeOf(row).cls">{{ freeOf(row).label }}</span></div>
              <b class="uv-main">{{ freeOf(row).main }}</b><span class="uv-tag" :class="freeOf(row).tagCls" v-if="freeOf(row).tag">{{ freeOf(row).tag }}</span>
            </div>
          </div>
        </div>
        <p class="muted uv-none" v-if="!shown.length">{{ loading ? 'Reading the units…' : 'No units match.' }}</p>
      </div>
      </Paged>
      <Paged v-else :key="view + show + term" :items="shown" v-slot="{ pageRows }">
      <div class="uv-list" :class="view">
        <div class="uv-group" v-for="g in groupsOf(pageRows)" :key="g.name">
          <h3 class="uv-ghead" v-if="g.name">{{ g.name }} <span class="muted">· {{ g.count }}</span></h3>
          <div class="table-wrap uv-wide">
            <table class="table uf-table uv-table" v-if="view === 'unit'">
              <colgroup><col style="width:16%"><col style="width:11%"><col style="width:14%"><col style="width:11%"><col style="width:15%"><col style="width:15%"><col style="width:11%"><col style="width:7%"></colgroup>
              <thead><tr><th>Unit</th><th>Booking source</th><th class="num">Rental amount (RM)</th><th class="uv-mid">Rent status</th><th>Next move-out</th><th>Next move-in</th><th>Vacant since</th><th></th></tr></thead>
              <tbody>
                <tr class="clickable" v-for="row in g.rows" :key="row.id" @click="$emit('open', row)">
                  <!-- 20 Nov 2026 (Khairul): owner muted under the unit code (search finds owners too); empty cells show a light-grey dash -->
                  <td class="strong">{{ row.unitCode }}<div class="owner-sub" v-if="labelOf(row.ownerId)">{{ labelOf(row.ownerId) }}</div></td>
                  <td><span class="muted" v-if="!occReady">…</span><template v-else-if="sourceOf(occOf(row).now)">{{ sourceOf(occOf(row).now) }}</template><span class="dash" v-else>—</span></td>
                  <td class="num nw"><span class="muted" v-if="!occReady">…</span><template v-else-if="rentOf(occOf(row).now)">{{ amt(rentOf(occOf(row).now).amount) }}<small class="muted uv-sub">{{ rentOf(occOf(row).now).monthly ? 'per month' : 'whole stay' }}</small></template><span class="dash" v-else>—</span></td>
                  <td class="uv-mid"><span class="muted" v-if="!occReady">…</span><template v-else><span class="pill" :class="occOf(row).now ? 'green' : 'grey'">{{ occOf(row).now ? 'Tenanted' : 'Vacant' }}</span><small class="muted term-tag" v-if="occOf(row).now">{{ TERM_LABEL[termOf(occOf(row).now)] }}</small></template></td>
                  <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else><button type="button" class="uv-mv" v-if="occOf(row).now?.departure" @click.stop="openMove(row, 'out', $event)"><b>{{ dayShort(occOf(row).now?.departure, today) }}</b><span class="uv-tag" :class="soon(occOf(row).now?.departure) && 'out'">{{ leftText(daysTo(occOf(row).now?.departure, today)) }}</span></button><span class="dash" v-else>—</span></template></td>
                  <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else><button type="button" class="uv-mv" v-if="occOf(row).next?.arrival" @click.stop="openMove(row, 'in', $event)"><b>{{ dayShort(occOf(row).next?.arrival, today) }}</b><span class="uv-tag" :class="soon(occOf(row).next?.arrival) && 'in'">{{ leftText(daysTo(occOf(row).next?.arrival, today)) }}</span></button><span class="dash" v-else>—</span><small class="muted uv-pend" v-if="occOf(row).next?.status === 'pending'" title="Saved before payment; the unit is held">awaiting payment</small></template></td>
                  <td class="nw"><span class="muted" v-if="!occReady">…</span><span class="dash" v-else-if="occOf(row).now">—</span><template v-else-if="occOf(row).last">{{ dayShort(occOf(row).last.departure, today) }}<small class="muted uv-sub">{{ agoText(occOf(row).last.departure, today) }}</small></template><template v-else>Never booked</template></td>
                  <td class="num nw"><button type="button" class="editlink" :aria-label="`Edit ${row.unitCode}`" @click.stop="$emit('open', row)">Edit ›</button></td>
                </tr>
                <SkeletonRows v-if="loading && !shown.length" table :cols="8" />
              </tbody>
            </table>
            <table class="table uf-table uv-table" v-else>
              <colgroup><col style="width:22%"><col style="width:18%"><col style="width:18%"><col style="width:17%"><col style="width:17%"><col style="width:8%"></colgroup>
              <thead><tr><th class="uv-gname"><b>{{ g.name }}</b> · {{ g.count }}</th><th>Next move-out</th><th>Next move-in</th><th class="uv-mid">Rent status</th><th>Current booking</th><th></th></tr></thead>
              <tbody>
                <tr class="clickable" v-for="row in g.rows" :key="row.id" @click="$emit('open', row)">
                  <td class="strong">{{ row.unitCode }}<div class="owner-sub">{{ labelOf(row.ownerId) || 'No owner linked' }}</div></td>
                  <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else><button type="button" class="uv-mv" v-if="occOf(row).now?.departure" @click.stop="openMove(row, 'out', $event)"><b>{{ dayShort(occOf(row).now?.departure, today) }}</b><span class="uv-tag" :class="soon(occOf(row).now?.departure) && 'out'">{{ leftText(daysTo(occOf(row).now?.departure, today)) }}</span></button><span class="dash" v-else>—</span></template></td>
                  <td class="uv-mvtd"><span class="muted" v-if="!occReady">…</span><template v-else><button type="button" class="uv-mv" v-if="occOf(row).next?.arrival" @click.stop="openMove(row, 'in', $event)"><b>{{ dayShort(occOf(row).next?.arrival, today) }}</b><span class="uv-tag" :class="soon(occOf(row).next?.arrival) && 'in'">{{ leftText(daysTo(occOf(row).next?.arrival, today)) }}</span></button><span class="dash" v-else>—</span><small class="muted uv-pend" v-if="occOf(row).next?.status === 'pending'" title="Saved before payment; the unit is held">awaiting payment</small></template></td>
                  <td class="uv-mid"><span class="muted" v-if="!occReady">…</span><template v-else><span class="pill" :class="occOf(row).now ? 'green' : 'grey'">{{ occOf(row).now ? 'Tenanted' : 'Vacant' }}</span><small class="muted term-tag" v-if="occOf(row).now">{{ TERM_LABEL[termOf(occOf(row).now)] }}</small></template></td>
                  <td><span class="muted" v-if="!occReady">…</span><template v-else-if="occOf(row).now">{{ sourceOf(occOf(row).now) }}<small class="muted uv-sub">{{ rentText(occOf(row).now) }}</small></template><span class="dash" v-else>—</span></td>
                  <td class="num nw"><button type="button" class="editlink" :aria-label="`Edit ${row.unitCode}`" @click.stop="$emit('open', row)">Edit</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="uv-cards">
            <div class="uv-card" v-for="row in g.rows" :key="row.id" @click="$emit('open', row)">
              <div class="uv-chead"><button type="button" class="uv-code" :aria-label="`Edit ${row.unitCode}`" @click.stop="$emit('open', row)">{{ row.unitCode }}</button>
                <span class="muted" v-if="!occReady">…</span><span class="pill" v-else :class="occOf(row).now ? 'green' : 'grey'">{{ occOf(row).now ? 'Tenanted' : 'Vacant' }}</span></div>
              <div class="uv-cmv"><div><small class="muted">Next move-out</small><button type="button" class="uv-mv" v-if="occOf(row).now?.departure" @click.stop="openMove(row, 'out', $event)"><b>{{ dayShort(occOf(row).now?.departure, today) }}</b><span class="uv-tag" :class="soon(occOf(row).now?.departure) && 'out'">{{ leftText(daysTo(occOf(row).now?.departure, today)) }}</span></button><span class="dash" v-else>{{ occReady ? '—' : '…' }}</span></div>
                <div><small class="muted">Next move-in</small><button type="button" class="uv-mv" v-if="occOf(row).next?.arrival" @click.stop="openMove(row, 'in', $event)"><b>{{ dayShort(occOf(row).next?.arrival, today) }}</b><span class="uv-tag" :class="soon(occOf(row).next?.arrival) && 'in'">{{ leftText(daysTo(occOf(row).next?.arrival, today)) }}</span></button><span class="dash" v-else>{{ occReady ? '—' : '…' }}</span><small class="muted uv-pend" v-if="occOf(row).next?.status === 'pending'" title="Saved before payment; the unit is held">awaiting payment</small></div></div>
            </div>
          </div>
        </div>
        <p class="muted uv-none" v-if="!shown.length">{{ loading || (!occReady && show !== 'all') ? 'Reading the units…' : 'No units match.' }}</p>
      </div>
      </Paged>
      <p class="help occ-note" v-if="!acc.viewOnly || acc.bkView">{{ occError || 'From the bookings in the PMS: offline bookings and the last eZee upload. Bookings made in eZee after that upload are not here yet. Cancelled bookings are left out.' }}</p>
      <div class="card-foot"><span>{{ acc.viewOnly ? `Showing ${shown.length} of ${units.length} units` : `Showing ${shown.length} of ${units.length} units${occReady ? ` · ${tenanted} tenanted · ${units.length - tenanted} vacant` : ''}` }}</span></div>
    </section>

    <section class="card" style="margin-top:20px" v-if="acc.figures">
      <h2 class="t">Audit log · unit settings</h2>
      <p class="card-intro">Every change is recorded with who, when, old and new value, effective month and reason. Saving asks for the reason. Entries can't be edited or deleted.</p>
      <Paged :items="unitAudits" keep-page @page="$emit('audit-page', $event)" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table audit-tbl hover-rows">
          <colgroup><col style="width:170px"><col style="width:130px"><col style="width:110px"><col><col style="width:120px"><col style="width:22%"></colgroup>
          <thead><tr><th>When</th><th>Who</th><th>Unit</th><th>Change</th><th>Effective from</th><th>Reason</th></tr></thead>
          <tbody>
            <template v-for="a in pageRows" :key="a.id">
              <tr><td class="nw">{{ stamp(a.at) }}</td><td class="nw">{{ a.userName || '' }}</td><td class="nw">{{ unitCodeOf(a.entity) }}</td>
                <td><div class="chg" v-for="(c, i) in changeList(a)" :key="i">{{ c }}</div></td><td>{{ a.month ? shortName(a.month) : '—' }}</td><td>{{ a.reason || '—' }}</td></tr>
            </template>
            <tr v-show="!unitAudits.length"><td colspan="6" class="muted">No unit changes recorded yet.</td></tr>
          </tbody>
        </table>
      </div>
      </Paged>
      <div class="more-row" v-show="auditMore && unitAudits.length <= 10"><button type="button" class="btn" @click="$emit('more-audits')" :disabled="auditBusy">Load 30 more changes</button></div>
    </section>

    <!-- 22 Dec 2026: the booking a move date comes from -->
    <Transition name="uv-fade"><div class="uv-back" v-if="move" @click="closeMove()"></div></Transition>
    <Transition name="uv-zoom">
      <div class="card uv-pop" v-if="move" role="dialog" aria-modal="true" :aria-label="`${move.head} booking`" v-esc="() => closeMove()">
        <div class="uv-phead"><span class="muted">{{ `${move.head} · ${move.unitCode}` }}</span><button type="button" class="icon-btn" ref="moveClose" aria-label="Close" @click="closeMove()">×</button></div>
        <h3 class="uv-ptitle">{{ refOf(move.b) }}</h3>
        <dl class="uv-dl">
          <div><dt>Check-in</dt><dd>{{ dayName(move.b.arrival) }}</dd></div>
          <div><dt>Check-out</dt><dd>{{ dayName(move.b.departure) }}</dd></div>
          <div><dt>Nights</dt><dd>{{ nightsOf(move.b) }}</dd></div>
          <div><dt>Source</dt><dd>{{ sourceOf(move.b) }}</dd></div>
          <div><dt>Amount</dt><dd>{{ rentText(move.b) || '—' }}</dd></div>
          <div v-if="move.b.status === 'pending'"><dt>Payment</dt><dd>Awaiting payment</dd></div>
        </dl>
        <RouterLink v-if="move.b.kind === 'offline'" class="btn btn-primary uv-open" :to="`/Portfolio/bookings?property=${encodeURIComponent(property.id)}&id=${encodeURIComponent(move.b.id)}`">Open booking</RouterLink>
      </div>
    </Transition>
  </div>
</template>

<script>
// A property's Units tab: the units table with search and arrangement filters, and the unit settings audit log.
// Clicking a unit asks the page to open the unit drawer.
// 16 Nov 2026: Purchase price and Last changed columns replaced by Rent status (Tenanted / Vacant), Next move-out and Next move-in,
// worked out from this property's eZee bookings (propertyId + departureMonth in the next 30 months, no new index) and offline bookings.
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { amt, monthName, stamp, dayOffset } from '@/lib/format.js';
import OptionPicker from '@/components/OptionPicker.vue';
import DateRange from '@/components/DateRange.vue';
import { termOf } from '@/lib/rent-term.js';
import { occupancy, availability, soonestOf, groupOf, GROUPS, SOON_DAYS, daysTo, nightsOf, dayName, dayShort, weekText, leftText, agoText } from '@/lib/unit-moves.js';   // 22 Dec 2026
const TERM_LABEL = { short: 'Daily Lease', mid: 'Monthly Lease', long: 'Yearly Lease' };   // 20 Nov 2026 (Khairul)
import { UNIT_FILTERS, matchArrangement, arrLabel, isFixedTerms, shortName, prevMonth, changeList, ownerLabel } from '@/lib/portfolio-data.js';

export default {
  components: { OptionPicker, DateRange },
  props: {
    property: { type: Object, required: true },
    units: { type: Array, required: true },
    owners: { type: Array, required: true },
    audits: { type: Array, required: true },
    auditMore: { type: Boolean, default: false },
    auditBusy: { type: Boolean, default: false },
    filter: { type: String, default: 'all' },   // set by the page, so the Overview cards can open the tab filtered
    asOf: { type: String, required: true },
    busy: { type: Boolean, default: false },
    loading: { type: Boolean, default: false },
    acc: { type: Object, required: true }
  },
  emits: ['open', 'starter', 'update:filter', 'audit-page', 'more-audits'],
  data() { return { UNIT_FILTERS, TERM_LABEL, search: '', term: 'all', today: dayOffset(0), occ: {}, occReady: false, occError: '', occSeq: 0,
    view: 'unit',   // 22 Dec 2026: 'unit' (number order) or 'soon' (soonest move first)
    show: 'all',    // the count box picked: all | out | in | tenanted | vacant
    from: '', to: '',   // 22 Dec 2026: the stay being checked for free units
    stays: [],         // every booking read for this property, confirmed owner bookings included
    avail: 'all',      // with dates picked: all | free | taken
    move: null };   // the move date whose booking is open: { unitCode, head, b, from }
  },
  watch: { ranged(v) { if (!v) this.avail = 'all'; }, 'property.id': { immediate: true, handler() { if (!this.acc.viewOnly || this.acc.bkView) this.loadOcc(); } } },
  computed: {
    ranged() { return !!this.from && !!this.to && this.to > this.from; },
    free() { return this.ranged ? availability(this.stays, this.from, this.to) : {}; },
    freeCount() { return this.units.filter(x => this.free[x.id]?.free !== false).length; },
    availOptions() {
      const known = this.occReady && !this.occError, free = this.freeCount;
      return [['all', 'All', this.units.length], ['free', 'Free', free], ['taken', 'Taken', this.units.length - free]].map(([key, label, n]) => ({ key, label, n: known || key === 'all' ? n : '…' }));
    },
    rangeNights() { return nightsOf({ arrival: this.from, departure: this.to }); },
    // All · Short / Mid / Long term (today's booking) · Vacant only, with counts once the bookings are read
    termOptions() {
      // Not set up (16 Nov 2026): units with no arrangement/fee yet; counted straight away (doesn't need the bookings)
      const n = k => (this.occReady || k === 'notset' || k === 'all' ? ` · ${this.units.filter(x => this.termMatch(x, k)).length}` : '');
      return [['all', 'All units'], ['short', 'Short term'], ['mid', 'Mid term'], ['long', 'Long term'], ['vacant', 'Vacant only'], ['notset', 'Not set up']].map(([value, label]) => ({ value, label: label + n(value) }));
    },
    tenanted() { return this.units.filter(x => this.occOf(x).now).length; },
    tiles() {
      const n = k => (this.occReady || k === 'all' ? this.units.filter(x => this.showMatch(x, k)).length : '…'), wk = weekText(this.today);
      return [['all', 'All units', 'in this property'], ['out', 'Moving out', wk], ['in', 'Moving in', wk], ['tenanted', 'Tenanted', 'today'], ['vacant', 'Vacant', 'today']].map(([key, label, sub]) => ({ key, label, sub, n: n(key) }));
    },
    notSetUp() { return this.units.filter(x => !x.terms).length; },
    fixedTotal() { return this.units.filter(x => isFixedTerms(x.terms)).reduce((s, x) => s + (Number(x.terms.fixedRentAmount) || 0), 0); },
    shown() {
      const q = this.search.trim().toLowerCase();
      const list = this.units.filter(x => (!q || x.unitCode.toLowerCase().includes(q) || this.labelOf(x.ownerId).toLowerCase().includes(q))
        && (this.acc.viewOnly || (this.showMatch(x, this.show) && (this.ranged || this.view !== 'unit' || this.termMatch(x, this.term)))));
      if (!this.acc.viewOnly && this.ranged) {
        const taken = x => (this.free[x.id]?.free === false ? 1 : 0), end = x => (taken(x) ? this.free[x.id].end : '');
        return list.filter(x => this.avail === 'all' || taken(x) === (this.avail === 'taken' ? 1 : 0))
          .sort((a, b) => taken(a) - taken(b) || end(a).localeCompare(end(b)));
      }
      if (this.acc.viewOnly || this.view === 'unit') return list;
      const n = x => soonestOf(this.occOf(x), this.today) ?? Infinity;
      return list.map((x, i) => [x, n(x), i]).sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] - b[1])).map(r => r[0]);
    },
    // Units in each Soonest move group, over every page
    groupCounts() { const c = {}; if (this.view === 'soon') for (const x of this.shown) { const g = this.groupName(x); c[g] = (c[g] || 0) + 1; } return c; },
    unitAudits() { return this.audits.filter(x => /^unit/.test(x.action || '')); }
  },
  methods: {
    // Each unit's booking today (now) and the next one after today (next): eZee and offline, cancelled left out
    async loadOcc() {
      const pid = this.property?.id, seq = ++this.occSeq;
      this.occReady = false; this.occError = ''; this.today = dayOffset(0); this.stays = [];
      if (!pid) return;
      const months = []; let y = +this.today.slice(0, 4), m = +this.today.slice(5, 7);
      for (let i = 0; i < 30; i++) { months.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
      // 22 Dec 2026: id and kind kept, so a move date can open its booking
      const read = (q, kind) => getDocs(q).then(s => s.docs.map(d => ({ ...d.data(), id: d.id, kind }))).catch(e => { console.warn('Rent status:', e.code || e.message); this.occError = 'Some bookings could not be read, so rent status may be incomplete.'; return []; });
      // 16 Nov 2026: and the 12 months before, for "Vacant since" (the last stay that ended)
      const past = []; y = +this.today.slice(0, 4); m = +this.today.slice(5, 7);
      for (let i = 0; i < 12; i++) { m--; if (m < 1) { m = 12; y--; } past.push(`${y}-${String(m).padStart(2, '0')}`); }
      const [ez, ezPast, off, own] = await Promise.all([
        read(query(collection(db, 'bookings'), where('propertyId', '==', pid), where('departureMonth', 'in', months)), 'ezee'),
        read(query(collection(db, 'bookings'), where('propertyId', '==', pid), where('departureMonth', 'in', past)), 'ezee'),
        read(query(collection(db, 'offlineBookings'), where('propertyId', '==', pid)), 'offline'),
        // Confirmed owner bookings hold the unit too, as on the Booking Form; no access to them just means none
        getDocs(query(collection(db, 'ownerBookingRequests'), where('propertyId', '==', pid), where('status', '==', 'confirmed')))
          .then(s => s.docs.map(d => ({ ...d.data(), status: '' }))).catch(() => [])]);
      if (seq !== this.occSeq) return;
      this.stays = [...ez, ...ezPast, ...off, ...own];
      this.occ = occupancy([...ez, ...ezPast, ...off], this.today); this.occReady = true;
    },
    occOf(row) { return this.occ[row.id] || { now: null, next: null, last: null }; },
    // One unit over the picked dates: the pill, the bold line and the small tag under it
    freeOf(row) {
      if (!this.occReady || this.occError) return { cls: 'grey', label: '…', main: '…', tag: '', tagCls: '' };
      const f = this.free[row.id], day = iso => dayShort(iso, this.today), all = this.rangeNights;
      const whole = `All ${all} night${all === 1 ? '' : 's'}`;
      if (!f || f.free) {
        const next = f?.nextIn ? `next check-in ${day(f.nextIn)}` : 'No bookings ahead';
        return { cls: 'green', label: 'Free', main: whole, tag: f?.freeFrom && f.freeFrom >= this.today ? `Free from ${day(f.freeFrom)} · ${next}` : next, tagCls: 'free' };
      }
      const left = all - f.booked;
      return { cls: 'amber', label: 'Taken', main: f.start > this.from ? `Booked ${day(f.start)} to ${day(f.end)}` : day(f.end),
        tag: left ? `${left} of ${all} nights free` : 'No nights free', tagCls: 'out' };
    },
    // Free and Taken tables for the rows on this page, with the property-wide counts of what is listed
    freeGroups(rows) {
      const taken = x => this.free[x.id]?.free === false, count = list => `${list.length} unit${list.length === 1 ? '' : 's'}`;
      if (!this.occReady || this.occError) return rows.length ? [{ name: 'Units', head: 'Availability', rows, count: count(this.shown) }] : [];
      return [['Free', 'Free for your dates', x => !taken(x)], ['Taken', 'Free again', taken]]
        .map(([name, head, is]) => ({ name, head, rows: rows.filter(is), count: count(this.shown.filter(is)) })).filter(g => g.rows.length);
    },
    soon(iso) { return daysTo(iso, this.today) <= SOON_DAYS; },
    showMatch(x, k) {
      if (k === 'all') return true;
      const o = this.occOf(x);
      return k === 'out' ? !!o.now && this.soon(o.now.departure) : k === 'in' ? !!o.next && this.soon(o.next.arrival) : k === 'tenanted' ? !!o.now : !o.now;
    },
    groupName(x) { return this.occReady ? groupOf(soonestOf(this.occOf(x), this.today)) : 'Reading the bookings'; },
    // One table in Unit number; one per group in Soonest move (empty groups left out)
    groupsOf(rows) {
      if (this.view === 'unit') return rows.length || this.loading ? [{ name: '', rows }] : [];
      return ['Reading the bookings', ...GROUPS].map(name => ({ name, rows: rows.filter(x => this.groupName(x) === name), count: `${this.groupCounts[name] || 0} unit${this.groupCounts[name] === 1 ? '' : 's'}` })).filter(g => g.rows.length);
    },
    openMove(row, which, e) {
      const o = this.occOf(row), b = which === 'out' ? o.now : o.next; if (!b) return;
      this.move = { unitCode: row.unitCode, head: which === 'out' ? 'Next move-out' : 'Next move-in', b, from: e?.currentTarget };
      this.$nextTick(() => this.$refs.moveClose?.focus());
    },
    closeMove() { const f = this.move?.from; this.move = null; f?.focus?.(); },
    refOf(b) { return b.reservationNo ? `eZee booking #${b.reservationNo}` : `Offline ${b.bookingNo || b.id}`; },
    rentText(b) { const r = this.rentOf(b); return r ? `RM ${amt(r.amount).replace(/\.00$/, '')}${r.monthly ? ' /month' : ''}` : ''; },
    daysTo, nightsOf, dayName, dayShort, leftText, agoText, termOf,
    termMatch(x, k) { if (k === 'notset') return !x.terms; const now = this.occOf(x).now; return k === 'all' || (k === 'vacant' ? !now : !!now && termOf(now) === k); },
    // Where today's booking came from: the offline booking form's source, or eZee's Source
    sourceOf(b) { return b ? (b.bookingSource || b.source && !['direct', 'import'].includes(b.source) && b.source || (b.reservationNo ? 'eZee' : 'Offline')) : ''; },
    // What the tenant pays us: offline monthly rent (or the stay's rental), eZee room charges for the stay (before tax)
    rentOf(b) {
      if (!b) return null;
      if (b.longTerm && +b.monthlyRent > 0) return { amount: +b.monthlyRent, monthly: true };
      const v = b.reservationNo ? +b.allRoomCharges : +b.rental;
      return v > 0 ? { amount: v, monthly: false } : null;
    },
    amt, monthName, stamp, arrLabel, shortName, changeList, matchArrangement, isFixedTerms,
    labelOf(id) { return ownerLabel(this.owners, id, this.acc.viewOnly); },
    unitCodeOf(e) { const id = (e || '').split('/')[1]; return this.units.find(x => x.id === id)?.unitCode || '—'; },
    futureOf(row) { return (row.termHistory || []).filter(h => h.effectiveFrom > this.asOf).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0] || null; },
    futureText(row) {
      const f = this.futureOf(row); if (!f) return '';
      const now = row.terms;
      const from = `${arrLabel(f.arrangement)}${f.fixedRentAmount ? ' RM ' + amt(f.fixedRentAmount) : ''} from ${shortName(f.effectiveFrom)}`;
      return isFixedTerms(now) ? `RM ${amt(now.fixedRentAmount)} until ${shortName(prevMonth(f.effectiveFrom))} · then ${from}` : `Changes to ${from}`;
    }
  }
};
</script>

<style scoped>
.dash { color: var(--muted); opacity: .6; }   /* 20 Nov 2026: empty cells fade back (3 Dec: theme colour, works in dark mode) */
.owner-sub { font-size: 12px; font-weight: 400; color: var(--muted); margin-top: 2px; }
/* 16 Nov 2026: Vacant only tick box beside the filter drop-down; the drop-down button and its list are the same width */
.uf-pick { width: 220px; flex: none; }
/* 3 Dec 2026: unit code on one line (C-01-03A broke over three lines at half screen); owner name wraps under it. Too wide: the table scrolls in its box */
@media (min-width: 601px) { .uf-table td:first-child { white-space: nowrap; min-width: 9rem; } .uf-table td:first-child .owner-sub { white-space: normal; } }
@media (max-width: 600px) { .toolbar > .input, .uf-pick { flex: 1 1 100%; width: 100%; max-width: none; } }   /* 3 Dec 2026: phone, search and filter full width */
.term-tag { display: block; margin-top: 2px; font-size: 11px; }
.uf-pick :deep(.op-btn) { width: 100%; min-height: 40px; }
.uf-pick :deep(.op-pop) { width: 100%; max-width: none; min-width: 0; }
.uf-vacant { height: 40px; display: inline-flex; align-items: center; gap: 8px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); font-size: 13px; cursor: pointer; white-space: nowrap; }
.uf-vacant:hover { border-color: var(--accent); }
.uf-vacant input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); cursor: pointer; }
/* 22 Dec 2026: the free-unit date picker in the search row */
.uv-range { width: 280px; flex: none; }
.uv-free { margin: 0 0 8px; color: var(--muted); }
.uv-n { margin-left: 4px; color: var(--muted); }
.uv-main { display: block; font-size: 15px; font-weight: 700; }
.uv-tag.free { padding: 1px 7px; border-radius: 5px; background: var(--green-soft); color: var(--green); }
/* 22 Dec 2026: the two unit views */
.uv-tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
.uv-tile { text-align: left; padding: 12px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); color: var(--text); font: inherit; cursor: pointer; }
.uv-tile:hover { border-color: var(--accent); }
.uv-tile.on { border-color: var(--text); box-shadow: inset 0 0 0 1px var(--text); background: var(--head); }
.uv-tile b { display: block; font-size: 26px; line-height: 1.15; }
.uv-tile span { display: block; font-size: 14px; font-weight: 600; margin-top: 2px; }
.uv-tile small { display: block; font-size: 12px; color: var(--muted); }
.uv-tile.out b { color: var(--amber); } .uv-tile.in b { color: var(--blue); }
.uv-view { margin-left: auto; margin-bottom: 0; }
.uv-view button { padding: 0 14px; white-space: nowrap; }
.uv-group + .uv-group { margin-top: 18px; }
.uv-ghead, .uv-cards { display: none; }
.uv-table { table-layout: fixed; min-width: 970px; }
.uv-table th:not(:first-child), .uv-table td:not(:first-child) { padding-left: 10px; padding-right: 10px; }
.uv-table td.strong { font-size: 15px; font-weight: 700; }
.uv-table .uv-gname { font-size: 14px; } .uv-table .uv-gname b { font-weight: 700; color: var(--text); }
.uv-table .uv-mid { text-align: center; }
.uv-table .pill { display: inline-block; }
.uv-sub { display: block; font-size: 12px; margin-top: 2px; }
.uv-table .term-tag { font-size: 12px; }
.uv-table td.uv-mvtd { padding-top: 6px; padding-bottom: 6px; }
.uv-mv { display: block; margin: 0 -8px; padding: 5px 8px; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.uv-mv:hover { background: var(--chip); }
.uv-mv b { display: block; font-size: 15px; font-weight: 700; white-space: nowrap; }
.uv-tag { display: inline-block; margin-top: 2px; font-size: 12px; font-weight: 600; color: var(--muted); }
.uv-tag.out, .uv-tag.in { padding: 1px 7px; border-radius: 5px; }
.uv-tag.out { background: #FCE8D6; color: #7A3E00; } .uv-tag.in { background: #DCEBFA; color: #0F4A80; }
:root[data-mode="dark"] .uv-tag.out { background: var(--amber-soft); color: var(--amber); } :root[data-mode="dark"] .uv-tag.in { background: var(--blue-soft); color: var(--blue); }
.uv-pend { display: block; font-size: 12px; }
.uv-none { text-align: center; padding: 20px; margin: 0; }
.uv-back { position: fixed; inset: 0; z-index: 60; background: rgba(27, 35, 48, .3); }
.uv-pop { padding: 20px; position: fixed; z-index: 61; top: 50%; left: 50%; translate: -50% -50%; transform-origin: center; width: min(400px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 12px; box-shadow: 0 18px 44px rgba(27, 35, 48, .25); }
.uv-phead { display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 600; }
.uv-ptitle { margin: 0; font-size: 19px; overflow-wrap: anywhere; }
.uv-dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0; padding-top: 12px; border-top: 1px solid var(--border); }
.uv-dl dt { font-size: 12px; color: var(--muted); } .uv-dl dd { margin: 0; font-weight: 600; }
.uv-open { justify-content: center; text-decoration: none; }
/* Narrow or zoomed-in windows: tighter columns, so every column fits without scrolling sideways */
.uv-list { container-type: inline-size; }
@container (max-width: 965px) {
  .uv-table { min-width: 780px; }
  .uv-table th { white-space: normal; vertical-align: bottom; }
  .uv-table th:not(:first-child), .uv-table td:not(:first-child) { padding-left: 6px; padding-right: 6px; }
  .uv-table th:first-child, .uv-table td:first-child { padding-left: 12px; padding-right: 6px; min-width: 0; }
  .uv-table .uv-mv { margin: 0 -6px; padding: 5px 6px; } .uv-table .uv-mv b { font-size: 14px; }
}
/* 22 Dec 2026: smooth changes. The list slides in when the view or filter changes, new rows fade in (search, next page),
   and the booking pop-up fades both ways. Off for people who set their device to reduce motion. */
.uv-tile { transition: border-color var(--med) var(--ease), background var(--med) var(--ease), box-shadow var(--med) var(--ease), transform var(--fast) var(--ease); }
.uv-tile:active { transform: scale(.98); }
.uv-mv { transition: background var(--fast) var(--ease); }
.uv-list { animation: uv-rise var(--slow) var(--ease) backwards; }
.uv-table tbody tr, .uv-card { animation: uv-in var(--slow) var(--ease) backwards; }
@keyframes uv-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes uv-in { from { opacity: 0; } }
.uv-fade-enter-active, .uv-fade-leave-active { transition: opacity var(--med) var(--ease); }
.uv-zoom-enter-active, .uv-zoom-leave-active { transition: opacity var(--med) var(--ease), scale var(--med) var(--ease); }
.uv-fade-enter-from, .uv-fade-leave-to { opacity: 0; }
.uv-zoom-enter-from, .uv-zoom-leave-to { opacity: 0; scale: .96; }
@media (prefers-reduced-motion: reduce) {
  .uv-list, .uv-table tbody tr, .uv-card { animation: none; }
  .uv-tile, .uv-mv, .uv-fade-enter-active, .uv-fade-leave-active, .uv-zoom-enter-active, .uv-zoom-leave-active { transition: none; }
}
@media (max-width: 900px) { .uv-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) {
  .uv-tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .uv-tile { padding: 10px; } .uv-tile b { font-size: 20px; } .uv-tile span { font-size: 12px; line-height: 1.25; }
  .uv-tile small, .uv-tile.tenanted { display: none; }
  .uv-view { margin-left: 0; width: 100%; }
  .uv-range { width: 100%; }
  .uv-wide { display: none; }
  .uv-ghead { display: block; margin: 0 0 8px; font-size: 15px; }
  .uv-cards { display: grid; gap: 10px; }
  .uv-card { padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); cursor: pointer; }
  .uv-chead { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .uv-code { min-height: 32px; padding: 0; border: 0; background: none; color: var(--text); font: inherit; font-size: 16px; font-weight: 700; }
  .uv-cmv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 4px; }
  .uv-cmv small { display: block; font-size: 12px; }
}
</style>
