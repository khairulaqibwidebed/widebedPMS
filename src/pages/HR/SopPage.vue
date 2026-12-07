<template>
  <main class="content soft-page" id="sop">
    <div class="page-head">
      <div><h1>{{ cfg.title }}</h1><div class="sub">{{ cfg.sub }}</div></div>
      <div class="head-tools">
        <span class="chip" v-show="!canEdit">View only</span>
        <RouterLink v-if="$route.meta.sop === 'advance'" class="btn btn-primary" to="/HR/salary-advance">Salary Advance form</RouterLink>
        <template v-if="canEdit"><label class="btn btn-outline-brand" :class="{ disabled: busy || loading }">{{ up.on ? `Uploading ${up.pct}%` : 'Upload document' }}<input type="file" hidden @change="upload($event)"></label></template>
        <button class="btn btn-primary" v-show="canEdit && !editing" :disabled="loading" @click="startEdit()">Edit SOP</button>
      </div>
    </div>
    <div class="notice error" v-show="loadErr">{{ loadErr }}</div>
    <div class="loading-bar" v-show="loading"></div>
    <div class="side-grid">
      <section class="card">
        <div class="card-head"><h2>{{ cfg.stepsTitle }}</h2><span class="help">{{ data.editedBy ? `Last edited by ${data.editedBy} · ${data.editedOn}` : 'Starter text, not edited yet' }}</span></div>
        <template v-if="!editing">
          <div>
            <ol class="sop-steps"><li v-for="(st, i) in data.steps" :key="i"><span class="sop-num">{{ i + 1 }}</span><span>{{ st }}</span></li></ol>
            <p class="help" style="margin:10px 0 0" v-show="!loading && !saved">Starter text. HR types the real SOP; the first save keeps it for all staff.</p>
          </div>
        </template>
        <template v-if="editing">
          <div>
            <div class="sop-edit" v-for="(st, i) in draft" :key="i"><span class="sop-num">{{ i + 1 }}</span>
              <textarea class="input" rows="2" v-model="draft[i]" :aria-label="`Step ${i + 1}`"></textarea>
              <button class="icon-btn" @click="draft.splice(i, 1)" aria-label="Remove step">×</button></div>
            <button class="btn btn-sm" @click="draft.push('')">+ Add step</button>
            <div class="field" style="margin-top:14px"><label for="sopWhy">Reason for the change (saved in the log)</label>
              <input class="input" id="sopWhy" v-model="reason" placeholder="e.g. New working hours from November"></div>
            <div class="notice error" v-show="err">{{ err }}</div>
            <div class="actions"><button class="btn btn-primary" :disabled="busy" @click="saveEdit()">{{ busy ? 'Saving…' : 'Save SOP' }}</button><button class="btn" @click="editing = false">Cancel</button></div>
          </div>
        </template>
      </section>
      <div class="stack" style="gap:20px">
        <section class="card">
          <div class="card-head"><h2>Documents</h2><span class="chip">{{ `${data.docs.length} file${data.docs.length === 1 ? '' : 's'}` }}</span></div>
          <div class="doc-list">
            <div class="doc-row" v-for="(d, i) in data.docs" :key="d.name + i">
              <span class="doc-badge">{{ ext(d.name) }}</span>
              <div class="doc-name"><b>{{ d.name }}</b><small>{{ `Added by ${d.by} · ${d.on}` }}</small></div>
              <div class="act" @keydown.esc="menu = -1">
                <button class="ico-btn" title="Actions" aria-label="Actions" :aria-expanded="menu === i" @click.stop="menu = menu === i ? -1 : i"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button>
                <div class="act-menu" v-if="menu === i" @click.stop>
                  <button v-if="d.fileId" @click="menu = -1; $refs.viewer.open({ name: d.name, id: d.fileId, url: d.url, kind: 'sops' })"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>View</button>
                  <button @click="menu = -1; download(d)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 20h16"/></svg>Download</button>
                  <button class="danger" v-show="canEdit" :disabled="busy" @click="menu = -1; removeDoc(i)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>Remove</button>
                </div>
              </div>
            </div>
            <div class="empty" v-show="!data.docs.length">No documents yet.</div>
          </div>
          <template v-if="canEdit">
            <div class="sop-prog" v-if="up.on"><div class="sop-prog-top"><b>{{ up.pct < 100 ? 'Uploading' : 'Saving' }} {{ up.name }}</b><span>{{ up.pct }}%</span></div><div class="sop-bar"><span :style="{ width: up.pct + '%' }"></span></div><small>Please keep this page open until it finishes.</small></div>
            <label v-else class="filedrop sop-drop" :class="{ drag: up.drag }" @dragover.prevent="up.drag = true" @dragleave.self="up.drag = false" @drop.prevent="up.drag = false; upload({ target: { files: $event.dataTransfer.files, value: '' } })"><input type="file" hidden @change="upload($event)"><b>Upload document</b>PDF, Word, Excel or images, up to 4 MB · drop a file here or click · staff can download</label>
          </template>
          <p class="help" style="margin:10px 0 0">Files are saved to the company Google Drive (up to 4 MB each); the PMS keeps only the link.</p>
        </section>
        <section class="card" v-show="data.log.length">
          <div class="card-head"><h2>Change log</h2></div>
          <div class="rows"><div class="row" v-for="(l, i) in data.log.slice(0, 6)" :key="i"><span>{{ l.what }}</span><span class="r">{{ l.when }}</span></div></div>
        </section>
      </div>
    </div>
    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// HR SOP pages (Attendance, Advance, Allowance, Claim SOCSO). One component, four addresses: the route's meta.sop picks the SOP.
