<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy"></div>

    <!-- ===== Ticket list ===== -->
    <template v-if="!ticket">
      <div>
        <div class="page-head">
          <div>
            <h1>Issues</h1>
            <div class="sub">Raise a ticket for anything at a unit or in the office. You only see tickets tagged to your role, tickets you raised, and Directors see all.</div>
          </div>
          <button class="btn btn-primary" v-if="canRaise" data-tour="issues-raise" @click="openRaise()">+ Raise a ticket</button>
        </div>

        <div class="kpis k3">
          <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'open' }" @click="kpiGo('open')"><div class="label">Open</div><div class="value">{{ count('open') }}</div><div class="hint">{{ needReply() + ' need a reply from your role' }}</div></button>
          <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'progress' }" @click="kpiGo('progress')"><div class="label">In progress</div><div class="value">{{ count('progress') }}</div><div class="hint">Being worked on by a tagged team</div></button>
          <button type="button" class="card kpi kpi-link" :class="{ on: filter === 'done' }" @click="kpiGo('done')"><div class="label">Completed this month</div><div class="value">{{ completedThisMonth() }}</div><div class="hint">Locked and archived</div></button>
        </div>

        <!-- One toolbar (6 Nov 2026): search first, then the Customer / In-house switch (a pill slides to the picked tab;
             counts follow the other filters) and Status. Team and unit drop-downs removed: search finds units. -->
        <div class="iss-tools" ref="list">
          <input class="input search" type="search" placeholder="Search ticket no., title or unit" v-model="search" aria-label="Search tickets">
          <div class="type-seg" role="tablist" aria-label="Ticket type" :style="{ '--i': TYPE_TABS.findIndex(k => k.key === typeTab) }">
            <span class="type-thumb" aria-hidden="true"></span>
            <template v-for="k in TYPE_TABS" :key="k.key">
              <button type="button" role="tab" :aria-selected="String(typeTab === k.key)" :class="[k.key || 'all', { on: typeTab === k.key }]" @click="setTypeTab(k.key)">
                {{ k.label }}<span class="n">{{ typeCount(k.key) }}</span></button>
            </template>
          </div>
          <OptionPicker class="status-pick" v-model="filter" :options="FILTERS.map(f => ({ value: f.key, label: f.label }))" label="Status" />
          <!-- A dashboard link can still open one team's tickets (?tag=); shown as a chip so it can be cleared -->
          <button type="button" class="team-chip" v-if="tagFilter" @click="tagFilter = ''" :aria-label="'Clear team filter ' + tagLabel(tagFilter)">{{ 'Team: ' + tagLabel(tagFilter) }}<span aria-hidden="true">×</span></button>
            <!-- 4 Dec 2026: reports from the tenant portal (was its own sidebar page), at the right end of the filter row. The number is live. -->
            <router-link v-if="seesRequests" to="/Operations/tenant-requests" class="btn req-btn" :aria-label="requestsLabel" :title="requestsLabel">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              Tenant requests
              <!-- One circle: the number waiting; coral while a tenant's message is unanswered -->
              <span class="req-n" :class="{ fresh: newMessages }" v-if="requests.length">{{ requests.length }}</span>
            </router-link>
        </div>

        <!-- The list fades and slides a little when the type tab changes -->
        <Transition name="type-swap" mode="out-in">
        <div :key="typeTab">
        <Paged :items="shown()" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table hover-rows">
            <thead><tr><th>Ticket no.</th><th>Type</th><th>Title</th><th>Unit</th><th>Tags</th><th>Raised by</th><th>Raised on</th><th>Status</th><th>Last update</th></tr></thead>
            <tbody>
              <template v-for="t in pageRows" :key="t.id">
                <tr class="clickable" @click="open(t.id)">
                  <td class="nw ct-sub">{{ t.id }}<span class="ct-only" v-if="t.unit">{{ ' · ' + t.unit }}</span></td>
                  <td class="nw"><span class="type-badge" :class="typeOf(t)"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="TYPE_ICON[typeOf(t)]"></svg>{{ TYPE_LABEL[typeOf(t)] }}</span></td>
                  <td class="t-title ct-title">{{ t.title }}</td>
                  <td class="nw ct-hide">{{ t.unit || '—' }}</td>
                  <!-- 19 Nov 2026: at most 2 tags in the list, then "+N" (hover shows the rest); the ticket shows them all -->
                  <td><div class="tag-wrap"><template v-for="g in t.tags.slice(0, 2)" :key="g"><span class="tag">{{ tagLabel(g) }}</span></template><span class="tag tag-more" v-if="t.tags.length > 2" :title="t.tags.slice(2).map(tagLabel).join(', ')">{{ `+${t.tags.length - 2}` }}</span></div></td>
                  <td><span class="who"><Avatar :uid="t.raisedByUid" :name="t.raisedBy" :role="t.raisedRole" :size="20" />{{ t.raisedBy }}<span class="tag role-tint" :style="roleTint(t.raisedRole)" v-if="showRole(t.raisedBy, t.raisedRole)">{{ tagLabel(t.raisedRole) }}</span></span></td>
                  <td class="nw">{{ day(raisedDay(t)) }}</td>
                  <td class="nw ct-badge"><span class="pill" :class="STATUS[t.status].cls" :title="statusHint(t)">{{ statusLabel(t) }}</span></td>
                  <!-- Last update (6 Nov 2026, replaced the comment and link counts): when anything last changed, and who posted last -->
                  <td class="nw ct-hide last-up" :title="stamp(t.updatedIso || t.raisedAt)"><span>{{ ago(t.updatedIso || t.raisedAt) }}</span><small v-if="t.lastBy">{{ t.lastBy }}</small></td>
                </tr>
              </template>
              <SkeletonRows v-if="loading && !shown().length" table :cols="9" />
              <tr v-show="!loading && !shown().length"><td colspan="9" class="muted">No tickets match.</td></tr>
            </tbody>
          </table>
        </div>
        </Paged>
        </div>
        </Transition>
        <p class="help" style="margin-top:12px">Completed tickets are locked: no edits or tag changes; comments stay open for follow-up. They stay searchable under Completed.
          <span>{{ `You can see ${visible().length} ticket${visible().length === 1 ? '' : 's'}.` }}</span>
          Files stay in the company Google Drive; tickets keep only the links.</p>
      </div>
    </template>

    <!-- ===== Ticket page ===== -->
    <!-- 9 Dec 2026 (Khairul): ticket page redesign B ("Issue ticket page redesign" canvas). One overview card (status, facts,
         people, the next step and a ⋯ menu), then the conversation, oldest first, with the comment box last (it sticks to
         the bottom of the screen while the conversation is in view). Wide screens: conversation left, card right. -->
    <template v-if="ticket">
      <div class="tk">
        <a class="back-link" href="#" @click.prevent="back()">← All tickets</a>
        <div class="tk-grid">
          <aside class="tk-side">
            <section class="card tk-card">
              <div class="tk-pills">
                <span class="pill" :class="STATUS[ticket.status].cls" :title="statusHint(ticket)">{{ statusLabel(ticket) }}</span>
                <span class="type-badge" :class="typeOf(ticket)"><svg viewBox="0 0 24 24" aria-hidden="true" v-html="TYPE_ICON[typeOf(ticket)]"></svg>{{ TYPE_LABEL[typeOf(ticket)] }}</span>
                <span class="tk-due" :class="{ late: isLate(ticket) }" v-if="dueText(ticket)">{{ dueText(ticket) }}</span>
              </div>
              <div class="tk-id">{{ ticket.id }}</div>
              <h1 class="tk-title">{{ ticket.title }}</h1>
              <div class="tk-facts">
                <div><span>Property</span><b>{{ ticket.property || (typeOf(ticket) === 'customer' ? '—' : 'Office') }}</b></div>
                <div v-if="typeOf(ticket) === 'customer'"><span>Unit</span><b>{{ ticket.unit || '—' }}</b></div>
                <div v-if="typeOf(ticket) === 'customer'"><span>Area</span><b>{{ ticket.area || '—' }}</b></div>
                <div><span>Deadline</span><b :class="{ late: isLate(ticket) }">{{ ticket.deadline ? day(ticket.deadline) : '—' }}</b></div>
                <div><span>Raised on</span><b>{{ day(raisedDay(ticket)) }}</b></div>
                <div><span>Raised by</span><b class="who">{{ ticket.raisedBy }}<span class="tag role-tint" :style="roleTint(ticket.raisedRole)" v-if="showRole(ticket.raisedBy, ticket.raisedRole)">{{ tagLabel(ticket.raisedRole) }}</span></b></div>
                <div v-if="ticket.completion?.actionDate"><span>Action date</span><b>{{ day(ticket.completion.actionDate) }}</b></div>
              </div>
              <div class="tk-ppl">
                <div v-if="typeOf(ticket) === 'customer'"><span>People</span><span class="ppl"><template v-for="p in ticket.assignees" :key="p.uid"><span class="who"><Avatar :uid="p.uid" :name="p.name" role="" :size="22" />{{ p.name }}</span></template><span v-if="!ticket.assignees.length" class="muted">Nobody yet</span></span></div>
                <div><span>Tagged</span><span class="ppl"><template v-for="g in ticket.tags" :key="g"><span class="tag">{{ tagLabel(g) }}</span></template></span></div>
              </div>
              <div class="tk-acts" v-if="nextStep() || menuItems().length">
                <button type="button" class="btn tk-next" :class="nextStep()?.cls" v-if="nextStep()" :disabled="busy" @click="nextStep().run()">{{ nextStep().label }}</button>
                <button type="button" class="btn tk-more" v-if="menuItems().length" @click="menuOpen = true" aria-haspopup="dialog" aria-label="More actions">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>
                  <span class="tk-more-t">More</span></button>
              </div>
              <!-- 9 Dec 2026 (Khairul): Drive folder and Audit log are only in the More menu -->
            </section>
            <!-- 18 Nov 2026: what was done, its cost and the owner charge (Customer tickets completed with the new popup) -->
            <section class="card tk-card" v-if="ticket.completion">
              <h2 class="tk-h2">Completion</h2>
              <div class="kv"><span>Action date</span><span>{{ day(ticket.completion.actionDate) }}</span></div>
              <div class="kv"><span>Action / Solution</span><span class="wrap">{{ ticket.completion.solution }}</span></div>
              <div class="kv"><span>Fixed by</span><span>{{ ticket.completion.fixedByName }}</span></div>
              <div class="kv"><span>Cost (RM)</span><span>{{ money(ticket.completion.cost) }}</span></div>
              <div class="kv" v-if="ticket.completion.costRemarks"><span>Cost remarks</span><span class="wrap">{{ ticket.completion.costRemarks }}</span></div>
              <div class="kv"><span>Completed by</span><span>{{ ticket.completion.completedByName }}</span></div>
              <div class="kv"><span>Owner charge</span><span>{{ ticket.billing?.status === 'charged' ? `RM ${money(ticket.billing.wbCharge)} · invoice ${ticket.billing.invoiceNo}` : 'Pending (Accounting)' }}</span></div>
            </section>
          </aside>

          <section class="tk-convo" aria-label="Conversation">
            <!-- 9 Dec 2026 (Khairul): the original issue first, then the conversation (box, newest comments in one card) -->
            <div class="post orig">
              <div class="tk-orig-label">What happened</div>
              <div class="post-head"><Avatar :uid="ticket.raisedByUid" :name="ticket.raisedBy" :role="ticket.raisedRole" :size="24" /><b>{{ ticket.raisedBy }}</b><span class="tag role-tint" :style="roleTint(ticket.raisedRole)" v-if="showRole(ticket.raisedBy, ticket.raisedRole)">{{ tagLabel(ticket.raisedRole) }}</span><span class="when">{{ stamp(ticket.raisedAt) }}</span></div>
              <p>{{ ticket.body }}</p>
              <div class="previews posted" v-show="ticket.links.length"><template v-for="l in ticket.links" :key="l.url"><button type="button" class="pv" :title="'Open ' + l.name" @click="$refs.viewer.open({ name: l.name, url: l.url, kind: 'issues' })"><span class="pv-open"><img v-if="thumbs[l.url] && thumbs[l.url] !== 'none'" :src="thumbs[l.url]" alt=""><span class="pv-ico" v-else><Icon :name="fileIcon(l.name)" /></span></span><span class="pv-name">{{ l.name }}</span></button></template></div>
            </div>
            <div class="tk-convo-head"><h2 class="tk-h2">Conversation <span class="muted">{{ replies.length || '' }}</span></h2>
              <!-- 9 Dec 2026 (Khairul): a clear pill; people who may change it tap it to switch -->
              <button type="button" class="tk-owner" :class="{ off: ticket.hideFromOwner }" v-if="typeOf(ticket) === 'customer'" :disabled="busy || !canHideFromOwner()"
                :title="canHideFromOwner() ? (ticket.hideFromOwner ? 'Tap to show this ticket on the Owner portal' : 'Tap to hide this ticket from the Owner portal') : 'Owner portal'"
                @click="toggleOwnerView()"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><template v-if="!ticket.hideFromOwner"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></template><template v-else><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></template></svg>{{ ticket.hideFromOwner ? 'Hidden from owner' : 'Shown to owner' }}</button></div>
            <!-- 9 Dec 2026 (Khairul): comment box at the top, newest comments first, the original issue last -->
            <div class="locked" v-show="ticket.status === 'done'">{{ 'Completed on ' + stamp(ticket.doneAt) + ' by ' + ticket.doneBy + '. This ticket is locked: no edits or tag changes. Comments stay open for follow-up.' }}</div>
            <div class="locked" v-show="ticket.status !== 'done' && !canComment()">View only. Your role can read this ticket but not comment on it.</div>
            <!-- 17 Nov 2026: files picked, pasted (Ctrl+V) or dropped stay on this device until Post, which uploads them to the
                 ticket's Drive folder and then posts. Removing one before posting never touches Drive. -->
            <div class="tk-composer" :class="{ dropping }" v-show="canComment()"
              @dragover.prevent="dragOver($event)" @dragleave="e => { if (!e.currentTarget.contains(e.relatedTarget)) dropping = false; }" @drop.prevent="onDrop($event)">
              <div class="drop-hint" v-if="dropping">Drop to attach</div>
              <div class="previews" v-show="draft.files.length">
                <template v-for="(l, i) in draft.files" :key="l.key">
                  <div class="pv" :title="l.name">
                    <button type="button" class="pv-open" @click="openLocal(l)" :aria-label="'Preview ' + l.name">
                      <img v-if="l.preview && l.kind === 'image'" :src="l.preview" alt="">
                      <video v-else-if="l.preview && l.kind === 'video'" :src="l.preview" muted preload="metadata"></video>
                      <span class="pv-ico" v-else><Icon :name="l.kind === 'video' ? 'video' : icon(l.name)" /></span>
                    </button>
                    <span class="pv-name">{{ l.name }}</span>
                    <button type="button" class="pv-x" @click="dropFile(i)" :disabled="draft.sending !== null" aria-label="Remove">×</button>
                  </div>
                </template>
              </div>
              <div class="notice error" v-show="draft.error">{{ draft.error }}</div>
              <div class="tk-compose-row">
                <label class="btn tk-ico" :class="{ off: draft.sending !== null }" title="Attach a photo, PDF or video (or paste / drop it)"><span class="sr-only">Attach file</span>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.5l-8.5 8.5a5 5 0 01-7-7l9-9a3.3 3.3 0 014.7 4.7l-9 9a1.7 1.7 0 01-2.4-2.4l8.3-8.3"/></svg>
                  <input type="file" multiple hidden accept="image/*,application/pdf,video/*" :disabled="draft.sending !== null" @change="e => { attachFiles([...e.target.files]); e.target.value = ''; }"></label>
                <textarea class="input" rows="1" :placeholder="ticket.status === 'done' ? 'Follow-up comment…' : 'Write a comment…'" v-model="draft.text" aria-label="Comment" @paste="onPaste($event)" @input="growBox($event); trackMention($event)" @click="trackMention($event)" @keyup.left="trackMention($event)" @keyup.right="trackMention($event)" @blur="mention = null" @keydown="mentionKey($event)" @keydown.enter="enterKey($event)"></textarea>
                <button type="button" class="btn btn-primary tk-ico" @click="postComment()" :disabled="busy || (!draft.text.trim() && !draft.files.length)" :aria-label="draft.sending !== null ? `Uploading ${draft.sending}%` : 'Post comment'">
                  <span v-if="draft.sending !== null" class="tk-pct">{{ draft.sending }}%</span>
                  <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
              </div>
              <div class="tk-mentions" v-if="mentionList.length" role="listbox" aria-label="Tag a person">
                <button type="button" v-for="(p, i) in mentionList" :key="p.uid" class="tk-mention" :class="{ on: i === mention.at }" role="option" :aria-selected="i === mention.at" @mousedown.prevent="pickMention(p)">
                  <Avatar :uid="p.uid" :name="p.name" :role="p.tag" :size="28" /><b>{{ p.name }}</b><span class="tag role-tint" :style="roleTint(p.tag)">{{ tagLabel(p.tag) }}</span></button>
                <div class="tk-mention-help">Only people who can see this ticket are listed.</div>
              </div>
            </div>
            <div class="tk-thread" v-if="replies.length">
            <template v-for="c in newestFirst" :key="c.id">
              <div class="post tk-reply">
                <div class="post-head"><Avatar :uid="c.fromReview ? '' : c.byUid" :name="c.by" :role="c.byRole" :size="24" /><b>{{ c.by }}</b><span class="tag role-tint" :style="roleTint(c.byRole)" v-if="showRole(c.by, c.byRole)">{{ tagLabel(c.byRole) }}</span><span class="when">{{ stamp(c.at) }}</span><span class="tag" v-if="c.fromReview">Review chat</span></div>
                <p><template v-for="(x, i) in textParts(c.text)" :key="i"><span v-if="x.person" class="tk-at">{{ x.text }}</span><template v-else>{{ x.text }}</template></template></p>
                <PhotoThumbs v-if="c.image" :images="[{ id: c.id, data: c.image }]" />
                <div class="previews posted" v-show="c.links.length"><template v-for="l in c.links" :key="l.url"><button type="button" class="pv" :title="'Open ' + l.name" @click="$refs.viewer.open({ name: l.name, url: l.url, kind: 'issues' })"><span class="pv-open"><img v-if="thumbs[l.url] && thumbs[l.url] !== 'none'" :src="thumbs[l.url]" alt=""><span class="pv-ico" v-else><Icon :name="fileIcon(l.name)" /></span></span><span class="pv-name">{{ l.name }}</span></button></template></div>
              </div>
            </template>
            </div>
            <div class="tk-none muted" v-else>No comments yet.</div>
          </section>
        </div>
      </div>
    </template>

    <!-- Raise a ticket -->
    <div class="modal-back" v-show="raise" @click.self="raise = null" v-esc="() => { raise = null }">
      <template v-if="raise">
        <form class="modal" role="dialog" aria-label="Raise a ticket" @submit.prevent="saveRaise()">
          <h2>Raise a ticket</h2>
          <div class="notice error" v-show="raise.error">{{ raise.error }}</div>
          <div class="field"><label class="req">Type</label>
            <div class="type-pick" role="radiogroup" aria-label="Ticket type">
              <button type="button" role="radio" :aria-checked="String(raise.type === 'customer')" :class="{ on: raise.type === 'customer' }" @click="raise.type = 'customer'"><b>On-site</b><small>A tenant, owner or housekeeping problem at a unit</small></button>
              <button type="button" role="radio" :aria-checked="String(raise.type === 'inhouse')" :class="{ on: raise.type === 'inhouse' }" @click="raise.type = 'inhouse'"><b>Office</b><small>The HQ office, staff or company matters (no unit)</small></button>
            </div></div>
          <div class="field"><label class="req" for="rTitle">Title</label><input class="input" id="rTitle" ref="rTitle" v-model="raise.title" placeholder="e.g. Aircond leaking in master bedroom"></div>
          <!-- 19 Nov 2026 (Khairul): the date the problem was reported, today by default (Malaysia time); both ticket types -->
          <div class="date-pair">
            <FormField id="rDate" label="Date" type="date" v-model="raise.reportDate" :max="today()" req />
            <FormField id="rDue" label="Deadline" type="date" v-model="raise.deadline" :min="raise.reportDate" req />
          </div>
          <!-- Customer tickets only: the property, and the ticket's card goes to that property's board in the task system
               (Maintenance). In-house tickets stay in the PMS and have no property. -->
          <div class="field" v-if="raise.type === 'customer'"><label class="req" for="rProp">Property</label>
            <OptionPicker v-if="propertyChoices().length" class="full-pick" v-model="raise.property" :options="propertyOptions()" label="Property" searchable @change="raise.unit = ''" />
            <input v-else class="input" id="rProp" v-model="raise.property" maxlength="80" placeholder="Type the property name, as on its task system board">
            <div class="help">The ticket's card goes to this property's board in the task system (Maintenance). A property with no board yet gets one.</div></div>
          <!-- In-house tickets have no unit (6 Nov 2026), so one isn't added by mistake -->
          <!-- Slides shut for In-house and open again for Customer; hidden fields can't be tabbed into -->
          <div class="unit-fold" :class="{ open: raise.type !== 'inhouse' }" :inert="raise.type === 'inhouse' || null">
            <div class="unit-inner"><div class="field"><label :class="{ req: raise.type === 'customer' }" for="rUnit">Unit</label>
              <ComboInput id="rUnit" v-model="raise.unit" :options="unitOptions()" placeholder="Choose the unit" /></div></div>
          </div>
          <!-- 18 Nov 2026 (Customer tickets): the area of the unit, and the Maintenance people who do the work -->
          <template v-if="raise.type === 'customer'">
            <div class="field"><label for="rArea">Area</label>
              <OptionPicker class="full-pick" v-model="raise.area" :options="areaOptions()" label="Area" />
              <input v-if="raise.area === 'Other'" class="input" id="rArea" style="margin-top:8px" v-model="raise.areaOther" maxlength="60" placeholder="Which area?"></div>
            <div class="field"><label>People</label>
              <PeoplePicker v-model="raise.people" :people="staffFor" placeholder="Search Maintenance staff" :empty-text="peopleNote(raise.property)" />
              <div class="help">Who does the work. Role tags above decide who can see the ticket; people picked here can always see and update it.</div></div>
          </template>
          <div class="field"><label class="req" for="rBody">What happened</label><textarea class="input" id="rBody" style="height:96px" v-model="raise.body" placeholder="Describe the issue, when it started and what you have tried"></textarea></div>
          <div class="field" style="margin-bottom:8px"><label>Tag the roles who should handle it</label>
            <!-- Same chips + drop-down as Edit tags. Your own role is always tagged and has no × -->
            <div class="tag-pick">
              <template v-for="g in TAGS.filter(x => raise.tags.includes(x))" :key="g"><span class="tag-chip" :class="g === myRole && 'locked'" :title="g === myRole ? 'Your role is always tagged' : null">{{ tagLabel(g) }}<button type="button" v-if="g !== myRole" @click="raise.tags = raise.tags.filter(x => x !== g)" :aria-label="'Remove ' + g">×</button></span></template>
              <span class="help" v-show="!raise.tags.length">No roles tagged</span>
            </div>
            <OptionPicker class="add-role" v-show="raise.tags.length < TAGS.length" v-model="addPickR" :options="addOptionsR()" label="Add a role" @change="addTagR($event)" /></div>
          <!-- 18 Nov: "Add Drive link" (name + pasted link) removed from the raise form at Khairul's ask; files are uploaded instead -->
          <div class="field" style="margin-bottom:6px"><label>Files</label>
            <div class="link-add" style="margin-top:0">
              <UploadFile v-if="raise.type !== 'customer' || (raise.property.trim() && raise.unit.trim())" kind="issues" :record-id="raise.rid" :folder-label="raise.title" :extra="raiseDrive()" @done="f => addUploaded(raise, f)" />
              <span class="help" v-else>Choose the property and unit first to upload, so files go to the unit's folder.</span>
            </div>
            <div class="help">Files stay in the company Google Drive; the ticket keeps only the link.</div></div>
          <div class="files" v-show="raise.links.length"><template v-for="(l, i) in raise.links" :key="l.url + i"><span class="file-chip"><span><Icon :name="icon(l.name)" /> {{ l.name }}</span><button type="button" @click="raise.links.splice(i, 1)" aria-label="Remove">×</button></span></template></div>
          <div class="modal-foot"><button type="button" class="btn" @click="raise = null">Cancel</button><button class="btn btn-primary" :disabled="busy">Raise ticket</button></div>
        </form>
      </template>
    </div>

    <!-- Edit tags -->
    <div class="modal-back" v-show="tagEdit" @click.self="tagEdit = null" v-esc="() => { tagEdit = null }">
      <template v-if="tagEdit">
        <form class="modal" role="dialog" aria-label="Edit tags" @submit.prevent="saveTags()" style="max-width:460px">
          <h2>Edit Department Tags</h2>
          <div class="notice error" v-show="tagEdit.error">{{ tagEdit.error }}</div>
          <!-- Tagged roles as chips (× removes one); the drop-down adds a role not yet tagged -->
          <div class="field"><label for="tAdd">Tagged roles</label>
            <div class="tag-pick">
              <template v-for="g in TAGS.filter(x => tagEdit.tags.includes(x))" :key="g"><span class="tag-chip">{{ tagLabel(g) }}<span class="lock" v-if="g === raiserTag()" title="The department that raised the ticket stays tagged"> (Raised)</span><button type="button" v-if="g !== raiserTag()"  @click="tagEdit.tags = tagEdit.tags.filter(x => x !== g)" :aria-label="'Remove ' + g">×</button></span></template>
              <span class="help" v-show="!tagEdit.tags.length">No roles tagged</span>
            </div>
            <!-- 9 Dec 2026 (Khairul): one searchable drop-down that ticks and unticks roles, so it scales with custom roles -->
            <OptionPicker class="add-role" multiple searchable picked-first v-model="tagEdit.tags" :options="tagOptions()" label="Tagged roles" placeholder="Choose roles" /></div>
          <FormField id="tWhy" label="Reason" v-model="tagEdit.reason" placeholder="e.g. Not an IT issue" />
          <div class="help">The department that raised the ticket always stays tagged.</div>
          <div class="modal-foot"><button type="button" class="btn" @click="tagEdit = null">Cancel</button><button class="btn btn-primary" :disabled="busy">Save tags</button></div>
        </form>
      </template>
    </div>

    <!-- Edit title & description (Directors and the tagged roles, rules Draft 0.47). The task system card follows. -->
    <div class="modal-back" v-show="edit" @click.self="closeEdit()" v-esc="() => closeEdit()">
      <template v-if="edit">
        <form class="modal" role="dialog" aria-label="Edit title and description" @submit.prevent="saveEdit()" style="max-width:520px">
          <h2>{{ 'Edit ' + ticket.id }}</h2>
          <p class="help" v-show="typeOf(ticket) === 'customer' && !ticket.property" style="margin-top:0">This On-site ticket has no property yet, so it has no card in the task system. Choose its property.</p>
          <div class="notice error" v-show="edit.error">{{ edit.error }}</div>
          <div class="field"><label class="req" for="eTitle">Title</label><input class="input" id="eTitle" ref="eTitle" v-model="edit.title" maxlength="200"></div>
          <div class="date-pair">
            <FormField id="eDate" label="Date" type="date" v-model="edit.reportDate" :max="today()" req />
            <FormField id="eDue" label="Deadline" type="date" v-model="edit.deadline" :min="edit.reportDate" req />
          </div>
          <div class="field" v-if="typeOf(ticket) === 'customer'"><label class="req" for="eProp">Property</label>
            <OptionPicker v-if="propertyChoices().length" class="full-pick" v-model="edit.property" :options="propertyOptions(edit.property)" label="Property" searchable />
            <input v-else class="input" id="eProp" v-model="edit.property" maxlength="80"></div>
          <!-- 9 Dec 2026 (Khairul): the unit can be changed here too -->
          <div class="field" v-if="typeOf(ticket) === 'customer'"><label class="req" for="eUnit">Unit</label>
            <ComboInput id="eUnit" v-model="edit.unit" :options="editUnitOptions()" placeholder="Choose the unit" /></div>
          <div class="field"><label class="req" for="eBody">What happened</label><textarea class="input" id="eBody" style="height:120px" v-model="edit.body" maxlength="5000"></textarea></div>
          <template v-if="typeOf(ticket) === 'customer'">
            <div class="field"><label for="eArea">Area</label>
              <OptionPicker class="full-pick" v-model="edit.area" :options="areaOptions()" label="Area" />
              <input v-if="edit.area === 'Other'" class="input" id="eArea" style="margin-top:8px" v-model="edit.areaOther" maxlength="60" placeholder="Which area?"></div>
            <div class="field"><label>People</label>
              <PeoplePicker v-model="edit.people" :people="staffFor" :known="ticket.assignees.map(p => ({ ...p, role: '' }))" placeholder="Search Maintenance staff" :empty-text="peopleNote(edit.property)" /></div>
          </template>
          <div class="help">Saved in the audit log. The ticket's card in the task system changes too.</div>
          <div class="modal-foot"><button type="button" class="btn" @click="closeEdit()">Cancel</button><button class="btn btn-primary" :disabled="busy">Save</button></div>
        </form>
      </template>
    </div>

    <!-- 18 Nov 2026 (Khairul): In-house to Customer. Property, unit, a Maintenance person and an Operations person are required;
         Operations and Maintenance are tagged straight away. One write (rules Draft 0.82). -->
    <div class="modal-back" v-show="toCust" @click.self="toCust = null" v-esc="() => { toCust = null }">
      <template v-if="toCust">
        <form class="modal" role="dialog" :aria-label="'Change ' + ticket.id + ' to On-site'" @submit.prevent="saveToCustomer()" style="max-width:520px">
          <h2>{{ 'Change ' + ticket.id + ' to On-site' }}</h2>
          <p class="help" style="margin-top:0">An On-site ticket needs its unit and the people doing the work. Operations and Maintenance are tagged when you save.</p>
          <div class="notice error" v-show="toCust.error">{{ toCust.error }}</div>
          <div class="field"><label class="req" for="cProp">Property</label>
            <OptionPicker v-if="propertyChoices().length" class="full-pick" v-model="toCust.property" :options="propertyOptions()" label="Property" searchable @change="toCust.unit = ''" />
            <input v-else class="input" id="cProp" v-model="toCust.property" maxlength="80" placeholder="Type the property name, as on its task system board"></div>
          <div class="field"><label class="req" for="cUnit">Unit</label>
            <ComboInput id="cUnit" v-model="toCust.unit" :options="toCustUnitOptions()" placeholder="Choose the unit" /></div>
          <div class="field"><label for="cArea">Area</label>
            <OptionPicker class="full-pick" v-model="toCust.area" :options="areaOptions()" label="Area" />
            <input v-if="toCust.area === 'Other'" class="input" id="cArea" style="margin-top:8px" v-model="toCust.areaOther" maxlength="60" placeholder="Which area?"></div>
          <div class="field"><label class="req">Maintenance person</label>
            <PeoplePicker v-model="toCust.maint" :people="staffFor" placeholder="Search Maintenance staff" :empty-text="peopleNote(toCust.property)" /></div>
          <div class="field"><label class="req">Operations person</label>
            <PeoplePicker v-model="toCust.ops" :people="opsFor" placeholder="Search Operations staff" :empty-text="opsNote(toCust.property)" /></div>
          <div class="field"><label>Tags added</label>
            <div class="help" style="margin-top:0">{{ toCustTags().filter(g => !ticket.tags.includes(g)).map(tagLabel).join(', ') || 'None (already tagged)' }}</div></div>
          <div class="modal-foot"><button type="button" class="btn" @click="toCust = null">Cancel</button><button class="btn btn-primary" :disabled="busy">Change to On-site</button></div>
        </form>
      </template>
    </div>

    <!-- Delete ticket (Directors only). Nothing is hard-deleted: the ticket is marked deleted with a reason and leaves every list. -->
    <div class="modal-back" v-show="del" @click.self="del = null" v-esc="() => { del = null }">
      <template v-if="del">
        <form class="modal" role="dialog" aria-label="Delete ticket" @submit.prevent="remove()" style="max-width:440px">
          <h2>{{ 'Delete ' + ticket.id + '?' }}</h2>
          <p class="help" style="font-size:13px">It disappears from every list and dashboard and can't be opened again. It stays in the Audit log with your reason.</p>
          <div class="notice error" v-show="del.error">{{ del.error }}</div>
          <div class="field"><label for="dWhy">Reason</label><input class="input" id="dWhy" ref="dWhy" v-model="del.reason" placeholder="e.g. Test ticket, raised twice"></div>
          <div class="modal-foot"><button type="button" class="btn" @click="del = null">Cancel</button><button class="btn btn-danger" :disabled="busy">Delete ticket</button></div>
        </form>
      </template>
    </div>

    <!-- Audit log -->
    <div class="modal-back" v-if="auditOpen && ticket" @click.self="auditOpen = false" v-esc="() => { auditOpen = false }">
      <div class="modal audit-modal" role="dialog" aria-modal="true" aria-label="Audit log" style="max-width:560px">
        <h2>{{ 'Audit log · ' + ticket.id }}</h2>
              <div class="audit-list">
                <template v-for="a in ticket.audit" :key="a.at + a.text">
                  <div><div class="when">{{ stamp(a.at) }}</div><div v-if="a.by"><b>{{ a.by }}</b><span class="tag role-tint" :style="roleTint(a.role)" v-if="showRole(a.by, a.role)">{{ tagLabel(a.role) }}</span> {{ a.text }}</div><div v-else>{{ a.text }}</div></div>
                </template>
              </div>
        <div class="modal-foot"><button class="btn" @click="auditOpen = false">Close</button></div>
      </div>
    </div>

    <!-- 9 Dec 2026 (Khairul, redesign B): every other action in one menu (a bottom sheet on phones) -->
    <div class="modal-back" v-if="menuOpen && ticket" @click.self="menuOpen = false" v-esc="() => { menuOpen = false }">
      <div class="modal tk-menu" role="dialog" aria-modal="true" :aria-label="'Actions for ' + ticket.id" style="max-width:420px">
        <div class="tk-menu-head"><h2>{{ ticket.id + ' · ' + ticket.title }}</h2><span class="muted">{{ statusLabel(ticket) }}</span></div>
        <div role="menu">
          <template v-for="m in menuItems()" :key="m.label">
            <div class="tk-menu-sec" v-if="m.sec">{{ m.sec }}</div>
            <button type="button" role="menuitem" class="tk-menu-item" :class="{ danger: m.danger }" :disabled="busy || m.disabled" @click="m.keepOpen ? m.run() : (menuOpen = false, m.run())">
              <span>{{ m.label }}</span>
              <span v-if="m.sw !== undefined" class="ow-track" :class="{ on: m.sw }" aria-hidden="true"><i></i></span>
            </button>
          </template>
        </div>
        <div class="modal-foot"><button type="button" class="btn" @click="menuOpen = false">Close</button></div>
      </div>
    </div>

    <!-- Reopen (Directors, done tickets): was an inline box in Details -->
    <div class="modal-back" v-if="reopen && ticket" @click.self="reopen = null" v-esc="() => { reopen = null }">
      <form class="modal" role="dialog" aria-label="Reopen ticket" style="max-width:440px" @submit.prevent="doReopen()">
        <h2>{{ 'Reopen ' + ticket.id + '?' }}</h2>
        <p class="help" style="font-size:13px;margin-top:0">It goes back to In progress. The completion details stay in the audit log.</p>
        <div class="notice error" v-show="reopen.error">{{ reopen.error }}</div>
        <div class="field"><label class="req" for="roWhy">Reason</label><textarea class="input" id="roWhy" style="height:80px" v-model="reopen.reason" maxlength="500" placeholder="e.g. Leak came back"></textarea></div>
        <div class="modal-foot"><button type="button" class="btn" @click="reopen = null">Cancel</button><button class="btn btn-primary" :disabled="busy">Reopen</button></div>
      </form>
    </div>

    <!-- Confirm complete -->
    <!-- In-house tickets: the simple popup. Customer tickets (18 Nov 2026): what was done, the cost and who fixed it. -->
    <div class="modal-back" v-show="confirmDone" @click.self="confirmDone = false" v-esc="() => { confirmDone = false }">
      <div class="modal" role="dialog" aria-label="Mark completed" style="max-width:440px" v-if="!doneForm">
        <h2>Mark this ticket completed?</h2>
        <p class="help" style="font-size:13px">It will be locked and archived. Nobody can edit it or change tags after this; comments stay open for follow-up.</p>
        <div class="notice error" v-show="doneError">{{ doneError }}</div>
        <div class="modal-foot"><button class="btn" @click="confirmDone = false">Cancel</button><button class="btn btn-primary" @click="complete()" :disabled="busy">Mark completed</button></div>
      </div>
      <form class="modal" role="dialog" aria-label="Mark completed" style="max-width:520px" v-else @submit.prevent="complete()">
        <h2>Mark this ticket completed?</h2>
        <p class="help" style="font-size:13px;margin-top:0">It will be locked. Comments stay open for follow-up. Accounting is told so they can charge the owner.</p>
        <div class="notice error" v-show="doneError">{{ doneError }}</div>
        <div class="grid-fields">
          <FormField id="dDate" label="Action date" type="date" v-model="doneForm.actionDate" req />
          <FormField id="dCost" label="Cost (RM)" type="number" step="0.01" min="0" v-model="doneForm.cost" placeholder="0.00" req />
        </div>
        <div class="field"><label class="req" for="dSol">Action / Solution</label><textarea class="input" id="dSol" style="height:80px" v-model="doneForm.solution" maxlength="1000" placeholder="e.g. Replaced the aircond drain pipe"></textarea></div>
        <FormField id="dRem" label="Cost remarks" v-model="doneForm.costRemarks" placeholder="e.g. Parts RM 25, labour RM 15" />
        <div class="field"><label class="req">Fixed by</label>
          <OptionPicker class="full-pick" v-model="doneForm.fixedByUid" :options="fixedByOptions()" label="Fixed by" /></div>
        <div class="kv"><span>Drive folder</span><span><a v-if="ticket && ticket.driveFolderUrl" :href="ticket.driveFolderUrl" target="_blank" rel="noopener">Open folder</a><template v-else>Made when you complete</template></span></div>
        <div class="modal-foot"><button type="button" class="btn" @click="confirmDone = false">Cancel</button><button class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Mark completed' }}</button></div>
      </form>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// Issues in Firestore: issues/{IS-0001} (title, unit, tags, status, Drive links, a short audit trail) and
