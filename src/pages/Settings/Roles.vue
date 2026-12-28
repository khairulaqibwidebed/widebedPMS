<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>

    <div class="page-head">
      <div>
        <h1>Roles</h1>
        <div class="sub">Make new roles and set the pages each role starts with. People with the role get these pages unless their own ticks were changed on Staff accounts.</div>
      </div>
      <div class="head-tools" v-if="canEdit"><button class="btn btn-primary" @click="openNew()">+ Create role</button></div>
    </div>


    <div class="table-wrap soft-wrap">
      <!-- Fixed column widths: a long role name or description wraps onto the next line instead of pushing the columns (4 Nov 2026) -->
      <table class="table hover-rows roles-table cards-tablet">
        <colgroup><col class="c-role"><col class="c-desc"><col class="c-people"><col class="c-pages"><col class="c-status"><col class="c-acts"></colgroup>
        <thead><tr><th>Role</th><th>Description</th><th>People</th><th>Pages ticked</th><th>Status</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="m-row">
            <td><span class="role-cell"><span class="dot" :style="{ background: colourOf(r) }"></span><span class="role-name"><button class="name-btn" @click="openEdit(r)" :disabled="r.locked">{{ r.name }}</button><span class="tag" v-if="r.builtin">Built-in</span></span></span></td>
            <td>{{ r.description || '-' }}</td>
            <td>{{ people[r.id] || 0 }}</td>
            <td>{{ r.id === 'director' ? 'All' : r.id === 'branchDirector' ? 'All (own branches)' : permCount(r) + (r.isAi ? ' (view only)' : '') }}</td>
            <td><span class="pill" :class="r.active ? 'green' : 'grey'">{{ r.active ? 'Active' : 'Turned off' }}</span></td>
            <td class="row-acts"><template v-if="!r.locked"><button class="act-pill" @click="openEdit(r)">{{ canChange(r) ? 'Edit' : 'View' }}</button> <button v-if="canChange(r)" class="act-pill" :class="{ danger: canDelete(r) || r.active }" :disabled="r.builtin" :title="r.builtin ? 'Built-in roles cannot be removed or turned off' : canDelete(r) ? 'Nothing uses this role, so it can be deleted' : whyKept(r) || (r.active ? 'Turn this role off' : 'Turn this role back on')" @click="rowAction(r)">{{ rowLabel(r) }}</button></template><span class="muted" v-else>-</span></td>
            <td class="ct-m"><div class="mc-body" :role="r.locked ? null : 'button'" :tabindex="r.locked ? -1 : 0" @click="r.locked || openEdit(r)" @keydown.enter.prevent="r.locked || openEdit(r)">
              <div class="mc-top"><span class="mc-title"><span class="dot m-dot" :style="{ background: colourOf(r) }"></span>{{ r.name }}<span class="tag" v-if="r.builtin">Built-in</span></span><span class="mc-tags"><span class="pill" :class="r.active ? 'green' : 'grey'">{{ r.active ? 'Active' : 'Turned off' }}</span></span></div>
              <div class="mc-sub" v-if="r.description">{{ r.description }}</div>
              <div class="mc-sub">{{ `${people[r.id] || 0} ${(people[r.id] || 0) === 1 ? 'person' : 'people'} · pages ticked: ${r.id === 'director' ? 'All' : r.id === 'branchDirector' ? 'All (own branches)' : permCount(r) + (r.isAi ? ' (view only)' : '')}` }}</div>
              <button type="button" class="act-pill m-role-act" v-if="!r.locked && !r.builtin && canChange(r)" :class="{ danger: canDelete(r) || r.active }" @click.stop="rowAction(r)">{{ rowLabel(r) }}</button>
            </div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="note">New roles can sign in, see their Dashboard, Issues, Agreements, Playbook and the staff HR pages, plus every page given access below. The AI Agent only reads: each page is None or View, never Full, and it can't open the PMS screens. Statement Approvals and the HR pages can't be ticked. Role-wide notifications only reach the built-in roles for now.</p>

    <template v-if="panelOpen">
      <div>
        <div class="drawer-back" @click="close()"></div>
        <aside class="drawer sp-fixed sp-wide" role="dialog" :aria-label="panel.isNew ? 'Create role' : 'Edit role'" v-esc="() => { close() }">
          <div class="drawer-head">
            <h2>{{ panel.isNew ? 'Create role' : `${readOnly ? '' : 'Edit '}${panel.name}` }}</h2>
            <button class="icon-btn" @click="close()" aria-label="Close">×</button>
          </div>
          <!-- 16 Nov 2026: two tabs instead of one long scrolling popup -->
          <div class="tabs sp-tabs" role="tablist" aria-label="Role">
            <button type="button" role="tab" :aria-selected="String(panel.tab === 'details')" :class="{ on: panel.tab === 'details' }" @click="panel.tab = 'details'">Role details</button>
            <button type="button" role="tab" :aria-selected="String(panel.tab === 'perms')" :class="{ on: panel.tab === 'perms' }" @click="panel.tab = 'perms'">Page access</button>
          </div>
          <form class="drawer-body" id="roleForm" @submit.prevent="save()">
            <div class="notice error" v-show="panel.error">{{ panel.error }}</div>
            <p class="help" v-if="whyReadOnly">{{ whyReadOnly }}</p>
            <div v-show="panel.tab === 'details'">
            <div class="field">
              <label for="rName" class="req">Role name</label>
              <input class="input" id="rName" v-model="panel.name" maxlength="40" placeholder="e.g. Leasing" :readonly="panel.isAi">
              <!-- Built-in roles: only the name shown changes; behind the scenes the role keeps its id and saved tag word -->
              <span class="help" v-if="panel.isAi">The AI Agent's name stays as it is.</span>
              <span class="help" v-else-if="panel.builtin">{{ `Shown wherever this role's name appears (badges, tags, lists). Behind the scenes it stays "${BUILTIN_TAG[panel.id]}", so tickets, notifications and access keep working. Sentences written in the pages keep their wording.` }}
                <button type="button" class="link" v-if="panel.name.trim() !== DEFAULT_LABEL[panel.id]" @click="panel.name = DEFAULT_LABEL[panel.id]">{{ `Reset to "${DEFAULT_LABEL[panel.id]}"` }}</button></span>
            </div>
            <div class="field">
              <label for="rDesc">Description</label>
              <input class="input" id="rDesc" v-model="panel.description" :readonly="panel.builtin" placeholder="What this role does, shown on Staff accounts">
            </div>
            <div class="field" v-if="!panel.builtin">
              <label>Colour</label>
              <div class="swatches">
                <button type="button" v-for="c in COLOURS" :key="c" class="swatch" :class="{ on: panel.color === c }" :style="{ background: c }" :aria-label="c" @click="panel.color = c"></button>
                <label class="swatch custom" :class="{ on: !COLOURS.includes(panel.color) }" :style="{ background: COLOURS.includes(panel.color) ? '' : panel.color }" title="Pick any colour">
                  <span v-if="COLOURS.includes(panel.color)">+</span>
                  <input type="color" :value="panel.color" @input="panel.color = $event.target.value" aria-label="Custom colour">
                </label>
              </div>
            </div>

            <div v-if="!panel.isNew">
              <label class="switch" v-if="!panel.builtin">
                <span><b>Role active</b><br><span class="help">Turned off = nobody can be given this role. It can't be turned off while people still have it.</span></span>
                <input type="checkbox" v-model="panel.active">
              </label>
              <div class="field">
                <label for="rWhy" class="req">Reason for the change</label>
                <textarea class="input" id="rWhy" v-model="panel.reason" placeholder="e.g. Leasing now needs Offline Payments"></textarea>
                <span class="help">Saved in the audit log with your name.</span>
              </div>
            </div>
            <p class="help" v-if="!panel.isNew">{{ `${people[panel.id] || 0} people have this role. Changes reach them the next time they open a page.` }}</p>
            </div>
            <div v-show="panel.tab === 'perms'">
            <div class="field">
              <div class="perm-top">
                <label>Default page access</label>
                <button type="button" class="link" v-if="panel.builtin && !readOnly" @click="panel.perms = (panel.isAi ? cleanAiPerms : cleanPerms)(ORIGINAL[panel.id] || [])">Reset to built-in defaults</button>
              </div>
              <span class="help" v-if="panel.isAi">What the AI agent may read. View only: it can never change anything, and IC, passport, bank details, door passcodes and payments stay hidden whatever is picked here.</span>
              <span class="help" v-else>View lets them open and read the page. Full also lets them change it. Anyone in this role starts with these levels.</span>
              <AccessEditor v-model="panel.perms" :rows="panel.isAi ? aiRows : accessRows" :notes="editorNotes" :disabled="readOnly" :locked="lockedRows" :included="includedRows" :copy-options="copyOptions" />
            </div>
            </div>
          </form>
          <div class="drawer-foot">
            <span class="unsaved" v-if="unsaved">{{ `${unsaved} ${unsaved === 1 ? 'change' : 'changes'} not saved` }}</span>
            <button class="btn" @click="close()">{{ readOnly ? 'Close' : 'Cancel' }}</button>
            <button class="btn btn-primary" v-if="!readOnly" type="submit" form="roleForm" :disabled="panel.busy">{{ panel.busy ? 'Saving…' : (panel.isNew ? 'Create role' : 'Save changes') }}</button>
          </div>
        </aside>
      </div>
    </template>
  </main>
