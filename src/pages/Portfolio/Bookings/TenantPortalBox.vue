<template>
  <div class="tpb">
    <!-- 2 Dec 2026 (Khairul): Tenant portal (PMS-Assist). The password is made and kept (as a hash) by the Owner Portal server;
         it is shown here ONCE, right after Reset password. -->
    <div class="form-sec">Tenant portal</div>
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <template v-if="st">
      <div class="tpb-rows">
        <div><span>Booking no. (login id)</span><b>{{ booking.bookingNo || '—' }}</b></div>
        <div><span>Password</span><b>{{ st.issued ? `Sent${st.issuedAt ? ' ' + when(st.issuedAt) : ''}${st.issuedBy ? ' by ' + st.issuedBy : ''}` : 'Not made yet' }}</b></div>
        <div><span>Tenant can sign in</span><b>{{ st.loginFrom ? `${dmy(st.loginFrom)} to ${dmy(st.loginUntil)}` : 'No dates on the booking' }}</b></div>
      </div>
      <p class="help">{{ st.issued ? 'Only a scrambled copy of the password is kept, so it cannot be shown again. Reset password makes a new one; the old one stops working and the tenant is signed out on their other phones.'
        : 'The check-in email sends the tenant a password 1 day before check-in. To send one yourself now, use Reset password.' }}</p>
      <p class="help" v-if="cancelled">This booking is cancelled, so the tenant cannot sign in.</p>

      <div class="tpb-pw" v-if="made">
        <div class="tpb-pw-top"><span>New password (shown once)</span><b class="tpb-code">{{ made.password }}</b></div>
        <textarea class="input" rows="6" readonly :value="message" aria-label="Message for the tenant"></textarea>
        <div class="tpb-acts">
          <button type="button" class="btn" @click="copy">Copy message</button>
          <a class="btn" v-if="wa" :href="wa" target="_blank" rel="noopener">WhatsApp</a>
          <button type="button" class="btn" v-else disabled :title="phone ? 'The phone number does not look right' : 'No tenant phone on file (or not visible to you)'">WhatsApp</button>
        </div>
      </div>

      <div class="tpb-acts" v-if="!made">
        <button type="button" class="btn" v-if="st.canReset" :disabled="busy || cancelled || !booking.bookingNo" @click="reset">{{ busy ? 'Making…' : st.issued ? 'Reset password' : 'Make password' }}</button>
        <span class="help" v-else>Only Directors and Operations (for their own properties) can reset tenant passwords.</span>
      </div>
    </template>
  </div>
</template>

<script>
import { portalCall, loginMessage, waNumber } from '@/lib/tenant-portal.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { audit } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { dmy } from '@/lib/format.js';

export default {
  props: {
    booking: { type: Object, required: true },   // the drawer's booking (id, bookingNo, status, propertyId)
    name: { type: String, default: '' },          // tenant name / phone: '' when this person can't see guest details
    phone: { type: String, default: '' }
  },
  data() { return { loading: true, busy: false, error: '', st: null, made: null }; },
  computed: {
    cancelled() { return String(this.booking.status || '').toLowerCase() === 'cancelled'; },
    message() { return this.made ? loginMessage({ name: this.name, ...this.made }, dmy) : ''; },
    wa() { const n = waNumber(this.phone); return this.made && n ? `https://wa.me/${n}?text=${encodeURIComponent(this.message)}` : ''; }
  },
  async created() { await this.load(); },
  methods: {
    dmy,
    when(iso) { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }); },
    async load() {
      this.loading = true; this.error = '';
      try { this.st = await portalCall('status', { bookingId: this.booking.id }); }
      catch (e) { this.error = 'Could not load the tenant portal: ' + e.message; }
      finally { this.loading = false; }
    },
    async reset() {
      if (this.st.issued && !(await askConfirm({ title: 'Reset the tenant\'s password?', message: 'A new password is made and shown once. The old one stops working and the tenant is signed out. Send them the new one straight away.', confirmText: 'Reset password', danger: true }))) return;
      this.busy = true; this.error = '';
      try {
        const r = await portalCall('reset', { bookingId: this.booking.id });
        this.made = r;
        this.st = { ...this.st, issued: true, issuedAt: new Date().toISOString(), issuedBy: useSession().name || '' };
        const batch = writeBatch(db);
        audit(batch, useSession(), { action: 'tenantPortal.reset', entity: `offlineBookings/${this.booking.id}`, propertyId: this.booking.propertyId || null,
          changes: [{ field: 'tenantPassword', old: null, new: 'reset' }] });
        await batch.commit().catch(() => {});
      } catch (e) { this.error = 'Could not reset the password: ' + e.message; }
      finally { this.busy = false; }
    },
    async copy() {
      try { await navigator.clipboard.writeText(this.message); toast.ok('Message copied'); }
      catch { toast.warn('Could not copy. Select the message and copy it yourself.'); }
    }
  }
};
</script>

<style scoped>
.tpb-rows { display: grid; gap: 6px; margin: 6px 0 10px; }
.tpb-rows > div { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.tpb-rows span { color: var(--text-2); }
.tpb-pw { border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin: 10px 0; display: grid; gap: 10px; }
.tpb-pw-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.tpb-code { font-size: 1.25rem; letter-spacing: .1em; font-variant-numeric: tabular-nums; }
.tpb-acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
</style>
