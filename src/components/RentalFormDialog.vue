<!-- Rental Submission Form (10 Dec 2026, Khairul): filled from the booking, everything can be changed, then downloaded as PDF -->
<template>
  <Teleport to="body">
    <div class="modal-back rf-back" @click.self="$emit('close')">
      <form class="modal rf" role="dialog" aria-modal="true" aria-label="Rental Submission Form" @submit.prevent="preview" novalidate>
        <h2>Rental Submission Form</h2>
        <p class="help" v-if="loading">Loading…</p>
        <div class="notice error" v-if="error">{{ error }}</div>
        <template v-if="data">
          <p class="help" v-if="saveNote">{{ saveNote }}</p>
          <div class="rf-grid">
            <div class="field"><label for="rfCase" class="req">Case no. (from eZee)</label><input class="input" id="rfCase" v-model="f.caseNo"></div>
            <div class="field"><label for="rfMonth">Rental received for the month of</label>
              <select class="input" id="rfMonth" v-model="month" @change="pickMonth"><option v-for="m in data.months" :key="m" :value="m">{{ monthName(m) }}</option></select></div>
            <div class="field rf-wide"><label for="rfRemark">Special remark</label><textarea class="input" id="rfRemark" rows="3" v-model="f.remark" maxlength="500"></textarea></div>
          </div>
          <div class="rf-grid">
            <div class="field" v-for="x in FIELDS" :key="x.key" :class="{ 'rf-wide': x.wide }">
              <label :for="'rf_' + x.key">{{ x.label }}</label>
              <input class="input" :id="'rf_' + x.key" v-model="f[x.key]" @input="typed(x.key)">
            </div>
          </div>
          <p class="help">The monthly rent is already after the agent fee: total collected is the rent plus the agent fee, and the balance to owner is the rent. The rental received is the booking's monthly rent. Empty boxes stay as blank lines on the form.</p>
        </template>
        <div class="modal-foot">
          <button type="button" class="btn rf-reset" v-if="data" @click="reset" :disabled="busy">Reset to booking figures</button>
          <button type="button" class="btn" @click="$emit('close')">Close</button>
          <button type="submit" class="btn btn-primary" :disabled="!data || busy">{{ busy ? 'Making…' : 'Save and view PDF' }}</button>
        </div>
      </form>
    </div>
    <FileViewer ref="viewer" />
  </Teleport>
</template>

<script>
import { loadRentalFormData, monthFigures, monthSpan, buildRentalFormPdf, loadSavedForm, saveForm } from '@/lib/rental-form.js';
import { useSession } from '@/stores/session.js';
import { monthName } from '@/lib/format.js';
import { friendlyError } from '@/lib/finance-data.js';
import FileViewer from '@/components/FileViewer.vue';

