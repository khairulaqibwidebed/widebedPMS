<template>
  <div class="modal-back us-back" @click.self="close">
    <div class="modal us-modal">
      <div class="us-head"><h2>{{ confirm ? `Move ${no} to ${pick.unitCode}?` : 'Swap unit' }}</h2><button type="button" class="icon-btn" @click="close" :disabled="busy" aria-label="Close">×</button></div>
      <template v-if="!confirm">
        <p class="us-from">From <b>{{ oldCode }}</b>{{ ` · ${dmy(booking.arrival)} to ${dmy(booking.departure)}` }}</p>
        <p class="help" v-if="loading">Checking which units are free…</p>
        <template v-else-if="!error">
          <input class="input" type="search" v-model="q" placeholder="Search unit" aria-label="Search unit">
          <p class="help" v-if="!ownerChecked">Owner bookings could not be checked. Check them before you move the booking.</p>
          <p class="help" v-if="began">This stay has started, so free means from today to check-out.</p>
          <div class="us-list">
            <button type="button" v-for="u in shown" :key="u.id" class="us-unit" :class="{ sel: pick && pick.id === u.id }" :disabled="!!u.taken" :aria-pressed="!!(pick && pick.id === u.id)" @click="pick = u">
              <span><b>{{ u.unitCode }}</b><small v-if="u.taken">{{ `${u.taken.no} · ${dmy(u.taken.arrival)} to ${dmy(u.taken.departure)}` }}</small></span>
              <span class="pill" :class="u.taken ? '' : 'green'">{{ u.taken ? 'Taken' : 'Free' }}</span>
            </button>
            <p class="help" v-if="!shown.length">No other unit matches.</p>
          </div>
        </template>
        <p class="help" v-if="error" style="color:var(--red)">{{ error }}</p>
        <div class="modal-foot">
          <button type="button" class="btn" @click="close">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="!pick" @click="confirm = true">Next</button>
        </div>
      </template>
      <template v-else>
        <p class="us-from">{{ oldCode }} → <b>{{ pick.unitCode }}</b></p>
        <ul class="us-points">
          <li>Door passcodes are cleared</li>
          <li>{{ `Payments, unpaid commission, open utility bills and open cleanings show ${pick.unitCode}` }}</li>
          <li>{{ `Printed receipts, paid commission and finished cleanings keep ${oldCode}` }}</li>
          <li v-if="booking.ezeeReservationNo">{{ `eZee is not changed. Move reservation ${booking.ezeeReservationNo} there too` }}</li>
        </ul>
        <div class="us-warn" v-if="began">{{ `This stay has started. The whole booking, including nights already stayed, moves to ${pick.unitCode}.` }}</div>
        <p class="help" v-if="error" style="color:var(--red)">{{ error }}</p>
        <div class="modal-foot">
          <button type="button" class="btn" :disabled="busy" @click="confirm = false; error = ''">Back</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="swap">{{ busy ? 'Moving…' : 'Swap unit' }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
// Portfolio › Bookings › a booking › Swap unit (28 Dec 2026, lib/unit-swap.js)
import { dmy } from '@/lib/format.js';
import { loadUnits, friendlyError } from '@/lib/finance-data.js';
import { loadTaken, swapUnit, started } from '@/lib/unit-swap.js';
import { useSession } from '@/stores/session.js';

export default {
  props: { booking: { type: Object, required: true } },   // the drawer's loaded booking
  emits: ['close', 'swapped'],
  data() { return { units: [], taken: {}, ownerChecked: true, loading: true, q: '', pick: null, confirm: false, busy: false, error: '' }; },
  computed: {
    no() { return this.booking.bookingNo || this.booking.id; },
    oldCode() { return this.booking.unitCode || this.booking.unitId || ''; },
    began() { return started(this.booking); },
    shown() {
      const q = this.q.trim().toLowerCase();
      return this.units.filter(u => u.id !== this.booking.unitId && (!q || u.unitCode.toLowerCase().includes(q)))
        .map(u => ({ ...u, taken: this.taken[u.id] || null })).sort((a, b) => !!a.taken - !!b.taken);
    }
  },
  async created() {
    try {
      const [units, t] = await Promise.all([loadUnits(this.booking.propertyId), loadTaken(this.booking)]);
      this.units = units; this.taken = t.taken; this.ownerChecked = t.ownerChecked;
    } catch (e) { this.error = friendlyError(e, 'check the units'); }
    this.loading = false;
  },
  methods: {
    dmy,
    close() { if (!this.busy) this.$emit('close'); },
    async swap() {
      this.busy = true; this.error = '';
      try { this.$emit('swapped', await swapUnit(useSession(), this.booking, this.pick)); }
      catch (e) {
        this.error = e.code === 'permission-denied' ? 'Firestore refused this (rules Draft 1.85 needed, or your account cannot change this booking).'
          : e.code ? friendlyError(e, 'swap the unit') : e.message;
        this.busy = false;
      }
    }
  }
};
</script>

<style scoped>
.us-back { z-index: 60; }   /* above the booking popup */
.us-modal { max-width: 27.5rem; }
.us-head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
.us-head h2 { margin: 0; }
.us-from { margin: 0.75rem 0; }
.us-list { display: grid; gap: 0.5rem; max-height: 45vh; overflow-y: auto; margin-top: 0.75rem; }
.us-unit { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; text-align: left; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; padding: 0.625rem 0.875rem; cursor: pointer; }
.us-unit small { display: block; color: var(--muted); font-size: 0.75rem; }
.us-unit.sel { border-color: var(--accent); background: var(--accent-soft); }
.us-unit:disabled { background: var(--bg); color: var(--muted); cursor: not-allowed; }
.us-points { margin: 0; padding-left: 1.125rem; line-height: 1.75; color: var(--text-2); }
.us-warn { margin-top: 0.75rem; background: var(--amber-soft); border-radius: 0.625rem; padding: 0.625rem 0.875rem; line-height: 1.5; }
</style>