// issues/{id}/replies/{autoId} for comments. Files stay in the company Google Drive; tickets keep only links.
// Completed tickets are locked by the rules too (no updates or replies once status is 'done').
import { callIssueWebhook } from '@/lib/issue-webhook.js';
import { collection, doc, getDoc, getDocs, updateDoc, query, where, orderBy, limit, writeBatch, runTransaction,
  arrayUnion, increment, serverTimestamp } from 'firebase/firestore';
import { db, ROLE_LABEL, CUSTOM_ROLES, issueTagOf, tagLabel } from '@/lib/firebase.js';
import FormField from '@/components/FormField.vue';
import ComboInput from '@/components/ComboInput.vue';
import Avatar from '@/components/Avatar.vue';
import { roleTint } from '@/lib/avatars.js';
import { useSession } from '@/stores/session.js';
import { audit, friendlyError } from '@/lib/finance-data.js';
import { stateFor } from '@/lib/states.js';
import { scoped, getScoped, canSee, isDirectorMe } from '@/lib/property-scope.js';
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { auth } from '@/lib/firebase.js';
import { askConfirm } from '@/lib/confirm.js';
import OptionPicker from '@/components/OptionPicker.vue';
import UploadFile from '@/components/UploadFile.vue';
import { uploadForLink, fileBlob, driveId } from '@/lib/drive.js';
import { toast } from '@/lib/toast.js';
import FileViewer from '@/components/FileViewer.vue';
// TicketQuote.vue (Quote & invoice card) is no longer used here since 18 Nov 2026 (Expenses > Maintenance replaces it)
import PeoplePicker from '@/components/PeoplePicker.vue';
import PhotoThumbs from '@/components/PhotoThumbs.vue';
import { AREAS, maintenanceRoleId, maintenanceStaff, roleStaff, canBill, myMonth, myDay, r3 } from '@/lib/maintenance.js';
import { ticketFolder } from '@/lib/drive.js';
import { deleteField } from 'firebase/firestore';
import { NAV_ICONS } from '@/components/NavIcons.js';

