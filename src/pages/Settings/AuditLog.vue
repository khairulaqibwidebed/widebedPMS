<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <div class="page-head">
      <div>
        <h1>Audit Log</h1>
        <div class="sub">Every change made in the PMS: who, when, what changed and why. Directors only.</div>
      </div>
      <span class="chip">Read-only</span>
    </div>

    <div class="toolbar audit-tools">
      <input class="input" type="search" :placeholder="'Search who, unit…'" v-model="search" aria-label="Search">
      <OptionPicker v-model="area" :options="AREAS.map(a => ({ value: a.key, label: a.key === 'all' ? `All (${entries.length})` : `${a.label} (${countArea(a.key)})` }))" label="Area" />
    </div>

    <div class="notice error" v-if="error">{{ error }}</div>
    <!-- 3 Dec 2026 (Khairul): search only covers what is loaded; this loads older entries until it finds more -->
    <div class="older" v-if="filtering && (more || olderNote)">
      <button type="button" class="btn" v-if="more" @click="searchOlder()" :disabled="loading">{{ hunting ? `Searching… ${hunted} older checked` : 'Search older' }}</button>
      <span class="help" role="status">{{ olderNote || `Only the ${entries.length} loaded entries are searched${oldest ? `, back to ${oldest}` : ''}.` }}</span>
    </div>

    <section class="card">
      <div class="card-head"><h2>{{ `Changes · newest first` }}</h2><span class="help">{{ `${shown().length} of ${entries.length} loaded` }}</span></div>
      <Paged :items="shown()" keep-page @page="onPage" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table hover-rows">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Changes</th><th>Reason</th></tr></thead>
          <tbody>
            <template v-for="e in pageRows" :key="e.id">
              <tr class="m-row">
                <td class="when">{{ stamp(e.at) }}</td>
                <td class="who"><span>{{ e.userName || 'Unknown' }}</span><small>{{ ROLE_LABEL[e.role] || '' }}</small></td>
                <td>{{ actionText(e.action) }}</td>
                <td class="ent">{{ entityText(e) }}</td>
                <td>
                  <div class="chg">
                    <template v-for="(c, i) in (e.changes || []).slice(0, 6)" :key="i">
                      <span><b>{{ c.field }}</b>: <span>{{ changeText(e, c) }}</span></span>
                    </template>
                    <span class="muted" v-show="(e.changes || []).length > 6">{{ `+ ${(e.changes || []).length - 6} more` }}</span>
                    <span class="muted" v-show="!(e.changes || []).length">—</span>
                  </div>
                </td>
                <td class="reason">{{ e.reason || '—' }}</td>
                <!-- 3 Dec 2026: phone card -->
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-title">{{ actionText(e.action) }}</div>
                  <div class="mc-sub">{{ [e.userName || 'Unknown', ROLE_LABEL[e.role] || ''].filter(Boolean).join(' · ') }}</div>
                  <div class="mc-sub">{{ stamp(e.at) }}</div>
                  <div class="chg m-chg" v-if="(e.changes || []).length">
                    <span v-for="(c, i) in (e.changes || []).slice(0, 6)" :key="i"><b>{{ c.field }}</b>: <span>{{ changeText(e, c) }}</span></span>
                    <span class="muted" v-if="(e.changes || []).length > 6">{{ `+ ${(e.changes || []).length - 6} more` }}</span>
                  </div>
                  <div class="mc-sub" v-if="e.reason">{{ `Reason: ${e.reason}` }}</div>
                  <div class="ent" v-if="entityText(e)">{{ entityText(e) }}</div>
                </div></td>
              </tr>
            </template>
            <tr v-show="!loading && !shown().length"><td colspan="6" class="muted">{{ entries.length ? 'No entries match. Load more to search further back.' : 'No changes recorded yet.' }}</td></tr>
          </tbody>
        </table>
      </div>
      </Paged>
      <div class="card-foot">
        <span>Entries can't be edited or deleted. Personal details (IC, bank, phone, email, address) are never shown here, only that they changed.</span>
        <span class="muted" v-show="loading && entries.length">Loading more…</span>
        <button class="btn" v-show="more" @click="loadMore()" :disabled="loading">{{ loading ? 'Loading…' : 'Load older entries' }}</button>
      </div>
    </section>
  </main>
