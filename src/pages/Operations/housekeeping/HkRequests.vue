<template>
  <section>
    <!-- Tenant cleaning requests. Operations review each one, then assign a housekeeper (people on duty at that property that
         day are listed first), or reject it with a reason the tenant sees on the tenant portal.
         2 Dec 2026: requests from the tenant portal (source 'portal'). Adding or moving one into a full session asks first
         (sessions per property: Settings > Cleanings per session, one day: Today). -->
    <!-- 2 Dec 2026: every request shows at first; search on the left, then a status filter (was status pills) -->
    <div class="hk-bar">
      <div class="hk-tools">
        <input class="input hk-q" type="search" v-model="search" placeholder="Search unit, property or tenant" aria-label="Search requests">
        <OptionPicker class="hk-filter" v-model="filter" :options="filterOptions" label="Status" />
      </div>
      <div class="hk-tools">
        <!-- 2 Dec 2026: Table or Cards, same switch as Bookings and Offline Payments (remembered on this device) -->
        <div class="seg slide hk-view" role="radiogroup" aria-label="Show requests as" v-if="!isPhone">
          <button type="button" role="radio" :aria-checked="view === 'table'" :class="{ on: view === 'table' }" @click="setView('table')">Table</button>
          <button type="button" role="radio" :aria-checked="view === 'cards'" :class="{ on: view === 'cards' }" @click="setView('cards')">Cards</button>
        </div>
        <button type="button" class="btn btn-primary" @click="openAdd()">+ Add request</button>
      </div>
    </div>

    <!-- Card view: one card per request, the whole card opens it -->
    <div v-if="shownView === 'cards'">
      <div class="card hk-none" v-if="!shown.length">{{ filter === 'pending' ? 'No requests waiting for review.' : 'Nothing to show.' }}</div>
      <div class="hk-cards">
        <!-- 2 Dec 2026: long cards (one per row): day | unit | tenant | cleaning | housekeeper | status -->
        <button type="button" class="hk-rc" v-for="r in shown" :key="r.id" @click="openReview(r)" :aria-label="(OPEN.includes(r.status) ? 'Review ' : 'View ') + r.unitCode + ', ' + dayLabel(r.date)">
          <div class="hk-rc-when"><b>{{ dayLabel(r.date) }}</b><small>{{ r.slotLabel + (r.slotTime ? ' · ' + r.slotTime : '') }}</small></div>
          <div><span>Unit</span><p><b>{{ r.unitCode }}</b><small>{{ r.propertyName }}</small></p></div>
          <div><span>Tenant</span><p>{{ r.tenantName || '—' }}<small v-if="r.phone">{{ r.phone }}</small></p></div>
          <div><span>Cleaning</span><p>{{ r.typeLabel }}<small v-if="r.payMethod">{{ payLine(r) }}<span class="pill green hk-paid" v-if="isPaid(r)">Paid</span></small></p></div>
          <div><span>Housekeeper</span><p :class="{ 'hk-soft': !r.assignedName }">{{ r.assignedName || 'Not assigned' }}</p></div>
          <div class="hk-rc-end">
            <div><span class="pill" :class="STATUS[r.status]?.color">{{ STATUS[r.status]?.short || r.status }}</span><small>{{ sourceText(r) }}</small>
              <small v-if="r.tenantReview" class="hk-stars" :class="{ low: lowRating(r) }" :aria-label="starsOf(r) + ' out of 5 stars'">{{ starText(r) }}</small></div>
            <span class="hk-rc-go" aria-hidden="true">&rsaquo;</span>
          </div>
          <!-- 3 Dec 2026 (Khairul): phones show this short card instead of the labelled columns above -->
          <div class="hk-m mc">
            <div class="mc-body">
              <div class="mc-top"><span class="mc-title">{{ `${r.unitCode} · ${dayLabel(r.date)}` }}</span><span class="mc-tags"><span class="pill" :class="STATUS[r.status]?.color">{{ STATUS[r.status]?.short || r.status }}</span></span></div>
              <div class="mc-sub">{{ [r.slotLabel + (r.slotTime ? ' · ' + r.slotTime : ''), r.propertyName].filter(Boolean).join(' · ') }}</div>
              <div class="mc-sub">{{ [r.tenantName || '—', r.phone].filter(Boolean).join(' · ') }}</div>
              <div class="mc-sub">{{ `${r.typeLabel} · ${r.assignedName || 'Not assigned'}` }}</div>
              <div class="mc-sub" v-if="r.payMethod">{{ payLine(r) }}<span class="pill green hk-paid" v-if="isPaid(r)">Paid</span></div>
              <div class="mc-sub hk-soft">{{ sourceText(r) }}</div>
              <div class="mc-sub hk-stars" v-if="r.tenantReview" :class="{ low: lowRating(r) }" :aria-label="starsOf(r) + ' out of 5 stars'">{{ starText(r) }}</div>
            </div>
            <span class="hk-rc-go" aria-hidden="true">&rsaquo;</span>
          </div>
        </button>
      </div>
    </div>

    <div class="table-wrap" v-else>
      <table class="table">
        <thead><tr><th>Day</th><th>Unit</th><th>Tenant</th><th>Cleaning</th><th>Status</th><th>Housekeeper</th><th></th></tr></thead>
        <tbody>
          <tr v-if="!shown.length"><td colspan="7" class="muted">{{ filter === 'pending' ? 'No requests waiting for review.' : 'Nothing to show.' }}</td></tr>
          <!-- 2 Dec 2026: the whole row opens the request (theme colour on hover); the arrow is the keyboard / screen reader way in -->
          <tr v-for="r in shown" :key="r.id" class="hk-row" @click="openReview(r)">
            <td><b>{{ dayLabel(r.date) }}</b><div class="small hk-soft">{{ r.slotLabel + (r.slotTime ? ' · ' + r.slotTime : '') }}</div></td>
            <td><b>{{ r.unitCode }}</b><div class="small hk-soft">{{ r.propertyName }}</div></td>
            <td>{{ r.tenantName }}<div class="small hk-soft" v-if="r.phone">{{ r.phone }}</div></td>
            <td>{{ r.typeLabel }}<div class="small hk-soft" v-if="r.payMethod">{{ payLine(r) }}<span class="pill green hk-paid" v-if="isPaid(r)">Paid</span></div><div class="small hk-soft hk-notes" v-if="r.notes">{{ r.notes }}</div></td>
            <td><span class="pill" :class="STATUS[r.status]?.color">{{ STATUS[r.status]?.short || r.status }}</span>
              <div class="small hk-soft">{{ sourceText(r) }}</div>
              <div class="small hk-stars" v-if="r.tenantReview" :class="{ low: lowRating(r) }" :aria-label="starsOf(r) + ' out of 5 stars'">{{ starText(r) }}</div></td>
            <td>{{ r.assignedName || '—' }}</td>
            <td class="hk-go-cell"><button type="button" class="hk-go" @click.stop="openReview(r)" :aria-label="(OPEN.includes(r.status) ? 'Review ' : 'View ') + r.unitCode + ', ' + dayLabel(r.date)">&rsaquo;</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Review: assign, change the day, reject, cancel, mark done -->
    <div class="modal-back" v-show="rv" @click.self="rv = null" v-esc="() => { rv = null }">
      <div class="modal hk-rv" v-if="rv" role="dialog" aria-modal="true" aria-labelledby="hkRvTitle">
        <!-- 2 Dec 2026 (redesign): unit + status on top, the day in a grey box, then the details as label-over-value tiles -->
        <div class="hk-rv-head">
          <div class="hk-rv-name">
            <h2 id="hkRvTitle">{{ rv.r.unitCode }}</h2>
            <!-- 8 Dec 2026 (Khairul, layout A): a done cleaning has its day and time up here instead of the grey box -->
            <div class="hk-soft">{{ rv.r.status === 'done' ? [rv.r.propertyName, dayLabel(rv.r.date), rv.r.slotLabel + (rv.r.slotTime ? ' ' + rv.r.slotTime : '')].filter(Boolean).join(' · ') : rv.r.propertyName }}</div>
          </div>
          <span class="pill" :class="STATUS[rv.r.status]?.color">{{ STATUS[rv.r.status]?.label }}</span>
          <button type="button" class="icon-btn" aria-label="Close" @click="rv = null">&times;</button>
        </div>
        <div class="notice error" v-show="rv.error">{{ rv.error }}</div>

        <div class="hk-rv-when" v-if="rv.r.status !== 'done'">
          <div class="hk-rv-day">{{ dayLabel(rv.r.date) }}</div>
          <div class="hk-soft">{{ rv.r.slotLabel + (rv.r.slotTime ? ' · ' + rv.r.slotTime : '') + ' · ' + rv.r.typeLabel }}</div>
        </div>

        <!-- 8 Dec 2026 (Khairul): the tenant's review from the tenant portal once it is done (stars, comment, photos). View only:
             written by the portal's server (OwnerPortal api/_cleaning.js reviewCleaning). -->
        <div class="hk-review" v-if="rv.r.tenantReview" :class="{ low: lowRating(rv.r) }">
          <div class="hk-review-top"><span class="hk-stars big" :class="{ low: lowRating(rv.r) }" role="img" :aria-label="starsOf(rv.r) + ' out of 5 stars'">{{ starText(rv.r) }}</span><b>{{ STAR_WORD[starsOf(rv.r)] }}</b><span class="hk-tag-low" v-if="lowRating(rv.r)">Low rating</span><small class="hk-review-when" v-if="reviewWhen(rv.r)">{{ reviewWhen(rv.r) }}</small></div>
          <p class="hk-review-text" v-if="rv.r.tenantReview.comment">“{{ rv.r.tenantReview.comment }}”</p>
          <!-- 8 Dec 2026 (Khairul): the photos as thumbnails; a click opens them full size (PhotoViewer), never a new tab -->
          <div class="hk-rv-thumbs" v-if="rv.pics.length">
            <button type="button" v-for="(p, i) in rv.pics" :key="p.id" class="hk-rv-thumb" :aria-label="'Open photo ' + (i + 1)" @click="openPic(i)"><img :src="p.data" alt="" loading="lazy"></button>
          </div>
          <small v-else-if="rv.picsLoading">Loading {{ reviewPhotos(rv.r).length === 1 ? 'the photo' : 'the photos' }}…</small>
          <small v-else-if="rv.picsError">{{ rv.picsError }} <a v-if="rv.r.tenantReview.driveFolderUrl" :href="rv.r.tenantReview.driveFolderUrl" target="_blank" rel="noopener">Open in Drive</a></small>
          <PhotoViewer :images="rv.pics" v-model="rv.picAt" />
          <small class="hk-soft">{{ rv.r.tenantName || 'Tenant' }} · Tenant portal</small></div>
        <div class="hk-review none" v-else-if="rv.r.status === 'done' && rv.r.source === 'portal'"><small>The tenant has not reviewed this cleaning yet.</small></div>
        <div class="hk-rv-grid">
          <div class="hk-rv-item"><span>Tenant</span><b>{{ rv.r.tenantName || '—' }}</b>
            <small v-if="rv.r.phone || rv.r.bookingRef">{{ [rv.r.phone, rv.r.bookingRef ? 'Booking ' + rv.r.bookingRef : ''].filter(Boolean).join(' · ') }}</small>
            <small>{{ sourceText(rv.r) }}</small></div>
          <!-- 2 Dec 2026 (Khairul): QR = the Offline Payments record from the tenant's screenshot; Cash = the housekeeper's photo on Mark done -->
          <div class="hk-rv-item" v-if="rv.r.payMethod"><span>Payment</span><b>{{ payLine(rv.r) }}</b>
            <small v-if="online(rv.r) && rv.r.offlinePaymentId"><span class="pill" :class="rv.payStatus === 'Checked' ? 'green' : 'amber'">{{ rv.payStatus === 'Checked' ? 'Paid (checked by Finance)' : rv.payStatus || 'Sent to Offline Payments' }}</span>
              <RouterLink v-if="rv.payOpen" class="hk-paylink" :to="{ path: '/Finance/offline-payments' }">Offline Payments</RouterLink></small>
            <small v-else-if="rv.r.cashPhoto"><a :href="rv.r.cashPhoto" target="_blank" rel="noopener">Cash photo</a></small>
            <small v-else-if="rv.r.status === 'done'">No cash photo</small></div>
          <div class="hk-rv-item" v-if="rv.r.assignedName"><span>Housekeeper</span><b>{{ rv.r.assignedName }}</b>
            <small v-if="rv.r.status === 'done'">{{ (rv.r.points || 0) + (rv.r.points === 1 ? ' point' : ' points') }} · done{{ rv.r.doneByName && rv.r.doneByName !== rv.r.assignedName ? ' by ' + rv.r.doneByName : '' }}</small>
            <small v-else-if="rv.r.assignedByName">Assigned by {{ rv.r.assignedByName }}</small></div>
          <div class="hk-rv-item" v-if="rv.r.status === 'done'"><span>Cleaning</span><b>{{ rv.r.typeLabel || '—' }}</b></div>
          <div class="hk-rv-item" v-if="['rejected', 'cancelled'].includes(rv.r.status)"><span>Closed by</span><b>{{ rv.r.closedByName || '—' }}</b></div>
          <div class="hk-rv-item wide" v-if="rv.r.rejectReason"><span>Reason</span><p>{{ rv.r.rejectReason }}</p></div>
          <div class="hk-rv-item wide" v-if="rv.r.doneNote"><span>Done note</span><p>{{ rv.r.doneNote }}</p></div>
          <div class="hk-rv-item wide" v-if="rv.r.notes"><span>Tenant notes</span><p class="hk-notes">{{ rv.r.notes }}</p></div>
          <!-- 2 Dec 2026: the housekeeper's optional photos of the unit (Mark done), view only -->
          <div class="hk-rv-item wide hk-unit-pics" v-if="rv.r.status === 'done'"><span>Photos of the unit</span>
            <DriveFiles kind="cleaning-photos" :record-id="rv.r.id" :label="`${rv.r.unitCode} ${rv.r.date}`" readonly /></div>
        </div>

        <template v-if="OPEN.includes(rv.r.status) && !rv.rejecting">
          <div class="notice warn" v-if="online(rv.r) && rv.payStatus && rv.payStatus !== 'Checked'">Finance has not checked this {{ wayOf(rv.r) }} payment yet. You can still assign the cleaning.</div>
          <div class="notice warn" v-if="rv.r.source === 'portal' && online(rv.r) && !rv.r.offlinePaymentId">The tenant pays by {{ wayOf(rv.r) }} on the tenant portal after you assign a housekeeper.</div>
          <div class="notice warn" v-if="rv.full">{{ rv.full }}</div>
          <!-- 2 Dec 2026 (redesign): the assign form under its own heading, two fields per row, pickers full width -->
          <h3 class="hk-rv-h">{{ rv.r.status === 'assigned' ? 'Change the cleaning' : 'Assign a housekeeper' }}</h3>
          <div class="hk-rv-form">
            <FormField id="hkRvDate" label="Day" type="date" v-model="rv.date" req />
            <div class="field"><label id="hkRvSlot">Time slot</label><OptionPicker v-model="rv.slotId" :options="slotOptions" label="Time slot" aria-labelledby="hkRvSlot" /></div>
            <div class="field wide"><label id="hkRvType">Cleaning</label><OptionPicker v-model="rv.typeId" :options="typeOptions" label="Cleaning" aria-labelledby="hkRvType" /></div>
            <div class="field wide"><label class="req" id="hkRvWho">Housekeeper</label>
              <OptionPicker v-model="rv.uid" :options="whoOptions" label="Housekeeper" searchable aria-labelledby="hkRvWho" />
              <div class="small hk-soft">{{ rv.rosterLoading ? 'Checking the roster…' : dutyNote }}</div></div>
          </div>
        </template>
        <div class="field" v-if="rv.rejecting"><label class="req" for="hkRvWhy">Reason (the tenant sees it)</label>
          <textarea class="input" id="hkRvWhy" v-model="rv.reason" maxlength="300" style="height:80px" placeholder="e.g. No housekeeper free that day, please pick another day"></textarea>
          <div class="small hk-soft" v-if="paidQr(rv.r)">The tenant already paid, so they will be asked to pick another day.</div></div>
        <div class="field" v-if="rv.doneMode"><label for="hkRvDone">Note (optional)</label>
          <input class="input" id="hkRvDone" v-model="rv.doneNote" maxlength="300" placeholder="e.g. Done by Siti, tenant not home"></div>

        <div class="modal-foot">
          <template v-if="rv.rejecting">
            <button type="button" class="btn" @click="rv.rejecting = false">Back</button>
            <button type="button" class="btn btn-danger" :disabled="busy" @click="close('rejected')">Reject request</button>
          </template>
          <template v-else-if="rv.doneMode">
            <button type="button" class="btn" @click="rv.doneMode = false">Back</button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="done()">Mark done</button>
          </template>
          <template v-else>
            <button type="button" class="btn btn-danger hk-left" v-if="rv.r.status === 'pending'" @click="rv.rejecting = true">Reject</button>
            <button type="button" class="btn hk-left" v-if="rv.r.status === 'assigned'" :disabled="busy" @click="close('cancelled')">Cancel cleaning</button>
            <button type="button" class="btn" v-if="rv.r.status === 'assigned'" @click="rv.doneMode = true">Mark done</button>
            <button type="button" class="btn" v-if="!OPEN.includes(rv.r.status)" @click="rv = null">Close</button>
            <button type="button" class="btn btn-primary" v-if="OPEN.includes(rv.r.status)" :disabled="busy" @click="assign()">{{ rv.r.status === 'assigned' ? 'Save changes' : 'Assign' }}</button>
          </template>
        </div>
      </div>
    </div>

    <!-- Add a request by hand (a tenant who called or messaged) -->
    <div class="modal-back" v-show="add" @click.self="add = null" v-esc="() => { add = null }">
      <!-- 2 Dec 2026 (redesign): grouped (Where, Tenant, When, Cleaning), two fields a row, slot and type as choice cards -->
      <form class="modal hk-add" v-if="add" role="dialog" aria-modal="true" aria-labelledby="hkAddTitle" @submit.prevent="saveAdd()">
        <div class="hk-rv-head">
          <div class="hk-rv-name">
            <h2 id="hkAddTitle">Add a cleaning request</h2>
            <div class="hk-soft">For a tenant who called or messaged.</div>
          </div>
          <button type="button" class="icon-btn" aria-label="Close" @click="add = null">&times;</button>
        </div>
        <div class="notice error" v-show="add.error">{{ add.error }}</div>

        <h3 class="hk-add-h hk-add-first">Where</h3>
        <div class="hk-rv-form">
          <div class="field"><label class="req" id="hkAddProp">Property</label><OptionPicker v-model="add.propertyId" :options="propOptions" label="Property" searchable aria-labelledby="hkAddProp" @change="add.unitId = ''" /></div>
          <div class="field"><label class="req" id="hkAddUnit">Unit</label><OptionPicker v-model="add.unitId" :options="unitOptions" label="Unit" searchable :disabled="!add.propertyId" aria-labelledby="hkAddUnit" /></div>
        </div>

        <h3 class="hk-add-h">Tenant</h3>
        <div class="hk-rv-form">
          <!-- 2 Dec 2026: typing in Name searches current stays by name, Phone by phone number. Picking one fills property, unit,
               name, phone and the booking no. What is typed is kept when nothing is picked. -->
          <div class="field"><label class="req" for="hkAddName">Name</label>
            <ComboInput id="hkAddName" v-model="add.tenantName" :options="nameOpts" :max="20" :placeholder="bkLoading ? 'Loading current stays…' : 'Search or type the tenant name'"
              empty-text="No current stay with this name. What you typed is kept." @pick="pickBooking" /></div>
          <div class="field"><label for="hkAddPhone">Phone</label>
            <ComboInput id="hkAddPhone" v-model="add.phone" :options="phoneOpts" :max="20" :placeholder="bkLoading ? 'Loading current stays…' : 'Search or type the phone number'"
              empty-text="No current stay with this number. What you typed is kept." @pick="pickBooking" /></div>
        </div>
        <div class="hk-find-on" v-if="add.bookingRef">Filled in from booking {{ add.bookingRef }}. <button type="button" class="hk-linkbtn" @click="clearBooking">Clear</button></div>

        <h3 class="hk-add-h">Cleaning</h3>
        <div class="hk-rv-form hk-add-3">
          <FormField id="hkAddDate" label="Day" type="date" v-model="add.date" :min="today" req />
          <div class="field"><label class="req" id="hkAddSlot">Time slot</label><OptionPicker v-model="add.slotId" :options="slotOptions" label="Time slot" aria-labelledby="hkAddSlot" /></div>
          <div class="field"><label class="req" id="hkAddType">Type</label><OptionPicker v-model="add.typeId" :options="typeOptions" label="Cleaning" aria-labelledby="hkAddType" /></div>
        </div>

        <div class="field hk-add-notes"><label for="hkAddNotes">Notes</label><textarea class="input" id="hkAddNotes" v-model="add.notes" maxlength="500" style="height:70px" placeholder="e.g. Tenant asks to focus on the kitchen"></textarea></div>
        <div class="modal-foot">
          <button type="button" class="btn" @click="add = null">Cancel</button>
          <button class="btn btn-primary" :disabled="busy">Add request</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script>