// SOP pages only explain the rules (clock-in happens outside the PMS). Everyone can read and download;
// only HR edits (Director too, full access) and every edit is logged. HR is not a login yet, so Director edits and Finance views.
// Each SOP is sops/{key}: steps, document list, a short change log, updatedAt/updatedBy. Until the first save the
// starter text from sops.js shows; the first save creates the document. Files will sit in the company Google Drive.
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit, friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';
import { SOPS } from './sops.js';
import FileViewer from '@/components/FileViewer.vue';
import { uploadForLink, downloadFile } from '@/lib/drive.js';

const me = useSession();

const fmt = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => fmt(new Date());
const LOG_MAX = 20;

export default {
  components: { FileViewer },
  data() {
    const key = this.$route.meta.sop;
    const cfg = SOPS[key];
    // Starter content until HR saves the SOP for the first time.
    const seed = { steps: [...cfg.steps], editedBy: '', editedOn: '', log: [], docs: cfg.docs.map(([name, on]) => ({ name, on, by: 'HR' })) };
    return { key, cfg, data: seed, saved: false, loading: true, loadErr: '', busy: false, menu: -1, up: { on: false, pct: 0, name: '', drag: false },
      canEdit: ['director', 'hr'].includes(me.role), editing: false, draft: [], reason: '', err: '' };
  },
  beforeUnmount() { document.removeEventListener('click', this.closeMenu); },
  async mounted() {
    document.addEventListener('click', this.closeMenu);
    try {
      const snap = await getDoc(doc(db, 'sops', this.key));
      if (snap.exists()) {
        const d = snap.data();
        this.data = { steps: d.steps || [], docs: d.docs || [], log: d.log || [], editedBy: d.updatedBy || '',
          editedOn: d.updatedAt?.toDate ? fmt(d.updatedAt.toDate()) : '' };
        this.saved = true;
      }
    } catch (e) { this.loadErr = friendlyError(e, 'load this SOP'); }
    this.loading = false;
  },
  methods: {
    closeMenu() { this.menu = -1; },
    toast,
    ext(n) { return (n.split('.').pop() || '').toUpperCase().slice(0, 4); },
    // Writes the whole SOP (the first save creates sops/{key}) with its audit entry. Returns true when saved.
    async save(what, action, next, reason = '') {
      this.busy = true;
      try {
        const log = [{ what: `${what} · ${me.name}`, when: today() }, ...this.data.log].slice(0, LOG_MAX);
        const batch = writeBatch(db);
        batch.set(doc(db, 'sops', this.key), { steps: next.steps, docs: next.docs, log,
          updatedAt: serverTimestamp(), updatedBy: me.name, updatedByUid: me.user.uid });
        audit(batch, me, { action, entity: `sops/${this.key}`, changes: [{ field: 'sop', old: null, new: what }], reason });
        await batch.commit();
        this.data = { ...next, log, editedBy: me.name, editedOn: today() }; this.saved = true;
        return true;
      } catch (e) { toast.error(friendlyError(e, 'save the SOP')); return false; }
      finally { this.busy = false; }
    },
    startEdit() { this.draft = [...this.data.steps]; this.reason = ''; this.err = ''; this.editing = true; },
    async saveEdit() {
      const steps = this.draft.map(s => s.trim()).filter(Boolean);
      if (!steps.length) return this.err = 'Keep at least one step.';
      if (!this.reason.trim()) return this.err = 'Add a short reason. It goes in the change log.';
      if (await this.save(`Edited the steps: ${this.reason.trim()}`, 'sop.update', { steps, docs: this.data.docs }, this.reason.trim())) {
        this.editing = false; toast('SOP saved.');
      }
    },
    async upload(e) {
      const f = e.target.files[0]; e.target.value = '';
      if (!f || this.busy) return;
      if (f.size > 4 * 1024 * 1024) return toast.error('Files must be 4 MB or less.');
      this.busy = true; this.up = { on: true, pct: 0, name: f.name, drag: false };
      let up;
      try { [up] = await uploadForLink('sops', [f], p => { this.up.pct = Math.round(p * 100); }, this.$route.meta.sop, this.cfg.title); } catch (err) { this.busy = false; this.up.on = false; return toast.error(err.message); }
      this.up.pct = 100; this.busy = false;
      const docs = [{ name: f.name, on: today(), by: me.name, fileId: up.id, url: up.url }, ...this.data.docs];
      if (await this.save(`Added ${f.name}`, 'sop.docAdd', { steps: this.data.steps, docs })) toast(`${f.name} added.`);
      this.up.on = false;
    },
    async download(d) {
      if (!d.fileId) return toast('This starter file has no upload yet. HR can upload it above.');
      try { await downloadFile('sops', d.fileId, d.name); } catch (err) { toast(err.message); }
    },
    async removeDoc(i) {
      const d = this.data.docs[i];
      const docs = this.data.docs.filter((_, j) => j !== i);
      if (await this.save(`Removed ${d.name}`, 'sop.docRemove', { steps: this.data.steps, docs })) toast(`${d.name} removed.`);
    }
  }
};
</script>

