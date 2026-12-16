<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy"></div>

    <!-- List (Figma 254:6983) -->
    <template v-if="view === 'list'">
      <div>
        <div class="page-head">
          <div>
            <h1>Tenant Leads</h1>
            <div class="sub">{{ canAssign ? 'Log offline inquiries and assign each one to an Operations member to follow up.' : 'Log offline inquiries. A Director assigns each one to an Operations member to follow up.' }}</div>
          </div>
        </div>
        <!-- 25 Nov 2026 (Khairul): search box, status filter to its right, + Log inquiry on the far right -->
        <div class="pills-row" style="margin-bottom:16px">
        <div class="lead-tools">
        <input class="input lead-search" type="search" v-model="search" placeholder="Search inquiry, name, looking for, source or assigned to" aria-label="Search tenant leads">
        <OptionPicker v-model="filter" :options="FILTERS.map(f => ({ value: f.key, label: `${f.label} · ${count(f.key)}` }))" label="Status" />
        </div>
        <button class="btn btn-primary" v-if="canLog" data-tour="leads-new" @click="openNew()">+ Log inquiry</button>
        </div>
        <section class="card">
          <Paged :items="shown()" v-slot="{ pageRows }">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Inquiry</th><th>Name</th><th>Looking for</th><th>Source</th><th>Assigned to</th><th>Status</th><th>Updated</th><th></th></tr></thead>
              <tbody>
                <template v-for="ld in pageRows" :key="ld.id">
                  <!-- 25 Nov 2026 (Khairul): the whole row opens the inquiry; chevron instead of View / Assign (assigning stays in the drop-down) -->
                  <tr class="clickable m-row" @click="go('lead', ld.id)">
                    <td>{{ ld.id }}</td>
                    <td>
                      <span v-if="canSeeContact(ld)">{{ ld.contactName || '—' }}</span>
                      <span v-else class="masked">Hidden</span>
                      <div class="ten-id" v-if="ld.tenantId">{{ ld.tenantId }}</div>
                    </td>
                    <td>{{ ld.lookingFor }}</td>
                    <td>{{ ld.source }}</td>
                    <td>
                      <template v-if="!ld.assignedTo && canAssign">
                        <select class="select assign-sel" aria-label="Assign to" @click.stop @change="assign(ld, $event.target.value)" :disabled="busy">
                          <option value="">{{ staff.length ? 'Choose staff' : 'No Operations staff yet' }}</option>
                          <template v-for="s in staff" :key="s.uid"><option :value="s.uid">{{ s.name }}</option></template>
                        </select>
                      </template>
                      <span v-show="ld.assignedTo">{{ ld.assignedTo }}</span>
                      <span class="muted" v-show="!ld.assignedTo && !canAssign">Waiting for a Director</span>
                    </td>
                    <td><span class="pill lead-pill" :class="STATUS[ld.status][1]">{{ STATUS[ld.status][0] }}</span></td>
                    <td>{{ short(ld.updated) }}</td>
                    <td class="chev-col"><ViewChevron :label="`Open inquiry ${ld.id}`" @click.stop="go('lead', ld.id)" /></td>
                    <!-- 3 Dec 2026 (Khairul): phone card (shared .mc styles in app.css) -->
                    <td class="ct-m"><div class="mc"><div class="mc-body">
                      <div class="mc-top"><span class="mc-title"><template v-if="canSeeContact(ld)">{{ ld.contactName || '—' }}</template><span class="masked" v-else>Hidden</span></span><span class="mc-tags"><span class="pill lead-pill" :class="STATUS[ld.status][1]">{{ STATUS[ld.status][0] }}</span></span></div>
                      <div class="mc-sub">{{ [ld.id, ld.source, ld.tenantId].filter(Boolean).join(' · ') }}</div>
                      <div class="mc-sub" v-if="ld.lookingFor">{{ ld.lookingFor }}</div>
                      <select class="select m-assign" aria-label="Assign to" v-if="!ld.assignedTo && canAssign" @click.stop @change="assign(ld, $event.target.value)" :disabled="busy">
                        <option value="">{{ staff.length ? 'Assign to…' : 'No Operations staff yet' }}</option>
                        <option v-for="s in staff" :key="s.uid" :value="s.uid">{{ s.name }}</option>
                      </select>
                      <div class="mc-line"><b v-if="ld.assignedTo">{{ ld.assignedTo }}</b><span class="muted" v-else>{{ canAssign ? 'Not assigned' : 'Waiting for a Director' }}</span><span class="muted">{{ `Updated ${short(ld.updated)}` }}</span></div>
                    </div><ViewChevron :label="`Open inquiry ${ld.id}`" @click.stop="go('lead', ld.id)" /></div></td>
                  </tr>
                </template>
                <SkeletonRows v-if="loading && !shown().length" table :cols="8" />
                <tr v-show="!loading && !shown().length"><td colspan="8" class="muted">{{ search.trim() ? 'No inquiries match this search.' : 'No inquiries here.' }}</td></tr>
              </tbody>
            </table>
          </div>
          </Paged>
        </section>
        <p class="page-note">Names and contact details are shown only to the staff member who logged the inquiry, the assigned staff member, Accounting and the Directors.</p>
      </div>
    </template>

    <!-- Log inquiry (Figma 254:7235). 16 Nov 2026: a centred popup over the list instead of its own page -->
    <template v-if="newOpen">
      <div class="drawer-back" @click="closeNew()"></div>
      <aside class="drawer wide" role="dialog" aria-label="Log inquiry" v-esc="() => !nextOpen && closeNew()">
        <div class="drawer-head">
          <div><h2>Log inquiry</h2>
            <div class="help" style="margin-top:2px">{{ canAssign ? 'Record an offline inquiry and assign it to an Operations member.' : 'Record an offline inquiry. A Director assigns it.' }}</div></div>
          <div class="head-tools">
            <button class="btn info-btn" type="button" @click="nextOpen = true" aria-label="What happens next" title="What happens next">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </button>
            <button type="button" class="icon-btn" @click="closeNew()" aria-label="Close">×</button>
          </div>
        </div>
        <div class="drawer-body">
        <div class="notice error" v-show="formError">{{ formError }}</div>
        <div>
          <div class="form-card in-pop">
            <section>
              <h2>Inquiry</h2>
              <div class="grid-fields">
                <FormField id="lLooking" label="Looking for" req v-model="form.lookingFor" placeholder="e.g. Monthly rental, 2 bedrooms, Ampang" />
                <div class="field"><label>Property</label>
                  <PropertyPicker block class="fld-pick" v-model="form.propertyId" :properties="properties" :before="[{ value: '', label: 'Any property (optional)' }]" /></div>
                <div class="field"><label for="lSource">Source</label>
                  <OptionPicker class="fld-pick" v-model="form.source" :options="SOURCES.map(x => ({ value: x, label: x }))" label="Source" /></div>
                <FormField id="lBudget" label="Budget" v-model="form.budget" placeholder="e.g. RM 2,200 a month" />
                <FormField id="lView" label="Preferred viewing" type="date" v-model="form.viewing" />
              </div>
            </section>
            <section>
              <h2>Customer</h2>
              <div class="grid-fields">
                <FormField id="lName" label="Name" req v-model="form.contactName" placeholder="e.g. Prospect A" />
                <FormField id="lPhone" label="Phone" req v-model="form.phone" inputmode="tel" placeholder="e.g. 012-345 6789" />
                <FormField id="lEmail" label="Email" type="email" v-model="form.email" placeholder="e.g. name@example.com" />
              </div>
              <p class="help" v-if="known">{{ `This phone number belongs to existing tenant ${known.id}. The inquiry will be linked to them.` }}</p>
            </section>
            <section v-if="canAssign">
              <h2>Assign to</h2>
              <div class="field" style="max-width:340px;margin:0"><label for="lAssign" :class="{ req: staff.length }">Operations member</label>
                <!-- 16 Nov 2026: no one is picked for you; choosing someone is required (unless there are no Operations staff yet) -->
                <OptionPicker class="fld-pick" v-model="form.assignedTo" :options="staff.map(x => ({ value: x.uid, label: x.name }))" label="Operations member" placeholder="Select one" searchable />
                <span class="help" v-show="!staff.length">No Operations staff yet. Save it unassigned and assign it later.</span></div>
            </section>
            <section>
              <h2>Status</h2>
              <div class="status-opts">
                <template v-for="k in PICKABLE" :key="k">
                  <button type="button" class="status-opt" :class="{ on: form.status === k }" @click="form.status = form.status === k ? 'new' : k">{{ STATUS[k][0] }}</button>
                </template>
              </div>
            </section>
            <section>
              <h2>Note</h2>
              <textarea class="input" style="height:80px" v-model="form.note" placeholder="e.g. Walked in, wants to view this weekend" aria-label="Note"></textarea>
            </section>
          </div>
        </div>
        </div>
        <div class="drawer-foot">
          <button class="btn" @click="closeNew()">Cancel</button>
          <button class="btn btn-primary" @click="saveNew()" :disabled="busy">{{ busy ? 'Saving…' : canAssign ? 'Save and assign' : 'Save' }}</button>
        </div>
      </aside>
    <div class="modal-back" v-if="nextOpen" @click.self="nextOpen = false" v-esc="() => { nextOpen = false }">
      <div class="modal" role="dialog" aria-label="What happens next" style="max-width:520px;width:calc(100% - 32px)">
        <h2>What happens next</h2>
        <div class="next-list">
          <p v-if="!canAssign">- A Director assigns it to an Operations member.</p>
          <p>- The assigned Operations member sees the inquiry in their Tenant leads list.</p>
          <p>- They update the status after each follow-up, from a computer or phone.</p>
          <p>- When the customer pays, Create booking saves them as a tenant and makes the booking.</p>
        </div>
        <div class="modal-foot"><button class="btn" @click="nextOpen = false">Close</button></div>
      </div>
    </div>
    </template>

    <!-- One inquiry -->
    <template v-if="view === 'lead' && lead">
      <div>
        <button class="back" @click="go('list')">← Back to Tenant leads</button>
        <div class="page-head">
          <div>
            <h1>{{ `${lead.id} · ${lead.lookingFor}` }}</h1>
            <div class="sub">{{ `${lead.source} · logged by ${lead.loggedBy} on ${short(lead.created)}` }}</div>
          </div>
          <div class="head-tools">
            <span class="pill" :class="STATUS[lead.status][1]">{{ STATUS[lead.status][0] }}</span>
            <button class="btn btn-primary" v-if="canBook(lead)" @click="$router.push({ path: '/Portfolio/bookings/new', query: { lead: lead.id } })">Create booking</button>
          </div>
        </div>
        <div class="side-grid">
          <div class="form-card">
            <section class="card" v-if="lead.bookingId && !booking"><div class="card-head"><h2>Booking</h2><span class="muted">{{ lead.bookingId }}</span></div><p class="muted">This booking was deleted (cancelled, then deleted for good on Portfolio › Bookings).</p></section>
            <section class="card" v-if="booking">
              <div class="card-head"><h2>Booking</h2><span class="muted">{{ booking.id }}</span></div>
              <!-- 16 Nov 2026: saved before payment; finished from New booking -->
              <div class="notice warn" v-if="booking.status === 'pending'" style="margin-bottom:10px">Awaiting payment: the unit is held. Once paid, <RouterLink :to="{ path: '/Portfolio/bookings/new', query: { resume: booking.id } }">continue to payment</RouterLink> to finish the booking.</div>
              <div class="kv" v-if="booking.status === 'cancelled'"><span>Status</span><span>{{ `Cancelled${booking.cancelledReason ? ': ' + booking.cancelledReason : ''}` }}</span></div>
              <div class="kv"><span>Unit</span><span>{{ `${booking.propertyName} · ${booking.unitCode}` }}</span></div>
              <div class="kv"><span>Stay</span><span>{{ `${full(booking.arrival)} to ${full(booking.departure)} · ${booking.nights} nights` }}</span></div>
              <div class="kv"><span>Type</span><span>{{ leaseLabel(bookingNights(booking)) }}</span></div>
              <template v-if="booking.longTerm">
                <div class="kv"><span>Monthly rent</span><span>{{ rm(booking.monthlyRent) }}</span></div>
                <div class="kv" v-if="depositOf(booking) > 0"><span>Security deposit</span><span>{{ rm(depositOf(booking)) }}</span></div>
              </template>
              <div class="kv" v-else-if="booking.amount"><span>Total paid</span><span>{{ rm(booking.amount) }}</span></div>
              <div class="kv"><span>Payments</span><span>Accounting › Offline Payments</span></div>
              <div class="kv" v-if="booking.ezeeReservationNo"><span>eZee reservation no.</span><span>{{ booking.ezeeReservationNo }}</span></div>
              <div class="ezee-add" v-else>
                <label for="addEzee">eZee reservation no. (not added yet)</label>
                <div><input class="input" id="addEzee" v-model="ezeeAdd" placeholder="Once it is keyed into eZee"><button class="btn" @click="saveEzee()" :disabled="busy">Add</button></div>
              </div>
            </section>
            <section class="card">
              <div class="card-head"><h2>Update this inquiry</h2></div>
              <div class="field" style="max-width:340px"><label for="uAssign">Assigned to</label>
                <OptionPicker class="fld-pick" v-model="upd.assignedToUid" :disabled="!canAssign" :options="[{ value: '', label: canAssign && !staff.length ? 'No Operations staff yet' : 'Not assigned' }, ...(lead.assignedToUid && !staff.some(x => x.uid === lead.assignedToUid) ? [{ value: lead.assignedToUid, label: lead.assignedTo }] : []), ...staff.map(x => ({ value: x.uid, label: x.name }))]" label="Assigned to" /></div>
              <div class="field" v-if="lead.status !== 'booked'"><label>Status</label>
                <div class="status-opts">
                  <template v-for="k in PICKABLE" :key="k">
                    <button type="button" class="status-opt" :class="{ on: upd.status === k }" @click="upd.status = k">{{ STATUS[k][0] }}</button>
                  </template>
                </div></div>
              <div class="field"><label for="uNote">Follow-up note</label>
                <textarea class="input" id="uNote" v-model="upd.note" placeholder="e.g. Called back, viewing booked for Saturday"></textarea></div>
              <div class="notice error" v-show="formError && !editing">{{ formError }}</div>
              <div class="actions upd-actions"><button class="btn btn-primary" @click="saveUpdate()" :disabled="busy">Save update</button><button class="btn" v-if="updDirty" @click="discardUpdate()" :disabled="busy">Discard changes</button><span class="unsaved-note" v-show="updDirty">Unsaved changes</span></div>
            </section>
          </div>
          <section class="card">
            <div class="card-head">
              <h2>{{ tenant ? 'Tenant' : 'Customer' }}</h2>
              <button class="editlink" v-if="canEdit(lead) && !editing" @click="startEdit()">Edit</button>
            </div>
            <template v-if="canSeeContact(lead) && !editing">
              <div>
                <div class="kv" v-if="tenant"><span>Tenant ID</span><span>{{ tenant.id }}</span></div>
                <div class="kv"><span>Name</span><span>{{ who.name || '—' }}</span></div>
                <div class="kv"><span>Phone</span><span>{{ who.phone || '—' }}</span></div>
                <div class="kv"><span>Email</span><span class="wrap">{{ who.email || '—' }}</span></div>
                <template v-if="tenant">
                  <div class="kv"><span>IC / Passport</span><span>{{ tenant.icPassport || '—' }}</span></div>
                  <div class="kv"><span>Nationality</span><span>{{ tenant.nationality || '—' }}</span></div>
                  <div class="kv"><span>Stays</span><span>{{ tenantStays }}</span></div>
                </template>
              </div>
            </template>
            <template v-if="canSeeContact(lead) && editing">
              <div>
                <FormField id="eName" label="Name" v-model="edit.name" />
                <FormField id="ePhone" label="Phone" v-model="edit.phone" inputmode="tel" />
                <FormField id="eEmail" label="Email" type="email" v-model="edit.email" />
                <template v-if="tenant">
                  <FormField id="eIc" label="IC / Passport" v-model="edit.icPassport" />
                  <FormField id="eNat" label="Nationality" v-model="edit.nationality" />
                </template>
                <div class="notice error" v-show="formError">{{ formError }}</div>
                <div class="actions"><button class="btn" @click="editing = false; formError = ''">Cancel</button><button class="btn btn-primary" @click="saveEdit()" :disabled="busy">Save details</button></div>
              </div>
            </template>
            <template v-if="!canSeeContact(lead)">
              <div>
                <div class="kv"><span>Name</span><span class="masked">Hidden</span></div>
                <div class="kv"><span>Phone</span><span class="masked">Hidden</span></div>
                <div class="kv"><span>Email</span><span class="masked">Hidden</span></div>
                <p class="help">Only the staff member who logged it, the assigned staff member, Accounting and the Directors see contact details.</p>
              </div>
            </template>
            <div class="kv"><span>Property</span><span>{{ lead.propertyName || 'Any' }}</span></div>
            <div class="kv"><span>Budget</span><span>{{ lead.budget || '—' }}</span></div>
            <div class="kv"><span>Preferred viewing</span><span>{{ lead.viewing ? short(lead.viewing) : '—' }}</span></div>
            <!-- 20 Nov 2026: the note typed in Log inquiry, read-only -->
            <div class="lead-note"><span>Note</span><p>{{ leadNote(lead) || '—' }}</p></div>
            <button class="btn" style="width:100%;margin-top:12px" @click="histOpen = true">{{ `History (${lead.history.length})` }}</button>
            <!-- 16 Dec 2026: the website conversation Shortzy saved with a Website chat lead (offlineInquiries/{id}/private/chat) -->
            <button class="btn" style="width:100%;margin-top:8px" v-if="lead.chat && lead.chat.length" @click="chatOpen = true">{{ `Website chat (${lead.chat.length})` }}</button>
            <!-- 30 Nov 2026 (Khairul): Directors delete a lead that has no booking (rules Draft 1.27) -->
            <button class="btn btn-danger" style="width:100%;margin-top:8px" v-if="canDelete(lead)" @click="deleteLead()" :disabled="busy">Delete inquiry</button>
          </section>
        </div>
      </div>
    </template>

    <div class="modal-back" v-if="histOpen && lead" @click.self="histOpen = false" v-esc="() => { histOpen = false }">
      <div class="modal" role="dialog" aria-label="History" style="max-width:560px;width:calc(100% - 32px)">
        <h2>{{ `${lead.id} · History` }}</h2>
        <div class="hist" style="max-height:60vh;overflow:auto">
          <template v-for="(h, i) in lead.history.slice().reverse()" :key="i">
            <div><small>{{ `${stamp(h.at)} · ${h.by}` }}</small><span>{{ h.text }}</span></div>
          </template>
        </div>
        <div class="modal-foot"><button class="btn" @click="histOpen = false">Close</button></div>
      </div>
    </div>

    <div class="modal-back" v-if="chatOpen && lead" @click.self="chatOpen = false" v-esc="() => { chatOpen = false }">
      <div class="modal" role="dialog" aria-label="Website chat" style="max-width:560px;width:calc(100% - 32px)">
        <h2>{{ `${lead.id} · Website chat` }}</h2>
        <p class="help" v-if="lead.chatSite">{{ `The visitor chatted with Shortzy on ${lead.chatSite}.` }}</p>
        <div class="chatlog" style="max-height:60vh;overflow:auto">
          <!-- 16 Dec 2026: each message shown properly: bold, bullets, listing cards, tap buttons and form answers (no v-html) -->
          <div v-for="(m, i) in lead.chat" :key="i" :class="['cm', m.from === 'Visitor' ? 'me' : 'bot']">
            <small>{{ `${m.from}${m.at ? ' · ' + stamp(m.at) : ''}` }}</small>
            <template v-for="(bk, j) in chatBlocks(m)" :key="j">
              <dl class="cm-kv" v-if="bk.k === 'kv'"><template v-for="(r, n) in bk.rows" :key="n"><dt>{{ r[0] }}</dt><dd>{{ r[1] }}</dd></template></dl>
              <a class="cm-card" v-else-if="bk.k === 'card' && bk.url" :href="bk.url" target="_blank" rel="noopener noreferrer"><b>{{ bk.name }}</b><span v-if="bk.price">{{ bk.price }}</span><small>{{ bk.host }}</small></a>
              <div class="cm-card" v-else-if="bk.k === 'card'"><b>{{ bk.name }}</b><span v-if="bk.price">{{ bk.price }}</span></div>
              <div class="cm-chips" v-else-if="bk.k === 'chips'"><span class="cm-chips-label">{{ bk.label }}</span><span class="cm-chip" v-for="(c, n) in bk.items" :key="n">{{ c }}</span></div>
              <p :class="['cm-line', bk.k === 'li' ? 'li' : '']" v-else-if="bk.k === 'p' || bk.k === 'li'"><template v-for="(t, n) in bk.parts" :key="n"><b v-if="t.b">{{ t.t }}</b><a v-else-if="t.url" :href="t.url" target="_blank" rel="noopener noreferrer">{{ t.t }}</a><template v-else>{{ t.t }}</template></template></p>
            </template>
          </div>
        </div>
        <div class="modal-foot"><button class="btn" @click="chatOpen = false">Close</button></div>
      </div>
    </div>
  </main>