</template>

<script>
import { collection, doc, getDocs, query, where, limit, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, ROLE_LABEL, BUILTIN_ROLES, CUSTOM_ROLES, BUILTIN_TAG, DEFAULT_LABEL, loadRoleRegistry, LOCKED_ROLES } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { useSession } from '@/stores/session.js';
import AccessEditor from '@/components/AccessEditor.vue';
import { isMaintenanceRole } from '@/lib/aircon.js';
import { directorGivenLocks, includedByRole } from '@/lib/access.js';
import { roleColor } from '@/lib/avatars.js';
import { ACCESS_ROWS, AI_ROWS, AI_GROUP_NOTES, cleanAiPerms, GROUP_NOTES, PRESETS, cleanPerms, samePerms, pageCount, can, changedRows, AI_ROLE } from '@/lib/access.js';

const me = useSession();
const BUILTIN_TEXT = {
  director: 'Everything, including Staff accounts and Roles.', branchDirector: 'Everything a Director has, for their own branches only. Not Roles or company-wide settings.', finance: 'Upload eZee, expenses, month-end payout, exports.', it: 'View-only, except Issues.',
  operations: 'Issues, offline inquiries, booking forms, Playbook and SOPs.', hr: 'SOP pages, complaints, Staff accounts, Audit log.',
  procurement: 'Owner leads and Portfolio details.', marketing: 'Owner leads and Portfolio details.',
  housekeeping: 'Housekeeping staff. Sign in with a username HR sets. Dashboard, Issues, Playbook, SOPs, COH and HR pages to start.',
  ai: 'Login for the AI agent (Grok). Reads only the pages given here; never IC, bank details or payments. No PMS screens.'
};
const COLOURS = ['#E0603F', '#2F86D6', '#C98A12', '#7E5BD6', '#1C9A8F', '#3E9B5A', '#D6457E', '#7A8190'];
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// Built-in roles' usual pages as shipped (before any change on this page).
const ORIGINAL = JSON.parse(JSON.stringify(PRESETS));
export default {
  components: { AccessEditor },
  // 4 Dec 2026 (lib/drafts.js): the open role comes back with what was changed
  draft: {
    name: 'roles', label: 'the role',
    when() { return this.panelOpen; },
    save() { const p = this.panel; return { isNew: p.isNew, id: p.id, f: { name: p.name, description: p.description, color: p.color, perms: p.perms, active: p.active, reason: p.reason, tab: p.tab } }; },
    ready() { return !this.loading; },
    sending() { return !!this.panel.busy; },
    stamp(d) { const x = d || this.panel; const r = !x.isNew && this.rows.find(y => y.id === x.id); return x.isNew ? '' : r ? JSON.stringify([r.name, r.description, r.color, r.perms, r.active]) : '-'; },
    restore(d) {
      if (d.isNew) this.openNew(); else { const r = this.rows.find(y => y.id === d.id); if (!r) return; this.openEdit(r); }
      if (this.panelOpen) Object.assign(this.panel, d.f);
    },
    discard() { this.panelOpen = false; }
  },
  data() { return { ORIGINAL, COLOURS, BUILTIN_TAG, DEFAULT_LABEL, loading: true, error: '', okMsg: '', rolesDocs: {}, people: {}, accounts: {}, ticketUse: {}, panel: {}, panelOpen: false }; },
  computed: {
    rows() {
      const built = BUILTIN_ROLES.map(id => ({ id, name: ROLE_LABEL[id], builtin: true, active: true, description: this.rolesDocs[id]?.description || BUILTIN_TEXT[id], perms: LOCKED_ROLES.includes(id) ? [] : (PRESETS[id] || []), locked: LOCKED_ROLES.includes(id) }));
      const custom = Object.keys(CUSTOM_ROLES).map(id => ({ id, builtin: false, ...CUSTOM_ROLES[id], perms: PRESETS[id] || [] }));
      // AI Agent (17 Nov 2026): its pages are set here, Base (view) only
      const ai = { id: AI_ROLE, name: ROLE_LABEL[AI_ROLE], builtin: true, isAi: true, active: true, description: BUILTIN_TEXT[AI_ROLE], perms: cleanAiPerms(PRESETS[AI_ROLE] || []) };
      return [...built, ai, ...custom];
    },
    accessRows() { return ACCESS_ROWS; },
    aiRows() { return AI_ROWS; },
    // Who may change what here (28 Dec 2026). KEEP IN STEP WITH match /roles/{rid} in firestore.rules (Draft 1.87).
    isDirectorMe() { return me.role === 'director'; },
    canEdit() { return can(me, 'roles.edit'); },
    panelRow() { return this.rows.find(r => r.id === this.panel.id) || null; },
    readOnly() { return !this.panel.isNew && !!this.panelRow && !this.canChange(this.panelRow); },
    whyReadOnly() {
      if (!this.readOnly) return '';
      if (!this.canEdit) return 'You can see roles but not change them.';
      return this.panel.id === me.role ? 'You can\'t change your own role.' : 'Only a Director can change this role.';
    },
    editorNotes() { return this.panel.isAi ? { ...GROUP_NOTES, ...AI_GROUP_NOTES } : GROUP_NOTES; },
    lockedRows() { return directorGivenLocks(me); },
    // What the role has by its name, whatever is ticked (lib/aircon.js, lib/cleaning-access.js)
    includedRows() {
      const id = this.panel.id;
      if (this.panel.isAi || !id) return {};
      return includedByRole(id, isMaintenanceRole(id));
    },
    copyOptions() {
      if (this.panel.isAi) return [];
      return this.rows.filter(r => !r.locked && !r.isAi && r.active && r.id !== this.panel.id).map(r => ({ value: r.id, label: r.name, perms: r.perms }));
    },
    unsaved() { return this.panel.isNew || this.readOnly || !this.panel.before ? 0 : changedRows(this.panel.isAi ? AI_ROWS : ACCESS_ROWS, this.panel.perms, this.panel.before); }
  },
  async mounted() { await this.load(); },
  methods: {
    cleanPerms, cleanAiPerms,
    canChange(r) { return this.canEdit && (this.isDirectorMe || (!r.isAi && r.id !== me.role)); },
    colourOf(r) { return roleColor(r.id); },
    permCount(r) { const n = pageCount(r.perms); return n ? `${n} pages` : 'None'; },
    async load() {
      this.loading = true; this.error = '';
      try {
        await loadRoleRegistry(true);
        let rs = null, us = null;
        try { rs = await getDocs(collection(db, 'roles')); } catch (e) { this.error = 'The roles collection was refused (' + (e.code || e.message) + '). The published security rules have no roles block that lets you read it.'; }
        try { us = await getDocs(collection(db, 'users')); } catch (e) { this.error = (this.error ? this.error + ' ' : '') + 'The staff list was refused (' + (e.code || e.message) + '), so people counts show 0.'; }
        this.rolesDocs = Object.fromEntries((rs ? rs.docs : []).map(d => [d.id, d.data()]));
        const n = {}; (us ? us.docs : []).forEach(d => { const u = d.data(); if (u.active !== false && u.role) n[u.role] = (n[u.role] || 0) + 1; });
        this.people = n;
        // What is attached to each custom role: every account that has it (turned off or not) and any ticket tagged with it
        const all = {}; (us ? us.docs : []).forEach(d => { const u = d.data(); if (u.role) all[u.role] = (all[u.role] || 0) + 1; });
        this.accounts = all;
        const used = {};
        await Promise.all(Object.entries(this.rolesDocs).filter(([id, v]) => !v.builtin && v.name).map(async ([id, v]) => {
          try { used[id] = !(await getDocs(query(collection(db, 'issues'), where('tags', 'array-contains', v.name), limit(1)))).empty; } catch (e) { used[id] = null; }
        }));
        this.ticketUse = used;
      } catch (e) { this.error = friendlyError(e, 'load the roles'); }
      this.loading = false;
    },
    openNew() { this.panel = { isNew: true, builtin: false, id: '', name: '', description: '', color: COLOURS[4], perms: [], active: true, reason: '', busy: false, error: '', tab: 'details' }; this.panelOpen = true; },
    openEdit(r) {
      if (r.locked) return;
      const clean = r.isAi ? cleanAiPerms : cleanPerms;
      this.panel = { isNew: false, builtin: r.builtin, isAi: !!r.isAi, id: r.id, name: r.name, description: r.builtin ? '' : r.description, color: r.color || COLOURS[4], perms: clean(r.perms), active: r.active, reason: '', busy: false, error: '', tab: 'details', before: clean(r.perms), wasActive: r.active };
      this.panelOpen = true;
    },
    // Delete only when nothing at all uses the role (no account, even turned-off, and no ticket tag); otherwise Disable / Enable
    canDelete(r) { return !r.builtin && !this.accounts[r.id] && this.ticketUse[r.id] === false; },
    rowLabel(r) { return this.canDelete(r) ? 'Delete' : r.active ? 'Disable' : 'Enable'; },
    rowAction(r) { return this.canDelete(r) ? this.removeRole(r) : this.toggleRole(r); },
    async removeRole(r) {
      if (!this.canDelete(r)) return;
      if (!await askConfirm({ title: `Delete ${r.name}?`, message: 'Nothing uses this role. It will be removed for good and the deletion goes in the audit log.', confirmText: 'Delete role', danger: true })) return;
      try {
        const bt = writeBatch(db);
        bt.delete(doc(db, 'roles', r.id));
        bt.set(doc(collection(db, 'auditLog')), { at: serverTimestamp(), uid: me.user.uid, userName: me.name, role: me.role, action: 'role.delete', entity: `roles/${r.id}`, changes: [{ field: 'role', old: r.name, new: null }], reason: 'Role deleted' });
        await bt.commit();
        this.okMsg = `${r.name} deleted.`;
        await this.load();
      } catch (e) { this.error = friendlyError(e, 'delete the role'); }
    },
    // Why a role cannot be turned off ('' = fine). Turning it back on is always allowed.
    whyKept(r) {
      if (r.builtin) return 'Built-in roles cannot be turned off';
      if (!r.active) return '';
      return this.people[r.id] ? `${this.people[r.id]} people still have this role. Move them to another role first` : '';
    },
    async toggleRole(r) {
      if (this.whyKept(r)) return;
      const on = !r.active;
      if (!await askConfirm({ title: `${on ? 'Enable' : 'Disable'} ${r.name}?`, message: on ? 'People can be given this role again and it shows in the lists.' : 'Nobody can be given this role and it disappears from the role lists and ticket tags. You can turn it back on here.', confirmText: on ? 'Enable role' : 'Disable role', danger: !on })) return;
      try {
        const bt = writeBatch(db);
        bt.set(doc(db, 'roles', r.id), { active: on, updatedAt: serverTimestamp(), updatedBy: me.user.uid }, { merge: true });
        bt.set(doc(collection(db, 'auditLog')), { at: serverTimestamp(), uid: me.user.uid, userName: me.name, role: me.role, action: 'role.update', entity: `roles/${r.id}`, changes: [{ field: 'active', old: r.active, new: on }], reason: on ? 'Role enabled' : 'Role disabled' });
        await bt.commit();
        this.okMsg = `${r.name} ${on ? 'enabled' : 'disabled'}.`;
        await this.load();
      } catch (e) { this.error = friendlyError(e, 'change the role'); }
    },
    close() { if (!this.panel.busy) this.panelOpen = false; },
    async save() {
      const p = this.panel; p.error = '';
      if (this.readOnly) return;
      const name = p.name.trim();
      if (!name) return p.tab = 'details', p.error = 'Enter a role name.';
      let id = p.id;
      if (p.isNew) {
        id = slug(name);
        if (!id) return p.tab = 'details', p.error = 'Use letters or numbers in the role name.';
        if (BUILTIN_ROLES.includes(id) || id === AI_ROLE || this.rolesDocs[id] || this.rows.some(r => r.name.toLowerCase() === name.toLowerCase())
          || Object.values(BUILTIN_TAG).some(w => w.toLowerCase() === name.toLowerCase())) return p.tab = 'details', p.error = 'A role with this name already exists.';   // also a built-in's saved word, e.g. "Finance"
      } else {
        if (!p.reason.trim()) return p.tab = 'details', p.error = 'Add a short reason. It goes in the audit log.';
        // A name must not match another role's (shown name or a built-in's saved word)
        const clash = this.rows.some(r => r.id !== id && r.name.toLowerCase() === name.toLowerCase())
          || Object.entries(BUILTIN_TAG).some(([k, w]) => k !== id && w.toLowerCase() === name.toLowerCase());
        if (clash) return p.tab = 'details', p.error = 'Another role already uses this name.';
        if (!p.builtin && !p.active && p.wasActive && this.people[id]) return p.tab = 'details', p.error = `${this.people[id]} people still have this role. Move them to another role on Staff accounts first.`;
      }
      const perms = p.isAi ? cleanAiPerms(p.perms) : cleanPerms(p.perms);
      const changes = [];
      if (p.isNew) changes.push({ field: 'role', old: null, new: name });
      else {
        if (!samePerms(perms, p.before)) changes.push({ field: 'perms', old: p.before, new: perms });
        if (p.builtin && name !== ROLE_LABEL[id]) changes.push({ field: 'name', old: ROLE_LABEL[id], new: name });
        if (!p.builtin && p.active !== p.wasActive) changes.push({ field: 'active', old: p.wasActive, new: p.active });
        if (!p.builtin && (name !== ROLE_LABEL[id] || p.description !== (CUSTOM_ROLES[id]?.description || '') || p.color !== (CUSTOM_ROLES[id]?.color || ''))) changes.push({ field: 'details', old: null, new: '(changed)' });
        if (!changes.length) { this.panelOpen = false; return; }
      }
      p.busy = true;
      try {
        const b = writeBatch(db);
        const data = p.isAi ? { builtin: true, perms, updatedAt: serverTimestamp(), updatedBy: me.user.uid }   // AI Agent: pages only
          : p.builtin
          ? { builtin: true, perms, name, updatedAt: serverTimestamp(), updatedBy: me.user.uid }
          : { name, description: p.description.trim(), color: p.color, perms, active: p.active, builtin: false, updatedAt: serverTimestamp(), updatedBy: me.user.uid, ...(p.isNew ? { createdAt: serverTimestamp(), createdBy: me.user.uid } : {}) };
        b.set(doc(db, 'roles', id), data, { merge: true });
        b.set(doc(collection(db, 'auditLog')), {
          at: serverTimestamp(), uid: me.user.uid, userName: me.name, role: me.role,
          action: p.isNew ? 'role.create' : 'role.update', entity: `roles/${id}`, changes, reason: p.isNew ? 'New role' : p.reason.trim()
        });
        await b.commit();
        this.okMsg = p.isNew ? `${name} created. Add people to it on Staff accounts.` : `${name} saved. Changes reach people the next time they open a page.`;
        this.panelOpen = false;
        await this.load();
      } catch (e) { p.error = friendlyError(e, 'save the role'); }
      p.busy = false;
    }
  }
};
</script>

