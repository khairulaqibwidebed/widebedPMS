<template>
  <!-- 24 Dec 2026 (Khairul): other bookings on this booking's portal login, for a tenant who moves between units. Kept by the
       Owner Portal server (api/_links.js). The login itself (booking no. and password) is the card above. -->
  <section class="ta" v-if="st">
    <template v-if="st.under">
      <b>Shown under {{ st.under.bookingNo }}</b>
      <div class="ta-soft">The tenant sees this booking when signed in with {{ st.under.bookingNo }}. Add or remove bookings there.</div>
    </template>
    <template v-else>
      <div><b>Other bookings on this login</b>
        <div class="ta-soft">The tenant also sees these, with their bills, when signed in with {{ booking.bookingNo }}.</div></div>
      <div class="ta-row" v-for="b in st.bookings" :key="b.id">
        <b>{{ b.bookingNo }}</b>
        <span>{{ [b.property, b.unit].filter(Boolean).join(' · ') }}</span>
        <span class="ta-soft">{{ dmy(b.arrival) }} to {{ dmy(b.departure) }}</span>
        <button type="button" class="ta-link" v-if="st.canManage" :disabled="busy" @click="remove(b)">Remove</button>
      </div>
      <button type="button" class="btn ta-add" v-if="st.canManage" :disabled="busy || cancelled" @click="startPick">+ Add bookings</button>
      <p class="ta-soft" v-if="!st.canManage">Only Directors and Operations (for their own properties) can change this.</p>
    </template>
    <div class="notice error" v-if="error && !picking">{{ error }}</div>

    <Teleport to="body"><Transition name="ta-pop">
      <div class="modal-back ta-back" v-if="picking" @click.self="closePick" v-esc="closePick">
        <div class="modal ta-modal" role="dialog" aria-modal="true" aria-label="Add bookings">
          <h2>Add bookings to {{ booking.bookingNo }}</h2>
          <input class="input" type="search" v-model="q" placeholder="Search by guest name, booking no. or unit" aria-label="Search bookings">
          <div class="ta-list">
            <p class="ta-soft" v-if="!all">Loading bookings…</p>
            <p class="ta-soft" v-else-if="!shown.length">{{ q.trim() ? 'No booking matches.' : 'No other bookings under this name. Search to find others.' }}</p>
            <label class="ta-opt" v-for="o in shown" :key="o.id"><input type="checkbox" :value="o.id" v-model="picked">
              <span><b>{{ names[o.id] || o.bookingNo }}</b><small>{{ hint(o) }}</small></span></label>
            <p class="ta-soft" v-if="matches.length > shown.length">{{ matches.length - shown.length }} more, keep typing</p>
          </div>
          <div class="notice error" v-if="error">{{ error }}</div>
          <div class="modal-foot">
            <span class="ta-soft ta-count">{{ picked.length }} picked</span>
            <button type="button" class="btn" :disabled="busy" @click="closePick">Cancel</button>
            <button type="button" class="btn btn-primary" :disabled="busy || !picked.length" @click="add">{{ busy ? 'Saving…' : 'Add' }}</button>
          </div>
        </div>
      </div>
    </Transition></Teleport>
  </section>
  <div class="notice error" v-else-if="error">{{ error }}</div>
</template>

<script>
import { portalCall } from '@/lib/tenant-portal.js';
import { loadAllBookings, guestNames, bookingText } from '@/lib/booking-search.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { audit } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { dmy } from '@/lib/format.js';