</template>

<script>
import { markRaw } from 'vue';
import { collection, query, orderBy, limit, startAfter, getDocs } from 'firebase/firestore';
import { db, ROLE_LABEL } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import OptionPicker from '@/components/OptionPicker.vue';

const HUNT_MAX = 1000;   // most older entries one press of Search older reads
const PAGE = 200;   // 3 Dec 2026 (Khairul): was 50, which only reached back a short while. Older entries: Load more
const AREAS = [{ key: 'all', label: 'All' }, { key: 'money', label: 'Expenses & Ctrip' }, { key: 'units', label: 'Units & rates' },
  { key: 'owners', label: 'Owners' }, { key: 'statements', label: 'Statements & month-end' }, { key: 'uploads', label: 'Uploads' }, { key: 'staff', label: 'Staff accounts' },
  { key: 'ops', label: 'Inquiries & issues' }, { key: 'hr', label: 'HR & Playbook' }];
const AREA_OF = { expense: 'money', ctrip: 'money', unit: 'units', unitTerms: 'units', rates: 'units', property: 'units', owner: 'owners',
  statement: 'statements', month: 'statements', ezee: 'uploads', financeStatement: 'uploads', staff: 'staff',
  offlineInquiry: 'ops', offlineBooking: 'ops', tenant: 'ops', issue: 'ops', sop: 'hr', complaint: 'hr', onboarding: 'hr', playbook: 'hr', brandLogo: 'hr', advance: 'hr', staffHR: 'staff', signature: 'hr', attendance: 'hr' };
