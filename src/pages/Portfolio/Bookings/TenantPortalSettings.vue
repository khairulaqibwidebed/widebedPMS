<template>
  <div class="tp-panel">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="tp-head">
      <h2>Tenant portal</h2>
      <p class="help" style="margin:4px 0 0">Tenants sign in to PMS-Assist with their booking no. and a password. Sign-in opens 1 day before check-in and
        closes the number of days below after check-out (the new check-out if the stay was ended early). Passwords are made by the
        check-in email or with Reset password on the booking.</p>
    </div>
    <div class="notice error" v-show="error">{{ error }}</div>
    <section class="card tp-card" v-if="!loading && loaded">
      <div class="field">
        <label for="tpDays">Days after check-out a tenant can still sign in</label>
        <input class="input" id="tpDays" type="number" min="0" max="365" step="1" v-model.number="days" :disabled="!canEdit || busy" @input="$emit('dirty', days !== saved)">
        <span class="help">0 to 365. A change applies to every booking straight away, including tenants already signed in.</span>
        <span class="help" v-if="!canEdit">Only Directors, or staff given "Tenant portal settings" on Staff accounts, can change this.</span>
      </div>
      <button type="button" class="btn btn-primary" v-if="canEdit" :disabled="busy || days === saved" @click="save">{{ busy ? 'Saving…' : 'Save' }}</button>
    </section>
  </div>
</template>

<script>
// Booking settings > Tenant portal (2 Dec 2026, Khairul). The value is kept by the Owner Portal (tenantSettings/main in its own
// Firestore) and changed through OwnerPortal/api/tenant.js, which checks Director or the tenantPortal.edit tick itself.
import { portalCall } from '@/lib/tenant-portal.js';
import { toast } from '@/lib/toast.js';
import { audit } from '@/lib/finance-data.js';
import { useSession } from '@/stores/session.js';
import { writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';

export default {
  emits: ['dirty'],
  data() { return { loading: true, loaded: false, busy: false, error: '', days: 30, saved: 30, canEdit: false }; },
  async created() {
    try { const r = await portalCall('settings'); this.days = this.saved = r.daysAfter; this.canEdit = !!r.canEdit; this.loaded = true; }
    catch (e) { this.error = 'Could not load the tenant portal settings: ' + e.message; }
    finally { this.loading = false; }
  },
  methods: {
    async save() {
      const n = this.days;
      if (!Number.isInteger(n) || n < 0 || n > 365) { this.error = 'Type a whole number from 0 to 365.'; return; }
      this.busy = true; this.error = '';
      try {
        const r = await portalCall('saveSettings', { daysAfter: n });
        const old = this.saved;
        this.days = this.saved = r.daysAfter;
        this.$emit('dirty', false);
        const batch = writeBatch(db);
        audit(batch, useSession(), { action: 'tenantPortal.settings', entity: 'tenantPortal/settings', changes: [{ field: 'daysAfter', old, new: r.daysAfter }] });
        await batch.commit().catch(() => {});
        toast.ok('Tenant portal setting saved');
      } catch (e) { this.error = 'Could not save: ' + e.message; }
      finally { this.busy = false; }
    }
  }
};
</script>

<style scoped>
.tp-head { margin-bottom: 16px; }
.tp-head h2 { margin: 0; font-size: 17px; }
.tp-card { max-width: 520px; }
</style>
