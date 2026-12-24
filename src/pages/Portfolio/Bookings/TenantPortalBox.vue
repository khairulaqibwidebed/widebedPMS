<template>
  <div class="tpb">
    <!-- 2 Dec 2026 (Khairul): Tenant portal (PMS-Assist). The password is made and kept (as a hash) by the Owner Portal server;
         it is shown here ONCE, right after Reset password.
         2 Dec 2026 (redesign): a status card (state + Reset), three tiles, then the new password panel with the message to send. -->
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <!-- Loading -->
    <div class="tpb-card" v-if="loading && !st" aria-hidden="true">
      <div class="tpb-head"><span class="sk" style="width: 40%; height: 16px"></span></div>
      <div class="tpb-tiles"><div class="tpb-tile" v-for="n in 4" :key="n"><span class="sk" style="width: 50%; height: 10px"></span><span class="sk" style="width: 70%; height: 14px; margin-top: 8px"></span></div></div>
    </div>

    <template v-if="st">
      <section class="tpb-card">
        <div class="tpb-head">
          <div class="tpb-state">
            <span class="tpb-dot" :class="stateKey" aria-hidden="true"></span>
            <div>
              <b>{{ stateTitle }}</b>
              <div class="tpb-soft">{{ stateSub }}</div>
            </div>
          </div>
          <button type="button" class="btn" :class="st.issued ? '' : 'btn-primary'" v-if="st.canReset && !made" :disabled="busy || cancelled || !booking.bookingNo" @click="reset">
            {{ busy ? 'Making…' : st.issued ? 'Reset password' : 'Make password' }}</button>
        </div>

        <div class="tpb-tiles">
          <div class="tpb-tile">
            <span>Login id</span>
            <div class="tpb-val"><b class="tpb-mono">{{ booking.bookingNo || '—' }}</b>
              <button type="button" class="tpb-copy" v-if="booking.bookingNo" @click="copyText(booking.bookingNo, 'Booking no. copied')" aria-label="Copy the booking no." title="Copy">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button></div>
            <small>The booking no.</small>
          </div>
          <div class="tpb-tile">
            <span>Password</span>
            <b>{{ st.issued ? (st.issuedAt ? when(st.issuedAt) : 'Sent') : 'Not made yet' }}</b>
            <small v-if="st.issued && st.issuedBy">By {{ st.issuedBy }}</small>
            <small v-else-if="!st.issued">Sent by the check-in email, a few days before</small>
          </div>
          <div class="tpb-tile">
            <span>Can sign in</span>
            <b>{{ st.loginFrom ? dmy(st.loginFrom) : 'No dates' }}</b>
            <small v-if="st.loginFrom">to {{ dmy(st.loginUntil) }}</small>
          </div>
          <div class="tpb-tile" :class="{ 'tpb-tile-sent': st.loginEmailSent }">
            <span>Login email</span>
            <b v-if="st.loginEmailSent" class="tpb-sent">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
              Sent</b>
            <b v-else>Not sent yet</b>
            <small v-if="st.loginEmailSent && st.loginEmailSentAt">{{ when(st.loginEmailSentAt) }}</small>
            <small v-else-if="!st.loginEmailSent">By the check-in email, or Send email below</small>
          </div>
        </div>

        <p class="tpb-note" v-if="!st.canReset">Only Directors and Operations (for their own properties) can reset tenant passwords.</p>
        <p class="tpb-note" v-else-if="st.issued && !made">Only a scrambled copy of the password is kept, so it cannot be shown again. Reset makes a new one: the old one stops working and the tenant is signed out.</p>
      </section>

      <!-- Shown once, right after Make / Reset password -->
      <section class="tpb-new" v-if="made">
        <div class="tpb-new-top">
          <div>
            <div class="tpb-new-label">New password</div>
            <div class="tpb-soft">Shown only once. Send it to the tenant now.</div>
          </div>
          <div class="tpb-pwbox">
            <b class="tpb-code">{{ made.password }}</b>
            <button type="button" class="tpb-copy" @click="copyText(made.password, 'Password copied')" aria-label="Copy the password" title="Copy">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>
          </div>
        </div>
        <div class="tpb-msg-label">Message to the tenant</div>
        <div class="tpb-msg" aria-label="Message for the tenant">{{ message }}</div>
        <div class="tpb-acts">
          <a class="btn btn-primary" v-if="wa" :href="wa" target="_blank" rel="noopener">Send on WhatsApp</a>
          <button type="button" class="btn" v-else disabled :title="phone ? 'The phone number does not look right' : 'No tenant phone on file (or not visible to you)'">WhatsApp (no phone)</button>
          <button type="button" class="btn" @click="copyText(message, 'Message copied')">Copy message</button>
          <button type="button" class="btn" v-if="!emailSent" :disabled="emailSending" @click="sendEmail">{{ emailSending ? 'Sending…' : 'Send email?' }}</button>
          <span class="tpb-sent" v-else>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
            Email sent</span>
        </div>
        <p class="tpb-note" v-if="emailError">{{ emailError }}</p>
      </section>
    </template>
    <TenantLinkedBox v-if="booking.bookingNo" :booking="booking" :name="name" @changed="load" />
  </div>
</template>

<script>
import { portalCall, loginMessage, waNumber } from '@/lib/tenant-portal.js';
import TenantLinkedBox from './TenantLinkedBox.vue';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { audit } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { dmy } from '@/lib/format.js';

