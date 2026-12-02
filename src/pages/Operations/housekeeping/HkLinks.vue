<template>
  <section>
    <!-- One link per booking or tenancy. The tenant opens it (no sign-in) and picks a day and time slot. It stops working
         after the last day of the stay, or when switched off here. -->
    <div class="hk-bar">
      <div class="hk-tools">
        <input class="input" type="search" v-model="search" placeholder="Search unit, property or tenant" aria-label="Search links">
        <label class="hk-chk"><input type="checkbox" v-model="showEnded"> Show ended and switched off</label>
      </div>
      <button type="button" class="btn btn-primary" @click="openForm()">+ New tenant link</button>
    </div>

    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Unit</th><th>Tenant</th><th>Stay</th><th>Link</th><th>Last request</th><th></th></tr></thead>
        <tbody>
          <tr v-if="!shown.length"><td colspan="6" class="muted">{{ links.length ? 'Nothing to show.' : 'No tenant links yet. Make one with + New tenant link.' }}</td></tr>
          <tr v-for="l in shown" :key="l.id">
            <td><b>{{ l.unitCode }}</b><div class="small hk-soft">{{ l.propertyName }}</div></td>
            <td>{{ l.tenantName }}<div class="small hk-soft" v-if="l.phone || l.bookingRef">{{ [l.phone, l.bookingRef && 'Booking ' + l.bookingRef].filter(Boolean).join(' · ') }}</div></td>
            <td>{{ (l.validFrom ? dmy(l.validFrom) + ' to ' : 'Until ') + dmy(l.validUntil) }}</td>
            <td><span class="pill" :class="stateOf(l).color">{{ stateOf(l).label }}</span></td>
            <td><template v-if="lastOf(l)"><span class="pill" :class="STATUS[lastOf(l).status]?.color">{{ STATUS[lastOf(l).status]?.short }}</span>
              <div class="small hk-soft">{{ dayLabel(lastOf(l).date) }}</div></template><span v-else class="hk-soft">—</span></td>
            <td class="hk-acts">
              <button type="button" class="btn btn-sm" v-if="linkOpen(l)" @click="copy(l)">Copy link</button>
              <a class="btn btn-sm" v-if="linkOpen(l)" :href="whatsappUrl(l)" target="_blank" rel="noopener">WhatsApp</a>
              <button type="button" class="btn btn-sm" @click="openForm(l)">Edit</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- New / edit -->
    <div class="modal-back" v-show="form" @click.self="form = null" v-esc="() => { form = null }">
      <form class="modal" v-if="form" role="dialog" aria-modal="true" aria-labelledby="hkLinkTitle" @submit.prevent="save()">
        <h2 id="hkLinkTitle">{{ form.id ? 'Edit tenant link' : 'New tenant link' }}</h2>
        <div class="notice error" v-show="form.error">{{ form.error }}</div>
        <template v-if="!form.id">
          <!-- 2 Dec 2026 (Khairul): the name box searches current bookings; picking one fills property, unit, phone, booking no. and the stay dates -->
          <div class="field"><label class="req" for="hkLkName">Tenant's name</label>
            <ComboInput id="hkLkName" v-model="form.tenantName" :options="bookingOptions" :max="80" placeholder="Search current bookings or type the name" empty-text="No current booking matches. What you typed is kept as it is." @pick="pickBooking" />
            <div class="small hk-soft hk-help" v-if="form.bookingNo">{{ `Linked to booking ${form.bookingNo}` }} · <button type="button" class="link-btn" @click="unlinkBooking()">Unlink</button></div>
            <div class="small hk-soft hk-help" v-else-if="bkNote">{{ bkNote }}</div></div>
          <div class="hk-two">
            <div class="field"><label class="req" id="hkLkProp">Property</label><OptionPicker v-model="form.propertyId" :options="propOptions" label="Property" searchable aria-labelledby="hkLkProp" @change="form.unitId = ''" /></div>
            <div class="field"><label class="req" id="hkLkUnit">Unit</label><OptionPicker v-model="form.unitId" :options="unitOptions" label="Unit" searchable :disabled="!form.propertyId" aria-labelledby="hkLkUnit" /></div>
          </div>
        </template>
        <div class="small hk-soft hk-unit" v-else>{{ form.unitCode + ' · ' + form.propertyName }}</div>
        <FormField v-if="form.id" id="hkLkName" label="Tenant's name" v-model="form.tenantName" maxlength="120" req />
        <div class="hk-two">
          <FormField id="hkLkPhone" label="Phone (for WhatsApp)" v-model="form.phone" maxlength="30" placeholder="e.g. 0123456789" />
          <FormField id="hkLkRef" label="Booking or reservation no." v-model="form.bookingRef" maxlength="60" />
        </div>
        <div class="hk-two">
          <FormField id="hkLkFrom" label="First day of stay" type="date" v-model="form.validFrom" />
          <FormField id="hkLkUntil" label="Last day of stay" type="date" v-model="form.validUntil" req />
        </div>
        <div class="small hk-soft">The link stops working after the last day. The tenant can't pick a day outside the stay.</div>
        <label class="hk-chk hk-active" v-if="form.id"><input type="checkbox" v-model="form.active"> Link switched on</label>
        <div class="modal-foot">
          <button type="button" class="btn" @click="form = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">{{ form.id ? 'Save' : 'Make link' }}</button>
        </div>
      </form>
    </div>

    <!-- Just made: copy or send it -->
    <div class="modal-back" v-show="made" @click.self="made = null" v-esc="() => { made = null }">
      <div class="modal" v-if="made" role="dialog" aria-modal="true" aria-labelledby="hkMadeTitle">
        <h2 id="hkMadeTitle">Link ready</h2>
        <p class="hk-soft">Send this to {{ made.tenantName }}. They open it on their phone and pick a day and time slot.</p>
        <input class="input" readonly :value="linkUrl(made.id)" aria-label="Tenant link" @focus="$event.target.select()">
        <div class="modal-foot">
          <button type="button" class="btn" @click="made = null">Close</button>
          <a class="btn" :href="whatsappUrl(made)" target="_blank" rel="noopener">Send on WhatsApp</a>
          <button type="button" class="btn btn-primary" @click="copy(made)">Copy link</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { dmy } from '@/lib/format.js';
