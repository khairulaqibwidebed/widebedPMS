<template>
  <main class="content">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="page-head">
      <div>
        <h1>Agreement Setup</h1>
        <div class="sub">Build the forms staff fill in, upload agreement templates (PDF) and place the fields on them.</div>
      </div>
      <div class="head-tools"><AgreementGuide page="setup" admin /></div>
    </div>

    <div class="notice warn" v-if="!driveReady()">Google Drive isn't connected yet, so templates and files can't be uploaded. Follow apps-script/SETUP.md, then add VITE_AGREEMENTS_DRIVE_URL.</div>

    <section class="card setup-card setup-group">
<div class="group-row">
        <button class="group-head" type="button" @click="toggle('masters')" :aria-expanded="String(isOpen('masters'))">
          <span class="chev" :class="{ open: isOpen('masters') }">›</span>
          <b>1. Master files</b> <small class="muted">Word / Google Docs</small>
          <span class="count">{{ masters.length }}</span>
        </button>
        <button class="btn btn-primary btn-sm" :disabled="!driveReady()" @click="addMaster = { source: 'word', name: '', file: null, url: '', error: '' }">+ Add master file</button>
      </div>
      <div class="group-body" v-show="isOpen('masters')">
      <p class="card-intro">Your original agreements, kept in the Drive folder "Master File (DO NOT EDIT)". Edit them through a working copy in Google Docs, then turn them into templates.</p>
      <div class="table-wrap">
        <table class="table hover-rows">
          <thead><tr><th>Master file</th><th class="num">Templates</th><th>Status</th><th>Last changed</th><th></th></tr></thead>
          <tbody>
            <tr v-for="m in masters" :key="m.id">
              <td><RouterLink class="setup-name" :to="'/Agreements/setup/master/' + m.id">{{ m.name }}</RouterLink></td>
              <td class="num">{{ templates.filter(t => t.masterId === m.id).length }}</td>
              <td><span class="pill" :class="m.editing ? 'amber' : 'green'">{{ m.editing ? 'Being edited by ' + m.editing.byName : 'Ready' }}</span></td>
              <td class="muted">{{ when(m.updatedAt) }}</td>
              <!-- 25 Nov 2026 (Khairul): one line of actions: a neutral main button, then an icon (masters) or a ⋯ menu (forms, templates) -->
              <td class="setup-acts-td"><div class="setup-acts">
                <RouterLink class="st-btn" :to="'/Agreements/setup/master/' + m.id"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>Open / edit</RouterLink>
                <button type="button" class="st-icon st-del" aria-label="Archive" title="Archive" @click="archive('master', m)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/></svg></button>
              </div></td>
            </tr>
            <SkeletonRows v-if="loading && !masters.length" table :cols="5" />
            <tr v-if="!loading && !masters.length"><td colspan="5" class="muted">No master files yet. Add a Word file or a Google Docs link.</td></tr>
          </tbody>
        </table>
      </div>
      </div>
    </section>

    <section class="card setup-card setup-group">