import { liveMixin } from '@/lib/use-live.js';
import { staffSnap } from '@/lib/staff-list.js';
import { canBeTagged, splitMentions, mentionedUids, mentionAt, mentionMatches } from '@/lib/mentions.js';
import { audienceOf } from '../../../api/_audience.js';
import { can } from '@/lib/access.js';

import { syncIssue, maintenanceBoards } from '@/lib/tms.js';


const me = useSession();
const myRole = issueTagOf(me.role);          // the word saved on tickets: 'Finance' (shown as Accounting), 'Director'
const isDirector = ['director', 'branchDirector'].includes(me.role);
const isBD = me.role === 'branchDirector';   // 24 Nov 2026: Branch Directors see their branches' tickets (and in-house ones they are on)
// Posts, Raised by and the ticket's audit trail show the person's name with their role as a badge.
const myLabel = me.name || (isDirector ? 'Director' : `${myRole} user`);
// Every role raises, comments on and works its own tickets. IT included (Khairul 21 Oct), though IT is view-only elsewhere.
const canWrite = !!me.role;

// Roles made on the Roles page can be tagged too (by name).
const tagsNow = () => ['Director', 'Branch Director', 'IT', 'Admin', 'HR', 'Finance', 'Operations', 'Procurement', 'Marketing', 'Housekeeping', ...Object.values(CUSTOM_ROLES).filter(r => r.active).map(r => r.name)];
let TAGS = tagsNow();   // worked out again each time the page opens, so a role made a minute ago is there
// Customer tickets start with these roles tagged (Khairul, 18 Nov 2026); they can still be taken off before raising.
// 18 Nov 2026: Maintenance (the custom role on Settings > Roles, matched by name) replaces Marketing. Skipped if that role doesn't exist or is off.
const maintenanceTag = () => Object.values(CUSTOM_ROLES).find(r => r.active && (r.name || '').trim().toLowerCase() === 'maintenance')?.name;
const customerTags = () => ['Operations', maintenanceTag()].filter(Boolean);
const startTags = type => [...new Set([...(TAGS.includes(myRole) ? [myRole] : []), ...(type === 'customer' ? customerTags() : [])])];
const STATUS = { open: { label: 'Open', cls: 'amber' }, progress: { label: 'In progress', cls: 'blue' }, done: { label: 'Completed', cls: 'green' }, deleted: { label: 'Deleted', cls: 'red' } };
const FILTERS = [{ key: 'all', label: 'All statuses' }, { key: 'active', label: 'Not completed' }, { key: 'open', label: 'Open' }, { key: 'progress', label: 'In progress' },
  { key: 'done', label: 'Completed' }, { key: 'mine', label: 'Tagged to my role' }, { key: 'raised', label: 'Raised by me' }];
