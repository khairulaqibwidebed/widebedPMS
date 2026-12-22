<template>
  <div class="ab">
    <div class="form-title">
      <h2>All bills</h2>
      <p class="sub">Every utility bill lodged, and what is still to collect. Click a bill to see its charges and payments.</p>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <div class="ab-tiles" role="group" aria-label="Show bills">
      <button type="button" class="ab-tile" v-for="t in tiles" :key="t.key" :class="[t.key, { on: show === t.key }]" :aria-pressed="show === t.key" @click="show = t.key">
        <b>{{ loading ? '…' : t.n }}</b><span>{{ t.label }}</span><small>{{ t.sub }}</small></button>
    </div>

    <div class="toolbar">
      <input class="input" type="search" v-model="search" placeholder="Search unit, tenant or booking no." aria-label="Search bills">
      <OptionPicker class="ab-pick" v-model="property" :options="propertyOptions" label="Property" searchable />
      <DateRange class="ab-pick" v-model:from="from" v-model:to="to" plain placeholder="Select date range" />
    </div>

    <Paged :key="show + property + from + to" :items="shown" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table ab-table">
          <colgroup><col style="width:24%"><col style="width:28%"><col style="width:13%"><col style="width:18%"><col style="width:12%"><col style="width:5%"></colgroup>
          <thead><tr><th>Unit and tenant</th><th>Bill</th><th class="num">Amount</th><th class="ab-mid">Status</th><th>Lodged</th><th></th></tr></thead>
          <tbody>
            <template v-for="b in pageRows" :key="b.id">
              <tr class="clickable ab-row" :class="{ open: openId === b.id }" @click="toggle(b)">
                <td class="ab-who"><b>{{ b.unitCode || '—' }}</b><small>{{ whoText(b) }}</small></td>
                <td class="ab-bill">{{ kindsText(b) }}<small>{{ periodText(b) }}</small></td>
                <td class="num ab-amt"><b>{{ amt(b.total) }}</b></td>
                <td class="ab-state"><span class="pill" :class="STATE[stateOf(b)][1]">{{ STATE[stateOf(b)][0] }}</span>
                  <small v-if="isDue(b)">{{ ageText(b) }}</small></td>
                <td class="ab-when">{{ dayText(lodged(b)) }}<small>{{ b.lodgedByName || b.createdByName || '' }}</small></td>
                <td class="ab-caret"><button type="button" :aria-expanded="String(openId === b.id)" :aria-label="`Details of the ${b.unitCode} bill`" @click.stop="toggle(b)"><span class="ab-chev" :class="{ up: openId === b.id }">▾</span></button></td>
              </tr>
              <tr class="ab-det" v-if="openId === b.id || closing[b.id]">
                <td colspan="6">
                  <!-- 22 Dec 2026 (Khairul, mockup A): charges and payments on the left, the amount owed on the right -->
                  <!-- the panel slides open and shut: the row stays until the closing slide ends -->
                  <Transition name="ab-slide" appear @after-leave="closing[b.id] = false">
                  <div class="ab-wrap" v-if="openId === b.id"><div class="ab-clip"><div class="ab-pad">
                  <div class="ab-box">
                    <div>
                      <p class="ab-lab">Charges</p>
                      <div class="ab-line" v-for="(l, i) in b.lines" :key="i"><div>{{ kindLabel(l.kind) }}<small>{{ range(l.from, l.to) }}</small></div><b>{{ amt(l.amount) }}</b></div>
                      <p class="ab-lab ab-lab2">Payments</p>
                      <p class="muted ab-none" v-if="!paymentsVisible">Payment details are not visible to your account.</p>
                      <p class="muted ab-none" v-else-if="!pays[b.id]">Reading the payments…</p>
                      <template v-else>
                        <div class="ab-line" v-for="p in pays[b.id]" :key="p.id"><div>{{ p.title }}<small>{{ p.sub }}</small></div><b class="ab-got">{{ p.amount === null ? '—' : amt(p.amount) }}</b></div>
                        <div class="ab-line" v-for="p in pending[b.id] || []" :key="'w' + p.id"><div>{{ p.title }}<small>{{ p.sub }}</small></div><b>{{ amt(p.amount) }}</b></div>
                        <p class="muted ab-none" v-if="!pays[b.id].length && !pending[b.id]">No payment recorded yet.</p>
                      </template>
                    </div>
                    <div class="ab-sum" :class="{ done: b.status === 'paid' }">
                      <p class="ab-lab">{{ b.status === 'paid' ? 'Paid in full' : 'Still to pay' }}</p>
                      <p class="ab-big">RM {{ amt(b.status === 'paid' ? b.total : b.left) }}</p>
                      <div class="ab-meter" role="progressbar" aria-label="Part paid" :aria-valuenow="paidPct(b)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: paidPct(b) + '%' }"></i></div>
                      <div class="ab-kv"><span>Bill total</span><b>{{ amt(b.total) }}</b></div>
                      <div class="ab-kv"><span>{{ b.status === 'paid' ? 'Still to pay' : 'Paid' }}</span><b>{{ amt(b.status === 'paid' ? b.left : b.paid) }}</b></div>
                      <RouterLink v-if="canBooking && b.bookingId" class="btn btn-primary ab-open" :to="`/Portfolio/bookings?property=${encodeURIComponent(b.propertyId || '')}&id=${encodeURIComponent(b.bookingId)}`">Open booking</RouterLink>
                    </div>
                  </div>
                  </div></div></div>
                  </Transition>
                </td>
              </tr>
            </template>
            <SkeletonRows v-if="loading" table :cols="6" />
            <tr v-else-if="!shown.length"><td colspan="6" class="muted">{{ bills.length ? 'No bills match.' : 'No bills lodged yet.' }}</td></tr>
          </tbody>
        </table>
      </div>
    </Paged>
  </div>