<div class="group-row">
        <button class="group-head" type="button" @click="toggle('forms')" :aria-expanded="String(isOpen('forms'))">
          <span class="chev" :class="{ open: isOpen('forms') }">›</span>
          <b>2. Forms</b>
          <span class="count">{{ forms.length }}</span>
        </button>
        <button class="btn btn-primary btn-sm" @click="ask = { kind: 'newForm', starter: '' }">+ New form</button>
      </div>
      <div class="group-body" v-show="isOpen('forms')">
      <p class="card-intro">The questions staff answer. Each form has its own records table and can have several templates.</p>
      <div class="table-wrap">
        <table class="table hover-rows">
          <thead><tr><th>Form</th><th class="num">Fields</th><th class="num">Formulas</th><th class="num">Templates</th><th>Renewal</th><th>Last changed</th><th></th></tr></thead>
          <tbody>
            <tr v-for="f in forms" :key="f.id">
              <td><RouterLink class="setup-name" :to="'/Agreements/setup/form/' + f.id">{{ f.name }}</RouterLink></td>
              <td class="num">{{ f.fields.filter(x => !['section', 'note'].includes(x.type)).length }}</td>
              <td class="num">{{ f.fields.filter(x => x.type === 'formula').length }}</td>
              <td class="num">{{ templates.filter(t => t.formId === f.id).length }}</td>
              <td><button type="button" class="pill st-rn" :class="f.renewal?.on ? 'green' : 'grey'" title="Renewal settings" @click="renewalFor = f">{{ f.renewal?.on ? 'Reminders on' : 'Off' }}</button></td>
              <td class="muted">{{ when(f.updatedAt) }}</td>
              <td class="setup-acts-td"><div class="setup-acts">
                <RouterLink class="st-btn" :to="'/Agreements/setup/form/' + f.id"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>Edit fields</RouterLink>
                <button type="button" class="st-more" :class="{ on: rowMenu && rowMenu.item === f }" aria-label="More actions" title="More actions" aria-haspopup="menu" :aria-expanded="String(!!rowMenu && rowMenu.item === f)" @click.stop="openMenu($event, 'form', f)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>
              </div></td>
            </tr>
            <SkeletonRows v-if="loading && !forms.length" table :cols="7" />
            <tr v-if="!loading && !forms.length"><td colspan="7" class="muted">No forms yet. Start from the tenancy forms in your sheet or a blank one.</td></tr>
          </tbody>
        </table>
      </div>
      </div>
    </section>

    <section class="card setup-card setup-group">