import { STATUS, dayLabel, myDay, linkUrl, linkOpen, whatsappUrl, createLink, updateLink } from '@/lib/cleaning.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import ComboInput from '@/components/ComboInput.vue';
import { loadAllBookings, guestNames } from '@/lib/booking-search.js';
import { getDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';

const me = useSession();

// The tenant's phone: on the tenant record (inquiry / Booking Form bookings) or the booking's private part. '' when not readable.
async function bookingPhone(b) {
  try {
    const s = await getDoc(b.tenantId ? doc(db, 'tenants', b.tenantId, 'private', 'main') : doc(db, 'offlineBookings', b.id, 'private', 'main'));
    const d = s.exists() ? s.data() : {};
    return String(d.phone || d.guestPhone || d.mobile || d.whatsapp || '');
  } catch { return ''; }
}

export default {
  components: { FormField, OptionPicker, ComboInput },
  props: { properties: { type: Array, required: true }, units: { type: Array, required: true }, links: { type: Array, required: true }, requests: { type: Array, required: true } },
  data() { return { STATUS, search: '', showEnded: false, form: null, made: null, busy: false, bookings: [], names: guestNames, bkNote: '' }; },
  computed: {
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.links.filter(l => (this.showEnded || linkOpen(l)) && (!q || [l.unitCode, l.propertyName, l.tenantName, l.bookingRef].some(x => String(x || '').toLowerCase().includes(q))))
        .sort((a, b) => String(a.unitCode || '').localeCompare(String(b.unitCode || ''), 'en', { numeric: true }));
    },
    propOptions() { return [{ value: '', label: 'Choose the property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))]; },
    // 2 Dec 2026 (Khairul): current bookings only (checked in, not checked out, not cancelled) at the properties on this page
    bookingOptions() {
      const mine = new Set(this.properties.map(p => p.id));
      return this.bookings.filter(b => b.stay === 'Current' && mine.has(b.propertyId)).map(b => ({ key: b.id, value: this.names[b.id] || b.bookingNo || b.id,
        hint: [b.bookingNo, b.unitCode || b.unitId, b.propertyName, `${b.arrival} to ${b.departure}`].filter(Boolean).join(' · ') }));
    },
    unitOptions() { return [{ value: '', label: 'Choose the unit' }, ...this.units.filter(u => u.propertyId === this.form?.propertyId).map(u => ({ value: u.id, label: u.unitCode }))]; }
  },
  methods: {
    dmy, dayLabel, linkUrl, linkOpen, whatsappUrl,
    stateOf(l) { return l.active === false ? { label: 'Switched off', color: 'grey' } : l.validUntil < myDay() ? { label: 'Ended', color: 'grey' } : { label: 'Active', color: 'green' }; },
    lastOf(l) { return l.lastRequestId ? this.requests.find(r => r.id === l.lastRequestId) || null : null; },
    async copy(l) {
      try { await navigator.clipboard.writeText(linkUrl(l.id)); toast('Link copied'); }
      catch { toast.info('Copy did not work. Select the link and copy it by hand.'); }
    },
    openForm(l = null) {
      this.form = l
        ? { id: l.id, unitCode: l.unitCode, propertyName: l.propertyName, tenantName: l.tenantName || '', phone: l.phone || '', bookingRef: l.bookingRef || '', validFrom: l.validFrom || '', validUntil: l.validUntil || '', active: l.active !== false, error: '' }
        : { id: null, propertyId: '', unitId: '', tenantName: '', phone: '', bookingRef: '', validFrom: '', validUntil: '', bookingNo: '', error: '' };
      if (!l) this.loadBookings();
    },
    async loadBookings() {
      this.bkNote = this.bookings.length ? '' : 'Loading bookings…';
      try { this.bookings = await loadAllBookings(); this.bkNote = this.bookings.length ? '' : 'No bookings found. Fill in the details by hand.'; }
      catch { this.bkNote = 'Bookings could not be loaded. Fill in the details by hand.'; }
    },
    // 2 Dec 2026 (Khairul): fill the form from the booking. The link keeps the booking no. (bookingRef); the last day is the check-out day.
    async pickBooking(o) {
      const f = this.form, b = this.bookings.find(x => x.id === o.key); if (!f || !b) return;
      const u = this.units.find(x => x.propertyId === b.propertyId && (x.id === b.unitId || (b.unitCode && x.unitCode === b.unitCode)));
      f.propertyId = b.propertyId || ''; f.unitId = u?.id || '';
      f.tenantName = (this.names[b.id] || f.tenantName || '').slice(0, 120);
      f.bookingNo = b.bookingNo || b.id; f.bookingRef = String(f.bookingNo).slice(0, 60);
      f.validFrom = b.arrival || ''; f.validUntil = b.departure || '';
      f.error = u ? '' : 'The booking\'s unit was not found at this property. Choose the unit.';
      const phone = await bookingPhone(b);
      if (this.form === f && f.bookingNo === (b.bookingNo || b.id) && phone) f.phone = phone.slice(0, 30);
    },
    unlinkBooking() { const f = this.form; f.bookingNo = ''; f.bookingRef = ''; },
    async save() {
      const f = this.form; f.error = '';
      if (f.validFrom && f.validUntil && f.validFrom > f.validUntil) { f.error = 'The first day must be before the last day.'; return; }
      this.busy = true;
      try {
        if (f.id) {
          await updateLink(f.id, { tenantName: f.tenantName, phone: f.phone, bookingRef: f.bookingRef, validFrom: f.validFrom, validUntil: f.validUntil, active: f.active }, me);
          toast('Link saved'); this.form = null;
        } else {
          const p = this.properties.find(x => x.id === f.propertyId), u = this.units.find(x => x.id === f.unitId);
          const l = await createLink({ ...f, propertyName: p?.name, unitCode: u?.unitCode }, me);
          this.form = null; this.made = l;
        }
      } catch (e) { f.error = e.message && !e.code ? e.message : friendlyError(e, 'save the link'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-tools { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.hk-tools .input { width: 260px; max-width: 100%; }
.hk-chk { display: inline-flex; gap: 6px; align-items: center; font-size: 13.5px; cursor: pointer; }
.hk-active { margin-top: 12px; }
.hk-soft { color: var(--text-2); }
.hk-unit { margin: -6px 0 12px; }
.hk-help { margin-top: 4px; }
.hk-two :deep(.op), .hk-two :deep(.op-btn), .hk-two :deep(.op-input) { width: 100%; }
.link-btn { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; cursor: pointer; text-decoration: underline; }
.hk-acts { white-space: nowrap; }
.hk-acts .btn + .btn { margin-left: 6px; }
.hk-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .hk-two { grid-template-columns: 1fr; gap: 0; } }
</style>