</template>

<script>
// Offline inquiries in Firestore:
//   offlineInquiries/{LD-0001}            what they want, status, who logged it, who follows up, history
//   offlineInquiries/{id}/private/main    contact name, phone, phoneKey, email (PDPA: never on the parent)
//   tenants/{TEN-0001} + private/main     made by Create booking; a returning tenant is found by phoneKey
//   offlineBookings/{offline_LD-0001}     the stay. Not in bookings: month-end reads bookings and pays from eZee.
// Create booking opens Portfolio > Bookings > New booking (/Portfolio/bookings/new, since 16 Nov 2026; the form is pages/Operations/booking-forms/ReservationForm.vue).
import { collection, doc, getDoc, getDocs, query, where, orderBy, limit, writeBatch, runTransaction,
  arrayUnion, serverTimestamp, getCountFromServer } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyPicker from '@/components/PropertyPicker.vue';
import FormField from '@/components/FormField.vue';
import { askConfirm } from '@/lib/confirm.js';
import { audit, friendlyError, loadProperties } from '@/lib/finance-data.js';
import { stateChoices, statesOf, stateOf } from '@/lib/states.js';
import { scoped, countScoped, canSee } from '@/lib/property-scope.js';
import { STATUS, CONTACT_ALL, MON, nowIso, isoOf, num, phoneKey, searchWords, findTenant, privateOf, guestContact } from '@/lib/offline.js';
// Direct service connection matching Issues.vue
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { depositOf } from '@/lib/booking-invoice.js';
import { leaseLabel, bookingNights } from '@/lib/lease-term.js';
// Who can be assigned a tenant lead: null = every active staff member (20 Nov 2026, for ease of use); base setting ['operations']
const ASSIGN_ROLES = null;   // 20 Nov 2026: the deposit is a month charge on the booking

