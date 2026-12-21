<template>
  <div>
    <div class="notice warn" v-show="!acc.viewOnly && notSetUp && (property.code || '').toUpperCase() === 'DM'">
      <span>{{ `${notSetUp} units aren't set up yet.` }}</span> <button class="link" style="margin-left:8px" @click="$emit('starter')" :disabled="busy">{{ `Load D'Majestic starter settings from ${monthName(asOf)}` }}</button>
    </div>
    <section class="card">
      <h2 class="t">{{ `Units · ${units.length}` }}</h2>
      <p class="card-intro" v-if="acc.viewOnly">{{ `Every unit in this property with its owner code, type and rooms. ${acc.canAdd ? 'You can add a unit; changes to' : 'Changes to'} units, fees and rent are made by Accounting and Directors.` }}</p>
      <p class="card-intro" v-else>Who is in each unit today: the booking source and what the tenant pays us, from the bookings. Click a unit to change its settings (arrangement, owner, fixed rent, eZee name, status); every change goes in the audit log below.</p>
      <div class="toolbar">
        <input class="input" type="search" placeholder="Search unit or owner" v-model="search" aria-label="Search unit">
        <!-- 16 Nov 2026 (Khairul): filter by the term of today's booking (Type of rent on the booking form), or vacant -->
        <OptionPicker class="uf-pick" v-if="!acc.viewOnly" v-model="term" :options="termOptions" label="Filter units" />
      </div>
      <Paged :items="shown" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table uf-table">
          <thead v-if="acc.viewOnly"><tr><th>Unit</th><th>Owner</th><th>Type</th><th class="num">Bedrooms</th><th class="num">Bathrooms</th><th class="num">Size (sq ft)</th></tr></thead>
          <thead v-else><tr><th>Unit</th><th>Booking source</th><th class="num">Rental amount (RM)</th><th>Rent status</th><th>Next move-out</th><th>Next move-in</th><th>Vacant since</th><th></th></tr></thead>
          <tbody>
            <template v-for="row in pageRows" :key="row.id">
              <tr v-if="acc.viewOnly" :class="{ clickable: acc.canEdit }" @click="acc.canEdit && $emit('open', row)">
                <td class="strong">{{ row.unitCode }}</td>
                <td>{{ labelOf(row.ownerId) || '—' }}</td>
                <td>{{ row.info?.type || '—' }}</td>
                <td class="num">{{ row.info?.bedrooms ?? '—' }}</td>
                <td class="num">{{ row.info?.bathrooms ?? '—' }}</td>
                <td class="num">{{ row.info?.sizeSqft ?? '—' }}</td>
              </tr>
              <tr class="clickable" :class="{ future: futureOf(row) }" @click="$emit('open', row)" v-else>
                <!-- 20 Nov 2026 (Khairul): owner muted under the unit code (search finds owners too); empty cells show a light-grey dash -->
                <td class="strong">{{ row.unitCode }}<div class="owner-sub" v-if="labelOf(row.ownerId)">{{ labelOf(row.ownerId) }}</div></td>
                <td><span class="muted" v-if="!occReady">…</span><template v-else-if="sourceOf(occOf(row).now)">{{ sourceOf(occOf(row).now) }}</template><span class="dash" v-else>—</span></td>
                <td class="num nw"><span class="muted" v-if="!occReady">…</span><template v-else-if="rentOf(occOf(row).now)">{{ amt(rentOf(occOf(row).now).amount) }}<small class="muted">{{ rentOf(occOf(row).now).per }}</small></template><span v-else class="dash">—</span></td>
                <td><span class="muted" v-if="!occReady">…</span><template v-else><span class="pill" :class="occOf(row).now ? 'green' : 'grey'">{{ occOf(row).now ? 'Tenanted' : 'Vacant' }}</span><small class="muted term-tag" v-if="occOf(row).now">{{ TERM_LABEL[termOf(occOf(row).now)] }}</small></template></td>
                <!-- 21 Dec 2026: a move date opens the booking it comes from; the line under it says where it came from -->
                <td class="nw"><button type="button" class="mv-btn" v-if="occReady && occOf(row).now?.departure" @click.stop="openMove(row, 'out')">{{ dayName(occOf(row).now.departure) }}<small class="mv-from" :class="occOf(row).nowFrom">{{ FROM_LABEL[occOf(row).nowFrom] }}</small></button><span class="dash" v-else-if="occReady">—</span></td>
                <td class="nw"><button type="button" class="mv-btn" v-if="occReady && occOf(row).next?.arrival" @click.stop="openMove(row, 'in')">{{ dayName(occOf(row).next.arrival) }}<small class="mv-from" :class="occOf(row).nextFrom">{{ FROM_LABEL[occOf(row).nextFrom] }}</small></button><span class="dash" v-else-if="occReady">—</span><span class="muted" v-if="occReady && occOf(row).next?.status === 'pending'" title="Saved before payment; the unit is held"> (awaiting payment)</span></td>
                <td class="nw"><template v-if="occReady"><span class="dash" v-if="occOf(row).now">—</span><template v-else>{{ occOf(row).last ? dayName(occOf(row).last.departure) : 'Never booked' }}</template></template></td>
                <td class="num"><button class="editlink" @click.stop="$emit('open', row)">Edit ›</button></td>
              </tr>
            </template>
            <SkeletonRows v-if="loading && !shown.length" table :cols="acc.viewOnly ? 6 : 8" />
            <tr v-show="!loading && !shown.length"><td :colspan="acc.viewOnly ? 6 : 8" class="muted">No units match.</td></tr>
          </tbody>
        </table>
      </div>
      </Paged>
      <p class="help occ-note" v-if="!acc.viewOnly">{{ occError || `Rent status and move dates as of today (${dayName(today)}), from eZee bookings (as of the last eZee upload), calendar links (eZee, Shortstay) and offline bookings. Cancelled bookings are left out. Click a move date to see its booking.` }}</p>
      <!-- 21 Dec 2026: how the eZee calendar links went -->
      <p class="help ical-note" :class="{ warn: ical.error || ical.failing }" v-if="!acc.viewOnly && occReady && ical && (ical.linked || ical.error)">{{ icalText }}</p>
      <div class="card-foot"><span>{{ acc.viewOnly ? `Showing ${shown.length} of ${units.length} units` : `Showing ${shown.length} of ${units.length} units · ${tenanted} tenanted · ${units.length - tenanted} vacant` }}</span></div>
    </section>

    <section class="card" style="margin-top:20px" v-if="!acc.viewOnly">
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

    <!-- 21 Dec 2026: the booking a move date comes from -->
    <template v-if="move">
      <div class="mv-back" @click="move = null"></div>
      <aside class="card mv-pop" role="dialog" :aria-label="`${move.which === 'out' ? 'Next move-out' : 'Next move-in'} booking`" v-esc="() => (move = null)">
        <div class="mv-head"><span class="muted">{{ `${move.which === 'out' ? 'Next move-out' : 'Next move-in'} · ${move.unitCode}` }}</span>
          <button type="button" class="icon-btn" aria-label="Close" @click="move = null">×</button></div>
        <h3 class="mv-title">{{ refOf(move.b) }}</h3>
        <dl class="mv-dl">
          <div><dt>{{ move.b.kind === 'ical' ? 'Not available from' : 'Check-in' }}</dt><dd>{{ dayName(move.b.arrival) }}</dd></div>
          <div><dt>{{ move.b.kind === 'ical' ? 'Until' : 'Check-out' }}</dt><dd>{{ dayName(move.b.departure) }}</dd></div>
          <div><dt>Nights</dt><dd>{{ nightsOf(move.b) }}{{ move.b.kind === 'ical' ? '' : ` · ${TERM_LABEL[termOf(move.b)]}` }}</dd></div>
          <div><dt>Source</dt><dd>{{ move.b.kind === 'ical' ? `${move.site} calendar` : sourceOf(move.b) }}</dd></div>
          <div class="wide"><dt>{{ move.b.reservationNo ? 'Room charges' : 'Rental amount' }}</dt><dd>{{ move.b.kind === 'ical' ? 'After the eZee upload' : rentOf(move.b) ? `RM ${amt(rentOf(move.b).amount)}${rentOf(move.b).per}` : '—' }}</dd></div>
        </dl>
        <div class="mv-checks" v-if="move.from !== 'offline'">
          <div><span>{{ move.site }} calendar link</span><b :class="move.linked ? 'ok' : 'muted'">{{ move.linked ? `✓ Not available ${dayName(move.b.arrival)} – ${dayName(move.b.departure)}` : 'Not linked on this unit' }}</b></div>
          <div><span>eZee upload</span><b :class="move.from === 'icalOnly' ? 'warn' : 'ok'">{{ move.from === 'icalOnly' ? 'No booking on these dates yet' : move.from === 'changed' ? `Uploaded as ${dayName(move.b.upload.arrival)} – ${dayName(move.b.upload.departure)}` : '✓ Same dates' }}</b></div>
        </div>
        <p class="notice warn mv-note" v-if="move.from === 'icalOnly'">The calendar link only says the unit is "Not available". It has no booking number, guest or source. Do the eZee upload, or check Shortstay, to see which booking it is.</p>
        <p class="notice warn mv-note" v-else-if="move.from === 'changed'">The dates changed in eZee after the last upload. The calendar link is newer, so these dates are shown. The next upload will match.</p>
        <RouterLink v-if="move.b.kind === 'offline'" class="btn btn-primary mv-open" :to="`/Portfolio/bookings?property=${encodeURIComponent(property.id)}&id=${encodeURIComponent(move.b.id)}`">Open booking</RouterLink>
      </aside>
    </template>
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
import { termOf } from '@/lib/rent-term.js';
const TERM_LABEL = { short: 'Daily Lease', mid: 'Monthly Lease', long: 'Yearly Lease' };   // 20 Nov 2026 (Khairul)
import { UNIT_FILTERS, matchArrangement, arrLabel, isFixedTerms, shortName, prevMonth, changeList, ownerLabel } from '@/lib/portfolio-data.js';
import { loadEzeeCalendars, movesFor, FROM_LABEL } from '@/lib/ezee-ical.js';   // 21 Dec 2026: move dates from eZee's calendar links

