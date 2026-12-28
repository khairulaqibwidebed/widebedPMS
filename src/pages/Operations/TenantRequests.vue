<template>
  <main class="content" :class="{ 'rd-page': id && req }">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <!-- ===== List ===== -->
    <template v-if="!id">
      <div class="page-head">
        <div>
          <router-link class="back-link" to="/Operations/issues">← Issues</router-link>
          <h1>Tenant Requests</h1>
          <div class="sub">Reports from the tenant portal. Check each one, talk to the tenant if needed, then make a ticket or decline it.</div>
        </div>
      </div>
      <div class="tools">
        <input class="input find" type="search" v-model="search" placeholder="Search request no., title, unit or tenant" aria-label="Search requests">
        <OptionPicker class="pick" v-model="status" :options="statusOptions" label="Status" />
        <OptionPicker class="pick" v-model="property" :options="propertyOptions" label="Property" searchable />
        <button type="button" class="btn" v-if="filtering" @click="clearFilters()">Clear filters</button>
      </div>
      <section v-for="g in groups" :key="g.title" class="rq-group">
        <h2 class="rq-head">{{ g.title }}<span>{{ g.rows.length }}</span></h2>
        <div class="rq-list">
          <button type="button" v-for="r in g.rows" :key="r.id" class="card rq" :class="[r.status, { unread: isNew(r) }]" @click="open(r.id)">
            <Avatar class="rq-av" uid="" :name="r.name" role="" :size="42" />
            <span class="rq-main">
              <span class="rq-line"><b class="rq-title">{{ r.title }}</b><span class="rq-new" v-if="isNew(r)">New message</span></span>
              <span class="rq-meta">{{ [r.name, r.unit, r.property, r.area].filter(Boolean).join(' · ') }}</span>
              <!-- One line on where it stands: the waiting message, the decline reason, or the ticket made -->
              <span class="rq-note" v-if="isNew(r)">“{{ r.chatLast.text || 'Open to read it' }}”</span>
              <span class="rq-note soft" v-else-if="r.status === 'declined' && r.declineReason">Reason: {{ r.declineReason }}</span>
              <span class="rq-note soft" v-else-if="r.status === 'accepted'">Ticket {{ r.issueId }}</span>
            </span>
            <span class="rq-side"><span class="pill" :class="pill(r).cls">{{ pill(r).label }}</span><span class="rq-when">{{ r.id }} · {{ day(r.reportDate) }}</span></span>
            <svg class="rq-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
          </button>
        </div>
      </section>
      <p class="muted" v-if="!loading && !shown.length">{{ rows.length ? 'No requests match.' : 'No tenant requests yet.' }}</p>
    </template>

    <!-- ===== One request ===== -->
    <template v-else>
      <div class="page-head rd-head">
        <div>
          <a class="back-link" href="#" @click.prevent="open('')">← All requests</a>
        </div>
      </div>
      <p v-if="!loading && !req" class="muted">This request was not found, or it is not on one of your properties.</p>
      <div class="side-grid" v-if="req">
        <!-- 7 Dec 2026: the chat has the whole left column; the report sits on the right above Details -->
        <div class="rd-left">
          <LiveChat class="rd-chat" :key="req.id" :source="chatSrc" title="Chat with the tenant" :hint="req.status === 'review' ? 'The tenant sees everything written here. It closes when you make the ticket or decline.' : ''"
            placeholder="Message the tenant" empty="No messages." photos :can-reply="req.status === 'review' && canWrite" :closed-text="req.status === 'review' ? 'You can read this chat. Replying needs Full access to Tenant Requests.' : 'This chat is closed.'" />
        </div>

        <div class="stack rd-right" style="gap:16px">
          <!-- 7 Dec 2026: Create ticket and Decline on top; the request title and report sit in Details (no page heading, so the chat gets the height) -->
          <div class="card acts" v-if="req.status === 'review' && canWrite">
            <button class="btn btn-primary" :disabled="busy" @click="openAccept()">Create ticket</button>
            <button class="btn" :disabled="busy" @click="decline = { reason: '', error: '' }">Decline</button>
          </div>
          <div class="card rd-details">
            <div class="card-head"><h2>Details</h2></div>
            <div class="rd-report">
              <h1 class="rd-title">{{ req.id + ' · ' + req.title }}</h1>
              <p class="wrap">{{ req.body }}</p>
              <div class="photos" v-if="(req.links || []).length">
                <button type="button" v-for="l in req.links" :key="l.url" class="ph" :title="'Open ' + l.name" @click="$refs.viewer.open({ name: l.name, url: l.url, kind: 'issues' })">
                  <img v-if="thumbs[l.url]" :src="thumbs[l.url]" :alt="l.name"><span v-else>{{ l.name }}</span>
                </button>
              </div>
            </div>
            <div class="kv"><span>Status</span><span><span class="pill" :class="pill(req).cls">{{ pill(req).label }}</span></span></div>
            <div class="kv"><span>Property</span><span>{{ req.property || '—' }}</span></div>
            <div class="kv"><span>Unit</span><span>{{ req.unit || '—' }}</span></div>
            <div class="kv"><span>Area</span><span>{{ req.area || '—' }}</span></div>
            <div class="kv"><span>Tenant</span><span>{{ req.name }}</span></div>
            <div class="kv"><span>Booking no.</span><span>{{ req.bookingNo || '—' }}</span></div>
            <div class="kv"><span>Phone</span><span>{{ req.phone || '—' }}</span></div>
            <div class="kv" v-if="req.status !== 'review'"><span>Answered by</span><span>{{ req.decidedByName || '—' }}</span></div>
            <div class="kv" v-if="req.status === 'declined'"><span>Reason</span><span class="wrap">{{ req.declineReason }}</span></div>
            <div class="kv" v-if="req.status === 'accepted'"><span>Ticket</span><span><router-link :to="{ path: '/Operations/issues', query: { id: req.issueId } }">{{ req.issueId }}</router-link></span></div>
            <template v-if="req.status === 'accepted' && !req.chatCopied && canWrite">
              <div class="notice error">The chat is not on the ticket yet.</div>
              <button class="btn" style="width:100%" :disabled="busy" @click="retryCopy()">Copy the chat to {{ req.issueId }}</button>
            </template>
          </div>
        </div>
      </div>
    </template>

    <!-- Create ticket -->
    <div class="modal-back" v-if="accept" @click.self="accept = null" v-esc="() => { accept = null }">
      <form class="modal" role="dialog" aria-label="Create ticket" style="max-width:520px" @submit.prevent="saveAccept()">
        <h2>Create ticket</h2>
        <p class="help" style="margin-top:0">{{ [req.property, req.unit].filter(Boolean).join(' · ') }}. The chat closes and is copied into the ticket's comments.</p>
        <div class="notice error" v-show="accept.error">{{ accept.error }}</div>
        <div class="field"><label class="req" for="aTitle">Title</label><input class="input" id="aTitle" v-model="accept.title" maxlength="200"></div>
        <div class="field"><label class="req" for="aBody">What happened</label><textarea class="input" id="aBody" style="height:96px" v-model="accept.body" maxlength="3000"></textarea></div>
        <div class="field"><label>Area</label><OptionPicker class="full-pick" v-model="accept.area" :options="areaOptions" label="Area" /></div>
        <FormField id="aDue" label="Deadline" type="date" v-model="accept.deadline" :min="req.reportDate" req />
        <div class="field"><label class="req">Operations person</label>
          <PeoplePicker v-model="accept.ops" :people="opsStaff" placeholder="Search Operations staff" :empty-text="staffNote" /></div>
        <div class="field"><label>Maintenance (you can skip this)</label>
          <PeoplePicker v-model="accept.maint" :people="maintStaff" placeholder="Search Maintenance staff" :empty-text="staffNote" /></div>
        <div class="modal-foot"><button type="button" class="btn" @click="accept = null">Cancel</button><button class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Create ticket' }}</button></div>
      </form>
    </div>

    <!-- Decline -->
    <div class="modal-back" v-if="decline" @click.self="decline = null" v-esc="() => { decline = null }">
      <form class="modal" role="dialog" aria-label="Decline request" style="max-width:440px" @submit.prevent="saveDecline()">
        <h2>{{ 'Decline ' + req.id + '?' }}</h2>
        <p class="help" style="margin-top:0">No ticket is made, the chat closes, and the tenant sees your reason.</p>
        <div class="notice error" v-show="decline.error">{{ decline.error }}</div>
        <div class="field"><label class="req" for="dWhy">Reason the tenant will see</label><input class="input" id="dWhy" v-model="decline.reason" maxlength="300" placeholder="e.g. This was fixed during today's visit"></div>
        <div class="modal-foot"><button type="button" class="btn" @click="decline = null">Cancel</button><button class="btn btn-danger" :disabled="busy">Decline</button></div>
      </form>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// Issues > Tenant requests (4 Dec 2026): lib/tenant-requests.js. The Tenant Requests tick (Base reads, Full acts).