</template>

<script>
// Utility Forms > All bills (22 Dec 2026, Khairul, mockup A3): every utility bill this person may see, with its status.
// "Being checked" = not paid yet, but the tenant has sent a receipt from the portal that Accounting hasn't checked.
// A bill marked paid on the form shows Paid even while that payment is still Pending (the bill itself says so).
// Read each time the tab is opened (no live listener).
import { collection, doc, getDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { scoped, getScoped } from '@/lib/property-scope.js';
import { billOf, kindLabel, partsOf } from '@/lib/utility-bills.js';
import { guestNames, guestPhones } from '@/lib/booking-search.js';
import { loadGuestContact } from '@/lib/portfolio-data.js';
import { can } from '@/lib/access.js';
import { useSession } from '@/stores/session.js';
import OptionPicker from '@/components/OptionPicker.vue';
import DateRange from '@/components/DateRange.vue';

const STATE = { unpaid: ['Unpaid', 'red'], partly: ['Partly paid', 'amber'], checking: ['Being checked', 'blue'], paid: ['Paid', 'green'] };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = n => String(n).padStart(2, '0');
const isoOf = d => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '');
const dayText = (iso, year = String(new Date().getFullYear())) => (iso ? `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}${iso.slice(0, 4) === year ? '' : ' ' + iso.slice(0, 4)}` : '—');