export default {
  props: { booking: { type: Object, required: true }, name: { type: String, default: '' } },
  emits: ['changed'],
  data() { return { st: null, error: '', busy: false, picking: false, q: '', all: null, picked: [], names: guestNames }; },
  computed: {
    cancelled() { return String(this.booking.status || '').toLowerCase() === 'cancelled'; },
    matches() {
      const q = this.q.trim().toLowerCase(), taken = new Set([this.booking.id, ...(this.st?.bookings || []).map(b => b.id)]);
      // Nothing typed: this tenant's bookings only. Searching looks through everyone's. Ticked ones stay on the list.
      const list = (this.all || []).filter(b => !taken.has(b.id) && b.status !== 'cancelled' && (this.picked.includes(b.id) || (q ? bookingText(b).includes(q) : this.sameTenant(b))));
      // This tenant's own bookings first
      const other = b => (this.sameTenant(b) ? 0 : 1);
      return list.sort((a, b) => other(a) - other(b));
    },
    shown() { return this.matches.slice(0, 50); }
  },
  async created() {
    try { this.st = await portalCall('links', { bookingId: this.booking.id }); }
    catch (e) { this.error = 'Could not load the other bookings: ' + e.message; }
  },
  methods: {
    dmy,
    sameTenant(b) { const same = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); return !!((b.tenantId && b.tenantId === this.booking.tenantId) || (same(this.name) && same(this.names[b.id]) === same(this.name))); },
    hint(b) { return [b.bookingNo, b.unitCode || b.unitId, b.propertyName, `${dmy(b.arrival)} to ${dmy(b.departure)}`].filter(Boolean).join(' · '); },
    async startPick() {
      this.picking = true; this.picked = []; this.q = ''; this.error = '';
      if (this.all) return;
      try { this.all = await loadAllBookings(); } catch (e) { this.error = 'Could not load the bookings: ' + e.message; this.picking = false; }
    },
    closePick() { if (!this.busy) { this.picking = false; this.error = ''; } },
    async add() {
      // Someone else's booking would show their door code to this tenant, so ask first
      const others = this.picked.map(id => this.all.find(b => b.id === id)).filter(b => b && !this.sameTenant(b));
      if (others.length && !(await askConfirm({ title: 'Is this the same tenant?', message: `${others.map(b => `${b.bookingNo} (${this.names[b.id] || 'no name'})`).join(', ')}: the name does not match this booking. The tenant will see the stay, door code and bills.`, confirmText: 'Add anyway', danger: true }))) return;
      this.run('linkAdd', { bookingIds: this.picked }, `added ${this.picked.length} booking(s)`);
    },
    async remove(b) {
      if (!(await askConfirm({ title: `Remove ${b.bookingNo} from this login?`, message: 'The tenant can no longer see it with this booking no.', confirmText: 'Remove', danger: true }))) return;
      this.run('linkRemove', { otherId: b.id }, `removed ${b.bookingNo}`);
    },
    // One portal request, then the audit line in the PMS
    async run(action, body, note) {
      this.busy = true; this.error = '';
      try {
        this.st = await portalCall(action, { bookingId: this.booking.id, ...body });
        this.picking = false;
        const batch = writeBatch(db);
        audit(batch, useSession(), { action: `tenantPortal.${action}`, entity: `offlineBookings/${this.booking.id}`, propertyId: this.booking.propertyId || null,
          changes: [{ field: 'otherBookings', old: null, new: note }] });
        await batch.commit().catch(() => {});
        toast.ok('Saved');
        this.$emit('changed');
      } catch (e) { this.error = e.message; }
      finally { this.busy = false; }
    }
  }
};
</script>

<style scoped>
.ta { border: 1px solid var(--border); border-radius: 12px; padding: 16px; background: var(--surface, #fff); display: grid; gap: 10px; }
.ta-soft { color: var(--text-2); font-size: 13px; }
.ta-row { display: grid; grid-template-columns: 6rem minmax(0, 1fr) auto auto; gap: 10px; align-items: center; border-top: 1px solid var(--border); padding-top: 10px; font-size: 13px; }
.ta-link { border: 0; background: none; color: var(--text-2); font: inherit; cursor: pointer; }
.ta-add { justify-self: start; }
.ta-acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.ta-back { z-index: 50; }   /* above the booking popup */
.ta-modal { display: grid; gap: 10px; max-height: calc(100dvh - 4rem); }
.ta-modal h2 { margin: 0; }
/* Opening and closing: the backdrop fades while the popup rises; the rows follow in turn */
.ta-modal { animation: none; }
.ta-pop-enter-active, .ta-pop-leave-active { transition: opacity .24s var(--ease); }
.ta-pop-leave-active { transition-duration: .16s; }
.ta-pop-enter-from, .ta-pop-leave-to { opacity: 0; }
.ta-pop-enter-active .ta-modal { transition: transform .28s var(--ease); }
.ta-pop-leave-active .ta-modal { transition: transform .16s var(--ease); }
.ta-pop-enter-from .ta-modal, .ta-pop-leave-to .ta-modal { transform: translateY(24px) scale(.97); }
.ta-opt { animation: ta-row .26s var(--ease) backwards; }
.ta-opt:nth-child(2) { animation-delay: .03s; }
.ta-opt:nth-child(3) { animation-delay: .06s; }
.ta-opt:nth-child(4) { animation-delay: .09s; }
.ta-opt:nth-child(5) { animation-delay: .12s; }
.ta-opt:nth-child(n+6) { animation-delay: .15s; }
@keyframes ta-row { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { .ta-modal { transition: none !important; } .ta-opt { animation: none; } }
.ta-count { margin-right: auto; align-self: center; }
.ta-list { display: grid; gap: 4px; max-height: min(24rem, 50dvh); overflow-y: auto; }
.ta-opt { display: flex; gap: 10px; align-items: center; padding: 6px 8px; border-radius: 8px; cursor: pointer; }
.ta-opt:hover { background: var(--hover); }
.ta-opt small { display: block; color: var(--text-2); }
@media (max-width: 600px) { .ta-row { grid-template-columns: 1fr auto; } }
</style>