export default {
  components: { TenantLinkedBox },
  props: {
    booking: { type: Object, required: true },   // the drawer's booking (id, bookingNo, status, propertyId)
    name: { type: String, default: '' },          // tenant name / phone: '' when this person can't see guest details
    phone: { type: String, default: '' }
  },
  data() { return { loading: true, busy: false, error: '', st: null, made: null, emailSending: false, emailSent: false, emailError: '' }; },
  computed: {
    cancelled() { return String(this.booking.status || '').toLowerCase() === 'cancelled'; },
    message() { return this.made ? loginMessage({ name: this.name, ...this.made }, dmy) : ''; },
    wa() { const n = waNumber(this.phone); return this.made && n ? `https://wa.me/${n}?text=${encodeURIComponent(this.message)}` : ''; },
    // The status line at the top
    stateKey() { return this.cancelled ? 'off' : !this.st?.issued ? 'none' : 'on'; },
    stateTitle() { return this.cancelled ? 'Cannot sign in' : !this.st?.issued ? 'No password yet' : 'Tenant portal is set up'; },
    stateSub() {
      if (this.cancelled) return 'This booking is cancelled.';
      if (!this.st?.issued) return 'The check-in email sends one a few days before check-in, or make one now.';
      return 'The tenant signs in with the booking no. and their password.';
    }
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
        this.emailSending = false; this.emailSent = false; this.emailError = '';
        this.st = { ...this.st, issued: true, issuedAt: new Date().toISOString(), issuedBy: useSession().name || '', loginEmailSent: false, loginEmailSentAt: '' };
        const batch = writeBatch(db);
        audit(batch, useSession(), { action: 'tenantPortal.reset', entity: `offlineBookings/${this.booking.id}`, propertyId: this.booking.propertyId || null,
          changes: [{ field: 'tenantPassword', old: null, new: 'reset' }] });
        await batch.commit().catch(() => {});
      } catch (e) { this.error = 'Could not reset the password: ' + e.message; }
      finally { this.busy = false; }
    },
    async copyText(text, done) {
      try { await navigator.clipboard.writeText(text); toast.ok(done); }
      catch { toast.warn('Could not copy. Select it and copy it yourself.'); }
    },
    async sendEmail() {
      this.emailSending = true; this.emailError = '';
      try {
        await portalCall('sendLoginEmail', { bookingId: this.booking.id, password: this.made.password });
        this.emailSent = true;
        this.st = { ...this.st, loginEmailSent: true, loginEmailSentAt: new Date().toISOString() };
        toast.ok('Email sent');
      } catch (e) { this.emailError = e.message; }
      finally { this.emailSending = false; }
    }
  }
};
</script>

<style scoped>
/* 2 Dec 2026 (redesign): theme colours only */
.tpb { display: grid; gap: 14px; }
.tpb-soft { color: var(--text-2); font-size: 13px; }
.tpb-card { border: 1px solid var(--border); border-radius: 12px; padding: 16px; background: var(--surface, #fff); }
.tpb-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.tpb-state { display: flex; align-items: center; gap: 12px; }
.tpb-state b { font-size: 15px; }
.tpb-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; background: var(--muted, #9aa0a6); box-shadow: 0 0 0 4px var(--head, #f1f2f4); }
.tpb-dot.on { background: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.tpb-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.tpb-tile { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 12px 14px; border-radius: 10px; background: var(--head, #f6f7f9); }
.tpb-tile > span { font-size: 12px; color: var(--text-2); }
.tpb-tile b { font-size: 15px; overflow-wrap: anywhere; }
.tpb-tile small { font-size: 12px; color: var(--text-2); }
.tpb-tile-sent { background: var(--accent-soft); }
.tpb-sent { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); }
.tpb-val { display: flex; align-items: center; gap: 6px; }
.tpb-mono { letter-spacing: .03em; font-variant-numeric: tabular-nums; }
.tpb-copy { display: inline-grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 7px; background: none; color: var(--text-2); cursor: pointer; transition: background .15s ease, color .15s ease; }
.tpb-copy:hover { background: var(--accent-soft); color: var(--accent); }
.tpb-note { margin: 12px 0 0; font-size: 12px; color: var(--text-2); }
/* New password */
.tpb-new { border: 1px solid var(--accent); border-radius: 12px; padding: 16px; background: var(--surface, #fff); box-shadow: 0 0 0 4px var(--accent-soft); display: grid; gap: 10px; animation: tpbIn .25s ease; }
@keyframes tpbIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.tpb-new-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.tpb-new-label { font-size: 15px; font-weight: 700; }
.tpb-pwbox { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px 6px 14px; border-radius: 10px; background: var(--accent-soft); }
.tpb-code { font-size: 1.375rem; letter-spacing: .12em; font-variant-numeric: tabular-nums; color: var(--accent); }
.tpb-msg-label { font-size: 12px; color: var(--text-2); margin-top: 4px; }
.tpb-msg { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.5; padding: 12px 14px; border-radius: 10px; background: var(--head, #f6f7f9); max-height: 180px; overflow-y: auto; user-select: all; }
.tpb-acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
@media (max-width: 900px) { .tpb-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .tpb-tiles { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .tpb-new { animation: none; } }
</style>