export default {
  components: { OptionPicker, DateRange },
  emits: ['dirty'],
  data() {
    const me = useSession();
    return { STATE, bills: [], pending: {}, pays: {}, loading: true, error: '', show: 'all', search: '', property: 'all', from: '', to: '', openId: '', closing: {},
      canBooking: can(me, 'bookings.view'), paymentsVisible: can(me, 'bookings.view') || can(me, 'offlinePayments.view') || can(me, 'offlinePayments.edit') };
  },
  computed: {
    propertyOptions() {
      const m = new Map(this.bills.map(b => [b.propertyId, b.propertyName || b.propertyId]));
      return [{ value: 'all', label: 'All properties' }, ...[...m].filter(([id]) => id).sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))];
    },
    // Search, property and lodged dates; the count boxes count what these leave
    filtered() {
      const q = this.search.trim().toLowerCase();
      return this.bills.filter(b => (this.property === 'all' || b.propertyId === this.property) && (!this.from || !this.to || (this.lodged(b) >= this.from && this.lodged(b) <= this.to))
        && (!q || [b.unitCode, guestNames[b.bookingId], b.bookingNo, b.propertyName].filter(Boolean).join(' ').toLowerCase().includes(q)));
    },
    tiles() {
      const of = k => this.filtered.filter(b => this.inShow(b, k));
      const due = of('unpaid').reduce((s, b) => s + b.left, 0);
      return [['all', 'All bills', 'in this list'], ['unpaid', 'Unpaid', `RM ${this.amt(due)} to collect`], ['checking', 'Being checked', 'receipt sent by tenant'], ['paid', 'Paid', 'in full']]
        .map(([key, label, sub]) => ({ key, label, sub, n: of(key).length }));
    },
    // Newest lodged first
    shown() {
      return this.filtered.filter(b => this.inShow(b, this.show)).sort((a, b) => this.lodged(b).localeCompare(this.lodged(a)));
    }
  },
  created() { this.asked = new Set(); this.queue = []; this.load(); },
  watch: { search(v) { if (v.trim()) this.bills.forEach(this.wantName); } },
  methods: {
    kindLabel, dayText,
    amt: n => Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    async load() {
      try {
        const snap = await getScoped(scoped(query(collection(db, 'utilityBills'))));
        this.bills = snap.docs.map(d => billOf(d.id, d.data()));
      } catch (e) { console.warn('All bills:', e.code || e.message); this.error = 'The bills could not be read.'; }
      await this.loadPending();
      this.loading = false;
      if (this.search.trim()) this.bills.forEach(this.wantName);
    },
    // Portal receipts waiting to be checked, by bill
    async loadPending() {
      if (!this.paymentsVisible) return;
      try {
        const snap = await getScoped(scoped(query(collection(db, 'offlinePayments'), where('source', '==', 'tenantPortal'), where('status', '==', 'Pending'))));
        const out = {};
        for (const d of snap.docs) for (const x of d.data().tenantBills || [])
          (out[x.billId] || (out[x.billId] = [])).push({ id: d.id, amount: Number(x.amount) || 0, title: 'Receipt from tenant', sub: `${dayText(d.data().date)} · to be checked` });
        this.pending = out;
      } catch (e) { console.warn('All bills, pending receipts:', e.code || e.message); }
    },
    // Tenant names are private records: read only for the rows on screen (and for every bill once someone searches)
    wantName(b) {
      const id = b.bookingId;
      if (!id || id in guestNames || this.asked.has(id)) return;
      this.asked.add(id);
      this.queue.push({ id, tenantId: b.tenantId });
      if (this.queue.length === 1) queueMicrotask(this.readNames);
    },
    async readNames() {
      const need = this.queue.splice(0);
      for (let i = 0; i < need.length; i += 25) await Promise.all(need.slice(i, i + 25).map(async r => {
        const c = await loadGuestContact(r);
        guestPhones[r.id] = c.phone; guestNames[r.id] = c.name;
      }));
    },
    async toggle(b) {
      if (this.openId) this.closing[this.openId] = true;
      this.openId = this.openId === b.id ? '' : b.id;
      this.closing[b.id] = this.openId !== b.id;
      if (this.openId !== b.id || this.pays[b.id] || !this.paymentsVisible) return;
      const rows = await Promise.all(b.paymentIds.map(async id => {
        try {
          const s = await getDoc(doc(db, 'offlinePayments', id));
          if (!s.exists()) return null;
          const p = s.data();
          return { id, amount: partsOf(p).bills[b.id] ?? null, title: p.mode || 'Payment', sub: [dayText(p.date), p.status].filter(Boolean).join(' · ') };
        } catch (e) { return { id, amount: null, title: 'Payment', sub: 'You cannot open this one' }; }
      }));
      this.pays = { ...this.pays, [b.id]: rows.filter(Boolean) };
    },
    paidPct(b) { return b.status === 'paid' ? 100 : b.total > 0 ? Math.min(100, Math.round(b.paid / b.total * 100)) : 0; },
    stateOf(b) { return b.status !== 'paid' && this.pending[b.id] ? 'checking' : b.status; },
    isDue(b) { const s = this.stateOf(b); return s === 'unpaid' || s === 'partly'; },
    inShow(b, k) { return k === 'all' || (k === 'unpaid' ? this.isDue(b) : this.stateOf(b) === k); },
    lodged(b) { return isoOf((b.lodgedAt || b.createdAt)?.toDate?.()); },
    ageText(b) {
      const at = this.lodged(b); if (!at) return '';
      const n = Math.round((Date.parse(isoOf(new Date())) - Date.parse(at)) / 864e5);
      return n <= 0 ? 'today' : `${n} day${n === 1 ? '' : 's'}`;
    },
    whoText(b) { this.wantName(b); return [guestNames[b.bookingId], b.bookingNo || b.bookingId].filter(Boolean).join(' · '); },
    kindsText(b) { return [...new Set(b.lines.map(l => kindLabel(l.kind)))].join(', ') || '—'; },
    range(from, to) { return from && to ? `${dayText(from)} to ${dayText(to)}` : 'no dates'; },
    periodText(b) {
      const from = b.lines.map(l => l.from).filter(Boolean).sort()[0], to = b.lines.map(l => l.to).filter(Boolean).sort().pop();
      return this.range(from, to);
    }
  }
};
</script>