const me = useSession();

const PICKABLE = ['interested', 'considering', 'uninterested'];   // Booked is set only by Create booking
const FILTERS = [{ key: 'all', label: 'All' }, { key: 'new', label: 'New' }, { key: 'interested', label: 'Interested (Pending payment)' },
  { key: 'considering', label: 'Considering' }, { key: 'uninterested', label: 'Uninterested' }, { key: 'booked', label: 'Booked' }];
const ASSIGNERS = ['director', 'branchDirector'];
const LOGGERS = ['director', 'branchDirector'];
const SEE_ALL = ['director', 'branchDirector', 'finance', 'it', 'operations'];   // operations: 2 Dec 2026, every lead (rules Draft 1.31)   // Branch Directors: then only their branches' leads (loadList)
const SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Referral', 'Agent', 'Website chat', 'Other'];   // Website chat: Shortzy (1 Dec 2026)
const LIST_LIMIT = 500;
const emailOk = e => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const stop = msg => Object.assign(new Error(msg), { plain: true });
const errText = (e, what) => (e.plain ? e.message : friendlyError(e, what));
const piiChanges = fields => fields.map(f => ({ field: f, old: null, new: '(changed)' }));

export default {
  components: { OptionPicker, PropertyPicker, FormField },
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the Log inquiry popup, the open inquiry's update, eZee number and
  // contact edit come back, with the list filter and search. The open inquiry is in the address (?id=). An update to an
  // inquiry someone changed in between is dropped with a warning.
  draft: {
    name: 'sales-leads', label: 'the inquiry',
    when() { const d = this.salesDraft(); return d.typed || d.filter !== 'all' || !!d.search ? d : null; },
    save() { return this.salesDraft(); },
    ready() { return !this.loading; },
    sending() { return this.busy; },
    quiet(d) { return !d.typed; },
    stamp(d) { const x = d || this.salesDraft(); return x.lead && this.lead?.id === x.lead ? this.lead.updated || '' : ''; },
    async restore(d) {
      this.filter = d.filter || 'all'; this.search = d.search || '';
      if (d.form) { if (!this.newOpen) await this.openNew(); Object.assign(this.form, d.form); }
      if (d.lead && this.lead?.id === d.lead) {
        if (d.upd) this.upd = { ...this.upd, ...d.upd };
        this.ezeeAdd = d.ezeeAdd || '';
        if (d.edit) { this.startEdit(); Object.assign(this.edit, d.edit); }
      }
    },
    discard() {
      if (this.newOpen && this.newStart) this.form = JSON.parse(this.newStart);
      if (this.lead) { this.discardUpdate(); this.ezeeAdd = ''; this.editing = false; }
    }
  },
  data() {
    return {
      nextOpen: false, histOpen: false, chatOpen: false, STATUS, FILTERS, SOURCES, PICKABLE,
      leads: [], staff: [], properties: [], tenant: null, booking: null, tenantStays: 0, known: null,
      view: 'list', lead: null, newOpen: false, newStart: '', filter: 'all', search: '', okMsg: '', formError: '', error: '', loading: true, busy: false,
      form: {}, upd: {}, ezeeAdd: '', editing: false, edit: {}
    };
  },
  async mounted() {
    const q = this.$route.query;
    // ?new=1 (old links, dashboard): the list with the Log inquiry popup open
    if ('new' in q) { await this.show('list'); this.openNew(); }
    // Old links: bookings are made on Booking forms > Reservation now
    else if ('newBooking' in q) { this.$router.replace({ path: '/Portfolio/bookings/new' }); return; }
    else if (q.id && 'book' in q) { this.$router.replace({ path: '/Portfolio/bookings/new', query: { lead: q.id } }); return; }
    else if (q.id) await this.show('lead', q.id);
    else { this.okMsg = history.state?.okMsg || ''; await this.show('list'); }
    this.loading = false;
  },
  watch: {
    'form.phone'(v) {
      clearTimeout(this.phoneTimer);
      this.phoneTimer = setTimeout(async () => {
        const t = await findTenant(v).catch(() => null);
        if (this.form.phone === v) this.known = t;
      }, 350);
    }
  },
  beforeUnmount() { clearTimeout(this.phoneTimer); },
  computed: {
    // The states a new lead can be for: every state for a Director, else the user's own
    stateList() { return stateChoices(me); },
    updDirty() { const l = this.lead, u = this.upd; return !!l && !!u && ((u.assignedToUid || '') !== (l.assignedToUid || '') || u.status !== l.status || !!(u.note || '').trim()); },
    canAssign() { return ASSIGNERS.includes(me.role); },
    canLog() { return LOGGERS.includes(me.role); },
    who() { const t = this.tenant, l = this.lead || {}; return t ? { name: t.name, phone: t.phone, email: t.email } : { name: l.contactName, phone: l.phone, email: l.email }; },
  },
  methods: {
    depositOf, leaseLabel, bookingNights,
    // What a draft keeps (lib/drafts.js): typed = something worth a "Restored" note
    salesDraft() {
      const form = this.newOpen && JSON.stringify(this.form) !== this.newStart ? this.form : null;
      const onLead = this.view === 'lead' && !!this.lead;
      const upd = onLead && this.updDirty ? this.upd : null, ezeeAdd = onLead ? this.ezeeAdd.trim() : '', edit = onLead && this.editing ? this.edit : null;
      return { filter: this.filter, search: this.search, form, lead: onLead && (upd || ezeeAdd || edit) ? this.lead.id : '', upd, ezeeAdd, edit,
        typed: !!(form || upd || ezeeAdd || edit) };
    },
    discardUpdate() { const l = this.lead; this.upd = { assignedToUid: l.assignedToUid || '', status: l.status, note: '' }; this.formError = ''; },
    // Everyone who should hear about a new inquiry or a status change
    // (the roles must match NOTIFY_ROLES / the Firestore rules)
    inquiryRoles() { return ['finance', 'director', 'branchDirector', 'operations']; },

    // Shared notification helper structured cleanly like Issues.vue
    // 9 Dec 2026: the roles get one group notification; with a property, only people who have it (Directors always)
    async notify({ title, message, roles = [], uids = [], refId = null, link = '/Notifications', skipSelf = true, propertyId = null }) {
      const base = { title, message, link, type: 'inquiry', refId };
      const jobs = [];

      const targetRoles = [...new Set(roles)].filter(Boolean);
      if (targetRoles.length) jobs.push(notifyGroup({ ...base, roles: targetRoles, propertyId: propertyId || null }));

      // Deduplicate UIDs and prevent self-notifications when specified
      const targetUids = [...new Set(uids)].filter(uid => uid && (!skipSelf || uid !== me.user.uid));
      targetUids.forEach(recipientUid => {
        jobs.push(notifyUser({ ...base, recipientUid }));
      });

      if (!jobs.length) return;
      const results = await Promise.allSettled(jobs);
      results.forEach(r => {
        if (r.status === 'rejected') console.error('Notification failed:', r.reason);
      });
    },

    // Log inquiry popup (16 Nov 2026)
    async openNew() {
      if (!this.canLog) return;
      this.formError = ''; this.known = null;
      if (!this.staff.length) await this.loadStaff().catch(() => {});
      if (!this.properties.length) this.properties = await loadProperties().catch(() => []);
      this.form = { state: statesOf(me).length === 1 ? statesOf(me)[0] : '', propertyId: '', lookingFor: '', source: 'Walk-in', contactName: '', phone: '', email: '', budget: '', viewing: '', assignedTo: '', status: 'new', note: '' };
      this.newStart = JSON.stringify(this.form);
      this.newOpen = true;
    },
    async closeNew() {
      if (this.busy) return;
      if (JSON.stringify(this.form) !== this.newStart
        && !(await askConfirm({ title: 'Discard this inquiry?', message: "What you've entered will be lost.", confirmText: 'Discard', danger: true }))) return;
      this.newOpen = false; this.formError = '';
      if ('new' in this.$route.query) this.$router.replace({ query: {} });
    },
    go(view, id = null) {
      const query = view === 'new' ? { new: '1' } : view === 'lead' ? { id } : {};
      this.$router.push({ query, state: { okMsg: this.okMsg } });
    },
    async show(view, id) {
      this.formError = ''; this.editing = false;
      try {
        if (view === 'list') await Promise.all([this.loadList(), this.loadStaff()]);
        if (view === 'new') {
          if (!this.canLog) view = 'list';
          else {
            await this.loadStaff();
            this.form = { state: statesOf(me).length === 1 ? statesOf(me)[0] : '', propertyId: '', lookingFor: '', source: 'Walk-in', contactName: '', phone: '', email: '', budget: '', viewing: '', assignedTo: this.canAssign ? this.staff[0]?.uid || '' : '', status: 'new', note: '' };
          }
          if (view === 'list') await this.loadList();
        }
        if (view === 'lead') {
          await Promise.all([this.loadLead(id), this.loadStaff()]);
          if (!this.lead) view = 'list';
          if (view === 'list') await this.loadList();
          if (view === 'lead') { this.upd = { assignedToUid: this.lead.assignedToUid || '', status: this.lead.status, note: '' }; this.okMsg = history.state?.okMsg || ''; }
        }
      } catch (e) { this.error = friendlyError(e, 'load the offline inquiries'); }
      this.view = view;
    },
    toLead(id, d) {
      return { id, ...d, assignedTo: d.assignedToName || '', loggedBy: d.loggedByName || '', created: isoOf(d.createdAt), updated: isoOf(d.updatedAt),
        history: d.history || [], contactName: '', phone: '', email: '' };
    },
    async loadList() {
      const col = collection(db, 'offlineInquiries');
      const snap = await getDocs(SEE_ALL.includes(me.role) ? query(col, orderBy('createdAt', 'desc'), limit(LIST_LIMIT))
        : query(col, where('assignedToUid', '==', me.user.uid), limit(LIST_LIMIT)));
      const leads = snap.docs.filter(d => me.role !== 'branchDirector' || !d.data().propertyId || canSee(d.data().propertyId)).map(d => this.toLead(d.id, d.data()));
      const priv = await Promise.all(leads.map(ld => this.canSeeContact(ld) ? privateOf(doc(db, 'offlineInquiries', ld.id)).catch(() => ({})) : {}));
      leads.forEach((ld, i) => Object.assign(ld, priv[i]));
      this.leads = leads;
    },
    async loadStaff() {
      if (!this.canAssign || this.staff.length) return;
      // 20 Nov 2026 (Khairul): base setting is Operations only (ASSIGN_ROLES = ['operations']); opened to all active staff for now
      const snap = await getDocs(ASSIGN_ROLES ? query(collection(db, 'users'), where('role', 'in', ASSIGN_ROLES), where('active', '==', true)) : collection(db, 'users'));
      this.staff = snap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.active !== false && u.role && u.role !== 'ai')
        .map(u => ({ uid: u.uid, name: u.displayName || u.email || u.uid })).sort((a, b) => a.name.localeCompare(b.name));
    },
    async loadLead(id) {
      this.lead = null; this.tenant = null; this.booking = null; this.tenantStays = 0;
      const ref = doc(db, 'offlineInquiries', id);
      const snap = await getDoc(ref).catch(e => { if (e.code === 'permission-denied') return null; throw e; });
      if (!snap?.exists()) return;
      const ld = this.toLead(id, snap.data());
      const see = this.canSeeContact(ld);
      if (see) Object.assign(ld, await privateOf(ref));
      // 16 Dec 2026: a Website chat lead keeps the conversation in private/chat (same readers as the contact details).
      if (see && ld.source === 'Website chat') {
        const c = await getDoc(doc(ref, 'private', 'chat')).catch(() => null);
        const cd = c?.exists() ? c.data() : {};
        ld.chat = Array.isArray(cd.messages) ? cd.messages : [];
        ld.chatSite = cd.website || ld.website || '';
      }
      const [t, b] = await Promise.all([
        ld.tenantId ? getDoc(doc(db, 'tenants', ld.tenantId)).catch(() => null) : null,
        ld.bookingId ? getDoc(doc(db, 'offlineBookings', ld.bookingId)).catch(() => null) : null
      ]);
      if (t?.exists()) {
        this.tenant = { id: t.id, ...t.data(), ...(see ? await privateOf(doc(db, 'tenants', t.id)).catch(() => ({})) : {}) };
        this.tenantStays = await countScoped(scoped(query(collection(db, 'offlineBookings'), where('tenantId', '==', t.id)))).catch(() => 0);   // stays in my properties
      }
      if (b?.exists()) this.booking = { id: b.id, ...b.data() };
      this.lead = ld;
    },
    count(k) { return this.leads.filter(x => k === 'all' || x.status === k).length; },
    // 25 Nov 2026 (Khairul): the search matches inquiry no., name (only where you may see it), looking for, source and assigned to
    shown() {
      const q = this.search.trim().toLowerCase();
      const hit = x => !q || [x.id, this.canSeeContact(x) ? x.contactName : '', x.lookingFor, x.source, x.assignedTo].some(v => String(v || '').toLowerCase().includes(q));
      return this.leads.filter(x => (this.filter === 'all' || x.status === this.filter) && hit(x)).sort((a, b) => b.id.localeCompare(a.id));
    },
    short(iso) { if (!iso) return ''; const [, m, dd] = iso.slice(0, 10).split('-'); return `${+dd} ${MON[+m - 1]}`; },
    full(iso) { return iso ? `${this.short(iso)} ${iso.slice(0, 4)}` : ''; },
    stamp(iso) { return iso ? `${this.short(iso)}, ${iso.slice(11, 16)}` : ''; },
    // 16 Dec 2026: a saved website-chat message as blocks to show (Shortzy's chat box writes cards as
    // "Card: Name (from RM 140 / night) https://…", tap buttons as "(Buttons: A · B)" and forms as "(Form: A, B)").
    chatBlocks(m) {
      const text = String(m?.text || '').replace(/\r/g, '');
      const lines = text.split('\n').map(l => l.trim());
      const filled = lines.filter(Boolean);
      // A visitor's form answers ("Area: KLCC" on every line) become a small list.
      if (m?.from === 'Visitor' && filled.length >= 2 && filled.every(l => /^[^:]{1,40}:\s+\S/.test(l)))
        return [{ k: 'kv', rows: filled.map(l => { const at = l.indexOf(':'); return [l.slice(0, at).trim(), l.slice(at + 1).trim()]; }) }];
      const inline = l => l.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/).filter(Boolean).map(t =>
        /^\*\*[^*]+\*\*$/.test(t) ? { b: true, t: t.slice(2, -2) } : /^https?:\/\//.test(t) ? { url: t, t } : { t: t.replace(/\*\*/g, '') });
      const out = [];
      for (const l of lines) {
        if (!l) continue;
        let x;
        if ((x = /^Card:\s*(.+?)(?:\s*\((from [^)]*|RM [^)]*)\))?(?:\s+(https?:\/\/\S+))?\s*$/i.exec(l))) {
          let host = '';
          try { host = x[3] ? new URL(x[3]).hostname.replace(/^www\./, '') : ''; } catch (e) { host = ''; }
          out.push({ k: 'card', name: x[1], price: x[2] || '', url: x[3] || '', host });
        } else if ((x = /^\((Buttons|Form):\s*(.*)\)$/i.exec(l))) {
          const items = x[2].split(/\s+·\s+|,\s+/).map(v => v.trim()).filter(v => v && !/^next$/i.test(v));
          out.push({ k: 'chips', label: /^buttons$/i.test(x[1]) || !items.length ? 'Buttons shown' : 'Form shown', items });
        } else if (/^[*•-]\s+/.test(l)) out.push({ k: 'li', parts: inline(l.replace(/^[*•-]\s+/, '')) });
        else out.push({ k: 'p', parts: inline(l) });
      }
      return out;
    },
    rm(v) { return 'RM ' + (+v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    canSeeContact(ld) { return CONTACT_ALL.includes(me.role) || me.role === 'operations' || ld.loggedByUid === me.user.uid || ld.assignedToUid === me.user.uid; },
    canEdit(ld) { return this.canSeeContact(ld) && (!this.tenant || CONTACT_ALL.includes(me.role)); },
    // The Log inquiry note: saved as its own field from 20 Nov 2026; older leads only have it in the first history line.
    leadNote(ld) {
      if (ld.note) return ld.note;
      const first = (ld.history || [])[0]?.text || '';
      const m = first.match(/^Logged the inquiry[^.]*\.\s+([\s\S]+)$/);
      return m ? m[1].trim() : '';
    },
    // 30 Nov 2026 (Khairul): Directors and Branch Directors; never a lead with a booking (Booked or Awaiting payment)
    canDelete(ld) { return this.canAssign && !ld.bookingId && ld.status !== 'booked'; },
    async deleteLead() {
      const ld = this.lead;
      if (!this.canDelete(ld)) return;
      if (!(await askConfirm({ title: `Delete ${ld.id}?`, message: `${ld.lookingFor}. The lead, its contact details and its history are removed for good. This can't be undone.`,
        confirmText: 'Delete', danger: true }))) return;
      this.busy = true; this.formError = '';
      try {
        const b = writeBatch(db), ref = doc(db, 'offlineInquiries', ld.id);
        b.delete(doc(ref, 'private', 'main'));
        b.delete(ref);
        audit(b, me, { action: 'offlineInquiry.delete', entity: `offlineInquiries/${ld.id}`,
          changes: [{ field: 'lead', old: `${ld.lookingFor} (${STATUS[ld.status]?.[0] || ld.status}, ${ld.assignedTo || 'unassigned'})`, new: null }] });
        await b.commit();
        this.okMsg = `${ld.id} deleted.`;
        this.go('list');
      } catch (e) { this.formError = errText(e, 'delete the inquiry'); }
      this.busy = false;
    },
    canBook(ld) { return ld.status === 'interested' && !ld.bookingId && this.canSeeContact(ld); },
    entry(text) { return { at: nowIso(), by: me.name, text }; },

    async assign(ld, uid) {
      const who = this.staff.find(s => s.uid === uid);
      if (!who || this.busy) return;
      const h = this.entry(`Assigned to ${who.name}.`);
      this.busy = true; this.error = '';
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), { assignedToUid: who.uid, assignedToName: who.name, updatedAt: serverTimestamp(), history: arrayUnion(h) });
        audit(b, me, { action: 'offlineInquiry.assign', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'assignedTo', old: null, new: who.name }] });
        await b.commit();
        Object.assign(ld, { assignedToUid: who.uid, assignedToName: who.name, assignedTo: who.name, updated: h.at });
        ld.history.push(h);
        this.okMsg = `${ld.id} assigned to ${who.name}.`;

        // Direct notification to assignee (skipSelf set to false so self-assignment testing works)
        this.notify({
          uids: [who.uid],
          skipSelf: false,
          title: 'Inquiry assigned to you',
          refId: ld.id,
          message: `${ld.id} · ${ld.lookingFor} was assigned to you by ${me.name}.`,
          link: `/Operations/offline-inquiries?id=${ld.id}`
        });
      } catch (e) { this.error = friendlyError(e, 'assign the inquiry'); }
      this.busy = false;
    },

    async saveNew() {
      const f = this.form;
      if (!f.lookingFor.trim()) return this.formError = 'Say what they are looking for, e.g. Monthly rental, 2 bedrooms, Ampang.';
      // State is optional since 12 Nov 2026 (access is by property; a lead has none until it is booked)
      if (!f.contactName.trim() && !f.phone.trim()) return this.formError = 'Add a name or phone number so Operations can follow up.';
      if (!emailOk(f.email.trim())) return this.formError = 'That email address doesn\'t look right. Check it or leave it empty.';
      if (this.canAssign && this.staff.length && !f.assignedTo) return this.formError = 'Choose the Operations member to assign it to.';
      this.busy = true; this.formError = '';
      try {
        const known = await findTenant(f.phone);
        const who = this.canAssign ? this.staff.find(s => s.uid === f.assignedTo) || null : null;
        const h = this.entry(`Logged the inquiry${who ? `, assigned to ${who.name}` : ''}${known ? `, linked to existing tenant ${known.id}` : ''}.${f.note.trim() ? ' ' + f.note.trim() : ''}`);
        
        const prop = f.propertyId ? this.properties.find(x => x.id === f.propertyId) : null;
        const id = await runTransaction(db, async tx => {
          const cRef = doc(db, 'counters', 'offlineInquiries');
          const c = await tx.get(cRef);
          const n = c.exists() ? c.data().next || 1 : 1, id = num('LD', n), ref = doc(db, 'offlineInquiries', id);
          if ((await tx.get(ref)).exists()) throw stop(`${id} already exists. Ask a Director to check counters/offlineInquiries.`);
          tx.set(cRef, { next: n + 1 });
          tx.set(ref, { ...(prop ? { propertyId: prop.id, propertyName: prop.name, state: stateOf(prop) || f.state || null } : f.state ? { state: f.state } : {}), lookingFor: f.lookingFor.trim(), source: f.source, budget: f.budget.trim(), viewing: f.viewing, status: f.status,
            assignedToUid: who?.uid || null, assignedToName: who?.name || null, loggedByUid: me.user.uid, loggedByName: me.name,
            tenantId: known?.id || null, bookingId: null, note: f.note.trim(), history: [h], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          tx.set(doc(ref, 'private', 'main'), { contactName: f.contactName.trim(), phone: f.phone.trim(), phoneKey: phoneKey(f.phone), email: f.email.trim() });
          audit(tx, me, { action: 'offlineInquiry.create', entity: `offlineInquiries/${id}`,
            changes: [{ field: 'status', old: null, new: f.status }, ...(who ? [{ field: 'assignedTo', old: null, new: who.name }] : [])] });
          return id;
        });

        const link = `/Operations/offline-inquiries?id=${id}`;

        // Case A: Assigned to a staff member (skipSelf: false ensures local self-tests trigger notifications)
        if (who) {
          this.notify({
            uids: [who.uid],
            skipSelf: false,
            title: 'Inquiry assigned to you',
            refId: id,
            message: `${id} · ${f.lookingFor.trim()} was assigned to you by ${me.name}.`,
            link
          });
        }

        // Case B: New inquiry — alert Finance, Directors and Operations
        this.notify({
          roles: this.inquiryRoles(),
          propertyId: f.propertyId || null,
          title: `New inquiry ${id}`,
          refId: id,
          message: `${me.name} logged ${id} · ${f.lookingFor.trim()} (${STATUS[f.status][0]})${who ? `, assigned to ${who.name}` : ', unassigned'}.`,
          link
        });

        this.okMsg = `${id} logged${who ? ` and assigned to ${who.name}` : ''}.`;
        // Popup: close it and refresh the list (an old ?new=1 link goes back to the plain list, which reloads)
        this.newOpen = false; this.newStart = '';
        if ('new' in this.$route.query) this.go('list');
        else await this.loadList().catch(() => {});
      } catch (e) { this.formError = errText(e, 'save the inquiry'); }
      this.busy = false;
    },

    async saveUpdate() {
      const ld = this.lead, u = this.upd, parts = [];
      const who = this.staff.find(s => s.uid === u.assignedToUid) || null;
      const reassign = this.canAssign && (u.assignedToUid || '') !== (ld.assignedToUid || '');
      const statusChanged = u.status !== ld.status;
      const oldStatus = ld.status;
      if (reassign) parts.push(who ? `Assigned to ${who.name}.` : 'Unassigned.');
      if (u.status !== ld.status) parts.push(`Status: ${STATUS[u.status][0]}.`);
      if (u.note.trim()) parts.push(u.note.trim());
      if (!parts.length) return this.formError = 'Nothing changed. Pick a status or add a note.';
      const h = this.entry(parts.join(' '));
      const change = { status: u.status, updatedAt: serverTimestamp(), history: arrayUnion(h),
        ...(reassign ? { assignedToUid: who?.uid || null, assignedToName: who?.name || null } : {}) };
      this.busy = true;
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), change);
        audit(b, me, { action: 'offlineInquiry.update', entity: `offlineInquiries/${ld.id}`, reason: u.note.trim(),
          changes: [...(u.status !== ld.status ? [{ field: 'status', old: ld.status, new: u.status }] : []),
            ...(reassign ? [{ field: 'assignedTo', old: ld.assignedTo || null, new: who?.name || null }] : [])] });
        await b.commit();
        Object.assign(ld, { status: u.status, updated: h.at, ...(reassign ? { assignedToUid: who?.uid || null, assignedToName: who?.name || null, assignedTo: who?.name || '' } : {}) });
        ld.history.push(h);
        this.formError = ''; this.upd.note = ''; this.okMsg = `${ld.id} updated.`;

        const link = `/Operations/offline-inquiries?id=${ld.id}`;
        if (reassign && who) {
          this.notify({
            uids: [who.uid],
            skipSelf: false,
            title: 'Inquiry assigned to you',
            refId: ld.id,
            message: `${ld.id} · ${ld.lookingFor} was assigned to you by ${me.name}.`,
            link
          });
        }
        if (statusChanged) {
          this.notify({
            roles: this.inquiryRoles(),
            propertyId: ld.propertyId || null,
            title: 'Inquiry status changed',
            refId: ld.id,
            message: `${ld.id} · ${ld.lookingFor}: ${me.name} changed the status from ${STATUS[oldStatus][0]} to ${STATUS[u.status][0]}.`,
            link
          });
        }
      } catch (e) { this.formError = friendlyError(e, 'save the update'); }
      this.busy = false;
    },

    async saveEzee() {
      const no = this.ezeeAdd.trim(), b = this.booking, ld = this.lead;
      if (!no || !b) return;
      const h = this.entry(`Linked eZee reservation ${no}.`);
      this.busy = true; this.formError = '';
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'offlineBookings', b.id), { ezeeReservationNo: no, updatedAt: serverTimestamp(), updatedBy: me.user.uid });
        batch.update(doc(db, 'offlineInquiries', ld.id), { updatedAt: serverTimestamp(), history: arrayUnion(h) });
        audit(batch, me, { action: 'offlineBooking.ezee', entity: `offlineBookings/${b.id}`, propertyId: b.propertyId || null,
          changes: [{ field: 'ezeeReservationNo', old: null, new: no }] });
        await batch.commit();
        b.ezeeReservationNo = no; ld.updated = h.at; ld.history.push(h);
        this.ezeeAdd = ''; this.okMsg = `eZee reservation ${no} linked.`;
      } catch (e) { this.formError = friendlyError(e, 'link the eZee reservation'); }
      this.busy = false;
    },
    startEdit() {
      const t = this.tenant;
      this.edit = { ...this.who, icPassport: t?.icPassport || '', nationality: t?.nationality || '' };
      this.formError = ''; this.editing = true;
    },
    async saveEdit() {
      const e = Object.fromEntries(Object.entries(this.edit).map(([k, v]) => [k, String(v || '').trim()]));
      if (!e.name && !e.phone) return this.formError = 'Keep at least a name or a phone number.';
      if (!emailOk(e.email)) return this.formError = 'That email address doesn\'t look right.';
      const t = this.tenant, ld = this.lead, key = phoneKey(e.phone);
      const before = { ...this.who, icPassport: t?.icPassport || '', nationality: t?.nationality || '' };
      const changed = (t ? ['name', 'phone', 'email', 'icPassport', 'nationality'] : ['name', 'phone', 'email']).filter(k => (before[k] || '') !== e[k]);
      this.busy = true; this.formError = '';
      try {
        if (t && key.length >= 9) {
          const other = await findTenant(e.phone);
          if (other && other.id !== t.id) throw stop(`Tenant ${other.id} already has this phone number.`);
        }
        const h = this.entry(t ? `Updated tenant ${t.id}'s details.` : 'Updated the customer\'s details.');
        const b = writeBatch(db), lRef = doc(db, 'offlineInquiries', ld.id);
        if (t) {
          b.set(doc(db, 'tenants', t.id, 'private', 'main'), { kind: 'tenant', name: e.name, phone: e.phone, phoneKey: key, email: e.email,
            icPassport: e.icPassport, nationality: e.nationality, searchWords: searchWords(e.name) }, { merge: true });
          b.set(doc(db, 'tenants', t.id, 'private', 'contact'), guestContact(e), { merge: true });   // name, phone, email only (17 Nov 2026)
          b.update(doc(db, 'tenants', t.id), { updatedAt: serverTimestamp(), updatedBy: me.user.uid });
        }
        b.set(doc(lRef, 'private', 'main'), { contactName: e.name, phone: e.phone, phoneKey: key, email: e.email }, { merge: true });
        b.update(lRef, { updatedAt: serverTimestamp(), history: arrayUnion(h) });
        audit(b, me, { action: t ? 'tenant.update' : 'offlineInquiry.contact', entity: t ? `tenants/${t.id}` : `offlineInquiries/${ld.id}`, changes: piiChanges(changed) });
        await b.commit();
        if (t) Object.assign(t, { name: e.name, phone: e.phone, phoneKey: key, email: e.email, icPassport: e.icPassport, nationality: e.nationality });
        Object.assign(ld, { contactName: e.name, phone: e.phone, email: e.email, updated: h.at });
        ld.history.push(h);
        this.editing = false; this.okMsg = 'Details saved.';
      } catch (err) { this.formError = errText(err, 'save the details'); }
      this.busy = false;
    },

  }
};
</script>