<style scoped>
/* Tabbed popup (16 Nov 2026): same height on both tabs, only the content changes */
.drawer.sp-fixed { height: min(820px, 90dvh); }
@media (min-width: 721px) { .drawer.sp-wide { width: 56rem; } }
.unsaved { margin-right: auto; align-self: center; font-size: 12px; color: var(--muted); }
.sp-tabs { margin: 0; padding: 0 24px; flex: none; }   /* stays put; only the content below scrolls */
.name-btn { border: 0; background: none; padding: 0; font: inherit; color: var(--text); cursor: pointer; text-align: left; overflow-wrap: anywhere; }
.roles-table { table-layout: fixed; width: 100%; }
.roles-table td, .roles-table th { white-space: normal; overflow-wrap: anywhere; vertical-align: middle; }
.roles-table .c-role { width: 24%; } .roles-table .c-people { width: 90px; } .roles-table .c-pages { width: 120px; }
.roles-table .c-status { width: 120px; } .roles-table .c-acts { width: 190px; }
.role-cell { display: flex; align-items: flex-start; gap: 8px; }
.role-cell .dot { flex: none; margin: 5px 0 0; }
.role-name { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.name-btn:hover { text-decoration: underline; }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; }
.swatches { display: flex; gap: 8px; flex-wrap: wrap; }
.swatch { width: 28px; height: 28px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; }
.swatch.custom { position: relative; display: grid; place-items: center; border: 2px dashed var(--border); color: var(--muted); font-size: 18px; overflow: hidden; background: var(--surface); }
.swatch.custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.swatch.on { outline: 2px solid var(--accent); outline-offset: 2px; }
.perm-top { display: flex; justify-content: space-between; align-items: center; }
.act-pill:disabled { opacity: .4; cursor: not-allowed; background: none; border-color: var(--border); color: var(--muted); }
.row-acts { white-space: nowrap; }
@media (max-width: 600px) { .m-dot { display: inline-block; margin-right: 6px; } .m-role-act { justify-self: start; margin-top: 4px; } .mc-title .tag { margin-left: 6px; } }
</style>
