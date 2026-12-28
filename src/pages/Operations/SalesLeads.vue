<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy"></div>

    <!-- List as cards (21 Dec 2026, Khairul: the table became cards; status chips; Came in and Reached out dates) -->
    <template v-if="view === 'list'">
      <div>
        <div class="page-head">
          <div>
            <h1>Tenant Leads</h1>
            <div class="sub">{{ canAssign ? 'Log offline inquiries and assign each one to a staff member to follow up.' : canSelf ? 'Take a lead nobody has yet, or wait for a person in charge to assign it.' : 'A person in charge assigns each lead to a staff member to follow up.' }}</div>
          </div>
        </div>
        <!-- 25 Nov 2026 (Khairul): search box, status filter to its right, + Log inquiry on the far right (back as before, 21 Dec 2026) -->
        <div class="pills-row" style="margin-bottom:16px">
        <div class="lead-tools">
        <input class="input lead-search" type="search" v-model="search" placeholder="Search inquiry, name, looking for, source or assigned to" aria-label="Search tenant leads">
        <OptionPicker v-model="filter" :options="FILTERS.map(f => ({ value: f.key, label: `${f.label} · ${count(f.key)}` }))" label="Status" />
        </div>
        <!-- 22 Dec 2026 (Khairul): Table | Cards is back on the toolbar; Settings holds Sources and Templates (those who can change them) -->
        <div class="view-seg" :class="{ cards: view2 === 'cards' }" role="radiogroup" aria-label="Show inquiries as" v-if="!isPhone">
          <button type="button" role="radio" :class="{ on: view2 === 'table' }" :aria-checked="view2 === 'table'" @click="setView('table')">Table</button>
          <button type="button" role="radio" :class="{ on: view2 === 'cards' }" :aria-checked="view2 === 'cards'" @click="setView('cards')">Cards</button>
        </div>
        <button class="btn gear-btn" v-if="canManage" type="button" title="Tenant leads settings" aria-label="Tenant leads settings" @click="tplOpen = true">⚙ Settings</button>
        <button class="btn btn-primary" v-if="canLog" data-tour="leads-new" @click="openNew()">+ Log inquiry</button>
        </div>
        <section class="card">
          <Paged :items="shown()" v-slot="{ pageRows }">
          <div class="ld-list" v-if="shownView === 'cards'" data-tour="leads-list">
            <div class="ld-head" aria-hidden="true"><span>Lead</span><span>Looking for</span><span class="c">Dates</span><span class="r">Status</span><span></span></div>
            <template v-for="(ld, i) in pageRows" :key="ld.id">
            <div class="ld-sec" :class="{ g: !isMine(ld) }" v-if="groupHead(pageRows, i)"><span class="ld-dot" v-if="isMine(ld)"></span>{{ groupHead(pageRows, i) }}</div>
            <div class="ld-card" :class="{ mine: isMine(ld) }" role="button" tabindex="0" :aria-label="`Open inquiry ${ld.id}`" @click="go('lead', ld.id)" @keydown.enter.prevent="go('lead', ld.id)" @keydown.space.prevent="go('lead', ld.id)">
              <div class="ld-main">
                <div class="ld-name">{{ ld.contactName || '—' }} <span class="ld-no">{{ ld.id }}</span></div>
                <div class="ld-sub"><span>{{ ld.source }}</span>
                  <template v-if="ld.assignedTo"><span class="av">{{ ld.assignedTo.charAt(0).toUpperCase() }}</span><span>{{ ld.assignedTo }}</span></template>
                  <select class="select assign-sel" aria-label="Assign to" v-else-if="canAssign" @click.stop @change="assign(ld, $event.target.value)" :disabled="busy">
                    <option value="">{{ staff.length ? 'Assign to…' : 'No Operations staff yet' }}</option>
                    <option v-for="s in staff" :key="s.uid" :value="s.uid">{{ s.name }}</option>
                  </select>
                  <button type="button" class="btn take-btn" v-else-if="canTake(ld)" @click.stop="take(ld)" @keydown.stop :disabled="busy">Assign to me</button>
                  <span class="muted" v-else>Waiting to be assigned</span></div>
              </div>
              <div class="ld-look">{{ ld.lookingFor }}</div>
              <div class="ld-dates">
                <div><span class="ld-k">Came in</span><b>{{ short(ld.created) || '—' }}</b></div>
                <div><span class="ld-k">Reached out</span><b v-if="ld.reachedOut">{{ short(ld.reachedOut) }}</b><b class="noreach" v-else-if="needsReach(ld)">Not yet</b><b class="dim" v-else>—</b></div>
                <div><span class="ld-k">Updated</span><b>{{ short(ld.updated) || '—' }}</b></div>
              </div>
              <div class="ld-side"><span class="pill lead-pill" :class="STATUS[ld.status][1]">{{ statusParts(ld.status)[0] }}<small v-if="statusParts(ld.status)[1]">{{ statusParts(ld.status)[1] }}</small></span></div>
              <ViewChevron :label="`Open inquiry ${ld.id}`" @click.stop="go('lead', ld.id)" />
            </div>
            </template>
            <p class="muted lead-empty" v-show="!shown().length">{{ loading ? 'Loading…' : search.trim() ? 'No inquiries match this search.' : 'No inquiries here.' }}</p>
          </div>
          <div class="table-wrap" v-else>
            <table class="table ld-table" data-tour="leads-list">
              <thead><tr><th style="width:8%">Inquiry</th><th style="width:13%">Name</th><th>Looking for</th><th style="width:11%">Source</th><th style="width:11%">Assigned to</th><th style="width:10%">Status</th><th style="width:7%">Came in</th><th style="width:8%">Reached out</th><th style="width:7%">Updated</th><th style="width:3%"></th></tr></thead>
              <tbody>
                <template v-for="(ld, i) in pageRows" :key="ld.id">
                  <!-- 21 Dec 2026 (Khairul): table A: Lead = name + number, Assigned to = avatar + name with the source under it, "Assigned to you" first -->
                  <tr class="sec-row" v-if="groupHead(pageRows, i)"><td colspan="10" :class="{ g: !isMine(ld) }"><span class="ld-dot" v-if="isMine(ld)"></span>{{ groupHead(pageRows, i) }}</td></tr>
                  <!-- 25 Nov 2026 (Khairul): the whole row opens the inquiry; chevron instead of View / Assign (assigning stays in the drop-down) -->
                  <tr class="clickable m-row" :class="{ 'row-mine': isMine(ld) }" @click="go('lead', ld.id)">
                    <td class="t-no">{{ ld.id }}</td>
                    <td>
                      <span class="t-name">{{ ld.contactName || '—' }}</span>
                      <div class="ten-id" v-if="ld.tenantId">{{ ld.tenantId }}</div>
                    </td>
                    <td><div class="t-look">{{ ld.lookingFor }}</div></td>
                    <td>{{ ld.source }}</td>
                    <td>
                      <template v-if="!ld.assignedTo && canAssign">
                        <select class="select assign-sel" aria-label="Assign to" @click.stop @change="assign(ld, $event.target.value)" :disabled="busy">
                          <option value="">{{ staff.length ? 'Choose staff' : 'No Operations staff yet' }}</option>
                          <template v-for="s in staff" :key="s.uid"><option :value="s.uid">{{ s.name }}</option></template>
                        </select>
                      </template>
                      <span v-if="ld.assignedTo">{{ ld.assignedTo }}</span>
                      <button type="button" class="btn take-btn" v-if="canTake(ld)" @click.stop="take(ld)" :disabled="busy">Assign to me</button>
                      <span class="muted" v-else-if="!ld.assignedTo && !canAssign">Waiting to be assigned</span>
                    </td>
                    <td><span class="pill lead-pill" :class="STATUS[ld.status][1]">{{ statusParts(ld.status)[0] }}<small v-if="statusParts(ld.status)[1]">{{ statusParts(ld.status)[1] }}</small></span></td>
                    <td>{{ short(ld.created) }}</td>
                    <td><span v-if="ld.reachedOut">{{ short(ld.reachedOut) }}</span><b class="noreach" v-else-if="needsReach(ld)">Not yet</b><span class="dim" v-else>—</span></td>
                    <td>{{ short(ld.updated) }}</td>
                    <td class="chev-col"><ViewChevron :label="`Open inquiry ${ld.id}`" @click.stop="go('lead', ld.id)" /></td>
                    <!-- 3 Dec 2026 (Khairul): phone card (shared .mc styles in app.css) -->
                    <td class="ct-m"><div class="mc"><div class="mc-body">
                      <div class="mc-top"><span class="mc-title">{{ ld.contactName || '—' }}</span><span class="mc-tags"><span class="pill lead-pill" :class="STATUS[ld.status][1]">{{ STATUS[ld.status][0] }}</span></span></div>
                      <div class="mc-sub">{{ [ld.id, ld.source, ld.tenantId].filter(Boolean).join(' · ') }}</div>
                      <div class="mc-sub" v-if="ld.lookingFor">{{ ld.lookingFor }}</div>
                      <select class="select m-assign" aria-label="Assign to" v-if="!ld.assignedTo && canAssign" @click.stop @change="assign(ld, $event.target.value)" :disabled="busy">
                        <option value="">{{ staff.length ? 'Assign to…' : 'No Operations staff yet' }}</option>
                        <option v-for="s in staff" :key="s.uid" :value="s.uid">{{ s.name }}</option>
                      </select>
                      <button type="button" class="btn take-btn" v-if="canTake(ld)" @click.stop="take(ld)" :disabled="busy">Assign to me</button>
                      <div class="mc-sub" v-if="ld.reachedOut || needsReach(ld)">{{ ld.reachedOut ? `Reached out ${short(ld.reachedOut)}` : 'Not reached out' }}</div>
                      <div class="mc-line"><b v-if="ld.assignedTo">{{ ld.assignedTo }}</b><span class="muted" v-else>{{ canAssign || canTake(ld) ? 'Not assigned' : 'Waiting to be assigned' }}</span><span class="muted">{{ `Came in ${short(ld.created)} · Updated ${short(ld.updated)}` }}</span></div>
                    </div><ViewChevron :label="`Open inquiry ${ld.id}`" @click.stop="go('lead', ld.id)" /></div></td>
                  </tr>
                </template>
                <SkeletonRows v-if="loading && !shown().length" table :cols="10" />
                <tr v-show="!loading && !shown().length"><td colspan="10" class="muted">{{ search.trim() ? 'No inquiries match this search.' : 'No inquiries here.' }}</td></tr>
              </tbody>
            </table>
          </div>
          </Paged>
        </section>
        <p class="page-note">Names are shown to everyone. Phone and email are shown only to the staff member who logged the inquiry, the assigned staff member, Accounting and the Directors.</p>
      </div>
    </template>

    <!-- Log inquiry (Figma 254:7235). 16 Nov 2026: a centred popup over the list instead of its own page -->
    <template v-if="newOpen">
      <div class="drawer-back" @click="closeNew()"></div>
      <aside class="drawer wide ls-drawer" role="dialog" aria-label="Log inquiry" v-esc="() => !nextOpen && closeNew()">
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
        <div class="ls-steps" role="list" aria-label="Steps">
          <template v-for="(n, i) in STEPS" :key="n">
            <div class="ls-line" :class="{ dn: step > i }" v-if="i"></div>
            <button type="button" role="listitem" class="ls-s" :class="{ on: step === i + 1, dn: step > i + 1 }" :aria-current="step === i + 1 ? 'step' : null" @click="goStep(i + 1)"><b>{{ step > i + 1 ? '✓' : i + 1 }}</b><span>{{ n }}</span></button>
          </template>
        </div>
        <div class="drawer-body">
        <div class="notice error" v-show="formError">{{ formError }}</div>
        <div>
          <div class="form-card in-pop">
            <section v-show="step === 1">
              <div class="ls-t">Who is asking?</div><div class="ls-d">The phone number links them to an existing tenant if there is one.</div>
              <div class="grid-fields">
                <FormField id="lName" label="Name" req v-model="form.contactName" placeholder="e.g. Prospect A" />
                <FormField id="lPhone" label="Phone" req v-model="form.phone" inputmode="tel" placeholder="e.g. 012-345 6789" />
                <FormField id="lEmail" label="Email" type="email" v-model="form.email" placeholder="e.g. name@example.com" />
              </div>
              <p class="help" v-if="known">{{ `This phone number belongs to existing tenant ${known.id}. The inquiry will be linked to them.` }}</p>
            </section>
            <section v-show="step === 2">
              <div class="ls-t">What are they looking for?</div><div class="ls-d">{{ [form.contactName.trim(), form.phone.trim()].filter(Boolean).join(' · ') }}</div>
              <div class="grid-fields">

                <div class="field"><label>Property</label>
                  <PropertyPicker block class="fld-pick" v-model="form.propertyId" :properties="properties" :before="[{ value: '', label: 'Any property (optional)' }]" /></div>
                <div class="field"><label for="lSource">Source</label>
                  <OptionPicker class="fld-pick" v-model="form.source" :options="sourceOptions" label="Source" /></div>
                <FormField id="lBudget" label="Budget" v-model="form.budget" placeholder="e.g. RM 2,200 a month" />
                <FormField id="lView" label="Preferred viewing" type="date" v-model="form.viewing" />
                <div class="field ls-wide"><label for="lLooking" class="req">Looking for</label><textarea id="lLooking" class="input" style="height:110px;resize:vertical" v-model="form.lookingFor" maxlength="1000" placeholder="e.g. Monthly rental, 2 bedrooms, Ampang"></textarea></div>
              </div>
            </section>
            <div v-show="step === 3"><div class="ls-t">Who follows up?</div><div class="ls-d">{{ canAssign ? 'Pick an Operations member and add a note if you like.' : 'Add a note if you like. A Director assigns it.' }}</div></div>
            <section v-if="canAssign" v-show="step === 3">
              <div class="field" style="max-width:340px;margin:0"><label for="lAssign" :class="{ req: staff.length }">Operations member</label>
                <!-- 16 Nov 2026: no one is picked for you; choosing someone is required (unless there are no Operations staff yet) -->
                <OptionPicker class="fld-pick" v-model="form.assignedTo" :options="staff.map(x => ({ value: x.uid, label: x.name }))" label="Operations member" placeholder="Select one" searchable />
                <span class="help" v-show="!staff.length">No Operations staff yet. Save it unassigned and assign it later.</span></div>
            </section>
            <section v-show="step === 3">
              <h2>Status</h2>
              <div class="status-opts">
                <template v-for="k in PICKABLE" :key="k">
                  <button type="button" class="status-opt" :class="{ on: form.status === k }" @click="form.status = form.status === k ? 'new' : k">{{ STATUS[k][0] }}</button>
                </template>
              </div>
            </section>
            <section v-show="step === 3">
              <h2>Note</h2>
              <textarea class="input" style="height:80px" v-model="form.note" placeholder="e.g. Walked in, wants to view this weekend" aria-label="Note"></textarea>
            </section>
            <div class="ls-sum" v-show="step === 3"><b>{{ form.contactName.trim() || 'No name' }}</b>{{ form.phone.trim() ? ' · ' + form.phone.trim() : '' }}<br>{{ form.lookingFor.trim() }} · {{ form.source }}</div>
          </div>
        </div>
        </div>
        <div class="drawer-foot">
          <button class="btn" v-if="step === 1" @click="closeNew()">Cancel</button>
          <button class="btn" v-else @click="step--; formError = ''">← Back</button>
          <button class="btn btn-primary" v-if="step < 3" @click="nextStep()">{{ `Next: ${STEPS[step]} →` }}</button>
          <button class="btn btn-primary" v-else @click="saveNew()" :disabled="busy">{{ busy ? 'Saving…' : canAssign ? 'Save and assign' : 'Save' }}</button>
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

    <!-- One inquiry (21 Dec 2026, Khairul: calmer page; status pill menu, one note box that also makes the move, Activity under Contact) -->
    <template v-if="view === 'lead' && lead">
      <div>
        <button class="back" @click="go('list')">← Back to Tenant leads</button>
        <div class="page-head">
          <div>
            <div class="lead-title"><h1>{{ lead.contactName || lead.id }}</h1></div>
            <div class="lead-meta">
              <span>{{ `${lead.id} · ${lead.source}${lead.chatSite ? ` (${lead.chatSite})` : ''}` }}</span>
              <span>Assigned <b>{{ lead.assignedTo || 'nobody yet' }}</b></span>
              <span>Came in <b>{{ short(lead.created) }}</b></span>
              <span>Reached out <b :class="{ noreach: !lead.reachedOut && needsReach(lead) }">{{ lead.reachedOut ? short(lead.reachedOut) + (reachedVia ? ` · ${reachedVia}` : '') : 'Not yet' }}</b>
                <button type="button" class="editlink reach-link" v-if="canWork(lead) && lead.status !== 'booked'" @click="openReach()">{{ lead.reachedOut ? 'Change' : 'Mark as reached out' }}</button></span>
              <span>Updated <b>{{ short(lead.updated) }}</b></span>
            </div>
          </div>
          <div class="head-tools">
            <button class="btn" v-if="canBook(lead)" @click="$router.push({ path: '/Portfolio/bookings/new', query: { lead: lead.id } })">Create booking</button>
          </div>
        </div>
        <div class="side-grid">
          <div class="form-card">
            <section class="card">
              <div class="card-head"><h2>Enquiry</h2><div class="enq-tools"><button class="editlink" v-if="lead.chat && lead.chat.length" @click="chatOpen = true">{{ `Website chat (${lead.chat.length})` }}</button>
              <span class="st-wrap" v-if="lead.status !== 'booked'">
                <OptionPicker class="st-pick" :model-value="upd.status || lead.status" :options="statusOptions" label="Status" @update:modelValue="pickStatus" />
              </span>
              <span class="pill" :class="STATUS[lead.status][1]" v-else>{{ STATUS[lead.status][0] }}</span>
