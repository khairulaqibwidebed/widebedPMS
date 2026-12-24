<template>
  <!-- 25 Nov 2026 (Khairul): a group booking's payment: one payment, the units inside it; a unit opens its own record -->
  <template v-if="gView">
    <div class="modal-back" @click.self="$emit('close')" v-esc="() => { $emit('close') }">
      <div class="modal view-modal" role="dialog" aria-label="Group offline payment">
        <div class="v-head">
          <div><div class="v-title">Offline Payment · Group Booking</div><div class="v-sub">{{ `${gView.date} · submitted by ${gView.submittedByName || '—'}` }}</div></div>
          <div class="v-status" v-if="canEdit"><OptionPicker class="fld-pick" :model-value="gView.status" :options="statusOptions(gView.status === 'Mixed' ? '' : gView.status)" label="Status" @update:modelValue="v => setStatus(gView, v)" /></div>
          <span class="tag" v-else :class="'st-' + (gView.status || '').toLowerCase()">{{ gView.status }}</span>
        </div>
        <p class="help" v-if="gView.status === 'Mixed'">The units have different statuses. Choosing a status sets it on every unit.</p>
        <div class="v-amount"><span>{{ `Total for ${gView.members.length} units` }}</span><b>{{ money(gView.amount) }}</b></div>
        <div class="g-units">
          <button type="button" class="g-unit" v-for="m in gView.members" :key="m.id" @click="$emit('open', m)">
            <span class="g-u-main"><b>{{ m.unitCode || '—' }}</b><small>{{ [m.bookingNo, m.propertyName].filter(Boolean).join(' · ') }}</small>
              <small v-if="viewParts(m).length">{{ viewParts(m).map(x => `${x.label.replace(' (kept apart from the rent)', '')} ${money(x.amount)}`).join(' · ') }}</small></span>
            <span class="g-u-side"><b>{{ money(m.amount) }}</b><span class="tag" :class="'st-' + (m.status || '').toLowerCase()">{{ m.status }}</span></span>
          </button>
        </div>
        <p class="help">Click a unit to see or edit its part of the payment.</p>
        <div class="v-grid">
          <div class="v-item"><span>Guest / tenant</span><b>{{ gView.guest || '—' }}</b></div>
          <div class="v-item"><span>Payment method</span><b>{{ gView.mode || '—' }}</b></div>
          <div class="v-item"><span>Bank reference</span><b>{{ gView.bankRef || '—' }}</b></div>
          <div class="v-item"><span>Documents</span><b><a v-if="gView.docsLink" :href="gView.docsLink" target="_blank" rel="noopener">Open link</a><template v-else>None</template></b></div>
          <div class="v-item v-purpose"><span>Purpose</span><b class="pre">{{ gView.purpose || '—' }}</b></div>
          <div class="v-item v-purpose"><span>Payment code</span><b>{{ gView.remarks || '—' }}</b></div>
          <ReceiptRow v-if="gView.status === 'Checked'" :rows="gView.members" :open-pdf="openPdf" />
        </div>
                  <!-- 25 Nov 2026 (Khairul): the payment slip, uploaded once for the whole group (filed under the first unit's record) -->
        <DriveFiles class="v-files" kind="offline-payments" :record-id="slipId(gView)" :label="nameOf(gView)" :readonly="!canEdit" :key="gView.id" @folder="l => gView.members.forEach(m => saveFolder(m, l))" />
        <div class="modal-foot"><button type="button" class="btn" @click="$emit('close')">Close</button></div>
      </div>
    </div>
  </template>
</template>

<script>
// 25 Nov 2026 (Khairul): a group booking's payment: one payment, the units inside it
import OptionPicker from '@/components/OptionPicker.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import { money } from '@/lib/utility-bills.js';
import shared from '@/components/offline/shared.js';
import ReceiptRow from './ReceiptRow.vue';

export default {
  components: { OptionPicker, DriveFiles, ReceiptRow },
  mixins: [shared],
  props: { gView: { type: Object, default: null }, openPdf: { type: Function, required: true } },
  emits: ['close', 'open', 'status', 'folder'],
  data() { return { viewBills: {} }; },
  methods: {
    // The record a group's slip is filed under: the form's id (groupPayId); older ones, the first unit the form saved
    slipId(g) { const m = g.members || []; return g.groupPayId || [...m].sort((a, b) => String(a.bookingNo || '').localeCompare(String(b.bookingNo || ''), undefined, { numeric: true }))[0]?.id || m[0]?.id; },
    setStatus(r, v) { this.$emit('status', r, v); },
    saveFolder(r, link) { if (link && link !== r.docsLink && this.canEdit) this.$emit('folder', r, link); }
  }
};
</script>

<style scoped>
.tag.st-edited { background: var(--blue-soft); color: var(--blue); }
.v-purpose { grid-column: 1 / -1; }
.v-purpose b { white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 600; line-height: 1.5; }
.tag { display: inline-block; padding: 0.125rem 0.625rem; border-radius: 6.1875rem; font-size: 0.75rem; font-weight: 500; background: var(--head); color: var(--muted); }
.tag.st-checked { background: var(--green-soft); color: var(--green); }
.tag.st-pending { background: var(--amber-soft); color: var(--amber); }
.tag.st-unknown { background: var(--chip); color: var(--text-2); }
.tag.st-rejected { background: var(--red-soft); color: var(--red); }
.tag.st-mixed { background: var(--chip); color: var(--text); }
.g-units { display: grid; gap: 0.375rem; margin-bottom: 0.375rem; }
.g-unit { display: flex; justify-content: space-between; gap: 0.75rem; align-items: center; text-align: left; padding: 0.5rem 0.75rem; border: 1px solid var(--border); border-radius: 0.5rem; background: var(--surface, #fff); font: inherit; cursor: pointer; }
.g-unit:hover { border-color: var(--accent); }
.g-u-main { display: grid; gap: 0.125rem; min-width: 0; }
.g-u-main small { color: var(--muted); font-size: 0.75rem; }
.g-u-side { display: grid; gap: 0.25rem; justify-items: end; }
.pre { white-space: pre-line; }
.v-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
.v-title { font-size: 1.125rem; font-weight: 600; }
.v-sub { font-size: 0.8125rem; color: var(--muted); margin-top: 0.125rem; }
.v-status { width: 9.375rem; flex: none; }
.v-head > div:first-child { flex: 1; min-width: 0; }
.v-amount { margin: 0.625rem 0; padding: 0.5rem 0.875rem; border-radius: 0.625rem; background: var(--accent-soft); display: flex; justify-content: space-between; align-items: baseline; }
.v-amount span { font-size: 0.8125rem; color: var(--muted); }
.v-amount b { font-size: 1.125rem; }
.v-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 1.25rem; }
.v-item { padding: 0.5rem 0; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
.v-item span { font-size: 0.75rem; color: var(--muted); font-weight: 500; text-transform: uppercase; letter-spacing: .03em; }
.v-item b { font-size: 0.9375rem; font-weight: 600; color: var(--text); overflow-wrap: anywhere; }
.v-files { margin-top: 0.875rem; }
@media (max-width: 640px) {
  .v-grid, .v-edit, .v-edit-grid { grid-template-columns: minmax(0, 1fr); }
}
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn), .fld-pick :deep(.op-input) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.modal { max-width: 57.5rem; width: min(57.5rem, 100%); }
.modal { padding: 1.125rem 1.5rem 0; }
.modal .modal-foot { padding: 0.75rem 0 1.125rem; margin-top: 0.5rem; }
/* 19 Nov 2026: :deep so the inputs and labels inside FormField / ComboInput match the pickers (44px, 14px labels) */
.modal :deep(.input) { min-height: 2.75rem; font-size: 0.9375rem; }
.modal :deep(.field label) { font-size: 0.875rem; margin-bottom: 0.25rem; }
/* 3 Dec 2026 (Khairul): New offline payment fits a 720p screen: two columns from 1024px (details and receipts on the right),
   and Cancel / Submit stay at the bottom of the screen while a long form scrolls */
/* 7 Dec 2026 (Khairul): Single booking and Personal back to one form with Purpose and Receipts at the bottom (two columns removed) */
@media (min-width: 1024px) {
  .modal-back:has(> .new-pay) { padding-top: 1rem; }
}
</style>
