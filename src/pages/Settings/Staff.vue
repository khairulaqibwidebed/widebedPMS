<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>

    <div class="page-head">
      <div>
        <h1>Staff Accounts</h1>
        <div class="sub">Director and HR. Invite staff, set their role and which pages they can view or edit, and turn accounts off when someone leaves.</div>
      </div>
      <button class="btn info-btn" type="button" @click="rolesOpen = true" aria-label="What each role can do" title="What each role can do">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
      </button>
    </div>

    <!-- HR details (IC, position, salary) is its own page, StaffHR.vue (5 Nov 2026) -->
    <div class="tabs">
      <RouterLink to="/Settings/staff" class="on">Accounts</RouterLink>
      <RouterLink to="/Settings/staff-hr">HR details</RouterLink>
    </div>
    <!-- Properties (12 Nov 2026): staff see only the properties on their record, so everyone needs at least one -->
    <div class="notice error no-state-note" v-if="noStateCount">
      <span>{{ `${noStateCount} active staff ${noStateCount === 1 ? 'has' : 'have'} no properties yet. They see no property data until some are given.` }}</span>
      <button class="link" type="button" @click="noStateOnly = !noStateOnly">{{ noStateOnly ? 'Show everyone' : 'Show them' }}</button>
    </div>

    <div class="staff-filters">
      <input class="input staff-search" type="search" v-model="search" placeholder="Search name, email or role" aria-label="Search staff">
      <!-- Active / Inactive switch (6 Nov 2026), same look as Issues' Customer / In-house: the white pill slides to the picked tab -->
      <div class="staff-seg" role="tablist" aria-label="Account status" :style="{ '--i': filters.findIndex(f => f.key === filter) }">
        <span class="staff-thumb" aria-hidden="true"></span>
        <template v-for="f in filters" :key="f.key">
          <button type="button" role="tab" :aria-selected="String(filter === f.key)" :class="{ on: filter === f.key }" @click="filter = f.key">
            {{ f.label }}<span class="n">{{ count(f.key) }}</span></button>
        </template>
      </div>
      <OptionPicker v-model="roleFilter" :options="roleOptions" label="Filter by role" />
      <div class="head-tools push">
        <button class="btn" @click="openLogs()">Logs</button>
        <button class="btn btn-primary" data-tour="staff-add" @click="openAdd()">+ Add staff</button>
      </div>
    </div>

    <!-- The list fades and slides a little when Active / Inactive changes -->
    <Transition name="staff-swap" mode="out-in">
    <div :key="filter">
    <Paged :items="shown()" v-slot="{ pageRows }">
    <div class="table-wrap soft-wrap staff-wrap">
      <table class="table staff-table hover-rows cards-tablet">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Properties</th><th>Last sign-in</th><th>Active</th><th>Joined</th><th></th></tr></thead>
        <tbody>
          <template v-for="row in pageRows" :key="row.id">
            <tr class="m-row">
              <td><button class="name-btn" @click="openEdit(row)">{{ row.displayName || '(no name)' }}</button><span class="you" v-show="row.id === myUid">You</span></td>
              <td><template v-if="usernameOf(row.email)">{{ usernameOf(row.email) }} <span class="tag hk-tag" title="Username: signs in with this username" aria-label="Username">U</span></template><template v-else>{{ row.email }}</template></td>
              <td>
                {{ roleText(row) }}
                <span class="tag custom-tag" v-if="isCustom(row)" title="Custom access: page access changed from the role's usual pages" aria-label="Custom access">CA</span>
              </td>
              <td class="states-cell" :class="{ 'no-state': needsState(row) }">{{ propertiesText(row) }}</td>
              <td>{{ row.lastLoginAt ? when(row.lastLoginAt) : 'Never' }}</td>
              <td><span class="pill" :class="row.active === false ? 'grey' : 'green'">{{ row.active === false ? 'Inactive' : 'Active' }}</span></td>
              <td>{{ row.createdAt ? joined(row.createdAt) : '—' }}</td>
              <td class="row-acts">
                <template v-if="row.id === myUid || locked(row)"><span class="muted">—</span></template>
                <!-- Turn off / Turn back on moved into the edit panel (12 Nov 2026) -->
                <template v-if="row.id !== myUid && !locked(row)">
                  <button class="act-pill" @click="openEdit(row)">Change access</button>
                </template>
              </td>
              <!-- 3 Dec 2026 (Khairul): phone card; tap it as you would tap the name -->
              <td class="ct-m"><div class="mc-body" role="button" tabindex="0" @click="openEdit(row)" @keydown.enter.prevent="openEdit(row)">
                <div class="mc-top"><span class="mc-title">{{ row.displayName || '(no name)' }}<span class="you" v-if="row.id === myUid">You</span></span><span class="mc-tags"><span class="pill" :class="row.active === false ? 'grey' : 'green'">{{ row.active === false ? 'Inactive' : 'Active' }}</span></span></div>
                <div class="mc-sub">{{ roleText(row) }}<span class="tag custom-tag" v-if="isCustom(row)">CA</span></div>
                <div class="mc-sub">{{ usernameOf(row.email) ? `${usernameOf(row.email)} (username)` : row.email }}</div>
                <div class="mc-sub" :class="{ 'mc-warn': needsState(row) }">{{ propertiesText(row) }}</div>
                <div class="mc-sub">{{ `Last sign-in ${row.lastLoginAt ? when(row.lastLoginAt) : 'never'}${row.createdAt ? ' · joined ' + joined(row.createdAt) : ''}` }}</div>
              </div></td>
            </tr>
          </template>
          <SkeletonRows v-if="loading && !shown().length" table :cols="8" />
          <tr v-show="!loading && !shown().length"><td colspan="8" class="muted">No staff match.</td></tr>
        </tbody>
      </table>
    </div>
    </Paged>
    </div>
    </Transition>
    <p class="note staff-note">Changing a role, page access or turning an account off asks for a reason and is saved in the audit log. Nothing is deleted.</p>

    <!-- Account log: read only when it is opened -->
    <template v-if="logsOpen">
      <div class="drawer-back" @click="logsOpen = false"></div>
      <aside class="drawer wide" role="dialog" aria-label="Account logs" v-esc="() => { logsOpen = false }">
        <div class="drawer-head"><h2>Account logs</h2><button class="icon-btn" @click="logsOpen = false" aria-label="Close">×</button></div>
        <div class="drawer-body">
          <p class="help" style="margin:0 0 12px">Who was invited, who changed role or page access and who was turned off or back on, newest first.</p>
          <div class="notice error" v-show="logsError">{{ logsError }}</div>
          <div class="empty loading-line" v-show="logsLoading">Loading…</div>
          <Paged :items="changes" :size="10" keep-page v-slot="{ pageRows }">
            <div class="changes logs-list">
              <template v-for="c in pageRows" :key="c.id"><div>{{ c.text }}</div></template>
            </div>
          </Paged>
          <div class="empty" v-show="!logsLoading && !changes.length && !logsError">No account changes yet.</div>
        </div>
        <div class="drawer-foot">
          <RouterLink class="btn" to="/Settings/audit-log" style="margin-right:auto">Full audit log</RouterLink>
          <button class="btn" v-if="logsMore" @click="loadChanges(true)" :disabled="logsLoading">Load older</button>
          <button class="btn" @click="loadChanges()" :disabled="logsLoading">Refresh</button>
          <button class="btn btn-primary" @click="logsOpen = false">Close</button>
        </div>
      </aside>
    </template>

    <div class="modal-back" v-if="rolesOpen" @click.self="rolesOpen = false" v-esc="() => { rolesOpen = false }">
      <div class="modal" role="dialog" aria-label="What each role can do" style="max-width:720px;width:calc(100% - 32px)">
        <h2>What each role can do</h2>
      <div class="role-list">
        <div><b>Director</b><span>Everything, including Staff accounts and Director Override.</span></div>
        <div><b>Accounting</b><span>Upload eZee, expenses, month-end payout, exports.</span></div>
        <div><b>IT</b><span>View-only, personal details hidden, except on Issues: raises, comments on and completes tickets tagged IT. Sees Issues, offline inquiries (no names), Playbook and SOPs for now.</span></div>
        <div><b>Operations</b><span>Issues, offline inquiries assigned to them, booking forms, Playbook and SOPs.</span></div>
        <div><b>HR</b><span>SOP pages, complaints, Playbook, Staff accounts and Audit log, Issues.</span></div>
        <div><b>Procurement</b><span>The Fillout form links, Issues, Playbook and SOPs.</span></div>
        <div><b>Marketing</b><span>Issues, Playbook and SOPs for now. Own pages come later.</span></div>
        <div><b>Housekeeping</b><span>Signs in with a username and password HR sets (typed in the Email or username box on the sign-in page). Dashboard, Issues, Playbook, SOPs, COH and HR pages to start; add more pages per person. In COH they rate, and are rated by, only the people HR assigns.</span></div>
        <div><b>AI Agent</b><span>Login for the AI agent (Grok). Reads only the pages set on Roles > AI Agent; never IC, bank details or payments; no PMS screens. Director only.</span></div>
        <div v-for="r in Object.keys(CUSTOM_ROLES)" :key="r"><b>{{ CUSTOM_ROLES[r].name }}</b><span>{{ CUSTOM_ROLES[r].description || 'Made on the Roles page.' }}{{ CUSTOM_ROLES[r].active ? '' : ' (turned off)' }}</span></div>
        <!-- 17 Nov 2026: the short tags on the staff list -->
        <div><b><span class="tag hk-tag">U</span> Username</b><span>Signs in with a username and password instead of an email (Housekeeping).</span></div>
        <div><b><span class="tag custom-tag">CA</span> Custom access</b><span>This person's page access was changed from their role's usual pages.</span></div>
        <div><b>Page access</b><span>Each role starts with its usual access. For any page you can pick None, Base (view) or Full (edit) for one person. Statement Approvals, Brand Logos, Staff accounts, Audit log and complaints always follow the role.</span></div>
      </div>
        <div class="modal-foot"><button class="btn" @click="rolesOpen = false">Close</button></div>
      </div>
    </div>

    <!-- Add / Edit panel -->
    <template v-if="panelOpen">
      <div>
        <div class="drawer-back" @click="close()"></div>
        <aside class="drawer sp-fixed" role="dialog" :aria-label="panel.mode === 'add' ? 'Add staff' : 'Edit staff'" v-esc="() => { close() }">
          <div class="drawer-head">
            <h2>{{ panel.mode === 'add' ? 'Add staff' : 'Edit staff' }}</h2>
            <button class="icon-btn" @click="close()" aria-label="Close">×</button>
          </div>
          <!-- 16 Nov 2026: two tabs instead of one long scrolling popup -->
          <div class="tabs sp-tabs" role="tablist" aria-label="Staff details">
            <button type="button" role="tab" :aria-selected="String(panel.tab === 'account')" :class="{ on: panel.tab === 'account' }" @click="panel.tab = 'account'">Account details</button>
            <button type="button" role="tab" :aria-selected="String(panel.tab === 'perms')" :class="{ on: panel.tab === 'perms' }" @click="panel.tab = 'perms'">Permissions</button>
          </div>
          <form class="drawer-body" id="staffForm" novalidate @submit.prevent="save()">
            <div class="notice error" v-show="panel.error">{{ panel.error }}</div>
            <div class="sp-pane" v-show="panel.tab === 'account'">
            <div class="field">
              <label for="sName">Full name</label>
              <input class="input" id="sName" v-model="panel.displayName" required placeholder="e.g. Abu bin Bakar">
            </div>
            <!-- 17 Nov 2026: one Add staff popup. Email = invite by email; Username = a housekeeper's username and password. -->
            <div class="field" v-if="panel.mode === 'add'">
              <label>Signs in with</label>
              <div class="seg slide signin-seg" role="radiogroup" aria-label="Signs in with">
                <button type="button" role="radio" :aria-checked="String(panel.kind === 'staff')" :class="{ on: panel.kind === 'staff' }" @click="setKind('staff')">Work email</button>
                <button type="button" role="radio" :aria-checked="String(panel.kind === 'hk')" :class="{ on: panel.kind === 'hk' }" @click="setKind('hk')">Username (Housekeeping)</button>
              </div>
            </div>
            <!-- Housekeeping (17 Nov 2026): a username and a password HR sets, no email -->
            <template v-if="panel.kind === 'hk'">
              <div class="field">
                <label for="sUser">Username</label>
                <input class="input" id="sUser" v-model.trim="panel.username" :readonly="panel.mode === 'edit'" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. abu.bakar">
                <span class="help" v-if="panel.mode === 'add'">They type this in the Email or username box on the sign-in page. Lower-case letters, numbers, dot, dash or underscore; 3 to 30 characters.</span>
                <span class="help" v-else>A username can't be changed. Switch this account off and add a new one instead.</span>
              </div>
              <div class="field" v-if="panel.mode === 'add'">
                <label for="sPw">Password</label>
                <div class="pw-row">
                  <input class="input" id="sPw" :type="panel.showPw ? 'text' : 'password'" v-model="panel.password" autocomplete="new-password" placeholder="e.g. Widebed2026">
                  <button type="button" class="btn" @click="panel.showPw = !panel.showPw">{{ panel.showPw ? 'Hide' : 'Show' }}</button>
                </div>
                <span class="help">At least 8 characters with letters and a number. Give it to them in person; they can't reset it by email.</span>
              </div>
            </template>
            <div class="field" v-else>
              <label for="sEmail">Work email</label>
              <input class="input" id="sEmail" type="email" v-model="panel.email" :readonly="panel.mode === 'edit'" required placeholder="e.g. abu@widebed.com">
              <span class="help" v-show="panel.mode === 'add'">They get an email with a link to set their own password.</span>
              <span class="help" v-show="panel.mode === 'edit'">An email can't be changed. Switch this account off and add a new one instead.</span>
            </div>
            <template v-if="panel.mode === 'edit'">
              <div>
                <div class="field">
                  <label for="sReason" :class="{ req: changedStatus }">Reason for the change</label>
                  <textarea class="input" id="sReason" v-model="panel.reason" placeholder="e.g. Covers Expenses while Accounting is on leave"></textarea>
                  <span class="help">Saved in the audit log with your name.</span>
                </div>
                <hr class="divider">
                <!-- Housekeeping: HR sets the new password here (no email to reset with) -->
                <div class="field" v-if="panel.kind === 'hk'">
                  <label for="sNewPw">New password</label>
                  <div class="pw-row">
                    <input class="input" id="sNewPw" :type="panel.showPw ? 'text' : 'password'" v-model="panel.newPassword" autocomplete="new-password" :disabled="cantEdit">
                    <button type="button" class="btn" @click="panel.showPw = !panel.showPw">{{ panel.showPw ? 'Hide' : 'Show' }}</button>
                    <button type="button" class="btn btn-primary" @click="setNewPassword()" :disabled="panel.busy || cantEdit || !panel.newPassword">Set password</button>
                  </div>
                  <span class="help">For when they forget it. Works straight away; tell them the new one in person.</span>
                </div>
                <button type="button" class="btn" v-else @click="sendReset()" :disabled="panel.busy">Send password reset email</button>
                <!-- 26 Nov 2026: 5 wrong passwords lock sign-in for 15 minutes (api/login-guard.js); Directors and HR can lift it now -->
                <div class="field" style="margin-top:12px">
                  <button type="button" class="btn" @click="unlockSignIn()" :disabled="panel.busy">Unlock sign-in</button>
                  <span class="help">After 5 wrong passwords, sign-in is locked for 15 minutes. This lifts the lock straight away.</span>
                </div>
              </div>
            </template>
            <!-- Account status (12 Nov 2026): two clear choices instead of a small tick at the bottom -->
            <div class="acct" v-if="panel.mode === 'edit'">
              <!-- 16 Nov 2026: a simple on/off toggle -->
              <label class="acct-row">
                <span><b>Account active</b><small>{{ panel.active ? 'Can sign in and use their pages.' : "Can't sign in or see anything. Their history stays." }}</small></span>
                <span class="tgl"><input type="checkbox" role="switch" v-model="panel.active" :disabled="cantEdit" aria-label="Account active"><span class="tgl-track"></span></span>
              </label>
              <div class="acct-note off" v-if="wasActive && !panel.active">{{ `Saving turns off ${panel.displayName || 'this account'}. Add the reason above (e.g. Left the company).` }}</div>
              <div class="acct-note on" v-if="!wasActive && panel.active">{{ `Saving turns ${panel.displayName || 'this account'} back on. They sign in with their old password, or use Forgot password.` }}</div>
            </div>
            </div>
            <div class="sp-pane" v-show="panel.tab === 'perms'">
            <div class="field">
              <label>Role</label>
              <OptionPicker class="fit-picker" v-model="panel.role" :options="roleChoices.map(r => ({ value: r, label: ROLE_LABEL[r] }))" label="Role" :disabled="cantEdit" @change="roleChanged()" />
              <span class="help" v-show="panel.isMe">You can't change your own access. Ask another Director.</span>
              <span class="help" v-show="!panel.isMe && locked(panel.original || {})">Only a Director can change a Director's account.</span>
              <span class="help" v-show="!panel.isMe && !canSignIn(panel.role) && panel.role !== AI_ROLE">This role can't sign in yet. Its pages come in a later increment.</span>
              <span class="help" v-show="panel.role === AI_ROLE">AI Agent: read only, and it can't open the PMS screens. Its pages are set on Settings > Roles > AI Agent (Base only), never IC, bank details or payments.</span>
            </div>
            <!-- The properties they may see (12 Nov 2026, data access by property) -->
            <StaffPropertiesField v-if="panel.role !== 'director' && panel.role !== AI_ROLE" v-model="panel.properties" v-model:branch-ids="panel.branches" @update:auto-ids="panel.autoBranches = $event" :auto-ids="panel.role === 'branchDirector' ? null : panel.autoBranches || []" :testing-ids="testingIds" :branches="branches" :properties="allProperties" :disabled="cantEdit" />
            <p class="help" v-else-if="panel.role === 'director'">A Director sees every property.</p>
            <!-- 9 Dec 2026 (Khairul): a Director's branch is a label only (Branch Management > Staff, and which Branch Directors hear about
                 their claims, leave and the like). It never limits what they see or which notifications they get. -->
            <div class="field" v-if="panel.role === 'director'">
              <label>Branch (optional)</label>
              <OptionPicker class="fit-picker" multiple :model-value="panel.branches" @update:model-value="panel.branches = $event" :options="branches.map(b => ({ value: b.id, label: b.name }))" label="Branch" :display="panel.branches.length ? branches.filter(b => panel.branches.includes(b.id)).map(b => b.name).join(', ') : 'No branch'" :disabled="cantEdit" />
              <span class="help">A label only: they still see every property and get every Director notification.</span>
            </div>
            <p class="help" v-if="panel.role === 'branchDirector'">A Branch Director sees every property in their branches (1 to 3 branches), and properties follow the branch: one moved into the branch shows for them at their next sign-in or reload.</p>

            <!-- Page access: one tick per page, starting from the role's usual pages -->
            <div class="field" v-if="panel.role !== 'director' && panel.role !== 'branchDirector' && panel.role !== AI_ROLE">
              <div class="perm-top">
                <label>Page access</label>
                <button type="button" class="link" @click="resetPerms()" :disabled="cantEdit || !panelCustom">Reset to {{ ROLE_LABEL[panel.role] }} defaults</button>
              </div>
              <span class="help">Starts with the role's usual access. Base (view) lets them open and read the page; Full (edit) also lets them change it. A change here is for this person only and is marked. Changing the role resets these.</span>
              <div class="perm-wrap">
                <table class="perm-table">
                  <thead><tr><th>Page</th><th>Access</th></tr></thead>
                  <tbody>
                    <template v-for="grp in pageGroups" :key="grp.name">
                      <tr class="perm-grp"><td colspan="2">{{ grp.name }}<small v-if="GROUP_NOTES[grp.name]">{{ GROUP_NOTES[grp.name] }}</small></td></tr>
                      <tr v-for="row in grp.pages" :key="row.id" :class="{ on: rowLevel(panel.perms, row) !== 'none' }">
                        <td :class="{ 'sub-row': row.sub }">{{ row.label }}<small class="custom-mark" v-if="rowLevel(panel.perms, row) !== rowLevel(rolePerms, row)">{{ ` · changed (role: ${levelLabel(row, rowLevel(rolePerms, row))})` }}</small><small class="row-help" v-if="row.help">{{ row.help }}</small></td>
                        <td>
                          <select class="lvl-select" :value="rowLevel(panel.perms, row)" :disabled="cantEdit" :aria-label="`${row.label} access`" @change="panel.perms = setRowLevel(panel.perms, row, $event.target.value)">
                            <option v-for="lv in levelsOf(row)" :key="lv" :value="lv">{{ levelLabel(row, lv) }}</option>
                          </select>
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <span class="help">Always open for everyone: Dashboard, Issues, Playbook, SOPs, Raise a Complaint and Profile. Statement Approvals, Brand Logos, Staff accounts, Audit log and complaints can't be ticked: they follow the role.</span>
            </div>
            <p class="help" v-else-if="panel.role === 'director'">A Director can open and change every page.</p>
            <p class="help" v-else-if="panel.role === 'branchDirector'">A Branch Director can open and change every page a Director can, for their own branches only. Roles, Brand Logos, the Audit log and company-wide settings (booking settings, Agreement Setup, What's New, Playbook and SOP editing) stay with the Directors.</p>

            </div>
          </form>
          <div class="drawer-foot">
            <button class="btn" @click="close()">Cancel</button>
            <button class="btn" :class="changedStatus && !panel.active ? 'btn-danger' : 'btn-primary'" type="submit" form="staffForm" :disabled="panel.busy || locked(panel.original || {})">{{ panel.busy ? 'Saving…'
              : panel.mode === 'add' ? (panel.kind === 'hk' ? 'Add housekeeper' : 'Send invite') : changedStatus ? (panel.active ? 'Save and turn back on' : 'Save and turn off') : 'Save changes' }}</button>
          </div>
        </aside>
      </div>
    </template>
  </main>
</template>

<script>
import { notifyUser } from '@/services/notificationService.js';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, updateProfile, signOut } from 'firebase/auth';
import { sendPasswordMail } from '@/lib/password-mail.js';
import { markRaw } from 'vue';
import { collection, doc, getDocs, serverTimestamp, writeBatch, query, where, orderBy, startAfter, limit, deleteField } from 'firebase/firestore';
import { friendlyError } from '@/lib/finance-data.js';
import { auth, db, ROLE_LABEL, ALLOWED_ROLES, BUILTIN_ROLES, CUSTOM_ROLES } from '@/lib/firebase.js';
import { firebaseConfig } from '@/firebase-config.js';
import { when } from '@/lib/format.js';
import { useSession } from '@/stores/session.js';
import OptionPicker from '@/components/OptionPicker.vue';
import { STATES, statesOf, statesText } from '@/lib/states.js';
import StaffPropertiesField from '@/components/StaffPropertiesField.vue';
import { loadBranches, loadTesting } from '@/lib/branches.js';
import { guardCall } from '@/lib/login-guard.js';
import { HK_ROLE, hkEmail, usernameOf, usernameOk, cleanUsername, passwordProblem } from '@/lib/housekeeping.js';
import { PAGES, ACCESS_ROWS, GROUP_NOTES, PRESETS, permsOf, cleanPerms, samePerms, permLabel, levelsOf, rowLevel, setRowLevel, LEVEL_LABEL, levelLabel, AI_ROLE } from '@/lib/access.js';
import { forgetStaff } from '@/lib/staff-list.js';

