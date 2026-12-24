<template>
  <main class="content ol-flow">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice warn" v-if="syncNotes.length"><template v-for="(n, i) in syncNotes" :key="i"><div>{{ n }}</div></template></div>

    <!-- Back to the Owner Leads list (13 Nov 2026: replaces the Listings panel button); with a listing open it sits in its header instead -->
    <div class="ol-bar" v-if="mode && !(mode === 'listing' && l && d)">
      <router-link class="ol-back" to="/Procurement/listing-flow">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        Back to Owner Leads
      </router-link>
      <span class="ol-bar-fill"></span>
    </div>

    <!-- + New listing: a popup over the list (16 Nov 2026). The old /Procurement/listing-flow/new address opens it too. -->
    <NewLead v-if="newOpen" :properties="properties" @cancel="closeNew" @saved="onNewSaved" @dirty="v => newDirty = v" />

    <template v-if="mode === 'listing' && l && d">
      <div class="page-head ol-head">
        <div class="ol-head-main">
          <router-link class="ol-back" to="/Procurement/listing-flow">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            Back to Owner Leads
          </router-link>
          <div class="ol-kicker"><b>{{ l.id }}</b><span>{{ `Started ${full(l.startedOn)} by ${l.createdByName || '—'}` }}</span></div>
          <!-- Header: the task system card's subject, then the property and unit (same as the Owner Leads cards) -->
          <h1>{{ subject || placeOf(l) }}</h1>
          <div class="ol-place" v-if="subject">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /></svg>
            <span :class="{ none: !(l.property || l.unit) }">{{ [l.property, l.unit].filter(Boolean).join(' · ') || 'Property not set' }}</span>
          </div>
          <div class="ol-tms">
            <span class="pill" :class="LEAD_STATUS[leadStatus].pill">{{ LEAD_STATUS[leadStatus].label }}</span>
            <span class="muted" :title="'Aging: days to signed, then from signed to live'">{{ agingOf(l, now).text }}</span>
            <span class="ol-sep" aria-hidden="true">|</span>
            <span class="pill" :class="tmsState(l)[1]">{{ `Task system: ${tmsState(l)[0]}` }}</span>
            <span class="muted" v-if="l.tmsTaskId">{{ procTask ? `Procurement task ${procTask.completed ? 'Completed' : procTask.status || 'Open'} · ${procTask.subtasksDone} of ${procTask.subtasksTotal}` : l.tmsSync?.linked === false ? 'Not linked yet' : tasksError ? 'Could not read the task' : '…' }}</span>
            <span class="muted" v-else>{{ l.websiteLeadId ? 'Started from a website chat lead.' : 'Started here, not from a task.' }}</span>
            <button class="editlink" v-if="l.tmsTaskId || d.marketing.taskId" @click="loadTasks()" :disabled="tasksLoading">{{ tasksLoading ? 'Checking…' : 'Refresh' }}</button>
          </div>
        </div>
        <div class="head-tools">
          <div class="more-wrap" v-if="moreItems">
            <button type="button" class="btn more-btn" aria-label="More actions" :aria-expanded="String(moreOpen)" @click="moreOpen = !moreOpen">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </button>
            <template v-if="moreOpen">
              <div class="more-back" @click="moreOpen = false"></div>
              <div class="more-menu" role="menu">
                <button type="button" role="menuitem" class="danger-text" v-if="canNotProceed" @click="moreOpen = false; npOpen = true; npReason = ''">Not proceeding</button>
                <button type="button" role="menuitem" v-if="isDirector && leadStatus === 'cancelled'" @click="moreOpen = false; reopen()" :disabled="busy">Reopen</button>
                <button type="button" role="menuitem" class="danger-text" v-if="isDirector" @click="moreOpen = false; delOpen = true; delReason = ''; delTyped = ''">Delete listing</button>
              </div>
            </template>
          </div>
        </div>
      </div>

      <div class="tms-sending" v-if="tmsSending" role="status" aria-live="polite">
        <span>Updating the task system…</span>
        <div class="loading-bar"></div>
      </div>
      <div class="notice warn unsent" v-else-if="l.tmsTaskId && l.tmsSync?.pending">
        <span>{{ `Not sent to task system. ${l.tmsSync.error || 'The last change has not reached the task.'} The change is saved here.` }}</span>
        <button class="btn" v-if="canEdit" @click="sendNow()" :disabled="busy">Send now</button>
      </div>
      <div class="notice warn" v-if="leadStatus === 'cancelled'">{{ `Not proceeding${l.cancelledBy ? ' (' + l.cancelledBy + ')' : ''}: ${l.cancelReason || 'no reason given'}. The listing is read-only${isDirector ? '; Reopen (in the ⋯ menu) brings it back.' : '; only a Director can reopen it.'}` }}</div>
      <div class="notice warn" v-if="leadStatus === 'live' && !d.live.live">The card was moved to Live in the task system, but the Live stage here is not marked yet.</div>
      <div class="notice warn" v-if="remoteChanged">Someone else saved this listing while you were editing. Save keeps your version; Discard shows theirs.</div>
      <div class="notice error" v-show="formError">{{ formError }}</div>

      <!-- Stages: a slim stepper -->
      <nav class="ol-stepper" :style="{ '--n': stageKeys.length }" aria-label="Stages">
        <template v-for="(k, i) in stageKeys" :key="k">
          <button type="button" class="st" :class="{ on: tab === k, done: stageDoneOf(d, k), part: stagePartOf(d, k), now: currentKey === k && !stageDoneOf(d, k) }"
            :aria-current="tab === k ? 'step' : null" @click="openStage(k)">
            <span class="st-track"><span class="st-dot">{{ stageDoneOf(d, k) ? '✓' : stagePartOf(d, k) ? '–' : i + 1 }}</span><span class="st-bar" v-if="i < stageKeys.length - 1"></span></span>
            <b>{{ STAGES[k].short }}</b>
            <small>{{ stageNote(d, k) }}</small>
          </button>
        </template>
      </nav>

      <div class="ol-body">
        <div class="ol-main">
          <StageAgreement v-if="tab === 'agreement'" :d="d" :c="c" :saved="saved" :portfolio="l.portfolio || null" :properties="properties" :owners="owners"
            :can-edit="editable" :can-see-contact="canSeeContact" :can-add-portfolio="canAddPortfolio" :busy="busy" :dirty="dirty" :n="numberOf('agreement')" @create-portfolio="makeInPortfolio()" />
          <StageServices v-else-if="tab === 'services'" :d="d" :can-edit="editable" :n="numberOf('services')" />
          <StageRenovation v-else-if="tab === 'renovation'" :d="d" :listing-id="l.id" :can-edit="editable" :n="numberOf('renovation')" @copy="copy" />
          <StageFurniture v-else-if="tab === 'furniture'" :d="d" :can-edit="editable" :n="numberOf('furniture')" @copy="copy" />
          <StagePayment v-else-if="tab === 'payment'" :d="d" :listing-id="l.id" :can-edit="editable" :busy="busy" :pdf-busy="pdfBusy" :n="numberOf('payment')" @confirm-payment="confirmPayment" @download-quote="downloadQuote" />
          <StageSetup v-else-if="tab === 'setup'" :d="d" :c="c" :can-edit="editable" :can-see-contact="canSeeContact" :n="numberOf('setup')" />
          <StageMarketing v-else-if="tab === 'marketing'" :d="d" :can-edit="editable" :busy="busy" :mk-task="mkTask" :tasks-error="tasksError" :tasks-loading="tasksLoading"
            :n="numberOf('marketing')" @go-live="goLive" @refresh-tasks="loadTasks" />
          <StageLive v-else-if="tab === 'live'" :d="d" :portfolio="l.portfolio || null" :can-edit="editable" :busy="busy" :can-add-portfolio="canAddPortfolio" :can-add-owner="canAddOwner"
            :can-see-contact="canSeeContact" :mk-task="mkTask" :n="numberOf('live')" @mark-live="markLive" @to-portfolio="toPortfolio" />
        </div>

        <!-- Summary: the key facts, and the latest remark -->
        <aside class="ol-side" aria-label="Summary">
          <section class="card ol-sum">
            <h2>Summary</h2>
            <template v-for="f in facts" :key="f[0]">
              <div class="ol-fact"><span>{{ f[0] }}</span><span>{{ f[1] }}</span></div>
            </template>
            <div class="ol-rem">
              <div class="ol-sum-head"><span class="ol-rem-label">Remarks</span><span class="muted">{{ `${d.remarksLog.length} comment${d.remarksLog.length === 1 ? '' : 's'}` }}</span></div>
              <template v-if="lastRemark">
                <div class="rm-meta"><b>{{ lastRemark.byName || 'Earlier remarks' }}</b><template v-if="lastRemark.at">{{ ` · ${stamp(lastRemark.at)}` }}</template></div>
                <p class="rm-text">{{ lastRemark.text }}</p>
              </template>
              <p class="muted ol-rem-none" v-else>No remarks yet.</p>
            </div>
            <div class="ol-sum-btns">
              <button type="button" class="btn" @click="showDetails = true">{{ editable ? 'Edit details' : 'Details' }}</button>
              <button type="button" class="btn" @click="histOpen = true">{{ `History · ${l.history.length}` }}</button>
            </div>
          </section>
        </aside>
      </div>
    </template>

    <div class="card ol-empty" v-else-if="mode === 'listing' && notFound"><p>{{ `No listing ${$route.params.id}, or you can't open it.` }}</p></div>
    <div class="card ol-empty" v-else-if="mode === 'listing'"><SkeletonRows :rows="4" /></div>
    <!-- Nothing open: every owner lead, as a table or cards (13 Nov 2026: Owner Leads and Listing Flow are one page) -->
    <template v-else>
      <div class="page-head ol-home-head">
        <div><h1>Owner Leads</h1><p class="sub">View all owner leads from New to Live. Open any lead to update its listing step by step.</p>
          <div class="ov-live"><LiveStatus :status="liveStatus.list?.status" :last-updated="liveStatus.list?.lastUpdated" />
            <LiveStatus v-if="readsLeads" :status="liveStatus.leads?.status" :last-updated="liveStatus.leads?.lastUpdated" time /></div></div>
        <div class="head-tools">
          <!-- 16 Nov 2026: for Directors a Manage listings drop-down (New listing, Set defaults, Update older listings); others get + New listing -->
          <div class="nl-menu" v-if="canEdit" v-esc="() => { nlMenu = false }">
            <button type="button" class="btn btn-primary" :aria-expanded="String(nlMenu)" aria-haspopup="menu" @click="isTop ? (nlMenu = !nlMenu) : openNewListing()">
              {{ isTop ? 'Manage listings' : '+ New listing' }}<svg v-if="isTop" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
            <div class="nl-back" v-if="nlMenu" @click="nlMenu = false"></div>
            <div class="nl-pop" v-if="nlMenu" role="menu">
              <button type="button" role="menuitem" @click="nlMenu = false; openNewListing()"><b>New listing</b><small>For a unit with no task in the task system</small></button>
              <button type="button" role="menuitem" @click="nlMenu = false; $router.push('/Procurement/listing-flow/defaults')"><b>Set defaults</b><small>Operations Setup and Marketing rows for new listings</small></button>
              <button type="button" role="menuitem" v-if="plan.length" @click="nlMenu = false; migrateOpen = true"><b>{{ `Update older listings (${plan.length})` }}</b><small>Bring listings made before the latest changes up to date</small></button>
            </div>
          </div>
        </div>
      </div>
      <div class="notice warn" v-show="leadsError">{{ leadsError }}</div>
      <LeadsBoard :rows="boardRows" :listings="listings" :loading="listLoading" :busy="busy" :can-see-contact="canSeeContact" :can-start="canEdit && hasInbox" :can-start-web="canEdit" @start="askStart" />
      <p class="page-note">New leads are cards on the task system's Owner Leads board (Business Development &amp; Procurement), and owners who asked for a call back in the website chat (source Website chat), that nobody has started yet. Owner phone numbers and emails are shown only to Directors, Procurement and Operations.</p>
    </template>

    <!-- Director: older listings get the lead statuses (preview first) -->
    <div class="modal-back" v-if="migrateOpen" @click.self="migrateOpen = false" v-esc="() => { migrateOpen = false }">
      <div class="modal" role="dialog" aria-label="Update older listings" style="max-width:720px;width:calc(100% - 32px)">
        <div class="card-head"><h2>Update older listings</h2></div>
        <p class="help">These listings were made before the lead statuses. Each gets the status below (agreement signed = Signed, Live = Live, else In progress), and the signed and live dates from its history for the aging counter. Their cards on the Owner Leads board are moved to match.</p>
        <div class="table-wrap" style="max-height:360px;overflow:auto">
          <table class="table">
            <thead><tr><th>Listing</th><th>Property / unit</th><th>Now</th><th>Becomes</th><th>Signed</th><th>Live</th></tr></thead>
            <tbody><template v-for="p in plan" :key="p.id"><tr><td><b>{{ p.id }}</b></td><td>{{ p.place }}</td><td>{{ p.from }}</td><td>{{ LEAD_STATUS[p.to].label }}</td><td>{{ full(p.signedIso) || '—' }}</td><td>{{ full(p.liveIso) || '—' }}</td></tr></template></tbody>
          </table>
        </div>
        <div class="modal-foot"><button class="btn" @click="migrateOpen = false">Cancel</button><button class="btn btn-primary" @click="migrate()" :disabled="busy">{{ `Update ${plan.length} listings` }}</button></div>
      </div>
    </div>

    <!-- one Save / Discard bar for the whole listing (same as Profile & Appearance) -->
    <div class="save-bar" v-if="editable && mode === 'listing' && dirty" role="region" aria-label="Unsaved listing changes">
      <span>Unsaved changes</span>
      <button class="btn" @click="discard()" :disabled="busy">Discard</button>
      <button class="btn btn-primary" @click="save()" :disabled="busy">Save</button>
    </div>

    <!-- History -->
    <div class="modal-back" v-if="histOpen && l" @click.self="histOpen = false" v-esc="() => { histOpen = false }">
      <div class="modal" role="dialog" aria-label="History" style="max-width:560px;width:calc(100% - 32px)">
        <div class="card-head"><h2>History</h2></div>
        <div class="hist timeline">
          <template v-for="(h, i) in l.history.slice().reverse()" :key="i">
            <div><small>{{ `${stamp(h.at)} · ${h.by}` }}</small><span>{{ h.text }}</span></div>
          </template>
          <p class="muted" v-show="!l.history.length">Nothing yet.</p>
        </div>
        <div class="modal-foot"><button type="button" class="btn" @click="histOpen = false">Close</button></div>
      </div>
    </div>

    <!-- Details -->
    <div class="modal-back" v-if="showDetails && d" @click.self="showDetails = false" v-esc="() => { showDetails = false }">
      <div class="modal details-modal" role="dialog" aria-label="Listing details">
        <div class="notice error" v-show="formError">{{ formError }}</div>
        <div class="card-head"><h2>Details</h2><span class="muted" v-show="dirty">Unsaved changes</span></div>
        <div class="d-grid" v-if="editable">
          <PropertyField :o="d" :properties="properties" id="mdProp" />
          <FormField id="mdUnit" label="Unit" v-model="d.unit" placeholder="e.g. DM 12-03" />
          <FormField id="mdOwner" label="Owner name" v-model="d.ownerName" placeholder="e.g. Owner A" />
          <FormField id="mdDue" label="Due date" type="date" v-model="d.dueDate" />
          <template v-if="canSeeContact">
            <FormField id="mdPhone" label="Owner phone" v-model="c.ownerPhone" inputmode="tel" />
            <FormField id="mdEmail" label="Owner email" type="email" v-model="c.ownerEmail" />
          </template>
          <div class="field"><label for="mdType">Unit type</label><select class="select" id="mdType" v-model="d.unitType"><option value="">Not set</option><template v-for="t in UNIT_TYPES" :key="t"><option :value="t">{{ t }}</option></template></select></div>
          <FormField id="mdSize" label="Size (sq ft)" v-model="d.sizeSqft" inputmode="numeric" placeholder="e.g. 850" />
          <div class="field"><label for="mdSrc">Source</label><select class="select" id="mdSrc" v-model="d.source"><option value="">Not set</option><template v-for="t in SOURCES" :key="t"><option :value="t">{{ t }}</option></template></select></div>
          <div class="field span2"><label for="mdRem">{{ `Remarks (${d.remarksLog.length})` }}</label>
            <div class="rm-list" v-if="d.remarksLog.length">
              <template v-for="(r, i) in d.remarksLog" :key="i">
                <div class="rm-item"><div class="rm-meta"><b>{{ r.byName || 'Earlier remarks' }}</b><template v-if="r.at">{{ ` · ${stamp(r.at)}` }}</template></div><p class="rm-text">{{ r.text }}</p></div>
              </template>
            </div>
            <textarea class="input" id="mdRem" v-model="newRemark" placeholder="Write a comment… e.g. Owner prefers WhatsApp after 6 pm"></textarea>
            <p class="help">Added with Save details, and sent to the task system card as a comment.</p></div>
          <div class="field span2"><label for="mdDesc">Description</label><textarea class="input" id="mdDesc" v-model="d.description"></textarea></div>
        </div>
        <div class="d-grid" v-else>
          <div class="kv"><span>Property</span><span>{{ d.property || '—' }}</span></div>
          <div class="kv"><span>Unit</span><span>{{ d.unit || '—' }}</span></div>
          <div class="kv"><span>Owner</span><span>{{ d.ownerName || '—' }}</span></div>
          <template v-if="canSeeContact">
            <div class="kv"><span>Owner phone</span><span>{{ c.ownerPhone || '—' }}</span></div>
            <div class="kv"><span>Owner email</span><span>{{ c.ownerEmail || '—' }}</span></div>
          </template>
          <div class="kv"><span>Due</span><span>{{ full(d.dueDate) || '—' }}</span></div>
          <div class="kv"><span>Unit type</span><span>{{ d.unitType || '—' }}</span></div>
          <div class="kv"><span>Size</span><span>{{ d.sizeSqft ? `${d.sizeSqft} sq ft` : '—' }}</span></div>
          <div class="kv"><span>Source</span><span>{{ d.source || '—' }}</span></div>
          <div class="span2"><div class="kv"><span>{{ `Remarks (${d.remarksLog.length})` }}</span><span v-if="!d.remarksLog.length">—</span></div>
            <div class="rm-list" v-if="d.remarksLog.length">
              <template v-for="(r, i) in d.remarksLog" :key="i">
                <div class="rm-item"><div class="rm-meta"><b>{{ r.byName || 'Earlier remarks' }}</b><template v-if="r.at">{{ ` · ${stamp(r.at)}` }}</template></div><p class="rm-text">{{ r.text }}</p></div>
              </template>
            </div></div>
          <p class="pre span2" v-if="d.description">{{ d.description }}</p>
        </div>
        <p class="help" v-if="!canSeeContact">Owner phone and email are shown only to Procurement and the Directors.</p>
        <div class="modal-foot"><button type="button" class="btn" @click="showDetails = false">Close</button><button type="button" class="btn btn-primary" v-if="editable" :disabled="busy" @click="save().then(ok => { if (ok) showDetails = false })">Save details</button></div>
      </div>
    </div>

    <!-- Start listing: the lead's details first -->
    <div class="modal-back" v-if="startLead" @click.self="startLead = null" v-esc="() => { startLead = null }">
      <div class="modal" role="dialog" aria-label="Start listing" style="max-width:560px;width:calc(100% - 32px)">
        <div class="card-head"><h2>{{ startLead.web ? 'Website lead' : 'Start listing' }}</h2></div>
        <!-- 1 Dec 2026: an owner who asked for a call back in the website chat; filled in from what they told Willow -->
        <p class="help" v-if="startLead.web">{{ `${startLead.ownerName || 'The owner'} asked for a call back in the website chat on ${full(tmsDate(startLead.createdAt)) || 'an unknown date'}.${startLead.stateTyped && !startForm.state ? ` They wrote the state as "${startLead.stateTyped}".` : ''} Start listing gives it the next NL number; call the owner and add the unit later.` }}</p>
        <p class="help" v-else>{{ `"${startLead.title}" gets the next NL number, is linked to its card, and the card moves to In Progress. These can be filled in later too.` }}</p>
        <div class="notice error" v-show="startError">{{ startError }}</div>
        <div class="field" v-if="startLead.web && webNo"><label class="req" for="slNo">Why is the owner not interested?</label>
          <textarea class="input" id="slNo" v-model="webNoReason" placeholder="e.g. Owner already has a manager"></textarea>
          <p class="help">The lead leaves the New list. Nothing else changes.</p></div>
        <div class="d-grid" v-else>
          <template v-if="startLead.web">
            <PropertyField :o="startForm" :properties="properties" id="slProp" />
            <FormField id="slOwner" label="Owner name" v-model="startForm.ownerName" />
            <template v-if="canSeeContact">
              <FormField id="slPhone" label="Owner phone" v-model="startContact.ownerPhone" inputmode="tel" />
              <FormField id="slEmail" label="Owner email" type="email" v-model="startContact.ownerEmail" />
            </template>
          </template>
          <div class="field"><label for="slState" class="req">State</label><OptionPicker class="full-pick" v-model="startForm.state" :options="[{ value: '', label: 'Choose the state' }, ...stateList.map(s => ({ value: s, label: s }))]" label="State" /></div>
          <div class="field"><label for="slType">Unit type</label><select class="select" id="slType" v-model="startForm.unitType"><option value="">Not set</option><template v-for="t in UNIT_TYPES" :key="t"><option :value="t">{{ t }}</option></template></select></div>
          <FormField id="slSize" label="Size (sq ft)" v-model="startForm.sizeSqft" inputmode="numeric" placeholder="e.g. 850" />
          <div class="field"><label for="slSrc">Source</label><select class="select" id="slSrc" v-model="startForm.source"><option value="">Not set</option><template v-for="t in SOURCES" :key="t"><option :value="t">{{ t }}</option></template></select></div>
          <div class="field span2"><label for="slRem">Remarks</label><textarea class="input" id="slRem" v-model="startForm.remarks"></textarea></div>
        </div>
        <div class="modal-foot"><button class="btn" @click="startLead = null">Cancel</button>
          <button class="btn btn-danger" v-if="startLead.web && webNo" @click="closeWeb()" :disabled="busy || !webNoReason.trim()">Mark Not interested</button>
          <template v-else>
            <button class="btn" v-if="startLead.web && mover && canEdit" @click="webNo = true; startError = ''">Not interested</button>
            <button class="btn btn-primary" @click="confirmStart()" :disabled="busy">Start listing</button>
          </template></div>
      </div>
    </div>

    <!-- Not proceeding: reason required -->
    <div class="modal-back" v-if="npOpen" @click.self="npOpen = false" v-esc="() => { npOpen = false }">
      <div class="modal" role="dialog" aria-label="Not proceeding" style="max-width:520px;width:calc(100% - 32px)">
        <div class="card-head"><h2>Not proceeding</h2></div>
        <p class="help">The owner is not going ahead. The listing becomes read-only, its card moves to Cancelled, and only a Director can reopen it. Unsaved changes are not saved.</p>
        <div class="field"><label class="req" for="npR">Why?</label><textarea class="input" id="npR" v-model="npReason" placeholder="e.g. Owner sold the unit"></textarea></div>
        <div class="modal-foot"><button class="btn" @click="npOpen = false">Cancel</button><button class="btn btn-primary" @click="notProceeding()" :disabled="busy || !npReason.trim()">Not proceeding</button></div>
      </div>
    </div>

    <!-- Director: delete the listing for good (type its number to confirm) -->
    <div class="modal-back" v-if="delOpen && l" @click.self="delOpen = false" v-esc="() => { delOpen = false }">
      <div class="modal" role="dialog" aria-label="Delete listing" style="max-width:520px;width:calc(100% - 32px)">
        <div class="card-head"><h2>{{ `Delete ${l.id}?` }}</h2></div>
        <p class="help">All listing data, history, and owner details will be lost forever. Items already saved to the Portfolio will be kept.</p>
        <div class="del-confirm">
          <label class="req" for="delT">Type <b>{{ l.id }}</b> to confirm</label>
          <input class="input" id="delT" v-model="delTyped" autocomplete="off" :placeholder="l.id" autofocus>
        </div>
        <div class="field"><label for="delR">Reason (optional)</label><input class="input" id="delR" v-model="delReason" placeholder="e.g. Duplicate of NL-0012"></div>
        <div class="modal-foot"><button class="btn" @click="delOpen = false">Cancel</button>
          <button class="btn btn-danger" @click="removeListing()" :disabled="busy || !delOk">Delete for good</button></div>
      </div>
    </div>
  </main>