<div class="group-row">
        <button class="group-head" type="button" @click="toggle('templates')" :aria-expanded="String(isOpen('templates'))">
          <span class="chev" :class="{ open: isOpen('templates') }">›</span>
          <b>3. Agreement templates</b>
          <span class="count">{{ templates.length }}</span>
        </button>
        <button class="btn btn-primary btn-sm" :disabled="!forms.length || !driveReady()" @click="upload = { source: masters.length ? 'master' : 'pdf', masterId: masters[0]?.id || '', name: masters[0]?.name || '', formId: forms[0]?.id, file: null, error: '' }">+ New template</button>
      </div>
      <div class="group-body" v-show="isOpen('templates')">
      <p class="card-intro">The agreement as a PDF (from a master file or an uploaded PDF). Open it and drag the form's fields onto the page.</p>
      <div class="table-wrap">
        <table class="table hover-rows">
          <thead><tr><th>Template</th><th>Form</th><th>File</th><th class="num">Pages</th><th class="num">Fields placed</th><th>Last changed</th><th></th></tr></thead>
          <tbody>
            <tr v-for="t in templates" :key="t.id">
              <td><RouterLink class="setup-name" :to="'/Agreements/setup/template/' + t.id">{{ t.name }}</RouterLink></td>
              <td>{{ formName(t.formId) }}</td>
              <td class="muted"><template v-if="t.masterId"><Icon name="file" /> {{ masterName(t.masterId) }}</template><template v-else>{{ t.fileName }}</template> <span class="tag">v{{ t.version }}</span></td>
              <td class="num">{{ t.pages.length }}</td>
              <td class="num">{{ (t.mappings || []).length }}</td>
              <td class="muted">{{ when(t.updatedAt) }}</td>
              <td class="setup-acts-td"><div class="setup-acts">
                <RouterLink class="st-btn" :to="'/Agreements/setup/template/' + t.id"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/></svg>Place fields</RouterLink>
                <button type="button" class="st-more" :class="{ on: rowMenu && rowMenu.item === t }" aria-label="More actions" title="More actions" aria-haspopup="menu" :aria-expanded="String(!!rowMenu && rowMenu.item === t)" @click.stop="openMenu($event, 'template', t)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>
              </div></td>
            </tr>
            <SkeletonRows v-if="loading && !templates.length" table :cols="7" />
            <tr v-if="!loading && !templates.length"><td colspan="7" class="muted">No templates yet.</td></tr>
          </tbody>
        </table>
      </div>
      </div>
    </section>

    <section class="card setup-card setup-group setup-help">
      <div class="group-row">
        <button class="group-head" type="button" @click="toggle('help')" :aria-expanded="String(isOpen('help'))">
          <span class="chev" :class="{ open: isOpen('help') }">›</span>
          <b>How it works</b>
        </button>
      </div>
      <ol class="group-body" v-show="isOpen('help')">
        <li><b>Form:</b> add the questions (text, money, dates, dropdowns, signatures…) and formulas such as <code>[Monthly Rental] * 2</code>.</li>
        <li><b>Master file:</b> add your Word / Google Docs agreement. Edit its wording any time in Google Docs.</li>
        <li><b>Template:</b> make a template from the master file (or upload a PDF) and link it to the form.</li>
        <li><b>Place fields:</b> drag each field onto the page where its answer should print. Formula answers can be placed too.</li>
        <li><b>Fill in:</b> staff fill the form under Agreements, or send a fill-in link so tenants and landlords fill in and sign it themselves.</li>
        <li><b>Generate:</b> pick a record and a template to download the finished PDF. A copy is kept in Google Drive.</li>
      </ol>
    </section>

    <!-- New form -->
    <NameDialog v-if="ask && ask.kind === 'newForm'" title="New form" label="Form name" :value="starterName(ask.starter)" confirm="Create form" @close="ask = null" @done="makeForm">
      <div class="field">
        <label for="starter">Start from</label>
        <select id="starter" class="input select" v-model="ask.starter">
          <option value="">A blank form</option>
          <option v-for="s in STARTERS" :key="s.key" :value="s.key">{{ s.name }} ({{ s.fields.filter(x => x.type !== 'section').length }} fields from your sheet)</option>
        </select>
      </div>
    </NameDialog>
    <div class="st-menu" v-if="rowMenu" role="menu" :style="{ top: rowMenu.top != null ? rowMenu.top + 'px' : 'auto', bottom: rowMenu.bottom != null ? rowMenu.bottom + 'px' : 'auto', right: rowMenu.right + 'px' }" v-click-outside="closeMenu">
      <template v-if="rowMenu.kind === 'form'">
        <button type="button" role="menuitem" @click="pick(() => renewalFor = rowMenu.item)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>Renewal</button>
        <button type="button" role="menuitem" @click="pick(() => ask = { kind: 'renameForm', item: rowMenu.item })"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>Rename</button>
        <button type="button" role="menuitem" @click="pick(() => copyForm(rowMenu.item))"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>Duplicate</button>
      </template>
      <template v-else>
        <button type="button" role="menuitem" @click="pick(() => ask = { kind: 'renameTemplate', item: rowMenu.item })"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>Rename</button>
        <button type="button" role="menuitem" @click="pick(() => copyTemplate(rowMenu.item))"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>Duplicate</button>
      </template>
      <hr>
      <button type="button" role="menuitem" class="st-menu-del" @click="pick(() => archive(rowMenu.kind, rowMenu.item))"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/></svg>Archive</button>
    </div>
    <NameDialog v-if="ask && ask.kind === 'renameForm'" title="Rename form" label="Form name" :value="ask.item.name" @close="ask = null" @done="n => rename('form', ask.item, n)" />
    <NameDialog v-if="ask && ask.kind === 'renameTemplate'" title="Rename template" label="Template name" :value="ask.item.name" @close="ask = null" @done="n => rename('template', ask.item, n)" />
    <RenewalSettings v-if="renewalFor" :form="renewalFor" @close="renewalFor = null"
      @saved="r => { renewalFor.renewal = r; flash(r.on ? 'Renewal reminders are on for ' + renewalFor.name + '.' : 'Renewal reminders are off for ' + renewalFor.name + '.'); renewalFor = null; }" />
    <ConfirmDialog v-if="ask && ask.kind === 'confirm'" :title="ask.title" :text="ask.text" :confirm="ask.confirm" danger @close="ask = null" @ok="ask.run(); ask = null" />

    <!-- Upload a template -->
    <div class="modal-back" v-if="upload" @click.self="!busy && (upload = null)" v-esc="() => { !busy && (upload = null) }">
      <form class="modal" role="dialog" aria-label="Upload template" @submit.prevent="doUpload">
        <h2>New agreement template</h2>
        <div class="notice error" v-if="upload.error">{{ upload.error }}</div>
        <div class="seg" role="radiogroup" aria-label="Where the template comes from">
          <button type="button" :class="{ on: upload.source === 'master' }" @click="upload.source = 'master'">Use a master file</button>
          <button type="button" :class="{ on: upload.source === 'pdf' }" @click="upload.source = 'pdf'">Upload a PDF</button>
        </div>
        <div class="field" v-if="upload.source === 'master'">
          <label for="tplMaster">Master file</label>
          <select id="tplMaster" class="input select" v-model="upload.masterId" required>
            <option v-for="m in masters" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
          <span class="help" v-if="!masters.length">No master files yet. Add one in section 1 first.</span>
          <span class="help" v-else>The master's current wording is turned into a PDF. Update it later from the master file page.</span>
        </div>
        <div class="field" v-else>
          <label for="tplFile">PDF file</label>
          <input id="tplFile" class="input" type="file" accept="application/pdf,.pdf" @change="pickFile" required>
          <span class="help">Up to 15 MB. For a Word file, add it as a master file instead.</span>
        </div>
        <div class="field">
          <label for="tplName">Template name</label>
          <input id="tplName" class="input" v-model="upload.name" required placeholder="e.g. General Tenancy Agreement 2026">
        </div>
        <div class="field">
          <label for="tplForm">Form it uses</label>
          <select id="tplForm" class="input select" v-model="upload.formId"><option v-for="f in forms" :key="f.id" :value="f.id">{{ f.name }}</option></select>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" :disabled="busy" @click="upload = null">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="busy || (upload.source === 'pdf' ? !upload.file : !upload.masterId) || !upload.name.trim()">{{ busy ? 'Preparing…' : 'Create and place fields' }}</button>
        </div>
      </form>
    </div>

    <!-- Add a master file -->
    <div class="modal-back" v-if="addMaster" @click.self="!busy && (addMaster = null)" v-esc="() => { !busy && (addMaster = null) }">
      <form class="modal" role="dialog" aria-label="Add master file" @submit.prevent="doAddMaster">
        <h2>Add a master file</h2>
        <div class="notice error" v-if="addMaster.error">{{ addMaster.error }}</div>
        <div class="seg" role="radiogroup" aria-label="Source">
          <button type="button" :class="{ on: addMaster.source === 'word' }" @click="addMaster.source = 'word'">Upload a Word file</button>
          <button type="button" :class="{ on: addMaster.source === 'gdoc' }" @click="addMaster.source = 'gdoc'">Google Docs link</button>
        </div>
        <div class="field" v-if="addMaster.source === 'word'">
          <label for="mWord">Word file (.docx)</label>
          <input id="mWord" class="input" type="file" accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword" @change="pickWord" required>
          <span class="help">It becomes a Google Doc so it can be edited online. Up to 15 MB.</span>
        </div>
        <div class="field" v-else>
          <label for="mUrl">Google Docs link</label>
          <input id="mUrl" class="input" v-model="addMaster.url" placeholder="https://docs.google.com/document/d/…" required>
          <span class="help">Share the document with the company Google account first. A copy is made; the original stays where it is.</span>
        </div>
        <div class="field">
          <label for="mName">Name</label>
          <input id="mName" class="input" v-model="addMaster.name" required placeholder="e.g. General Tenancy Agreement">
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" :disabled="busy" @click="addMaster = null">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="busy || !addMaster.name.trim() || (addMaster.source === 'word' ? !addMaster.file : !addMaster.url.trim())">{{ busy ? 'Adding…' : 'Add master file' }}</button>
        </div>
      </form>
    </div>
  </main>