</div></div>
              <p class="enq-main">{{ lead.lookingFor }}</p>
              <div class="enq-facts" v-if="lead.propertyName || lead.budget || lead.viewing">
                <span v-if="lead.propertyName">{{ lead.propertyName }}</span><span v-if="lead.budget">{{ `Budget ${lead.budget}` }}</span><span v-if="lead.viewing">{{ `View ${short(lead.viewing)}` }}</span>
              </div>
              <!-- 21 Dec 2026 (Khairul): the whole message, nothing cut or folded -->
              <p class="quote" v-if="leadNote(lead)">{{ leadNote(lead) }}</p>
            </section>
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
              <div class="card-head"><h2>Notes</h2><span class="muted sm">{{ `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` }}</span></div>
              <div class="composer" :class="{ moving: upd.status !== lead.status }">
                <div class="mv-chip" v-if="upd.status !== lead.status"><span>{{ `Moving to ${STATUS[upd.status][0]}` }}</span><button type="button" aria-label="Cancel the move" @click="discardUpdate()">✕</button></div>
                <textarea id="uNote" class="comp-in" v-model="upd.note" rows="3" :placeholder="upd.status !== lead.status ? 'Add a note about the move (optional)' : 'Write a note, e.g. Called back, viewing booked for Saturday'" @keydown.enter.exact.prevent="submitNote()"></textarea>
                <div class="comp-bar"><span class="hint">{{ upd.status !== lead.status ? 'The note is saved with the move' : 'Enter to save · Shift+Enter for a new line' }}</span>
                  <button class="btn btn-primary" @click="submitNote()" :disabled="busy || !canSubmitNote">{{ upd.status !== lead.status ? `Move to ${STATUS[upd.status][0]}` : 'Add note' }}</button></div>
              </div>
              <div class="notice error" v-show="formError && !editing">{{ formError }}</div>
              <div class="nt" v-for="(n, i) in notes" :key="n.key" :class="{ latest: i === 0 && noteEdit?.key !== n.key }">
                <span class="nt-av" :style="{ background: avatarColor(n.by) }">{{ (n.by || '?').charAt(0).toUpperCase() }}</span>
                <div class="nt-body">
                  <div class="nt-top"><div><span class="nt-who">{{ n.by }}</span><span class="nt-when">{{ stamp(n.at) }}{{ n.edited ? ' · Edited' : '' }}</span><span class="nt-tag" v-if="i === 0">LATEST</span></div>
                    <div class="nt-tools" v-if="canChangeNote(n) && noteEdit?.key !== n.key"><button type="button" title="Edit note" aria-label="Edit note" @click="noteEdit = { key: n.key, text: n.text }" :disabled="busy"><Icon name="pencil" /></button><button type="button" title="Delete note" aria-label="Delete note" @click="deleteNote(n)" :disabled="busy"><Icon name="trash" /></button></div></div>
                  <p v-if="noteEdit?.key !== n.key">{{ n.text }}</p>
                  <template v-else>
                    <textarea class="input nt-edit" v-model="noteEdit.text" rows="3" aria-label="Edit note" @keydown.esc.stop.prevent="noteEdit = null"></textarea>
                    <div class="nt-acts"><button type="button" class="btn" @click="noteEdit = null" :disabled="busy">Cancel</button><button type="button" class="btn btn-primary" @click="saveNote(n)" :disabled="busy || !noteEdit.text.trim() || noteEdit.text.trim() === n.text">Save note</button></div>
                  </template>
                </div>
              </div>
              <p class="muted sm" v-if="!notes.length">No notes yet.</p>
            </section>
          </div>
          <div class="form-card">
            <section class="card">
              <div class="card-head">
                <h2>{{ tenant ? 'Tenant' : 'Contact' }}</h2>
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
                  <div class="kv"><span>Name</span><span>{{ lead.contactName || '—' }}</span></div>
                  <div class="kv"><span>Phone</span><span class="masked">Hidden</span></div>
                  <div class="kv"><span>Email</span><span class="masked">Hidden</span></div>
                  <p class="help">Everyone sees the name. Only the staff member who logged it, the assigned staff member, Accounting and the Directors see phone and email.</p>
                </div>
              </template>
              <div class="comp-split">
                <div class="field"><label for="uAssign">Assigned to</label>
                  <OptionPicker class="fld-pick" searchable v-model="upd.assignedToUid" :disabled="!canAssign" :options="[{ value: '', label: canAssign && !staff.length ? 'No Operations staff yet' : 'Not assigned' }, ...(lead.assignedToUid && !staff.some(x => x.uid === lead.assignedToUid) ? [{ value: lead.assignedToUid, label: lead.assignedTo }] : []), ...staff.map(x => ({ value: x.uid, label: x.name }))]" label="Assigned to" /></div>
                <button type="button" class="btn" v-if="canTake(lead)" @click="take(lead)" :disabled="busy">Assign to me</button>
                <div class="actions upd-actions" v-if="assignDirty"><button class="btn btn-primary" @click="saveUpdate()" :disabled="busy">Save assignment</button><button class="btn" @click="discardUpdate()" :disabled="busy">Cancel</button></div>
                <hr class="comp-hr" v-if="canSeeContact(lead) && (lead.phone || lead.email) && lead.status !== 'booked'"><button class="btn btn-primary wa-btn" v-if="canSeeContact(lead) && (lead.phone || lead.email) && lead.status !== 'booked'" @click="openContact(lead)">Contact</button>
              </div>
            </section>
            <section class="card act-card">
              <button type="button" class="act-head" @click="actOpen = !actOpen" :aria-expanded="actOpen"><span>{{ `Activity · ${acts.length} ${acts.length === 1 ? 'update' : 'updates'}` }}</span><span>{{ actOpen ? '▴' : '▾' }}</span></button>
              <div class="tl" v-if="actOpen">
                <div class="ev" v-for="(a, i) in acts" :key="i" :class="a.cls">
                  <div class="ev-t">{{ a.text }}</div><small>{{ `${stamp(a.at)}${a.by ? ' · ' + a.by : ''}` }}</small>
                </div>
              </div>
            </section>
            <button class="btn btn-danger del-btn" v-if="canDelete(lead)" @click="deleteLead()" :disabled="busy">Delete inquiry</button>
          </div>
        </div>
      </div>
    </template>

    <div class="modal-back" v-if="chatOpen && lead" @click.self="chatOpen = false" v-esc="() => { chatOpen = false }">
      <div class="modal" role="dialog" aria-label="Website chat" style="max-width:880px;width:calc(100% - 32px)">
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

    <LeadContactDialog v-if="contactLead" :lead="contactLead" :my-name="myName" :busy="busy" @close="contactLead = null" @sent="onSent" @call="saveCall" />
    <LeadSettingsDialog v-if="tplOpen" :my-name="myName" :staff="staff" @sources="sources = $event" @assigning="assigning = $event" @close="tplOpen = false" />
    <!-- 28 Dec 2026: contacted outside the PMS (own phone, walk-in): set, change or clear the Reached out date by hand -->
    <div class="modal-back" v-if="reach && lead" @click.self="reach = null" v-esc="() => { reach = null }">
      <div class="modal" role="dialog" aria-label="When did you reach out?" style="max-width:480px;width:calc(100% - 32px)">
        <h2>When did you reach out?</h2>
        <p class="help">Use this if you contacted the tenant outside the PMS.</p>
        <div class="reach-ways" role="radiogroup" aria-label="How"><button type="button" role="radio" v-for="w in REACH_WAYS" :key="w" :class="{ on: reach.way === w }" :aria-checked="reach.way === w" @click="reach.way = w">{{ w }}</button></div>
        <div class="field"><label for="reachDate">Date</label><input class="input" id="reachDate" type="date" v-model="reach.date" :max="today()"></div>
        <div class="notice error" v-if="reach.err">{{ reach.err }}</div>
        <div class="modal-foot"><button type="button" class="editlink" v-if="lead.reachedOut" @click="saveReach(true)" :disabled="busy">Set back to Not yet</button><span style="flex:1"></span><button class="btn" @click="reach = null" :disabled="busy">Cancel</button><button class="btn btn-primary" @click="saveReach()" :disabled="busy || !reach.date">Save</button></div>
      </div>
    </div>
    <!-- After Open WhatsApp / Open email: neither can tell us it was sent, so the person confirms (Khairul, 21 Dec 2026) -->
    <div class="modal-back" v-if="pendingSend">
      <div class="modal" role="dialog" aria-label="Did you send it?" style="max-width:440px;width:calc(100% - 32px)">
        <h2>Did you send it?</h2>
        <p class="sent-sub">{{ `${pendingSend.template} · ${pendingSend.channel} to ${pendingSend.lead.contactName || pendingSend.lead.id}` }}</p>
        <p class="help">Confirm sent saves the Reached out date and adds a line to the lead's activity. Not sent changes nothing.</p>
        <div class="modal-foot"><button class="btn" @click="pendingSend = null" :disabled="busy">Not sent</button><button class="btn btn-primary" @click="confirmSent()" :disabled="busy">Confirm sent</button></div>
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
import LeadContactDialog from '@/components/leads/LeadContactDialog.vue';
import LeadSettingsDialog from '@/components/leads/LeadSettingsDialog.vue';
import { loadSources, loadAssigning } from '@/lib/lead-contact.js';
import { can, dirLike } from '@/lib/access.js';
import { askConfirm } from '@/lib/confirm.js';
import { audit, friendlyError, loadProperties } from '@/lib/finance-data.js';
import { stateChoices, statesOf, stateOf } from '@/lib/states.js';
import { scoped, countScoped, canSee } from '@/lib/property-scope.js';
import { STATUS, CONTACT_ALL, MON, nowIso, isoOf, num, phoneKey, searchWords, findTenant, privateOf, guestContact } from '@/lib/offline.js';
// Direct service connection matching Issues.vue
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { syncTenantLead } from '@/lib/tms.js';
import { toast } from '@/lib/toast.js';
import { screenSize } from '@/lib/phone.js';
const VIEW_KEY = 'widebed.leads.view';
const savedView = () => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } };
import { depositOf } from '@/lib/booking-invoice.js';
import { leaseLabel, bookingNights } from '@/lib/lease-term.js';
// Who can be assigned a tenant lead: null = every active staff member (20 Nov 2026, for ease of use); base setting ['operations']
const ASSIGN_ROLES = null;   // 20 Nov 2026: the deposit is a month charge on the booking