const ACTIONS = {
  'expense.create': 'Added an expense line', 'expense.update': 'Edited an expense line', 'expense.remove': 'Removed an expense line',
  'ctrip.enter': 'Typed a Trip.com amount', 'unit.create': 'Added a unit', 'unit.update': 'Changed unit settings',
  'unitTerms.create': 'Changed unit fees or fixed rent', 'unitTerms.starter': 'Loaded starter unit settings', 'unitTerms.fromStatement': "Set up units from Accounting's statement",
  'rates.create': 'Changed fees & rates or OTA commissions', 'property.create': 'Added a property', 'property.update': 'Edited property details',
  'owner.create': 'Added an owner', 'owner.update': 'Edited an owner', 'owner.deactivate': 'Deactivated an owner', 'owner.reactivate': 'Turned an owner back on',
  'month.complete': 'Approved & completed a month', 'month.reopen': 'Reopened a month', 'statement.complete': 'Approved & completed a unit statement', 'statement.reopen': 'Reopened a unit statement', 'statement.send': 'Sent a unit statement to the Director', 'statement.pullback': 'Pulled a statement back from the Director', 'statement.return': 'Sent a statement back to Accounting', 'statement.override': 'Edited a statement (Director Override)',
  'ezee.upload': 'Uploaded an eZee report', 'financeStatement.import': "Imported Accounting's statement", 'staff.create': 'Invited staff', 'staff.update': 'Changed a staff account',
  'offlineInquiry.create': 'Logged an offline inquiry', 'offlineInquiry.assign': 'Assigned an offline inquiry', 'offlineInquiry.update': 'Updated an offline inquiry',
  'offlineInquiry.contact': "Edited a customer's details", 'offlineBooking.create': 'Created an offline booking', 'offlineBooking.ezee': 'Linked an eZee reservation',
  'tenant.update': "Edited a tenant's details", 'issue.create': 'Raised an issue', 'booking.restore': 'Restored a booking', 'booking.delete': 'Deleted a booking permanently', 'issueQuote.create': 'Added a quote to a ticket', 'issueQuote.update': 'Edited a ticket quote', 'issueQuote.approve': 'Approved a ticket quote', 'issueQuote.reject': 'Rejected a ticket quote', 'issueQuote.invoice': 'Added a ticket invoice to an owner statement', 'issueQuote.paid': 'Marked a ticket vendor paid', 'issue.comment': 'Commented on an issue', 'issue.progress': 'Moved an issue to In progress',
  'issue.tags': 'Changed an issue\'s tags', 'issue.type': 'Changed an issue\'s type (Customer or In-house)','issue.complete': 'Completed an issue', 'sop.update': 'Edited an SOP', 'sop.create': 'Made a new SOP', 'sop.delete': 'Deleted an SOP', 'sop.icon': "Changed an SOP's icon",'sop.docAdd': 'Added an SOP document', 'sop.docRemove': 'Removed an SOP document',
  'advance.create': 'Asked for a salary advance', 'advance.withdrawn': 'Withdrew a salary advance', 'advance.rejected': 'Rejected a salary advance', 'advance.approved': 'Approved a salary advance (form made)', 'advance.sent': 'Sent a salary advance form to staff', 'advance.paid': 'Marked a salary advance paid', 'advance.note': 'Added an HR note to a salary advance', 'advance.hrCreated': 'Made a salary advance form for a staff member', 'staffHR.update': 'Changed HR details (IC, join date, position or salary)', 'signature.update': 'Changed the signature on salary advance forms',
  'complaint.create': 'Sent a complaint', 'complaint.hrRead': 'Read a staff complaint (HR)', 'complaint.reply': 'Replied on a staff complaint', 'complaint.note': 'Added an HR note to a complaint', 'complaint.status': 'Changed a staff complaint status', 'complaint.read': 'Read a Director complaint', 'onboarding.tick': 'Ticked an onboarding step', 'playbook.update': 'Edited a Playbook page',
  'brandLogo.update': 'Changed a brand logo',
  'attendance.correct': 'Fixed a staff attendance record', 'attendance.add': 'Added a missing attendance record', 'attendance.settings': 'Changed the attendance office settings',
  'attendance.holiday': 'Added a public holiday', 'attendance.holidayRemove': 'Removed a public holiday'
};
// Personal data (PDPA): show that it changed, never the value.
const PII = /(^|\.)(ic|icPassport|passport|nric|email|phone|whatsapp|wechat|address|bank|bankName|bankAccount|accountNo|accountHolder|dob|dateOfBirth|fullName|name|contact)/i;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const val = v => v == null || v === '' ? '(blank)' : typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'object' ? (v.toDate ? v.toDate().toLocaleDateString('en-GB') : JSON.stringify(v).slice(0, 60)) : String(v).slice(0, 60);