</template>

<script setup>
// Agreement setup: forms and templates. Needs the "Agreement setup" tick (Directors always have it).
import AgreementGuide from '@/components/agreements/AgreementGuide.vue';
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import NameDialog from '@/components/agreements/NameDialog.vue';
import ConfirmDialog from '@/components/agreements/ConfirmDialog.vue';
import RenewalSettings from '@/components/agreements/RenewalSettings.vue';
import { listForms, listTemplates, createForm, saveForm, createTemplate, saveTemplate, audit, millis, listMasters, createMaster, saveMaster } from '@/lib/agreements/data.js';
import { STARTERS, starterFields } from '@/lib/agreements/starters.js';
import { uploadTemplateFile, templateFromMaster } from '@/lib/agreements/templates.js';
import { driveReady, importMaster } from '@/lib/agreements/drive.js';
import { newId } from '@/lib/agreements/fields.js';
import './agreements.css';

const router = useRouter();
const loading = ref(true), busy = ref(false), error = ref(''), okMsg = ref('');
const forms = ref([]), templates = ref([]), masters = ref([]), ask = ref(null), upload = ref(null), addMaster = ref(null), renewalFor = ref(null);
// Which drop-down sections are open, remembered in this browser (all open at first).
// 25 Nov 2026 (Khairul): the ⋯ menu on form and template rows. Fixed to the screen under the button; closes on scroll.
const rowMenu = ref(null);
function openMenu(e, kind, item) {
  if (rowMenu.value?.item === item) { rowMenu.value = null; return; }
  const r = e.currentTarget.getBoundingClientRect(), H = 170;
  const up = r.bottom + 6 + H > window.innerHeight;   // near the bottom: open upwards, pinned by its bottom edge so it sits right on the button
  rowMenu.value = { kind, item, top: up ? null : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : null, right: Math.max(8, window.innerWidth - r.right) };
}
const closeMenu = () => { rowMenu.value = null; };
const pick = fn => { fn(); rowMenu.value = null; };
const onScroll = () => { if (rowMenu.value) rowMenu.value = null; };
const onKey = e => { if (e.key === 'Escape') onScroll(); };
onMounted(() => { window.addEventListener('scroll', onScroll, true); window.addEventListener('keydown', onKey); });
onBeforeUnmount(() => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('keydown', onKey); });