const me = useSession();

const AUTH_ERRORS = {
  'auth/email-already-in-use': 'This email already has a login. If the person is missing from this list, ask Khairul to add their staff record with tools/set-role.js.',
  'auth/invalid-email': 'That email address does not look right.',
  'auth/network-request-failed': 'No internet connection. Try again.'
};

// The ticks a role starts with (Directors need none).
const presetOf = role => role === 'director' ? [] : cleanPerms(PRESETS[role] || []);
const sameList = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');
// "+ Expenses & Others (edit), − Reports" for the audit log.
function permDiff(oldList, newList) {
  const added = newList.filter(p => !oldList.includes(p) && permLabel(p)).map(p => '+ ' + permLabel(p));
  const removed = oldList.filter(p => !newList.includes(p) && permLabel(p)).map(p => '− ' + permLabel(p));
  return [...added, ...removed].join(', ') || 'no change';
}

// Creates the login on a second, temporary Firebase app so the Director stays signed in.
// password: the one HR typed for a housekeeper; otherwise a random one nobody sees (they set their own by email).
async function createLogin(email, displayName, password = '') {
  const temp = initializeApp(firebaseConfig, 'staff-create-' + Date.now());
  try {
    const tempAuth = getAuth(temp);
    const pw = password || crypto.getRandomValues(new Uint32Array(4)).join('-') + 'Wb!';
    const cred = await createUserWithEmailAndPassword(tempAuth, email, pw);
    await updateProfile(cred.user, { displayName });
    await signOut(tempAuth);
    return cred.user.uid;
  } finally {
    await deleteApp(temp);
  }
}