// Directors every property, others their own.
import { callIssueWebhook } from '@/lib/issue-webhook.js';
import { collection, doc, query, where, limit } from 'firebase/firestore';
import { db, CUSTOM_ROLES, issueTagOf } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { can } from '@/lib/access.js';
import { scoped } from '@/lib/property-scope.js';
import { liveMixin } from '@/lib/use-live.js';
import { friendlyError } from '@/lib/finance-data.js';
import { AREAS, maintenanceStaff, roleStaff, myDay } from '@/lib/maintenance.js';
import { acceptRequest, copyChat, declineRequest } from '@/lib/tenant-requests.js';
import { requestSource } from '@/lib/chat-sources.js';
import { notifyUser } from '@/services/notificationService.js';
import { syncIssue } from '@/lib/tms.js';
import { fileBlob, driveId } from '@/lib/drive.js';
import { toast } from '@/lib/toast.js';
import LiveChat from '@/components/LiveChat.vue';
import FileViewer from '@/components/FileViewer.vue';
import Avatar from '@/components/Avatar.vue';
import FormField from '@/components/FormField.vue';
import OptionPicker from '@/components/OptionPicker.vue';
import PeoplePicker from '@/components/PeoplePicker.vue';

const me = useSession();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default {
  components: { Avatar, LiveChat, FileViewer, FormField, OptionPicker, PeoplePicker },
  mixins: [liveMixin],
  data() { return { loading: true, busy: false, error: '', search: '', status: 'all', property: '', parts: {}, req: null, thumbs: {}, accept: null, decline: null, opsStaff: [], maintStaff: [], staffLoading: false }; },
  computed: {
    canWrite() { return can(me, 'tenantRequests.edit'); },
    id() { return String(this.$route.query.id || ''); },
    rows() { return [...(this.parts.review || []), ...(this.parts.answered || [])]; },
    // One list (4 Dec 2026): unanswered messages first, then the rest in review, then answered; newest first in each
    shown() {
      const q = this.search.trim().toLowerCase(), rank = r => (this.isNew(r) ? 0 : r.status === 'review' ? 1 : 2);
      return this.rows.filter(r => (this.status === 'all' || (this.status === 'new' ? this.isNew(r) : r.status === this.status))
        && (!this.property || r.property === this.property)
        && (!q || [r.id, r.title, r.unit, r.property, r.name, r.issueId].some(v => (v || '').toLowerCase().includes(q))))
        .sort((a, b) => rank(a) - rank(b) || b.id.localeCompare(a.id));
    },
    groups() {
      return [{ title: 'Needs review', rows: this.shown.filter(r => r.status === 'review') }, { title: 'Answered', rows: this.shown.filter(r => r.status !== 'review') }].filter(g => g.rows.length);
    },
    statusOptions() { return [{ value: 'all', label: 'All statuses' }, { value: 'review', label: 'In review' }, { value: 'new', label: 'New message' }, { value: 'accepted', label: 'Ticket made' }, { value: 'declined', label: 'Declined' }]; },
    propertyOptions() { return [{ value: '', label: 'All properties' }, ...[...new Set(this.rows.map(r => r.property).filter(Boolean))].sort().map(p => ({ value: p, label: p }))]; },
    filtering() { return !!(this.search || this.property || this.status !== 'all'); },
    chatSrc() { return requestSource(this.req); },
    areaOptions() { return AREAS.map(a => ({ value: a, label: a })); },
    staffNote() { return this.staffLoading ? 'Loading…' : 'No one has access to this property.'; }
  },
  watch: { id() { this.start(); } },
  mounted() { this.start(); },
  methods: {
    day(d) { return d ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : ''; },
    pill(r) { return r.status === 'review' ? { label: 'In review', cls: 'amber' } : r.status === 'accepted' ? { label: 'Ticket made', cls: 'green' } : { label: 'Declined', cls: 'red' }; },
    open(id) { this.$router.push({ query: id ? { id } : {} }); },
    isNew(r) { return r.status === 'review' && r.chatLast?.from === 'tenant'; },
    clearFilters() { this.search = ''; this.status = 'all'; this.property = ''; },
    start() {
      this.loading = true; this.error = ''; this.accept = null; this.decline = null; this.req = null; this.parts = {};
      this.stopLive();
      const fail = e => { this.error = e.friendly || friendlyError(e, 'load the requests'); this.loading = false; };
      if (this.id) {
        this.live('one', doc(db, 'tenantRequests', this.id), r => { this.req = r; this.loading = false; this.loadThumbs(); }, { onError: fail });
        return;
      }
      // Both lists are watched and shown as one (two queries: the answered one has an `in`, so fewer properties per query)
      const col = collection(db, 'tenantRequests'), got = (key, rows) => { this.parts = { ...this.parts, [key]: rows }; this.loading = !(this.parts.review && this.parts.answered); };
      this.live('review', scoped(query(col, where('status', '==', 'review'), limit(200))), rows => got('review', rows), { onError: fail });
      this.live('answered', scoped(query(col, where('status', 'in', ['accepted', 'declined']), limit(200)), 'propertyId', { per: 15 }), rows => got('answered', rows), { onError: fail });
    },
    async loadThumbs() {
      for (const l of this.req?.links || []) {
        if (l.url in this.thumbs) continue;
        this.thumbs[l.url] = '';
        const f = driveId(l.url);
        if (f) fileBlob('issues', f, '', 600).then(u => { this.thumbs[l.url] = u; }).catch(() => {});
      }
    },
    async openAccept() {
      const r = this.req;
      this.accept = { title: r.title, body: r.body, area: r.area || '', deadline: '', ops: [], maint: [], error: '' };
      this.opsStaff = []; this.maintStaff = []; this.staffLoading = true;
      try {
        const [ops, maint] = await Promise.all([roleStaff('operations', r.propertyId), maintenanceStaff(r.propertyId)]);
        this.opsStaff = ops; this.maintStaff = maint;
        // The reviewer by default, when they are Operations on this property
        if (this.accept && ops.some(p => p.uid === me.user.uid)) this.accept.ops = [me.user.uid];
      } catch (e) { console.error('Staff list:', e); }
      this.staffLoading = false;
    },
    async saveAccept() {
      const a = this.accept, r = this.req;
      if (!a.title.trim()) return (a.error = 'Give the ticket a title.');
      if (!a.body.trim()) return (a.error = 'Describe what happened.');
      if (!a.deadline) return (a.error = 'Choose the deadline.');
      if (a.deadline < r.reportDate) return (a.error = 'The deadline cannot be before the date it was sent.');
      if (!a.ops.length) return (a.error = 'Pick the Operations person in charge.');
      const known = [...this.opsStaff, ...this.maintStaff];
      const assignees = [...new Set([...a.ops, ...a.maint])].map(uid => ({ uid, name: known.find(p => p.uid === uid)?.name || 'Staff' }));
      const maintRole = Object.values(CUSTOM_ROLES).find(x => x.active && (x.name || '').trim().toLowerCase() === 'maintenance')?.name;
      this.busy = true; a.error = '';
      let issueId = '';
      try {
        issueId = await acceptRequest(me, r, { title: a.title.trim(), body: a.body.trim(), area: a.area, deadline: a.deadline,
          tags: [issueTagOf('operations'), ...(maintRole ? [maintRole] : [])], assignees });
      } catch (e) { a.error = e.plain ? e.message : friendlyError(e, 'make the ticket'); this.busy = false; return; }
      this.accept = null;
      callIssueWebhook({ id: issueId, event: 'new' }).catch(e => { console.error('Issue webhook:', e); toast.warn('Ticket made, but the webhook was not called. ' + e.message); });
      try { await copyChat(me, r, issueId); toast(`${issueId} created.`); }
      catch (e) { console.error('Chat copy:', e); this.error = `${issueId} was created, but the chat was not copied. Use the button under Details to try again.`; }
      for (const p of assignees) if (p.uid !== me.user.uid)
        notifyUser({ recipientUid: p.uid, type: 'issue', refId: issueId, link: `/Operations/issues?id=${issueId}`, title: `You were tagged on ${issueId}`, message: `${me.name} made a ticket from a tenant request: "${a.title.trim()}".` })
          .catch(e => console.error('Notification failed:', e));
      syncIssue(issueId).catch(e => { console.error('Task system sync failed:', e); toast('The task system card will be made on the ticket\'s next change.'); });
      this.busy = false;
    },
    async retryCopy() {
      this.busy = true; this.error = '';
      try { await copyChat(me, this.req, this.req.issueId); toast('Chat copied to the ticket.'); }
      catch (e) { this.error = friendlyError(e, 'copy the chat'); }
      this.busy = false;
    },
    async saveDecline() {
      const d = this.decline;
      if (!d.reason.trim()) return (d.error = 'Give a reason.');
      this.busy = true; d.error = '';
      try { await declineRequest(me, this.req, d.reason.trim()); this.decline = null; toast('Request declined.'); }
      catch (e) { d.error = e.plain ? e.message : friendlyError(e, 'decline the request'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.tools { display: flex; flex-wrap: wrap; gap: 0.625rem; align-items: center; margin-bottom: 0.875rem; }
.tools .find { flex: 1 1 16rem; max-width: 26rem; }
.tools .pick { display: block; width: 14rem; }
.tools .pick :deep(.op-btn), .tools .pick :deep(.op-input) { width: 100%; min-height: 2.75rem; justify-content: space-between; }
.tools .pick :deep(.op-pop) { width: 100%; min-width: 100%; max-width: none; }
@media (max-width: 600px) { .tools .find, .tools .pick, .tools .btn { flex: 1 1 100%; width: 100%; max-width: none; } }
.rq-group { margin-top: 1.25rem; }
.rq-head { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.625rem; font-size: 0.875rem; font-weight: 700; color: var(--text-2); }
.rq-head span { min-width: 1.375rem; padding: 0 0.375rem; border-radius: 62.4375rem; background: var(--chip); font-size: 0.75rem; line-height: 1.375rem; text-align: center; }
.rq-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
.rq { position: relative; display: flex; align-items: center; gap: 0.875rem; width: 100%; margin: 0; padding: 0.875rem 1rem 0.875rem 1.125rem; overflow: hidden; font: inherit; color: var(--text); text-align: left; cursor: pointer; transition: border-color .15s ease; }
.rq:hover { border-color: var(--accent); }
.rq:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* A coral edge marks a message waiting for an answer */
.rq.unread::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 0.25rem; background: var(--accent); }
.rq.accepted .rq-av, .rq.declined .rq-av { opacity: .55; }
.rq-av { flex: none; }
.rq-main { flex: 1; min-width: 0; display: grid; gap: 0.1875rem; }
.rq-line { display: flex; align-items: center; flex-wrap: wrap; gap: 0.25rem 0.625rem; }
.rq-title { font-size: 0.9375rem; overflow-wrap: anywhere; }
.rq-new { font-size: 0.6875rem; font-weight: 700; padding: 0.0625rem 0.5rem; border-radius: 62.4375rem; background: var(--accent); color: #fff; }
.rq-meta, .rq-when { font-size: 0.8125rem; color: var(--muted); }
.rq-meta, .rq-note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rq-note { margin-top: 0.1875rem; font-size: 0.875rem; font-weight: 600; }
.rq-note.soft { font-weight: 400; color: var(--text-2); }
.rq-side { flex: none; display: grid; justify-items: end; gap: 0.375rem; }
.rq-go { flex: none; width: 1.125rem; height: 1.125rem; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
@media (max-width: 640px) {
  .rq { flex-wrap: wrap; align-items: flex-start; }
  .rq-main { flex-basis: calc(100% - 3.5rem); }
  .rq-side { flex: 1; display: flex; justify-content: space-between; align-items: center; padding-left: 3.5rem; }
  .rq-go { display: none; }
  .rq-meta, .rq-note { white-space: normal; }
}
.back-link { display: inline-block; margin-bottom: 0.5rem; font-size: 0.8125rem; font-weight: 600; color: var(--accent); text-decoration: none; }
.wrap { white-space: pre-wrap; overflow-wrap: anywhere; }
.acts { display: grid; gap: 0.5rem; margin-bottom: 0.75rem; }
.acts .btn { width: 100%; justify-content: center; }
.photos { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
.ph { width: 7.5rem; height: 7.5rem; padding: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 0.625rem; background: var(--hover); color: var(--muted); font: inherit; font-size: 0.75rem; cursor: zoom-in; }
.ph img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* One request (7 Dec 2026): smaller title; on wide screens the left column is one screen tall and only the chat scrolls */
.rd-head { margin-bottom: 0.75rem; }
.rd-head .back-link { margin-bottom: 0; }
.rd-title { margin: 0; font-size: 1.125rem; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.rd-report { margin-bottom: 0.75rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border); }
.rd-report .wrap { margin: 0.375rem 0 0; }
.card.acts { margin-bottom: 0; }
.rd-report .photos .ph { width: 5.5rem; height: 5.5rem; }
/* Two columns from 1001px (app.css .side-grid): chat one screen tall, only the messages scroll */
/* The page is exactly the space under the top bar (AppShell .main is one screen tall), so it never scrolls;
   the chat fills the left column and only its messages scroll. */
@media (min-width: 1001px) {
  main.content.rd-page { display: flex; flex-direction: column; min-height: 0; overflow: hidden; padding-bottom: clamp(20px, 2.2vw, 36px); }
  .rd-page .side-grid { flex: 1 1 auto; min-height: 0; align-items: stretch; grid-template-rows: minmax(0, 1fr); }
  .rd-left { display: flex; flex-direction: column; min-height: 0; }
  .rd-chat { flex: 1 1 auto; min-height: 0; }
  .rd-right { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; }
  .rd-right > .card { flex: none; }
  .rd-right > .rd-details { flex: 1 0 auto; }   /* stretches so its bottom lines up with the chat box */
  .rd-report { max-height: 30dvh; overflow-y: auto; }
}
/* One column: report and Details first, then the chat */
@media (max-width: 1000px) { .rd-right { order: -1; } }
</style>