// Each tag is answered by one sign-in role ('Admin' has no sign-in role yet, so Directors cover it).
// Roles made on the Roles page are tagged by name and notified by their id (rules Draft 0.21).
// Directors see every ticket but are only notified when Director (or Admin) is tagged (Khairul, 3 Nov 2026).
const TAG_ROLE = { Director: 'director', 'Branch Director': 'branchDirector', Housekeeping: 'housekeeping', IT: 'it', Admin: 'director', HR: 'hr', Finance: 'finance', Accounting: 'finance', Operations: 'operations', Procurement: 'procurement', Marketing: 'marketing' };
const roleForTag = g => TAG_ROLE[g] || Object.keys(CUSTOM_ROLES).find(id => CUSTOM_ROLES[id].name === g) || null;
// Ticket type (6 Nov 2026): 'customer' (a guest or tenant's problem at a unit) or 'inhouse' (office, staff, company).
// Tickets from before have no type: one with a unit counts as Customer, one without as In-house, until someone changes it.
// 19 Nov 2026 (Khairul): shown as On-site and Office (the saved values stay 'customer' / 'inhouse')
const TYPE_LABEL = { customer: 'On-site', inhouse: 'Office' };
// Told apart by style and icon, not colour, so they work with any theme (custom themes included) and for colour-blind users.
const TYPE_ICON = { customer: NAV_ICONS.user, inhouse: NAV_ICONS.building };
const TYPE_TABS = [{ key: '', label: 'All' }, { key: 'customer', label: 'On-site' }, { key: 'inhouse', label: 'Office' }];
const typeOf = t => t.type === 'customer' || t.type === 'inhouse' ? t.type : (t.unit ? 'customer' : 'inhouse');
// The tab picked is remembered in this browser (Operations mostly sit on Customer).
const TYPE_KEY = 'wb.issueType';
const readTypeTab = () => { try { const v = localStorage.getItem(TYPE_KEY) || ''; return TYPE_LABEL[v] ? v : ''; } catch { return ''; } };
const LIST_LIMIT = 500;
let unitCache = null;
let boardCache = null;   // the task system's Maintenance boards (the Property list), 10 minutes
// Property names match whatever the capitals, extra spaces or kind of apostrophe (D'Majestic / D’Majestic)
const nameKey = s => String(s ?? '').replace(/[‘’`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const sameName = (a, b) => nameKey(a) === nameKey(b);

const pad = n => String(n).padStart(2, '0');
const localIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const nowIso = () => localIso(new Date());
const isoOf = t => (t?.toDate ? localIso(t.toDate()) : typeof t === 'string' ? t : '');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const toTicket = (id, d) => ({ id, ...d, tags: d.tags || [], links: d.links || [], audit: d.audit || [], assigneeUids: d.assigneeUids || [], assignees: d.assignees || [],
  raisedAt: isoOf(d.createdAt), updatedIso: isoOf(d.updatedAt), doneAt: isoOf(d.doneAt) });
// Accounting (Expenses Edit tick) and Directors read completed Customer tickets too (rules Draft 0.80), to charge the owner
const iBill = canBill(me);

export default {
  beforeCreate() { TAGS = tagsNow(); },
  mixins: [liveMixin],
  components: { FormField, Avatar, ComboInput, OptionPicker, UploadFile, FileViewer, PeoplePicker, PhotoThumbs },
  // 4 Dec 2026 (lib/drafts.js): after a reload or update these come back: the search and filters, a half-typed New ticket,
  // and on an open ticket (?id=) the comment being typed (not its picked files) and any open Edit, Tags, Move to On-site,
  // Mark completed or Delete form. If the ticket changed since, those ticket forms are dropped with a warning.
  // (The data field `draft` below is the comment box; this option is separate.)
  draft: {
    name: 'issues', label: 'the ticket',
    when() { const d = this.draftOf(); return !!(d.search || d.raise || d.comment || d.edit || d.toCust || d.tagEdit || d.done || d.del); },
    save() { return this.draftOf(); },
    stamp(d) {
      const x = d || this.draftOf();
      if (!(x.edit || x.toCust || x.tagEdit || x.done || x.del) || !x.ticketId) return '';
      return this.ticket?.id === x.ticketId ? `${this.ticket.status}:${this.ticket.updatedIso || ''}` : 'gone';
    },
    quiet(d) { return !(d.raise || d.comment || d.edit || d.toCust || d.tagEdit || d.done || d.del); },
    ready() { return !this.loading; },
    sending() { return this.busy || !!this.draft?.sending; },
    restore(d) {
      if (d.search) this.search = d.search;
      if (d.filter) this.filter = d.filter;
      if (d.tagFilter != null) this.tagFilter = d.tagFilter;
      if (d.raise && this.canRaise) { this.openRaise(); Object.assign(this.raise, d.raise, { error: '' }); }
      if (!this.ticket || this.ticket.id !== d.ticketId) return;
      if (d.comment) Object.assign(this.draft, d.comment);
      if (d.edit) { this.openEdit(); Object.assign(this.edit, d.edit, { error: '', asking: false }); }
      else if (d.toCust) { this.openToCustomer(); Object.assign(this.toCust, d.toCust, { error: '' }); }
      else if (d.tagEdit) { this.openTags(); Object.assign(this.tagEdit, d.tagEdit, { error: '' }); }
      else if (d.done) { this.openDone(); if (this.doneForm && d.done.form) Object.assign(this.doneForm, d.done.form); }
      else if (d.del) { this.openDelete(); Object.assign(this.del, d.del, { error: '' }); }
    },
    discard() { this.raise = null; this.edit = null; this.toCust = null; this.tagEdit = null; this.confirmDone = false; this.del = null; if (this.draft) { this.draft.text = ''; this.draft.links = []; } }
  },
  data() {
    return {
      seesRequests: can(me, 'tenantRequests.view'), requests: [], TAGS, STATUS, FILTERS, TYPE_LABEL, TYPE_ICON, TYPE_TABS, typeTab: readTypeTab(), myRole, canRaise: canWrite, canDelete: isDirector, del: null,
      menuOpen: false, auditOpen: false, edit: null, boards: [], pmsProps: [], addPickR: '', tickets: [], ticket: null, replies: [], units: [], search: '',
      // The dashboard links here with ?tag= (one team's tickets) and ?filter= (e.g. active = open or in progress).
      filter: FILTERS.some(f => f.key === this.$route.query.filter) ? this.$route.query.filter : (this.$route.query.tag ? 'active' : 'all'),
      tagFilter: TAGS.includes(this.$route.query.tag) ? this.$route.query.tag : '', okMsg: '', error: '', doneError: '',
      dropping: false, thumbs: {}, loading: true, busy: false, raise: null, tagEdit: null, confirmDone: false, draft: this.newDraft(),
      // 18 Nov 2026: Maintenance staff for the property being raised / edited, the completion form, the reopen box
      everyone: [], mention: null,
      staffFor: [], staffLoading: false, doneForm: null, reopen: null, toCust: null, opsFor: [], opsLoading: false
    };
  },
  watch: {
    replies() { this.loadThumbs(); },
    'ticket.links'() { this.loadThumbs(); },
    'ticket.id'(id) { this.mention = null; if (id) this.loadEveryone(); },
    'raise.property'(v) { if (this.raise?.type === 'customer') this.loadStaff(v); },
    'raise.type'(v) {
      if (!this.raise) return;
      // Switching type adds or takes off Operations + Maintenance (never your own role)
      if (v === 'customer') { this.raise.tags = [...new Set([...this.raise.tags, ...customerTags()])]; this.loadStaff(this.raise.property); }
      else { const ct = customerTags(); this.raise.tags = this.raise.tags.filter(g => g === myRole || !ct.includes(g)); }
    },
    'edit.property'(v) { if (this.edit && typeOf(this.ticket) === 'customer') this.loadStaff(v); },
    'toCust.property'(v) { if (this.toCust) { this.loadStaff(v); this.loadOps(v); } }
  },
  // ?id= opens a ticket. Opening one or going back changes the address, which remounts the page
  // (Back/Forward included); a message for the next screen travels in history.state.
  async mounted() {
    this.watchRequests();
    await this.route();
    this.loading = false;
  },
  computed: {
    mentionList() {
      if (!this.mention || !this.ticket) return [];
      return mentionMatches(canBeTagged(this.everyone, this.ticket, me.user.uid), this.mention.query);
    },
    // 17 Nov 2026: the thread shows the newest comment first, right under the comment box
    newestFirst() { return [...this.replies].reverse(); },
    // Requests whose last chat message is the tenant's, so someone still has to answer
    newMessages() { return this.requests.filter(r => r.chatLast?.from === 'tenant').length; },
    requestsLabel() { return `Tenant requests: ${this.requests.length} in review, ${this.newMessages} with a new message`; }
  },
  methods: {
    // Live: the requests waiting for review on my properties. A failure (rules not published) just leaves 0.
    watchRequests() {
      if (!this.seesRequests) return;
      this.live('requests', scoped(query(collection(db, 'tenantRequests'), where('status', '==', 'review'), limit(200))), rows => { this.requests = rows; },
        { onError: e => console.warn('Tenant requests count:', e.code || e.message) });
    },
    tagLabel,   // saved tag word -> what is shown ("Finance" shows as Accounting)
    // Summary cards: set the list's filter (if any) and scroll to it.
    kpiGo(key, ref = 'list') { if (key) this.filter = key; this.$nextTick(() => this.$refs[ref]?.scrollIntoView({ behavior: 'smooth', block: 'start' })); },
    roleTint,
    newDraft() { return { text: '', links: [], files: [], error: '', sending: null }; },
    // 4 Dec 2026: what the page keeps after a reload (the draft option above); only parts that have something in them
    draftOf() {
      const strip = o => { if (!o) return null; const { error, ...rest } = o; return rest; };
      const r = this.raise, c = this.draft;
      return {
        search: this.search, filter: this.filter, tagFilter: this.tagFilter, ticketId: this.ticket?.id || '',
        raise: r && (r.title.trim() || r.body.trim() || r.unit.trim() || r.property.trim() || (r.links || []).length) ? strip(r) : null,
        comment: this.ticket && c && (c.text.trim() || (c.links || []).length) ? { text: c.text, links: c.links } : null,
        edit: this.ticket ? strip(this.edit) : null, toCust: this.ticket ? strip(this.toCust) : null, tagEdit: this.ticket ? strip(this.tagEdit) : null,
        done: this.ticket && this.confirmDone ? { form: this.doneForm } : null,
        del: this.ticket && this.del?.reason?.trim() ? strip(this.del) : null
      };
    },
    async route() {
      const id = this.$route.query.id;
      try {
        if (id) {
          const snap = await getDoc(doc(db, 'issues', id)).catch(e => { if (e.code === 'permission-denied') return null; throw e; });
          const t = snap?.exists() ? toTicket(id, snap.data()) : null;
          this.ticket = t && t.status !== 'deleted' && this.canSee(t) ? t : null;
          if (t?.status === 'deleted') this.error = `${id} was deleted.`;
          if (this.ticket) await this.loadReplies();
        }
        if (!this.ticket) await this.loadList();
      } catch (e) { this.error = friendlyError(e, 'load the tickets'); }
      this.draft = this.newDraft();
      this.okMsg = (!id || this.ticket) && history.state?.okMsg || '';
    },
    // Rules are not filters: Directors read every ticket; everyone else asks for tickets tagged to their role
    // and tickets they raised, and the two lists are merged.
    // Live (6 Nov 2026): new tickets and changes show without a refresh. Resolves when the list first arrives;
    // calling it again while it runs does nothing.
    loadList() {
      if (this.liveStops.mine || this.liveStops.all) return Promise.resolve();
      const col = collection(db, 'issues');
      const parts = isDirector && !isBD ? { all: query(col, orderBy('createdAt', 'desc'), limit(LIST_LIMIT)) }
        : isBD ? { ...Object.fromEntries(scoped(query(col, limit(LIST_LIMIT))).map((q, i) => ['prop' + i, q])), mine: query(col, where('raisedByUid', '==', me.user.uid), limit(LIST_LIMIT)),
          people: query(col, where('assigneeUids', 'array-contains', me.user.uid), limit(LIST_LIMIT)) }
        : { tagged: query(col, where('tags', 'array-contains', myRole), limit(LIST_LIMIT)), mine: query(col, where('raisedByUid', '==', me.user.uid), limit(LIST_LIMIT)),
          // 18 Nov 2026: tickets I am tagged on as a person (People), whatever roles are tagged (rules Draft 0.80)
          people: query(col, where('assigneeUids', 'array-contains', me.user.uid), limit(LIST_LIMIT)) };
      const got = {};
      return new Promise((resolve, reject) => {
        for (const [key, q] of Object.entries(parts)) {
          this.live(key, q, rows => {
            got[key] = rows;
            if (Object.keys(got).length < Object.keys(parts).length) return;
            const seen = new Map();
            // Customer tickets on a property that is not mine are left out; in-house tickets (no property) keep the tag rules
            for (const list of Object.values(got)) for (const r of list) if (!r.propertyId || canSee(r.propertyId)) seen.set(r.id, toTicket(r.id, r));
            this.tickets = [...seen.values()];
            resolve();
          }, { onError: e => { this.error = e.friendly || friendlyError(e, 'load the tickets'); reject(e); } });
        }
      }).catch(() => {});
    },
    // The open ticket and its comments, live: someone else's comment or progress change shows at once
    loadReplies() {
      const id = this.ticket.id;
      if (this.liveTicket === id) return Promise.resolve();
      this.liveTicket = id;
      this.live('ticket', doc(db, 'issues', id), d => {
        if (d && this.ticket?.id === id) Object.assign(this.ticket, toTicket(id, d));
      }, { onError: e => { this.error = e.friendly || friendlyError(e, 'load the ticket'); } });
      return new Promise(resolve => {
        this.live('replies', query(collection(db, 'issues', id, 'replies'), orderBy('createdAt')), rows => {
          this.replies = rows.map(r => ({ links: [], ...r })); resolve();
        }, { onError: e => { this.error = e.friendly || friendlyError(e, 'load the comments'); resolve(); } });
      });
    },
    open(id) { this.$router.push({ query: { id } }); },
    back() { this.$router.push({ query: {}, state: { okMsg: this.okMsg } }); },

    // Visibility: tagged to my role, raised by me, or Director (sees all)
    raisedByMe(t) { return t.raisedByUid === me.user.uid; },
    // 18 Nov 2026: also the people tagged on it (People), and Accounting for a completed Customer ticket (to charge the owner)
    isPerson(t) { return (t.assigneeUids || []).includes(me.user.uid); },
    canSee(t) { return isDirector || t.tags.includes(myRole) || this.raisedByMe(t) || this.isPerson(t) || (iBill && t.status === 'done' && t.type === 'customer' && !!t.completion); },
    // Units of the chosen property (all units until one is chosen)
    unitOptions() {
      const p = this.raise?.property;
      return this.units.filter(u => !p || this.unitIn(u, p)).map(u => ({ value: u.unitCode, hint: this.unitProp(u) }));
    },
    // 9 Dec 2026: a unit's property name. Staff who can't read properties (Maintenance) get it from the task-system board
    // tied to that property, the same place their Property list comes from.
    unitProp(u) { return u.propertyName || this.boards.find(b => b.pmsPropertyId && b.pmsPropertyId === u.propertyId)?.name || ''; },
    unitIn(u, propertyName) { const pid = this.propertyIdOf(propertyName); return sameName(this.unitProp(u), propertyName) || (!!pid && u.propertyId === pid); },
    visible() { return this.tickets.filter(t => t.status !== 'deleted' && this.canSee(t)); },
    canUpdate() { const t = this.ticket; return t && canWrite && t.status !== 'done' && (isDirector || t.tags.includes(myRole) || this.isPerson(t)); },
    canComment() { return canWrite; },
    // 26 Nov 2026: Hide from owner / Show to owner (Customer tickets, any status), for the people who work the ticket
    canHideFromOwner() { const t = this.ticket; return !!t && canWrite && typeOf(t) === 'customer' && (isDirector || t.tags.includes(myRole) || this.isPerson(t)); },
    async toggleOwnerView() {
      const t = this.ticket, next = !t.hideFromOwner; this.busy = true; this.error = '';
      try {
        await this.change({ hideFromOwner: next }, [next ? 'hid this ticket from the owner (Owner Portal)' : 'showed this ticket to the owner (Owner Portal)'], 'issue.ownerView',
          [{ field: 'hideFromOwner', old: !next, new: next }]);
        t.hideFromOwner = next;
        const row = this.tickets.find(x => x.id === t.id); if (row) row.hideFromOwner = next;
      } catch (e) { this.error = friendlyError(e, 'change this'); }
      this.busy = false;
    },
    // The status is always shown in PMS words (Open, In progress, Completed). Tickets tagged Operations or Procurement have a
    // card in the task system (TMS, Maintenance workspace); its column (e.g. DOING) is shown only when hovering the status.
    statusLabel(t) { return STATUS[t.status].label; },
    statusHint(t) { return t.tmsStatus?.name && t.tmsStatus.for === t.status ? `Task system column: ${t.tmsStatus.name}` : null; },
    count(s) { return this.visible().filter(t => t.status === s).length; },
    needReply() { return this.visible().filter(t => t.status === 'open' && (isDirector || t.tags.includes(myRole) || this.isPerson(t)) && (t.lastBy || t.raisedBy) !== myLabel).length; },
    completedThisMonth() { const ym = nowIso().slice(0, 7); return this.visible().filter(t => t.status === 'done' && (t.doneAt || '').slice(0, 7) === ym).length; },
    typeOf,
    setTypeTab(k) { this.typeTab = k; try { localStorage.setItem(TYPE_KEY, k); } catch { /* private window */ } },
    // Each tab's number: the tickets the other filters show, of that type.
    typeCount(k) { const list = this.filtered(); return k ? list.filter(t => typeOf(t) === k).length : list.length; },
    shown() { return this.typeTab ? this.filtered().filter(t => typeOf(t) === this.typeTab) : this.filtered(); },
    // Every filter except the type tab.
    filtered() {
      const q = this.search.trim().toLowerCase();
      return this.visible().filter(t => {
        if (['open', 'progress', 'done'].includes(this.filter) && t.status !== this.filter) return false;
        if (this.filter === 'active' && !['open', 'progress'].includes(t.status)) return false;
        if (this.tagFilter && !t.tags.includes(this.tagFilter)) return false;
        if (this.filter === 'mine' && !t.tags.includes(myRole)) return false;
        if (this.filter === 'raised' && !this.raisedByMe(t)) return false;
        return !q || [t.id, t.title, t.unit].some(v => (v || '').toLowerCase().includes(q));
      }).sort((a, b) => b.id.localeCompare(a.id));
    },
    day(iso) { return iso ? `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : ''; },
    // "Just now", "5 min ago", "3h ago", "Yesterday", "4 days ago", then the date.
    ago(iso) {
      if (!iso) return '';
      const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins} min ago`;
      if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
      const days = Math.floor(mins / 1440);
      return days === 1 ? 'Yesterday' : days < 7 ? `${days} days ago` : this.day(iso);
    },
    stamp(iso) { return iso ? `${this.day(iso)}, ${iso.slice(11, 16)}` : ''; },
    icon(fn) { return /\.(jpe?g|png|gif|webp|heic)$/i.test(fn) || /photo|image|picture/i.test(fn) ? 'image' : /\.(xlsx?|csv)$/i.test(fn) || /sheet/i.test(fn) ? 'sheet' : 'file'; },
    // picked: the files as chosen on this device, for a preview before posting (never saved; links keep name and url only)
    addUploaded(target, files, picked = []) {
      files.forEach((f, i) => {
        if (target.links.length >= 10 || target.links.some(l => l.url === f.url)) return;
        const local = picked[i], type = local?.type || f.mimeType || '';
        const kind = type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : '';
        target.links.push({ name: f.name.slice(0, 80), url: f.url, kind, preview: local && kind ? URL.createObjectURL(local) : '' });
      });
    },
    // Ctrl+V in the comment box: pasted screenshots or copied files are uploaded to the ticket's folder. Plain text pastes as usual.
    // Posted files (17 Nov 2026): a thumbnail for each photo, read through /api/drive (as small WebP copies), 3 at a time.
    // thumbs[url] = blob URL, or 'none' when it can't be shown (the card then shows an icon).
    fileIcon(n) { return /\.(mp4|mov|m4v|webm|avi|3gp)$/i.test(n) ? 'video' : /\.pdf$/i.test(n) ? 'file' : this.icon(n); },
    async loadThumbs() {
      const all = [...(this.ticket?.links || []), ...this.replies.flatMap(c => c.links || [])];
      const todo = all.filter(l => l.url && !(l.url in this.thumbs) && /\.(jpe?g|png|gif|webp)$/i.test(l.name || ''));
      for (const l of todo) this.thumbs[l.url] = 'none';
      const one = async l => {
        const id = driveId(l.url);
        if (!id) return;
        try { this.thumbs[l.url] = await fileBlob('issues', id, '', 600); } catch { /* left as an icon */ }
      };
      for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(one));
    },
    async onPaste(e) {
      const files = [...(e.clipboardData?.files || [])];
      if (!files.length || !this.ticket) return;   // plain text pastes as usual
      e.preventDefault();
      this.attachFiles(files, 'Pasted');
    },
    // Drag and drop: only file drags light the box up (dragging text inside it does nothing special)
    dragOver(e) { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.dataTransfer.dropEffect = 'copy'; this.dropping = true; } },
    onDrop(e) {
      this.dropping = false;
      const files = [...(e.dataTransfer?.files || [])];
      if (files.length && this.ticket) this.attachFiles(files, 'Dropped');
    },
    // Picked, pasted or dropped files: kept on this device with a preview until Post comment uploads them
    attachFiles(files, how = '') {
      const d = this.draft;
      if (d.sending !== null) return;
      const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
      const room = 10 - d.files.length;
      if (room <= 0) { d.error = 'Up to 10 files per comment.'; return; }
      d.error = '';
      files.slice(0, room).forEach((f, i) => {
        // A screenshot comes in as "image.png": give it a name that tells pastes apart
        const file = how && (/^image\.\w+$/i.test(f.name) || !f.name)
          ? new File([f], `${how} ${stamp}${i ? '-' + (i + 1) : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type }) : f;
        const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : '';
        d.files.push({ key: `${Date.now()}-${i}-${file.name}`, file, name: file.name.slice(0, 80), kind, preview: kind ? URL.createObjectURL(file) : '' });
      });
      if (files.length > room) d.error = 'Up to 10 files per comment; the rest were left out.';
    },
    dropFile(i) {
      const [l] = this.draft.files.splice(i, 1);
      if (l?.preview) URL.revokeObjectURL(l.preview);
    },
    // A file not posted yet opens from this device (nothing in Drive yet)
    openLocal(l) { window.open(l.preview || URL.createObjectURL(l.file), '_blank', 'noopener'); },
    entry(text) { return { at: nowIso(), by: myLabel, role: myRole, text }; },
    // Older tickets saved the role as the name ('Director', 'Finance user'): no badge repeating it.
    showRole(name, role) { return !!role && name !== role && name !== `${role} user`; },
    async units4raise() {
      if (this.units.length) return;
      // The unit list is a read per unit; keep it for 10 minutes in this tab so reopening Issues doesn't download it again.
      if (unitCache && unitCache.uid === me.user.uid && Date.now() - unitCache.at < 600000) { this.units = unitCache.units; this.pmsProps = unitCache.props || []; return; }
      // Only my properties and their units (lib/property-scope.js). 9 Dec 2026: read separately, because Maintenance may read
      // units of their own properties (Aircon Service rule) but not properties: a refused properties read no longer empties
      // the unit list (their property names come from the task-system boards, unitProp). Roles that can read neither type the unit.
      const [pr, ur] = await Promise.allSettled([getScoped(scoped(collection(db, 'properties'), '__id')), getScoped(scoped(collection(db, 'units')))]);
      if (pr.status === 'rejected') console.warn('Issues: property list not readable for this account:', pr.reason?.code || pr.reason?.message || pr.reason);
      if (ur.status === 'rejected') console.warn('Issues: unit list not readable for this account (type the unit instead):', ur.reason?.code || ur.reason?.message || ur.reason);
      const ps = pr.status === 'fulfilled' ? pr.value.docs : [], us = ur.status === 'fulfilled' ? ur.value.docs : [];
      const names = Object.fromEntries(ps.map(d => [d.id, d.data().name]));
      this.pmsProps = ps.map(d => ({ id: d.id, name: d.data().name || '' })).filter(p => p.name).sort((a, b) => a.name.localeCompare(b.name));
      this.units = us.map(d => ({ id: d.id, ...d.data(), propertyName: names[d.data().propertyId] || '' }))
        .filter(u => u.active !== false && u.unitCode).sort((a, b) => a.unitCode.localeCompare(b.unitCode));
      if (ur.status === 'fulfilled') unitCache = { at: Date.now(), uid: me.user.uid, units: this.units, props: this.pmsProps };
    },

    // The Property list (12 Nov 2026): every PMS property, plus any Maintenance board in the task system that is not a PMS
    // property. A PMS property with no board yet gets one when its first ticket is raised (task system, makeBoard).
    // `keep`: a value to keep in the list (Edit).
    // The same list for the searchable drop-down
    propertyOptions(keep = '') { return [{ value: '', label: 'Choose the property' }, ...this.propertyChoices(keep).map(p => ({ value: p, label: p }))]; },
    propertyChoices(keep = '') {
      const names = this.pmsProps.map(p => p.name);
      // Task-system boards that are not on the PMS list: Directors see them all; staff only a board tied to one of their
      // own properties (access by property, 12 Nov 2026). Before this, every board showed for everyone.
      for (const b of this.boards) {
        if (names.some(n => sameName(n, b.name))) continue;
        if (isDirectorMe() || (b.pmsPropertyId && canSee(b.pmsPropertyId))) names.push(b.name);
      }
      names.sort((a, b) => a.localeCompare(b));
      return keep && !names.some(n => sameName(n, keep)) ? [keep, ...names] : names;
    },
    propertyIdOf(name) {
      const b = this.boards.find(x => sameName(x.name, name)), p = this.pmsProps.find(x => sameName(x.name, name));
      return b?.pmsPropertyId || p?.id || null;
    },
    async loadBoards() {
      if (boardCache && Date.now() - boardCache.at < 600000) { this.boards = boardCache.boards; return; }
      try { this.boards = await maintenanceBoards(); boardCache = { at: Date.now(), boards: this.boards }; }
      catch (e) { console.error('Task system boards:', e); this.boards = []; }
    },
    today() { return myDay(); },
    // The ticket's Date (19 Nov 2026); older tickets: the day it was raised
    raisedDay(t) { return t?.reportDate || (t?.raisedAt || '').slice(0, 10); },
    isLate(t) { return !!t?.deadline && !['done', 'deleted'].includes(t.status) && t.deadline < myDay(); },
    openRaise() {
      this.raise = { rid: (globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 20), type: this.typeTab === 'inhouse' ? 'inhouse' : 'customer', title: '', property: '', unit: '', body: '', tags: startTags(this.typeTab === 'inhouse' ? 'inhouse' : 'customer'), links: [], error: '',
        area: '', areaOther: '', people: [], reportDate: myDay(), deadline: '' };
      this.staffFor = [];
      this.$nextTick(() => this.$refs.rTitle?.focus());
      this.units4raise();
      this.loadBoards();
    },
    // Owner Files (17 Nov 2026): where an issue upload goes. Customer ticket: the unit's Maintenance folder, found by
    // property and unit; the ticket folder is matched by the last 5 of driveRid (the id the raise form uploads under).
    raiseDrive() {
      const r = this.raise;
      if (!r || r.type !== 'customer') return {};
      const code = r.unit.trim().toUpperCase(), unit = this.units.find(u => u.unitCode.toUpperCase() === code) || null;
      return { propertyId: unit?.propertyId || this.propertyIdOf(r.property.trim()) || '', unit: unit?.unitCode || code, date: r.reportDate || myDay() };
    },
    ticketDrive(t) {
      if (!t || t.type !== 'customer' || !t.propertyId || !t.unit) return {};
      return { propertyId: t.propertyId, unit: t.unit, date: this.raisedDay(t) };   // the ticket's Date (raisedAt is local time)
    },
    async saveRaise() {
      const r = this.raise;
      if (!TYPE_LABEL[r.type]) return r.error = 'Choose On-site or Office.';
      if (!r.title.trim()) return r.error = 'Give the ticket a title.';
      if (r.type === 'customer' && !r.property.trim()) return r.error = 'Choose the property.';
      if (r.type === 'customer' && !r.unit.trim()) return r.error = 'Choose the unit for an On-site ticket.';
      if (!r.body.trim()) return r.error = 'Describe what happened.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.reportDate || '')) return r.error = 'Choose the date.';
      if (r.reportDate > myDay()) return r.error = 'The date cannot be in the future.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.deadline || '')) return r.error = 'Choose the deadline.';
      if (r.deadline < r.reportDate) return r.error = 'The deadline cannot be before the date.';
      if (!r.tags.length && !TAGS.includes(myRole)) return r.error = 'Tag at least one role to handle it.';
      const code = r.type === 'inhouse' ? '' : r.unit.trim().toUpperCase(), unit = this.units.find(u => u.unitCode.toUpperCase() === code) || null;
      if (unit && !this.unitIn(unit, r.property)) return r.error = `${unit.unitCode} is in ${this.unitProp(unit) || 'another property'}, not ${r.property.trim()}.`;
      // Customer: the chosen property; In-house: none (it stays in the PMS)
      const propertyName = r.type === 'customer' ? r.property.trim().slice(0, 80) : '';
      const propertyId = propertyName ? unit?.propertyId || this.propertyIdOf(propertyName) : null;
      const tags = TAGS.filter(g => r.tags.includes(g) || g === myRole);
      // 18 Nov 2026 (Customer): area and the people doing the work
      const area = r.type === 'customer' ? this.areaValue(r) : '';
      if (r.type === 'customer' && r.area === 'Other' && !area) return r.error = 'Type the area, or pick one from the list.';
      const assignees = r.type === 'customer' ? this.peopleOf(r.people) : [];
      const h = this.entry(`raised the ${TYPE_LABEL[r.type]} ticket, tagged ${tags.map(tagLabel).join(', ')}` + (r.links.length ? ` · ${r.links.length} Drive link${r.links.length > 1 ? 's' : ''}` : '')
        + (assignees.length ? ` · people: ${assignees.map(p => p.name).join(', ')}` : ''));
      this.busy = true; r.error = '';
      try {
        // Customer ticket: the property's state goes on the ticket (state security); In-house tickets have none
        const state = propertyId ? await stateFor(propertyId) : '';
        // 18 Nov 2026: the ticket's Drive folder is made now (unit's Maintenance folder in Owner Files), so the ticket keeps
        // its link from the start. Best effort: a failure never stops the raise (the first file or completion makes it later).
        let folder = null;
        if (r.type === 'customer' && propertyId) {
          try { folder = await ticketFolder(r.rid, r.title.trim(), { propertyId, unit: unit?.unitCode || code, date: r.reportDate }); }
          catch (e) { console.warn('Ticket Drive folder not made yet:', e.message); }
        }
        // One transaction: the next IS number (counters/issues), the ticket and the audit entry.
        const id = await runTransaction(db, async tx => {
          const cRef = doc(db, 'counters', 'issues');
          const c = await tx.get(cRef);
          const n = c.exists() ? c.data().next || 1 : 1, id = 'IS-' + String(n).padStart(4, '0'), ref = doc(db, 'issues', id);
          // No read of the new ticket here: the rules can't check who may see a ticket that doesn't exist yet, so
          // that read is refused. Writing over an existing IS number is refused by the rules anyway.
          tx.set(cRef, { next: n + 1 });

          tx.set(ref, { type: r.type, title: r.title.trim(), body: r.body.trim(), unit: unit?.unitCode || code, unitId: unit?.id || null,
            property: propertyName, propertyId, ...(state ? { state } : {}), tags, status: 'open', reportDate: r.reportDate, deadline: r.deadline,
            raisedBy: myLabel, raisedRole: myRole, raisedByUid: me.user.uid, driveRid: r.rid, links: r.links, linkCount: r.links.length, replyCount: 0, lastBy: myLabel,
            ...(r.type === 'customer' ? { area, assigneeUids: assignees.map(p => p.uid), assignees } : {}),
            ...(folder?.folderId ? { driveFolderId: folder.folderId, driveFolderUrl: folder.folderLink } : {}),
            audit: [h], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          audit(tx, me, { action: 'issue.create', entity: `issues/${id}`, propertyId, changes: [{ field: 'tags', old: null, new: tags.join(', ') }] });
          return id;
        });
        this.raise = null; this.okMsg = `${id} raised and tagged ${tags.map(tagLabel).join(', ')}.`;
        this.notify({ id, tags: await this.otherTags(tags, assignees.length), raisedRole: myRole, raisedByUid: me.user.uid, propertyId },
          { title: `New issue ${id}`, message: `${myLabel} raised "${r.title.trim()}", tagged ${tags.map(tagLabel).join(', ')}.` });
        this.assignNotices({ id, title: r.title.trim(), propertyId }, assignees.map(p => p.uid), assignees, [propertyName, code].filter(Boolean).join(' · '));

        await this.loadList();

        // Customer tickets go to the task system (Maintenance); In-house ones stay here
        if (r.type === 'customer') this.hook(id, 'new');
        if (r.type === 'customer') await this.toTms(this.tickets.find(x => x.id === id) || { id, status: 'open', tags });

      } catch (e) {
        console.error('Failed to raise issue:', {
          code: e.code,
          message: e.message,
          error: e
        });

        r.error = e.plain
          ? e.message
          : friendlyError(e, 'raise the ticket');
      }
      this.busy = false;
    },
    async postComment() {
      const t = this.ticket, d = this.draft; if (!canWrite) return;   // 18 Nov 2026: comments allowed on completed tickets too
      const text = d.text.trim();
      this.mention = null;
      if (!text && !d.links.length && !d.files.length) return;
      // 17 Nov 2026: attached files go to the ticket's Drive folder now, on Post. If that fails nothing is posted.
      let links = d.links.map(l => ({ name: l.name, url: l.url }));
      let folder = {};   // 18 Nov 2026: an older ticket keeps its Drive folder link the first time a file is added
      if (d.files.length) {
        this.busy = true; d.error = ''; d.sending = 0;
        try {
          const got = await uploadForLink('issues', d.files.map(f => f.file), p => { d.sending = Math.round(p * 100); }, t.driveRid || t.id, t.title, this.ticketDrive(t));
          links = [...links, ...got.map(f => ({ name: f.name.slice(0, 80), url: f.url }))];
          const fid = /\/folders\/([A-Za-z0-9_-]+)/.exec(got.folderLink || '')?.[1];
          if (fid && !t.driveFolderUrl) folder = { driveFolderId: fid, driveFolderUrl: got.folderLink };
          if (got.note) toast(got.note);
        } catch (e) { d.error = `Upload failed, nothing was posted: ${e.message}`; this.busy = false; d.sending = null; return; }
        d.sending = null;
      }
      // Plain comments are already in the thread; only added Drive links go in the audit log
      const h = links.length ? this.entry(`added ${links.length} Drive link${links.length > 1 ? 's' : ''}`) : null;
      this.busy = true; d.error = '';
      try {
        const b = writeBatch(db), ref = doc(db, 'issues', t.id);
        b.set(doc(collection(db, 'issues', t.id, 'replies')), { by: myLabel, byRole: myRole, byUid: me.user.uid, at: nowIso(), text, links, createdAt: serverTimestamp() });
        b.update(ref, { replyCount: increment(1), linkCount: increment(links.length), lastBy: myLabel, ...folder, ...(h ? { audit: arrayUnion(h) } : {}), updatedAt: serverTimestamp() });
        audit(b, me, { action: 'issue.comment', entity: `issues/${t.id}`, propertyId: t.propertyId || null, changes: links.length ? [{ field: 'links', old: null, new: links.length }] : [] });
        await b.commit();
        t.replyCount = (t.replyCount || 0) + 1; t.linkCount = (t.linkCount || 0) + links.length; t.lastBy = myLabel; Object.assign(t, folder); if (h) t.audit.push(h);
        this.commentNotices(t, text);
        if (typeOf(t) === 'customer') this.toTms(t);   // the TMS card gets this comment (and its files as attachments)
        for (const f of d.files) if (f.preview) URL.revokeObjectURL(f.preview);
        this.draft = this.newDraft();
        await this.loadReplies();
      } catch (e) { d.error = friendlyError(e, 'post the comment'); }
      this.busy = false;
    },
    // Progress, tags and completion: one update with its audit lines, plus the audit log entry.
    async change(fields, lines, action, changes, reason = '') {
      const t = this.ticket, hs = lines.map(x => this.entry(x));
      const b = writeBatch(db);
      b.update(doc(db, 'issues', t.id), { ...fields, audit: arrayUnion(...hs), updatedAt: serverTimestamp() });
      audit(b, me, { action, entity: `issues/${t.id}`, propertyId: t.propertyId || null, changes, reason });
      await b.commit();
      t.audit.push(...hs);
    },
    async setProgress() {
      const t = this.ticket; this.busy = true; this.error = '';
      try {
        await this.change({ status: 'progress' }, [`marked it in progress`], 'issue.progress', [{ field: 'status', old: t.status, new: 'progress' }]);
        t.status = 'progress';
        this.toTms(t);
        this.notify(t, { title: `${t.id} is in progress`, message: `${myLabel} marked "${t.title}" in progress.` });
      } catch (e) { this.error = friendlyError(e, 'update the ticket'); }
      this.busy = false;
    },
    // Customer <-> In-house: Directors and the tagged roles, while the ticket is open or in progress (rules Draft 0.45).
    async switchType() {
      const t = this.ticket, from = typeOf(t), to = from === 'customer' ? 'inhouse' : 'customer';
      if (to === 'customer') return this.openToCustomer();   // 18 Nov 2026: property, unit and people first
      this.busy = true; this.error = '';
      try {
        await this.change({ type: to }, [`changed the type from ${TYPE_LABEL[from]} to ${TYPE_LABEL[to]}`], 'issue.type', [{ field: 'type', old: TYPE_LABEL[from], new: TYPE_LABEL[to] }]);
        t.type = to; this.okMsg = `${t.id} is now an ${TYPE_LABEL[to]} ticket.`
          + (to === 'inhouse' ? ' Its task system card is removed (Office tickets stay in the PMS).'
            : t.property ? '' : ' Choose its property (Edit) so it goes to the task system.');
        this.toTms(t);   // Customer: its card is made; In-house: its card is removed
      } catch (e) { this.error = friendlyError(e, 'change the type'); }
      this.busy = false;
    },
    // 18 Nov 2026 (Khairul): In-house -> Customer popup
    openToCustomer() {
      const t = this.ticket;
      this.toCust = { property: t.property || '', unit: t.unit || '', area: '', areaOther: '', maint: [], ops: [], error: '' };
      this.staffFor = []; this.opsFor = [];
      Promise.all([this.units4raise(), this.loadBoards()]).then(() => { if (this.toCust) { this.loadStaff(this.toCust.property); this.loadOps(this.toCust.property); } });
    },
    toCustUnitOptions() {
      const p = this.toCust?.property;
      return this.units.filter(u => !p || this.unitIn(u, p)).map(u => ({ value: u.unitCode, hint: this.unitProp(u) }));
    },
    editUnitOptions() {
      const p = this.edit?.property;
      return this.units.filter(u => !p || this.unitIn(u, p)).map(u => ({ value: u.unitCode, hint: this.unitProp(u) }));
    },
    toCustTags() { const t = this.ticket; return TAGS.filter(g => t.tags.includes(g) || customerTags().includes(g)); },
    async loadOps(propertyName) {
      const pid = this.propertyIdOf(String(propertyName || '').trim());
      this.opsFor = []; if (!pid) return;
      this.opsLoading = true;
      try { const list = await roleStaff('operations', pid); if (this.propertyIdOf(String(propertyName || '').trim()) === pid) this.opsFor = list; }
      catch (e) { console.error('Operations staff:', e); }
      this.opsLoading = false;
    },
    opsNote(propertyName) {
      if (!String(propertyName || '').trim()) return 'Choose the property first.';
      return this.opsLoading ? 'Loading…' : 'No Operations staff have access to this property.';
    },
    async saveToCustomer() {
      const c = this.toCust, t = this.ticket, propertyName = c.property.trim().slice(0, 80), code = c.unit.trim().toUpperCase();
      if (!propertyName) return c.error = 'Choose the property.';
      if (!code) return c.error = 'Choose the unit.';
      const unit = this.units.find(u => u.unitCode.toUpperCase() === code) || null;
      if (unit && !this.unitIn(unit, propertyName)) return c.error = `${unit.unitCode} is in ${this.unitProp(unit) || 'another property'}, not ${propertyName}.`;
      if (!c.maint.length) return c.error = 'Pick the Maintenance person who does the work.';
      if (!c.ops.length) return c.error = 'Pick the Operations person in charge.';
      if (!maintenanceTag()) return c.error = 'There is no active Maintenance role (Settings > Roles), so the ticket can\'t be tagged to Maintenance.';
      const area = this.areaValue(c);
      if (c.area === 'Other' && !area) return c.error = 'Type the area, or pick one from the list.';
      const known = [...this.staffFor, ...this.opsFor, ...(t.assignees || [])];
      const uids = [...new Set([...(t.assigneeUids || []), ...c.maint, ...c.ops])].slice(0, 20);
      const assignees = uids.map(uid => ({ uid, name: (known.find(x => x.uid === uid)?.name || 'Staff').slice(0, 80) }));
      const added = uids.filter(u => !(t.assigneeUids || []).includes(u));
      const tags = this.toCustTags(), newTags = tags.filter(g => !t.tags.includes(g));
      this.busy = true; c.error = '';
      try {
        const propertyId = unit?.propertyId || this.propertyIdOf(propertyName) || null, state = propertyId ? await stateFor(propertyId) : '';
        const fields = { type: 'customer', property: propertyName, propertyId, ...(state ? { state } : {}), unit: unit?.unitCode || code, unitId: unit?.id || null,
          tags, assigneeUids: uids, assignees, ...(area ? { area } : {}) };
        const nm = uid => assignees.find(p => p.uid === uid)?.name || 'Staff';
        await this.change(fields, [`changed the type from Office to On-site · ${propertyName} · ${fields.unit}`
          + (newTags.length ? ` · tagged ${newTags.map(tagLabel).join(', ')}` : '')
          + ` · Maintenance: ${c.maint.map(nm).join(', ')} · Operations: ${c.ops.map(nm).join(', ')}`], 'issue.type',
          [{ field: 'type', old: 'Office', new: 'On-site' }, { field: 'unit', old: t.unit || null, new: fields.unit }, { field: 'people', old: (t.assignees || []).map(p => p.name).join(', ') || null, new: assignees.map(p => p.name).join(', ') }]);
        Object.assign(t, fields);
        this.toCust = null; this.okMsg = `${t.id} is now an On-site ticket for ${fields.unit}.`;
        this.toTms(t);   // its task system card is made
        this.hook(t.id, 'new');
        if (newTags.length) this.notify({ ...t, propertyId }, { title: `${t.id} tagged to ${newTags.join(', ')}`, message: `${myLabel} changed "${t.title}" to an On-site ticket (${propertyName} · ${fields.unit}).`, tags: await this.otherTags(newTags, added.length), includeRaiser: false });
        this.assignNotices({ ...t, propertyId }, added, assignees, `${propertyName} · ${fields.unit}`);
      } catch (e) { c.error = friendlyError(e, 'change the ticket to On-site'); }
      this.busy = false;
    },
    addOptionsR() { return [{ value: '', label: '+ Add a role…' }, ...TAGS.filter(x => !this.raise.tags.includes(x)).map(g => ({ value: g, label: tagLabel(g) }))]; },
    addTagR(v) { if (v && !this.raise.tags.includes(v)) this.raise.tags.push(v); this.addPickR = ''; },
    tagOptions() { const r = this.raiserTag(); return TAGS.map(g => ({ value: g, label: tagLabel(g) + (g === r ? ' (raised it)' : ''), disabled: g === r })); },
    // 9 Dec 2026 (redesign B): the one big button on the ticket card, and the ⋯ menu
    nextStep() {
      const t = this.ticket;
      if (!t) return null;
      if (t.status === 'open' && this.canUpdate()) return { label: 'Mark in progress', cls: 'btn-primary', run: () => this.setProgress() };
      if (t.status === 'progress' && this.canUpdate()) return { label: 'Mark completed', cls: 'btn-primary', run: () => this.openDone() };   // 9 Dec 2026 (Khairul): theme colour, was green
      if (t.status === 'done' && this.canDelete) return { label: 'Reopen ticket', cls: '', run: () => { this.reopen = { reason: '', error: '' }; } };
      return null;
    },
    menuItems() {
      const t = this.ticket, out = [];
      if (!t) return out;
      const live = t.status !== 'done' && this.canUpdate(), customer = typeOf(t) === 'customer';
      if (live) {
        if (t.status === 'open') out.push({ sec: 'Ticket', label: 'Mark completed', run: () => this.openDone() });
        out.push({ sec: t.status === 'open' ? '' : 'Ticket', label: customer ? 'Edit ticket' : 'Edit title & description', run: () => this.openEdit() });
        out.push({ label: 'Edit department tags', run: () => this.openTags() });
        out.push({ label: customer ? 'Change to Office' : 'Change to On-site', run: () => this.switchType() });
      }
      const rec = [];
      if (customer) rec.push({ label: t.hideFromOwner ? 'Hidden from owner' : 'Shown to owner', sw: !t.hideFromOwner, disabled: !this.canHideFromOwner(), keepOpen: true, run: () => this.toggleOwnerView() });
      if (t.driveFolderUrl) rec.push({ label: 'Open Drive folder', run: () => window.open(t.driveFolderUrl, '_blank', 'noopener') });
      rec.push({ label: 'Audit log', run: () => { this.auditOpen = true; } });
      if (rec.length) rec[0].sec = 'Owner and records';
      out.push(...rec);
      if (this.canDelete) out.push({ label: 'Delete ticket', danger: true, run: () => this.openDelete() });
      return out;
    },
    dueText(t) {
      if (!t?.deadline || ['done', 'deleted'].includes(t.status)) return '';
      const d = Math.round((new Date(t.deadline + 'T00:00:00') - new Date(myDay() + 'T00:00:00')) / 86400000);
      return d < 0 ? `Late by ${-d} day${d === -1 ? '' : 's'}` : d === 0 ? 'Due today' : `${d} day${d === 1 ? '' : 's'} left`;
    },
    // @mentions (24 Dec 2026, lib/mentions.js)
    async loadEveryone() {
      try {
        this.everyone = (await staffSnap()).docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.role)
          .map(u => ({ ...u, name: u.displayName || u.email || 'Staff', tag: issueTagOf(u.role) }));
      } catch (e) { console.error('Staff list:', e); }
    },
    textParts(text) { return splitMentions(text, this.everyone); },
    trackMention(e) {
      const m = mentionAt(e.target.value, e.target.selectionStart);
      this.mention = m ? { ...m, at: 0, el: e.target } : null;
    },
    pickMention(p) {
      const m = this.mention, el = m.el, head = this.draft.text.slice(0, m.start) + '@' + p.name + ' ';
      this.draft.text = head + this.draft.text.slice(m.start + 1 + m.query.length);
      this.mention = null;
      this.$nextTick(() => { el.focus(); el.selectionStart = el.selectionEnd = head.length; this.growBox({ target: el }); });
    },
    // While the list is open: arrows move, Enter or Tab picks, Esc closes
    mentionKey(e) {
      const list = this.mentionList, m = this.mention;
      if (!list.length || e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') m.at = (m.at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length;
      else if (e.key === 'Enter' || e.key === 'Tab') this.pickMention(list[m.at] || list[0]);
      else if (e.key === 'Escape') { this.mention = null; e.stopPropagation(); }
      else return;
      e.preventDefault();
    },
    // Tagged people get "mentioned you" instead of the usual comment notice, so then the others are told one by one
    // (a group notification can't leave anyone out).
    commentNotices(t, text) {
      const title = `New comment on ${t.id}`, message = `${myLabel} commented on "${t.title}".`;
      const tagged = mentionedUids(text, canBeTagged(this.everyone, t, me.user.uid));
      if (!tagged.length) return this.notify(t, { title, message });
      this.tellPeople(t, tagged, `${myLabel} mentioned you on ${t.id}`, `"${text.slice(0, 200)}" (${t.title})`);
      const users = this.everyone.map(u => ({ ...u, id: u.uid }));
      const others = new Set(audienceOf({ toRoles: (t.tags || []).map(roleForTag).filter(Boolean), propertyId: t.propertyId || null }, users, {}, me.user.uid));
      if (t.raisedByUid) others.add(t.raisedByUid);
      this.tellPeople(t, [...others].filter(u => !tagged.includes(u)), title, message);
    },
    // The comment box grows with its text (up to about 6 lines)
    // 9 Dec 2026 (Khairul): Enter posts the comment; Ctrl+Enter (or Shift+Enter) starts a new line
    enterKey(e) {
      if (e.isComposing || e.defaultPrevented) return;   // defaultPrevented: Enter picked a name
      e.preventDefault();
      if (e.ctrlKey || e.shiftKey || e.metaKey) {
        const el = e.target, a = el.selectionStart, b = el.selectionEnd;
        this.draft.text = this.draft.text.slice(0, a) + '\n' + this.draft.text.slice(b);
        this.$nextTick(() => { el.selectionStart = el.selectionEnd = a + 1; this.growBox({ target: el }); });
        return;
      }
      if (!this.busy && this.draft.sending === null && (this.draft.text.trim() || this.draft.files.length)) this.postComment();
    },
    growBox(e) { const el = e.target; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 160) + 'px'; },
    // The department that raised the ticket stays tagged for good.
    raiserTag() { return this.ticket && this.ticket.tags.includes(this.ticket.raisedRole) ? this.ticket.raisedRole : null; },
    openTags() { this.tagEdit = { tags: [...this.ticket.tags], reason: '', error: '' }; },
    async saveTags() {
      const e = this.tagEdit, t = this.ticket;
      if (!e.tags.length) return e.error = 'Keep at least one role tagged.';
      if (this.raiserTag() && !e.tags.includes(this.raiserTag())) return e.error = `${this.raiserTag()} raised this ticket, so it stays tagged.`;
      const added = e.tags.filter(g => !t.tags.includes(g)), removed = t.tags.filter(g => !e.tags.includes(g));
      if (!added.length && !removed.length) return this.tagEdit = null;
      if (!e.reason.trim()) return e.error = 'Give a reason for the tag change.';
      const why = ` · reason: "${e.reason.trim()}"`, tags = TAGS.filter(g => e.tags.includes(g));
      this.busy = true; e.error = '';
      try {
        await this.change({ tags }, [...added.map(g => `added tag ${g}${why}`), ...removed.map(g => `removed tag ${g}${why}`)],
          'issue.tags', [{ field: 'tags', old: t.tags.join(', '), new: tags.join(', ') }], e.reason.trim());
        t.tags = tags; this.tagEdit = null;
        this.toTms(t);
        if (added.length) this.notify(t, { title: `${t.id} tagged to ${added.join(', ')}`, message: `${myLabel} tagged "${t.title}" to ${added.join(', ')}. Reason: ${e.reason.trim()}`, tags: added, includeRaiser: false });
        if (!this.canSee(t)) { this.okMsg = `${t.id} is no longer tagged to ${tagLabel(myRole)}, so it has left your list.`; this.back(); }
      } catch (err) { e.error = friendlyError(err, 'save the tags'); }
      this.busy = false;
    },

    // Mark completed. In-house: the simple confirm. Customer (18 Nov 2026): Action date, Action / Solution, Cost remarks,
    // Cost (RM), Fixed by (one of the people tagged; default me). Saved as `completion`, billing { status: 'pending' }.
    openDone() {
      const t = this.ticket;
      this.doneError = '';
      this.doneForm = typeOf(t) === 'customer'
        ? { actionDate: myDay(), solution: '', costRemarks: '', cost: '', fixedByUid: me.user.uid }
        : null;
      this.confirmDone = true;
    },
    // Fixed by: the people tagged on the ticket, plus me (the person completing) when I am not one of them
    fixedByChoices() {
      // You first (the default), then the ticket's People (18 Nov: no "Choose who fixed it" line)
      const mine = (this.ticket?.assignees || []).find(p => p.uid === me.user.uid) || { uid: me.user.uid, name: myLabel };
      return [mine, ...(this.ticket?.assignees || []).filter(p => p.uid !== me.user.uid)];
    },
    fixedByOptions() { return this.fixedByChoices().map(p => ({ value: p.uid, label: p.name })); },
    async complete() {
      const t = this.ticket, f = this.doneForm;
      this.doneError = '';
      let completion = null;
      if (f) {
        const cost = f.cost === '' || f.cost == null ? NaN : Number(f.cost);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(f.actionDate || '')) return this.doneError = 'Add the action date.';
        if (!f.solution.trim()) return this.doneError = 'Say what was done (Action / Solution).';
        if (!(cost >= 0)) return this.doneError = 'Enter the cost in RM (0 if it cost nothing).';
        const who = this.fixedByChoices().find(p => p.uid === f.fixedByUid);
        if (!who) return this.doneError = 'Choose who fixed it.';
        completion = { actionDate: f.actionDate, solution: f.solution.trim().slice(0, 1000), costRemarks: f.costRemarks.trim().slice(0, 300), cost: r3(cost),
          fixedByUid: who.uid, fixedByName: who.name, completedByUid: me.user.uid, completedByName: myLabel,
          completedAt: serverTimestamp(), month: myMonth(), driveFolderUrl: t.driveFolderUrl || '' };
      }
      this.busy = true;
      try {
        // An older ticket with no Drive folder link gets its folder now (best effort)
        const folder = {};
        if (completion && !t.driveFolderUrl && t.propertyId && t.unit) {
          try {
            const r = await ticketFolder(t.driveRid || t.id, t.title, this.ticketDrive(t));
            if (r.folderId) { Object.assign(folder, { driveFolderId: r.folderId, driveFolderUrl: r.folderLink }); completion.driveFolderUrl = r.folderLink; }
          } catch (e) { console.warn('Ticket Drive folder not made:', e.message); }
        }
        const fields = { status: 'done', doneAt: serverTimestamp(), doneBy: myLabel, doneByUid: me.user.uid,
          ...(completion ? { completion, billing: { status: 'pending' }, ...folder } : {}) };
        const line = completion
          ? `marked the ticket completed · action ${completion.actionDate}: ${completion.solution.slice(0, 120)} · fixed by ${completion.fixedByName} · cost RM ${completion.cost.toFixed(2)}`
          : 'marked the ticket completed';
        await this.change(fields, [line], 'issue.complete', [{ field: 'status', old: t.status, new: 'done' }, ...(completion ? [{ field: 'cost', old: null, new: completion.cost }] : [])]);
        Object.assign(t, { status: 'done', doneAt: nowIso(), doneBy: myLabel, ...folder,
          ...(completion ? { completion: { ...completion, completedAt: nowIso() }, billing: { status: 'pending' } } : {}) });
        this.confirmDone = false; this.doneForm = null;
        this.toTms(t);
        if (typeOf(t) === 'customer') this.hook(t.id, 'done');
        this.notify(t, { title: `${t.id} completed`, message: `${myLabel} marked "${t.title}" completed.` });
        // Accounting is told, so they charge the owner (Expenses & Reimbursements > Maintenance)
        // 9 Dec 2026: to people who can edit Expenses and have the property (Finance by default)
        if (completion) notifyGroup({ perm: 'expenses.edit', propertyId: t.propertyId || null, type: 'issue', refId: t.id, link: '/Finance/expenses?tab=maintenance',
          title: `${t.id} completed · cost RM ${completion.cost.toFixed(2)} · needs WB Charge`,
          message: `${t.unit || ''} ${t.property ? '(' + t.property + ')' : ''}: ${completion.solution.slice(0, 120)}. Fixed by ${completion.fixedByName}.` })
          .catch(e => console.error('Notification failed:', e));
      } catch (e) {
        this.doneError = friendlyError(e, 'complete the ticket');
      }
      this.busy = false;
    },
    // Reopen (Directors only, with a reason): back to In progress. The completion goes into completionHistory and the audit
    // line; the ticket leaves Accounting's Pending list. Refused while the owner is charged.
    async doReopen() {
      const t = this.ticket, r = this.reopen, reason = r.reason.trim();
      if (!reason) return r.error = 'Give a reason.';
      if (t.billing?.status === 'charged') return r.error = 'Remove the charge in Expenses first.';
      this.busy = true; r.error = '';
      try {
        const c = t.completion;
        const fields = { status: 'progress', reopenReason: reason, doneAt: deleteField(), doneBy: deleteField(), doneByUid: deleteField(),
          ...(c ? { completion: deleteField(), billing: deleteField(),
            completionHistory: arrayUnion({ ...c, completedAt: c.completedAt?.toDate ? isoOf(c.completedAt) : (c.completedAt || ''), reopenedAt: nowIso(), reopenedBy: myLabel, reopenReason: reason }) } : {}) };
        const line = `reopened the ticket · reason: "${reason}"` + (c ? ` · was completed on ${c.actionDate} by ${c.fixedByName}, cost RM ${Number(c.cost || 0).toFixed(2)}: ${String(c.solution || '').slice(0, 120)}` : '');
        await this.change(fields, [line], 'issue.reopen', [{ field: 'status', old: 'done', new: 'progress' }], reason);
        Object.assign(t, { status: 'progress', reopenReason: reason }); delete t.completion; delete t.billing; delete t.doneBy;
        this.reopen = null;
        this.toTms(t);
        this.notify(t, { title: `${t.id} reopened`, message: `${myLabel} reopened "${t.title}". Reason: ${reason}` });
      } catch (e) { r.error = friendlyError(e, 'reopen the ticket'); }
      this.busy = false;
    },

    // ----- People and Area (18 Nov 2026, Customer tickets) -----
    areaOptions() { return [{ value: '', label: 'Choose the area' }, ...AREAS.map(a => ({ value: a, label: a }))]; },
    areaValue(x) { return x.area === 'Other' ? x.areaOther.trim().slice(0, 60) : x.area; },
    // [{ uid, name }] for picked uids (names from the Maintenance list, or as saved on the ticket)
    peopleOf(uids) {
      const known = [...this.staffFor, ...(this.ticket?.assignees || [])];
      return uids.map(uid => { const p = known.find(x => x.uid === uid); return { uid, name: (p?.name || 'Staff').slice(0, 80) }; });
    },
    async loadStaff(propertyName) {
      const pid = this.propertyIdOf(String(propertyName || '').trim());
      this.staffFor = []; if (!pid) return;
      this.staffLoading = true;
      try { const list = await maintenanceStaff(pid); if (this.propertyIdOf(String(propertyName || '').trim()) === pid) this.staffFor = list; }
      catch (e) { console.error('Maintenance staff:', e); }
      this.staffLoading = false;
    },
    peopleNote(propertyName) {
      if (!String(propertyName || '').trim()) return 'Choose the property first.';
      return this.staffLoading ? 'Loading…' : 'No Maintenance staff have access to this property.';
    },
    tellPeople(t, uids, title, message) {
      const link = `/Operations/issues?id=${t.id}`;
      for (const uid of uids || []) if (uid !== me.user.uid)
        notifyUser({ recipientUid: uid, title, message, type: 'issue', refId: t.id, link }).catch(e => console.error('Notification failed:', e));
    },
    // 28 Dec 2026: the automation app sends the owner and Maintenance emails (Settings > Webhooks)
    hook(id, event) {
      callIssueWebhook({ id, event }).catch(e => { console.error('Issue webhook:', e); toast.warn('Ticket saved, but the webhook was not called. ' + e.message); });
    },
    // 10 Dec 2026 (Khairul): when people are put on a ticket, they are told it is theirs, the property's other Maintenance
    // staff get a "CC" notice, and one email goes To the people with Maintenance in CC (api/issue-mail.js).
    async assignNotices(t, added, assignees, where) {
      if (!added?.length) return;
      this.tellPeople(t, added, `${t.id} is yours: ${t.title}`, `${myLabel} put you on "${t.title}" (${where}).`);
      try {
        const taken = new Set(assignees.map(p => p.uid)), names = assignees.map(p => p.name).join(', ');
        const cc = (await maintenanceStaff(t.propertyId)).map(p => p.uid).filter(u => !taken.has(u));
        this.tellPeople(t, cc, `CC: ${t.id} is assigned to ${names}`, `"${t.title}" (${where}). For your information.`);
        const r = await fetch('/api/issue-mail', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: JSON.stringify({ id: t.id, added }) });
        if (!r.ok) toast.warn('Ticket saved, but the email was not sent. ' + ((await r.json().catch(() => ({}))).error || ''));
      } catch (e) { console.error('Ticket notices:', e); toast.warn('Ticket saved, but some notices were not sent.'); }
    },
    // The tag notice leaves Maintenance out when people were picked: they get the "yours" or "CC" message instead
    async otherTags(tags, picked) {
      if (!picked) return tags;
      const maint = await maintenanceRoleId().catch(() => null);
      return maint ? tags.filter(g => roleForTag(g) !== maint) : tags;
    },
    money(v) { return (Number(v) || 0).toFixed(2); },

    openDelete() {
      this.del = { reason: '', error: '' };
      this.$nextTick(() => this.$refs.dWhy?.focus());
    },
    // Directors only (rules too). Marked deleted, never removed: it leaves every list and dashboard count.
    async remove() {
      const t = this.ticket, d = this.del, reason = d.reason.trim();
      if (!reason) return d.error = 'Give a reason for deleting the ticket.';
      this.busy = true; d.error = '';
      try {
        await this.change({ status: 'deleted', deletedAt: serverTimestamp(), deletedBy: myLabel, deletedByUid: me.user.uid, deleteReason: reason },
          [`deleted the ticket · reason: "${reason}"`], 'issue.delete', [{ field: 'status', old: t.status, new: 'deleted' }], reason);
        this.del = null;
        // wait for the task system before leaving the ticket page, so a failure can be shown on the list
        const tmsError = await this.toTms({ ...t, status: 'deleted' });
        this.okMsg = `${t.id} deleted.` + (tmsError ? ` Its task system card was not removed (${tmsError}); it is removed when someone opens its board there.` : '');
        this.back();
      } catch (e) { d.error = friendlyError(e, 'delete the ticket'); }
      this.busy = false;
    },

    // Task system (TMS) Maintenance link, after every change: the TMS reads the ticket and makes or updates its card
    // (every ticket has one, on its property's board in the Maintenance workspace).
    // Best effort: the ticket is saved either way, and its next change tries again. Then the card's column name is kept on
    // the ticket for the status pill (rules Draft 0.47; only people who can change the ticket, and not once Completed).
    async toTms(t) {
      try {
        const r = await syncIssue(t.id);
        if (t.status === 'deleted') return '';
        // a new card: say where it went (In-house tickets have no property, so they go to the "Office" board)
        if (r.created) this.okMsg = `${this.okMsg ? this.okMsg + ' ' : ''}Task system card added to the board “${r.boardName}” (${r.column}).`;
        if (!r.taskId || !r.column || r.status !== t.status || !['open', 'progress'].includes(t.status)) return;
        if (!(isDirector || (t.tags || []).includes(myRole) || this.isPerson(t))) return;
        if (t.tmsStatus?.name === r.column && t.tmsStatus?.for === r.status) return;
        const tmsStatus = { name: r.column, for: r.status };
        await updateDoc(doc(db, 'issues', t.id), { tmsStatus });
        t.tmsStatus = tmsStatus;
        const row = this.tickets.find(x => x.id === t.id); if (row) row.tmsStatus = tmsStatus;
      } catch (e) {
        console.error('Task system sync failed:', e);
        if (t.status === 'deleted') return e.message;   // remove() shows it on the list
        this.error = `${t.id} is saved, but the task system was not updated: ${e.message}. It is tried again on the ticket's next change.`;
      }
      return '';
    },
    openEdit() {
      const t = this.ticket, other = t.area && !AREAS.includes(t.area);
      this.edit = { title: t.title, body: t.body || '', property: t.property || '', unit: t.unit || '', error: '', reportDate: t.reportDate || (t.raisedAt || '').slice(0, 10), deadline: t.deadline || '',
        area: other ? 'Other' : (t.area || ''), areaOther: other ? t.area : '', people: [...(t.assigneeUids || [])] };
      this.edit.start = this.editSnap(this.edit);   // 9 Dec 2026: to know whether anything was changed (closeEdit)
      // 9 Dec 2026 (Khairul): no box is picked on open, so the phone keyboard stays closed until you tap a field
      this.staffFor = [];
      Promise.all([this.units4raise(), this.loadBoards()]).then(() => { if (this.edit && typeOf(t) === 'customer') this.loadStaff(this.edit.property); });
    },
    // 9 Dec 2026 (Khairul): what the Edit ticket form holds, to compare with when it opened
    editSnap(e) { return JSON.stringify([e.title, e.body, e.property, e.unit, e.reportDate, e.deadline, e.area, e.areaOther, [...(e.people || [])].sort()]); },
    // Cancel, the backdrop and Esc: asks before throwing away changes
    async closeEdit() {
      const e = this.edit;
      if (!e || this.busy || e.asking) return;
      if (this.editSnap(e) !== e.start) {
        e.asking = true;
        const ok = await askConfirm({ title: 'Discard your changes?', message: `The changes you made to ${this.ticket?.id || 'this ticket'} will be lost.`, confirmText: 'Discard', danger: true });
        if (this.edit !== e) return;
        e.asking = false;
        if (!ok) return;
      }
      this.edit = null;
    },
    async saveEdit() {
      const e = this.edit, t = this.ticket, title = e.title.trim(), body = e.body.trim(), customer = typeOf(t) === 'customer';
      const property = customer ? e.property.trim().slice(0, 80) : (t.property || '');   // In-house: unchanged
      if (!title) return e.error = 'Give the ticket a title.';
      if (customer && !property) return e.error = 'Choose the property.';
      const code = customer ? String(e.unit || '').trim().toUpperCase().slice(0, 60) : '';
      if (customer && !code) return e.error = 'Choose the unit.';
      const unitRec = code ? this.units.find(u => u.unitCode.toUpperCase() === code) || null : null;
      if (unitRec && !this.unitIn(unitRec, property)) return e.error = `${unitRec.unitCode} is in ${this.unitProp(unitRec) || 'another property'}, not ${property}.`;
      if (!body) return e.error = 'Describe what happened.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.reportDate || '')) return e.error = 'Choose the date.';
      if (e.reportDate > myDay()) return e.error = 'The date cannot be in the future.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.deadline || '')) return e.error = 'Choose the deadline.';
      if (e.deadline < e.reportDate) return e.error = 'The deadline cannot be before the date.';
      const lines = [], changes = [];
      if (title !== t.title) { lines.push(`changed the title (was "${t.title.slice(0, 80)}")`); changes.push({ field: 'title', old: t.title, new: title }); }
      if (body !== (t.body || '')) { lines.push('changed the description'); changes.push({ field: 'body', old: null, new: null }); }
      const fields = { title, body };
      const was = t.reportDate || (t.raisedAt || '').slice(0, 10);
      if (e.deadline !== (t.deadline || '')) { fields.deadline = e.deadline; lines.push(`changed the deadline to ${e.deadline}${t.deadline ? ` (was ${t.deadline})` : ''}`); changes.push({ field: 'deadline', old: t.deadline || null, new: e.deadline }); }
      if (e.reportDate !== was) { fields.reportDate = e.reportDate; lines.push(`changed the date to ${e.reportDate}${was ? ` (was ${was})` : ''}`); changes.push({ field: 'reportDate', old: was || null, new: e.reportDate }); }
      if (property !== (t.property || '')) {
        const propertyId = this.propertyIdOf(property), state = propertyId ? await stateFor(propertyId) : '';
        Object.assign(fields, { property, propertyId, ...(state ? { state } : {}) });
        lines.push(`changed the property (was ${t.property || 'none'})`); changes.push({ field: 'property', old: t.property || null, new: property });
      }
      // 9 Dec 2026: the unit (its code, and the unit record when it is on the list)
      if (customer && code !== String(t.unit || '').toUpperCase()) {
        Object.assign(fields, { unit: unitRec?.unitCode || code, unitId: unitRec?.id || null });
        lines.push(`changed the unit to ${fields.unit}${t.unit ? ` (was ${t.unit})` : ''}`); changes.push({ field: 'unit', old: t.unit || null, new: fields.unit });
      }
      // 18 Nov 2026 (Customer): area and people (audit "tagged / removed <name>"; newly tagged people are told)
      let added = [];
      if (customer) {
        const area = this.areaValue(e);
        if (e.area === 'Other' && !area) return e.error = 'Type the area, or pick one from the list.';
        if (area !== (t.area || '')) { fields.area = area; lines.push(`changed the area to ${area || 'none'}${t.area ? ` (was ${t.area})` : ''}`); changes.push({ field: 'area', old: t.area || null, new: area || null }); }
        const before = t.assigneeUids || [], after = e.people;
        added = after.filter(u => !before.includes(u));
        const removed = before.filter(u => !after.includes(u));
        if (added.length || removed.length) {
          const people = this.peopleOf(after), nameOf = uid => (people.find(p => p.uid === uid) || (t.assignees || []).find(p => p.uid === uid))?.name || 'Staff';
          Object.assign(fields, { assigneeUids: people.map(p => p.uid), assignees: people });
          lines.push(...added.map(u => `tagged ${nameOf(u)}`), ...removed.map(u => `removed ${nameOf(u)}`));
          changes.push({ field: 'people', old: (t.assignees || []).map(p => p.name).join(', ') || null, new: people.map(p => p.name).join(', ') || null });
        }
      }
      if (!lines.length) return this.edit = null;
      // 9 Dec 2026 (Khairul): confirm first, listing what will change
      if (e.asking) return;
      e.asking = true;
      const ok = await askConfirm({ title: `Save changes to ${t.id}?`, lines: lines.map(l => l.charAt(0).toUpperCase() + l.slice(1)), confirmText: 'Save' });
      if (this.edit !== e) return;
      e.asking = false;
      if (!ok) return;
      this.busy = true; e.error = '';
      try {
        await this.change(fields, lines, 'issue.edit', changes);
        Object.assign(t, fields);
        this.edit = null; this.okMsg = `${t.id} saved.`;
        this.toTms(t);   // the card's title, description, property and assignees follow
        this.assignNotices(t, added, t.assignees || [], [t.property, t.unit].filter(Boolean).join(' · '));
      } catch (err) { e.error = friendlyError(err, 'save the ticket'); }
      this.busy = false;
    },

    // Notifications are best effort: a failed one is logged and never blocks or undoes the ticket action.
    // Only the tagged roles are told (the Director too only when tagged). 9 Dec 2026: one group notification for the tagged
    // roles, and on an On-site ticket only the people who have its property (Directors always; Branch Directors for their
    // branch). The person who raised the ticket gets their own, unless their role is tagged. You never see notifications you caused.
    async notify(t, { title, message, tags = t.tags, includeRaiser = true }) {
      const link = `/Operations/issues?id=${t.id}`;
      const roles = [...new Set(tags.map(roleForTag).filter(Boolean))];
      const raiserRole = roleForTag(t.raisedRole);
      const base = { title, message, type: 'issue', refId: t.id, link };
      const jobs = roles.length ? [notifyGroup({ ...base, roles, propertyId: t.propertyId || null })] : [];
      if (includeRaiser && t.raisedByUid && t.raisedByUid !== me.user.uid && !roles.includes(raiserRole))
        jobs.push(notifyUser({ ...base, recipientUid: t.raisedByUid }));
      (await Promise.allSettled(jobs)).forEach(r => { if (r.status === 'rejected') console.error('Notification failed:', r.reason); });
    },
  },
}
</script>