</template>

<script>
// Leads & Agreements > Owner Leads (13 Nov 2026: Owner Leads and Listing Flow are one page). Addresses:
//   /Procurement/listing-flow               every owner lead, table or cards (LeadsBoard.vue); Director: Update older listings
//   /Procurement/listing-flow/new           + New listing (no task)
//   /Procurement/listing-flow/NL-0001       one listing, at its current stage
//   /Procurement/listing-flow/NL-0001/payment   one listing, one stage (agreement, services, renovation, furniture, payment, setup, marketing, live)
// Opens with the Owner Leads View tick. Everything about a listing that isn't layout is in lib/owner-leads.js.
// LeadsOverview.vue (the old overview page) is no longer used.
// Live: the listings list (newest 300) and the open listing through use-live.js; "From task system" polls every 60 s.
// 1 Dec 2026: website owner leads (websiteOwnerLeads, status new) are live too and show as New with Start.
// The open listing refreshes by itself when nothing is typed; with unsaved changes it shows a notice instead.
import { collection, doc, query, orderBy, limit, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { loadBranches } from '@/lib/branches.js';
import { leadsForMe } from '@/lib/owner-leads.js';
import { ownersFull } from '@/lib/portfolio-access.js';
import { liveMixin } from '@/lib/use-live.js';
import { askConfirm } from '@/lib/confirm.js';
import { isUpdating, peekDraft } from '@/lib/drafts.js';
import { loadProperties } from '@/lib/finance-data.js';
import { stateChoices, statesOf } from '@/lib/states.js';
import { listTasksFor, ownerLeads } from '@/lib/tms.js';
import { notifyRole } from '@/services/notificationService';
import { toast } from '@/lib/toast.js';
import { handOff } from '@/lib/handoff.js';
import {
  LINK_TYPE, LIST_LIMIT, STAGES, STAGE_KEYS, PORTFOLIO_ADDERS, CONTACT_READERS, toRow, draftOf, clone, money, rm, depositOf, nowIso, sameData,
  stagesFor, stageDoneOf, stagePartOf, currentKeyOf, stageNote, validate, saveListing, pushListing, loadContact,
  startFromTask, remarkEntry, placeOf, tmsState, full, stamp, errText, listingLink, stageText, serviceFeeOf, quoteTotal, payTypeLabel,
  LEAD_STATUS, UNIT_TYPES, SOURCES, STATUS_MOVERS, LEAD_READERS, statusOf, agingOf, moveCard, setNotProceeding, reopenListing, reconcile,
  blankContact, feeText, servicesTotal, renoFurnTotal, setupDoneOf, paidOf, partyMissing, inPortfolioOf, createInPortfolio,
  leadRows, migrationPlan, runMigration, deleteListing,
  WEB_LEADS, webLeadOf, webLeadRemarks, loadWebLeadContact, startFromWebsite, closeWebLead, tmsDate
} from '@/lib/owner-leads.js';
import { loadOwners } from '@/lib/portfolio-data.js';
import LiveStatus from '@/components/LiveStatus.vue';
import LeadsBoard from './LeadsBoard.vue';
import StageSetup from './stages/StageSetup.vue';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PropertyField from './PropertyField.vue';
import NewLead from './NewLead.vue';
import StageAgreement from './stages/StageAgreement.vue';
import StageServices from './stages/StageServices.vue';
import StageRenovation from './stages/StageRenovation.vue';
import StageFurniture from './stages/StageFurniture.vue';
import StagePayment from './stages/StagePayment.vue';
import { buildQuotePdf, quoteFileName } from '@/lib/listing-quote-pdf.js';
import { downloadBytes } from '@/lib/agreements/bytes.js';
import StageMarketing from './stages/StageMarketing.vue';
import StageLive from './stages/StageLive.vue';

const BASE = '/Procurement/listing-flow';

export default {
  components: { FormField, OptionPicker, PropertyField, NewLead, StageAgreement, StageServices, StageRenovation, StageFurniture, StagePayment, StageSetup, StageMarketing, StageLive, LiveStatus, LeadsBoard },
  mixins: [liveMixin],
  // 4 Dec 2026 (lib/drafts.js): unsaved changes to the open listing (every stage, the owner's contact for those who see
  // it, and the new remark) come back after a reload or update. The listing and stage are in the address. Dropped with a
  // warning if someone saved the listing in between. The New listing popup keeps its own draft (NewLead.vue).
  draft: {
    name() { return 'listing:' + (this.l?.id || String(this.$route.params.id || '')); }, label: 'the listing',
    when() { return !!this.l && this.unsaved(); },
    save() { return { d: this.d, c: this.canSeeContact ? this.c : null, remark: this.newRemark }; },
    ready() { return !!this.d && !!this.l && (!this.canSeeContact || this.cIn); },
    sending() { return this.busy; },
    stamp() { return this.l?.updated || ''; },
    restore(x) {
      this.d = clone(x.d); if (x.c && this.canSeeContact) this.c = clone(x.c); this.newRemark = x.remark || '';
    },
    discard() { this.discard(); }
  },
  data() {
    const me = useSession();
    return {
      STAGES, LEAD_STATUS, UNIT_TYPES, SOURCES,
      newRemark: '',   // the Remarks "new comment" box: added to d.remarksLog on Save
      uid: me.user?.uid || '', isDirector: ['director', 'branchDirector'].includes(me.role), isTop: me.role === 'director', mover: STATUS_MOVERS.includes(me.role), readsLeads: LEAD_READERS.includes(me.role),
      leads: [], leadsError: '', leadsLoaded: false, leadsIn: false, syncing: false, syncNotes: [], now: Date.now(),
      webLeads: [], startContact: { ownerPhone: '', ownerEmail: '' }, webNo: false, webNoReason: '',   // website owner leads (1 Dec 2026)
      startLead: null, startForm: {}, startError: '', npOpen: false, npReason: '', delOpen: false, delReason: '', delTyped: '',
      canEdit: can(me, 'newOwnerListings.edit'), hasInbox: ['director', 'branchDirector', 'procurement'].includes(me.role),
      canAddPortfolio: PORTFOLIO_ADDERS.includes(me.role), canAddOwner: ownersFull(me), canSeeContact: CONTACT_READERS.includes(me.role),
      whose: ['director', 'branchDirector'].includes(me.role) ? 'everyone' : 'mine',
      listings: [], listLoading: true, properties: [], owners: [], migrateOpen: false,
      moreOpen: false,     // the header's ⋯ menu (Not proceeding, Reopen)
      tmsSending: false,   // a save or Send now is on its way to the task system (progress bar instead of "Not sent")
      mode: '', cIn: false, l: null, saved: null, d: null, c: blankContact(), c0: blankContact(), tab: 'agreement', wantStage: '', notFound: false, remoteChanged: false, newDirty: false, newOpen: false, nlMenu: false, bdBranches: null,
      linked: [], tasksLoading: false, tasksError: '', showDetails: false, histOpen: false,
      formError: '', okMsg: '', error: '', loading: false, busy: false, pdfBusy: false
    };
  },
  computed: {
    // States a new listing can be for: every state for a Director, else the user's own
    stateList() { return stateChoices(useSession()); },
    canNotProceed() { return this.mover && this.canEdit && !['live', 'cancelled'].includes(this.leadStatus); },
    moreItems() { return this.canNotProceed || this.isDirector; },
    // The Summary card: the key facts of the open listing
    facts() {
      const d = this.d, fee = serviceFeeOf(d), t = this.mkTask;
      return [
        ['Owner', d.ownerName || '—'],
        ['Unit', [d.unit, d.unitType, d.sizeSqft ? `${d.sizeSqft} sq ft` : ''].filter(Boolean).join(' · ') || '—'],
        ['Source', d.source || '—'],
        ['Due', d.dueDate ? full(d.dueDate) : '—'],
        ['Arrangement', fee ? feeText(d) : 'Not set'],
        ['Services', rm(servicesTotal(d))],
        ['Renovation & Furniture', rm(renoFurnTotal(d))],
        ['Grand total', rm(quoteTotal(d))],
        ['Payment', `${payTypeLabel(d.payment.type)} · ${stageNote(d, 'payment')}`],
        ...(d.marketing.taskId ? [['Marketing task', t ? `${t.completed ? 'Completed' : t.status || 'Open'} · ${t.subtasksDone} of ${t.subtasksTotal}` : '…']] : [])
      ];
    },
    // The page's list: every listing plus the TMS cards and website leads not started yet
    boardRows() { return leadRows(this.listings, this.leads, this.now, this.webLeads); },
    plan() { return this.isTop ? migrationPlan(this.listings) : []; },
    lastRemark() { const log = this.d?.remarksLog || []; return log[log.length - 1] || null; },
    dirty() { return !!this.d && !!this.saved && (!sameData(this.d, this.saved) || !sameData(this.c, this.c0) || !!this.newRemark.trim()); },
    stageKeys() { return this.d ? stagesFor(this.d) : STAGE_KEYS; },
    currentKey() { return this.d ? currentKeyOf(this.d) : 'agreement'; },
    mkTask() { const id = this.d?.marketing.taskId; return id ? this.linked.find(t => t.id === id) || null : null; },
    procTask() { const id = this.l?.tmsTaskId; return id ? this.linked.find(t => t.id === id) || null : null; },
    linkedIds() { return this.listings.map(x => x.tmsTaskId).filter(Boolean); },
    // From task system: cards on the Owner Leads board with no listing yet (not Cancelled)
    newLeads() { const ids = new Set(this.linkedIds); return this.leads.filter(x => !x.pmsLink && x.status !== 'cancelled' && !ids.has(x.taskId)); },
    // Cards I am assigned to in the TMS
    myTaskIds() { return new Set(this.leads.filter(x => (x.assigneeUids || []).includes(this.uid)).map(x => x.taskId)); },
    // Left column: not Live or Not proceeding; mine (I started it, or I'm on its card in the TMS) or everyone's, newest NL first.
    leftRows() {
      return this.listings.filter(x => !['live', 'cancelled'].includes(statusOf(x))
        && (this.whose === 'everyone' || x.createdByUid === this.uid || this.myTaskIds.has(x.tmsTaskId))).sort((a, b) => b.id.localeCompare(a.id));
    },
    leadStatus() { return this.l ? statusOf(this.l) : 'progress'; },
    // Delete listing: the typed number matches (case, spaces and the dash don't matter: NL0016 = NL-0016)
    delOk() { const n = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return !!this.l && n(this.delTyped) === n(this.l.id); },
    // The subject of the listing's card (as on the Owner Leads cards); older listings fall back to their own title
    subject() {
      const l = this.l; if (!l) return '';
      const lead = l.tmsTaskId ? this.leads.find(x => x.taskId === l.tmsTaskId) : null;
      return lead?.title || l.tmsTitle || l.title || '';
    },
    // Not proceeding listings are read-only (a Director reopens them first)
    editable() { return this.canEdit && this.leadStatus !== 'cancelled'; }
  },
  created() { this.applyRoute(this.$route); },
  async mounted() {
    if (this.canEdit && peekDraft('new-listing')) this.$nextTick(() => { if (!this.l) this.openNewListing(); });   // typed before a reload: the popup opens again (NewLead.vue puts it back)
    loadProperties().then(list => { this.properties = list; }).catch(e => console.error('Could not load properties:', e));
    // Owners to pick on the Agreement stage (names from their private part)
    if (this.canAddPortfolio && this.canEdit) loadOwners(true, true).then(list => { this.owners = list; }).catch(e => console.warn('Could not load owners:', e.code || e.message));
    // Branch Directors (24 Nov 2026): only their branches' listings
    if (useSession().role === 'branchDirector') this.bdBranches = await loadBranches().catch(() => []);
    this.live('list', query(collection(db, 'newOwnerListings'), orderBy('createdAt', 'desc'), limit(LIST_LIMIT)),
      rows => { const first = this.listLoading; this.listings = leadsForMe(rows, this.bdBranches).map(toRow); this.listLoading = false; if (first) this.sync(); },
      { onError: e => { this.error = e.friendly; this.listLoading = false; } });
    // Website owner leads nobody has started (1 Dec 2026); Branch Directors see their branches' states only
    this.live('web', query(collection(db, WEB_LEADS), where('status', '==', 'new'), limit(LIST_LIMIT)),
      rows => { this.webLeads = leadsForMe(rows.map(webLeadOf), this.bdBranches); },
      { onError: e => console.warn('Could not load website leads:', e.code || e.message) });
    // The TMS Owner Leads board, every 60 s (pauses while the tab is hidden)
    if (this.readsLeads) this.livePoll('leads', () => this.pollLeads(), 60000,
      { onError: e => { this.leadsError = `Task system: ${String(e.message || '').replace(/\.?$/, '.')} New owner leads can't be shown right now; it tries again by itself.`; this.leadsLoaded = true; } });
    window.addEventListener('beforeunload', this.warn);
  },
  unmounted() { window.removeEventListener('beforeunload', this.warn); },
  watch: {
    $route(to) { this.moreOpen = false; if (to.path.startsWith(BASE)) this.applyRoute(to); },
    // A stage hidden in Types of service while it is open: back to Types of service.
    stageKeys(keys) { if (this.d && !keys.includes(this.tab)) this.tab = 'services'; }
  },
  // Another listing, + New listing or another page with unsaved changes: ask first. Switching stages doesn't ask.
  async beforeRouteUpdate(to, from) {
    if (to.params.id === from.params.id || !this.unsaved()) return true;
    const ok = await this.askLeave();
    if (ok) this.okMsg = '';
    return ok;
  },
  async beforeRouteLeave() { return this.unsaved() ? this.askLeave() : true; },
  methods: {
    stageDoneOf, stagePartOf, stageNote, stageText, agingOf, placeOf, tmsState, full, stamp, listingLink, tmsDate,
    numberOf(k) { return this.stageKeys.indexOf(k) + 1; },
    unsaved() { return (this.newOpen && this.newDirty) || (this.editable && this.dirty); },
    async pollLeads() {
      this.leads = await ownerLeads(); this.leadsError = ''; this.leadsLoaded = true; this.leadsIn = true; this.now = Date.now();
      await this.sync();
    },
    listLoadingNow() { return this.listLoading; },
    // Bring the listings in line with the cards (Directors and Procurement), once the list and the board are both in.
    async sync() {
      if (this.syncing || this.listLoadingNow() || !this.leadsIn) return;
      this.syncing = true;
      try { this.syncNotes = await reconcile(this.leads, this.listings); } finally { this.syncing = false; }
    },
    askLeave() { return askConfirm({ title: 'Leave without saving?', message: 'Your unsaved changes to this listing will be lost.', confirmText: 'Leave', danger: true }); },
    // Closing or reloading the browser tab: the browser's own "Leave site?" warning
    warn(e) { if (isUpdating() || !this.unsaved()) return; e.preventDefault(); e.returnValue = ''; },

    // ----- the address decides what is open -----
    applyRoute(route) {
      const id = route.params.id ? String(route.params.id) : '';
      if (id === 'new') {
        if (!this.canEdit) { this.$router.replace(BASE); return; }
        // The list, with the New listing popup open
        this.closeListing(); this.mode = ''; this.newDirty = false; this.newOpen = true;
        return;
      }
      if (!id) { this.closeListing(); this.mode = ''; return; }
      if (!this.l || this.l.id !== id || this.mode !== 'listing') this.openListing(id);
      this.pickStage(route.params.stage);
    },
    pickStage(stage) {
      if (!this.d) { this.wantStage = stage || ''; return; }
      this.tab = this.stageKeys.includes(stage) ? stage : this.currentKey;
    },
    openStage(k) { if (this.l) this.$router.replace(`${listingLink(this.l.id)}/${k}`); },
    closeListing() {
      this.stopLive('one');
      Object.assign(this, { cIn: false, l: null, saved: null, d: null, newRemark: '', c: blankContact(), c0: blankContact(), notFound: false, remoteChanged: false, linked: [], tasksError: '', formError: '', showDetails: false, histOpen: false });
    },
    // One listing, live. The owner's contact (private part) is read once, for those who see it.
    openListing(id) {
      this.closeListing();
      this.mode = 'listing'; this.loading = true;
      if (this.canSeeContact) loadContact(id).then(c => { if (this.l?.id === id || (!this.l && this.$route.params.id === id)) { this.c0 = c; this.c = clone(c); this.cIn = true; } });
      this.live('one', doc(db, 'newOwnerListings', id), row => this.onRow(id, row),
        { onError: e => { this.loading = false; if (e.code === 'permission-denied') this.notFound = true; else this.error = e.friendly; } });
    },
    onRow(id, row) {
      this.loading = false;
      if (!row) { this.notFound = true; this.l = null; this.d = null; return; }
      if (useSession().role === 'branchDirector' && !leadsForMe([row], this.bdBranches || []).length) { this.notFound = true; this.l = null; this.d = null; return; }   // another branch's listing
      const r = toRow(row), first = !this.l || this.l.id !== id;
      if (first) {
        this.l = r; this.saved = draftOf(r); this.d = clone(this.saved);
        this.pickStage(this.wantStage || this.$route.params.stage); this.wantStage = '';
        this.loadTasks();
        return;
      }
      this.l = r;
      if (this.busy) return;   // our own save on its way: save() settles the draft
      const theirs = draftOf(r);
      if (sameData(theirs, this.saved)) return;
      if (!this.dirty) { this.saved = theirs; this.d = clone(theirs); this.remoteChanged = false; }
      else this.remoteChanged = true;
    },
    discard() {
      this.newRemark = '';
      this.saved = draftOf(this.l); this.d = clone(this.saved); this.c = clone(this.c0); this.formError = ''; this.remoteChanged = false;
    },
    // The linked tasks (Procurement and Marketing), read once on open and on Refresh.
    async loadTasks() {
      if (!this.l || (!this.l.tmsTaskId && !this.d?.marketing.taskId)) return;
      this.tasksLoading = true; this.tasksError = '';
      try { this.linked = await listTasksFor(LINK_TYPE, this.l.id); }
      catch (e) { this.tasksError = e.message; }
      this.tasksLoading = false;
    },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into WhatsApp.'); }
      catch (_) { toast('Could not copy here. Select the text and copy it by hand.'); }
    },

    // ----- saving -----
    // Saves the whole listing, then sends it to the linked task. Resolves true when saved.
    async save({ completed, live = false } = {}) {
      if (!this.editable || this.busy || !this.d) return false;
      const err = validate(this.d, this.c);
      if (err) { this.formError = err; window.scrollTo(0, 0); return false; }
      // Signed now (13 Nov 2026): the property and owners must be complete; they are made in Portfolio after the save
      const signing = this.d.agreement.signed && !this.saved.agreement.signed && !inPortfolioOf(this.l);
      if (signing) {
        const miss = partyMissing(this.d, this.c);
        if (miss.length) { this.formError = `Before Signed, add ${miss.join(', ')} (Agreement stage).`; window.scrollTo(0, 0); return false; }
      }
      // Marketing is told once: when the money is in and Operations Setup is done (an older Marketing task counts as told)
      const ready = x => paidOf(x) && setupDoneOf(x);
      const tellMk = ready(this.d) && !ready(this.saved) && !this.d.marketing.notifiedAt && !this.d.marketing.taskId;
      // 9 Dec 2026 (Khairul): Marketing checklist finished with this save: Operations and Procurement are told
      const mkDone = stageDoneOf(this.d, 'marketing') && !stageDoneOf(this.saved, 'marketing');
      const keepMk = clone(this.d.marketing);
      if (tellMk) Object.assign(this.d.marketing, { notifiedAt: nowIso(), notifiedByName: useSession().name });
      this.busy = true; this.formError = '';
      // A new comment in the Remarks box joins the history (and becomes the latest remarks) with this save
      const note = this.newRemark.trim(), keepRemarks = this.d.remarks;
      if (note) { this.d.remarksLog.push(remarkEntry(note)); this.d.remarks = note; }
      try {
        let res;
        try { res = await saveListing({ l: this.l, before: this.saved, d: this.d, c: this.c, c0: this.c0, live }); }
        catch (e) { if (note) { this.d.remarksLog.pop(); this.d.remarks = keepRemarks; } this.d.marketing = keepMk; throw e; }
        if (note) this.newRemark = '';
        const { contact, statusChanged } = res;
        this.saved = clone(this.d); this.c0 = clone(contact); this.c = clone(contact); this.remoteChanged = false;
        this.okMsg = `${this.l.id} saved.`;
        if (this.l.tmsTaskId) {
          this.tmsSending = true;
          try { const r = await pushListing(this.l, { completed }); this.okMsg = r.message; if (r.sent) this.loadTasks(); }
          catch (e) { this.formError = errText(e, 'note the task system result'); }
          // Signed / Live: the card on the Owner Leads board follows
          if (statusChanged) { try { this.okMsg += (await moveCard(this.l, statusChanged)).message; } catch (e) { console.error(e); } }
          this.tmsSending = false;
        }
        if (signing) this.okMsg += await this.portfolioStep();
        if (tellMk) this.okMsg += await this.tellMarketing();
        if (mkDone) await Promise.allSettled(['operations', 'procurement'].map(recipientRole => notifyRole({ recipientRole, type: 'listing', refId: this.l.id,
          link: listingLink(this.l.id), title: `Marketing done: ${this.l.id}`, message: `${useSession().name || 'Marketing'} finished the marketing checklist for ${placeOf(this.d)}. It can go Live.` })))
          .then(r => r.forEach(x => { if (x.status === 'rejected') console.error('Notification failed:', x.reason); }));
        this.busy = false;
        return true;
      } catch (e) { this.formError = errText(e, 'save the listing'); }
      this.busy = false;
      return false;
    },
    // After Signed: make the property, owner and unit in Portfolio (lib/owner-leads.js createInPortfolio). Returns the
    // text to add to the message; a failure is shown as an error and the Agreement stage offers "Create in Portfolio".
    async portfolioStep() {
      try {
        const pf = await createInPortfolio(this.l, this.d, this.c, { properties: this.properties, owners: this.owners });
        loadProperties().then(list => { this.properties = list; }).catch(() => {});
        if (this.owners.length || this.canAddPortfolio) loadOwners(true, true).then(list => { this.owners = list; }).catch(() => {});
        return ` Made in Portfolio: property ${pf.propertyId}, owner ${pf.ownerId}, unit ${pf.unitId}.`;
      } catch (e) {
        this.formError = `Signed and saved, but not all made in Portfolio: ${errText(e, 'make the records in Portfolio')} Fix it, then press Create in Portfolio (Agreement stage).`;
        return '';
      }
    },
    async makeInPortfolio() {
      if (this.busy || !this.l) return;
      const miss = partyMissing(this.d, this.c);
      if (miss.length) { this.formError = `Add ${miss.join(', ')} first (Agreement stage).`; return; }
      this.busy = true; this.formError = '';
      const msg = await this.portfolioStep();
      if (msg) this.okMsg = `${this.l.id}:${msg}`;
      this.busy = false;
    },
    // The Marketing team's bell: one role notification, opened straight to this listing. Returns text for the message.
    async tellMarketing() {
      const l = this.l, d = this.d, items = d.marketing.items.filter(m => m.on).map(m => m.title);
      try {
        await notifyRole({ recipientRole: 'marketing', type: 'listing', refId: l.id, link: listingLink(l.id), title: `New listing for Marketing: ${l.id}`,
          message: `Payment in and Operations Setup done for ${placeOf(d)}.` + (items.length ? ` Marketing: ${items.join(', ')}.` : '') });
        return ' The Marketing team was notified.';
      } catch (e) { console.error('Notification failed:', e); return ` The Marketing notification could not be sent: ${e.message}`; }
    },
    async sendNow() {
      if (this.busy) return;
      this.busy = true; this.formError = ''; this.tmsSending = true;
      try {
        const r = await pushListing(this.l); this.okMsg = r.message; if (r.sent) this.loadTasks();
        if (this.l.tmsSync?.pendingStatus) this.okMsg += (await moveCard(this.l, this.l.tmsSync.pendingStatus)).message;
      } catch (e) { this.formError = errText(e, 'send to the task system'); }
      this.busy = false; this.tmsSending = false;
    },
    // kind: 'full' (Payment confirmed), 'deposit' (Deposit received) or 'balance' (Balance received).
    // Operations Setup starts once the money is in (Full payment confirmed, or the deposit received): those notify
    // Operations; Marketing is told by save() once Operations Setup is done too (13 Nov 2026). Balance received only
    // marks the listing paid in full (payment.confirmed).
    async confirmPayment(kind = 'full') {
      const d = this.d, p = d.payment, total = money(p.amount);
      if (!(total > 0)) { this.formError = 'Add the final amount before confirming the payment.'; return; }
      if (kind !== 'full') {
        if (!(depositOf(d) > 0)) { this.formError = 'Add the deposit amount first.'; return; }
        if (depositOf(d) >= total) { this.formError = 'The deposit must be less than the final amount.'; return; }
      }
      if (kind === 'balance' && !p.deposit.received) { this.formError = 'Confirm the deposit first.'; return; }
      const me = useSession();
      const keep = clone(p), at = nowIso();
      const who = { receivedByUid: me.user.uid, receivedByName: me.name, receivedAt: at };
      // Operations are told once: when the money first comes in and Operations Setup is not done yet
      const tellOps = kind !== 'balance' && !paidOf(d) && !setupDoneOf(d);
      if (kind === 'deposit') Object.assign(p.deposit, { received: true, ...who });
      else {
        if (kind === 'balance') Object.assign(p.balance, { received: true, ...who });
        Object.assign(p, { confirmed: true, confirmedByUid: me.user.uid, confirmedByName: me.name, confirmedAt: at });
      }
      if (!(await this.save())) { d.payment = keep; return; }
      const l = this.l, saidSoFar = this.okMsg.replace(`${l.id} saved.`, '').trim();
      const done = kind === 'deposit' ? `deposit ${rm(p.deposit.amount)} received` : kind === 'balance' ? 'balance received, paid in full' : 'payment confirmed';
      this.okMsg = `${l.id}: ${done}.${saidSoFar ? ' ' + saidSoFar : ''}`;
      if (!tellOps) return;
      // The Operations team's bell: Operations Setup can start
      try {
        await notifyRole({ recipientRole: 'operations', type: 'listing', refId: l.id, link: `${listingLink(l.id)}/setup`,
          title: `Operations Setup: ${l.id}`, message: `${kind === 'deposit' ? 'Deposit received' : 'Payment confirmed'} for ${placeOf(d)}. Please do the Operations Setup (deep cleaning, Wifi, house rules, owner's Google Drive and WhatsApp group).` });
        this.okMsg += ' Operations notified for Operations Setup.';
      } catch (e) {
        console.error('Notification failed:', e);
        this.okMsg += ` The Operations notification could not be sent: ${e.message}`;
      }
    },
    async migrate() {
      this.busy = true; this.error = '';
      try {
        const n = this.plan.length;
        const notes = await runMigration(this.plan, new Set(this.leads.map(x => x.taskId)));
        this.okMsg = `${n} older listings updated.` + (notes.length ? ` ${notes.join(' ')}` : '');
        this.migrateOpen = false;
      } catch (e) { this.error = errText(e, 'update the older listings'); }
      this.busy = false;
    },
    // Quotation PDF of what the Payment stage shows (unsaved changes included). Owner phone and email only for
    // Directors and Procurement.
    async downloadQuote() {
      if (this.pdfBusy) return;
      this.pdfBusy = true; this.formError = '';
      try {
        const l = { ...this.d, id: this.l.id };
        const bytes = await buildQuotePdf(l, { contact: this.canSeeContact ? this.c : null, by: useSession().name });
        downloadBytes(bytes, quoteFileName(l));
        if (this.dirty) toast('The PDF includes your unsaved changes.');
      } catch (e) { this.formError = `Could not make the quotation PDF: ${e.message || e}`; }
      this.pdfBusy = false;
    },
    async goLive() {
      await this.markLive();
      if (!this.d.live.live) return;
      this.openStage('live');
      // Operations takes over (property, unit and owner in Portfolio, the Ops WhatsApp group): one role notification.
      const l = this.l;
      try {
        await notifyRole({ recipientRole: 'operations', type: 'listing', refId: l.id, link: listingLink(l.id),
          title: `Listing is Live: ${l.id}`, message: `${placeOf(this.d)} is Live. Please take over the handover (Portfolio and the Ops WhatsApp group).` });
        this.okMsg += ' Operations notified.';
      } catch (e) {
        console.error('Notification failed:', e);
        this.okMsg += ` The Operations notification could not be sent: ${e.message}`;
      }
    },
    async markLive() {
      const d = this.d;
      if (!stageDoneOf(d, 'marketing')) { this.formError = 'Finish the marketing checklist (every item ticked) before going Live.'; return; }
      const keep = clone(d.live);
      Object.assign(d.live, { live: true, at: nowIso(), byName: useSession().name, overrideReason: '' });
      if (!(await this.save({ completed: true, live: true }))) { this.d.live = keep; return; }
      const l = this.l;
      this.okMsg = !l.tmsTaskId ? `${l.id} is Live.` : l.tmsSync?.pending ? `${l.id} is Live. Not sent to task system: ${l.tmsSync.error}` : `${l.id} is Live and its task is completed.`;
    },
    // Create property / unit / owner: the Portfolio add form opens filled in from this listing. Handed over in memory,
    // not in the address (the owner's phone and email). Portfolio finds the property for a unit by the id recorded here
    // or by its name.
    toPortfolio(kind) {
      const d = this.d, pf = this.l.portfolio || {};
      handOff({ kind, listingId: this.l.id, property: d.property.trim(), unit: d.unit.trim(), ownerName: d.ownerName.trim(),
        ownerPhone: this.canSeeContact ? this.c.ownerPhone.trim() : '', ownerEmail: this.canSeeContact ? this.c.ownerEmail.trim() : '',
        serviceFee: serviceFeeOf(d),   // Types of service: the unit's service fee, prefilled on Create unit
        recordBack: this.canEdit, portfolio: { propertyId: pf.propertyId || null, unitId: pf.unitId || null, ownerId: pf.ownerId || null } });
      this.$router.push(kind === 'owner' ? '/Portfolio/owners' : kind === 'unit' && pf.propertyId ? `/Portfolio/properties?property=${pf.propertyId}` : '/Portfolio/properties');
    },

    // ----- new listings -----
    askStart(t) {
      const mine = statesOf(useSession()), only = mine.length === 1 ? mine[0] : '';
      this.startLead = t; this.startError = ''; this.webNo = false; this.webNoReason = ''; this.startContact = { ownerPhone: '', ownerEmail: '' };
      if (!t.web) { this.startForm = { state: only, unitType: '', sizeSqft: '', source: '', remarks: '' }; return; }
      // A website lead: filled in from what the owner told Willow (the state only if it is one you may choose)
      this.startForm = { state: this.stateList.includes(t.state) ? t.state : only, property: t.property || '', ownerName: t.ownerName || '',
        unitType: UNIT_TYPES.includes(t.unitType) ? t.unitType : '', sizeSqft: '', source: 'Website chat', remarks: webLeadRemarks(t) };
      if (this.canSeeContact) loadWebLeadContact(t.id).then(c => { if (this.startLead === t) this.startContact = c; });
    },
    async confirmStart() {
      const t = this.startLead, f = this.startForm, contact = { ...this.startContact };
      if (!f.state) { this.startError = 'Choose the state the listing is for.'; return; }
      if (t.web && !String(f.property || '').trim()) { this.startError = 'Choose the property.'; return; }
      this.startLead = null;
      const fields = { state: f.state, unitType: f.unitType, sizeSqft: String(f.sizeSqft || '').trim(), source: f.source, remarks: f.remarks.trim(),
        ...(t.web ? { property: f.property.trim(), ownerName: f.ownerName.trim() } : {}) };
      await this.startTask(t, fields, contact);
    },
    // Website lead: Not interested (reason required); it leaves the New list
    async closeWeb() {
      const t = this.startLead;
      if (this.busy || !t) return;
      this.busy = true; this.startError = '';
      try { await closeWebLead(t, this.webNoReason); this.startLead = null; this.okMsg = `The website lead from ${t.ownerName || 'the owner'} is marked Not interested.`; }
      catch (e) { this.startError = errText(e, 'close the website lead'); }
      this.busy = false;
    },
    async notProceeding() {
      if (this.busy) return;
      this.busy = true; this.formError = '';
      try {
        const r = await setNotProceeding(this.l, this.npReason);
        this.npOpen = false; this.discard();
        this.okMsg = `${this.l.id} is Not proceeding.${r.message}`;
      } catch (e) { this.formError = errText(e, 'mark the listing Not proceeding'); this.npOpen = false; }
      this.busy = false;
    },
    async removeListing() {
      const l = this.l;
      if (this.busy || !l || !this.isDirector) return;
      this.busy = true; this.formError = '';
      try {
        const r = await deleteListing(l, this.delReason);
        this.delOpen = false; this.discardSilently();
        this.busy = false;
        await this.$router.push('/Procurement/listing-flow');
        this.okMsg = `${l.id} deleted.${r.message}`;
      } catch (e) { this.formError = errText(e, 'delete the listing'); this.delOpen = false; this.busy = false; }
    },
    async reopen() {
      if (this.busy) return;
      this.busy = true; this.formError = '';
      try { const r = await reopenListing(this.l); this.okMsg = `${this.l.id} reopened.${r.message}`; }
      catch (e) { this.formError = errText(e, 'reopen the listing'); }
      this.busy = false;
    },
    async startTask(t, fields = {}, contact = {}) {
      if (this.busy || !(await this.leaveOk())) return;
      this.busy = true; this.error = '';
      try {
        const { id, message } = t.web ? await startFromWebsite(t, fields, this.canSeeContact ? contact : {}) : await startFromTask(t, fields);
        this.busy = false;
        this.discardSilently();
        await this.$router.push(listingLink(id));
        this.okMsg = message;
      } catch (e) { this.error = errText(e, 'start the listing'); this.busy = false; }
    },
    openNewListing() { this.newOpen = true; this.newDirty = false; },
    // Closing the New listing popup: ask first if something was typed. On the old /new address, back to the plain list.
    async closeNew() {
      if (this.newDirty && !(await askConfirm({ title: 'Discard this listing?', message: "What you've entered will be lost.", confirmText: 'Discard', danger: true }))) return;
      this.newDirty = false; this.newOpen = false;
      if (this.$route.params.id === 'new') this.$router.push(BASE);
    },
    async onNewSaved(id, message) {
      this.newDirty = false; this.newOpen = false;
      await this.$router.push(listingLink(id));
      this.okMsg = message;
    },
    // Before Start listing opens another listing: the same question as switching listings.
    async leaveOk() { return !this.unsaved() || this.askLeave(); },
    discardSilently() { if (this.d) this.discard(); this.newDirty = false; }
  }
};
</script>