import { screenSize } from '@/lib/phone.js';
import { useSession } from '@/stores/session.js';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { notifyUser } from '@/services/notificationService.js';
import { askConfirm } from '@/lib/confirm.js';
import { STATUS, OPEN, dayLabel, myDay, loadRoster, addRequest, assignRequest, closeRequest, markDone, MY_TASKS_PATH, capOf, slotCap, usedFor, addText } from '@/lib/cleaning.js';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import DriveFiles from '@/components/DriveFiles.vue';
import ComboInput from '@/components/ComboInput.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import { fileBlob, driveId } from '@/lib/drive.js';
import { loadAllBookings, guestNames, guestPhones } from '@/lib/booking-search.js';

const me = useSession();
const FILTERS = [{ key: 'all', label: 'All statuses' }, { key: 'pending', label: 'Waiting' }, { key: 'assigned', label: 'Assigned' }, { key: 'done', label: 'Done' }, { key: 'closed', label: 'Rejected / cancelled' }];
const VIEW_KEY = 'wb.hkRequestsView';
const savedView = () => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table'; } catch (_) { return 'table'; } };
const STAR_WORD = ['', 'Poor', 'Not great', 'OK', 'Good', 'Excellent'];   // KEEP IN STEP with the tenant portal (OwnerPortal pages/tenant/Cleaning.vue)
const inFilter = (r, f) => f === 'all' || (f === 'closed' ? ['rejected', 'cancelled'].includes(r.status) : r.status === f);