export default {
  components: { OptionPicker },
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
  data() { return { UNIT_FILTERS, TERM_LABEL, FROM_LABEL, search: '', term: 'all', today: dayOffset(0), occ: {}, occReady: false, occError: '', occSeq: 0,
    ical: null,    // 21 Dec 2026: { readAt, linked, error, failing, shared } from the last read of the eZee calendar links
    move: null };  // the move date whose booking panel is open: { unitCode, which 'out' | 'in', b, from, linked }
  },
  watch: { 'property.id': { immediate: true, handler() { if (!this.acc.viewOnly) this.loadOcc(); } } },
  computed: {
    // All · Short / Mid / Long term (today's booking) · Vacant only, with counts once the bookings are read
    termOptions() {
      // Not set up (16 Nov 2026): units with no arrangement/fee yet; counted straight away (doesn't need the bookings)
      const n = k => (this.occReady || k === 'notset' || k === 'all' ? ` · ${this.units.filter(x => this.termMatch(x, k)).length}` : '');
      return [['all', 'All units'], ['short', 'Short term'], ['mid', 'Mid term'], ['long', 'Long term'], ['vacant', 'Vacant only'], ['notset', 'Not set up']].map(([value, label]) => ({ value, label: label + n(value) }));
    },
    tenanted() { return this.units.filter(x => this.occOf(x).now).length; },
    // 21 Dec 2026: one line on the eZee calendar links under the table
    icalText() {
      const c = this.ical; if (!c) return '';
      if (c.error) return `Calendar links could not be read (${c.error.replace(/\.$/, "")}). Move dates are from the last eZee upload.`;
      const at = c.readAt ? new Date(c.readAt).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }) : '';
      return [`Calendar links read at ${at} for ${c.linked} of ${this.units.length} units.`,
        c.failing ? `${c.failing} link${c.failing > 1 ? 's' : ''} could not be read: those units use the last upload.` : '',
        c.shared ? `${c.shared} unit${c.shared > 1 ? 's share' : ' shares'} a link with another unit (an eZee room type with several rooms), so ${c.shared > 1 ? 'they use' : 'it uses'} the last upload.` : ''].filter(Boolean).join(' ');
    },
    notSetUp() { return this.units.filter(x => !x.terms).length; },
    fixedTotal() { return this.units.filter(x => isFixedTerms(x.terms)).reduce((s, x) => s + (Number(x.terms.fixedRentAmount) || 0), 0); },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.units.filter(x => (this.acc.viewOnly || this.termMatch(x, this.term)) && (!q || x.unitCode.toLowerCase().includes(q) || this.labelOf(x.ownerId).toLowerCase().includes(q)));
    },
    unitAudits() { return this.audits.filter(x => /^unit/.test(x.action || '')); }
  },
  methods: {
    // Each unit's booking today (now) and the next one after today (next): eZee and offline, cancelled left out
    async loadOcc() {
      const pid = this.property?.id, seq = ++this.occSeq;
      this.occReady = false; this.occError = ''; this.today = dayOffset(0);
      if (!pid) return;
      const months = []; let y = +this.today.slice(0, 4), m = +this.today.slice(5, 7);
      for (let i = 0; i < 30; i++) { months.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
      // 21 Dec 2026: id and kind kept, so a move date can open its booking
      const read = (q, kind) => getDocs(q).then(s => s.docs.map(d => ({ ...d.data(), id: d.id, kind }))).catch(e => { console.warn('Rent status:', e.code || e.message); this.occError = 'Some bookings could not be read, so rent status may be incomplete.'; return []; });
      // 16 Nov 2026: and the 12 months before, for "Vacant since" (the last stay that ended)
      const past = []; y = +this.today.slice(0, 4); m = +this.today.slice(5, 7);
      for (let i = 0; i < 12; i++) { m--; if (m < 1) { m = 12; y--; } past.push(`${y}-${String(m).padStart(2, '0')}`); }
      // 21 Dec 2026: each unit's eZee calendar link (api/ezee-ical.js), read with the bookings. A failure only means
      // the dates come from the upload as before.
      const icalRead = loadEzeeCalendars(pid).catch(e => { console.warn('eZee calendar:', e.message); return { error: e.message }; });
      const [ez, ezPast, off, ical] = await Promise.all([
        read(query(collection(db, 'bookings'), where('propertyId', '==', pid), where('departureMonth', 'in', months)), 'ezee'),
        read(query(collection(db, 'bookings'), where('propertyId', '==', pid), where('departureMonth', 'in', past)), 'ezee'),
        read(query(collection(db, 'offlineBookings'), where('propertyId', '==', pid)), 'offline'), icalRead]);
      if (seq !== this.occSeq) return;
      const t = this.today, occ = {}, byUnit = {};
      for (const b of [...ez, ...ezPast, ...off]) {
        if (!b.unitId || b.status === 'cancelled' || b.removedByHand || !b.arrival || !b.departure) continue;
        (byUnit[b.unitId] = byUnit[b.unitId] || []).push(b);
        const o = occ[b.unitId] || (occ[b.unitId] = { now: null, next: null, last: null });
        if (b.departure <= t) { if (b.status !== 'pending' && (!o.last || b.departure > o.last.departure)) o.last = b; continue; }
        if (b.arrival <= t) { if (!o.now || b.departure > o.now.departure) o.now = b; }
        else if (!o.next || b.arrival < o.next.arrival) o.next = b;
      }
      const from = b => (!b ? '' : b.reservationNo ? 'upload' : 'offline');
      for (const o of Object.values(occ)) { o.nowFrom = from(o.now); o.nextFrom = from(o.next); }
      // Units with a working, unshared link: today's stay and the next one come from the link's periods
      const cal = ical?.units || {};
      for (const [unitId, c] of Object.entries(cal)) {
        if (c.error || c.shared) continue;
        const o = occ[unitId] || (occ[unitId] = { now: null, next: null, last: null });
        const live = (byUnit[unitId] || []).filter(b => b.departure > t);
        Object.assign(o, movesFor(live, c.periods || [], t), { linked: true, site: c.site || 'eZee' });
      }
      this.ical = ical ? { readAt: ical.readAt || '', linked: ical.linked || 0, error: ical.error || '',
        failing: Object.values(cal).filter(c => c.error).length, shared: Object.values(cal).filter(c => c.shared).length } : null;
      this.occ = occ; this.occReady = true;
    },
    occOf(row) { return this.occ[row.id] || { now: null, next: null, last: null }; },
    // 21 Dec 2026: a move date was clicked: the panel shows the booking it comes from
    openMove(row, which) {
      const o = this.occOf(row), b = which === 'out' ? o.now : o.next;
      if (b) this.move = { unitCode: row.unitCode, which, b, from: which === 'out' ? o.nowFrom : o.nextFrom, linked: !!o.linked, site: o.site || 'eZee' };
    },
    refOf(b) { return b.kind === 'ical' ? `Booked in ${this.move?.site || 'eZee'}` : b.reservationNo ? `eZee booking #${b.reservationNo}` : `Offline ${b.bookingNo || b.id}`; },
    nightsOf(b) { return Math.round((Date.parse(b.departure) - Date.parse(b.arrival)) / 864e5); },
    termOf,
    termMatch(x, k) { if (k === 'notset') return !x.terms; const now = this.occOf(x).now; return k === 'all' || (k === 'vacant' ? !now : !!now && termOf(now) === k); },
    // Where today's booking came from: the offline booking form's source, or eZee's Source
    sourceOf(b) { return b ? (b.bookingSource || b.source && !['direct', 'import'].includes(b.source) && b.source || (b.reservationNo ? 'eZee' : 'Offline')) : ''; },
    // What the tenant pays us: offline monthly rent (or the stay's rental), eZee room charges for the stay (before tax)
    rentOf(b) {
      if (!b) return null;
      if (b.longTerm && +b.monthlyRent > 0) return { amount: +b.monthlyRent, per: ' /month' };
      const v = b.reservationNo ? +b.allRoomCharges : +b.rental;
      return v > 0 ? { amount: v, per: ' total' } : null;
    },
    dayName(iso) { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${+d} ${monthName(`${y}-${m}`).slice(0, 3)} ${y}`; },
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
/* 21 Dec 2026: move dates open their booking; the small line says where the date came from */
.mv-btn { border: 0; background: none; padding: 4px 6px; margin: -4px -6px; border-radius: 6px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
.mv-btn:hover { background: var(--hover); }
.mv-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.mv-from { display: flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; margin-top: 1px; color: var(--muted); }
.mv-from::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.mv-from.ezee, .mv-from.changed, .mv-from.upload { color: #6D4BC3; }
.mv-from.icalOnly { color: var(--amber); }
.mv-from.offline { color: var(--accent); }
.ical-note { margin-top: 4px; }
.ical-note.warn { color: var(--amber); }
.mv-back { position: fixed; inset: 0; z-index: 60; background: rgba(27, 35, 48, .25); }
.mv-pop { position: fixed; z-index: 61; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(400px, calc(100vw - 32px)); display: flex; flex-direction: column; gap: 10px; box-shadow: 0 18px 44px rgba(27, 35, 48, .22); }
.mv-head { display: flex; justify-content: space-between; align-items: center; }
.mv-title { margin: 0; font-size: 19px; }
.mv-dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0; padding: 12px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.mv-dl .wide { grid-column: 1 / -1; }
.mv-dl dt { font-size: 12px; color: var(--muted); }
.mv-dl dd { margin: 0; font-weight: 600; }
.mv-checks { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.mv-checks div { display: flex; justify-content: space-between; gap: 10px; }
.mv-checks span { color: var(--text-2); }
.mv-checks b { text-align: right; }
.mv-checks .ok { color: var(--green); } .mv-checks .warn { color: var(--amber); }
.mv-note { margin: 0; line-height: 1.5; }
.mv-open { justify-content: center; text-decoration: none; }
</style>