<style scoped>
    .modal .add-role { display: block !important; width: 100% !important; }
    .modal .add-role :deep(.op-btn) { width: 100% !important; min-height: 2.5rem; color: var(--text); }
    .add-role :deep(.op-val) { max-width: none; }
    .add-role :deep(.op-pop) { max-width: none; width: 100%; }
        .req-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; text-decoration: none; }
    .req-btn svg { width: 1.0625rem; height: 1.0625rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; color: var(--muted); }
    .req-n { min-width: 1.25rem; padding: 0 0.375rem; border-radius: 62.4375rem; background: var(--chip); color: var(--text); font-size: 0.75rem; font-weight: 700; line-height: 1.25rem; text-align: center; }
    .req-n.fresh { background: var(--accent); color: #fff; }
    .back-link { display: inline-block; margin-bottom: 0.5rem; font-size: 0.8125rem; font-weight: 600; color: var(--accent); text-decoration: none; }
    .back-link:hover { text-decoration: underline; }
    .kpis.k3 { grid-template-columns: repeat(3, minmax(0,1fr)); }
    /* Ticket type (6 Nov 2026): tabs with counts, a badge on every row, and the choice when raising */
    /* Type switch: three equal tabs; the white pill (thumb) slides under the picked one */
    .type-seg { --i: 0; position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); flex: none; width: 20rem; height: 2.5rem;
      padding: 0.1875rem; border-radius: 0.625rem; background: var(--chip); border: 1px solid var(--border); box-sizing: border-box; }
    .type-thumb { position: absolute; top: 0.1875rem; bottom: 0.1875rem; left: 0.1875rem; width: calc((100% - 0.375rem) / 3); border-radius: 0.4375rem;
      background: var(--surface); box-shadow: 0 1px 3px rgba(0,0,0,.12), 0 0 0 1px var(--border);
      transform: translateX(calc(var(--i) * 100%)); transition: transform .28s cubic-bezier(.4, 0, .2, 1); }
    .type-seg button { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 0.4375rem; min-width: 0;
      border: 0; background: none; padding: 0 0.5rem; border-radius: 0.4375rem; font: inherit; font-size: 0.8125rem; font-weight: 600;
      color: var(--muted); cursor: pointer; white-space: nowrap; transition: color .2s ease; }
    .type-seg button:hover { color: var(--text); }
    .type-seg button.on { color: var(--text); }
    .type-seg .n { min-width: 1.125rem; padding: 0 0.375rem; border-radius: 62.4375rem; font-size: 0.6875rem; line-height: 1.125rem; text-align: center;
      background: color-mix(in srgb, var(--muted) 18%, transparent); color: var(--text-2); transition: background .2s ease, color .2s ease; }
    /* The picked tab's count is the theme colour on every tab (selection, not type) */
    .type-seg button.on .n { background: var(--accent); color: #fff; }
    .type-seg button:active { transform: scale(.97); }
    /* List swap when the tab changes */
    .type-swap-enter-active { transition: opacity .2s ease, transform .2s ease; }
    .type-swap-leave-active { transition: opacity .12s ease, transform .12s ease; }
    .type-swap-enter-from { opacity: 0; transform: translateY(6px); }
    .type-swap-leave-to { opacity: 0; transform: translateY(-4px); }
    @media (prefers-reduced-motion: reduce) { .type-thumb, .type-swap-enter-active, .type-swap-leave-active { transition: none; } }
    /* Customer: solid pill in the text colour (dark in light mode, light in dark mode). In-house: soft grey chip. */
    .type-badge { display: inline-flex; align-items: center; gap: 0.3125rem; padding: 0.125rem 0.5625rem 0.125rem 0.4375rem; border-radius: 62.4375rem; font-size: 0.7188rem; font-weight: 700; white-space: nowrap; border: 1px solid transparent; }
    .type-badge svg { width: 0.75rem; height: 0.75rem; flex: none; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .type-badge.customer { color: var(--surface); background: var(--text); }
    .type-badge.inhouse { color: var(--text-2); background: var(--chip); border-color: var(--border); }
    .sub .type-badge { margin-right: 0.5rem; vertical-align: 1px; }
    .unit-fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .25s cubic-bezier(.4, 0, .2, 1), opacity .18s ease; }
    .unit-fold.open { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows .25s cubic-bezier(.4, 0, .2, 1), opacity .22s ease .05s; }
    .unit-inner { min-height: 0; overflow: hidden; }
    .unit-fold .unit-inner { transform: translateY(-4px); transition: transform .25s cubic-bezier(.4, 0, .2, 1); }
    /* Once open, let the unit list drop down past the box (it would be cut off while the fold clips) */
    .unit-fold.open .unit-inner { transform: none; animation: unit-unclip 0s .25s forwards; }
    @keyframes unit-unclip { to { overflow: visible; } }
    @media (prefers-reduced-motion: reduce) { .unit-fold, .unit-fold.open, .unit-fold .unit-inner { transition: none; } }
    .type-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    /* 19 Nov 2026: Date and Deadline side by side (stacked on a phone) */
    .date-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .date-pair > * { min-width: 0; }
    @media (max-width: 480px) { .date-pair { grid-template-columns: 1fr; } }
    .type-pick button { display: grid; gap: 0.125rem; text-align: left; padding: 0.625rem 0.75rem; border: 1px solid var(--border); border-radius: 0.625rem;
      background: var(--surface); font: inherit; color: var(--text); cursor: pointer; }
    .type-pick button small { color: var(--muted); font-size: 0.75rem; }
    .type-pick button.on { border-color: var(--accent); background: var(--accent-soft); }
    .type-pick button.on b { color: var(--accent); }
    .iss-tools { display: flex; gap: 0.625rem; flex-wrap: wrap; align-items: center; margin-bottom: 1rem; }
    .iss-tools .input.search { flex: 1 1 12rem; max-width: 18rem; height: 2.5rem; }
    .iss-tools .req-btn { height: 2.5rem; margin-left: auto; white-space: nowrap; }
    .team-chip { display: inline-flex; align-items: center; gap: 0.5rem; height: 2rem; padding: 0 0.625rem 0 0.75rem; border-radius: 62.4375rem; border: 1px solid var(--border);
      background: var(--accent-soft); color: var(--accent); font: inherit; font-size: 0.7812rem; font-weight: 600; cursor: pointer; }
    .team-chip span { font-size: 0.9375rem; line-height: 1; }
    .iss-tools :deep(.op-btn) { height: 2.5rem; }
    @media (max-width: 640px) { .type-seg { width: 100%; } .iss-tools .input.search { max-width: none; } .iss-tools .req-btn { width: 100%; margin-left: 0; } }
    @media (max-width: 480px) { .type-pick { grid-template-columns: 1fr; } }
    .last-up span { display: block; }
    .last-up small { display: block; color: var(--muted); font-size: 0.75rem; margin-top: 0.125rem; max-width: 10rem; overflow: hidden; text-overflow: ellipsis; }
    /* Status drop-down keeps one width whatever is picked, so the toolbar doesn't shift */
    .iss-tools .status-pick :deep(.op-btn) { min-width: 10.5rem; }
    .t-title { font-weight: 500; min-width: 12.5rem; }
    .table td.nw { white-space: nowrap; }
    .table td .tag { white-space: nowrap; }
    .tag-wrap { display: flex; flex-wrap: wrap; gap: 0.25rem; max-width: 14.375rem; }
    .tag-wrap .tag { margin: 0; }
    .tag-wrap .tag-more { background: var(--surface-2, #f1f1f4); color: var(--muted); cursor: default; }
    .table td .who { white-space: nowrap; }
    .kv .tag { color: var(--accent); }   /* the old page's <template> kept the first tag from matching .kv span:first-child */
    .post { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1rem 1rem 0.875rem; }
    .post.orig { border-color: var(--accent); }
    .post-head { display: flex; align-items: center; gap: 0.625rem; flex-wrap: wrap; margin-bottom: 0.5rem; font-size: 0.8125rem; }
    .post-head .when { color: var(--muted); font-size: 0.75rem; }
    .who { display: inline-flex; align-items: center; gap: 0.375rem; flex-wrap: wrap; }
    .audit-list b + .tag { margin: 0 0.125rem 0 0.375rem; }
    .post p { margin: 0; font-size: 0.8125rem; white-space: pre-wrap; overflow-wrap: anywhere; }
    .files { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.625rem; }
    /* Drag and drop on the comment box (17 Nov 2026) */
    .drop-hint { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 600; color: var(--accent); pointer-events: none; z-index: 1; }
    /* Posted files as cards (17 Nov 2026) */
    .previews.posted { margin-top: 0.625rem; }
    .previews.posted .pv { padding: 0; cursor: pointer; text-align: left; font: inherit; color: var(--text); }
    .previews.posted .pv:hover { border-color: var(--accent); }
    .previews.posted .pv-open { display: grid; place-items: center; height: 5rem; background: var(--bg, #f4f5f7); }
    .previews.posted .pv-open img { width: 100%; height: 5rem; object-fit: cover; display: block; }
    /* Comment previews (17 Nov 2026) */
    .previews { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
    .pv { position: relative; width: 7.5rem; border: 1px solid var(--border); border-radius: 0.5rem; background: var(--surface); overflow: hidden; display: flex; flex-direction: column; }
    .pv-open { border: 0; padding: 0; background: var(--bg, #f4f5f7); height: 5rem; display: grid; place-items: center; cursor: pointer; }
    .pv-open img, .pv-open video { width: 100%; height: 5rem; object-fit: cover; display: block; }
    .pv-ico { font-size: 1.625rem; color: var(--muted); display: grid; place-items: center; }
    .pv-name { font-size: 0.6875rem; padding: 0.25rem 0.375rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pv-x { position: absolute; top: 0.25rem; right: 0.25rem; width: 1.25rem; height: 1.25rem; border-radius: 50%; border: 0; background: rgba(0,0,0,.55); color: #fff; font-size: 0.8125rem; line-height: 1.25rem; padding: 0; cursor: pointer; }
    .file-chip { display: inline-flex; align-items: center; gap: 0.375rem; border: 1px solid var(--border); border-radius: 0.375rem; padding: 0.25rem 0.5rem; font-size: 0.75rem; background: var(--surface); }
    .file-chip button { border: 0; background: none; color: var(--muted); padding: 0 0 0 0.125rem; }
    .link-add { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.625rem; }
    .link-add .input { flex: 1 1 160px; min-width: 0; height: 2.125rem; }
    a.file-chip { color: var(--accent); text-decoration: none; overflow-wrap: anywhere; }
    a.file-chip:hover { text-decoration: underline; }
    .audit-list { display: grid; gap: 0.625rem; font-size: 0.75rem; }
    .audit-modal .audit-list { gap: 0; font-size: 0.875rem; line-height: 1.5; max-height: 55vh; overflow-y: auto; margin: 0.25rem -0.25rem 0; padding: 0 0.25rem; }
    .audit-modal .audit-list > div { padding: 0.75rem 0 0.75rem 0.875rem; border-left: 3px solid var(--accent-soft); margin-left: 0.25rem; position: relative; }
    .audit-modal .audit-list > div + div { border-top: 1px solid var(--border); border-top-left-radius: 0; }
    .audit-modal .audit-list .when { font-size: 0.75rem; font-weight: 600; margin-bottom: 0.25rem; }
    .audit-modal .audit-list .tag { font-size: 0.75rem; margin: 0 0.375rem; }
    .audit-list .when { color: var(--muted); font-size: 0.6875rem; }
    /* Edit tags: the tagged roles sit in a box like an input, as theme-coloured chips */
    .modal .tag-pick { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; min-height: 2.75rem; padding: 0.5rem 0.625rem; margin-bottom: 0.5rem;
      border: 1px solid var(--border); border-radius: 0.625rem; background: var(--surface); }
    .modal .tag-chip { display: inline-flex; align-items: center; gap: 0.375rem; padding: 0.25rem 0.375rem 0.25rem 0.75rem; border-radius: 62.4375rem;
      background: var(--accent-soft); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
      font-size: 0.7812rem; font-weight: 600; line-height: 1.2; }
    .modal .tag-chip button { display: inline-grid; place-items: center; width: 1.125rem; height: 1.125rem; padding: 0; border: 0; border-radius: 50%;
      background: transparent; color: inherit; font-size: 0.875rem; line-height: 1; cursor: pointer; transition: background .15s, color .15s; }
    .modal .tag-chip button:hover { background: var(--accent); color: #fff; }
    .modal .tag-chip.locked { padding-right: 0.75rem; }
    .locked { background: var(--chip); border-radius: 0.625rem; padding: 0.75rem 0.875rem; font-size: 0.75rem; color: var(--text-2); }
    /* 18 Nov 2026: completed-ticket comment note, People list, long completion text */
    .kv .ppl { display: flex; flex-wrap: wrap; gap: 0.375rem 0.625rem; justify-content: flex-end; }
    .kv .wrap { white-space: pre-wrap; overflow-wrap: anywhere; text-align: right; }
    .modal .field { margin-bottom: 0.75rem; }
    /* 24 Nov 2026: the three summary cards stay side by side on half screen; phones show them two per row (app.css) */
.ow-track { position: relative; flex: none; width: 2.625rem; height: 1.5rem; border-radius: 62.4375rem; background: var(--border); transition: background .2s ease; }
.ow-track i { position: absolute; top: 0.1875rem; left: 0.1875rem; width: 1.125rem; height: 1.125rem; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.3); transition: transform .2s ease; }
@media (prefers-reduced-motion: reduce) { .ow-track, .ow-track i { transition: none; } }
.kv .late { color: var(--danger, #c0392b); font-weight: 600; }
/* 9 Dec 2026 (Khairul): ticket page redesign B. Phones: overview card, then the conversation. From 1001px: conversation
   on the left, the card on the right (it stays in view while the conversation scrolls). */
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.muted { color: var(--muted); }
.tk { max-width: none; }
.tk-grid { display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr); grid-template-areas: "side" "convo"; }
.tk-side { grid-area: side; display: grid; gap: 1rem; align-content: start; }
.tk-convo { grid-area: convo; display: grid; gap: 0.75rem; align-content: start; }
@media (min-width: 1001px) {
  .tk-grid { grid-template-columns: minmax(0, 1fr) 22rem; grid-template-areas: "convo side"; align-items: start; }
  .tk-side { position: sticky; top: 1rem; }
}
.tk-card { padding: 1.125rem; display: grid; gap: 0.75rem; }
.tk-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem; }
.tk-pills .pill { margin: 0; }
.tk-due { margin-left: auto; font-size: 0.75rem; font-weight: 600; color: var(--amber, #A66300); }
.tk-due.late, .tk-facts .late { color: var(--danger, #c0392b); }
.tk-id { font-size: 0.75rem; font-weight: 600; color: var(--muted); margin-bottom: -0.5rem; }
.tk-title { margin: 0; font-family: var(--font-display, inherit); font-size: 1.375rem; line-height: 1.25; font-weight: 700; overflow-wrap: anywhere; }
.tk-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1rem; padding-top: 0.75rem; border-top: 1px solid var(--line); }
.tk-facts > div, .tk-ppl > div { display: grid; gap: 0.125rem; min-width: 0; align-content: start; }
.tk-facts .who { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.375rem; }
.tk-facts span, .tk-ppl > div > span:first-child { font-size: 0.6875rem; font-weight: 500; color: var(--muted); }
.tk-facts b { font-size: 0.875rem; font-weight: 600; overflow-wrap: anywhere; }
.tk-facts .who .tag { font-size: 0.6875rem; }
.tk-ppl { display: grid; gap: 0.625rem; padding-top: 0.75rem; border-top: 1px solid var(--line); }
.tk-ppl .ppl { display: flex; flex-wrap: wrap; gap: 0.375rem 0.625rem; align-items: center; font-size: 0.8125rem; }
.tk-ppl .tag { margin: 0; color: var(--accent); }
.tk-acts { display: flex; gap: 0.5rem; }
.tk-acts .btn { height: 2.875rem; font-size: 0.9375rem; font-weight: 600; }
.tk-next { flex: 1; justify-content: center; }
.tk-more { display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; padding: 0 0.875rem; }
.tk-acts .tk-more:only-child { flex: 1; }
.tk-more-t { font-size: 0.875rem; }
.tk-h2 { margin: 0; font-size: 0.9375rem; font-weight: 700; }
.tk-orig-label { font-size: 0.6875rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--accent); margin-bottom: 0.5rem; }
.tk-convo-head { margin-top: 0.5rem; }
.tk-owner { display: inline-flex; align-items: center; gap: 0.375rem; height: 1.875rem; padding: 0 0.75rem; border-radius: 62.4375rem; border: 1px solid color-mix(in srgb, var(--green) 30%, transparent);
  background: var(--green-soft); color: var(--green); font: inherit; font-size: 0.8125rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
.tk-owner.off { background: var(--chip); color: var(--text-2); border-color: var(--border); }
.tk-owner:hover:not(:disabled) { filter: brightness(.96); }
.tk-owner:disabled { cursor: default; opacity: 1; }
/* Comments in one card, split by lines (they were separate cards) */
.tk-thread { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.tk-thread .tk-reply { border: 0; border-radius: 0; background: none; padding: 0.875rem 1rem; }
.tk-thread .tk-reply + .tk-reply { border-top: 1px solid var(--line); }
.tk-thread .tk-reply .post-head { margin-bottom: 0.25rem; }
.tk-thread .tk-reply > :not(.post-head) { margin-left: 2.125rem; }
.tk-none { font-size: 0.8125rem; padding: 0.25rem; }
.tk-convo-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: 0.75rem; padding: 0 0.25rem; }
/* The comment box: first in the conversation (9 Dec 2026) */
.tk-composer { position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.5rem; }
.tk-composer.dropping { outline: 2px dashed var(--accent); outline-offset: -2px; background: var(--accent-soft); }
.tk-composer .previews { margin: 0 0 0.5rem; }
.tk-mentions { position: absolute; z-index: 20; top: calc(100% + 0.25rem); left: 0; right: 0; max-width: 28rem; max-height: 20rem; overflow-y: auto; padding: 0.375rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 0.75rem 1.75rem rgba(0,0,0,.12); }
.tk-mention { display: flex; align-items: center; gap: 0.625rem; width: 100%; min-height: 2.75rem; padding: 0.375rem 0.5rem; border: 0; border-radius: 0.5rem; background: none; color: var(--text); font: inherit; font-size: 0.875rem; text-align: left; cursor: pointer; }
.tk-mention.on, .tk-mention:hover { background: var(--accent-soft); }
.tk-mention-help { padding: 0.375rem 0.5rem 0.125rem; font-size: 0.75rem; color: var(--muted); }
.tk-at { font-weight: 600; color: var(--accent); background: var(--accent-soft); border-radius: 0.375rem; padding: 0 0.25rem; }
.tk-compose-row { display: flex; align-items: flex-end; gap: 0.5rem; }
.tk-compose-row textarea { flex: 1; min-height: 2.75rem; height: 2.75rem; max-height: 10rem; resize: none; padding: 0.625rem 0.75rem; line-height: 1.4; }
.tk-ico { flex: none; width: 2.75rem; height: 2.75rem; padding: 0; display: inline-flex; align-items: center; justify-content: center; }
.tk-ico.off { opacity: .5; pointer-events: none; }
.tk-pct { font-size: 0.6875rem; font-weight: 700; }
@media (max-width: 600px) {
  .tk-title { font-size: 1.25rem; }
}
/* The ⋯ menu */
.tk-menu-head { display: grid; gap: 0.125rem; margin-bottom: 0.5rem; }
.tk-menu-head h2 { margin: 0; font-size: 1rem; overflow-wrap: anywhere; }
.tk-menu-head .muted { font-size: 0.8125rem; }
.tk-menu-sec { margin: 0.75rem 0 0.125rem; font-size: 0.6875rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
.tk-menu-item { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 3rem; padding: 0 0.25rem; border: 0; border-bottom: 1px solid var(--line); background: none;
  font: inherit; font-size: 0.9375rem; color: var(--text); text-align: left; cursor: pointer; }
.tk-menu-item span:first-child { flex: 1; }
.tk-menu-item:hover:not(:disabled) { color: var(--accent); }
.tk-menu-item.danger { color: var(--danger, #c0392b); border-bottom: 0; }
.tk-menu-item:disabled { opacity: .55; cursor: default; }
.tk-menu-item .ow-track.on { background: var(--accent); }
.tk-menu-item .ow-track.on i { transform: translateX(1.125rem); }
/* Phones: this page's popups are bottom sheets (app.css makes popups full-screen pages) */
@media (max-width: 600px) {
  .modal-back { align-items: flex-end; }
  .modal-back > .modal { min-height: 0; max-height: 92vh; max-height: 92dvh; overflow-y: auto; border-radius: 1.25rem 1.25rem 0 0; padding-top: 1.75rem; position: relative; animation: tk-sheet .24s cubic-bezier(.2, .8, .2, 1); }
  .modal-back > .modal::before { content: ""; position: absolute; top: 0.5rem; left: 50%; width: 2.5rem; height: 0.25rem; margin-left: -1.25rem; border-radius: 0.125rem; background: var(--border); }
}
@keyframes tk-sheet { from { transform: translateY(100%); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) { .modal-back > .modal { animation: none; } }
</style>