<template>
  <template v-if="open">
    <div class="modal-back" @click.self="closeNew" v-esc="closeNew">
      <!-- 23 Nov 2026 (Khairul): back to the simple flat form; "Payment for" picks Rental or Utilities (one part per payment).
           Rental shows Amount (+ For month with a booking); Utilities shows the booking's bills to tick. Old combined payments still open. -->
      <form class="modal new-pay" role="dialog" aria-label="New offline payment" @submit.prevent="tab === 'group' ? submitGroup() : tab === 'owner' ? submitOwner() : tab === 'personal' ? submitPersonal() : submit()" novalidate @wheel.capture="noWheel">
        <div class="card-head np-top"><h2 style="margin:0">New offline payment</h2><button type="button" class="icon-btn" aria-label="Close" @click="closeNew">×</button></div>
        <!-- 25 Nov 2026 (Khairul): one tab per payment type. Group and Personal need Offline Payments Full; Owner (16 Dec 2026) is
             also for Operations (saved as Pending, rules Draft 1.62). -->
        <div class="np-tabs" role="tablist" aria-label="Payment type" v-if="payTypes.length > 1">
          <button type="button" role="tab" v-for="t in payTypes" :key="t.key" :aria-selected="String(tab === t.key)" :class="{ on: tab === t.key }" @click="pickType(t.key)">{{ t.label }}</button>
        </div>
        <div class="notice error" ref="newErr" v-show="formError">{{ formError }}</div>
        <div class="grid" v-if="tab === 'group'">
          <div class="op-sep wide op-sep-first"><span>Payment</span></div>
          <div class="field"><label class="req">Status</label>
            <OptionPicker class="fld-pick" v-model="f.status" :options="newStatusOptions.filter(o => o.value !== 'Unknown')" label="Status" /></div>
          <FormField label="Payment Date" req type="date" v-model="f.date" />
          <div class="field"><label class="req">Payment method</label>
            <OptionPicker class="fld-pick" v-model="f.mode" :options="MODES" label="Payment method" /></div>
          <FormField v-if="f.mode !== 'Cash'" label="Bank reference" v-model="f.bankRef" placeholder="Reference no. on the bank slip" />

          <div class="op-sep wide"><span>Group booking</span></div>
          <div class="field wide"><div class="lbl-row"><label class="req" for="opGroup">Group</label>
              <span class="link-line" v-if="f.groupId">{{ `Group ${groupNo(f.groupId)}` }} <button type="button" class="link-btn" @click="unlinkGroup">Change</button></span>
              <span class="link-line muted" v-else-if="bkNote">{{ bkNote }}</span></div>
            <ComboInput id="opGroup" v-model="f.groupSearch" :options="groupOptions" :max="80" placeholder="Search by group id, booking no., tenant or unit" empty-text="No group booking matches." @pick="pickGroup" /></div>
          <template v-if="f.groupId">
            <!-- 25 Nov 2026 (Khairul): Rental, Utilities and Charges, each with a "same for all units" switch -->
            <section class="gp-sec wide">
              <div class="gp-sec-head"><b>Rental</b><label class="gp-tgl"><span class="tgl"><input type="checkbox" role="switch" v-model="f.gSameRent" @change="groupPurpose()" aria-label="Same amount for all units"><span class="tgl-track"></span></span>Same amount for all units</label></div>
              <div class="gp-2">
                <div class="field"><label :class="{ req: groupSum('rent') > 0 }">For month</label>
                  <OptionPicker class="fld-pick" v-model="f.forMonth" :options="groupMonthOpts" label="For month" @change="groupPurpose()" /></div>
                <FormField v-if="f.gSameRent" label="Rental per unit (RM)" type="number" min="0" step="0.01" placeholder="0.00" v-model="f.gRent" @input="groupPurpose()" />
              </div>
              <div class="gp-list" v-if="!f.gSameRent">
                <div class="gp-line" v-for="r in f.groupRows" :key="'r' + r.id"><span><b>{{ r.unitCode }}</b><small>{{ [r.bookingNo, r.due > 0 ? `rent ${money(r.due)}` : ''].filter(Boolean).join(' · ') }}</small></span>
                  <input class="input gp-amt" type="number" min="0" step="0.01" placeholder="0.00" v-model="r.amount" :aria-label="`Rental for ${r.unitCode}`" @input="groupPurpose()"></div>
              </div>
              <button type="button" class="link-btn gp-link" @click="fillGroupRent">{{ f.gSameRent ? "Use the first unit's rent" : "Fill each unit's rent" }}</button>
            </section>

            <section class="gp-sec wide">
              <div class="gp-sec-head"><b>Utilities</b><label class="gp-tgl"><span class="tgl"><input type="checkbox" role="switch" v-model="f.gSameBills" @change="groupPurpose()" aria-label="Same bill dates for all units"><span class="tgl-track"></span></span>Same bill dates for all units</label></div>
              <p class="help" v-if="f.groupRows.some(r => r.bills === undefined)">Loading the utility bills…</p>
              <template v-else-if="f.gSameBills">
                <p class="help" v-if="!groupPeriods.length">No unpaid utility bills on these bookings.</p>
                <label class="gp-tick" v-for="pd in groupPeriods" :key="pd.key">
                  <input type="checkbox" :checked="!!f.gPeriods[pd.key]" @change="f.gPeriods = { ...f.gPeriods, [pd.key]: $event.target.checked }; groupPurpose()">
                  <span><b>{{ pd.key }}</b><small>{{ `${pd.units} of ${f.groupRows.length} units · ${money(pd.total)} unpaid` }}</small></span></label>
              </template>
              <div class="gp-list" v-else>
                <div class="gp-unit" v-for="r in f.groupRows" :key="'u' + r.id"><div class="gp-unit-head"><b>{{ r.unitCode }}</b><small>{{ r.bookingNo }}</small></div>
                  <p class="help" v-if="r.bills === null">The bills can't be read.</p>
                  <p class="help" v-else-if="!r.bills.length">No unpaid bills.</p>
                  <label class="gp-tick" v-for="bl in r.bills || []" :key="bl.id">
                    <input type="checkbox" :checked="!!r.ticks[bl.id]" @change="r.ticks = { ...r.ticks, [bl.id]: $event.target.checked }; groupPurpose()">
                    <span><b>{{ datesText(bl) }}</b><small>{{ `${money(bl.left)} unpaid` }}</small></span></label>
                </div>
              </div>
              <!-- 25 Nov 2026 (Khairul): a bill not in the PMS yet: made here on each unit's booking and paid by this payment -->
              <div class="gp-new" v-if="!f.groupRows.some(r => r.bills === undefined)">
                <label class="gp-tick"><input type="checkbox" v-model="f.gNew.on" @change="groupPurpose()">
                  <span><b>Add a new bill and pay it</b><small>For a bill not in the PMS yet. It is saved on each unit's booking and paid by this payment.</small></span></label>
                <template v-if="f.gNew.on">
                  <!-- 25 Nov 2026 (Khairul): same layout as the single payment's new bill: Electricity / Water / Sewerage, each with its own dates and amount, plus a bill photo -->
                  <template v-for="r in f.groupRows" :key="'n' + r.id">
                    <div class="up-add" v-if="r.nb.on">
                      <div class="up-add-head"><b>{{ `New bill · ${r.unitCode}` }} <small class="muted">{{ r.bookingNo }}</small></b><button type="button" class="link-btn" @click="r.nb.on = false; groupPurpose()">Remove</button></div>
                      <p class="help" v-if="nbFollows(r)" style="margin:0 0 6px">{{ `Dates follow ${nbLead.unitCode} (Same bill dates for all units is on).` }}</p>
                      <div class="up-line" v-for="k in KINDS" :key="k.key">
                        <span class="up-kind">{{ k.label }}</span>
                        <DateInput :modelValue="nbDate(r, k.key + 'From')" @update:modelValue="r.nb[k.key + 'From'] = $event; groupPurpose()" :disabled="nbFollows(r)" :aria-label="`${k.label} from, ${r.unitCode}`" />
                        <DateInput :modelValue="nbDate(r, k.key + 'To')" @update:modelValue="r.nb[k.key + 'To'] = $event; groupPurpose()" :disabled="nbFollows(r)" :aria-label="`${k.label} to, ${r.unitCode}`" />
                        <input class="input up-amt" type="number" min="0" step="0.01" placeholder="0.00" v-model="r.nb[k.key]" :aria-label="`${k.label} amount (RM), ${r.unitCode}`" @input="groupPurpose()">
                      </div>
                      <div class="field"><label>Bill photo <span class="muted">(optional, goes to the bill's Drive folder, not the payment receipts)</span></label>
                        <DriveFiles :key="r.nb.id" kind="utility-bills" :record-id="r.nb.id" :list-on-load="false" :label="[r.bookingNo, r.unitCode].filter(Boolean).join(' ')" @folder="l => r.nb.driveFolder = l" /></div>
                    </div>
                    <button type="button" class="link-btn up-addbtn" v-else @click="r.nb.on = true; groupPurpose()">{{ `+ Add bill for ${r.unitCode}` }}</button>
                  </template>
                  <p class="help" style="margin:0">Leave a unit's amounts empty, or press Remove, if it has no new bill.</p>
                </template>
              </div>
            </section>

            <section class="gp-sec wide">
              <div class="gp-sec-head"><b>Charges</b><span class="muted gp-sub">kept apart from the rent</span><label class="gp-tgl"><span class="tgl"><input type="checkbox" role="switch" v-model="f.gSameCharge" @change="groupPurpose()" aria-label="Same charge for all units"><span class="tgl-track"></span></span>Same charge for all units</label></div>
              <div class="gp-2" v-if="f.gSameCharge">
                <FormField label="Charge per unit (RM)" type="number" min="0" step="0.01" placeholder="0.00" v-model="f.gCharge" @input="groupPurpose()" />
                <FormField label="What for" :req="+f.gCharge > 0" v-model="f.groupChargeNote" placeholder="e.g. Cleaning fee, key replacement" @input="groupPurpose()" />
              </div>
              <div class="gp-list" v-else>
                <div class="gp-line gp-line3" v-for="r in f.groupRows" :key="'c' + r.id"><span><b>{{ r.unitCode }}</b><small>{{ r.bookingNo }}</small></span>
                  <input class="input gp-amt" type="number" min="0" step="0.01" placeholder="0.00" v-model="r.charges" :aria-label="`Charge for ${r.unitCode}`" @input="groupPurpose()">
                  <input class="input" v-model="r.chargeNote" maxlength="1000" placeholder="What for" :aria-label="`What the charge for ${r.unitCode} is for`" @input="groupPurpose()"></div>
              </div>
            </section>

            <!-- the summary: what each unit's payment line will hold -->
            <div class="wide gp-table">
              <div class="gp-row gp-head"><span>Unit</span><span class="r">Rental</span><span class="r">Utilities</span><span class="r">Charges</span><span class="r">Total</span></div>
              <div class="gp-row" v-for="r in f.groupRows" :key="r.id">
                <span><b>{{ r.unitCode }}</b><small>{{ [r.bookingNo, r.stay === 'Awaiting payment' ? 'Awaiting payment' : ''].filter(Boolean).join(' · ') }}</small></span>
                <span class="r">{{ money(rentOf(r)) }}</span><span class="r">{{ money(utilOf(r)) }}</span><span class="r">{{ money(chargeOf(r)) }}</span><span class="r"><b>{{ money(rowTotal(r)) }}</b></span>
              </div>
              <div class="gp-row gp-foot"><span>{{ `Total for ${f.groupRows.length} units` }}</span><span class="r">{{ money(groupSum('rent')) }}</span><span class="r">{{ money(groupSum('util')) }}</span><span class="r">{{ money(groupSum('charge')) }}</span><span class="r gp-all">{{ money(groupTotal) }}</span></div>
            </div>
            <p class="help wide" style="margin:0">Each unit's booking gets its own payment line (units with nothing are skipped). Ticked bills are paid in full. The receipt, method, date and reference are shared.</p>
          </template>

          <div class="op-sep wide"><span>Details</span></div>
          <div class="field wide"><label class="req">Purpose</label><textarea class="input purpose-box purpose-new gp-purpose" rows="4" maxlength="1000" v-model="f.purpose" placeholder="e.g. Rental for November, 3 units"></textarea></div>
          <div class="field wide"><label class="req">Receipts / documents</label><DriveFiles kind="offline-payments" :record-id="newId" :label="[f.date, groupNo(f.groupId), f.guest].filter(Boolean).join(' ')" :list-on-load="false" @folder="l => f.docsLink = l" /></div>
          <div class="field wide" v-if="f.status === 'Checked'"><label class="req">Payment code</label><input class="input" v-model="f.remarks"></div>
        </div>
        <div class="grid" v-else-if="tab === 'owner'">
          <div class="op-sep wide op-sep-first"><span>Payment</span></div>
          <div class="field"><label class="req">Status</label>
            <OptionPicker class="fld-pick" v-model="f.status" :options="newStatusOptions.filter(o => o.value !== 'Unknown')" label="Status" /></div>
          <FormField label="Payment Date" req type="date" v-model="f.date" />
          <div class="field"><label class="req">Payment method</label>
            <OptionPicker class="fld-pick" v-model="f.mode" :options="MODES" label="Payment method" /></div>
          <FormField v-if="f.mode !== 'Cash'" label="Bank reference" v-model="f.bankRef" placeholder="Reference no. on the bank slip" />
          <div class="field" v-if="templates.length"><label>Receipt template</label>
            <OptionPicker class="fld-pick" v-model="f.receiptTemplate" :options="templateOptions(f.receiptTemplate)" label="Receipt template" /></div>

          <div class="op-sep wide"><span>Owner</span></div>
          <div class="field wide"><div class="lbl-row"><label class="req" for="opOwner">Owner</label><span class="link-line muted" v-if="ownerNote">{{ ownerNote }}</span></div>
            <ComboInput id="opOwner" :model-value="f.ownerName" :options="ownerOptions" :max="120" placeholder="Search owners by name" empty-text="No owner matches." @update:model-value="typeOwner" @pick="pickOwner" /></div>
          <div class="field wide"><label class="req">Property</label>
            <PropertyPicker block class="fld-pick" v-model="f.oPropertyId" :properties="properties" :before="[{ value: '', label: 'Choose property' }]" @change="f.oUnits = []" /></div>
          <div class="field wide" v-if="f.ownerId && f.oPropertyId"><label>Units <span class="muted">(optional, tick one or more)</span></label>
            <div class="ow-units" v-if="ownerUnitCodes.length">
              <label v-for="u in ownerUnitCodes" :key="u" :class="{ on: f.oUnits.includes(u) }"><input type="checkbox" :value="u" v-model="f.oUnits">{{ u }}</label>
            </div>
            <p class="help" style="margin:0" v-else>This owner has no units in this property yet.</p></div>

          <div class="op-sep wide"><span>Amount</span></div>
          <OwnerCharges class="wide" :form="f" :setup="setupFor(f.receiptTemplate)" :owner-id="f.ownerId" />

          <div class="op-sep wide"><span>Details</span></div>
          <div class="field wide"><label class="req">Receipts / documents</label><DriveFiles kind="offline-payments" :record-id="newId" :label="[f.date, 'Owner', f.ownerName].filter(Boolean).join(' ')" :list-on-load="false" @folder="l => f.docsLink = l" /></div>
          <div class="field wide" v-if="f.status === 'Checked'"><label class="req">Payment code</label><input class="input" v-model="f.remarks"></div>
        </div>
        <div class="grid" v-else-if="tab === 'personal'">
          <div class="op-sep wide op-sep-first"><span>Payment</span></div>
          <div class="field"><label class="req">Status</label>
            <OptionPicker class="fld-pick" v-model="f.status" :options="newStatusOptions.filter(o => o.value !== 'Unknown')" label="Status" /></div>
          <FormField label="Payment Date" req type="date" v-model="f.date" />
          <div class="field"><label class="req">Payment method</label>
            <OptionPicker class="fld-pick" v-model="f.mode" :options="MODES" label="Payment method" /></div>
          <FormField v-if="f.mode !== 'Cash'" label="Bank reference" v-model="f.bankRef" placeholder="Reference no. on the bank slip" />

          <div class="op-sep wide"><span>Personal</span></div>
          <FormField label="Name" req v-model="f.guest" placeholder="Who paid" />
          <div class="field"><label>Property <span class="muted">(optional)</span></label>
            <PropertyPicker block class="fld-pick" v-model="f.propertyId" :properties="properties" :before="[{ value: '', label: 'None' }, { value: HQ, label: 'HQ' }]" /></div>

          <div class="op-sep wide"><span>Amount</span></div>
          <FormField label="Amount (RM) (optional)" type="number" min="0" step="0.01" v-model="f.amount" placeholder="0.00" />

          <div class="op-sep wide"><span>Details</span></div>
          <div class="field wide"><label class="req">Purpose</label><textarea class="input purpose-box purpose-new" rows="3" maxlength="1000" v-model="f.purpose" placeholder="What this payment is for"></textarea></div>
          <div class="field wide"><label class="req">Receipts / documents</label><DriveFiles kind="offline-payments" :record-id="newId" :label="[f.date, 'Personal', f.guest].filter(Boolean).join(' ')" :list-on-load="false" @folder="l => f.docsLink = l" /></div>
          <div class="field wide" v-if="f.status === 'Checked'"><label class="req">Payment code</label><input class="input" v-model="f.remarks"></div>
        </div>
        <div class="grid" v-else>
          <!-- 23 Nov 2026 (Khairul): light separators: Payment, Booking, Amount, Details -->
          <div class="op-sep wide op-sep-first"><span>Payment</span></div>
          <div class="field"><label class="req">Status <span class="muted">(Unknown = no receipt)</span></label>
            <OptionPicker class="fld-pick" v-model="f.status" :options="newStatusOptions" label="Status" /></div>
          <FormField label="Payment Date" req type="date" v-model="f.date" />
          <p class="help wide" v-if="f.status === 'Unknown'">Unknown only needs the date and amount. Operations can fill in the rest later.</p>
          <FormField v-if="f.status === 'Unknown'" label="Amount (RM)" req type="number" min="0" step="0.01" v-model="f.amount" placeholder="0.00" />
          <template v-if="f.status !== 'Unknown'">
            <div class="field"><label class="req">Payment method</label>
              <OptionPicker class="fld-pick" v-model="f.mode" :options="MODES" label="Payment method" /></div>
            <!-- 23 Nov 2026 (Khairul): no bank reference for Cash -->
            <FormField v-if="f.mode !== 'Cash'" label="Bank reference" v-model="f.bankRef" placeholder="Reference no. on the bank slip" />

            <div class="op-sep wide"><span>Booking</span></div>
            <!-- 19 Nov 2026 (Khairul): pick a booking (fills property, unit, name and links the payment to it), or type any name -->
            <div class="field wide"><div class="lbl-row"><label class="req" for="opGuest">Guest / tenant name</label>
                <span class="link-line" v-if="f.bookingId">{{ `Booking ${f.bookingNo}` }} <button type="button" class="link-btn" @click="unlinkBooking">Unlink</button></span>
                <span class="link-line muted" v-else-if="bkNote">{{ bkNote }}</span></div>
              <ComboInput id="opGuest" v-model="f.guest" :options="bookingOptions" :max="80" placeholder="Search bookings or type the name" empty-text="No booking matches. What you typed is kept as it is." @pick="pickBooking" /></div>
            <div class="field"><label class="req">Property</label>
              <PropertyPicker block class="fld-pick" v-model="f.propertyId" :properties="properties" :before="[{ value: '', label: 'Choose property' }]" @change="changeProperty" /></div>
            <div class="field"><label class="req">Unit</label>
              <OptionPicker class="fld-pick" v-model="f.unitCode" :disabled="!f.propertyId" :options="[{ value: '', label: 'Choose unit' }, ...units.map(x => ({ value: x.unitCode, label: x.unitCode }))]" label="Unit" searchable /></div>

            <div class="op-sep wide"><span>Amount</span></div>
            <!-- 24 Nov 2026 (Khairul): one or more payment lines ("+ Add another payment type"): Rental (one line per month),
                 Utilities (one line, the booking's bills) and Charges (kept apart from the rent). One receipt and status for all. -->
            <PaymentLines class="wide" :lines="f.lines" :u="f.u" :booked="!!f.bookingId" :month-opts="monthOptions(f.bookingMonths, f.monthNotes)" :can-edit="canEdit"
              :label="`${f.unitCode || ''} ${f.bookingNo || ''} utility`.trim()" />

            <div class="op-sep wide"><span>Details</span></div>
            <div class="field wide"><label class="req">Purpose</label><textarea class="input purpose-box purpose-new" rows="3" maxlength="1000" v-model="f.purpose" placeholder="e.g. Rental, security deposit. Long notes are fine, e.g. Deposit = RM2000, Rental = RM2200, Total = RM4200; (-) Payroll = RM3050; Balance = RM950"></textarea></div>
            <div class="field wide"><label class="req">Receipts / documents</label><DriveFiles kind="offline-payments" :record-id="newId" :label="nameOf(f)" :list-on-load="false" @folder="l => f.docsLink = l" /></div>
            <!-- 19 Nov 2026: Payment code is filled when checking, so it shows only once the status is Checked -->
            <div class="field wide" v-if="f.status === 'Checked'"><label class="req">Payment code</label><input class="input" v-model="f.remarks"></div>
          </template>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="closeNew">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Submit' }}</button>
        </div>
      </form>
    </div>
  </template>
</template>

<script>
// New offline payment: Single booking, Group booking, Owner and Personal. The list page keeps this mounted and calls openForm().
import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { loadOwners, jointName } from '@/lib/portfolio-data.js';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { stateFor } from '@/lib/states.js';
import { can } from '@/lib/access.js';
import { toast } from '@/lib/toast.js';
import { askConfirm } from '@/lib/confirm.js';
import { isUpdating } from '@/lib/drafts.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import { loadProperties, loadUnits, audit, friendlyError } from '@/lib/finance-data.js';
import { monthName } from '@/lib/format.js';
import ComboInput from '@/components/ComboInput.vue';
import { payCounts, rentalParts } from '@/lib/booking-pay.js';
import PaymentLines from '@/components/PaymentLines.vue';
import { leaseMonths, leaseSlot, leaseSpan, leaseKey } from '@/lib/booking-invoice.js';   // 24 Nov 2026: lease months
import { guestNames } from '@/lib/booking-search.js';
import { spread, KINDS, linesText } from '@/lib/utility-bills.js';
import { r2, money, loadBills, blankUtil, utilAlloc, utilPool, addLines, addTotal, linesProblem, newBill, linkBills, purposeText, datesText, oldestFirst, newPayLine } from '@/lib/utility-bills.js';
import { withState } from '@/lib/states.js';
import DateInput from '@/components/DateInput.vue';
import OwnerCharges from '@/components/receipts/OwnerCharges.vue';
import { chargeTotals, newCharge } from '@/lib/owner-charges.js';
import { methodOptions } from '@/lib/pay-methods.js';
import shared from '@/components/offline/shared.js';

const today = () => new Date().toISOString().slice(0, 10);
// Every month from one date's month to another's (YYYY-MM), at most 60
const monthsBetween = (a, b) => {
  if (!/^\d{4}-\d{2}/.test(a || '')) return [];
  const out = [], last = /^\d{4}-\d{2}/.test(b || '') ? b.slice(0, 7) : a.slice(0, 7);
  let [y, m] = a.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < 60; i++) { const k = `${y}-${String(m).padStart(2, '0')}`; if (k > last) break; out.push(k); if (++m > 12) { m = 1; y++; } }
  return out;
};
// 23 Nov 2026: rental (Rental tab), u (Utilities tab, lib/utility-bills.js blankUtil); amount is only typed for Unknown payments
// 1 Dec 2026 (Khairul): Personal payments at HQ: the picker's value; saved as propertyId '' and propertyName 'HQ' (not a property)
const HQ = 'hq-office';
const PAY_TYPES = [{ key: 'single', label: 'Single booking' }, { key: 'group', label: 'Group booking' }, { key: 'owner', label: 'Owner' }, { key: 'personal', label: 'Personal' }];
const blank = () => ({ renoId: '', renoCost: '', renoBilled: 0, items: [newCharge()], sstOn: false, receiptTemplate: '', ownerId: '', ownerName: '', oPropertyId: '', oUnits: [], gNew: { on: false }, gSameRent: true, gRent: '', gSameBills: true, gPeriods: {}, gSameCharge: true, gCharge: '', groupChargeNote: '', groupId: '', groupSearch: '', groupRows: [], groupMonths: [], groupLabels: {}, groupAuto: '', date: today(), amount: '', lines: [newPayLine()], u: blankUtil(), lastAuto: '', propertyId: '', unitCode: '', guest: '', purpose: '', mode: '', bankRef: '', docsLink: '', status: 'Pending', remarks: '', bookingId: '', bookingNo: '', forMonth: '', bookingMonths: [], monthNotes: {}, monthLabels: {} });

export default {
  components: { FormField, OptionPicker, PropertyPicker, DriveFiles, ComboInput, PaymentLines, DateInput, OwnerCharges },
  mixins: [shared],
  props: { methods: { type: Array, required: true } },
  emits: ['done', 'receipt', 'reload'],
  data() { return { open: false, tab: 'single', newId: '', f: blank(), fSnap: '', bkNote: '', activeBookings: [], names: guestNames, properties: [], units: [], owners: [], ownerUnitDocs: [], ownerNote: '', templates: [], defaultTpl: null, busy: false, formError: '', HQ, KINDS }; },
  watch: {
    'f.ownerId'(id) { this.loadOwnerUnits(id); },
    // 23 Nov 2026: the purpose fills itself from the Rental and Utilities tabs until it is typed over
    autoPurpose(v) { const f = this.f; if (!f.bookingId) return; if (!f.purpose.trim() || f.purpose === f.lastAuto) f.purpose = v; f.lastAuto = v; }
  },
  computed: {
    // 25 Nov 2026 (Khairul): group bookings (several units booked together, offlineBookings.groupId), one row per group
    groupOptions() {
      const by = {};
      this.activeBookings.filter(b => b.groupId).forEach(b => { (by[b.groupId] ||= []).push(b); });
      return Object.entries(by).map(([gid, list]) => {
        const l = [...list].sort((a, b) => String(a.bookingNo || '').localeCompare(String(b.bookingNo || ''))), b0 = l[0], live = l.filter(x => x.stay !== 'Cancelled');
        return { key: gid, value: this.names[b0.id] || b0.bookingNo || gid, dim: !live.length,
          hint: [`Group ${this.groupNo(gid)}`, l.map(x => x.bookingNo || x.id).join(', '), l.map(x => x.unitCode || x.unitId).join(', '), b0.propertyName, `${b0.arrival} to ${b0.departure}`, `${live.length} unit${live.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ') };
      });
    },
    // Which types this person can add. Without Full: a booking's utility bills, and (Operations) an owner's payment.
    payTypes() {
      if (this.canEdit) return PAY_TYPES;
      return PAY_TYPES.filter(t => (t.key === 'single' && this.canPayUtil) || (t.key === 'owner' && this.canAddOwner));
    },
    ownerOptions() {
      return this.owners.map(o => ({ key: o.id, value: jointName(o.private?.fullName || o.name || '', o.private?.coOwners), hint: o.code || '' })).filter(o => o.value);
    },
    ownerUnitCodes() { return this.ownerUnitDocs.filter(u => u.propertyId === this.f.oPropertyId).map(u => u.unitCode).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); },
    nbLead() { return (this.f.groupRows || []).find(r => r.nb && r.nb.on) || null; },
    groupTotal() { return r2(this.groupSum('rent') + this.groupSum('util') + this.groupSum('charge')); },
    // Same bill dates for all units: the unpaid bills grouped by their dates ("29/09–29/10"), ticked once for every unit
    groupPeriods() {
      const by = {};
      (this.f.groupRows || []).forEach(r => (r.bills || []).forEach(b => { const k = datesText(b), p = by[k] ||= { key: k, units: new Set(), total: 0, from: '' };
        p.units.add(r.id); p.total = r2(p.total + b.left); const fr = (b.lines || []).map(l => l.from).filter(Boolean).sort()[0] || ''; if (!p.from || fr < p.from) p.from = fr; }));
      return Object.values(by).map(p => ({ ...p, units: p.units.size })).sort((a, b) => a.from.localeCompare(b.from));
    },
    groupMonthOpts() {
      const f = this.f, list = f.groupMonths || [];
      return [{ value: '', label: 'Choose month' }, ...list.map(m => ({ value: m, label: f.groupLabels[m] || monthName(m) }))];
    },
    newStatusOptions() { return this.canEdit ? this.statusOptions('').filter(o => o.value !== 'Rejected') : [{ value: 'Pending', label: 'Pending' }]; },
    // 24 Nov 2026 (Khairul): the purpose lists every line (Rental per month, Utilities bills, Charges with what for)
    autoPurpose() {
      const f = this.f, ut = !!f.bookingId && f.lines.some(x => x.type === 'utilities'), pool = utilPool(f.u), alloc = ut ? utilAlloc(f.u) : [];
      return purposeText({ rentals: f.lines.filter(x => x.type === 'rental').map(x => ({ amount: x.amount, forMonth: x.forMonth })), utilities: ut ? f.u.amount : 0,
        bills: alloc.map(a => pool.find(b => b.id === a.billId)).filter(Boolean), charges: f.lines.filter(x => x.type === 'charges').map(x => ({ amount: x.amount, note: String(x.note || '').trim() })) }, monthName);
    },
    MODES() { return methodOptions(this.methods, this.f?.mode); }
  },
  mounted() { window.addEventListener('beforeunload', this.warnLeave); },
  unmounted() { window.removeEventListener('beforeunload', this.warnLeave); },
  methods: {
    // What the new payment form holds, to tell if anything was typed since it opened
    snapOf(f) {
      return JSON.stringify([f.items, f.sstOn, f.renoId === 'new' ? f.renoCost : '', f.ownerName, f.oPropertyId, f.oUnits, f.groupId, f.gNew, (f.groupRows || []).map(r => [r.amount, r.ticks, r.charges, r.chargeNote, r.nb]), f.gRent, f.gCharge, f.gPeriods, f.gSameRent, f.gSameBills, f.gSameCharge, f.groupChargeNote, f.date, f.amount, f.status, f.mode, f.bankRef, f.guest, f.propertyId, f.unitCode, f.purpose, f.docsLink, f.remarks, f.bookingId,
        (f.lines || []).map(x => [x.type, x.amount, x.forMonth, x.note]), r2(f.u?.amount), Object.keys(f.u?.ticks || {}).filter(k => f.u.ticks[k]).sort(), !!f.u?.add?.on]);
    },
    newDirty() { return this.open && !!this.fSnap && this.snapOf(this.f) !== this.fSnap; },
    warnLeave(e) { if (this.newDirty() && !isUpdating()) { e.preventDefault(); e.returnValue = ''; } },   // 4 Dec 2026: not while the PMS updates (the form comes back, lib/drafts.js)
    // Cancel, ×, Esc or a click outside: ask first when something was entered
    async closeNew() {
      if (this.busy) return;
      if (this.newDirty() && !await askConfirm({ title: 'Leave this payment?', message: "What you've entered will be lost. Files already uploaded stay in Google Drive.", confirmText: 'Leave', danger: true })) return;
      this.open = false;
    },
    // opts (23 Nov 2026): { bookingId, billId } from a bill's "Record payment" on the booking: opens on Utilities with that bill ticked
    async openForm(opts = {}) {
      this.tab = 'single'; this.f = blank(); if (!this.canEdit) this.f.lines = [newPayLine('utilities')]; this.newId = doc(collection(db, 'offlinePayments')).id; this.units = []; this.formError = ''; this.open = true;
      if (!this.canEdit && !this.canPayUtil) this.tab = 'owner';
      this.fSnap = this.snapOf(this.f);
      if (this.tab === 'owner') { this.loadOwnerList(); this.loadReceiptTemplates(); }
      const list = this.loadActiveBookings();
      if (!this.properties.length) { try { this.properties = await loadProperties(); } catch { this.formError = 'Could not load the property list.'; } }
      if (!opts.bookingId) return;
      await list;
      const b = this.activeBookings.find(x => x.id === opts.bookingId);
      if (!b) { this.formError = 'That booking was not found in your bookings.'; return; }
      await this.pickBooking({ key: b.id }, { billId: opts.billId, quiet: true });
      this.f.lines = [newPayLine('utilities')];
      for (let i = 0; i < 50 && this.f.u.bills === null; i++) await new Promise(r => setTimeout(r, 100));   // the bill ticks itself once loaded
      this.fSnap = this.snapOf(this.f);   // opened from a bill on the booking: what is filled in for them is not "typed"
    },
    pickType(t) {
      this.tab = t; this.formError = '';
      if (t !== 'single' && this.f.status === 'Unknown') this.f.status = 'Pending';
      if (t === 'owner') { this.loadOwnerList(); this.loadReceiptTemplates(); }
    },
    async loadOwnerList() {
      if (this.owners.length) return;
      this.ownerNote = 'Loading owners…';
      try { this.owners = await loadOwners(true, true); this.ownerNote = ''; }
      catch { this.ownerNote = 'Owners could not be loaded.'; }
    },
    // A name has to be picked from the list: typing again lets go of the owner
    typeOwner(v) { this.f.ownerName = v; this.f.ownerId = ''; this.f.oUnits = []; },
    pickOwner(o) { this.f.ownerName = o.value; this.f.ownerId = o.key; },
    async loadOwnerUnits(id) {
      this.ownerUnitDocs = [];
      if (!id) return;
      try {
        const snap = await getDocs(query(collection(db, 'units'), where('ownerId', '==', id)));
        if (id !== this.f.ownerId) return;
        this.ownerUnitDocs = snap.docs.map(d => d.data()).filter(u => u.active !== false);
        // Their property is filled in when there is only one to choose
        const own = [...new Set(this.ownerUnitDocs.map(u => u.propertyId))].filter(pid => this.properties.some(p => p.id === pid));
        if (!this.f.oPropertyId && own.length === 1) this.f.oPropertyId = own[0];
      } catch (e) { console.warn('Owner units not loaded:', e); }
    },
    async submitOwner() {
      if (this.f.mode === 'Cash') this.f.bankRef = '';
      if (!this.canEdit) this.f.status = 'Pending';
      const f = this.f, me = useSession(), c = chargeTotals(f.items, f.sstOn, this.setupFor(f.receiptTemplate), f.renoCost), amount = c.total, sst = c.sst, purpose = c.purpose;
      this.formError = !f.date ? 'Choose the payment date.' : !f.mode ? 'Choose the payment method.'
        : !f.ownerId ? 'Choose the owner from the list.' : !f.oPropertyId ? 'Choose the property.'
        : c.error ? c.error
        : (f.status === 'Checked' && !String(f.remarks || '').trim()) ? 'Enter the payment code (needed for a Checked payment).'
        
        : !f.docsLink.trim() ? 'Upload the receipt.'
        : !/^https?:\/\//i.test(f.docsLink.trim()) ? 'The documents link should start with https://' : '';
      if (this.formError) return this.showError('newErr');
      if (!(await this.okOverCost(f, c))) return;
      this.busy = true;
      try {
        const pid = f.oPropertyId, prop = this.properties.find(p => p.id === pid), ref = doc(db, 'offlinePayments', this.newId), batch = writeBatch(db);
        const unitCode = this.ownerUnitCodes.filter(u => f.oUnits.includes(u)).join(', '), name = f.ownerName.trim(), st = await stateFor(pid);
        const reno = await this.keepRenovation(f, c, { ownerId: f.ownerId, ownerName: name, propertyId: pid, propertyName: prop?.name || '', unitCode });
        batch.set(ref, { ...(st ? { state: st } : {}), ...reno, items: c.items, kind: 'owner', ownerId: f.ownerId, date: f.date, amount, propertyId: pid, propertyName: prop?.name || '', unitCode,
          guest: name, purpose, mode: f.mode, bankRef: f.bankRef.trim(), docsLink: f.docsLink.trim(), remarks: f.status === 'Checked' ? f.remarks.trim() : '',
          status: f.status, verifiedByName: f.status === 'Pending' ? '' : me.name, verifiedDate: f.status === 'Pending' ? '' : today(), createdAt: serverTimestamp(), createdBy: me.user.uid, submittedByName: me.name,
          ...(f.receiptTemplate ? { receiptTemplate: f.receiptTemplate } : {}), ...(sst ? { sst, sstRate: c.rate } : {}) });
        audit(batch, me, { action: 'offlinePayment.create', entity: `offlinePayments/${ref.id}`, propertyId: pid, changes: [['kind', 'owner'], ['renovationId', reno.renovationId || ''], ['sst', sst || ''], ['receiptTemplate', f.receiptTemplate ? this.templateName(f.receiptTemplate) : ''], ['amount', amount], ['date', f.date], ['propertyName', prop?.name || ''], ['unitCode', unitCode], ['guest', name], ['purpose', purpose], ['bankRef', f.bankRef.trim()], ['status', f.status]]
          .filter(([, v]) => v !== '').map(([field, v]) => ({ field, old: null, new: v })) });
        await batch.commit();
        this.open = false; toast('Changes saved'); this.$emit('done', 'Owner payment submitted as ' + f.status + '.');
        if (f.status === 'Checked') this.$emit('receipt', [ref.id]);
        if (f.status === 'Pending') this.tellNew({ id: ref.id, amount, guest: name, unitCode, date: f.date, propertyId: pid, propertyName: prop?.name || '' }, me.name);
        this.$emit('reload');
      } catch (e) { this.formError = e.code === 'permission-denied' ? 'Firestore refused this. The latest security rules (Draft 1.82) need to be published first.' : friendlyError(e, 'save the payment'); this.showError('newErr'); }
      this.busy = false;
    },
    unpaidCount(u) { return (u.bills || []).filter(b => b.status !== 'paid').length; },
    utilTabText(f) {
      if (r2(f.u.amount) > 0 && f.bookingId) return money(f.u.amount);
      const n = (f.u.bills || []).filter(b => b.status !== 'paid').length;
      return n ? `${n} unpaid bill${n === 1 ? '' : 's'}` : '–';
    },
    async pickBooking(o, { billId = '', quiet = false } = {}) {
      const b = this.activeBookings.find(x => x.id === o.key), f = this.f; if (!b) return;
      if (b.stay === 'Cancelled' && !quiet && !await askConfirm({ title: 'This booking is cancelled', message: `${b.bookingNo || b.id} was cancelled${b.cancelledReason ? ` (${b.cancelledReason})` : ''}. Link this payment to it anyway?`, confirmText: 'Use this booking' })) { f.guest = ''; return; }
      // 23 Nov 2026 (Khairul): picking another booking keeps the Rental amount, For month (when the new stay has it) and the
      // Utilities amount / new bill typed so far; only the ticked bills go (they belong to the other booking)
      f.bookingId = b.id; f.bookingNo = b.bookingNo || b.id;
      // 24 Nov 2026 (Khairul): a lease offers its lease months (from the check-in, the same as the invoice and the booking's
      // Payments tab: a Monthly Lease in whole months), saved as the month each starts in; a short stay its calendar months
      const lease = b.longTerm ? leaseMonths(b, Number(b.monthlyRent) || 0) : [];
      // 1 Dec 2026: two lease months can start in one calendar month (1 Dec - 31 Dec, then 31 Dec - 30 Jan). Each now has its
      // own key (leaseKey: 'YYYY-MM' for the first, its start date 'YYYY-MM-DD' for a later one), so both show and can be picked.
      const keys = lease.map((_, i) => leaseKey(lease, i));
      f.bookingMonths = lease.length ? keys : monthsBetween(b.arrival, b.departure); f.monthNotes = {};
      f.monthLabels = Object.fromEntries(lease.map((x, i) => [keys[i], `${x.label} · ${leaseSpan(x)}`]));
      f.lines.forEach(x => { if (x.forMonth && !f.bookingMonths.includes(x.forMonth)) x.forMonth = ''; });
      f.u = this.keepUtil(f.u); this.loadBookingBills(b, f.u, billId);
      this.dropPaidMonths(b);
      f.guest = this.names[b.id] || f.guest || b.bookingNo || '';
      // 23 Nov 2026 (Khairul): the Rental amount is no longer filled from the booking; staff type what the bank slip shows
      if (f.propertyId !== b.propertyId) {
        f.propertyId = b.propertyId || ''; this.units = [];
        try { this.units = f.propertyId ? await loadUnits(f.propertyId) : []; } catch { this.formError = 'Could not load the units.'; }
      }
      f.unitCode = b.unitCode || b.unitId || '';
      if (f.unitCode && !this.units.some(u => u.unitCode === f.unitCode)) this.units = [...this.units, { unitCode: f.unitCode }];
    },
    // ---------- Group booking tab (25 Nov 2026, Khairul) ----------
    groupNo(gid) { return String(gid || '').replace(/^offline_/, ''); },
    unlinkGroup() { Object.assign(this.f, { groupId: '', groupSearch: '', groupRows: [], groupMonths: [], groupLabels: {}, forMonth: '' }); },
    // A group picked: its bookings (cancelled ones left out) with their rent; the months come from the first booking (same dates)
    pickGroup(o) {
      const f = this.f, list = this.activeBookings.filter(b => b.groupId === o.key && b.stay !== 'Cancelled')
        .sort((a, b) => String(a.bookingNo || '').localeCompare(String(b.bookingNo || '')));
      if (!list.length) { this.formError = 'Every booking in this group is cancelled.'; this.showError('newErr'); return; }
      const b0 = list[0], lease = b0.longTerm ? leaseMonths(b0, Number(b0.monthlyRent) || 0) : [];
      f.groupId = o.key; f.guest = this.names[b0.id] || o.value || '';
      f.groupMonths = lease.length ? lease.map(x => x.m) : monthsBetween(b0.arrival, b0.departure);
      f.groupLabels = Object.fromEntries(lease.map(x => [x.m, `${x.label} · ${leaseSpan(x)}`]));
      f.forMonth = f.groupMonths[0] || '';
      f.groupRows = list.map(b => ({ id: b.id, bookingNo: b.bookingNo || b.id, unitCode: b.unitCode || b.unitId || '', propertyId: b.propertyId || '', propertyName: b.propertyName || '',
        stay: b.stay, due: Number(b.longTerm ? b.monthlyRent : b.rental) || 0, amount: '', ticks: {}, charges: '', chargeNote: '', bills: undefined, owing: 0,
        nb: { id: doc(collection(db, 'utilityBills')).id, on: true, driveFolder: '', ...Object.fromEntries(KINDS.flatMap(k => [[k.key, ''], [k.key + 'From', ''], [k.key + 'To', '']])) } }));
      f.gPeriods = {}; f.gRent = '';
      f.groupRows.forEach(r => this.loadGroupBills(r));
      this.formError = '';
      this.groupPurpose();
    },
    fillGroupRent() {
      const f = this.f;
      if (f.gSameRent) { const d = f.groupRows.find(r => r.due > 0)?.due; if (d) f.gRent = String(r2(d)); }
      else f.groupRows.forEach(r => { if (r.due > 0) r.amount = String(r2(r.due)); });
      this.groupPurpose();
    },
    // What each unit pays (the switches pick the shared box or the unit's own)
    rentOf(r) { return r2(this.f.gSameRent ? this.f.gRent : r.amount); },
    groupBillsOf(r) { const f = this.f; return (r.bills || []).filter(b => (f.gSameBills ? f.gPeriods[datesText(b)] : r.ticks[b.id])); },
    utilOf(r) { return r2(this.groupBillsOf(r).reduce((t, b) => t + b.left, 0) + this.newBillOf(r)); },
    // The new bill typed for a unit (Add a new bill and pay it): its lines and total
    // With Same bill dates on, every unit's new bill takes its dates from the first unit that has a new bill.
    nbFollows(r) { const lead = this.nbLead; return !!(this.f.gSameBills && lead && lead !== r); },
    nbDate(r, key) { return (this.nbFollows(r) ? this.nbLead.nb : r.nb)?.[key] || ''; },
    newLinesOf(r) { return KINDS.map(k => ({ kind: k.key, from: this.nbDate(r, k.key + 'From'), to: this.nbDate(r, k.key + 'To'), amount: r.nb?.[k.key] })); },
    newBillOf(r) { return this.f.gNew?.on && r.nb?.on ? r2(KINDS.reduce((t, k) => t + (Number(r.nb?.[k.key]) || 0), 0)) : 0; },
    chargeOf(r) { return r2(this.f.gSameCharge ? this.f.gCharge : r.charges); },
    chargeNoteOf(r) { return String(this.f.gSameCharge ? this.f.groupChargeNote : r.chargeNote || '').trim(); },
    groupSum(k) { const fn = { rent: this.rentOf, util: this.utilOf, charge: this.chargeOf }[k]; return r2((this.f.groupRows || []).reduce((t, r) => t + fn(r), 0)); },
    rowTotal(r) { return r2(this.rentOf(r) + this.utilOf(r) + this.chargeOf(r)); },
    // A unit's unpaid utility bills (undefined = loading, null = can't be read)
    async loadGroupBills(r) {
      const list = await loadBills({ id: r.id, propertyId: r.propertyId });
      const row = this.f.groupRows.find(x => x.id === r.id); if (!row) return;   // another group picked meanwhile
      row.bills = list ? list.filter(b => b.left > 0.004).sort(oldestFirst) : null;
      row.owing = row.bills ? r2(row.bills.reduce((t, b) => t + b.left, 0)) : 0;
    },
    // The purpose fills itself until it is typed over, one line each: Rental Nov 2026 RM 666.00 / Utilities RM 90.00 / Charges RM 50.00 (Cleaning) / 3 units (T-017, T-018, T-019)
    // 25 Nov 2026 (Khairul): Utilities in detail, a line per unit: each bill's kinds, dates and amounts
    utilDetail() {
      const one = ls => ls.filter(l => Number(l.amount) > 0).map(l => `   ${linesText({ lines: [l] })}`);
      const old = b => (b.left < b.total - 0.004 ? [`   Bill ${datesText(b)} balance ${money(b.left)}`] : one(b.lines || []));
      return this.f.groupRows.filter(r => this.utilOf(r) > 0).flatMap(r => [`- ${r.unitCode} (${r.bookingNo}): ${money(this.utilOf(r))}`,
        ...this.groupBillsOf(r).flatMap(old), ...(this.newBillOf(r) > 0 ? one(this.newLinesOf(r)) : [])]);
    },
    // 25 Nov 2026 (Khairul): a line per unit under Rental and Charges too
    unitLines(amt, noteOf) {
      return this.f.groupRows.filter(r => amt(r) > 0).map(r => { const n = noteOf ? noteOf(r) : ''; return `- ${r.unitCode} (${r.bookingNo}): ${money(amt(r))}${n ? ` (${n})` : ''}`; });
    },
    groupPurpose() {
      const f = this.f, paid = f.groupRows.filter(r => this.rowTotal(r) > 0), list = paid.length ? paid : f.groupRows;
      const rent = this.groupSum('rent'), util = this.groupSum('util'), ch = this.groupSum('charge'), note = [...new Set(f.groupRows.filter(r => this.chargeOf(r) > 0).map(r => this.chargeNoteOf(r)).filter(Boolean))].join(', ');
      // 25 Nov 2026 (Khairul): in this order, a line each: name and units, Rental, Utilities, Charges
      const bits = [`${f.guest.trim() || 'Group'} · ${list.length} unit${list.length === 1 ? '' : 's'}: ${list.map(r => `${r.unitCode} (${r.bookingNo})`).join(', ')}`,
        rent > 0 || !(util > 0 || ch > 0) ? [`Rental${f.forMonth ? ` ${monthName(f.forMonth)}` : ''}: ${money(rent)}`, ...this.unitLines(r => this.rentOf(r))].join('\n') : '',
        util > 0 ? [`Utilities: ${money(util)}`, ...this.utilDetail()].join('\n') : '', ch > 0 ? [`Charges: ${money(ch)}${note && f.gSameCharge ? ` (${note})` : ''}`, ...this.unitLines(r => this.chargeOf(r), r => (f.gSameCharge ? '' : this.chargeNoteOf(r)))].join('\n') : ''].filter(Boolean);
      const text = bits.join('\n');
      if (!f.purpose.trim() || f.purpose === f.groupAuto) f.purpose = text;
      f.groupAuto = text;
    },
    // One offline payment per unit with an amount: the same date, method, reference, receipt and status; each linked to its
    // booking. Rental only = a plain payment as before; with Utilities or Charges = parts (rules Draft 1.11), the bills paid
    // oldest first in the same batch.
    async submitGroup() {
      if (this.f.mode === 'Cash') this.f.bankRef = '';
      const f = this.f, me = useSession(), rows = f.groupRows.filter(r => this.rowTotal(r) > 0);
      const neg = f.groupRows.find(r => this.rentOf(r) < 0 || this.chargeOf(r) < 0);
      const noNote = rows.find(r => this.chargeOf(r) > 0 && !this.chargeNoteOf(r));
      const nbRows = f.gNew.on ? f.groupRows.filter(r => this.newBillOf(r) > 0) : [];
      const nbBad = nbRows.map(r => [r, linesProblem(this.newLinesOf(r))]).find(([, m]) => m);
      this.formError = !f.date ? 'Choose the payment date.' : !f.groupId ? 'Choose the group booking.'
        : neg ? "An amount can't be below 0."
        : !rows.length ? 'Enter an amount for at least one unit.'
        : this.groupSum('rent') > 0 && !f.forMonth ? 'Choose the month the rental is for.'
        : f.groupRows.some(r => r.bills === undefined) && this.groupSum('util') === 0 && (Object.values(f.gPeriods).some(Boolean)) ? 'The utility bills are still loading. Try again in a moment.'
        : f.gNew.on && !nbRows.length ? 'Type the new bill amounts, or untick Add a new bill.'
        : f.gNew.on && f.groupRows.some(r => r.nb.on && KINDS.some(k => Number(r.nb[k.key]) < 0)) ? "Bill amounts can't be below 0."
        : nbBad ? `New bill for ${nbBad[0].unitCode}: ${nbBad[1]}`
        : noNote ? (f.gSameCharge ? 'Write what the charge is for.' : `Write what the charge for ${noNote.unitCode} is for.`)
        : !f.mode ? 'Choose the payment method.'
        : (f.status === 'Checked' && !String(f.remarks || '').trim()) ? 'Enter the payment code (needed for a Checked payment).'
        : !f.purpose.trim() ? 'Enter the purpose.'
        : !f.docsLink.trim() ? 'Upload the receipt.' : '';
      if (this.formError) return this.showError('newErr');
      this.busy = true;
      try {
        const batch = writeBatch(db), states = {}, ids = [];
        for (const [i, r] of rows.entries()) {
          if (!(r.propertyId in states)) states[r.propertyId] = await stateFor(r.propertyId);
          const st = states[r.propertyId], rent = this.rentOf(r), util = this.utilOf(r), ch = this.chargeOf(r), amount = this.rowTotal(r), note = this.chargeNoteOf(r);
          const ref = i === 0 ? doc(db, 'offlinePayments', this.newId) : doc(collection(db, 'offlinePayments'));
          ids.push(ref.id);
          const nbAmt = this.newBillOf(r), fresh = {};
          let nb = null;
          if (nbAmt > 0) {   // the new bill on this unit's booking, paid in full by this payment
            const bk = this.activeBookings.find(x => x.id === r.id) || { id: r.id, bookingNo: r.bookingNo, propertyId: r.propertyId, propertyName: r.propertyName, unitCode: r.unitCode };
            nb = await withState(r.propertyId, newBill(bk, this.newLinesOf(r), 'payment', me, { driveFolder: r.nb.driveFolder || '' }));
            fresh[r.nb.id] = { total: nb.total, data: nb };
          }
          const old = this.groupBillsOf(r), alloc = [...(old.length ? spread(r2(util - (nb ? nb.total : 0)), old) : []), ...(nb ? [{ billId: r.nb.id, amount: nb.total }] : [])];   // ticked bills and the new one, each paid in full
          const parts = util > 0 || ch > 0 ? [...(rent > 0 ? [{ type: 'rental', amount: rent, forMonth: f.forMonth }] : []), ...(util > 0 ? [{ type: 'utilities', amount: util, bills: alloc }] : []),
            ...(ch > 0 ? [{ type: 'charges', amount: ch, note: note.slice(0, 1000) }] : [])] : null;
          if (alloc.length) await linkBills(batch, ref.id, {}, Object.fromEntries(alloc.map(x => [x.billId, x.amount])), fresh);
          if (nb) {
            batch.set(doc(db, 'utilityBills', r.nb.id), nb);
            audit(batch, me, { action: 'utilityBill.create', entity: `utilityBills/${r.nb.id}`, propertyId: r.propertyId || null, changes: [{ field: 'total', old: null, new: nb.total }, { field: 'dates', old: null, new: datesText(nb) }, { field: 'lodgedFrom', old: null, new: 'payment' }] });
          }
          const prop = this.properties.find(p => p.id === r.propertyId);
          batch.set(ref, { ...(st ? { state: st } : {}), date: f.date, amount, propertyId: r.propertyId, propertyName: prop?.name || r.propertyName || '', unitCode: r.unitCode,
            guest: f.guest.trim(), purpose: f.purpose.trim(), mode: f.mode, bankRef: f.bankRef.trim(), docsLink: f.docsLink.trim(), remarks: f.status === 'Checked' ? f.remarks.trim() : '',
            status: f.status, verifiedByName: f.status === 'Pending' ? '' : me.name, verifiedDate: f.status === 'Pending' ? '' : today(), createdAt: serverTimestamp(), createdBy: me.user.uid, submittedByName: me.name,
            bookingId: r.id, bookingNo: r.bookingNo, ...(rent > 0 && f.forMonth ? { forMonth: f.forMonth } : {}), groupId: f.groupId, groupPayId: this.newId,
            ...(parts ? { parts, billIds: alloc.map(x => x.billId), billsAt: serverTimestamp() } : {}) });
          audit(batch, me, { action: 'offlinePayment.create', entity: `offlinePayments/${ref.id}`, propertyId: r.propertyId, changes: [['amount', amount], ['date', f.date], ['unitCode', r.unitCode], ['guest', f.guest.trim()],
            ['purpose', f.purpose.trim()], ['bankRef', f.bankRef.trim()], ['status', f.status], ['bookingNo', r.bookingNo], ['forMonth', rent > 0 ? f.forMonth : ''], ['groupId', f.groupId],
            ...(parts ? [['parts', this.partsText({ parts })], ['utilities', alloc.map(x => `${x.billId} ${x.amount.toFixed(2)}`).join(', ')]] : [])].filter(([, v]) => v !== '').map(([field, v]) => ({ field, old: null, new: v })) });
        }
        await batch.commit();
        this.open = false; toast('Changes saved');
        // One notice per property in the group (9 Dec 2026)
        if (f.status === 'Pending') for (const pid of [...new Set(rows.map(r => r.propertyId))]) {
          const mine = rows.filter(r => r.propertyId === pid);
          this.tellNew({ id: this.newId, amount: mine.reduce((t, r) => t + (Number(this.rowTotal(r)) || 0), 0), guest: f.guest.trim(), unitCode: mine.map(r => r.unitCode).filter(Boolean).join(', ').slice(0, 120), date: f.date, propertyId: pid, propertyName: this.properties.find(x => x.id === pid)?.name || '' }, me.name);
        }
        this.$emit('done', `${rows.length} offline payment${rows.length === 1 ? '' : 's'} submitted as ${f.status} for group ${this.groupNo(f.groupId)} (${money(this.groupTotal)}).`);
        this.$emit('reload');
        if (f.status === 'Checked') this.$emit('receipt', ids);   // 15 Dec 2026: one receipt for the group
      } catch (e) { this.formError = e.code === 'permission-denied' ? 'Firestore refused this. Utilities or Charges need the latest security rules (Draft 1.11 or later) published, and the Offline Payments Edit tick.' : friendlyError(e, 'save the payments'); this.showError('newErr'); }
      this.busy = false;
    },
    unlinkBooking() { Object.assign(this.f, { bookingId: '', bookingNo: '', bookingMonths: [], monthNotes: {}, monthLabels: {}, u: this.keepUtil(this.f.u) }); },
    // 19 Nov 2026: months already paid (Checked payments cover the rent) are left out of For month; part-paid and
    // Pending ones stay, with a note. Short term: the whole rental is due in the check-in month.
    async dropPaidMonths(b) {
      let rows = [];
      try {
        const q = b.propertyId ? query(collection(db, 'offlinePayments'), where('bookingId', '==', b.id), where('propertyId', '==', b.propertyId))
          : query(collection(db, 'offlinePayments'), where('bookingId', '==', b.id));
        rows = (await getDocs(q)).docs.map(d => d.data());
      } catch { return; }   // can't read them: every month stays
      const f = this.f; if (f.bookingId !== b.id) return;   // picked another booking meanwhile
      const months = f.bookingMonths, first = months[0];
      const due = Number(b.longTerm ? b.monthlyRent : b.rental) || 0;
      // 24 Nov 2026: a lease's payments count in the lease month their For month falls in (leaseSlot)
      const lease = b.longTerm ? leaseMonths(b, Number(b.monthlyRent) || 0) : [];
      // 23 Nov 2026: Rental part only; 24 Nov 2026: each Rental line in its own month (lease month by leaseSlot)
      const inMonthL = (m2, m) => (lease.length ? leaseSlot(lease, m2) === leaseSlot(lease, m) : m2 === m);   // 1 Dec 2026: by lease month, not calendar month
      const sum = (m, ok) => rows.filter(ok).reduce((a, x) => a + rentalParts(x).filter(p => (b.longTerm ? inMonthL(p.m, m) : m === first)).reduce((s, p) => s + p.amount, 0), 0);
      const notes = {};
      f.bookingMonths = months.filter(m => {
        if (!b.longTerm && m !== first) return sum(first, payCounts) < due - 0.005 || due <= 0;   // short term paid in full: no month left
        const paid = sum(m, payCounts), waiting = sum(m, x => x.status === 'Pending' || x.status === 'Edited');
        if (due > 0 && paid >= due - 0.005) return false;
        notes[m] = [paid > 0 ? `RM ${paid.toFixed(2)} of ${due.toFixed(2)} paid` : '', waiting > 0 ? `RM ${waiting.toFixed(2)} pending` : ''].filter(Boolean).join(', ');
        return true;
      });
      f.monthNotes = notes;
      f.lines.forEach(x => { if (x.forMonth && !f.bookingMonths.includes(x.forMonth)) x.forMonth = ''; });
    },
    changeProperty() { if (this.f.bookingId) this.unlinkBooking(); this.loadUnitList(); },   // another property: no longer that booking
    async loadUnitList() {
      this.f.unitCode = ''; this.units = [];
      if (!this.f.propertyId) return;
      try { this.units = await loadUnits(this.f.propertyId); } catch { this.formError = 'Could not load the units.'; }
    },
    async submit() {
      if (this.f.mode === 'Cash') this.f.bankRef = '';   // 23 Nov 2026: Cash has no bank reference (box hidden)
      const f = this.f, me = useSession();
      // Unknown only needs the date and amount; Pending and Checked need everything, including a receipt
      const unk = f.status === 'Unknown';
      // 23 Nov 2026 (Khairul): only the part chosen in Payment for is saved
      // 24 Nov 2026 (Khairul): the payment lines (Rental / Utilities / Charges), all in this one payment
      const L = unk ? null : this.readLines(f.lines, f.u, !!f.bookingId);
      const total = unk ? r2(f.amount) : L.total, util = unk ? 0 : L.util, alloc = unk ? [] : L.alloc;
      const newOn = !unk && f.bookingId && f.lines.some(x => x.type === 'utilities') && f.u.add.on && addTotal(f.u) > 0;
      this.formError = !f.date ? 'Choose the payment date.' : unk ? (!(total > 0) ? 'Enter the amount.' : '')
        : !this.canEdit && f.lines.some(x => x.type !== 'utilities') ? 'Without the Offline Payments Edit tick you can record utility payments only: set Payment for to Utilities.'
        : L.error ? L.error
        : !f.propertyId ? 'Choose the property.' : !f.guest.trim() ? 'Enter the guest name.'
        : !f.mode ? 'Choose the payment method.'
        : (f.status === 'Checked' && !String(f.remarks || '').trim()) ? 'Enter the payment code (needed for a Checked payment).'
        : (newOn && linesProblem(addLines(f.u))) ? `New bill: ${linesProblem(addLines(f.u))}`
        // 23 Nov 2026 (Khairul): the new bill's photo is optional (was required)
        : !f.purpose.trim() ? 'Enter the purpose.'
        : !f.docsLink.trim() ? 'Upload the receipt. It is required unless the status is Unknown.'
        : (f.docsLink.trim() && !/^https?:\/\//i.test(f.docsLink.trim())) ? 'The documents link should start with https://' : '';
      if (this.formError) return this.showError('newErr');
      this.busy = true;
      try {
        const prop = this.properties.find(p => p.id === f.propertyId), ref = doc(db, 'offlinePayments', this.newId), batch = writeBatch(db);
        const st = await stateFor(f.propertyId);   // the payment carries its property's state
        const linked = f.bookingId && !unk, b = linked ? this.activeBookings.find(x => x.id === f.bookingId) : null;
        // A bill typed on the Utilities tab is saved on the booking (lodgedFrom 'payment'), with this payment's share on it
        const fresh = {};
        let nb = null;
        if (newOn && b) {
          nb = await withState(b.propertyId, newBill(b, addLines(f.u), 'payment', me, { driveFolder: f.u.add.driveFolder || '' }));
          fresh[f.u.add.id] = { total: nb.total, data: nb };
        }
        const now = Object.fromEntries(alloc.map(x => [x.billId, x.amount]));
        if (linked && (alloc.length || nb)) await linkBills(batch, ref.id, {}, now, fresh);
        if (nb) {
          batch.set(doc(db, 'utilityBills', f.u.add.id), nb);
          audit(batch, me, { action: 'utilityBill.create', entity: `utilityBills/${f.u.add.id}`, propertyId: b.propertyId || null, changes: [{ field: 'total', old: null, new: nb.total }, { field: 'dates', old: null, new: datesText(nb) }, { field: 'lodgedFrom', old: null, new: 'payment' }] });
        }
        // 24 Nov 2026: one part per line (several Rental months, Utilities, Charges); one plain Rental line is saved as before
        const parts = linked && this.needsParts(L.parts, false) ? L.parts : null, forMonth = linked ? L.firstMonth : '';
        batch.set(ref, { ...(st ? { state: st } : {}), date: f.date, amount: total, propertyId: f.propertyId, propertyName: prop?.name || '', unitCode: f.unitCode,
          guest: f.guest.trim(), purpose: f.purpose.trim(), mode: f.mode, bankRef: f.bankRef.trim(), docsLink: f.docsLink.trim(), remarks: f.status === 'Checked' ? f.remarks.trim() : '',
          status: f.status, verifiedByName: f.status === 'Pending' ? '' : me.name, verifiedDate: f.status === 'Pending' ? '' : today(), createdAt: serverTimestamp(), createdBy: me.user.uid, submittedByName: me.name,
          ...(linked ? { bookingId: f.bookingId, bookingNo: f.bookingNo, ...(forMonth ? { forMonth } : {}) } : {}),
          ...(parts ? { parts, billIds: alloc.map(x => x.billId), billsAt: serverTimestamp() } : {}) });
        audit(batch, me, { action: 'offlinePayment.create', entity: `offlinePayments/${ref.id}`, propertyId: f.propertyId, changes: [['amount', total], ['date', f.date], ['propertyName', prop?.name || ''], ['unitCode', f.unitCode], ['guest', f.guest.trim()], ['purpose', f.purpose.trim()], ['bankRef', f.bankRef.trim()], ['status', f.status],
          ...(linked ? [['bookingNo', f.bookingNo], ['forMonth', forMonth]] : []), ...(parts ? [['parts', this.partsText({ parts })], ['utilities', alloc.map(x => `${x.billId} ${x.amount.toFixed(2)}`).join(', ')]] : [])].filter(([, v]) => v !== '').map(([field, v]) => ({ field, old: null, new: v })) });
        await batch.commit();
        this.open = false; toast('Changes saved'); this.$emit('done', 'Offline payment submitted as ' + f.status + '.');
        if (f.status === 'Checked') this.$emit('receipt', [ref.id]);   // 15 Dec 2026
        if (f.status === 'Unknown') this.tellOperations({ id: ref.id, amount: total, guest: f.guest.trim(), unitCode: f.unitCode, date: f.date, propertyId: f.propertyId });
        if (f.status === 'Pending') this.tellNew({ id: ref.id, amount: total, guest: f.guest.trim(), unitCode: f.unitCode, date: f.date, propertyId: f.propertyId, propertyName: prop?.name || '' }, me.name);
        this.$emit('reload');
      } catch (e) { this.formError = e.code === 'permission-denied' ? 'Firestore refused this. The latest security rules (Draft 1.03: offline payments and utility bills) need to be published first.' : friendlyError(e, 'save the payment'); this.showError('newErr'); }
      this.busy = false;
    },
    // 1 Dec 2026 (Khairul): Personal tab: not linked to a booking; property and amount optional (blank amount saved as 0)
    async submitPersonal() {
      if (this.f.mode === 'Cash') this.f.bankRef = '';
      const f = this.f, me = useSession(), amount = f.amount === '' || f.amount == null ? 0 : r2(f.amount);
      this.formError = !f.date ? 'Choose the payment date.' : !f.mode ? 'Choose the payment method.'
        : !(amount >= 0) ? 'The amount cannot be negative.' : !f.guest.trim() ? 'Enter the name.'
        : (f.status === 'Checked' && !String(f.remarks || '').trim()) ? 'Enter the payment code (needed for a Checked payment).'
        : !f.purpose.trim() ? 'Enter the purpose.'
        : !f.docsLink.trim() ? 'Upload the receipt.'
        : !/^https?:\/\//i.test(f.docsLink.trim()) ? 'The documents link should start with https://' : '';
      if (this.formError) return this.showError('newErr');
      this.busy = true;
      try {
        const hq = f.propertyId === HQ, pid = hq ? '' : (f.propertyId || '');
        const prop = pid ? this.properties.find(p => p.id === pid) : null, ref = doc(db, 'offlinePayments', this.newId), batch = writeBatch(db);
        const st = pid ? await stateFor(pid) : null;
        batch.set(ref, { ...(st ? { state: st } : {}), kind: 'personal', date: f.date, amount, propertyId: pid, propertyName: hq ? 'HQ' : (prop?.name || ''), unitCode: '',
          guest: f.guest.trim(), purpose: f.purpose.trim(), mode: f.mode, bankRef: f.bankRef.trim(), docsLink: f.docsLink.trim(), remarks: f.status === 'Checked' ? f.remarks.trim() : '',
          status: f.status, verifiedByName: f.status === 'Pending' ? '' : me.name, verifiedDate: f.status === 'Pending' ? '' : today(), createdAt: serverTimestamp(), createdBy: me.user.uid, submittedByName: me.name });
        audit(batch, me, { action: 'offlinePayment.create', entity: `offlinePayments/${ref.id}`, propertyId: pid || null, changes: [['kind', 'personal'], ['amount', amount], ['date', f.date], ['propertyName', hq ? 'HQ' : (prop?.name || '')], ['guest', f.guest.trim()], ['purpose', f.purpose.trim()], ['bankRef', f.bankRef.trim()], ['status', f.status]]
          .filter(([, v]) => v !== '').map(([field, v]) => ({ field, old: null, new: v })) });
        await batch.commit();
        this.open = false; toast('Changes saved'); this.$emit('done', 'Personal payment submitted as ' + f.status + '.');
        if (f.status === 'Checked') this.$emit('receipt', [ref.id]);   // 15 Dec 2026
        if (f.status === 'Pending') this.tellNew({ id: ref.id, amount, guest: f.guest.trim(), unitCode: '', date: f.date, propertyId: pid || null, propertyName: hq ? 'HQ' : (prop?.name || '') }, me.name);
        this.$emit('reload');
      } catch (e) { this.formError = friendlyError(e, 'save the payment'); this.showError('newErr'); }
      this.busy = false;
    },
    // ---- kept by the page's draft (lib/drafts.js) ----
    draftForm() {
      const f = this.open && this.newDirty() ? JSON.parse(JSON.stringify(this.f)) : null;
      if (f) { if (f.u) f.u.bills = null; (f.groupRows || []).forEach(r => { delete r.bills; r.owing = 0; }); }
      return f ? { tab: this.tab, newId: this.newId, f } : null;
    },
    async restoreForm(d) {
        await this.openForm();
        this.tab = d.newForm.tab || 'single'; this.newId = d.newForm.newId || this.newId;
        const f = { ...blank(), ...d.newForm.f };
        f.u = { ...blankUtil(), ...(f.u || {}), bills: null };
        this.f = f;   // fSnap stays the empty form's, so it still counts as typed (asks before leaving, kept again on reload)
        if (f.propertyId && f.propertyId !== HQ) { try { this.units = await loadUnits(f.propertyId); } catch { this.units = []; } }
        if (f.unitCode && !this.units.some(u => u.unitCode === f.unitCode)) this.units = [...this.units, { unitCode: f.unitCode }];
        if (f.bookingId) this.loadBookingBills({ id: f.bookingId, propertyId: f.propertyId }, this.f.u);
        (this.f.groupRows || []).forEach(r => this.loadGroupBills(r));
        if (this.tab === 'owner') { this.loadOwnerList(); this.loadReceiptTemplates(); this.loadOwnerUnits(f.ownerId); }
    },
    discard() { this.open = false; this.f = blank(); }
  }
};
</script>

<style scoped>
/* 23 Nov 2026 (Khairul): simple form again; Purpose starts short (grows with the bill lines when Utilities fills it) */
/* 23 Nov 2026 (Khairul): section separators in the New offline payment form */
.op-sep { display: block; margin: 0.875rem 0 0; padding-bottom: 0.375rem; border-bottom: 2px solid var(--border); font-size: 1rem; font-weight: 700; color: var(--text); }
.op-sep-first { margin-top: 0.125rem; }
.np-top { display: flex; justify-content: space-between; align-items: center; }
/* 25 Nov 2026: Single booking / Group booking tabs and the group's unit table */
.np-tabs { display: flex; gap: 0.25rem; border-bottom: 1px solid var(--border); margin: 0.5rem 0 0.75rem; overflow-x: auto; }
.np-tabs button { flex: none; white-space: nowrap; background: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -0.0625rem; padding: 0.5rem 0.875rem; font: inherit; font-size: 0.875rem; font-weight: 600; color: var(--muted); cursor: pointer; }
.np-tabs button.on { color: var(--accent); border-bottom-color: var(--accent); }
.np-tabs button:hover:not(.on) { color: var(--text); }
@media (max-width: 600px) {
  .np-tabs button { padding: 0.5rem 0.5rem; font-size: 0.8125rem; }
}
.ow-units { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.ow-units label { display: inline-flex; align-items: center; gap: 0.5rem; border: 1px solid var(--border); border-radius: 0.5625rem; padding: 0.4375rem 0.75rem; cursor: pointer; }
.ow-units label.on { border-color: var(--accent); background: var(--accent-soft); }
.ow-units input { accent-color: var(--accent); }
.gp-sec { border: 1px solid var(--border); border-radius: var(--radius); padding: 0.75rem 0.875rem; display: grid; gap: 0.625rem; }
.gp-sec-head { display: flex; align-items: center; gap: 0.625rem; flex-wrap: wrap; font-size: 0.875rem; }
.gp-sub { font-size: 0.75rem; }
.gp-tgl { margin-left: auto; display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.8125rem; color: var(--text-2, var(--text)); cursor: pointer; }
.gp-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 0.875rem; }
.gp-2 > * { margin: 0; }
.gp-list { display: grid; gap: 0.375rem; }
.gp-line { display: grid; grid-template-columns: minmax(0, 1fr) 9.375rem; gap: 0.625rem; align-items: center; padding: 0.375rem 0; border-top: 1px solid var(--line, var(--border)); font-size: 0.8125rem; }
.gp-line3 { grid-template-columns: minmax(0, 1fr) 8.125rem minmax(0, 1.2fr); }
.gp-line small, .gp-tick small, .gp-unit-head small { display: block; font-size: 0.6875rem; color: var(--muted); }
.gp-unit { border-top: 1px solid var(--line, var(--border)); padding-top: 0.5rem; }
.gp-unit-head { display: flex; align-items: baseline; gap: 0.5rem; font-size: 0.8125rem; margin-bottom: 0.25rem; }
.gp-unit-head small { display: inline; }
.gp-tick { display: flex; align-items: center; gap: 0.625rem; padding: 0.375rem 0.625rem; border: 1px solid var(--border); border-radius: 0.5rem; font-size: 0.8125rem; cursor: pointer; margin-bottom: 0.375rem; }
.gp-tick:hover { border-color: var(--accent); }
.gp-tick input { width: 1rem; height: 1rem; accent-color: var(--accent); }
.gp-link { justify-self: start; font-size: 0.8125rem; }
.gp-all { color: var(--accent); font-weight: 700; }
.tgl { position: relative; flex: none; width: 2.375rem; height: 1.375rem; }
.tgl input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; z-index: 1; }
.tgl-track { position: absolute; inset: 0; border-radius: 62.4375rem; background: var(--border); transition: background .2s ease; }
.tgl-track::after { content: ""; position: absolute; top: 0.1875rem; left: 0.1875rem; width: 1rem; height: 1rem; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, .2); transition: transform .2s ease; }
.tgl input:checked + .tgl-track { background: var(--accent); }
.tgl input:checked + .tgl-track::after { transform: translateX(16px); }
.tgl input:focus-visible + .tgl-track { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 640px) {
  .gp-2, .gp-line, .gp-line3 { grid-template-columns: minmax(0, 1fr); }
  .gp-tgl { margin-left: 0; }
}
.gp-purpose { min-height: 6rem; }
.gp-new { display: grid; gap: 0.625rem; border-top: 1px dashed var(--border); padding-top: 0.625rem; }
.up-add { border: 1px dashed var(--border); border-radius: 0.625rem; padding: 0.625rem 0.75rem; }
.up-add-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; font-size: 0.875rem; }
.up-add-head small { font-weight: 400; margin-left: 0.25rem; }
.up-line { display: grid; grid-template-columns: 5.625rem minmax(0, 1fr) minmax(0, 1fr) 7.5rem; gap: 0.5rem; align-items: center; margin-bottom: 0.375rem; }
.up-kind { font-size: 0.8125rem; color: var(--text-2); }
.up-amt { -moz-appearance: textfield; appearance: textfield; }
.up-add .field { margin-top: 0.5rem; }
.up-addbtn { justify-self: start; }
@media (max-width: 640px) {
  .up-line { grid-template-columns: 1fr 1fr; }
}
.gp-table { border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
.gp-row { display: grid; grid-template-columns: minmax(0, 1.4fr) repeat(4, minmax(0, 1fr)); gap: 0.625rem; align-items: center; padding: 0.5rem 0.75rem; border-top: 1px solid var(--line, var(--border)); font-size: 0.8125rem; }
.gp-row:first-child { border-top: 0; }
.gp-row small { display: block; font-size: 0.6875rem; color: var(--muted); }
.gp-row .r { text-align: right; }
.gp-head { background: var(--head); font-size: 0.75rem; font-weight: 600; color: var(--muted); }
.gp-foot { background: var(--head); font-weight: 600; }
.gp-amt { height: 2.125rem; text-align: right; width: 100%; }
.gp-row .r small { margin-top: 0.125rem; }
/* 23 Nov 2026 (Khairul): no ▲▼ spinners on money boxes in the new payment form */
/* 25 Nov 2026 (Khairul): popups with tabs keep one height on every tab (the body scrolls) */
/* (it sits 8vh from the top and grows down, so a minimum height stops it jumping between Single and Group booking) */
@media (min-width: 861px) {
  .modal.new-pay { min-height: 84vh; }
}
.new-pay :deep(input[type=number]) { -moz-appearance: textfield; appearance: textfield; }
.new-pay :deep(input[type=number]::-webkit-outer-spin-button), .new-pay :deep(input[type=number]::-webkit-inner-spin-button) { -webkit-appearance: none; margin: 0; }
.purpose-box.purpose-new { min-height: 5.625rem !important; field-sizing: content; max-height: 16.25rem; }
.purpose-box { min-height: 13.125rem !important;   /* 23 Nov 2026 (Khairul): fits the numbered bill lines (about 8 lines) */ resize: vertical; line-height: 1.5; padding-top: 0.625rem; }
.field label { display: block; font-size: 0.8125rem; color: var(--text-2); margin-bottom: 0.375rem; }
.wide { grid-column: 1 / -1; }
.fld-pick { display: block; width: 100%; }
.fld-pick :deep(.op) { display: block; width: 100%; }
.fld-pick :deep(.op-btn), .fld-pick :deep(.op-input) { width: 100%; min-height: 2.75rem; font-size: 0.9375rem; }
.fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
.modal { max-width: 57.5rem; width: min(57.5rem, 100%); }
.modal { padding: 1.125rem 1.5rem 0; }
.modal .modal-foot { padding: 0.75rem 0 1.125rem; margin-top: 0.5rem; }
.modal .field { margin-bottom: 0; }
.modal .field label { margin-bottom: 0.25rem; }
/* 19 Nov 2026: :deep so the inputs and labels inside FormField / ComboInput match the pickers (44px, 14px labels) */
.modal :deep(.input) { min-height: 2.75rem; font-size: 0.9375rem; }
.modal :deep(.field label) { font-size: 0.875rem; margin-bottom: 0.25rem; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.625rem 1.25rem; margin-bottom: 0.75rem; }
@media (max-width: 640px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
}
/* 3 Dec 2026 (Khairul): New offline payment fits a 720p screen: two columns from 1024px (details and receipts on the right),
   and Cancel / Submit stay at the bottom of the screen while a long form scrolls */
/* 7 Dec 2026 (Khairul): Single booking and Personal back to one form with Purpose and Receipts at the bottom (two columns removed) */
@media (min-width: 1024px) {
  .modal-back:has(> .new-pay) { padding-top: 1rem; }
  /* 16 Dec 2026 (Khairul): the popup scrolls, not the page behind it, so the form can't show under the buttons */
  .modal.new-pay { max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); overflow-y: auto; padding-bottom: 0; }
  .new-pay .modal-foot { position: sticky; bottom: 0; z-index: 6; background: var(--surface); border-top: 1px solid var(--line); padding: 0.75rem 0 1rem; }
}
/* the "Booking T-021 · Unlink" line beside a field label, and its text links */
.lbl-row { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
.link-line { display: inline-flex; align-items: baseline; gap: 0.375rem; font-size: 0.75rem; color: var(--muted); }
.link-btn { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-size: 0.75rem; cursor: pointer; text-decoration: underline; }
</style>