const OPEN_KEY = 'wb.agreementSetupClosed';
const closed = ref((() => { try { const v = JSON.parse(localStorage.getItem(OPEN_KEY)); return Array.isArray(v) ? v : []; } catch (_) { return []; } })());
const isOpen = k => !closed.value.includes(k);
function toggle(k) {
  closed.value = isOpen(k) ? [...closed.value, k] : closed.value.filter(x => x !== k);
  try { localStorage.setItem(OPEN_KEY, JSON.stringify(closed.value)); } catch (_) {}
}
const masterName = id => masters.value.find(m => m.id === id)?.name || 'Master file';
const when = t => { const ms = millis(t); return ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; };
const formName = id => forms.value.find(f => f.id === id)?.name || 'Archived form';
const starterName = key => STARTERS.find(s => s.key === key)?.name || 'New form';
const flash = m => { okMsg.value = m; error.value = ''; setTimeout(() => { if (okMsg.value === m) okMsg.value = ''; }, 4000); };
const fail = (e, what) => { console.error(e); error.value = e.code === 'permission-denied' ? `You don't have permission to ${what}.` : `Could not ${what}: ${e.message}`; };

async function load() {
  try { [forms.value, templates.value, masters.value] = await Promise.all([listForms(), listTemplates(), listMasters()]); }
  catch (e) { fail(e, 'load the setup'); }
  loading.value = false;
}
onMounted(load);