export default {
  components: { OptionPicker },
  // 4 Dec 2026 (lib/drafts.js): search and area come back after a reload or update
  draft: { name: 'audit-log', keys: ['search', 'area'], when() { return !!this.search || this.area !== 'all'; }, quiet: true },
  data() {
    return { AREAS, ROLE_LABEL, entries: [], last: null, more: false, loading: true, error: '', search: '', area: 'all', hunting: false, hunted: 0, olderNote: '' };
  },
  computed: {
    filtering() { return !!this.search.trim() || this.area !== 'all'; },
    oldest() { const e = this.entries[this.entries.length - 1]; return e ? this.stamp(e.at) : ''; }
  },
  watch: { search() { this.olderNote = ''; }, area() { this.olderNote = ''; } },
  async mounted() { await this.loadMore(); },
  beforeUnmount() { this.gone = true; },
  methods: {
    // Reaching the last loaded page fetches the next batch by itself
    onPage({ page, last }) { if (page >= last && this.more && !this.loading) this.loadMore(); },
    async loadMore() {
      this.loading = true; this.error = '';
      try {
        const cons = [orderBy('at', 'desc'), ...(this.last ? [startAfter(this.last)] : []), limit(PAGE)];
        const snap = await getDocs(query(collection(db, 'auditLog'), ...cons));
        this.entries.push(...snap.docs.map(d => ({ id: d.id, ...d.data() })));
        // markRaw: the Firestore cursor must stay a plain snapshot, not a Vue proxy.
        this.last = snap.docs.length ? markRaw(snap.docs[snap.docs.length - 1]) : this.last;
        this.more = snap.docs.length === PAGE;
      } catch (e) { this.error = friendlyError(e, 'load the audit log'); }
      this.loading = false;
    },
    // Loads 200 older entries at a time until something new matches, the log ends, or HUNT_MAX have been read.
    // Stops if the search or area is changed while it runs.
    async searchOlder() {
      if (this.loading) return;
      const asked = `${this.search}|${this.area}`, before = this.shown().length, start = this.entries.length;
      this.hunting = true; this.hunted = 0; this.olderNote = '';
      while (this.more && !this.gone && this.hunted < HUNT_MAX && this.shown().length === before && `${this.search}|${this.area}` === asked) {
        await this.loadMore();
        if (this.error) break;
        this.hunted = this.entries.length - start;
      }
      this.hunting = false;
      if (this.error || `${this.search}|${this.area}` !== asked) return;
      const found = this.shown().length - before, back = this.oldest ? ` Searched back to ${this.oldest}.` : '';
      this.olderNote = (found ? `Found ${found} more in ${this.hunted} older entries.` : this.more ? `Nothing new in ${this.hunted} older entries. Press Search older to go further.` : 'Nothing new. The whole log has been searched.') + back;
    },
    areaOf(e) { const p = String(e.action || '').split('.')[0]; return AREA_OF[p] || (String(e.entity || '').startsWith('users/') ? 'staff' : 'other'); },
    countArea(k) { return this.entries.filter(e => this.areaOf(e) === k).length; },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.entries.filter(e => this.area === 'all' || this.areaOf(e) === this.area)
        .filter(e => !q || [e.userName, e.action, this.actionText(e.action), e.entity, e.reason, e.month, e.propertyId].some(x => String(x || '').toLowerCase().includes(q)));
    },
    stamp(ts) {
      if (!ts) return '';
      const d = ts.toDate ? ts.toDate() : new Date(ts);
      return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    },
    actionText(a) {
      if (ACTIONS[a]) return ACTIONS[a];
      const [area, verb] = String(a || 'change').split('.');
      return `${(verb || 'changed').replace(/([A-Z])/g, ' $1').toLowerCase()} · ${area.replace(/([A-Z])/g, ' $1').toLowerCase()}`.replace(/^./, c => c.toUpperCase());
    },
    entityText(e) {
      const parts = [e.entity || ''];
      if (e.month) parts.push(e.month);
      return parts.filter(Boolean).join(' · ');
    },
    changeText(e, c) {
      if (PII.test(c.field || '') || /\/private\//.test(e.entity || '')) return 'changed (personal detail, hidden)';
      if (c.old == null && c.new != null) return val(c.new);
      return `${val(c.old)} → ${val(c.new)}`;
    }
  }
};
</script>

<style scoped>
    .chg { display: grid; gap: 2px; font-size: 12px; }
    .chg span { color: var(--text-2); }
    .chg b { font-weight: 600; color: var(--text); }
    .when { white-space: nowrap; }
    .who { white-space: nowrap; }
    .who small { display: block; color: var(--muted); font-size: 11px; }
    .ent { font-size: 12px; color: var(--muted); overflow-wrap: anywhere; }
    .reason { font-size: 12px; color: var(--text-2); max-width: 220px; }
    .page-note { color: var(--muted); font-size: 12px; margin-top: 14px; }
    .table td { vertical-align: top; }
    /* 3 Dec 2026 (Khairul): phones: the search fills the row, the Area filter sits at the right edge */
    @media (max-width: 600px) { .audit-tools { flex-wrap: nowrap; } .audit-tools > .input { flex: 1 1 auto; min-width: 0; max-width: none; } .audit-tools > :last-child { flex: none; margin-left: auto; } }
    .older { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 12px; }
    .older .help { margin: 0; flex: 1 1 14rem; }
    @media (max-width: 600px) { .m-chg { overflow-wrap: anywhere; margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--line); } }
</style>