<style scoped>
.lead-tools { display: flex; align-items: center; gap: 12px; flex: 1 1 auto; min-width: 0; flex-wrap: wrap; }
.lead-search { flex: 1 1 320px; max-width: 460px; height: 40px; }
/* 25 Nov 2026 (Khairul): status pills stay on one line, e.g. Interested (Pending payment) */
.lead-pill { white-space: nowrap; }
.m-assign { width: 100%; margin-top: 0.25rem; }
/* Log inquiry popup (16 Nov 2026): sections split by a line instead of cards */
.form-card.in-pop { gap: 0; background: none; }
.form-card.in-pop > section { padding: 16px 0; border-top: 1px solid var(--border); }
.form-card.in-pop > section:first-child { padding-top: 0; border-top: 0; }
    .pills-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .info-btn { padding: 8px 10px; color: var(--accent); border: 1.5px solid var(--accent); }
    .info-btn:hover { background: var(--accent-soft); }
    .next-list p { margin: 0 0 10px; font-size: 14px; line-height: 1.5; }
    .fld-pick { display: block; width: 100%; }
    .fld-pick :deep(.op) { display: block; width: 100%; }   /* the property picker wraps its own picker: stretch it too */
    .fld-pick :deep(.op-btn) { width: 100%; min-height: 40px; }
    .fld-pick :deep(.op-pop) { max-width: none; width: 100%; }
    .count-pills .pill-btn { height: 26px; font-size: 12px; padding: 0 10px; }
    .assign-sel { height: 26px; font-size: 12px; font-weight: 500; border-radius: 999px; border: 0; padding: 0 22px 0 10px; background-color: var(--accent-soft); color: var(--accent);
      background-position: calc(100% - 13px) 11px, calc(100% - 9px) 11px; }
    .back { display: inline-block; color: var(--accent); font-size: 13px; font-weight: 500; margin-bottom: 14px; background: none; border: 0; padding: 0; cursor: pointer; }
    .form-card { display: grid; gap: 16px; }
    .form-card h2 { font-size: 15px; margin: 0 0 12px; }
    .form-card .card-head h2 { margin: 0; }
    .status-opts { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 10px; }
    .status-opt { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 13px; text-align: left; }
    .status-opt::before { content: ""; width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid var(--text-2); flex: none; }
    .status-opt:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); cursor: pointer; }
    .status-opt.on { border-color: var(--accent); background: var(--accent-soft); }
    .status-opt.on::before { border-color: var(--accent); background: var(--accent); box-shadow: inset 0 0 0 2px var(--surface); }
    .next-list p { margin: 0 0 10px; font-size: 13px; color: var(--text-2); }
    .hist { display: grid; gap: 10px; }
    .hist div { font-size: 13px; border-left: 2px solid var(--line); padding-left: 10px; }
    .hist small { display: block; color: var(--muted); font-size: 11px; }
    .chatlog { display: flex; flex-direction: column; gap: 10px; }
    .chatlog .cm { max-width: 85%; font-size: 13px; line-height: 1.5; padding: 8px 12px; border-radius: 12px; white-space: pre-wrap; word-break: break-word; }
    .chatlog .cm.bot { align-self: flex-start; background: var(--surface-2, #f1f4f6); }
    .chatlog .cm.me { align-self: flex-end; background: var(--accent-soft); }
    .chatlog small { display: block; color: var(--muted); font-size: 11px; margin-bottom: 2px; }
    .chatlog .cm { white-space: normal; display: flex; flex-direction: column; gap: 6px; }
    .chatlog .cm-line { margin: 0; }
    .chatlog .cm-line.li { position: relative; padding-left: 14px; }
    .chatlog .cm-line.li::before { content: '•'; position: absolute; left: 2px; color: var(--muted); }
    .chatlog .cm-line a { word-break: break-all; }
    .chatlog .cm-kv { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; }
    .chatlog .cm-kv dt { color: var(--muted); }
    .chatlog .cm-kv dd { margin: 0; font-weight: 500; }
    .chatlog .cm-card { display: flex; flex-direction: column; gap: 1px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface, #fff); color: inherit; text-decoration: none; }
    .chatlog a.cm-card:hover { border-color: var(--accent); }
    .chatlog .cm-card span { font-size: 12px; }
    .chatlog .cm-card small { margin: 0; }
    .chatlog .cm-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .chatlog .cm-chips-label { width: 100%; font-size: 11px; color: var(--muted); }
    .chatlog .cm-chip { font-size: 12px; padding: 2px 9px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface, #fff); }
    .page-note { color: var(--muted); font-size: 12px; margin-top: 14px; }
    .masked { color: var(--muted); }
    .ten-id { font-size: 11px; color: var(--muted); }
    .wrap { overflow-wrap: anywhere; }
    .lead-note { padding: 7px 0; font-size: 13px; }
    .lead-note span { color: var(--text-2); }
    .lead-note p { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
    .pill.accent { background: var(--accent-soft); color: var(--accent); }
    .readonly { display: flex; align-items: center; background: var(--chip); color: var(--text); }
    .ezee-add { padding-top: 8px; font-size: 13px; }
    .ezee-add label { display: block; color: var(--text-2); margin-bottom: 6px; }
    .ezee-add div { display: flex; gap: 8px; }
    .ezee-add .input { flex: 1; min-width: 0; }
    .bottom-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 8px; padding: 14px 0 20px; }
    .head-tools { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    @media (max-width: 640px) { .status-opts { grid-template-columns: minmax(0,1fr); } }
    .upd-actions { display: flex; align-items: center; gap: 8px; justify-content: flex-start; }
    .upd-actions .unsaved-note { font-size: 11px; color: var(--muted); font-weight: 400; }
</style>