<style scoped>
/* + New listing drop-down (16 Nov 2026) */
.nl-menu { position: relative; }
.nl-menu .btn-primary { display: inline-flex; align-items: center; gap: 0.5rem; }
.nl-back { position: fixed; inset: 0; z-index: 29; }
.nl-pop { position: absolute; right: 0; top: calc(100% + 0.375rem); z-index: 30; width: 18.75rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem;
  box-shadow: 0 12px 32px rgba(0,0,0,.12); padding: 0.375rem; display: grid; gap: 0.125rem; }
.nl-pop button { display: grid; gap: 0.125rem; text-align: left; border: 0; background: none; padding: 0.625rem 0.75rem; border-radius: 0.5rem; font: inherit; cursor: pointer; color: var(--text); }
.nl-pop button:hover { background: var(--accent-soft); }
.nl-pop button:hover b { color: var(--accent); }
.nl-pop b { font-size: 0.875rem; }
.nl-pop small { font-size: 0.75rem; color: var(--muted); }
/* Redesign 11 Nov 2026: top buttons, a panel from the right (the app sidebar is on the left), full-width listing */
.ol-flow { display: flex; flex-direction: column; gap: 1rem; }
.ol-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.625rem; }
.ol-bar-fill { flex: 1 1 40px; }
.ol-back { display: inline-flex; align-items: center; gap: 0.25rem; align-self: flex-start; margin: 0 0 0.375rem -0.25rem; padding: 0.25rem 0.5rem 0.25rem 0.25rem; border-radius: 0.5rem; font-size: 0.8125rem; font-weight: 600; color: var(--muted); text-decoration: none; }
.ol-back:hover { color: var(--accent); background: var(--accent-soft); }
.ol-bar .ol-back { margin-bottom: 0; }
.ol-tbtn { display: inline-flex; align-items: center; gap: 0.5rem; height: 2.5rem; padding: 0 0.875rem; border: 1px solid var(--border); border-radius: 0.625rem; background: var(--surface); font: inherit; font-weight: 600; color: var(--text); cursor: pointer; }
.ol-tbtn:hover { border-color: var(--accent); }
.ol-tbtn.has { border-color: color-mix(in srgb, var(--amber) 45%, var(--border)); }
.ol-new-leads { height: 1.375rem; padding: 0 0.5rem; border-radius: 0.6875rem; background: var(--amber); color: #fff; font-size: 0.75rem; font-weight: 600; display: inline-grid; place-items: center; }
.ol-count { background: var(--amber); color: #fff; }
.ol-tdot { width: 0.5rem; height: 0.5rem; border-radius: 0.25rem; background: var(--muted); }
.ol-tbtn.inbox.has .ol-tdot { background: var(--amber); }
.ol-count { min-width: 1.375rem; height: 1.375rem; padding: 0 0.4375rem; border-radius: 0.6875rem; background: var(--chip); color: var(--text-2); font-size: 0.75rem; font-weight: 600; display: inline-grid; place-items: center; box-sizing: border-box; }

.ol-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 0.75rem 1rem; }
.ol-head-main { flex: 1 1 480px; min-width: 0; display: flex; flex-direction: column; gap: 0.375rem; }
.ol-kicker { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.625rem; font-size: 0.8125rem; color: var(--muted); }
.ol-kicker b { color: var(--accent); letter-spacing: .02em; }
.ol-head h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; overflow-wrap: anywhere; }
/* Delete listing: the confirmation box stands out, in red */
.del-confirm { display: grid; gap: 0.5rem; margin: 0.25rem 0 0.875rem; padding: 0.875rem 1rem; border: 1px solid color-mix(in srgb, var(--red) 40%, var(--border)); border-radius: 0.75rem; background: color-mix(in srgb, var(--red) 7%, var(--surface)); text-align: center; }
.del-confirm label { font-size: 0.9375rem; font-weight: 600; color: var(--text); }
.del-confirm label b { color: var(--red); letter-spacing: .03em; }
.del-confirm .input { height: 3rem; font-size: 1.125rem; font-weight: 600; text-align: center; letter-spacing: .06em; text-transform: uppercase; }
.ol-place { display: flex; align-items: center; gap: 0.375rem; margin-top: 0.125rem; font-size: 1rem; font-weight: 600; color: var(--text-2); overflow-wrap: anywhere; }
.ol-place svg { flex: none; color: var(--accent); }
.ol-place .none { font-weight: 400; font-style: italic; color: var(--muted); }
.ol-tms { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; font-size: 0.8125rem; }
.ol-sep { color: var(--border); }
.head-tools { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.more-wrap { position: relative; }
.more-btn { width: 2.5rem; padding: 0; display: grid; place-items: center; }
.more-back { position: fixed; inset: 0; z-index: 20; }
.more-menu { position: absolute; right: 0; top: calc(100% + 0.25rem); z-index: 21; min-width: 11.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.625rem; box-shadow: 0 8px 24px rgba(0,0,0,.14); padding: 0.25rem; display: flex; flex-direction: column; }
.more-menu button { text-align: left; border: 0; background: none; padding: 0.625rem 0.75rem; border-radius: 0.5rem; font: inherit; cursor: pointer; color: var(--text); }
.more-menu button.danger-text { color: var(--red); }
.more-menu button:hover { background: var(--hover); }
.danger-text { color: var(--red); }

/* Stages: a slim stepper (dot, line to the next stage, name, short note); one row, scrolls sideways when narrow */
.ol-stepper { display: grid; grid-template-columns: repeat(var(--n, 6), minmax(6rem, 1fr)); gap: 0.25rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.875rem; padding: 0.875rem 1rem; overflow-x: auto; }
.st { display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; min-width: 0; padding: 0.375rem; border: 0; border-radius: 0.625rem; background: none; font: inherit; text-align: left; color: var(--text); cursor: pointer; }
.st:hover { background: var(--hover); }
.st.on { background: var(--accent-soft); }
.st-track { display: flex; align-items: center; gap: 0.375rem; width: 100%; margin-bottom: 0.125rem; }
.st-dot { flex: none; width: 1.5rem; height: 1.5rem; border-radius: 0.75rem; box-sizing: border-box; border: 2px solid var(--border); background: var(--surface); color: var(--muted); display: grid; place-items: center; font-size: 0.75rem; font-weight: 700; }
.st-bar { flex: 1; height: 0.125rem; border-radius: 1px; background: var(--border); }
.st.done .st-dot { background: var(--green); border-color: var(--green); color: #fff; }
.st.done .st-bar { background: var(--green); }
.st.part .st-dot { background: var(--amber); border-color: var(--amber); color: #fff; }
.st.now .st-dot { border-color: var(--accent); color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
.st.on .st-dot { box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 25%, transparent); }
.st b { font-size: 0.875rem; font-weight: 600; overflow-wrap: anywhere; }
.st small { font-size: 0.75rem; color: var(--muted); }

/* The stage on the left, the Summary on the right; the Summary drops below on a narrow screen */
.ol-body { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; }
.ol-main { flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 1rem; }
.ol-side { flex: 1 1 280px; max-width: 22.5rem; display: flex; flex-direction: column; gap: 1rem; }
@media (max-width: 900px) { .ol-side { max-width: none; } }
.ol-sum { display: flex; flex-direction: column; gap: 0.625rem; }
.ol-sum h2 { margin: 0; font-size: 0.9375rem; }
.ol-sum-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.ol-sum-head .muted { font-size: 0.75rem; }
.ol-fact { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.8125rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--line); }
.ol-fact span:first-child { color: var(--muted); flex: none; }
.ol-fact span:last-child { font-weight: 600; text-align: right; overflow-wrap: anywhere; }
.ol-sum .editlink { align-self: flex-start; }
.ol-rem { display: flex; flex-direction: column; gap: 0.375rem; }
.ol-rem-label { font-size: 0.8125rem; color: var(--muted); }
.ol-rem-none { margin: 0; font-size: 0.8125rem; }
.ol-sum-btns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; margin-top: 0.25rem; }
.ol-sum-btns .btn { width: 100%; justify-content: center; }
.ol-sum .rm-text { margin: 0; }
.ol-home-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 0.75rem 1rem; }
/* Title and text take the space left; the buttons stay on the right (they only drop below on a narrow screen) */
.ol-home-head > div:first-child { flex: 1 1 360px; min-width: 0; }
.ol-home-head > .head-tools { flex: none; margin-left: auto; }
.ov-live { display: flex; gap: 0.875rem; margin-top: 0.25rem; }
.page-note { color: var(--muted); font-size: 0.75rem; margin-top: 0.875rem; }
.ol-home-head p { margin: 0.375rem 0 0; }