// The property ids on a staff record (data access by property, 12 Nov 2026)
const propsOf = u => (Array.isArray(u?.properties) ? u.properties.filter(Boolean) : []);
const branchesOf = u => (Array.isArray(u?.branches) ? u.branches.filter(Boolean) : []);   // 23 Nov 2026: Branch Management
// 24 Nov 2026: a Branch Director's own branches, and staff whose branches are all among them (rules Draft 1.07 bdStaffOk)
const myBranchIds = () => (Array.isArray(me.branches) ? me.branches : []);
const inMyBranches = u => { const b = branchesOf(u); return b.length > 0 && b.every(id => myBranchIds().includes(id)); };

function audit(batch, action, uid, changes, reason) {
  batch.set(doc(collection(db, 'auditLog')), {
    at: serverTimestamp(), uid: me.user.uid, userName: me.name, role: me.role,
    action, entity: `users/${uid}`, changes, reason: reason || ''
  });
}

export default {
  components: { OptionPicker, StaffPropertiesField },
  // 4 Dec 2026 (lib/drafts.js): the Add / Edit account panel comes back with what was changed, plus the filters.
  // Passwords are never kept.
  draft: {
    name: 'staff-accounts', label: 'the staff account',
    save() {
      const p = this.panelOpen ? this.panel : null;
      let panel = null;
      if (p) { const { password, newPassword, showPw, original, busy, error, ...rest } = p; panel = rest; }
      const view = { filter: this.filter, roleFilter: this.roleFilter, search: this.search };
      return panel || view.search || view.roleFilter || view.filter !== 'active' ? { view, panel } : null;
    },
    ready() { return !this.loading; },
    sending() { return !!this.panel.busy; },
    quiet(d) { return !d.panel; },
    stamp(d) {
      const p = d ? d.panel : this.panelOpen ? this.panel : null;
      if (!p || p.mode !== 'edit') return '';
      const u = this.users.find(x => x.id === p.id);
      return u ? JSON.stringify([u.displayName, u.role, u.perms, u.properties, u.branches, u.active]) : '-';
    },
    restore(d) {
      Object.assign(this, d.view);
      const p = d.panel;
      if (!p) return;
      if (p.mode === 'edit') { const u = this.users.find(x => x.id === p.id); if (!u) return; this.openEdit(u); }
      else this.openAdd(p.kind);
      Object.assign(this.panel, p);
    },
    discard() { this.panelOpen = false; }
  },
  data() {
    return {
      usernameOf, ROLE_LABEL, CUSTOM_ROLES, GROUP_NOTES, LEVEL_LABEL, AI_ROLE, when, STATES, statesText, noStateOnly: false, allProperties: [],
      myUid: me.user.uid,
      users: [], branches: [], testingIds: [], loading: true, error: '', okMsg: '',
      filter: 'active', roleFilter: '', search: '', changes: [], logsOpen: false, rolesOpen: false, logsLoading: false, logsError: '', logsMore: false, logsLast: null,
      filters: [{ key: 'active', label: 'Active' }, { key: 'off', label: 'Inactive' }],
      panel: {}, panelOpen: false
    };
  },
  computed: {
    // Built-in roles, then the ones made on the Roles page (turned-off roles left out).
    ROLES() { return [...BUILTIN_ROLES, ...Object.keys(CUSTOM_ROLES).filter(r => CUSTOM_ROLES[r].active)]; },
    roleOptions() { return [{ value: '', label: 'All roles' }, ...[...this.ROLES, AI_ROLE].map(r => ({ value: r, label: ROLE_LABEL[r] || r }))]; },
    // AI Agent (16 Nov 2026): only a Director gives it
    // 24 Nov 2026: only a Director makes Directors; Branch Directors also make Branch Directors (their own branches only); HR neither
    roleChoices() { return me.role === 'director' ? [...this.ROLES, AI_ROLE] : this.ROLES.filter(r => r !== 'director' && (r !== 'branchDirector' || me.role === 'branchDirector')); },
    // The role's usual levels, to mark rows changed for this person
    rolePerms() { return presetOf(this.panel.role); },
    // The tick table, one heading per group (Finance, Portfolio…).
    pageGroups() {
      const groups = [];
      for (const pg of ACCESS_ROWS) {
        let g = groups.find(x => x.name === pg.group);
        if (!g) groups.push(g = { name: pg.group, pages: [] });
        g.pages.push(pg);
      }
      return groups;
    },
    // True when the ticks in the panel differ from the role's usual pages.
    panelCustom() { return !samePerms(this.panel.perms || [], presetOf(this.panel.role)); },
    cantEdit() { return this.panel.isMe || this.locked(this.panel.original || {}); },
    // Account status as saved, and whether the panel changes it
    wasActive() { return this.panel.original ? this.panel.original.active !== false : true; },
    changedStatus() { return this.panel.mode === 'edit' && this.panel.active !== this.wasActive; },
    noStateCount() { return this.users.filter(u => this.needsState(u)).length; }
  },
  async mounted() {
    await this.load();
    if ('add' in this.$route.query) this.openAdd();
    // Branch Management links a staff name here (?open=uid)
    else if (this.$route.query.open) { const u = this.users.find(x => x.id === this.$route.query.open); if (u) this.openEdit(u); }
  },
  methods: {
    async load() {
      loadTesting().then(ids => { this.testingIds = ids; });
      this.loading = true;
      try {
        // Every property, to pick from (Directors and HR manage staff; the list is not limited to their own properties)
        const [snap, ps] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'properties')).catch(() => ({ docs: [] }))]);
        this.branches = await loadBranches(true).catch(() => []);
        this.allProperties = ps.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.active !== false).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        this.users = snap.docs.map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || ''));
        // Branch Directors (24 Nov 2026): only their own branches, their properties and the staff in their branches (and themselves)
        if (me.role === 'branchDirector') {
          this.branches = this.branches.filter(b => myBranchIds().includes(b.id));
          this.allProperties = this.allProperties.filter(p => (me.properties || []).includes(p.id));
          this.users = this.users.filter(u => u.id === me.user.uid || inMyBranches(u));
        }
      } catch (e) {
        console.error(e);
        this.error = e.code === 'permission-denied'
          ? 'Firestore refused the read. Check the latest security rules are deployed.'
          : 'Could not load staff: ' + (e.message || e);
      }
      this.loading = false;
    },
    // Someone whose saved ticks differ from their role's usual pages.
    isCustom(u) { return !['director', 'branchDirector'].includes(u.role) && Array.isArray(u.perms) && !samePerms(u.perms, presetOf(u.role)); },
    hasRoleFilter(u) { return (!this.roleFilter || u.role === this.roleFilter) && this.hasSearch(u) && (!this.noStateOnly || this.needsState(u)); },
    // An active account (not a Director) with no state: it sees no property data once the lock is on
    needsState(u) { return u.active !== false && u.role !== 'director' && u.role !== 'branchDirector' && !propsOf(u).length; },
    // "All (Director)" / "3 properties: Austin Hartamas, ..." / "None yet"
    propertiesText(u) {
      if (u.role === 'director') return 'All (Director)';
      if (u.role === 'branchDirector') { const bn = branchesOf(u).map(id => this.branches.find(x => x.id === id)?.name).filter(Boolean); return bn.length ? `All in ${bn.join(', ')}` : 'No branch yet'; }
      const ids = propsOf(u);
      const bn = branchesOf(u).map(id => this.branches.find(x => x.id === id)?.name).filter(Boolean);
      const pre = bn.length ? `${bn.join(', ')}: ` : '';   // their branches first (23 Nov 2026)
      if (!ids.length) return pre + 'None yet';
      const names = ids.map(id => this.allProperties.find(p => p.id === id)?.name || id);
      return pre + (ids.length <= 2 ? names.join(', ') : `${ids.length} properties`);
    },
    // Search box: name, email or role (incl. "Intern"), any part, case ignored
    hasSearch(u) { const q = this.search.trim().toLowerCase(); return !q || [u.displayName, u.email, this.roleText(u)].some(x => String(x || '').toLowerCase().includes(q)); },
    match(u, key) {
      if (key === 'all') return true;
      if (key === 'off') return u.active === false;
      if (key === 'active') return u.active !== false;
      return u.role === key;
    },
    count(key) { return this.users.filter(u => this.match(u, key) && this.hasRoleFilter(u)).length; },
    shown() { return this.users.filter(u => this.match(u, this.filter) && this.hasRoleFilter(u)); },
    roleText(u) { const r = ROLE_LABEL[u.role] || 'No role'; return u.intern ? `Intern (${r})` : r; },
    joined(ts) { const d = ts.toDate ? ts.toDate() : new Date(ts); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); },

    // Access table helpers (16 Nov 2026): one level per page
    levelsOf, rowLevel, setRowLevel, levelLabel,
    tick(pg, level, on) {
      const set = new Set(this.panel.perms || []);
      const view = pg.key + '.view', edit = pg.key + '.edit';
      if (level === 'view') { if (on) set.add(view); else { set.delete(view); set.delete(edit); } }
      else if (on) { set.add(edit); if (!pg.editOnly) set.add(view); }
      else set.delete(edit);
      this.panel.perms = cleanPerms([...set]);
    },
    resetPerms() { this.panel.perms = presetOf(this.panel.role); },

    openLogs() { this.logsOpen = true; this.loadChanges(); },
    // Staff account entries only, read when the Logs panel is opened (not on every visit to this page).
    // 3 Dec 2026: the newest 100 first, then "Load older". Before, it asked for any 100, so recent changes could be missing.
    async loadChanges(older = false) {
      this.logsLoading = true; this.logsError = '';
      try {
        const col = collection(db, 'auditLog'), staffOnly = where('action', 'in', ['staff.create', 'staff.update']);
        let docs, more = false;
        try {
          docs = (await getDocs(query(col, staffOnly, orderBy('at', 'desc'), ...(older && this.logsLast ? [startAfter(this.logsLast)] : []), limit(100)))).docs;
          more = docs.length === 100;
          if (docs.length) this.logsLast = markRaw(docs[docs.length - 1]);
        } catch (e) {
          // Until the (action, at) index is published: read every staff change and sort here, so the newest are never missed
          if (e.code !== 'failed-precondition') throw e;
          console.warn('auditLog index (action, at) is missing; reading every staff change instead.');
          docs = (await getDocs(query(col, staffOnly))).docs; older = false;
        }
        const nameOf = id => { const u = this.users.find(x => x.id === id); return u ? (u.displayName || u.email) : 'a removed account'; };
        const rows = docs.map(d => ({ id: d.id, ...d.data() })).filter(a => (a.entity || '').startsWith('users/'))
          .sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)).map(a => {
          const who = nameOf(a.entity.slice(6)), at = a.at ? this.joined(a.at) : '';
          let what;
          if (a.action === 'staff.create') {
            const extra = (a.changes || []).find(c => c.field === 'perms');
            what = `${a.userName} invited ${who} as ${ROLE_LABEL[a.changes?.[0]?.new] || 'staff'}` + (extra ? ` with custom page access (${permDiff(extra.old || [], extra.new || [])})` : '');
          } else {
            what = `${a.userName} ` + (a.changes || []).map(c =>
              c.field === 'active' ? (c.new ? `turned ${who} back on` : `turned off ${who}`)
              : c.field === 'role' ? `changed ${who} from ${ROLE_LABEL[c.old] || 'no role'} to ${ROLE_LABEL[c.new]}`
              : c.field === 'perms' ? `changed ${who}'s page access: ${permDiff(c.old || [], c.new || [])}`
              : c.field === 'password' ? `set a new password for ${who}`
              : c.field === 'properties' ? `changed ${who}'s properties (${(c.old || []).length} to ${(c.new || []).length})`
              : c.field === 'branches' ? `changed ${who}'s branches`
              : c.field === 'autoBranches' ? `changed ${who}'s "always all properties" branches`
              : c.field === 'states' ? `changed ${who}'s states from ${(c.old || []).join(', ') || 'none'} to ${(c.new || []).join(', ') || 'none'}`
              : `renamed ${c.old || who} to ${c.new}`).join(', ');
          }
          return { id: a.id, text: `${at} · ${what}${a.reason && a.action !== 'staff.create' ? ` · reason: "${a.reason}"` : ''}` };
        });
        this.changes = older ? [...this.changes, ...rows] : rows;
        this.logsMore = more;
      } catch (e) { console.warn('audit read', e); this.changes = []; this.logsMore = false; this.logsError = friendlyError(e, 'load the logs'); }
      this.logsLoading = false;
    },
    roleColour(r) { return { director: 'red', branchDirector: 'red', finance: 'blue', it: 'grey', operations: 'amber', hr: 'green', procurement: 'grey', marketing: 'amber', housekeeping: 'blue' }[r] || 'grey'; },
    canSignIn(r) { return ALLOWED_ROLES.includes(r); },
    // HR manages staff accounts too, but can't touch Directors or make anyone a Director (the rules refuse it as well).
    // 24 Nov 2026: Directors and Branch Directors are changed by a Director only; a Branch Director only staff in their own branches
    // A Branch Director may change Branch Directors inside their own branches (24 Nov 2026), never Directors.
    locked(u) { return me.role !== 'director' && (u.role === 'director' || (u.role === 'branchDirector' && me.role !== 'branchDirector') || (me.role === 'branchDirector' && !!u.id && !inMyBranches(u))); },

    // kind 'hk' = a housekeeper: username and password instead of an email (17 Nov 2026)
    openAdd(kind = 'staff') {
      this.okMsg = '';
      this.panelOpen = true;
      const role = kind === 'hk' ? HK_ROLE : 'finance';
      this.panel = { mode: 'add', kind, displayName: '', email: '', username: '', password: '', showPw: false, role, perms: presetOf(role), properties: [], branches: [], autoBranches: [], active: true, reason: '', isMe: false, busy: false, error: '', tab: 'account' };
    },
    openEdit(u) {
      this.okMsg = '';
      this.panelOpen = true;
      this.panel = { mode: 'edit', kind: usernameOf(u.email) ? 'hk' : 'staff', username: usernameOf(u.email), newPassword: '', showPw: false,
        id: u.id, original: u, displayName: u.displayName || '', email: u.email, role: u.role || 'finance',
        perms: cleanPerms(permsOf({ role: u.role || 'finance', perms: u.perms })), properties: propsOf(u), branches: branchesOf(u), autoBranches: [...(u.autoBranches || [])], active: u.active !== false, reason: '', isMe: u.id === this.myUid, busy: false, error: '', tab: 'account' };
    },
    // Add staff: Username goes with the Housekeeping role, Work email with every other role (kept in step both ways)
    setKind(kind) {
      const p = this.panel;
      if (p.kind === kind) return;
      p.kind = kind; p.error = '';
      const role = kind === 'hk' ? HK_ROLE : p.role === HK_ROLE ? 'finance' : p.role;
      if (role !== p.role) { p.role = role; this.resetPerms(); }
    },
    roleChanged() {
      this.resetPerms();
      if (this.panel.mode === 'add') this.panel.kind = this.panel.role === HK_ROLE ? 'hk' : 'staff';
    },
    close() { if (!this.panel.busy) this.panelOpen = false; },

    async save() {
      const p = this.panel;
      p.error = '';
      const hk = p.kind === 'hk', username = cleanUsername(p.username);
      const name = p.displayName.trim(), email = hk && p.mode === 'add' ? hkEmail(username) : p.email.trim().toLowerCase();
      // Saved only when different from the role's usual pages, so later changes to a role's defaults still reach them.
      const noTicks = p.role === 'director' || p.role === 'branchDirector' || p.role === AI_ROLE;   // Directors and Branch Directors: everything; AI Agent: locked
      const perms = noTicks ? [] : cleanPerms(p.perms);
      const custom = !noTicks && !samePerms(perms, presetOf(p.role));
      const branches = [...new Set(p.branches || [])].sort();   // 9 Dec 2026: Directors may have branches too (a label only)
      // Branch Directors (24 Nov 2026): their properties are their branches' properties (rules allow 3 branches at most)
      const properties = p.role === 'director' ? [] : p.role === 'branchDirector'
        ? [...new Set(this.branches.filter(b => branches.includes(b.id) && b.active).flatMap(b => b.propertyIds))].sort()
        : [...new Set(p.properties || [])].sort();   // Directors: always every property
      // 7 Dec 2026: "always give all properties" ticks, only for branches still picked
      const autoBranches = ['director', 'branchDirector', AI_ROLE].includes(p.role) ? [] : (p.autoBranches || []).filter(id => branches.includes(id)).sort();
      // Branches that give this person every property (role ticked on the branch, or the tick above): added with this save
      if (!['director', 'branchDirector', AI_ROLE].includes(p.role)) {
        const all = this.branches.filter(b => b.active && branches.includes(b.id) && ((b.autoRoles || []).includes(p.role) || autoBranches.includes(b.id))).flatMap(b => b.propertyIds);
        for (const id of all) if (!properties.includes(id) && !this.testingIds.includes(id)) properties.push(id);
        properties.sort();
      }
      if (!name) { p.tab = 'account'; return p.error = 'Enter their full name.'; }
      if (p.role === 'branchDirector' && (!branches.length || branches.length > 3)) { p.tab = 'perms'; return p.error = 'A Branch Director needs 1 to 3 branches.'; }
      if (me.role === 'branchDirector' && !branches.length) { p.tab = 'perms'; return p.error = 'Choose at least one of your branches.'; }
      // Housekeepers may start with no properties (17 Nov 2026)
      if (p.mode === 'add' && !noTicks && !hk && !properties.length) { p.tab = 'perms'; return p.error = 'Choose at least one property.'; }
      if (p.mode === 'add' && hk) {
        if (!usernameOk(username)) { p.tab = 'account'; return p.error = 'Pick a username: 3 to 30 lower-case letters or numbers (dot, dash and underscore are fine).'; }
        if (this.users.some(u => (u.email || '').toLowerCase() === email)) { p.tab = 'account'; return p.error = 'That username is taken. Try another.'; }
        const pwBad = passwordProblem(p.password);
        if (pwBad) { p.tab = 'account'; return p.error = 'Password: ' + pwBad; }
      } else if (p.mode === 'add') {
        if (!email) { p.tab = 'account'; return p.error = 'Enter their work email.'; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { p.tab = 'account'; return p.error = 'That email address does not look right.'; }
        if (this.users.some(u => (u.email || '').toLowerCase() === email)) { p.tab = 'account'; return p.error = 'Someone on the list already uses this email.'; }
      }
      p.busy = true;
      try {
        const batch = writeBatch(db);
        if (p.mode === 'add') {
          const uid = await createLogin(email, name, hk ? p.password : '');
          batch.set(doc(db, 'users', uid), {
            displayName: name, email, role: p.role, active: true, properties, branches, autoBranches, ...(hk ? { username } : {}),
            ...(custom ? { perms } : {}),
            createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name
          });
          const changes = [{ field: 'role', old: null, new: p.role }];
          if (custom) changes.push({ field: 'perms', old: presetOf(p.role), new: perms });
          if (branches.length) changes.push({ field: 'branches', old: [], new: branches });
          if (properties.length) changes.push({ field: 'properties', old: [], new: properties });
          audit(batch, 'staff.create', uid, changes, 'New staff account');
          await batch.commit();
          forgetStaff();
          if (hk) this.okMsg = `${name} added as ${ROLE_LABEL[p.role]}. They sign in with the username "${username}" and the password you set.`;
          else {
            const added = `${name} added as ${ROLE_LABEL[p.role]}${custom ? ' with custom page access' : ''}.`;
            try { await sendPasswordMail(email); this.okMsg = `${added} A set-password email is on its way to ${email}.`; }
            catch (e) { this.okMsg = `${added} The set-password email could not be sent (${e.message}) Send it with the password reset on their account.`; }
          }
        } else {
          const o = p.original, changes = [];
          const oldPerms = ['director', 'branchDirector'].includes(o.role) ? [] : cleanPerms(permsOf({ role: o.role, perms: o.perms }));
          if (name !== (o.displayName || '')) changes.push({ field: 'displayName', old: o.displayName || '', new: name });
          if (p.role !== o.role) changes.push({ field: 'role', old: o.role || null, new: p.role });
          if (!samePerms(perms, oldPerms)) changes.push({ field: 'perms', old: oldPerms, new: perms });
          if (!sameList(branches, branchesOf(o))) changes.push({ field: 'branches', old: branchesOf(o), new: branches });
          if (p.role !== 'director' && !sameList(properties, propsOf(o))) changes.push({ field: 'properties', old: propsOf(o), new: properties });
          if (!sameList(autoBranches, o.autoBranches || [])) changes.push({ field: 'autoBranches', old: o.autoBranches || [], new: autoBranches });
          if (p.active !== (o.active !== false)) changes.push({ field: 'active', old: o.active !== false, new: p.active });
          if (!changes.length) { p.busy = false; this.panelOpen = false; return; }
          if (!p.reason.trim()) { p.busy = false; p.tab = 'account'; return p.error = 'Add a short reason. It goes in the audit log.'; }
          batch.update(doc(db, 'users', p.id), {
            displayName: name, role: p.role, active: p.active, perms: custom ? perms : deleteField(), ...(p.role === 'director' ? { branches } : { properties, branches }), autoBranches,
            updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name
          });
          audit(batch, 'staff.update', p.id, changes, p.reason.trim());
          await batch.commit();
          forgetStaff();
          this.okMsg = `${name} updated. Changes apply the next time they open a page.`;
          // The person hears that their role or page access changed (3 Nov 2026). Not for switched-off accounts or yourself.
          const roleChanged = p.role !== o.role, accessChanged = changes.some(c => ['perms', 'properties', 'branches'].includes(c.field));
          if ((roleChanged || accessChanged) && p.active && p.id !== me.user.uid)
            notifyUser({ recipientUid: p.id, type: 'access', link: '/', refId: p.id,
              title: roleChanged ? `Your role is now ${ROLE_LABEL[p.role] || p.role}` : 'Your page access changed',
              message: `${me.name} changed your ${roleChanged && accessChanged ? 'role and access' : roleChanged ? 'role' : 'page, property or branch access'}. Reason: ${p.reason.trim()}. Reload a page to see the change.` })
              .catch(e => console.warn('Notification not sent:', e));
        }
        p.busy = false;
        this.panelOpen = false;
        await this.load();
      } catch (e) {
        console.error(e);
        p.busy = false;
        p.error = AUTH_ERRORS[e.code] || (e.code === 'permission-denied'
          ? 'Firestore refused the change. Check the latest security rules are deployed.'
          : 'Could not save: ' + (e.message || e));
      }
    },

    // Housekeeping: HR sets a new password (api/hk-password.js checks HR / Director on the server). Audited, never saved here.
    async setNewPassword() {
      const p = this.panel;
      const bad = passwordProblem(p.newPassword);
      if (bad) return p.error = 'New password: ' + bad;
      p.busy = true; p.error = '';
      try {
        const token = await auth.currentUser.getIdToken();
        const r = await fetch('/api/hk-password', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ uid: p.id, password: p.newPassword }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `The server refused (${r.status}).`);
        const batch = writeBatch(db);
        audit(batch, 'staff.update', p.id, [{ field: 'password', old: null, new: 'set' }], 'New password set by ' + me.name);
        await batch.commit().catch(() => {});
        this.okMsg = `New password set for ${p.displayName}. Tell them in person.`;
        p.newPassword = '';
        this.panelOpen = false;
      } catch (e) { p.error = 'Could not set the password: ' + (e.message || e); }
      p.busy = false;
    },

    async unlockSignIn() {
      const p = this.panel;
      p.busy = true; p.error = '';
      try {
        const j = await guardCall('unlock', { email: p.email });
        this.okMsg = j.wasLocked ? `Sign-in unlocked for ${p.displayName || p.email}. They can try again now.` : `${p.displayName || p.email} was not locked out.`;
        this.panelOpen = false;
      } catch (e) { p.error = 'Could not unlock: ' + (e.message || e); }
      p.busy = false;
    },

    async sendReset() {
      const p = this.panel;
      p.busy = true; p.error = '';
      try {
        if (p.original?.active === false) throw new Error('Turn the account on and save it first.');
        await sendPasswordMail(p.email);
        this.okMsg = `Password reset email sent to ${p.email}.`;
        this.panelOpen = false;
      } catch (e) { p.error = e.message || 'Could not send the email.'; }
      p.busy = false;
    }
  }
};
</script>