const money = n => (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = s => Number(String(s ?? '').replace(/,/g, '')) || 0;
const FIELDS = [
  { key: 'submissionDate', label: 'Submission date' }, { key: 'pic', label: 'Person in-charge' },
  { key: 'address', label: 'Property address', wide: true },
  { key: 'rentalMonth', label: 'Rental received for the period', wide: true },
  { key: 'deposit', label: 'Deposit received (RM)' }, { key: 'totalRental', label: 'Total rental received (RM)' },
  { key: 'agentName', label: 'Agent / referral name' }, { key: 'agentFee', label: 'Agent / referral fee (RM)' },
  { key: 'balanceTop', label: 'Balance refund to owner (RM)' }, { key: 'collected', label: 'Total collected (RM)' },
  { key: 'agencyFee', label: 'Agency fee (% / RM) from owner' },
  { key: 'stamping', label: 'Stamping fee (RM)' }, { key: 'tenancy', label: 'Tenancy fee (RM)' },
  { key: 'totalAgentFee', label: 'Total agent fee (RM)' }, { key: 'totalManagement', label: 'Total rental management fee (RM)' },
  { key: 'otherCost', label: 'Other cost (RM)' }, { key: 'balance', label: 'Bal. refund to owner, in the box (RM)' },
  { key: 'agentHolder', label: 'Agent: account holder' }, { key: 'agentBank', label: 'Agent: bank name' }, { key: 'agentNo', label: 'Agent: account no.' }
];

// Always saved when typed; the other fields only when they differ from the PMS's figures
const KEEP = ['caseNo', 'remark', 'submissionDate'];
const me = useSession();

export default {
  name: 'RentalFormDialog',
  components: { FileViewer },
  props: { bookingId: { type: String, required: true } },
  emits: ['close'],
  data: () => ({ FIELDS, loading: true, busy: false, error: '', data: null, month: '', f: {}, base: {}, auto: {}, saveNote: '', ownBalance: false, ownCollected: false, ownAgency: false }),
  async created() {
    try {
      const d = await loadRentalFormData(this.bookingId);
      const now = new Date(), two = n => String(n).padStart(2, '0');
      this.base = {
        submissionDate: `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()}`,
        caseNo: d.booking.ezeeReservationNo || '', remark: '', address: d.address, pic: d.booking.salesPersonName || '',
        deposit: d.deposit ? money(d.deposit) : '', agentName: d.agentName,
        agentHolder: d.agentBank.holder, agentBank: d.agentBank.bank, agentNo: d.agentBank.no
      };
      this.data = d;
      this.month = d.month;
      await this.pickMonth();
    } catch (e) { this.error = friendlyError(e, 'load the form'); }
    this.loading = false;
  },
  methods: {
    monthName,
    async pickMonth() {
      const month = this.month;
      let saved = {};
      this.saveNote = '';
      try { saved = await loadSavedForm(this.bookingId, month); }
      catch (e) { this.saveNote = e.code === 'permission-denied' ? "Saved details can't be read yet (Firestore rules Draft 1.57 needs publishing)." : 'Saved details could not be loaded.'; }
      if (month !== this.month) return;   // another month was picked meanwhile
      this.fill(saved);
      if (Object.keys(saved).length) this.saveNote = 'Showing what was saved for this month. You can still change it.';
    },
    // The PMS's own figures for the month, with what was saved on top
    fill(saved) {
      const x = monthFigures(this.data, this.month);
      this.f = { ...this.base, rentalMonth: monthSpan(this.data, this.month) || (this.month ? monthName(this.month) : ''), totalRental: money(x.rental), agentFee: money(x.agentFee), agencyFee: money(x.agentFee), totalAgentFee: money(x.agentFee) };   // agency fee = the agent commission (Khairul)
      this.ownBalance = this.ownCollected = false;
      this.totals();
      this.auto = { ...this.f };
      Object.assign(this.f, saved);
      this.ownCollected = 'collected' in saved;
      this.ownAgency = 'agencyFee' in saved;
      this.ownBalance = 'balance' in saved || 'balanceTop' in saved;
      this.totals();
    },
    // Back to the booking's figures; the case no. and remark stay. Saved when the PDF is next made
    reset() {
      const keep = Object.fromEntries(KEEP.filter(k => this.f[k] !== undefined).map(k => [k, this.f[k]]));
      this.fill(keep);
      this.saveNote = 'Back to the booking figures. Press Save and view PDF to keep this.';
    },
    async save() {
      const values = Object.fromEntries(Object.entries(this.f).filter(([k, v]) => KEEP.includes(k) || String(v ?? '') !== String(this.auto[k] ?? '')).map(([k, v]) => [k, String(v ?? '')]));
      try { await saveForm(me, this.bookingId, this.month, values); this.saveNote = 'Saved.'; }
      catch (e) { this.saveNote = e.code === 'permission-denied' ? 'Not saved: Firestore rules Draft 1.57 needs publishing. The PDF is still made.' : 'Not saved, check your connection. The PDF is still made.'; }
    },
    // Collected = rent + agent fee; balance to owner = the rent (already net of the fee). Worked out until typed over
    totals() {
      const rent = num(this.f.totalRental), fee = num(this.f.agentFee);
      if (!this.ownCollected) this.f.collected = money(rent + fee);
      if (!this.ownBalance) this.f.balanceTop = this.f.balance = money(rent);
    },
    typed(key) {
      if (key === 'balance' || key === 'balanceTop') { this.ownBalance = true; this.f.balance = this.f.balanceTop = this.f[key]; }
      else if (key === 'collected') this.ownCollected = true;
      else if (key === 'totalRental') this.totals();
      else if (key === 'agentFee') { if (!this.ownAgency) this.f.agencyFee = this.f.agentFee; this.f.totalAgentFee = this.f.agentFee; this.totals(); }
      if (key === 'agencyFee') this.ownAgency = true;
    },
    async preview() {
      this.error = '';
      if (!String(this.f.caseNo || '').trim()) { this.error = 'Type the case no. from eZee.'; return; }
      this.busy = true;
      await this.save();
      try {
        const blob = new Blob([await buildRentalFormPdf(this.f)], { type: 'application/pdf' });
        this.$refs.viewer.openLocal(blob, `Rental Submission Form ${this.data.booking.bookingNo || this.bookingId}.pdf`);
      } catch (e) { this.error = e.message || 'Could not make the PDF.'; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.rf-back { z-index: 1200; }
.rf { max-width: 46rem; }
.rf-reset { margin-right: auto; }
.rf-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 0.875rem; }
.rf-grid > .field { align-content: start; }
.rf-wide { grid-column: 1 / -1; }
@media (max-width: 600px) { .rf-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