export default {
  components: { FormField, OptionPicker, DriveFiles, ComboInput, PhotoViewer },
  props: { cfg: { type: Object, required: true }, properties: { type: Array, required: true }, units: { type: Array, required: true },
    housekeepers: { type: Array, required: true }, requests: { type: Array, required: true }, cap: { type: Object, default: () => ({}) } },
  data() { return { STAR_WORD, addText, bookings: [], bkLoading: false, gNames: guestNames, gPhones: guestPhones, STATUS, OPEN, FILTERS, filter: 'all', view: savedView(), search: '', rv: null, add: null, busy: false, today: myDay(), rosterCache: {}, payStat: {}, payLoading: false }; },
  computed: {
    // 3 Dec 2026 (Khairul): no Table | Cards switch on phones; the saved choice is kept for bigger screens
    isPhone() { return screenSize.phone; },
    shownView() { return this.isPhone ? 'cards' : this.view; },
    shown() {
      const q = this.search.trim().toLowerCase();
      const list = this.requests.filter(r => inFilter(r, this.filter)
        && (!q || [r.unitCode, r.propertyName, r.tenantName].some(x => String(x || '').toLowerCase().includes(q))));
      // 2 Dec 2026: newest created first (a request still being saved has no time yet, so it goes on top)
      const ms = r => (r.createdAt?.toMillis ? r.createdAt.toMillis() : r.createdAt ? Date.parse(r.createdAt) || 0 : Infinity);
      return list.sort((a, b) => ms(b) - ms(a) || (b.date || '').localeCompare(a.date || ''));
    },
    filterOptions() { return FILTERS.map(f => ({ value: f.key, label: f.label + ' (' + this.countOf(f.key) + ')' })); },
    slotOptions() { return this.cfg.slots.map(s => ({ value: s.id, label: s.label + (s.time ? ' (' + s.time + ')' : '') })); },
    typeOptions() { return this.cfg.types.map(t => ({ value: t.id, label: `${t.label} (${addText(t)}, ${t.points} pts)` })); },
    propOptions() { return [{ value: '', label: 'Choose the property' }, ...this.properties.map(p => ({ value: p.id, label: p.name }))]; },
    // "Find the tenant": name (or booking no. until the name is in), then phone, booking no., unit, property
    // Name box: current stays whose name has what is typed. Phone box: whose phone digits have the typed digits.
    nameOpts() {
      const q = String(this.add?.tenantName || '').trim().toLowerCase(); if (!q) return [];
      return this.bookings.filter(b => (this.gNames[b.id] || '').toLowerCase().includes(q))
        .map(b => ({ key: b.id, value: this.gNames[b.id], hint: [this.gPhones[b.id], b.bookingNo, b.unitCode || b.unitId, b.propertyName].filter(Boolean).join(' · ') }));
    },
    phoneOpts() {
      const q = String(this.add?.phone || '').replace(/\D/g, ''); if (q.length < 3) return [];
      return this.bookings.filter(b => (this.gPhones[b.id] || '').replace(/\D/g, '').includes(q))
        .map(b => ({ key: b.id, value: q, hint: [this.gPhones[b.id], this.gNames[b.id], b.bookingNo, b.unitCode || b.unitId, b.propertyName].filter(Boolean).join(' · ') }));
    },
    unitOptions() { return [{ value: '', label: 'Choose the unit' }, ...this.units.filter(u => u.propertyId === this.add?.propertyId).map(u => ({ value: u.id, label: u.unitCode }))]; },
    // Roster of the review's day: who is on duty at this property (and which shift)
    onDuty() {
      if (!this.rv) return {};
      const out = {};
      for (const e of this.rosterCache[this.rv.date] || []) if (e.propertyId === this.rv.r.propertyId) out[e.uid] = (out[e.uid] ? out[e.uid] + ', ' : '') + this.shiftLabel(e.shift);
      return out;
    },
    // On duty here first (with their shift), then everyone else; plus jobs they already have that day
    whoOptions() {
      const jobs = uid => this.requests.filter(r => r.id !== this.rv?.r.id && r.assignedUid === uid && r.date === this.rv?.date && r.status === 'assigned').length;
      const list = this.housekeepers.map(p => {
        const duty = this.onDuty[p.uid], n = jobs(p.uid);
        return { value: p.uid, label: p.name + (duty ? ` · on duty here (${duty})` : '') + (n ? ` · ${n} ${n === 1 ? 'job' : 'jobs'} that day` : ''), duty: !!duty, name: p.name };
      }).sort((a, b) => (b.duty - a.duty) || a.name.localeCompare(b.name));
      // Someone assigned before who is no longer a housekeeper
      if (this.rv?.r.assignedUid && !list.some(o => o.value === this.rv.r.assignedUid)) list.push({ value: this.rv.r.assignedUid, label: this.rv.r.assignedName || 'Former staff' });
      return [{ value: '', label: 'Choose the housekeeper' }, ...list];
    },
    dutyNote() {
      const n = Object.keys(this.onDuty).length;
      return n ? `${n} ${n === 1 ? 'housekeeper is' : 'housekeepers are'} on duty at this property that day (listed first).` : 'Nobody is on the roster at this property that day.';
    }
  },
  watch: {
    'rv.date'(d) { if (d) this.loadDay(d); this.checkFull(); },
    // Show when the chosen session is already full
    'rv.slotId'() { this.checkFull(); }, rosterCache() { this.checkFull(); }, requests() { this.checkFull(); this.loadPayStats(); }
  },
  mounted() { this.loadPayStats(); },
  methods: {
    dayLabel,
    // 7 Dec 2026: 'bank' (bank transfer on the tenant portal) works like 'qr': paid after a housekeeper is assigned, checked on Offline Payments
    online: r => r.payMethod === 'qr' || r.payMethod === 'bank',
    wayOf: r => (r.payMethod === 'bank' ? 'bank transfer' : 'QR'),
    paidQr: r => (r.payMethod === 'qr' || r.payMethod === 'bank') && !!r.offlinePaymentId,
    sourceText(r) { return r.source === 'portal' ? 'Tenant portal' : r.source === 'staff' ? 'Added by ' + (r.createdByName || 'staff') : 'Tenant link (old)'; },
    // Free places in a session: { cap, used } (roster of that day must be loaded)
    room(pid, date, slotId, skip) {
      const hk = new Set(this.housekeepers.map(p => p.uid));
      return { cap: slotCap(capOf(this.cap[pid], date), this.rosterCache[date] || [], hk, pid, slotId), used: usedFor(this.requests, pid, date, slotId, skip) };
    },
    fullText(pid, date, slotId, skip) {
      const { cap, used } = this.room(pid, date, slotId, skip);
      if (used < cap) return '';
      const slot = this.cfg.slots.find(s => s.id === slotId)?.label || 'This session';
      return cap ? `${slot} on ${dayLabel(date)} is full at this property (${used} of ${cap} booked).` : `${slot} on ${dayLabel(date)} has no places at this property (nobody on the duty calendar, or the limit is 0).`;
    },
    // Only when the day or time is being changed: a request already in its session keeps its place
    checkFull() {
      const v = this.rv; if (!v) return;
      v.full = v.date && v.slotId && OPEN.includes(v.r.status) && (v.date !== v.r.date || v.slotId !== v.r.slotId) && this.rosterCache[v.date] ? this.fullText(v.r.propertyId, v.date, v.slotId, v.r.id) : '';
    },
    // 8 Dec 2026: the tenant's review (cleaningRequests.tenantReview), 1 to 5 stars; 1 or 2 = low
    starsOf(r) { const n = Number(r.tenantReview?.stars); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0; },
    starText(r) { const n = this.starsOf(r); return '★'.repeat(n) + '☆'.repeat(5 - n); },
    lowRating(r) { const n = this.starsOf(r); return n > 0 && n <= 2; },
    reviewPhotos(r) { return (Array.isArray(r.tenantReview?.photos) ? r.tenantReview.photos : []).filter(f => /^https:\/\/drive\.google\.com\//.test(f?.url || '')); },
    reviewWhen(r) {
      const t = r.tenantReviewAt, d = t?.toDate ? t.toDate() : t ? new Date(t) : null;
      return d && !isNaN(d) ? d.toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    },
    // The review photos (data: URLs; PhotoViewer shows nothing else). Read through api/drive.js kind 'cleaning-reviews' as Drive's
    // resized WebP copy: 600 px for the squares, 1600 px only when one is opened. One after another; the popup may close meanwhile.
    async loadReviewPics(r) {
      const ids = this.reviewPhotos(r).map(f => driveId(f.url)).filter(Boolean);
      if (!ids.length) return;
      const v = this.rv; v.picsLoading = true; v.picsError = '';
      const toData = async u => { const blob = await (await fetch(u)).blob(); URL.revokeObjectURL(u); return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); }); };
      const pics = [];
      for (const id of ids) {
        try { pics.push({ id, data: await toData(await fileBlob('cleaning-reviews', id, '', 600)), big: false }); }
        catch (e) { console.warn('Review photo:', e); v.picsError = 'A photo could not be loaded.'; }
        if (this.rv !== v) return;
      }
      v.pics = pics; v.picsLoading = false;
    },
    // Opens a photo at once (the small copy), then swaps in the 1600 px WebP when it arrives
    async openPic(i) {
      const v = this.rv, p = v.pics[i]; v.picAt = i;
      if (p.big) return;
      p.big = true;
      try { const data = await (async u => { const blob = await (await fetch(u)).blob(); URL.revokeObjectURL(u); return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); }); })(await fileBlob('cleaning-reviews', p.id, '', 1600)); if (this.rv === v) p.data = data; }
      catch (e) { p.big = false; console.warn('Review photo:', e); }
    },
    setView(v) { this.view = v; try { localStorage.setItem(VIEW_KEY, v); } catch (_) {} },
    countOf(f) { return this.requests.filter(r => inFilter(r, f)).length; },
    shiftLabel(s) { return s === 'full' ? 'Full day' : this.cfg.slots.find(x => x.id === s)?.label || s; },
    async loadDay(d) {
      if (this.rosterCache[d] || !this.rv) return;
      this.rv.rosterLoading = true;
      try { const r = await loadRoster([d]); this.rosterCache = { ...this.rosterCache, [d]: r[d] || [] }; }
      catch (e) { console.warn('Roster:', e); }
      if (this.rv) this.rv.rosterLoading = false;
    },
    openReview(r) {
      this.rv = { r, date: r.date, slotId: r.slotId, typeId: r.typeId, uid: r.assignedUid || '', rejecting: false, reason: '', doneMode: false, doneNote: '', error: '', rosterLoading: false, payStatus: '', payOpen: false, full: '', pics: [], picAt: null, picsLoading: false, picsError: '' };
      this.loadDay(r.date);
      this.loadPayStatus(r);
      this.loadReviewPics(r);
    },
    // 2 Dec 2026: Paid = Finance ticked the QR payment Checked on Offline Payments
    isPaid(r) { return this.online(r) && !!r.offlinePaymentId && this.payStat[r.offlinePaymentId] === 'Checked'; },
    // "QR · RM 100.00" / "Bank transfer · RM 100.00" / "Cash after cleaning · RM 100.00"
    payLine(r) {
      const amt = Number.isFinite(r.amount) ? ' · RM ' + r.amount.toFixed(2) : '';
      const w = r.payMethod === 'bank' ? 'Bank transfer' : 'QR';
      return (this.online(r) ? (this.isPaid(r) ? w : r.offlinePaymentId && this.payStat[r.offlinePaymentId] === 'Rejected' ? w + ', receipt rejected (tenant pays again)' : r.offlinePaymentId ? w + ', paid (to check)' : r.status === 'assigned' ? w + ', waiting for the tenant to pay' : w + ', pays after you assign') : 'Cash after cleaning') + amt;
    },
    // The Offline Payments status of every QR payment not yet Checked (read again when the list changes; Checked ones stay).
    // No access to Offline Payments: nothing shows, as before.
    async loadPayStats() {
      if (this.payLoading) return;
      const ids = [...new Set(this.requests.filter(r => this.online(r) && r.offlinePaymentId && this.payStat[r.offlinePaymentId] !== 'Checked').map(r => r.offlinePaymentId))].slice(0, 100);
      if (!ids.length) return;
      this.payLoading = true;
      const got = await Promise.all(ids.map(id => getDoc(doc(db, 'offlinePayments', id)).then(s => [id, s.exists() ? s.data().status || 'Pending' : '']).catch(() => [id, ''])));
      this.payStat = { ...this.payStat, ...Object.fromEntries(got.filter(([, v]) => v)) };
      this.payLoading = false;
    },
    // The QR payment's status on Offline Payments (Pending / Checked). Not everyone may read Offline Payments: then it stays blank.
    async loadPayStatus(r) {
      if (!this.online(r) || !r.offlinePaymentId) return;
      try {
        const s = await getDoc(doc(db, 'offlinePayments', r.offlinePaymentId));
        if (s.exists()) this.payStat = { ...this.payStat, [r.offlinePaymentId]: s.data().status || 'Pending' };
        if (this.rv?.r.id === r.id && s.exists()) { this.rv.payStatus = s.data().status || 'Pending'; this.rv.payOpen = true; }
      } catch { /* no access: "Sent to Offline Payments" shows */ }
    },
    async assign() {
      const v = this.rv; v.error = '';
      const name = this.housekeepers.find(p => p.uid === v.uid)?.name || (v.uid === v.r.assignedUid ? v.r.assignedName : '');
      const changedPerson = v.uid !== v.r.assignedUid;
      if (v.full && !(await askConfirm({ title: 'This session is full', message: v.full + ' Assign it anyway?', confirmText: 'Assign anyway' }))) return;
      this.busy = true;
      try {
        await assignRequest(v.r, { uid: v.uid, name, date: v.date, slotId: v.slotId, typeId: v.typeId }, this.cfg, me);
        // Tell the housekeeper (best effort)
        if (changedPerson) notifyUser({ recipientUid: v.uid, title: `Cleaning: ${v.r.unitCode}, ${dayLabel(v.date)}`, message: `${v.r.propertyName} · ${this.cfg.slots.find(s => s.id === v.slotId)?.label || ''}`, type: 'cleaning', link: MY_TASKS_PATH, refId: v.r.id }).catch(() => {});
        toast(v.r.status === 'assigned' ? 'Changes saved' : `Assigned to ${name}`);
        this.rv = null;
      } catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'assign the cleaning'); }
      this.busy = false;
    },
    async close(status) {
      const v = this.rv; v.error = '';
      if (status === 'cancelled' && this.paidQr(v.r) && !(await askConfirm({ title: 'Cancel a paid cleaning?', message: 'The tenant already paid. Tenants cannot get a refund on the portal, so sort out the refund with Finance yourself.', confirmText: 'Cancel cleaning', danger: true }))) return;
      this.busy = true;
      try { await closeRequest(v.r, status, v.reason, me); toast(status === 'rejected' ? 'Request rejected' : 'Cleaning cancelled'); this.rv = null; }
      catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'update the request'); }
      this.busy = false;
    },
    async done() {
      const v = this.rv; v.error = '';
      this.busy = true;
      try { await markDone(v.r, v.doneNote, me); toast('Marked done'); this.rv = null; }
      catch (e) { v.error = e.message && !e.code ? e.message : friendlyError(e, 'mark it done'); }
      this.busy = false;
    },
    openAdd() {
      this.loadBk();
      this.add = { bookingRef: '', propertyId: '', unitId: '', tenantName: '', phone: '', date: '', slotId: this.cfg.slots[0]?.id || '', typeId: this.cfg.types[0]?.id || '', notes: '', error: '' };
    },
    // Current bookings for "Find the tenant" (lib/booking-search.js: read once, kept 5 minutes; names and phones fill in behind)
    async loadBk() {
      if (this.bookings.length) return;
      this.bkLoading = true;
      try { this.bookings = (await loadAllBookings()).filter(b => b.stay === 'Current'); } catch (e) { this.bookings = []; }
      this.bkLoading = false;
    },
    pickBooking(o) {
      const b = this.bookings.find(x => x.id === o.key), f = this.add; if (!b || !f) return;
      f.propertyId = b.propertyId || ''; f.unitId = b.unitId || '';
      f.tenantName = this.gNames[b.id] || f.tenantName; f.phone = this.gPhones[b.id] || f.phone; f.bookingRef = b.bookingNo || b.id;
    },
    clearBooking() { Object.assign(this.add, { bookingRef: '', propertyId: '', unitId: '', tenantName: '', phone: '' }); },
    async saveAdd() {
      const f = this.add; f.error = '';
      const p = this.properties.find(x => x.id === f.propertyId), u = this.units.find(x => x.id === f.unitId);
      this.busy = true;
      try {
        // A full session: ask first (option A, 2 Dec 2026)
        if (f.propertyId && f.date && f.slotId) {
          if (!this.rosterCache[f.date]) { const r = await loadRoster([f.date]); this.rosterCache = { ...this.rosterCache, [f.date]: r[f.date] || [] }; }
          const full = this.fullText(f.propertyId, f.date, f.slotId);
          if (full && !(await askConfirm({ title: 'This session is full', message: full + ' Add the request anyway?', confirmText: 'Add anyway' }))) { this.busy = false; return; }
        }
        await addRequest({ ...f, propertyName: p?.name, unitCode: u?.unitCode }, this.cfg, me); toast('Request added'); this.add = null; }
      catch (e) { f.error = e.message && !e.code ? e.message : friendlyError(e, 'add the request'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.hk-paid { margin-left: 6px; }
/* 8 Dec 2026: the tenant's review stars (gold; 1 or 2 stars in red) */
/* gold in every view (the cards' grey small text and the phone card's .mc-sub would win otherwise) */
.hk-stars, .hk-rc small.hk-stars, .hk-rc .mc-sub.hk-stars, td .small.hk-stars { color: #e0a526; letter-spacing: 1px; font-weight: 600; }
.hk-stars.low, .hk-rc small.hk-stars.low, .hk-rc .mc-sub.hk-stars.low, td .small.hk-stars.low { color: var(--red, #c0392b); }
.hk-stars .hk-soft { letter-spacing: 0; font-weight: 500; margin-left: 6px; }
.hk-review { display: grid; gap: 8px; margin-bottom: 16px; padding: 12px 14px; border: 1px solid #f0e2c8; border-radius: 12px; background: #fffaf0; font-size: 14px; }
.hk-review.low { border-color: color-mix(in srgb, var(--red, #c0392b) 35%, #fff); background: var(--red-soft, #fdebe6); }
.hk-review.none { background: var(--head, #f6f7f9); border-color: var(--border); color: var(--text-2); }
.hk-review-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.hk-stars.big { font-size: 18px; }
.hk-review-when { margin-left: auto; color: var(--text-2); font-size: 13px; }
.hk-review-text { margin: 0; font-size: 15px; white-space: pre-line; overflow-wrap: anywhere; }
.hk-tag-low { padding: 1px 8px; border-radius: 20px; background: var(--red, #c0392b); color: #fff; font-size: 12px; font-weight: 600; }
/* Done: the unit photos as a quiet grey box (the Files card inside without its own border and title) */
.hk-unit-pics { padding: 10px 12px; border-radius: 10px; background: var(--head, #f6f7f9); }
.hk-unit-pics :deep(.drive.ro) { border: 0; padding: 0; background: none; margin: 0; }
.hk-unit-pics :deep(.drive.ro .d-head) { display: none; }
.hk-rv-thumbs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.hk-rv-thumb { width: 84px; height: 84px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--hover); cursor: zoom-in; }
.hk-rv-thumb:hover { border-color: var(--accent); }
.hk-rv-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
/* Clickable rows (2 Dec 2026) */
.hk-row { cursor: pointer; transition: background-color .15s ease; }
.hk-row:hover > td { background: var(--accent-soft); }
.hk-row:hover > td:first-child { box-shadow: inset 3px 0 0 var(--accent); }
.hk-go-cell { width: 48px; text-align: right; }
.hk-go { display: inline-grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; color: var(--text-2);
  font-size: 22px; line-height: 1; cursor: pointer; transition: color .15s ease, transform .15s ease, background .15s ease; }
.hk-row:hover .hk-go { color: var(--accent); transform: translateX(2px); }
.hk-go:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.hk-paylink { display: block; width: max-content; margin-top: 4px; font-size: 13px; color: var(--accent); }   /* under the Paid pill (2 Dec 2026) */
.hk-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.hk-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hk-tools .hk-q { width: 280px; max-width: 100%; }
.hk-filter { width: 220px; max-width: 100%; }
.hk-filter :deep(.op-btn) { width: 100%; }
.hk-filter :deep(.op-val) { max-width: none; display: block; }
.hk-filter :deep(.op-pop) { width: 100%; max-width: none; }
.hk-soft { color: var(--text-2); }
.hk-notes { white-space: pre-line; overflow-wrap: anywhere; max-width: 280px; }
.hk-rv { max-width: 640px; }
/* Add a request (2 Dec 2026) */
.hk-add { max-width: 820px; }
.hk-add .hk-add-first { border-top: 0; padding-top: 0; margin-top: 4px; }
.hk-find-on { margin: -4px 0 4px; font-size: 13px; color: var(--green); font-weight: 600; }
.hk-linkbtn { border: 0; background: none; padding: 0 0 0 6px; font: inherit; font-weight: 600; color: var(--accent); cursor: pointer; text-decoration: underline; }
.hk-add-3 { grid-template-columns: 1fr 1fr 1.4fr; }
.hk-add-h { margin: 14px 0 8px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 14px; font-weight: 700; }
.hk-add-notes { margin-top: 4px; }
/* Table | Cards switch (global .seg.slide) */
.hk-view { width: 160px; flex: none; margin: 0; border: 1px solid var(--border); background: var(--surface, #fff); }
/* Cards: long, one per row (2 Dec 2026) */
.hk-none { padding: 16px; color: var(--text-2); }
.hk-cards { display: grid; gap: 12px; }
.hk-rc { display: grid; grid-template-columns: 170px minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 1fr) 170px; align-items: center; gap: 16px;
  padding: 20px 22px; border: 1px solid var(--border); border-left: 3px solid var(--border); border-radius: 12px; background: var(--surface, #fff);
  font: inherit; font-size: 14px; color: var(--text); text-align: left; cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease; }
.hk-rc:hover { border-color: color-mix(in srgb, var(--accent) 35%, var(--border)); border-left-color: var(--accent); box-shadow: 0 4px 14px rgba(0,0,0,.06); }
.hk-rc:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.hk-rc > div { min-width: 0; }
.hk-rc > div > span { display: block; font-size: 12px; color: var(--text-2); margin-bottom: 4px; }
.hk-rc p { margin: 0; overflow-wrap: anywhere; }
.hk-rc small { display: block; margin-top: 3px; font-size: 13px; color: var(--text-2); }
.hk-rc-when b { font-size: 15px; }
.hk-rc-end { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.hk-rc-end small { margin-top: 4px; }
.hk-rc-go { font-size: 22px; line-height: 1; color: var(--text-2); transition: color .15s ease, transform .15s ease; }
.hk-rc:hover .hk-rc-go { color: var(--accent); transform: translateX(2px); }
@media (max-width: 1000px) {
  .hk-rc { grid-template-columns: 1fr 1fr; gap: 10px 16px; }
  .hk-rc-when { grid-column: 1; } .hk-rc-end { grid-column: 2; grid-row: 1; }
}
@media (max-width: 560px) { .hk-rc { grid-template-columns: 1fr; } .hk-rc-end { grid-column: 1; grid-row: auto; } }
/* 3 Dec 2026: phones: the short card (.hk-m, laid out by the shared .mc styles in app.css) replaces the labelled columns */
.hk-m { display: none; }
@media (max-width: 600px) {
  .hk-rc { grid-template-columns: minmax(0, 1fr); padding: 12px 14px; }
  .hk-rc > div:not(.hk-m) { display: none; }
  .hk-rc > .hk-m { display: grid; }
  .hk-rc > .hk-m > .hk-rc-go { display: block; margin: 0; font-size: 22px; }
}
@media (prefers-reduced-motion: reduce) { .hk-rc, .hk-rc-go { transition: none; } .hk-rc:hover .hk-rc-go { transform: none; } }
.hk-rv-h { margin: 4px 0 10px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 14px; font-weight: 700; }
.hk-rv-form { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
.hk-rv-form .wide { grid-column: 1 / -1; }
.hk-rv-form :deep(.op), .hk-rv-form :deep(.op-btn) { width: 100%; }
.hk-rv-form :deep(.op-val) { max-width: none; display: block; }
.hk-rv-form :deep(.op-pop) { width: 100%; max-width: none; }
.hk-rv-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
.hk-rv-name { flex: 1; min-width: 0; }
.hk-rv-name h2 { margin: 0; }
.hk-rv-name .hk-soft { font-size: 14px; margin-top: 2px; }
.hk-rv-head .pill { margin-top: 4px; }
.hk-rv-when { padding: 12px 14px; border-radius: 10px; background: var(--head, #f6f7f9); margin-bottom: 14px; font-size: 14px; }
.hk-rv-day { font-size: 16px; font-weight: 700; margin-bottom: 2px; }
.hk-rv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 20px; margin-bottom: 16px; }
.hk-rv-item { min-width: 0; display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
.hk-rv-item.wide { grid-column: 1 / -1; }
.hk-rv-item > span { font-size: 12px; color: var(--text-2); }
.hk-rv-item b { font-weight: 600; overflow-wrap: anywhere; }
.hk-rv-item small { font-size: 13px; color: var(--text-2); }
.hk-rv-item p { margin: 0; overflow-wrap: anywhere; }
.hk-rv-item .hk-notes { max-width: none; }
.hk-dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0 0 14px; font-size: 14px; }
.hk-dl dt { color: var(--text-2); }
.hk-dl dd { margin: 0; }
.hk-left { margin-right: auto; }
.hk-left + .hk-left { margin-right: 0; }
@media (max-width: 640px) {
  .hk-rv-grid, .hk-rv-form { grid-template-columns: 1fr; }
  .hk-dl { grid-template-columns: 1fr; gap: 2px; }
  .hk-dl dd { margin-bottom: 6px; }
}
</style>