<style scoped>
    /* Signs in with: the shared red sliding toggle (.seg.slide in app.css, 4 Dec 2026), picked side in the theme colour */
    .signin-seg { margin: 0; }
    .signin-seg button { height: 34px; font-size: 14px; }
    .pw-row { display: flex; gap: 8px; align-items: center; }
    .pw-row .input { flex: 1; min-width: 0; }
    .hk-tag { font-size: 11px; margin-left: 4px; }
    .hk-tag, .custom-tag { cursor: help; }
    .role-list b .tag { margin: 0 4px 0 0; cursor: default; }
    /* Active / Inactive switch: two equal tabs; the white pill (thumb) slides under the picked one (as on Issues) */
    .staff-seg { --i: 0; position: relative; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); flex: none; width: 240px; height: 40px;
      padding: 3px; border-radius: 10px; background: var(--chip); border: 1px solid var(--border); box-sizing: border-box; }
    .staff-thumb { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 2); border-radius: 7px;
      background: var(--surface); box-shadow: 0 1px 3px rgba(0,0,0,.12), 0 0 0 1px var(--border);
      transform: translateX(calc(var(--i) * 100%)); transition: transform .28s cubic-bezier(.4, 0, .2, 1); }
    .staff-seg button { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 0;
      border: 0; background: none; padding: 0 8px; border-radius: 7px; font: inherit; font-size: 13px; font-weight: 600;
      color: var(--muted); cursor: pointer; white-space: nowrap; transition: color .2s ease, transform .1s ease; }
    .staff-seg button:hover, .staff-seg button.on { color: var(--text); }
    .staff-seg .n { min-width: 18px; padding: 0 6px; border-radius: 999px; font-size: 11px; line-height: 18px; text-align: center;
      background: color-mix(in srgb, var(--muted) 18%, transparent); color: var(--text-2); transition: background .2s ease, color .2s ease; }
    .staff-seg button.on .n { background: var(--accent); color: #fff; }
    .staff-seg button:active { transform: scale(.97); }
    .staff-swap-enter-active { transition: opacity .2s ease, transform .2s ease; }
    .staff-swap-leave-active { transition: opacity .12s ease, transform .12s ease; }
    .staff-swap-enter-from { opacity: 0; transform: translateY(6px); }
    .staff-swap-leave-to { opacity: 0; transform: translateY(-4px); }
    @media (prefers-reduced-motion: reduce) { .staff-thumb, .staff-swap-enter-active, .staff-swap-leave-active { transition: none; } }
    @media (max-width: 640px) { .staff-seg { width: 100%; } }
    .head-tools.push { margin-left: auto; display: flex; gap: 8px; }
    .info-btn { padding: 8px 10px; color: var(--accent); border: 1.5px solid var(--accent); }
    .info-btn:hover { background: var(--accent-soft); }
    .staff-filters { margin-bottom: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .staff-search { width: 260px; max-width: 100%; }
    /* No sideways scroll (12 Nov 2026): the table fits the page and long text wraps instead */
    .staff-wrap { overflow-x: hidden; }
    .staff-table { width: 100%; table-layout: auto; }
    .staff-table td { white-space: normal; overflow-wrap: anywhere; }
    .staff-table td:nth-child(2) { min-width: 160px; }
    .staff-table .pill, .staff-table .act-pill, .staff-table .custom-tag { white-space: nowrap; }
    /* Long names wrap onto the next line instead of widening the table (4 Nov 2026) */
    .staff-table td:first-child { white-space: normal; overflow-wrap: break-word; width: 190px; min-width: 170px; max-width: 220px; }
    .custom-tag { margin: 0 0 0 6px; }
    /* Account status card in the edit panel */
    .acct { border: 1px solid var(--border); border-radius: 12px; padding: 12px; margin-top: 16px; background: var(--surface); }
    .acct-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .acct-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .acct-opt { display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 10px 12px; border: 1.5px solid var(--border); border-radius: 10px;
      background: var(--surface); color: var(--text); font: inherit; cursor: pointer; transition: border-color .15s ease, background .15s ease; }
    .acct-opt b { display: block; font-size: 14px; }
    .acct-opt small { display: block; font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.4; }
    .acct-dot { flex: none; width: 12px; height: 12px; margin-top: 3px; border-radius: 50%; border: 2px solid var(--muted); }
    .acct-opt:hover:not(:disabled) { border-color: var(--text-2); }
    .acct-opt:disabled { cursor: not-allowed; opacity: .6; }
    .on-opt.picked { border-color: var(--green, #2e7d32); background: color-mix(in srgb, var(--green, #2e7d32) 9%, transparent); }
    .on-opt.picked .acct-dot { border-color: var(--green, #2e7d32); background: var(--green, #2e7d32); }
    .off-opt.picked { border-color: var(--danger, #c0392b); background: color-mix(in srgb, var(--danger, #c0392b) 8%, transparent); }
    .off-opt.picked .acct-dot { border-color: var(--danger, #c0392b); background: var(--danger, #c0392b); }
    .acct-note { margin-top: 10px; font-size: 13px; padding: 8px 10px; border-radius: 8px; }
    .acct-note.off { color: var(--danger, #c0392b); background: color-mix(in srgb, var(--danger, #c0392b) 8%, transparent); }
    .acct-note.on { color: var(--green, #2e7d32); background: color-mix(in srgb, var(--green, #2e7d32) 9%, transparent); }
    .acct-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; }
    .acct-row b { display: block; font-size: 14px; }
    .acct-row small { display: block; font-size: 12px; color: var(--muted); margin-top: 2px; }
    .tgl { position: relative; flex: none; width: 42px; height: 24px; }
    .tgl input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; z-index: 1; }
    .tgl input:disabled { cursor: not-allowed; }
    .tgl-track { position: absolute; inset: 0; border-radius: 999px; background: var(--border); transition: background .2s ease; }
    .tgl-track::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff;
      box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: transform .2s ease; }
    .tgl input:checked + .tgl-track { background: var(--green, #2e7d32); }
    .tgl input:checked + .tgl-track::after { transform: translateX(18px); }
    .tgl input:focus-visible + .tgl-track { outline: 2px solid var(--accent); outline-offset: 2px; }
    .tgl input:disabled + .tgl-track { opacity: .5; }
    .states-cell { white-space: normal !important; min-width: 110px; }
    .states-cell.no-state { color: var(--danger, #c0392b); font-weight: 600; }
    .no-state-note { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
    .name-btn { border: 0; background: none; padding: 0; font: inherit; color: var(--text); cursor: pointer; text-align: left; }
    .name-btn:hover { text-decoration: underline; }
    .row-acts { text-align: left; }
    .row-acts span { display: inline-flex; gap: 6px; }
    .staff-note { margin: 12px 0 0; }
    .changes { display: grid; gap: 8px; font-size: 12px; color: var(--text-2); }
    .role-list { display: grid; gap: 8px; margin: 14px 0 6px; max-height: 60vh; overflow: auto; }
    .role-list > div { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 16px; align-items: start; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
    .role-list b { font-size: 13px; color: var(--accent); }
    .role-list span { font-size: 14px; line-height: 1.5; color: var(--text); }
    @media (max-width: 520px) { .role-list > div { grid-template-columns: minmax(0, 1fr); gap: 4px; } }

    /* Page access tick table */
    .perm-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .perm-top .link:disabled { color: var(--muted); cursor: default; text-decoration: none; }
    .perm-wrap { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; margin: 4px 0; }
    .perm-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .perm-table th { text-align: left; font-size: 12px; font-weight: 500; color: var(--muted); background: var(--head); padding: 8px 12px; border-bottom: 1px solid var(--border); }
    .perm-table th:not(:first-child), .perm-table td:not(:first-child) { width: 164px; text-align: right; }
    .lvl-select { appearance: none; -webkit-appearance: none; width: 140px; font: inherit; font-size: 13px; font-weight: 500; text-align: left; padding: 5px 28px 5px 12px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%237A8190' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 11px center / 10px 6px; color: var(--text); cursor: pointer; }
    .lvl-select:hover { border-color: var(--muted); }
    .lvl-select option { background: var(--surface); color: var(--text); font-weight: 400; }
    .lvl-select:disabled { cursor: not-allowed; opacity: .6; }
    .perm-table .custom-mark { font-size: 11px; font-weight: 400; color: var(--muted); }
    .perm-table td { padding: 8px 12px; border-bottom: 1px solid var(--line); transition: background var(--fast, .15s); }
    .perm-table tr:last-child td { border-bottom: 0; }
    .perm-table tr.on td { background: var(--accent-soft); }
    .perm-table tr.on td:first-child { color: var(--accent); font-weight: 600; }
    .perm-table .perm-grp td { background: var(--hover); font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--text-2); text-align: left; }
    .perm-table .perm-grp small { display: block; font-size: 11px; font-weight: 400; letter-spacing: 0; text-transform: none; color: var(--muted); margin-top: 2px; }
    .perm-table input { width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer; }
    .perm-table input:disabled { cursor: not-allowed; }
/* Tabbed popup (16 Nov 2026): same height on both tabs, only the content changes */
.drawer.sp-fixed { height: min(820px, 90dvh); }
.sp-tabs { margin: 0; padding: 0 24px; flex: none; }   /* stays put; only the content below scrolls */
.fit-picker :deep(.op) { display: block; width: 100%; }
/* The picker's own root carries .fit-picker (the rule above only reaches inner .op), so it is sized here (13 Nov 2026) */
.fit-picker { display: block; width: 100%; min-width: 0; max-width: 100%; }
.fit-picker :deep(.op-btn), .fit-picker :deep(.op-input) { width: 100%; text-align: left; }
.fit-picker :deep(.op-pop) { width: 100%; max-width: none; }
/* Edit staff panel (13 Nov 2026): never scrolls sideways; anything too wide wraps or is cut off with "…" */
.drawer-body { overflow-x: hidden; }
.drawer-body > *, .drawer-body .field { min-width: 0; max-width: 100%; }
.drawer-body .help, .perm-table td { overflow-wrap: anywhere; }
.fit-picker :deep(.op-btn) { overflow: hidden; min-width: 0; }
.fit-picker :deep(.op-val) { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub-row { padding-left: 34px !important; color: var(--text-2); }
.perm-table .row-help { display: block; font-size: 12px; font-weight: 400; color: var(--muted); margin-top: 2px; line-height: 1.35; }   /* 3 Dec 2026: one line per row */
.sub-arrow { color: var(--muted); margin-right: 8px; }
</style>