<style scoped>
.ico-btn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--accent); cursor: pointer; flex: none; }
.act { position: relative; flex: none; }
.act-menu { position: absolute; right: 0; top: 38px; z-index: 20; min-width: 140px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,.14); padding: 6px; display: flex; flex-direction: column; }
.act-menu button { display: flex; align-items: center; gap: 10px; text-align: left; background: none; border: 0; border-radius: 6px; padding: 8px 10px; font-size: 13px; font-weight: 500; color: var(--text); cursor: pointer; }
.act-menu button.danger { color: var(--danger); }
@media (hover: hover) { .act-menu button:hover:not(:disabled) { background: var(--accent-soft); color: var(--accent); } .act-menu button.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger) 12%, transparent); color: var(--danger); } }
.ico-btn.danger { color: var(--muted); }
@media (hover: hover) { .ico-btn:hover:not(:disabled) { background: var(--accent-soft); border-color: var(--accent); } .ico-btn.danger:hover:not(:disabled) { color: var(--danger); border-color: var(--danger); background: #fdecea; } }
.ico-btn:disabled { opacity: .5; }
.sop-prog { border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; background: var(--accent-soft); font-size: 13px; }
.sop-prog-top { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; overflow-wrap: anywhere; }
.sop-bar { height: 8px; border-radius: 8px; background: var(--surface); overflow: hidden; }
.sop-bar span { display: block; height: 100%; background: var(--accent); transition: width .2s; }
.sop-prog small { display: block; margin-top: 8px; color: var(--muted); }
.sop-drop.drag { border-color: var(--accent); background: var(--accent-soft); }
    .btn-outline-brand { border: 1.5px solid var(--accent); color: var(--accent); cursor: pointer; }
    .btn-outline-brand:hover { background: var(--accent-soft); }
  .sop-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  .sop-steps li, .sop-edit { display: flex; gap: 12px; align-items: flex-start; font-size: 13px; }
  .sop-num { flex: none; width: 22px; height: 22px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: 11px; font-weight: 700; display: grid; place-items: center; }
  .sop-edit { margin-bottom: 10px; } .sop-edit textarea { height: auto; min-height: 52px; }
  .doc-list { display: grid; }
  .doc-row { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .doc-badge { flex: none; width: 34px; height: 34px; border-radius: 6px; background: var(--accent-soft); color: var(--accent); font-size: 9px; font-weight: 700; display: grid; place-items: center; }
  .doc-name { flex: 1; min-width: 0; font-size: 13px; overflow-wrap: anywhere; } .doc-name b { font-weight: 500; display: block; } .doc-name small { color: var(--muted); font-size: 11px; }
  .doc-remove { background: none; border: 0; padding: 0; color: var(--muted); font-size: 12px; }
  #sop .side-grid { grid-template-columns: minmax(0,1fr) 380px; }
  @media (max-width: 1000px) { #sop .side-grid { grid-template-columns: minmax(0,1fr); } }
  .sop-drop { margin-top: 12px; } .sop-drop b { color: var(--accent); }
</style>