async function makeForm(name) {
  const starter = ask.value.starter;
  ask.value = null; busy.value = true;
  try { const id = await createForm(name, starter ? starterFields(starter) : []); router.push('/Agreements/setup/form/' + id); }
  catch (e) { fail(e, 'create the form'); busy.value = false; }
}
async function copyForm(f) {
  busy.value = true;
  try { await createForm(f.name + ' (copy)', JSON.parse(JSON.stringify(f.fields))); await load(); flash('Form copied. Its templates were not copied.'); }
  catch (e) { fail(e, 'copy the form'); }
  busy.value = false;
}
async function copyTemplate(t) {
  busy.value = true;
  try {
    const mappings = (t.mappings || []).map(m => ({ ...m, id: newId('m_') }));
    await createTemplate({ name: t.name + ' (copy)', formId: t.formId, file: { id: t.fileId, name: t.fileName, pages: t.pages }, mappings });
    await load(); flash('Template copied with all its placed fields.');
  } catch (e) { fail(e, 'copy the template'); }
  busy.value = false;
}
async function rename(kind, item, name) {
  ask.value = null;
  try {
    await (kind === 'form' ? saveForm(item.id, { name }) : saveTemplate(item.id, { name }));
    item.name = name; flash('Renamed.');
  } catch (e) { fail(e, 'rename'); }
}
function archive(kind, item) {
  const records = kind === 'form' ? ' Its records and templates are kept but hidden.' : kind === 'master' ? ' The Google Doc stays in Drive and templates made from it keep working.' : ' Agreements already made from it are kept.';
  const col = { form: 'agreementForms', template: 'agreementTemplates', master: 'agreementMasters' }[kind];
  const save = { form: saveForm, template: saveTemplate, master: saveMaster }[kind];
  ask.value = { kind: 'confirm', title: `Archive "${item.name}"?`, text: 'It disappears from the lists.' + records, confirm: 'Archive',
    run: async () => {
      try {
        await save(item.id, { archived: true });
        audit(`agreement.${kind}.archive`, `${col}/${item.id}`, item.name);
        await load(); flash('Archived.');
      } catch (e) { fail(e, 'archive'); }
    } };
}

function pickFile(e) {
  const file = e.target.files[0];
  upload.value.file = file || null; upload.value.error = '';
  if (file && !upload.value.name.trim()) upload.value.name = file.name.replace(/\.[^.]+$/, '');
}
function pickWord(e) {
  const file = e.target.files[0];
  addMaster.value.file = file || null; addMaster.value.error = '';
  if (file && !addMaster.value.name.trim()) addMaster.value.name = file.name.replace(/\.[^.]+$/, '');
}
async function doAddMaster() {
  const a = addMaster.value;
  busy.value = true; a.error = '';
  try {
    let r;
    if (a.source === 'word') {
      if (!/\.docx?$/i.test(a.file.name)) throw new Error('Choose a Word file (.docx).');
      const bytes = new Uint8Array(await a.file.arrayBuffer());
      const mime = /\.doc$/i.test(a.file.name) ? 'application/msword' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      r = await importMaster({ name: a.name.trim(), bytes, mime });
    } else r = await importMaster({ name: a.name.trim(), docUrl: a.url.trim() });
    const id = await createMaster({ name: a.name.trim(), docId: r.docId, url: r.url, source: a.source === 'word' ? a.file.name : 'Google Docs link' });
    router.push('/Agreements/setup/master/' + id);
  } catch (e) { a.error = e.message; busy.value = false; }
}
async function doUpload() {
  const u = upload.value;
  busy.value = true; u.error = '';
  try {
    const master = u.source === 'master' ? masters.value.find(m => m.id === u.masterId) : null;
    const file = master ? await templateFromMaster(master) : await uploadTemplateFile(u.file);
    const id = await createTemplate({ name: u.name.trim(), formId: u.formId, file, masterId: master?.id || '' });
    router.push('/Agreements/setup/template/' + id);
  } catch (e) { u.error = e.message; busy.value = false; }
}
</script>