<style scoped>
.form-title { margin-bottom: 14px; }
.form-title h2 { font-size: 18px; margin: 0; }
.form-title .sub { color: var(--muted); margin: 4px 0 0; font-size: 13px; }
.ab-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
.ab-tile { text-align: left; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); color: var(--text); font: inherit; cursor: pointer; }
.ab-tile:hover { border-color: var(--accent); }
.ab-tile.on { border-color: var(--text); box-shadow: inset 0 0 0 1px var(--text); }
.ab-tile b { display: block; font-size: 24px; line-height: 1.2; }
.ab-tile span { display: block; font-size: 14px; font-weight: 600; }
.ab-tile small { display: block; font-size: 12px; color: var(--muted); }
.ab-tile.unpaid b { color: var(--red); } .ab-tile.checking b { color: var(--blue); } .ab-tile.paid b { color: var(--green); }
.ab-pick { width: 200px; flex: none; }
.ab-pick :deep(.op-btn) { width: 100%; min-height: 40px; }
.ab-table { table-layout: fixed; min-width: 800px; }
.ab-table td { vertical-align: middle; }
.ab-table small { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }
.ab-who b { display: block; font-size: 15px; }
.ab-table .ab-mid, .ab-table .ab-state { text-align: center; }
.ab-caret { text-align: right; }
.ab-caret button { border: 0; background: none; color: var(--muted); font: inherit; cursor: pointer; padding: 6px 8px; }
.ab-row td { transition: background var(--med) var(--ease); }
.ab-row.open td, .ab-det td { background: var(--accent-soft); }
.ab-chev { display: inline-block; transition: transform var(--med) var(--ease); }
.ab-chev.up { transform: rotate(180deg); }
.ab-wrap { display: grid; grid-template-rows: 1fr; }
.ab-clip { min-height: 0; overflow: hidden; }
.ab-pad { padding-bottom: 14px; }
.ab-slide-enter-active, .ab-slide-leave-active { transition: grid-template-rows var(--slow) var(--ease), opacity var(--slow) var(--ease); }
.ab-slide-enter-from, .ab-slide-leave-to { grid-template-rows: 0fr; opacity: 0; }
@media (prefers-reduced-motion: reduce) { .ab-row td, .ab-chev, .ab-slide-enter-active, .ab-slide-leave-active { transition: none; } }
.ab-det td { border-top: 0; padding-top: 0; padding-bottom: 0; }
.ab-box { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; padding: 16px 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.ab-lab { margin: 0; font-size: 11.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
.ab-lab2 { margin-top: 14px; }
.ab-line { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.ab-line:last-child { border-bottom: 0; }
.ab-got { color: var(--green); }
.ab-none { margin: 0; padding: 8px 0 0; font-size: 13px; }
.ab-sum { padding: 14px 16px; border-radius: 10px; background: var(--head); }
.ab-big { margin: 2px 0 0; font-size: 28px; font-weight: 700; color: var(--red); white-space: nowrap; }
.ab-sum.done .ab-big { color: var(--green); }
.ab-meter { height: 7px; margin: 10px 0; border-radius: 9px; background: var(--chip); overflow: hidden; }
.ab-meter i { display: block; height: 100%; background: var(--green); }
.ab-kv { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; font-size: 13px; }
.ab-kv span { color: var(--muted); }
.ab-open { display: flex; justify-content: center; margin-top: 12px; text-decoration: none; }
@media (max-width: 900px) { .ab-box { grid-template-columns: 1fr; gap: 12px; } }
@media (max-width: 600px) {
  .ab-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .toolbar > .input, .ab-pick { flex: 1 1 100%; width: 100%; max-width: none; }
  /* each bill becomes a card: unit and amount on top, then the bill and its status */
  .ab-table { min-width: 0; display: block; }
  .ab-table colgroup, .ab-table thead { display: none; }
  .ab-table tbody, .ab-table tr { display: block; }
  .ab-row { display: grid !important; grid-template-columns: 1fr auto; padding: 8px 0; border-top: 1px solid var(--border); }
  .ab-table .ab-row td { display: block; border: 0; padding: 3px 12px; }
  .ab-table .ab-state { text-align: right; }
  .ab-amt { text-align: right; } .ab-caret { display: none !important; }
  .ab-det td { display: block; padding: 0 10px; }
}
</style>