.ol-empty p { margin: 0; color: var(--muted); }
.tms-sending { display: grid; gap: 0.5rem; padding: 0.75rem 0.875rem; border: 1px solid var(--line); border-radius: 0.75rem; background: var(--surface); font-size: 0.8125rem; color: var(--text-2); }
.unsent { display: flex; gap: 0.75rem; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.save-bar { position: fixed; right: 1.5rem; bottom: 1.5rem; z-index: 40; display: flex; align-items: center; gap: 0.625rem; padding: 0.625rem 0.875rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; box-shadow: 0 8px 24px rgba(0,0,0,.18); font-weight: 600; animation: bar-in .35s cubic-bezier(.2,.9,.3,1.2); }
.save-bar .btn-primary { animation: save-pulse 1.6s ease-in-out 3; }
@keyframes bar-in { from { transform: translateX(40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes save-pulse { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 55%, transparent); } 50% { box-shadow: 0 0 0 7px transparent; } }
@media (prefers-reduced-motion: reduce) { .save-bar, .save-bar .btn-primary { animation: none; } }
.hist { display: grid; gap: 0.625rem; }
.hist div { font-size: 0.8125rem; border-left: 2px solid var(--line); padding-left: 0.625rem; overflow-wrap: anywhere; }
.hist small { display: block; color: var(--muted); font-size: 0.6875rem; }
.timeline { max-height: 32.5rem; overflow-y: auto; padding-right: 0.25rem; gap: 0; }
.timeline div { position: relative; border-left: 2px solid var(--border); padding: 0 0 0.875rem 1rem; margin-left: 0.3125rem; }
.timeline div:last-of-type { padding-bottom: 0; }
.timeline div::before { content: ''; position: absolute; left: -0.375rem; top: 0.1875rem; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--surface); border: 2px solid var(--accent); }
.timeline div:first-child::before { background: var(--accent); }
.details-modal { max-width: 42.5rem; }
.details-modal .card-head { margin-bottom: 0.75rem; }
.d-grid { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 0.25rem 1rem; align-items: start; }
.d-grid .span2 { grid-column: 1 / -1; }
.d-grid .kv { margin: 0; }
.field > .select { width: 100%; height: 2.5rem; font-weight: 400; font-size: 0.875rem; padding-left: 0.75rem; }
.pre { white-space: pre-wrap; font-size: 0.8125rem; margin: 0; overflow-wrap: anywhere; }
/* Remarks history, like the comments in the task system */
.rm-list { display: grid; gap: 0.625rem; margin: 0.25rem 0 0.625rem; }
.rm-meta { font-size: 0.75rem; color: var(--muted); margin-bottom: 0.25rem; }
.rm-meta b { color: var(--text); font-weight: 600; }
.rm-text { margin: 0; padding: 0.5rem 0.75rem; border-radius: 0.75rem; background: var(--accent-soft); color: var(--text); font-size: 0.8125rem; white-space: pre-wrap; overflow-wrap: anywhere; }
textarea.input { height: 5rem; padding: 0.625rem 0.75rem; }
@media (max-width: 700px) { .d-grid { grid-template-columns: minmax(0,1fr); } }
</style>

<!-- Stage forms (components in ./stages) share these; kept under .ol-flow so they reach no other page. -->
<style>

.ol-flow .ol-right .card h2 { font-size: 0.9375rem; margin: 0; }
.ol-flow .ol-right .card h3 { font-size: 0.875rem; margin: 0; }
.ol-flow .tick { display: inline-flex; gap: 0.5rem; align-items: center; font-size: 0.8125rem; margin: 0 1rem 0.5rem 0; cursor: pointer; }
.ol-flow .tick input { width: 1rem; height: 1rem; accent-color: var(--navy); }
.ol-flow .form-sec { font-weight: 600; font-size: 0.8125rem; margin: 1rem 0 0.5rem; color: var(--text-2); }
.ol-flow .lines td { padding: 0.5rem 0.625rem; }
.ol-flow .lines th { padding: 0.5625rem 0.625rem; }
.ol-flow .lines .input { height: 2.125rem; min-width: 7.5rem; }
.ol-flow .lines .input.cost { width: 6.25rem; min-width: 5rem; text-align: right; }
.ol-flow .lines .select { height: 2.125rem; }
.ol-flow .wrap { overflow-wrap: anywhere; }
.ol-flow .add-line { margin-top: 0.375rem; }
.ol-flow .totals { margin-top: 0.875rem; max-width: 21.25rem; margin-left: auto; }
.ol-flow .totals .total { border-top: 1px solid var(--border); }
.ol-flow .totals.quote { margin: 0 0 1rem auto; max-width: 26.25rem; }
.ol-flow .link-row { display: flex; gap: 0.75rem; justify-content: space-between; font-size: 0.8125rem; padding: 0.25rem 0; overflow-wrap: anywhere; }
.ol-flow .link-row a { color: var(--accent); }
.ol-flow .link-add { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
.ol-flow .link-add .input { flex: 1 1 180px; min-width: 0; }
.ol-flow .notes { margin-top: 1rem; align-items: start; }
.ol-flow .notes .field { align-content: start; }
.ol-flow .notes textarea { height: 5.625rem; }
.ol-flow .reno th:nth-child(2) { width: 9.375rem; }
.ol-flow .reno th:nth-child(3) { width: 8.125rem; }
.ol-flow .reno th:nth-child(4) { width: 5rem; }
.ol-flow .copy { justify-self: start; margin-top: 0.375rem; }
.ol-flow .pre { white-space: pre-wrap; font-size: 0.8125rem; margin: 0; overflow-wrap: anywhere; }
.ol-flow .sub-stage { border-top: 1px solid var(--line); padding-top: 0.75rem; margin-top: 0.75rem; }
.ol-flow .sub-stage:first-of-type { border-top: 0; margin-top: 0; padding-top: 0; }
.ol-flow .furn-tools { display: flex; gap: 1rem; margin-top: 0.5rem; }
.ol-flow .paste { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
.ol-flow .paste textarea { height: 5.625rem; }
.ol-flow .paste .btn { justify-self: start; }
.ol-flow .done-text { display: flex; gap: 0.625rem; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-top: 0.625rem; padding: 0.625rem 0.75rem; background: var(--green-soft); color: var(--green); border-radius: 0.5rem; font-size: 0.8125rem; }
.ol-flow .done-text .copy { margin: 0; }
.ol-flow .mk-items { display: flex; flex-wrap: wrap; gap: 0.25rem 0; margin-bottom: 0.5rem; }
.ol-flow .mk-items .pill { margin: 0 0.375rem 0.375rem 0; }
.ol-flow .actions { display: flex; gap: 0.625rem; align-items: center; justify-content: flex-end; flex-wrap: wrap; margin-top: 1rem; }
.ol-flow textarea.input { height: 5rem; padding: 0.625rem 0.75rem; }
.ol-flow .ag-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.ol-flow .ag-opt { display: flex; gap: 0.75rem; align-items: flex-start; text-align: left; padding: 0.875rem 1rem; border: 1px solid var(--border); border-radius: 0.75rem; background: var(--surface); color: var(--text); cursor: pointer; font: inherit; transition: border-color .15s, background .15s; }
.ol-flow .ag-opt:hover { border-color: var(--accent); }
.ol-flow .ag-opt b { display: block; font-size: 0.875rem; font-weight: 600; }
.ol-flow .ag-opt small { display: block; font-size: 0.75rem; color: var(--muted); margin-top: 0.125rem; }
.ol-flow .ag-radio { flex: 0 0 18px; width: 1.125rem; height: 1.125rem; margin-top: 1px; border-radius: 50%; border: 2px solid var(--border); background: var(--surface); }
.ol-flow .ag-opt.sel { border-color: var(--green); background: var(--green-soft); }
.ol-flow .ag-opt.sel .ag-radio { border-color: var(--green); background: radial-gradient(var(--green) 0 4px, var(--surface) 5px); }
.ol-flow .ag-opt.amber.sel { border-color: var(--amber, #d97706); background: var(--amber-soft, #fef3c7); }
.ol-flow .ag-opt.amber.sel .ag-radio { border-color: var(--amber, #d97706); background: radial-gradient(var(--amber, #d97706) 0 4px, var(--surface) 5px); }
.ol-flow .ag-more { margin-top: 0.75rem; padding: 0.875rem 1rem; border-radius: 0.75rem; background: color-mix(in srgb, var(--text) 4%, var(--surface)); }
@media (max-width: 600px) { .ol-flow .ag-opts { grid-template-columns: minmax(0, 1fr); } }
.ol-flow .amt-row { display: flex; gap: 0.75rem; align-items: center; }
.ol-flow .amt-row .editlink { white-space: nowrap; }
.ol-flow .th-all { display: inline-flex; gap: 0.375rem; align-items: center; cursor: pointer; font-weight: 500; }
.ol-flow .th-all input { width: 1rem; height: 1rem; accent-color: var(--accent); }
.ol-flow .mk-head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin: 0.875rem 0 0.625rem; }
.ol-flow .mk-count { font-size: 0.75rem; font-weight: 600; color: var(--text-2); text-transform: uppercase; letter-spacing: .04em; }
.ol-flow .mk-all { font-weight: 600; margin: 0; }
.ol-flow .mk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.625rem, 1fr)); gap: 0.5rem; }
.ol-flow .mk-tile { display: flex; align-items: center; gap: 0.625rem; padding: 0.625rem 0.75rem; border: 1px solid var(--border); border-radius: 0.625rem; font-size: 0.8125rem; cursor: pointer; background: var(--surface); transition: border-color .15s, background .15s; }
.ol-flow .mk-tile:hover { border-color: var(--accent); }
.ol-flow .mk-tile.on { border-color: var(--green); background: var(--green-soft); font-weight: 600; }
.ol-flow .mk-tile input { width: 1rem; height: 1rem; flex: none; accent-color: var(--green); }
.ol-flow .mk-tile span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ol-flow .mk-x { flex: none; width: 1.375rem; height: 1.375rem; border: 0; border-radius: 0.375rem; background: none; color: var(--muted); font-size: 1rem; line-height: 1; cursor: pointer; }
.ol-flow .mk-x:hover { background: var(--red-soft); color: var(--red); }
.ol-flow .mk-add { display: flex; gap: 0.5rem; margin: 0.75rem 0 0.25rem; }
.ol-flow .mk-add .input { flex: 1; min-width: 0; }
.ol-flow .ho-line { display: flex; justify-content: space-between; align-items: flex-end; gap: 0.75rem; flex-wrap: wrap; }
.ol-flow .ho-line > .help { flex: 1 1 320px; }
.ol-flow .create-wrap { position: relative; width: 7.5rem; margin-left: auto; }
.ol-flow .create-wrap > .btn { width: 100%; }
.ol-flow .create-back { position: fixed; inset: 0; z-index: 20; }
.ol-flow .create-menu { position: absolute; left: 0; right: 0; width: 100%; bottom: calc(100% + 0.25rem); z-index: 21; background: var(--surface); border: 1px solid var(--border); border-radius: 0.5rem; box-shadow: 0 6px 18px rgba(0,0,0,.12); padding: 0.25rem; display: flex; flex-direction: column; }
.ol-flow .create-menu button { text-align: left; border: 0; background: none; padding: 0.5rem 0.625rem; border-radius: 0.375rem; font: inherit; cursor: pointer; color: var(--text); }
.ol-flow .create-menu button:hover { background: var(--accent-soft); color: var(--accent); }
</style>