const me = useSession();

const PICKABLE = ['considering', 'interested', 'uninterested'];   // Booked is set only by Create booking
const FILTERS = [{ key: 'all', label: 'All' }, { key: 'new', label: 'New' }, { key: 'considering', label: 'Considering' }, { key: 'interested', label: 'Interested' },
  { key: 'booked', label: 'Booked' }, { key: 'uninterested', label: 'Uninterested' }, { key: 'noreach', label: 'Not reached out' }];
const STEPS = ['Customer', 'Enquiry', 'Follow-up'];
const ASSIGNERS = ['director', 'branchDirector'];
const REACH_WAYS = ['WhatsApp', 'Email', 'Phone call', 'In person'];
const LOGGERS = ['director', 'branchDirector'];
const SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Referral', 'Agent', 'Website chat', 'Other'];   // Website chat: Shortzy (1 Dec 2026)
const LIST_LIMIT = 500;
const emailOk = e => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const stop = msg => Object.assign(new Error(msg), { plain: true });
const errText = (e, what) => (e.plain ? e.message : friendlyError(e, what));
const piiChanges = fields => fields.map(f => ({ field: f, old: null, new: '(changed)' }));

export default {
  components: { OptionPicker, PropertyPicker, FormField, LeadContactDialog, LeadSettingsDialog },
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
      nextOpen: false, chatOpen: false, contactLead: null, pendingSend: null, reach: null, noteEdit: null, REACH_WAYS, assigning: { selfAssign: false, pics: [] }, view2: savedView(), tplOpen: false, sources: [...SOURCES], step: 1, STEPS, actOpen: true, STATUS, FILTERS, SOURCES, PICKABLE,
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
    myName() { return me.name || ''; },
    sourceOptions() { const l = this.sources.map(x => ({ value: x, label: x })); return l.some(o => o.value === this.form.source) || !this.form.source ? l : [{ value: this.form.source, label: this.form.source }, ...l]; },
    isPhone() { return screenSize.phone; },
    shownView() { return this.isPhone ? 'table' : this.view2; },
    // The statuses a lead can be moved to from where it is (Booked is set only by Create booking); a closed lead can be reopened to New
    // 21 Dec 2026 (Khairul): always the same three cards in the same order; the current one stays, marked Current (never removed or reordered)
    statusOptions() { const k = this.lead?.status; return [...(PICKABLE.includes(k) ? [] : [{ value: k, label: STATUS[k][0] }]), ...PICKABLE.map(v => ({ value: v, label: STATUS[v][0] }))]; },
    canSubmitNote() { const l = this.lead, u = this.upd; return !!l && !!u && (u.status !== l.status || !!(u.note || '').trim()); },
    // Notes and Activity come from lead.history: an entry made by the note box has kind 'note'; older entries are told apart by their wording (splitEntry)
    notes() { return (this.lead?.history || []).flatMap((h, i) => { const e = this.splitEntry(h); return e.note ? [{ key: i, by: h.by, at: h.at, text: e.note, uid: h.uid || '', edited: !!h.editedAt, src: h }] : []; }).reverse(); },
    acts() { return (this.lead?.history || []).flatMap(h => { const e = this.splitEntry(h); return e.sys ? [{ text: e.sys, at: h.at, by: h.by, cls: this.evClass({ text: e.sys }) }] : []; }).reverse(); },
    assignDirty() { const l = this.lead, u = this.upd; return !!l && !!u && (u.assignedToUid || '') !== (l.assignedToUid || ''); },
    // 28 Dec 2026: canManage = Directors (Settings, delete); canAssign = they and the people in charge (Settings > Assigning);
    // canSelf = Tenant Leads Full may take a lead nobody has. KEEP IN STEP WITH offlineInquiries in the rules (Draft 1.86).
    canManage() { return ASSIGNERS.includes(me.role); },
    canAssign() { return this.canManage || can(me, 'leadAssign.view') || (can(me, 'offlineInquiries.edit') && this.assigning.pics.includes(me.user?.uid)); },
    canSelf() { return !this.canAssign && this.assigning.selfAssign && can(me, 'offlineInquiries.edit'); },
    // How they were reached, when the date was set by hand (its line in Activity)
    reachedVia() {
      for (const h of [...(this.lead?.history || [])].reverse()) {
        if (/^Reached out set back/.test(h.text || '')) return '';
        const m = /^Reached out by (.+) on /.exec(h.text || ''); if (m) return m[1];
      }
      return '';
    },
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
      this.sources = await loadSources().catch(() => this.sources);   // the Source choices (Settings > Sources)
      if (!this.properties.length) this.properties = await loadProperties().catch(() => []);
      this.form = { state: statesOf(me).length === 1 ? statesOf(me)[0] : '', propertyId: '', lookingFor: '', source: 'Walk-in', contactName: '', phone: '', email: '', budget: '', viewing: '', assignedTo: '', status: 'new', note: '' };
      if (!this.sources.includes(this.form.source)) this.form.source = this.sources[0] || '';
      this.newStart = JSON.stringify(this.form);
      this.step = 1;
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
      this.formError = ''; this.editing = false; this.noteEdit = null; this.reach = null;
      try {
        this.assigning = await loadAssigning();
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
        reachedOut: isoOf(d.reachedOutAt), lastMessage: d.lastMessage || null,
        history: d.history || [], contactName: '', phone: '', email: '' };
    },
    async loadList() {
      const col = collection(db, 'offlineInquiries');
      // 21 Dec 2026 (Khairul): everyone who can open this page sees every lead (rules Draft 1.69)
      const snap = await getDocs(query(col, orderBy('createdAt', 'desc'), limit(LIST_LIMIT)));
      const leads = snap.docs.filter(d => me.role !== 'branchDirector' || !d.data().propertyId || canSee(d.data().propertyId)).map(d => this.toLead(d.id, d.data()));
      // 21 Dec 2026 (Khairul): everyone sees the name; phone and email only where canSeeContact
      const priv = await Promise.all(leads.map(ld => privateOf(doc(db, 'offlineInquiries', ld.id)).then(p => this.canSeeContact(ld) ? p : { contactName: p.contactName || '' }).catch(() => ({}))));
      leads.forEach((ld, i) => Object.assign(ld, priv[i]));
      this.leads = leads;
    },
    async loadStaff() {
      if (!this.canAssign || this.staff.length) return;
      // 20 Nov 2026 (Khairul): base setting is Operations only (ASSIGN_ROLES = ['operations']); opened to all active staff for now
      const snap = await getDocs(ASSIGN_ROLES ? query(collection(db, 'users'), where('role', 'in', ASSIGN_ROLES), where('active', '==', true)) : collection(db, 'users'));
      this.staff = snap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.active !== false && u.role && u.role !== 'ai')
        .map(u => ({ uid: u.uid, name: u.displayName || u.email || u.uid, full: can(u, 'offlineInquiries.edit'), director: dirLike(u) })).sort((a, b) => a.name.localeCompare(b.name));
    },
    async loadLead(id) {
      this.lead = null; this.tenant = null; this.booking = null; this.tenantStays = 0;
      const ref = doc(db, 'offlineInquiries', id);
      const snap = await getDoc(ref).catch(e => { if (e.code === 'permission-denied') return null; throw e; });
      if (!snap?.exists()) return;
      const ld = this.toLead(id, snap.data());
      const see = this.canSeeContact(ld);
      if (see) Object.assign(ld, await privateOf(ref));
      else ld.contactName = (await privateOf(ref).catch(() => ({}))).contactName || '';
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
    // Open and not yet contacted: the "Not reached out" chip (a closed or booked lead is not waiting for a first message)
    needsReach(x) { return !x.reachedOut && ['new', 'considering', 'interested'].includes(x.status); },
    inFilter(x, k) { return k === 'all' || (k === 'noreach' ? this.needsReach(x) : x.status === k); },
    count(k) { return this.leads.filter(x => this.inFilter(x, k)).length; },
    // 21 Dec 2026 (Khairul): the "Logged" line does not repeat the note (it is under Enquiry): "Logged by Shortzy from the x chat" / "Logged the inquiry, assigned to X."
    // One history entry as { sys, note }: sys = what the system did (status, assignment, message sent, logged), note = what a person wrote
    splitEntry(h) {
      const t = String(h.text || '').trim();
      if (h.kind === 'note') return { note: t };
      if (/^Logged/.test(t)) return { sys: this.evText(h) };
      const m = /^((?:(?:Assigned to|Unassigned|Status:)[^.]*\.\s*)+)([\s\S]*)$/.exec(t);
      if (m) return { sys: m[1].trim(), ...(m[2].trim() ? { note: m[2].trim() } : {}) };
      if (/^(Assigned|Unassigned|Status:|Linked eZee|Updated tenant|Updated the customer|WhatsApp sent|Email sent|Phone call:|Moved the card|Booking|Reached out (?:by|set back)|Deleted a note\.)/.test(t)) return { sys: t };
      return { note: t };
    },
    avatarColor(name) { const c = ['#c4432a', '#2c5aa0', '#2fa36b', '#7c5cc4', '#b7791f', '#0e7490']; let n = 0; for (const ch of String(name || '')) n = (n + ch.charCodeAt(0)) % 997; return c[n % c.length]; },
    pickStatus(k) { this.upd.status = k; if (k !== this.lead.status) this.$nextTick(() => document.getElementById('uNote')?.focus()); },
    submitNote() { if (this.canSubmitNote && !this.busy) this.saveUpdate(); },
    evText(h) {
      const t = String(h.text || '');
      const w = /^(Logged by [^:]*? chat):\s/.exec(t); if (w) return w[1] + '.';
      const l = /^(Logged the inquiry[^.]*\.)\s+[\s\S]+$/.exec(t); return l ? l[1] : t;
    },
    evClass(h) { const t = String(h.text || ''); return /^(WhatsApp sent|Email sent|Phone call:|Reached out by)/.test(t) ? 'w' : /^Assigned|^Unassigned|Assigned to/.test(t) ? 'a' : /^Logged/.test(t) ? 'm' : ''; },
    setView(v) { this.view2 = v; try { localStorage.setItem(VIEW_KEY, v); } catch { /* not remembered */ } },
    openContact(ld) { this.contactLead = ld; },
    // WhatsApp or the email app was opened: remember what, and ask "Did you send it?"
    onSent({ channel, template, text }) { this.pendingSend = { lead: this.contactLead, channel: channel === 'email' ? 'Email' : 'WhatsApp', template, text }; this.contactLead = null; },
    // A phone call (22 Dec 2026): an activity line, the note as a note; only "Answered" sets Reached out. The popup stays open if saving fails.
    async saveCall({ result, note }) {
      const ld = this.contactLead; if (!ld || this.busy) return;
      const answered = result === 'Answered', first = answered && !ld.reachedOut;
      const h = this.entry(`Phone call: ${result}.`);
      const lines = [h, ...(note ? [{ ...this.entry(note), kind: 'note' }] : [])];
      const lastMessage = answered ? { template: 'Phone call', channel: 'Phone call', by: me.name, at: h.at } : null;
      this.busy = true;
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), { updatedAt: serverTimestamp(), history: arrayUnion(...lines), ...(lastMessage ? { lastMessage } : {}), ...(first ? { reachedOutAt: serverTimestamp() } : {}) });
        audit(b, me, { action: 'offlineInquiry.contact', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'call', old: null, new: result }, ...(first ? [{ field: 'reachedOut', old: null, new: 'now' }] : [])] });
        await b.commit();
        this.toTms(ld.id);
        Object.assign(ld, { updated: h.at, ...(lastMessage ? { lastMessage } : {}), ...(first ? { reachedOut: h.at } : {}) });
        ld.history.push(...lines);
        this.okMsg = first ? `${ld.id}: reached out, date saved.` : `${ld.id}: call recorded.`;
        toast(this.okMsg);
        this.contactLead = null;
      } catch (e) { toast(friendlyError(e, 'record the call')); }
      this.busy = false;
    },
    // Confirm sent: the first confirmed message sets Reached out; every one adds a History line and Last message
    async confirmSent() {
      const ps = this.pendingSend; if (!ps || this.busy) return;
      const ld = ps.lead, first = !ld.reachedOut;
      const h = this.entry(`${ps.channel} sent: ${ps.template}.`);
      const lastMessage = { template: ps.template, channel: ps.channel, by: me.name, at: h.at };
      this.busy = true;
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), { updatedAt: serverTimestamp(), history: arrayUnion(h), lastMessage, ...(first ? { reachedOutAt: serverTimestamp() } : {}) });
        audit(b, me, { action: 'offlineInquiry.contact', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'message', old: null, new: `${ps.channel}: ${ps.template}` }, ...(first ? [{ field: 'reachedOut', old: null, new: 'now' }] : [])] });
        await b.commit();
        this.toTms(ld.id);
        Object.assign(ld, { updated: h.at, lastMessage, ...(first ? { reachedOut: h.at } : {}) });
        ld.history.push(h);
        this.okMsg = first ? `${ld.id}: reached out, date saved.` : `${ld.id}: message recorded.`;
        toast(this.okMsg);
        this.pendingSend = null;
      } catch (e) { toast(friendlyError(e, 'record the message')); }
      this.busy = false;
    },
    // 25 Nov 2026 (Khairul): the search matches inquiry no., name (only where you may see it), looking for, source and assigned to
    shown() {
      const q = this.search.trim().toLowerCase();
      const hit = x => !q || [x.id, x.contactName, x.lookingFor, x.source, x.assignedTo].some(v => String(v || '').toLowerCase().includes(q));
      // 21 Dec 2026 (Khairul): leads assigned to the signed-in person come first
      return this.leads.filter(x => this.inFilter(x, this.filter) && hit(x)).sort((a, b) => (this.isMine(b) - this.isMine(a)) || b.id.localeCompare(a.id));
    },
    // "Interested (Pending payment)" -> ["Interested", "(Pending payment)"] so the pill can show it on two lines
    statusParts(k) { const m = /^(.*?)\s*(\(.*\))$/.exec(STATUS[k][0]); return m ? [m[1], m[2]] : [STATUS[k][0], '']; },
    isMine(ld) { return !!ld.assignedToUid && ld.assignedToUid === me.user.uid; },
    // Heading above a row: where "Assigned to you" or "Everyone else" starts, and the first row of every page (only when some leads are yours)
    groupHead(rows, i) {
      const all = this.shown(), mine = all.filter(x => this.isMine(x)).length;
      if (!mine) return '';
      const x = rows[i], first = i === 0, change = i > 0 && this.isMine(rows[i - 1]) !== this.isMine(x);
      if (!first && !change) return '';
      return this.isMine(x) ? `Assigned to you · ${mine}` : `Everyone else · ${all.length - mine}`;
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
    canDelete(ld) { return this.canManage && !ld.bookingId && ld.status !== 'booked'; },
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
        this.toTms(ld.id);
        this.okMsg = `${ld.id} deleted.`;
        this.go('list');
      } catch (e) { this.formError = errText(e, 'delete the inquiry'); }
      this.busy = false;
    },
    // 21 Dec 2026 (Khairul): after every save the lead's card on the TMS board Tenant Leads is made or updated. A failure never blocks the save.
    toTms(id) { syncTenantLead(id).catch(e => { console.error('Task system sync failed:', e); toast(`${id} saved. Its task system card will update on the next change (${e.message}).`); }); },
    canBook(ld) { return ld.status === 'interested' && !ld.bookingId && this.canSeeContact(ld); },
    entry(text) { return { at: nowIso(), by: me.name, uid: me.user.uid, text }; },
    today() { return nowIso().slice(0, 10); },
    // Who may change a lead (status, notes, reached out): as the rules' offlineInquiries update
    canWork(ld) { return CONTACT_ALL.includes(me.role) || me.role === 'operations' || this.isMine(ld); },
    canTake(ld) { return this.canSelf && !ld.assignedToUid && !ld.assignedTo; },
    // Your own notes; Directors any. Entries before 28 Dec 2026 have no uid, so they go by name.
    canChangeNote(n) { return this.canWork(this.lead) && (this.canManage || (n.uid ? n.uid === me.user.uid : n.by === me.name)); },

    openReach() { this.reach = { way: this.reachedVia || 'WhatsApp', date: (this.lead.reachedOut || nowIso()).slice(0, 10), err: '' }; },
    async saveReach(clear = false) {
      const ld = this.lead, r = this.reach; if (!r || this.busy) return;
      if (!clear && (!r.date || r.date > this.today())) return r.err = 'Choose today or an earlier date.';
      const h = this.entry(clear ? 'Reached out set back to Not yet.' : `Reached out by ${r.way} on ${this.short(r.date)}.`);
      const at = clear ? null : r.date === this.today() ? new Date() : new Date(`${r.date}T12:00:00`);
      this.busy = true; r.err = '';
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), { reachedOutAt: at, updatedAt: serverTimestamp(), history: arrayUnion(h) });
        audit(b, me, { action: 'offlineInquiry.reachedOut', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'reachedOut', old: ld.reachedOut || null, new: clear ? null : `${r.date} (${r.way})` }] });
        await b.commit();
        this.toTms(ld.id);
        Object.assign(ld, { reachedOut: clear ? '' : r.date, updated: h.at });
        ld.history.push(h);
        this.reach = null;
        toast(clear ? `${ld.id}: set back to Not yet.` : `${ld.id}: reached out date saved.`);
      } catch (e) { r.err = friendlyError(e, 'save the reached out date'); }
      this.busy = false;
    },

    // Notes live in the lead's history list. Read it again inside a transaction, so a line someone just added is never lost.
    async changeNote(n, text) {
      const ld = this.lead, ref = doc(db, 'offlineInquiries', ld.id), now = nowIso();
      const same = h => h.at === n.src.at && h.by === n.src.by && h.text === n.src.text;
      const history = await runTransaction(db, async tx => {
        const list = [...((await tx.get(ref)).data()?.history || [])];
        const i = list[n.key] && same(list[n.key]) ? n.key : list.findIndex(same);
        if (i < 0) throw stop('This note was changed or deleted by someone else. Reload the page to see the latest.');
        const h = list[i], sys = h.kind === 'note' ? '' : this.splitEntry(h).sys || '';   // older lines hold a status change and a note together
        list.splice(i, 1, ...(sys ? [{ ...h, text: sys }] : []), ...(text ? [{ ...h, text, kind: 'note', editedAt: now }] : []));
        if (!text) list.push(this.entry('Deleted a note.'));
        tx.update(ref, { history: list, updatedAt: serverTimestamp() });
        audit(tx, me, { action: text ? 'offlineInquiry.noteEdit' : 'offlineInquiry.noteDelete', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'note', old: n.text, new: text || null }] });
        return list;
      });
      Object.assign(ld, { history, updated: now });
      this.toTms(ld.id);
    },
    async saveNote(n) {
      const text = (this.noteEdit?.text || '').trim(); if (!text || this.busy) return;
      this.busy = true; this.formError = '';
      try { await this.changeNote(n, text); this.noteEdit = null; toast('Note saved.'); }
      catch (e) { this.formError = errText(e, 'save the note'); }
      this.busy = false;
    },
    async deleteNote(n) {
      if (this.busy || !(await askConfirm({ title: 'Delete this note?', message: `"${n.text.length > 120 ? n.text.slice(0, 120) + '…' : n.text}" will be removed. This can't be undone.`, confirmText: 'Delete note', danger: true }))) return;
      this.busy = true; this.formError = '';
      try { await this.changeNote(n, ''); this.noteEdit = null; toast('Note deleted.'); }
      catch (e) { this.formError = errText(e, 'delete the note'); }
      this.busy = false;
    },

    // Assign to me: a transaction, so two people pressing at once can't both get the lead
    async take(ld) {
      if (this.busy || !this.canTake(ld)) return;
      const h = this.entry(`Assigned to ${me.name}.`), ref = doc(db, 'offlineInquiries', ld.id);
      this.busy = true; this.error = ''; this.formError = '';
      try {
        await runTransaction(db, async tx => {
          const d = (await tx.get(ref)).data() || {};
          if (d.assignedToUid) throw stop(`${ld.id} was just assigned to ${d.assignedToName || 'someone else'}.`);
          tx.update(ref, { assignedToUid: me.user.uid, assignedToName: me.name, updatedAt: serverTimestamp(), history: arrayUnion(h) });
          audit(tx, me, { action: 'offlineInquiry.assign', entity: `offlineInquiries/${ld.id}`, changes: [{ field: 'assignedTo', old: null, new: me.name }] });
        });
        this.toTms(ld.id);
        toast.ok(`${ld.id} is assigned to you.`);
        // Phone, email and the website chat open up now that it is theirs; a note being typed stays
        if (this.view === 'lead') { const { note, status } = this.upd; await this.loadLead(ld.id); if (this.lead) this.upd = { assignedToUid: this.lead.assignedToUid || '', status, note }; }
        else await this.loadList();
      } catch (e) { toast(errText(e, 'assign the inquiry')); }
      this.busy = false;
    },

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
        this.toTms(ld.id);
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

    // Log inquiry steps (21 Dec 2026)
    stepProblem(n) {
      const f = this.form;
      if (n === 1) {
        if (!f.contactName.trim() && !f.phone.trim()) return 'Add a name or phone number so Operations can follow up.';
        if (!emailOk(f.email.trim())) return 'That email address doesn\'t look right. Check it or leave it empty.';
      }
      if (n === 2 && !f.lookingFor.trim()) return 'Say what they are looking for, e.g. Monthly rental, 2 bedrooms, Ampang.';
      return '';
    },
    // Next and the step bar move freely (so the tutorial and quick walk-ins are not blocked); Save checks every step and jumps to the one with the problem
    nextStep() { this.formError = ''; if (this.step < 3) this.step++; },
    goStep(n) { this.formError = ''; this.step = n; },
    async saveNew() {
      const f = this.form;
      for (const n of [1, 2]) { const p = this.stepProblem(n); if (p) { this.step = n; return this.formError = p; } }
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
        this.toTms(id);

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
      const noteText = u.note.trim();
      if (!parts.length && !noteText) return this.formError = 'Nothing changed. Pick a status or write a note.';
      // 21 Dec 2026: what the system did and the person's note are separate entries (the note has kind 'note'), so Notes can show it on its own
      const entries = [...(parts.length ? [this.entry(parts.join(' '))] : []), ...(noteText ? [{ ...this.entry(noteText), kind: 'note' }] : [])];
      const h = entries[entries.length - 1];
      const change = { status: u.status, updatedAt: serverTimestamp(), history: arrayUnion(...entries),
        ...(reassign ? { assignedToUid: who?.uid || null, assignedToName: who?.name || null } : {}) };
      this.busy = true;
      try {
        const b = writeBatch(db);
        b.update(doc(db, 'offlineInquiries', ld.id), change);
        audit(b, me, { action: 'offlineInquiry.update', entity: `offlineInquiries/${ld.id}`, reason: u.note.trim(),
          changes: [...(u.status !== ld.status ? [{ field: 'status', old: ld.status, new: u.status }] : []),
            ...(reassign ? [{ field: 'assignedTo', old: ld.assignedTo || null, new: who?.name || null }] : [])] });
        await b.commit();
        this.toTms(ld.id);
        Object.assign(ld, { status: u.status, updated: h.at, ...(reassign ? { assignedToUid: who?.uid || null, assignedToName: who?.name || null, assignedTo: who?.name || '' } : {}) });
        ld.history.push(...entries);
        this.formError = ''; this.upd.note = ''; this.okMsg = noteText && !parts.length ? 'Note added.' : `${ld.id} updated.`;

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
        this.toTms(ld.id);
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
.lead-pill { white-space: nowrap; text-align: center; line-height: 1.25; }
.lead-pill small { display: block; font-size: 11px; font-weight: 600; opacity: .85; }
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
    /* The steps keep one height so a dropdown (Property, Operations member) opens inside the box instead of being cut off */
    .ls-drawer { height: min(700px, 90dvh); }
    .ls-drawer .drawer-body { min-height: 0; }
    .ls-wide { grid-column: 1 / -1; }
    .ls-steps { display: flex; align-items: center; padding: 14px 24px 4px; }
    .ls-s { display: flex; align-items: center; gap: 8px; border: 0; background: none; font: inherit; font-weight: 600; font-size: 13.5px; color: var(--muted); cursor: pointer; padding: 0; }
    .ls-s b { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--border); display: flex; align-items: center; justify-content: center; font-size: 12.5px; }
    .ls-s.on { color: var(--text); } .ls-s.on b { background: var(--accent); border-color: var(--accent); color: #fff; }
    .ls-s.dn { color: var(--text-2); } .ls-s.dn b { background: #d9f2e3; border-color: #d9f2e3; color: #1c6b43; }
    .ls-line { flex: 1; height: 2px; background: var(--border); margin: 0 10px; } .ls-line.dn { background: var(--accent); }
    .ls-t { font-size: 17px; font-weight: 700; margin-bottom: 2px; } .ls-d { color: var(--muted); font-size: 13px; margin-bottom: 12px; min-height: 0; }
    .ls-sum { background: var(--surface-2, #f7f8fa); border-radius: 12px; padding: 10px 14px; font-size: 13.5px; color: var(--text-2); margin-top: 12px; }
    .ls-sum b { color: var(--text); }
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
    .chatlog .cm { max-width: 72%; font-size: 13px; line-height: 1.5; padding: 8px 12px; border-radius: 12px; white-space: pre-wrap; word-break: break-word; }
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
    /* Cards view (21 Dec 2026, Khairul): same pattern as Bookings cards */
    .gear-btn { white-space: nowrap; }
    /* 22 Dec 2026 (Khairul's picture): grey track, the picked one a pale theme pill with theme-colour text */
    .view-seg { position: relative; isolation: isolate; margin-left: auto; display: grid; grid-template-columns: 1fr 1fr; padding: 3px; background: var(--surface-2, #eef0f3); border: 1px solid var(--border); border-radius: 12px; }
    .view-seg::before { content: ""; position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc(50% - 3px); border-radius: 9px; background: var(--accent-soft); z-index: -1; transition: transform .28s var(--ease, ease); }
    .view-seg.cards::before { transform: translateX(100%); }
    .view-seg button { border: 0; background: none; color: var(--muted); font: inherit; font-size: 14px; font-weight: 600; height: 34px; padding: 0 17px; border-radius: 9px; cursor: pointer; transition: color .2s; }
    .view-seg button:hover { color: var(--accent); }
    .view-seg button.on { color: var(--accent); }
    @media (prefers-reduced-motion: reduce) { .view-seg::before { transition: none; } }
    .gear-btn { margin-left: auto; }
    .view-seg + .gear-btn { margin-left: 0; }
    .ld-list { display: flex; flex-direction: column; gap: 10px; margin-top: 4px; }
    .ld-sec { display: flex; align-items: center; gap: 8px; margin: 6px 2px 2px; font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--accent); }
    .ld-sec::after { content: ''; flex: 1; height: 1px; background: color-mix(in srgb, var(--accent) 30%, transparent); }
    .ld-sec.g { color: var(--muted); margin-top: 14px; } .ld-sec.g::after { background: var(--border); }
    .ld-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
    .ld-card.mine { background: color-mix(in srgb, var(--accent) 6%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 28%, transparent); }
    .t-name { font-weight: 400; } .t-no { color: var(--muted); font-size: 13px; white-space: nowrap; }
    /* 22 Dec 2026 (Khairul): the list table zoomed out. Phone cards keep their usual size */
    @media (min-width: 601px) {
      .ld-table { font-size: 11.5px; }
      .ld-table th { font-size: 10.5px; padding: 7px 8px; }
      .ld-table td { padding: 6px 8px; line-height: 1.3; }
      .ld-table .pill { font-size: 10px; padding: 1px 7px; }
      .ld-table .t-no { font-size: 11px; }
      .ld-table .assign-sel { font-size: 11.5px; min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
      .ld-table tr.sec-row > td { font-size: 10px; padding: 9px 10px 3px; }
    }
    .t-look { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-width: 380px; }
    tr.sec-row > td { padding: 12px 12px 4px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--accent); background: var(--surface); border-bottom: 0; }
    tr.sec-row > td.g { color: var(--muted); }
    @media (max-width: 600px) { tr.sec-row { display: none; } }
    tr.row-mine > td { background: color-mix(in srgb, var(--accent) 6%, transparent); }
    .ld-head, .ld-card { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.3fr) 340px 150px 24px; align-items: center; gap: 20px; }
    .ld-head { padding: 0 18px 6px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
    .ld-head .r { text-align: right; }
    .ld-head .c { text-align: center; }
    .ld-card { border: 1px solid var(--border); border-radius: 12px; padding: 14px 18px; cursor: pointer; background: var(--surface); transition: border-color var(--fast), box-shadow var(--fast); }
    .ld-card:hover, .ld-card:focus-visible { border-color: color-mix(in srgb, var(--accent) 45%, transparent); box-shadow: 0 4px 14px rgba(0, 0, 0, .07); outline: none; }
    .ld-card:hover .view-chev, .ld-card:focus-visible .view-chev { color: var(--theme-color, var(--brand)); transform: translateX(2px); }
    .ld-main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .ld-name { font-size: 16px; font-weight: 700; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ld-no { font-size: 12px; font-weight: 500; color: var(--muted); margin-left: 6px; }
    .ld-sub { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; font-weight: 500; color: var(--text-2); }
    .ld-look { font-size: 14px; line-height: 1.45; min-width: 0; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .ld-dates { display: grid; grid-template-columns: 1fr 1.35fr 1fr; gap: 12px; border-left: 1px solid var(--border); padding-left: 16px; }
    .ld-dates > div { text-align: center; }
    .ld-dates .ld-k { display: block; white-space: nowrap; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    .ld-dates b { display: block; font-weight: 600; font-size: 14px; margin-top: 2px; }
    .ld-dates .dim { color: var(--muted); font-weight: 500; }
    .ld-side { display: flex; justify-content: flex-end; }
    .av { width: 22px; height: 22px; border-radius: 50%; background: var(--accent); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex: none; }
    @media (max-width: 1100px) {
      .ld-head { display: none; }
      .ld-card { grid-template-columns: minmax(0, 1fr) auto; gap: 10px 12px; }
      .ld-main, .ld-look, .ld-dates { grid-column: 1; } .ld-side { grid-column: 2; grid-row: 1; } .ld-card .view-chev { grid-column: 2; grid-row: 2; justify-self: end; }
      .ld-dates { border-left: 0; padding-left: 0; max-width: 360px; }
    }
    .lead-empty { padding: 12px 4px; }
    .sm { font-size: 12.5px; }
    /* Lead page */
    .lead-title { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .lead-title h1 { margin: 0; }
    /* Lead page (21 Dec 2026): status pill menu, note box, notes, Activity under Contact */
    .lead-meta { display: flex; gap: 6px 18px; flex-wrap: wrap; color: var(--muted); font-size: 14px; margin-top: 4px; }
    .lead-meta b { color: var(--text); font-weight: 600; }
    .enq-tools { display: flex; align-items: center; gap: 14px; }
    .st-wrap { position: relative; display: inline-block; }
    .st-pick { width: 248px; max-width: 100%; }
    .st-pick :deep(.op-btn) { width: 100%; }
    .st-pick :deep(.op-pop) { width: 100%; max-width: none; }
    .enq-main { margin: 0 0 8px; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
    .enq-facts { display: flex; gap: 6px 14px; flex-wrap: wrap; color: var(--text-2); font-size: 13px; margin-bottom: 8px; }
    .quote { margin: 8px 0 0; padding-left: 14px; border-left: 3px solid var(--border); color: var(--text-2); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
    .composer { border: 1.5px solid var(--accent); border-radius: 14px; box-shadow: 0 0 0 4px var(--accent-soft); background: var(--surface); margin-bottom: 18px; overflow: hidden; }
    .mv-chip { display: inline-flex; align-items: center; gap: 8px; margin: 10px 14px 0; padding: 3px 6px 3px 10px; border-radius: 8px; background: #d9f2e3; color: #1c6b43; font-size: 13px; font-weight: 600; }
    .mv-chip button { border: 0; background: none; color: inherit; cursor: pointer; font-size: 13px; padding: 2px 4px; }
    .comp-in { display: block; width: 100%; border: 0; outline: 0; resize: vertical; min-height: 72px; padding: 14px 16px; background: transparent; color: var(--text); font: inherit; line-height: 1.45; }
    .comp-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; border-top: 1px solid var(--border); padding: 8px 10px 8px 16px; }
    .hint { color: var(--muted); font-size: 12.5px; }
    .nt { display: flex; gap: 12px; padding: 14px; border-radius: 12px; background: var(--surface-2, #f7f8fa); border: 1px solid var(--border); margin-bottom: 10px; }
    .nt.latest { background: #fffbea; border-color: #f3e3a1; color: #1a2230; }
    .nt p { margin: 4px 0 0; font-size: 15px; white-space: pre-wrap; overflow-wrap: anywhere; }
    .nt-av { width: 32px; height: 32px; border-radius: 50%; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; flex: none; }
    .nt-body { flex: 1; min-width: 0; }
    .nt-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px 12px; }
    .nt-tools { display: flex; gap: 4px; flex: none; margin: -4px -6px 0 0; }
    .nt-tools button { border: 0; background: none; color: var(--accent); font-size: 16px; line-height: 1; cursor: pointer; width: 34px; height: 34px; padding: 0; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
    .nt-tools button:hover { background: var(--accent-soft); }
    .nt.latest .nt-tools button { color: #b03a22; } .nt.latest .nt-tools button:hover { background: #fdecc8; }
    .nt-edit { width: 100%; margin-top: 8px; resize: vertical; line-height: 1.45; }
    .nt-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
    .reach-link { margin-left: 6px; }
    .reach-ways { display: flex; gap: 8px; flex-wrap: wrap; margin: 14px 0; }
    .reach-ways button { border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 10px; padding: 8px 14px; font: inherit; font-weight: 600; font-size: 14px; cursor: pointer; }
    .reach-ways button.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
    .take-btn { padding: 5px 12px; min-height: 34px; font-size: 13px; border-color: var(--accent); color: var(--accent); white-space: nowrap; }
    .nt-who { font-weight: 700; } .nt-when { color: var(--muted); font-size: 12.5px; margin-left: 8px; }
    .nt.latest .nt-when { color: #6b7280; }
    .nt-tag { font-size: 11px; font-weight: 700; letter-spacing: .05em; color: #8a5a00; background: #fdecc8; border-radius: 6px; padding: 2px 7px; margin-left: 8px; }
    .comp-split { border-top: 1px solid var(--border); margin-top: 12px; padding-top: 12px; display: grid; gap: 8px; }
    .comp-split .field { margin: 0; }
    .comp-split .upd-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 2px 0 0; }
    .comp-split .upd-actions .btn { width: 100%; justify-content: center; }
    .comp-split .wa-btn { margin-top: 0; }
    .comp-hr { border: 0; border-top: 1px solid var(--border); margin: 6px 0 4px; }
    .wa-btn { width: 100%; font-weight: 700; }
    .act-card { padding: 0; }
    .act-head { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: 14px 20px; border: 0; background: none; color: var(--text-2); font: inherit; font-weight: 600; cursor: pointer; }
    .act-card .tl { margin: 0 20px 14px 26px; }
    .del-btn { width: 100%; }
    .note-row { display: flex; gap: 8px; align-items: flex-start; } .note-row .input { flex: 1; min-width: 0; }
    .tl { border-left: 2px solid var(--border); margin-left: 6px; padding-left: 16px; }
    .ev { position: relative; padding: 4px 0 14px; }
    .ev::before { content: ""; position: absolute; left: -23px; top: 9px; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
    .ev.w::before { background: #2fa36b; } .ev.m::before { background: #9aa1ad; }
    .ev-t { font-size: 14px; overflow-wrap: anywhere; } .ev small { color: var(--muted); font-size: 12px; }
    .sent-sub { margin: 4px 0 10px; font-size: 14px; }
</style>
