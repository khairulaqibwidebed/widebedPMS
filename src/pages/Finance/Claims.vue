<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Staff Claims</h1><div class="sub">Staff claims. The Director approves, Finance checks, pays and attaches the proof of payment slip. Salary advances stay under HR.</div></div>
    </div>

    <div class="tabs" role="tablist" aria-label="Staff claims">
      <button type="button" role="tab" :aria-selected="String(tab === 'claims')" :class="{ on: tab === 'claims' }" @click="go('claims')">Claims</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'suppliers')" :class="{ on: tab === 'suppliers' }" @click="go('suppliers')">Suppliers</button>
    </div>
    <SupplierList v-if="tab === 'suppliers'" />
    <div class="notice error" v-if="groupsErr">{{ groupsErr }}</div>
    <!-- 19 Dec 2026: a payment group opens as its own page from its row in the Claims list -->
    <ClaimGroups :groups="groups" :claims="list" :open-id="openGroupId" :can-pay="canPay" @opened="openGroupId = ''" @open-claim="c => open(c)" @done="m => { okMsg = m; }" />

    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="loading-bar" v-show="loading"></div>

    <div class="toolbar" v-show="tab === 'claims'">
      <input class="input" type="search" placeholder="Search ref, staff or description" v-model="search" aria-label="Search claims">
      <OptionPicker v-model="fStatus" :options="statusOpts" label="Status" />
      <OptionPicker v-model="fType" :options="typeOpts" label="Claim type" />
      <OptionPicker v-model="fMonth" :options="monthOpts" label="Month spent" />
      <button class="btn" type="button" v-show="filtered" @click="clearFilters()">Clear</button>
      <!-- 1 Dec 2026: the Director's approval setting, as a switch at the right end of the search bar -->
      <div class="appr" v-if="isTop">
        <button type="button" class="toggle" :class="{ on: needDirector }" role="switch" :aria-checked="String(needDirector)" aria-labelledby="apprLbl" :disabled="busy" @click="setNeed(!needDirector)"></button>
        <div><b id="apprLbl">Director approval</b><span class="muted st"><span :class="{ off: !needDirector }">New claims wait for the Director</span><span :class="{ off: needDirector }">New claims go straight to Finance</span></span></div>
      </div>
    </div>

    <section class="card" v-show="tab === 'claims'">
      <div class="card-head"><h2>All claims</h2>
        <span class="help">{{ `Waiting for Director: ${count('submitted')} · New: ${count('checking')} · Pending: ${count('pending')} · Paid: ${count('paid')}` }}</span></div>
      <Paged :items="rows" v-slot="{ pageRows }">
        <!-- 18 Dec 2026: Select mode. Tick boxes only show after Select; a click on a row ticks it, Shift+click ticks the range -->
        <div class="selmode">
          <button class="btn" type="button" v-if="!selecting" @click="selecting = true">Select</button>
          <template v-else>
            <span class="selmode-hint muted">Click rows to tick them. Shift+click ticks a range.</span>
            <button class="btn" type="button" @click="pickPage(pageRows)">{{ pageAllOn(pageRows) ? 'Unselect page' : `Select page (${pageRows.filter(x => !x.isGroup).length})` }}</button>
            <button class="btn" type="button" @click="doneSelect()">Done</button>
          </template>
        </div>
        <div class="table-wrap">
          <table class="table" :class="{ selecting }">
            <thead><tr><th class="pick" aria-hidden="true"></th><th>Ref</th><th>Staff</th><th>Date spent</th><th>Date added</th><th>For</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <template v-for="c in pageRows" :key="c.id">
              <!-- 19 Dec 2026: a payment group is one row; click it to show the claims inside. Open = the group page. -->
              <template v-if="c.isGroup">
              <tr class="clickable m-row grp" :class="{ open: isOpenG(c) && !closingG[c.groupId], closing: closingG[c.groupId] }" @click="!selecting && toggleG(c)">
                <td class="pick"></td>
                <td class="gref"><button type="button" class="chev" :aria-expanded="String(isOpenG(c))" :aria-label="'Show the claims in ' + c.ref" @click.stop="toggleG(c)"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>{{ c.ref }}</td>
                <td>{{ c.name }}</td><td>{{ dmy(c.date) }}</td><td style="white-space:nowrap">{{ addedAt(c) }}</td>
                <td>{{ `${c.members.length} claims` }}<span class="muted" v-if="c.note"> · {{ c.note }}</span></td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="c.paid ? 'green' : 'amber'">{{ c.paid ? 'Paid' : 'Pending' }}</span></td>
                <td class="num"><button class="editlink open-btn" :tabindex="selecting ? -1 : 0" @click.stop="openGroup(c)">Open</button></td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><button type="button" class="chev" :aria-expanded="String(isOpenG(c))" :aria-label="'Show the claims in ' + c.ref" @click.stop="toggleG(c)"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span class="mc-title">{{ `${c.ref} · ${c.name}` }}</span><span class="mc-tags"><span class="pill" :class="c.paid ? 'green' : 'amber'">{{ c.paid ? 'Paid' : 'Pending' }}</span></span></div>
                  <div class="mc-sub">{{ `${c.members.length} claims` }}{{ c.note ? ' · ' + c.note : '' }}</div>
                  <div class="mc-line"><span>Amount</span><b>{{ rm(c.amount) }}</b></div>
                  <button class="btn btn-sm" type="button" style="margin-top:8px" @click.stop="openGroup(c)">Open group</button>
                </div></td>
              </tr>
              <tr class="clickable m-row sub" :class="{ out: closingG[c.groupId] }" v-for="(m, i) in (isOpenG(c) ? c.members : [])" :key="m.id" :style="{ '--i': i }" @click="!selecting && open(m)">
                <td class="pick"></td>
                <td>{{ m.ref }}</td><td>{{ m.name }}</td><td>{{ dmy(m.date) }}</td><td style="white-space:nowrap">{{ addedAt(m) }}</td><td>{{ typeLabel(m) }}</td>
                <td class="num">{{ rm(m.amount) }}</td>
                <td><span class="pill" v-if="m.status !== 'checking'" :class="st(m)[2]">{{ st(m)[0] }}</span></td>
                <td class="num"><button class="editlink open-btn" :tabindex="selecting ? -1 : 0" @click.stop="open(m)">Open</button></td>
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><span class="mc-title">{{ typeLabel(m) }}</span><span class="mc-tags"><span class="pill" v-if="m.status !== 'checking'" :class="st(m)[2]">{{ st(m)[0] }}</span></span></div>
                  <div class="mc-sub">{{ `${m.ref} · spent ${dmy(m.date)}` }}</div>
                  <div class="mc-line"><span>Amount</span><b>{{ rm(m.amount) }}</b></div>
                </div></td>
              </tr>
              </template>
              <tr v-else class="clickable m-row" :class="{ picked: selecting && isPicked(c) }" @click="rowClick(c, $event)">
                <td class="pick" :aria-hidden="!selecting"><div class="pk"><label><input type="checkbox" tabindex="-1" :aria-label="'Select ' + c.ref" :checked="isPicked(c)" readonly></label></div></td>
                <td>{{ c.ref }}</td><td>{{ c.name }}</td><td>{{ dmy(c.date) }}</td><td style="white-space:nowrap">{{ addedAt(c) }}</td><td>{{ typeLabel(c) }}</td>
                <td class="num">{{ rm(c.amount) }}</td>
                <td><span class="pill" :class="st(c)[2]">{{ st(c)[0] }}</span></td>
                <td class="num"><button class="editlink open-btn" :tabindex="selecting ? -1 : 0" @click.stop="open(c)">Open</button></td>
                <!-- 3 Dec 2026 (Khairul): phone card -->
                <td class="ct-m"><div class="mc-body">
                  <div class="mc-top"><label class="mc-pick"><input type="checkbox" tabindex="-1" :aria-label="'Select ' + c.ref" :checked="isPicked(c)" readonly></label><span class="mc-title">{{ c.name }}</span><span class="mc-tags"><span class="pill" :class="st(c)[2]">{{ st(c)[0] }}</span></span></div>
                  <div class="mc-sub">{{ `${c.ref} · ${typeLabel(c)} · spent ${dmy(c.date)} · added ${addedAt(c)}` }}</div>
                  <div class="mc-sub cl-m-desc" v-if="c.description">{{ c.description }}</div>
                  <div class="mc-line"><span>Amount</span><b>{{ rm(c.amount) }}</b></div>
                </div></td>
              </tr>
              </template>
              <SkeletonRows v-if="loading && !list.length" table :cols="10" />
              <tr v-show="!loading && !shown.length"><td :colspan="10" class="muted">{{ filtered ? 'No claims match the search or filters.' : 'Nothing here.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <LoadOlder v-if="hasOlder" :busy="olderBusy" :text="`Every open claim, plus the newest ${recentN}. Older closed ones are not in this list.`" :buttons="[{ key: 200, label: 'Load older closed' }]" @pick="loadOlder" />
      <!-- 18 Dec 2026: the ticked claims as one claim form, or their files in one zip -->
      <div class="bulk" v-if="pickedList.length">
        <div class="bulk-sum">
          <b>{{ `${pickedList.length} ${pickedList.length === 1 ? 'claim' : 'claims'} selected · ${rm(pickedTotal)}` }}</b>
          <span v-if="pickedDead">{{ `Includes ${pickedDead} rejected or withdrawn` }}</span>
          <span class="bulk-why" v-if="canPay && groupWhy">{{ groupWhy }}</span>
          <span v-if="zipNote" role="status">{{ zipNote }}</span>
        </div>
        <button class="btn" type="button" :disabled="!!zipping" @click="picked = []; zipNote = ''">Clear</button>
        <button class="btn" type="button" :disabled="!!zipping" @click="downloadAttachments()">{{ zipping || 'Download attachments' }}</button>
        <button class="btn" type="button" @click="sheetFor = pickedList">Claim form (Excel)</button>
        <button class="btn btn-primary" type="button" v-if="canPay" :disabled="!!groupWhy" :title="groupWhy" @click="grouping = true; groupNote = ''; groupErr = ''">Group selected</button>
      </div>
    </section>

    <!-- 18 Dec 2026: make a payment group from the ticked claims -->
    <div class="modal-back" v-if="grouping" @click.self="grouping = false" v-esc="() => { grouping = false }">
      <div class="modal" role="dialog" :aria-label="'Group ' + pickedList.length + ' claims'" style="max-width:460px">
        <h2>{{ `Group ${pickedList.length} claims` }}</h2>
        <div class="help">{{ `${pickedList[0]?.name || ''} · ${rm(pickedTotal)}. They are then downloaded and paid together as one group, with one payment slip.` }}</div>
        <div class="field"><label for="gNote">Note <span class="muted">(optional)</span></label><input class="input" id="gNote" maxlength="200" v-model="groupNote" placeholder="e.g. Dec petty cash" @keydown.enter.prevent="makeGroup()"></div>
        <div class="notice error" v-show="groupErr" style="margin:12px 0 0">{{ groupErr }}</div>
        <div class="modal-foot"><button class="btn" type="button" :disabled="busy" @click="grouping = false">Cancel</button>
          <button class="btn btn-primary" type="button" :disabled="busy" @click="makeGroup()">{{ busy ? 'Saving…' : 'Create group' }}</button></div>
      </div>
    </div>

    <div class="modal-back" v-if="sel" @click.self="sel = null" v-esc="() => { sel = null }">
      <div class="modal" role="dialog" aria-label="Claim" style="max-width:1040px;width:calc(100% - 32px)">
        <h2>{{ sel.ref }}</h2>
        <div class="notice info" v-if="sel.groupId && sel.status === 'checking'">This claim is in payment group {{ sel.groupRef }}. Pay it from the group, or take it out of the group to reject it. <button type="button" class="editlink" @click="openGroup(sel)">Open group</button></div>
        <div class="notice warn" v-if="canAct && own">This is your own claim. You can still act on it, but it will be on record that you approved or paid it yourself.</div>
        <div class="cols">
        <!-- Left column (14 Dec 2026, layout A): who and how much, where to pay, the pay form or proof, then the progress -->
        <div class="col">
        <ClaimSummary :claim="sel" :key="'s' + sel.id">
        <div class="box pay" v-if="canPay && sel.status === 'checking' && !sel.groupId">
          <h3>{{ `Pay ${rm(sel.amount)} to ${sel.name}` }}</h3>
          <div class="grid2">
            <div class="field"><label for="pDate" class="req">Payment date</label><DateInput id="pDate" v-model="pay.payDate" /></div>
            <div class="field"><label for="pMeth" class="req">Method</label>
              <select class="input" id="pMeth" v-model="pay.payMethod"><option value="" disabled>Pick one</option><option v-for="(l, k) in PAY_METHODS" :key="k" :value="k">{{ l }}</option></select></div>
          </div>
          <div class="field"><label for="pRef">Reference <span class="muted">(optional)</span></label><input class="input" id="pRef" maxlength="120" v-model="pay.payRef" placeholder="Bank reference or transaction no."></div>
          <div class="field"><label class="req">Proof of payment slip</label>
            <DriveFiles kind="claim-slips" :record-id="sel.id" :label="sel.ref" :key="'s' + sel.id" @loaded="(n, l) => pay.paySlipLink = n ? l : ''" /></div>
        </div>
        <div class="field" v-if="sel.status === 'paid'"><label>Proof of payment</label>
          <div class="help">{{ [`Paid on ${dmy(sel.payDate)}`, PAY_METHODS[sel.payMethod] || sel.payMethod, sel.payRef].filter(Boolean).join(' · ') }}</div>
          <div class="help" v-if="sel.groupRef">{{ `Paid with ${sel.groupRef}, one slip for the group.` }} <button type="button" class="editlink" @click="openGroup(sel)">Open group</button></div>
          <DriveFiles kind="claim-slips" :record-id="sel.groupId || sel.id" :label="sel.groupRef || sel.ref" readonly :key="'p' + sel.id" /></div>
        </ClaimSummary>
        </div>

        <!-- Right column: expenses or receipts -->
        <div class="col">
        <div class="field" v-if="sel.items"><label>Expenses</label><ClaimLines :claim="sel" :key="'l' + sel.id" /></div>
        <div class="field" v-else><label>Receipts</label><DriveFiles kind="claims" :record-id="sel.id" :label="sel.ref" readonly :key="'r' + sel.id" /></div>
        </div>
        </div>

        <div class="box" v-if="rejecting">
          <div class="field"><label for="rWhy" class="req">Reason</label><textarea class="input" id="rWhy" rows="3" maxlength="1000" v-model="reason" placeholder="The staff member sees this"></textarea></div>
        </div>

        <div class="notice error" v-show="actErr" style="margin:12px 0 0">{{ actErr }}</div>
        <div class="modal-foot">
          <button class="btn csd-open" type="button" @click="sheetFor = [sel]">Claim form (Excel)</button>
          <button class="btn" type="button" @click="sel = null">Close</button>
          <template v-if="canAct">
            <template v-if="rejecting">
              <button class="btn" type="button" :disabled="busy" @click="rejecting = false; reason = ''; actErr = ''">Cancel</button>
              <button class="btn btn-danger" type="button" :disabled="busy" @click="reject()">Confirm reject</button>
            </template>
            <template v-else>
              <button class="btn" type="button" :disabled="busy" @click="reject()">Reject</button>
              <button class="btn btn-primary" type="button" v-if="sel.status === 'submitted'" :disabled="busy" @click="approve()">Approve</button>
              <button class="btn btn-primary" type="button" v-if="sel.status === 'checking'" :disabled="busy" @click="doPay()">{{ busy ? 'Saving…' : 'Mark as paid' }}</button>
            </template>
          </template>
        </div>
      </div>
    </div>
    <ClaimSheetDialog v-if="sheetFor" :claims="sheetFor" @close="sheetFor = null" />
  </main>
</template>

<script>
// Claims, Finance side (30 Nov 2026). Directors approve at "Waiting for Director"; Finance (Claims Full) checks, pays and attaches the
// proof of payment slip at "To check and pay". Everyone with the Claims tick can read all claims. Data shape and flow: lib/claims.js.
import { watchAllClaims, approveClaim, rejectClaim, payClaim, getClaimSettings, saveClaimSettings, claimTypes, claimMonths, typeLabel, markSeen, statusOf, statusKey, addedAt, TYPES, STATUS, PAY_METHODS, todayIso } from '@/lib/claims.js';
import DriveFiles from '@/components/DriveFiles.vue';
import ClaimLines from '@/components/claims/ClaimLines.vue';
import ClaimSummary from '@/components/claims/ClaimSummary.vue';
import ClaimSheetDialog from '@/components/claims/ClaimSheetDialog.vue';
import SupplierList from '@/components/claims/SupplierList.vue';
import ClaimGroups from '@/components/claims/ClaimGroups.vue';
import { createGroup, groupBlock, watchGroups } from '@/lib/claim-groups.js';
import { zipClaimFiles } from '@/lib/claim-attachments.js';
import { downloadBytes } from '@/lib/agreements/bytes.js';
import OptionPicker from '@/components/OptionPicker.vue';
import { can } from '@/lib/access.js';
import { friendlyError } from '@/lib/finance-data.js';
import { rm, dmy } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import { askConfirm } from '@/lib/confirm.js';
import { liveMixin } from '@/lib/use-live.js';
import DateInput from '@/components/DateInput.vue';
import { doc } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import LoadOlder from '@/components/LoadOlder.vue';

const me = useSession();
const blankPay = () => ({ payDate: todayIso(), payMethod: '', payRef: '', paySlipLink: '' });

export default {
  components: { LoadOlder, SupplierList, ClaimGroups, ClaimLines, ClaimSummary, ClaimSheetDialog, DateInput, DriveFiles, OptionPicker },
  mixins: [liveMixin],
  // 4 Dec 2026 (lib/drafts.js): after a reload or update the search, filters and the open claim come back, with a half-filled
  // pay or reject form. If the claim moved on since (paid, rejected, edited), the draft is dropped with a warning.
  draft: {
    name: 'finance-claims', label: 'the claim you had open',
    when() { return !!this.sel || this.filtered; },
    save() { return { selId: this.sel?.id || '', pay: this.pay, rejecting: this.rejecting, reason: this.reason, search: this.search, fStatus: this.fStatus, fType: this.fType, fMonth: this.fMonth }; },
    stamp(d) {   // only matters with a pay or reject form typed; a claim just being looked at opens as it is now
      const typed = x => !!(x.pay?.payMethod || x.pay?.payRef || x.rejecting || x.reason);
      if (!typed(d || { pay: this.pay, rejecting: this.rejecting, reason: this.reason }) || !(d ? d.selId : this.sel)) return '';
      const id = d ? d.selId : this.sel?.id, c = id && this.list.find(x => x.id === id);
      return id ? (c ? `${c.id}:${c.status}:${c.updatedAt?.toMillis?.() || ''}` : 'gone') : '';
    },
    quiet(d) { return !(d.pay?.payMethod || d.pay?.payRef || d.rejecting || d.reason); },
    ready() { return !this.loading; },
    sending() { return this.busy; },
    restore(d) {
      Object.assign(this, { search: d.search || '', fStatus: d.fStatus || 'all', fType: d.fType || 'all', fMonth: d.fMonth || 'all' });
      const c = d.selId && this.list.find(x => x.id === d.selId);
      if (!c) return;
      this.open(c);
      this.pay = { ...blankPay(), ...(d.pay || {}) }; this.rejecting = !!d.rejecting; this.reason = d.reason || '';
    },
    discard() { this.sel = null; this.pay = blankPay(); this.rejecting = false; this.reason = ''; }
  },
  data() {
    const isDir = can(me, 'claimApprove.view');   // Directors, or ticked
    return { TYPES, PAY_METHODS, list: [], loading: true, loadErr: '', okMsg: '', sel: null, sheetFor: null, groups: [], groupsErr: '', openGroupId: '', openG: {}, closingG: {}, grouping: false, groupNote: '', groupErr: '', picked: [], selecting: false, lastPicked: '', zipping: '', zipNote: '', actErr: '', busy: false,
      isDir, isTop: me.role === 'director', canPay: can(me, 'claims.edit'), needDirector: true, pay: blankPay(), rejecting: false, reason: '',
      recentN: 100, hasOlder: false, olderBusy: false, baseList: [], extra: {}, search: '', fStatus: 'all', fType: 'all', fMonth: 'all', tab: this.$route.query.tab === 'suppliers' ? 'suppliers' : 'claims' };
  },
  // The tab is kept in the address (?tab=suppliers) so a refresh lands on it
  watch: { '$route.query.tab'(t) { if (this.$route.path === '/Finance/claims') this.tab = t === 'suppliers' ? 'suppliers' : 'claims'; } },
  computed: {
    // One list (1 Dec 2026, was four tabs). Claims that need action come first: Director's, then Finance's, then the rest in their saved order.
    // 1 Dec 2026: search (ref, staff, description) and filters by status, type and month spent.
    shown() {
      const q = this.search.trim().toLowerCase(), rank = s => ({ submitted: 0, checking: 1 }[s] ?? 2);
      return this.list.filter(c => (this.fStatus === 'all' || statusKey(c) === this.fStatus) && (this.fType === 'all' || claimTypes(c).includes(this.fType))
          && (this.fMonth === 'all' || claimMonths(c).includes(this.fMonth))
          // A number only ("2", "0002") searches the ref; descriptions often hold numbers too and gave false matches
          && (!q || (/^\d+$/.test(q) ? String(c.ref || '').toLowerCase().includes(q)
            : [c.ref, c.groupRef, c.name, c.description, ...claimTypes(c).map(t => TYPES[t]), ...(c.items || []).flatMap(x => [x.supplier, x.invoiceNo, x.unit])].some(v => String(v || '').toLowerCase().includes(q)))))
        .sort((a, b) => rank(a.status) - rank(b.status));
    },
    // Ticks stay when the page or a filter changes
    pickedList() { const ids = new Set(this.picked); return this.list.filter(c => ids.has(c.id)); },
    pickedTotal() { return this.pickedList.reduce((t, c) => t + (Number(c.amount) || 0), 0); },
    // 19 Dec 2026 (Khairul): what the list shows. A claim in a payment group has no row of its own; the group is one row (the first place
    // one of its claims would have been), with every claim of the group inside it. Pages count a group as one row.
    rows() {
      const out = [], seen = new Map();
      for (const c of this.shown) {
        if (!c.groupId) { out.push(c); continue; }
        if (seen.has(c.groupId)) continue;
        const members = this.list.filter(x => x.groupId === c.groupId).sort((a, b) => String(a.ref).localeCompare(String(b.ref))), doc = this.groups.find(x => x.id === c.groupId);
        const latest = [...members].sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))[0];
        const r = { isGroup: true, id: 'g:' + c.groupId, groupId: c.groupId, ref: c.groupRef, name: c.name, members, note: doc?.note || '',
          amount: members.reduce((t, x) => t + (Number(x.amount) || 0), 0), paid: members.every(x => x.status === 'paid'),
          date: members.map(x => x.date).sort().pop(), createdAt: doc?.createdAt || latest?.createdAt };
        seen.set(c.groupId, r); out.push(r);
      }
      return out;
    },
    // Why the ticked claims can't be grouped now, '' when they can
    groupWhy() { return this.selecting && this.pickedList.length ? groupBlock(this.pickedList) : ''; },
    pickedDead() { return this.pickedList.filter(c => c.status === 'rejected' || c.status === 'withdrawn').length; },
    filtered() { return !!this.search.trim() || this.fStatus !== 'all' || this.fType !== 'all' || this.fMonth !== 'all'; },
    statusOpts() { return [{ value: 'all', label: 'All statuses' }, ...[['submitted', 'Waiting for Director'], ['checking', 'New'], ['pending', 'Pending'], ['paid', 'Paid'], ['rejected', 'Rejected'], ['withdrawn', 'Withdrawn']].map(([value, label]) => ({ value, label }))]; },
    typeOpts() { return [{ value: 'all', label: 'All types' }, ...Object.entries(TYPES).map(([k, l]) => ({ value: k, label: l }))]; },
    // Months that have claims, newest first, e.g. "Dec 2026"
    monthOpts() {
      const ms = [...new Set(this.list.flatMap(claimMonths).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
      return [{ value: 'all', label: 'All months' }, ...ms.map(m => ({ value: m, label: new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) }))];
    },
    // Directors act at "Waiting for Director"; Finance at "To check and pay". Reject: the Director at the first step, Finance at the second.
    canAct() { const s = this.sel?.status; return (s === 'submitted' && this.isDir) || (s === 'checking' && this.canPay && !this.sel.groupId); },
    // 1 Dec 2026: acting on your own claim is allowed (a sole Director must be able to), but warned and confirmed.
    own() { return !!this.sel && this.sel.uid === me.user?.uid; }
  },
  mounted() {
    getClaimSettings().then(s => { this.needDirector = s.directorApproval; }).catch(() => {});
    this.liveUse('groups', watchGroups(rows => { this.groups = rows; this.groupsErr = ''; this.mergeClaims(); }, e => { console.warn('Payment groups did not load:', e); this.groupsErr = e.friendly || friendlyError(e, 'load the payment groups'); }));
    this.watchList();
  },
  methods: {
    watchList() {
      this.liveUse('all', watchAllClaims((rows, hasOlder) => {
        this.baseList = rows; this.hasOlder = hasOlder; this.olderBusy = false; this.loading = false;
        this.mergeClaims();
      }, e => { this.loadErr = e.friendly || friendlyError(e, 'load the claims'); this.loading = false; this.olderBusy = false; }, this.recentN));
    },
    loadOlder(more) { this.recentN += Number(more); this.olderBusy = true; this.stopLive('all'); this.watchList(); },
    // The loaded claims, plus any older one that is needed: the rest of a payment group, or the one a notification opens
    mergeClaims() {
      if (this.loading) return;
      const have = new Set(this.baseList.map(c => c.id)), want = new Set();
      for (const g of this.groups) if (g.claimIds.some(id => have.has(id))) g.claimIds.forEach(id => want.add(id));
      if (this.$route.query.id) want.add(this.$route.query.id);
      for (const id of want) if (!have.has(id) && !this.liveStops['one_' + id])
        this.live('one_' + id, doc(db, 'claims', id), c => { if (c) this.extra[id] = c; else delete this.extra[id]; this.mergeClaims(); });
      const rows = [...this.baseList, ...Object.values(this.extra).filter(c => !have.has(c.id))];
      this.list = rows;
      if (this.sel) this.sel = rows.find(r => r.id === this.sel.id) || null;
      const id = this.$route.query.id;
      if (id && !this.sel && this.opened !== id) { const c = rows.find(r => r.id === id); if (c) { this.opened = id; this.open(c); } }
    },
    rm, dmy, typeLabel, addedAt,
    go(t) { this.tab = t; this.$router.replace({ query: t === 'suppliers' ? { tab: t } : {} }); },
    count(s) { return this.list.filter(c => statusKey(c) === s).length; },
    clearFilters() { this.search = ''; this.fStatus = 'all'; this.fType = 'all'; this.fMonth = 'all'; },
    st(c) { return statusOf(c); },
    isPicked(c) { return this.picked.includes(c.id); },
    // 18 Dec 2026: Select mode. A row click ticks or unticks (Shift+click: every row between the last click and this one, in the
    // order shown). Select page ticks only the rows on this page. Done leaves the mode and clears the ticks.
    rowClick(c, e) {
      if (!this.selecting) return this.open(c);
      const ids = this.rows.filter(x => !x.isGroup).map(x => x.id), a = ids.indexOf(this.lastPicked), b = ids.indexOf(c.id);
      if (e.shiftKey && a >= 0 && b >= 0) {
        const range = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
        this.picked = [...new Set([...this.picked, ...range])];
      } else this.picked = this.isPicked(c) ? this.picked.filter(id => id !== c.id) : [...this.picked, c.id];
      this.lastPicked = c.id;
    },
    pageAllOn(rows) { rows = rows.filter(x => !x.isGroup); return !!rows.length && rows.every(c => this.isPicked(c)); },
    pickPage(rows) {
      rows = rows.filter(x => !x.isGroup);
      const ids = rows.map(c => c.id);
      this.picked = this.pageAllOn(rows) ? this.picked.filter(id => !ids.includes(id)) : [...new Set([...this.picked, ...ids])];
    },
    doneSelect() { this.selecting = false; this.picked = []; this.lastPicked = ''; this.zipNote = ''; },
    // 18 Dec 2026: the ticked claims become one payment group (then Select mode ends and the group opens on the Groups tab)
    async makeGroup() {
      this.busy = true; this.groupErr = '';
      try {
        const r = await createGroup(me, this.pickedList, this.groupNote);
        this.grouping = false; this.doneSelect(); this.okMsg = `${r.no} made.`;
        this.openGroupId = r.id;
      } catch (e) { this.groupErr = e.code ? friendlyError(e, 'make the group') : e.message; }
      this.busy = false;
    },
    openGroup(c) { this.sel = null; this.openGroupId = c.groupId; },
    isOpenG(c) { return !!this.openG[c.groupId]; },
    // Opening shows the claims at once (they slide in); closing lets them slide out first, then removes them
    toggleG(c) {
      const id = c.groupId;
      if (this.closingG[id]) return;
      if (!this.openG[id]) { this.openG = { ...this.openG, [id]: true }; return; }
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.openG = { ...this.openG, [id]: false }; return; }
      this.closingG = { ...this.closingG, [id]: true };
      setTimeout(() => { this.openG = { ...this.openG, [id]: false }; this.closingG = { ...this.closingG, [id]: false }; }, 170);
    },
    async downloadAttachments() {
      this.zipping = 'Finding files…'; this.zipNote = '';
      try {
        const r = await zipClaimFiles(this.pickedList, (n, of) => { this.zipping = `Downloading ${n} of ${of}…`; });
        if (r.zip) downloadBytes(r.zip, `Claim attachments ${todayIso()}.zip`, 'application/zip');
        this.zipNote = r.failed.length ? `${r.failed.length} could not be downloaded${r.zip ? ', listed in the zip' : ''}: ${r.failed[0]}`
          : r.zip ? `${r.count} files downloaded.` : 'These claims have no files.';
      } catch (e) { this.zipNote = `The zip could not be made: ${e.message || e}`; }
      this.zipping = '';
    },
    open(c) {
      // 18 Dec 2026: Finance's first look turns New into Pending (best effort; a Director just looking does not count)
      if (this.canPay && c.status === 'checking' && !c.financeSeenAt) markSeen(me, c).catch(e => console.warn('Could not mark the claim as seen:', e));
      this.sel = c; this.actErr = ''; this.pay = blankPay(); this.rejecting = false; this.reason = ''; },
    async run(fn, done) {
      this.busy = true; this.actErr = '';
      try { await fn(); this.okMsg = done; this.sel = null; }
      catch (e) { this.actErr = e.code ? friendlyError(e, 'save it') : e.message; }
      this.busy = false;
    },
    async approve() {
      const c = this.sel;
      if (this.own && !await askConfirm({ title: 'Approve your own claim?', message: `${c.ref} (${rm(c.amount)}) is your own claim. It will be on record that you approved it yourself.`, confirmText: 'Approve' })) return;
      return this.run(() => approveClaim(me, c), `${c.ref} approved and sent to Finance.`);
    },
    async reject() {
      if (!this.rejecting) { this.rejecting = true; return; }
      const c = this.sel;
      await this.run(() => rejectClaim(me, c, this.reason), `${c.ref} rejected.`);
    },
    async doPay() {
      const c = this.sel, p = this.pay;
      // Ask only once the form is complete; otherwise payClaim's own message says what is missing.
      if (p.payDate && p.payMethod && p.paySlipLink) {
        const msg = `Pay ${rm(c.amount)} to ${c.name} by ${PAY_METHODS[p.payMethod]} on ${dmy(p.payDate)}. This can't be undone.` + (this.own ? ' This is your own claim.' : '');
        if (!await askConfirm({ title: `Mark ${c.ref} as paid?`, message: msg, confirmText: 'Mark as paid' })) return;
      }
      return this.run(() => payClaim(me, c, p), `${c.ref} marked as paid.`);
    },
    async setNeed(on) {
      this.busy = true;
      try { await saveClaimSettings(me, { directorApproval: on }); this.needDirector = on; this.okMsg = on ? 'New claims now wait for the Director.' : 'New claims now go straight to Finance.'; }
      catch (e) { this.loadErr = friendlyError(e, 'save the setting'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
/* 18 Dec 2026: the tick column is always there at zero width; Select opens it, so the rows slide to the right */
.table th.pick, .table td.pick { width: 0; padding-left: 0; padding-right: 0; }
/* The tick cell must fade its background with the rest of the row (the global rule is .table tbody tr td), or it changes colour first */
.table thead tr th.pick, .table tbody tr td.pick { transition: padding 0.28s cubic-bezier(0.23, 1, 0.32, 1), background var(--fast), box-shadow var(--fast); }
.table.selecting th.pick, .table.selecting td.pick { padding-left: 1rem; }
.pk { width: 0; overflow: hidden; opacity: 0; transition: width 0.28s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s ease; }
.table.selecting .pk { width: 1.5rem; opacity: 1; }
.pick label { display: inline-flex; padding: 0.25rem; cursor: pointer; }
.open-btn { transition: opacity 0.2s ease; }
.table.selecting .open-btn { opacity: 0; pointer-events: none; }
.mc-pick { display: inline-flex; width: 0; overflow: hidden; padding: 0; opacity: 0; transition: width 0.28s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.2s ease; }
.table.selecting .mc-pick { width: 1.625rem; opacity: 1; }
@media (prefers-reduced-motion: reduce) { .table thead tr th.pick, .table tbody tr td.pick, .pk, .mc-pick, .open-btn { transition: none; } }
.mc-pick input { width: 1.125rem; height: 1.125rem; }
.mc-top .mc-title { flex: 1; }
.bulk { position: sticky; bottom: 0.75rem; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.75rem; padding: 0.625rem 0.875rem; border-radius: 0.625rem; background: var(--text); color: var(--surface); font-size: 0.8125rem; }
.bulk-sum { margin-right: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; }
/* 19 Dec 2026: payment group rows, in the theme colour. The claims inside slide in one after another and slide out again. */
.table tr.grp td { font-weight: 600; user-select: none; }   /* only the group number and arrow carry the colour */
.table tr.sub td:nth-child(2) { padding-left: 1.75rem; box-shadow: inset 3px 0 0 var(--accent); }   /* the left line marks the claims of the group above */
.table tr.sub td { animation: sub-in 0.24s cubic-bezier(0.23, 1, 0.32, 1) both; animation-delay: calc(var(--i, 0) * 40ms); }
.table tr.sub.out td { animation: sub-out 0.16s ease-in both; animation-delay: 0ms; }
@keyframes sub-in { from { opacity: 0; transform: translateY(-0.5rem); } to { opacity: 1; transform: none; } }
@keyframes sub-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-0.5rem); } }
.gref { color: var(--accent); white-space: nowrap; }
.chev { display: inline-flex; align-items: center; justify-content: center; width: 1.25rem; height: 1.25rem; margin-right: 0.375rem; padding: 0; vertical-align: middle; border: 0; border-radius: 0.25rem; background: none; color: var(--accent); cursor: pointer; transition: transform 0.22s cubic-bezier(0.23, 1, 0.32, 1), background var(--fast); }
.chev:hover { background: var(--accent-soft); }
.grp.open .chev { transform: rotate(90deg); }
.grp.closing .chev { transform: none; }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } .table tr.sub td, .table tr.sub.out td { animation: none; } }
.bulk-why { flex-basis: 100%; font-size: 0.75rem; opacity: 0.85; }
.selmode { display: flex; align-items: center; justify-content: flex-end; gap: 0.5rem; margin-bottom: 0.5rem; }
.selmode-hint { margin-right: auto; font-size: 0.8125rem; }
.table.selecting { user-select: none; }
.table.selecting tr.clickable { cursor: pointer; }
.pick input { pointer-events: none; }
.mc-pick input { pointer-events: none; }
@media (max-width: 600px) { .selmode-hint { display: none; } .selmode .btn { flex: 1; } }
.modal-foot .csd-open { margin-right: auto; }   /* 15 Dec 2026: Claim form (Excel) sits on the left */
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
@media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; align-items: start; }
.col { min-width: 0; }
.col > .field:first-child { margin-top: 0; }
@media (max-width: 820px) { .cols { grid-template-columns: 1fr; } }
/* The right column starts with a field label (Expenses); this drops the left so the progress bar lines up with the tiles under it */
@media (min-width: 821px) { .cols > .col:first-child { padding-top: 1.625rem; } }
.box { margin-top: 14px; padding: 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--hover); }
.box h3 { font-size: 14px; margin: 0 0 8px; }
.box.pay { margin: 0 0 10px; }
.appr { margin-left: auto; display: flex; align-items: center; gap: 0.75rem; padding: 0.375rem 0.875rem; border: 1px solid var(--line); border-radius: 0.75rem; background: var(--surface); }
.appr .toggle { border: 0; padding: 0; cursor: pointer; flex: none; }   /* a <button>: drop the browser's own border and padding */
.appr .toggle:disabled { opacity: .5; cursor: default; }
.appr div { display: grid; gap: 0; font-size: 0.8125rem; line-height: 1.25; }
.appr .muted { font-size: 0.75rem; }
/* Both lines sit in the same cell, so the box keeps the width of the longer one whichever way the switch is */
.appr .st { display: grid; }
.appr .st > span { grid-area: 1 / 1; }
.appr .st > .off { visibility: hidden; }
/* 3 Dec 2026: phones: search on its own line, filters two across */
@media (max-width: 600px) {
  .toolbar { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .toolbar > .input { grid-column: 1 / -1; max-width: none; }
  .toolbar > * { min-width: 0; }
  .toolbar > :deep(.op), .toolbar > :deep(.op .op-btn) { width: 100%; max-width: 100%; }
  .toolbar > .appr { grid-column: 1 / -1; margin-left: 0; }
  .card-head { flex-wrap: wrap; gap: 2px; }
  .card-head .help { flex: 1 1 100%; }
  .cl-m-desc { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
}
</style>