<style scoped>
.setup-card { margin-bottom: 14px; }
/* Drop-down sections: same look as Procurement → Forms */
.setup-group { transition: background .15s, border-color .15s, box-shadow .15s; }
.setup-group:has(> .group-row .group-head:hover), .setup-group:has(> .group-row .group-head:focus-visible) { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 55%, transparent); box-shadow: inset 4px 0 0 var(--accent); }
.group-row { display: flex; align-items: center; gap: 12px; }
.group-head { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; padding: 2px 4px; border: 0; background: none; color: var(--text); font: inherit; font-size: 15px; cursor: pointer; text-align: left; }
.group-head small { font-size: 12px; font-weight: 500; color: var(--muted); }
.group-head:hover b { color: var(--accent); }
.group-head:focus-visible { outline: none; }
.group-head .chev { display: inline-block; width: 14px; font-size: 18px; line-height: 1; color: var(--muted); transition: transform .2s; }
.group-head .chev.open { transform: rotate(90deg); color: var(--accent); }
.group-head:hover .chev, .group-head:focus-visible .chev { color: var(--accent); }
.group-head .count { margin-left: auto; min-width: 24px; padding: 1px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 12px; font-weight: 600; text-align: center; transition: background .15s, color .15s; }
.group-head:hover .count, .group-head:focus-visible .count { background: var(--accent); color: #fff; }
.group-body { margin-top: 14px; }
.setup-name { font-weight: 600; color: var(--text); }
.setup-name:hover { color: var(--accent); }
/* 25 Nov 2026 (Khairul): row actions on one line */
.setup-acts-td { width: 1%; }
.setup-acts { display: flex; align-items: center; justify-content: flex-end; gap: 8px; white-space: nowrap; }
.st-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border);
  color: var(--text); font-size: 13px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: background .15s, border-color .15s, color .15s; }
.st-btn:hover { background: color-mix(in srgb, var(--accent) 6%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); color: var(--accent); }
.st-btn svg, .st-icon svg, .st-more svg, .st-menu svg { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.st-btn svg { color: var(--muted); }
.st-btn:hover svg { color: inherit; }
.st-icon, .st-more { display: inline-grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--muted); cursor: pointer;
  transition: background .15s, color .15s; }
.st-icon svg, .st-more svg { width: 16px; height: 16px; }
.st-del:hover { color: var(--danger); background: var(--red-soft); }
.st-more svg { fill: currentColor; stroke: none; }
.st-more:hover, .st-more.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
.st-rn { border: 0; font: inherit; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.st-rn:hover { filter: brightness(.95); text-decoration: underline; }
.st-menu { position: fixed; z-index: 60; width: max-content; padding: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 12px 28px rgba(0,0,0,.14); }
.st-menu button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 12px 8px 10px; border: 0; border-radius: 6px; background: none; color: var(--text); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.st-menu button svg { color: var(--muted); }
.st-menu button:hover { background: color-mix(in srgb, var(--accent) 10%, var(--surface)); color: var(--accent); }
.st-menu button:hover svg { color: inherit; }
.st-menu hr { margin: 4px 2px; border: 0; border-top: 1px solid var(--border); }
.st-menu .st-menu-del, .st-menu .st-menu-del svg { color: var(--danger); }
.st-menu .st-menu-del:hover { background: var(--red-soft); }
.setup-help ol { margin: 0; padding-left: 20px; display: grid; gap: 6px; color: var(--text-2); }
.setup-help code { background: var(--chip); padding: 1px 5px; border-radius: 4px; font-size: 12px; }
</style>
