<template>
  <main class="content soft-page fb">
    <div class="page-head">
      <div class="fb-title-row">
        <button class="btn" type="button" @click="$router.push('/HR/applications')">← Applications</button>
        <div><h1>Form builder</h1><div class="sub" v-if="draft">{{ `${draft.title} · ${version ? 'version ' + version : 'original Fillout form'} · ${total} questions, ${draft.steps.length} steps` }}</div></div>
      </div>
      <div class="fb-btns">
        <span class="pill amber" v-if="dirty">Unsaved changes</span>
        <button class="btn" type="button" v-if="draft" @click="openPreview">Preview</button>
        <button class="btn" type="button" v-if="draft" @click="settings = true">Form settings</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || saving" @click="save">{{ saving ? 'Saving…' : 'Save form' }}</button>
      </div>
    </div>
    <div class="notice error" v-if="err" role="alert">{{ err }}</div>
    <div class="loading-bar" v-if="!draft && !err" role="status" aria-label="Loading the form"></div>

    <div class="fb-grid" v-if="draft">
      <!-- Steps -->
      <nav class="fb-rail card" aria-label="Steps">
        <div class="fb-cap">Steps</div>
        <button type="button" class="fb-step" v-for="(s, i) in draft.steps" :key="s.id" :class="{ on: i === cur }" @click="pick(i)">
          <span class="fb-n">{{ i + 1 }}</span><span class="fb-sname">{{ s.title || 'Untitled' }}</span><span class="fb-count">{{ s.questions.length }}</span>
        </button>
        <button type="button" class="fb-add" @click="addStep">+ Add step</button>
        <button type="button" class="editlink fb-reset" :disabled="saving" @click="reset">Reset to the Fillout form</button>
      </nav>

      <!-- Questions of the chosen step -->
      <section class="fb-mid">
        <div class="fb-head">
          <input class="input fb-stitle" v-model="step.title" maxlength="100" aria-label="Step title" placeholder="Step title">
          <span class="fb-stats">{{ `${step.questions.length} questions · ${step.questions.filter(q => q.required).length} required · ${step.questions.filter(q => q.showIf).length} conditional` }}</span>
          <button type="button" class="btn fb-ic" :disabled="cur === 0" aria-label="Move step up" title="Move step up" @click="moveStep(-1)">↑</button>
          <button type="button" class="btn fb-ic" :disabled="cur === draft.steps.length - 1" aria-label="Move step down" title="Move step down" @click="moveStep(1)">↓</button>
          <button type="button" class="btn fb-danger" :disabled="draft.steps.length < 2" @click="delStep">Delete step</button>
        </div>
        <input class="input fb-intro" v-model="step.intro" maxlength="500" aria-label="Text under the step title" placeholder="Short text under the step title (optional)">

        <div class="fb-q" v-for="row in rows" :key="row.q.id" :data-q="row.q.id"
          :class="{ on: ed && ed.q.id === row.q.id, off: row.q.hidden, sub: row.child, over: over === row.qi }"
          :draggable="!row.child" @dragstart="!row.child && (drag = row.qi)" @dragend="drag = -1; over = -1" @dragover.prevent="over = row.qi" @drop.prevent="dropOn(row.qi)">
          <span class="fb-grip" aria-hidden="true">{{ row.child ? '' : '⋮⋮' }}</span>
          <span class="fb-type" aria-hidden="true">{{ icons[row.q.type] }}</span>
          <div class="fb-qmain">
            <b>{{ row.q.label }}</b>
            <span class="fb-tags">
              <span class="pill grey">{{ types[row.q.type] }}</span>
              <span class="pill red" v-if="row.q.required">Required</span>
              <span class="pill grey" v-if="row.q.hidden">Hidden</span>
              <span class="pill blue" v-if="row.q.showIf">{{ condText(row.q) }}</span>
              <span class="pill grey" v-if="row.q.role">Used by list and search</span>
              <button type="button" class="fb-fold" v-if="row.kids" :aria-expanded="String(!fold[row.q.id])" @click="fold[row.q.id] = !fold[row.q.id]">{{ (fold[row.q.id] ? '▸ ' : '▾ ') + row.kids + (row.kids === 1 ? ' follow-up' : ' follow-ups') }}</button>
            </span>
          </div>
          <div class="fb-acts">
            <button type="button" class="btn" v-if="canFollow(row)" title="Add a question that shows only for an answer to this one" @click="add(row.q)">+ Follow-up</button>
            <button type="button" class="btn fb-ic" :disabled="!canMove(row, -1)" aria-label="Move question up" title="Move up" @click="moveQ(row.qi, -1)">↑</button>
            <button type="button" class="btn fb-ic" :disabled="!canMove(row, 1)" aria-label="Move question down" title="Move down" @click="moveQ(row.qi, 1)">↓</button>
            <button type="button" class="btn fb-editbtn" @click="edit(row.qi)">{{ ed && ed.q.id === row.q.id ? 'Editing' : 'Edit' }}</button>
          </div>
        </div>
        <p class="help" v-if="!step.questions.length">No questions in this step. It is skipped on the form.</p>
        <button type="button" class="fb-add wide" @click="add()">{{ `+ Add question to ${step.title || 'this step'}` }}</button>
      </section>
    </div>

    <!-- Edit popup (a bottom sheet on phones, like every popup in the app) -->
    <div class="modal-back" v-if="ed" @click.self="closeEdit" v-esc="closeEdit">
    <div class="modal fb-modal" :class="{ slim: !hasRight }" role="dialog" aria-label="Edit question">
      <div class="fb-panel-top">
        <div class="fb-panel-title">{{ ed.qi < 0 ? 'New question' : ed.q.label || 'Untitled question' }}</div>
        <button type="button" class="editlink" @click="openPreview">Preview</button>
        <button type="button" class="fb-x" aria-label="Close" @click="closeEdit">×</button>
      </div>
      <div class="fb-panel-body">
        <div class="notice error" v-if="edErr" role="alert">{{ edErr }}</div>
        <p class="help" v-if="ed.q.role">{{ `This is the ${roles[ed.q.role]} question. The list, search and notifications use it, so it stays ${ed.q.role === 'position' ? 'short text or a dropdown' : 'short text'}, always shown${lockedRequired ? ' and required' : ''}. You can change its words.${ed.q.role === 'ic' ? ' You can also delete it if you no longer want to ask for IC numbers. Then "Applied before" uses the phone number and email.' : ''}` }}</p>
        <div class="notice" v-if="dependents.length">{{ `${dependents.length} question${dependents.length > 1 ? 's' : ''} show only for this one: ${dependents.map(d => d.label).join(', ')}. Changing its choices or type can affect ${dependents.length > 1 ? 'them' : 'it'}.` }}</div>

        <div class="fb-cols" :class="{ one: !hasRight }">
          <div class="fb-cl">
        <div class="field"><label for="fe-label">{{ ed.q.type === 'info' ? 'Text to show' : 'Question' }}</label><input id="fe-label" class="input" v-model="ed.q.label" maxlength="300"></div>
        <div class="field">
          <label for="fe-type">Type</label>
          <select id="fe-type" class="select" v-model="ed.q.type" :disabled="!!ed.q.role && ed.q.role !== 'position'" @change="typeChanged">
            <option v-for="(name, k) in types" :key="k" :value="k" :disabled="!!ed.q.role && !(ed.q.role === 'position' ? ['text', 'choice'] : ['text', 'phone']).includes(k)">{{ name }}</option>
          </select>
        </div>
        <div class="field" v-if="ed.q.type !== 'check'"><label for="fe-help">Help text under it (optional)</label><input id="fe-help" class="input" v-model="ed.q.help" maxlength="500"></div>
        <div class="field" v-if="textish"><label for="fe-ph">Example inside the box (optional)</label><input id="fe-ph" class="input" v-model="ed.q.placeholder" maxlength="100"></div>
        <div class="fb-two" v-if="textish">
          <div class="field"><label for="fe-max">Longest answer (characters)</label><input id="fe-max" class="input" type="number" min="1" max="5000" v-model.number="ed.q.max"></div>
          <div class="field" v-if="ed.q.type === 'text' || ed.q.type === 'phone'"><label for="fe-dig">Exact digits (0 = any)</label><input id="fe-dig" class="input" type="number" min="0" max="20" v-model.number="ed.q.digits"></div>
        </div>
        <div class="fb-switches">
          <label class="fb-check" v-if="ed.q.type !== 'info'"><input type="checkbox" v-model="ed.q.required" :disabled="lockedRequired"> {{ ed.q.type === 'file' ? 'Required (must add a file)' : ed.q.type === 'check' ? 'Required (must be ticked)' : 'Required' }}</label>
          <label class="fb-check"><input type="checkbox" v-model="ed.q.hidden" :disabled="!!ed.q.role"> Hidden</label>
          <label class="fb-check" v-if="halfable"><input type="checkbox" v-model="ed.q.half"> Half width (beside the next question)</label>
        </div>
        <div class="field">
          <label for="fe-step">Step</label>
          <select id="fe-step" class="select" v-model.number="ed.step" :disabled="!!ed.showId"><option v-for="(s, i) in draft.steps" :key="s.id" :value="i">{{ `${i + 1}. ${s.title}` }}</option></select>
          <span class="help" v-if="ed.showId">A follow-up always stays in the same step as the question it depends on.</span>
        </div>
          </div>
          <div class="fb-cr">
        <fieldset class="fb-set" v-if="!ed.q.role">
          <legend>When is this question shown?</legend>
          <select class="select" v-model="ed.showId" aria-label="When is this question shown" @change="ed.showVal = ''">
            <option value="">Always, for everyone</option>
            <option v-for="c in candidates" :key="c.id" :value="c.id">{{ 'Only if the answer to: ' + c.label }}</option>
          </select>
          <div class="fb-rule" v-if="ed.showId">
            <span>is</span>
            <select class="select" v-model="ed.showVal" aria-label="The answer that shows this question"><option value="" disabled>Choose the answer</option><option v-for="o in showValues" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select>
          </div>
          <p class="fb-sentence" v-if="ruleText">{{ ruleText }} <button type="button" class="editlink" @click="goTrigger">Go to that question</button></p>
          <p class="help" v-else-if="ed.showId">Choose the answer that makes this question appear.</p>
          <p class="help" v-else>Everyone who fills in this step sees it. To show it only for some answers, pick the question it depends on, such as Race.</p>
        </fieldset>
        <div class="field" v-if="ed.q.type === 'choice' || ed.q.type === 'multi'">
          <label>Choices</label>
          <div class="fb-optrow" v-for="(o, i) in ed.opts" :key="o.k">
            <input class="input" v-model="o.v" maxlength="100" :data-opt="o.k" :aria-label="'Choice ' + (i + 1)" placeholder="Choice" @keydown.enter.prevent="addOpt(ed.opts, i)">
            <button type="button" class="btn fb-ic" :disabled="i === 0" aria-label="Move choice up" @click="moveOpt(ed.opts, i, -1)">↑</button>
            <button type="button" class="btn fb-ic" :disabled="i === ed.opts.length - 1" aria-label="Move choice down" @click="moveOpt(ed.opts, i, 1)">↓</button>
            <button type="button" class="btn fb-ic" aria-label="Remove choice" @click="ed.opts.splice(i, 1)">✕</button>
          </div>
          <button type="button" class="btn" @click="addOpt(ed.opts)">+ Add choice</button>
          <span class="help">Press Enter in a choice to add the next one. People see them in this order.</span>
        </div>
        <fieldset class="fb-set" v-if="ed.q.type === 'table'">
          <legend>Columns of each row</legend>
          <div class="fb-col" v-for="(c, ci) in ed.cols" :key="c.id">
            <div class="fb-col-top">
              <input class="input" v-model="c.label" maxlength="100" aria-label="Column name" placeholder="Column name">
              <select class="select" v-model="c.type" aria-label="Column type"><option v-for="(name, k) in colTypes" :key="k" :value="k">{{ name }}</option></select>
            </div>
            <template v-if="c.type === 'choice'">
            <div class="fb-optrow" v-for="(o, i) in c.opts" :key="o.k">
              <input class="input" v-model="o.v" maxlength="100" :data-opt="o.k" :aria-label="'Choice ' + (i + 1)" placeholder="Choice" @keydown.enter.prevent="addOpt(c.opts, i)">
              <button type="button" class="btn fb-ic" :disabled="i === 0" aria-label="Move choice up" @click="moveOpt(c.opts, i, -1)">↑</button>
              <button type="button" class="btn fb-ic" :disabled="i === c.opts.length - 1" aria-label="Move choice down" @click="moveOpt(c.opts, i, 1)">↓</button>
              <button type="button" class="btn fb-ic" aria-label="Remove choice" @click="c.opts.splice(i, 1)">✕</button>
            </div>
            <button type="button" class="btn" @click="addOpt(c.opts)">+ Add choice</button>
            </template>
            <div class="fb-col-bot">
              <label class="fb-check"><input type="checkbox" v-model="c.required"> Must be filled</label>
              <label class="fb-check"><input type="checkbox" v-model="c.short"> Half width</label>
              <span>
                <button type="button" class="btn fb-ic" :disabled="ci === 0" aria-label="Move column up" @click="moveCol(ci, -1)">↑</button>
                <button type="button" class="btn fb-ic" :disabled="ci === ed.cols.length - 1" aria-label="Move column down" @click="moveCol(ci, 1)">↓</button>
                <button type="button" class="btn fb-ic" :disabled="ed.cols.length < 2" aria-label="Remove column" @click="ed.cols.splice(ci, 1)">✕</button>
              </span>
            </div>
          </div>
          <button type="button" class="btn" :disabled="ed.cols.length >= 10" @click="ed.cols.push(newCol())">+ Add column</button>
        </fieldset>
          </div>
        </div>
      </div>
      <div class="fb-panel-foot">
        <button class="btn fb-danger" type="button" v-if="ed.qi >= 0 && (!ed.q.role || ed.q.role === 'ic')" @click="delQ">Delete</button>
        <span class="fb-grow"></span>
        <button class="btn" type="button" v-if="ed.qi >= 0" @click="duplicate">Duplicate</button>
        <button class="btn btn-primary" type="button" @click="commit">Done</button>
      </div>
    </div>
    </div>

    <!-- Preview -->
    <div class="modal-back" v-if="pvOpen" @click.self="pvOpen = false" v-esc="() => (pvOpen = false)">
      <div class="modal fb-pvmodal" role="dialog" aria-label="Preview">
        <div class="fb-prev-top">
          <h2>Preview</h2>
          <span class="fb-seg"><button type="button" :class="{ on: pv === 'phone' }" @click="pv = 'phone'">Phone</button><button type="button" :class="{ on: pv === 'wide' }" @click="pv = 'wide'">Computer</button></span>
        </div>
        <div class="fb-screen" :class="pv" v-if="pstep">
          <div class="fb-pstep">{{ `Step ${pvi + 1} of ${draft.steps.length}` }}</div>
          <div class="fb-bar"><span :style="{ width: ((pvi + 1) / draft.steps.length) * 100 + '%' }"></span></div>
          <div class="fb-ptitle">{{ pstep.title }}</div>
          <div class="fb-pintro" v-if="pstep.intro">{{ pstep.intro }}</div>
          <template v-for="q in pstep.questions" :key="q.id">
            <div class="fb-pq" :class="{ sel: ed && ed.q.id === q.id }" v-if="!q.hidden">
              <div class="fb-pinfo" v-if="q.type === 'info'"><b>{{ q.label }}</b><span v-if="q.help">{{ q.help }}</span></div>
              <label class="fb-pcheck" v-else-if="q.type === 'check'"><i class="fb-box"></i><span>{{ q.label + (q.required ? ' *' : '') }}</span></label>
              <template v-else>
                <div class="fb-plabel">{{ q.label + (q.required ? ' *' : '') }}</div>
                <div class="fb-yn" v-if="q.type === 'yesno'"><span>Yes</span><span>No</span></div>
                <div class="fb-popts" v-else-if="q.type === 'multi'"><span v-for="o in q.options" :key="o"><i class="fb-box"></i>{{ o }}</span></div>
                <div class="fb-ptable" v-else-if="q.type === 'table'"><span v-for="c in q.columns" :key="c.id">{{ c.label }}</span><em>+ Add</em></div>
                <div class="fb-pfile" v-else-if="q.type === 'file'">Choose files</div>
                <div class="fb-pbox" :class="{ tall: q.type === 'long' }" v-else>{{ q.placeholder || (q.type === 'choice' ? 'Choose' : q.type === 'date' ? 'dd/mm/yyyy' : '') }}<span v-if="q.type === 'choice'">▾</span></div>
                <div class="fb-phelp" v-if="q.help && q.type !== 'info'">{{ q.help }}</div>
              </template>
              <div class="fb-pnote" v-if="q.showIf">{{ condText(q) }}</div>
            </div>
          </template>
          <div class="fb-pfoot"><span>Back</span><span class="go">Next</span></div>
        </div>
        <div class="modal-foot">
          <button class="btn" type="button" :disabled="pvi === 0" @click="pvi--">Previous step</button>
          <button class="btn" type="button" :disabled="pvi >= draft.steps.length - 1" @click="pvi++">Next step</button>
          <span class="fb-grow"></span>
          <button class="btn btn-primary" type="button" @click="pvOpen = false">Close</button>
        </div>
      </div>
    </div>

    <!-- Form settings -->
    <div class="modal-back" v-if="settings" @click.self="settings = false" v-esc="() => (settings = false)">
      <div class="modal" role="dialog" aria-label="Form settings">
        <h2>Form settings</h2>
        <div class="field"><label for="fb-title">Name of the form (shown at the top)</label><input id="fb-title" class="input" v-model="draft.title" maxlength="100"></div>
        <div class="field"><label for="fb-thanks">Message after sending</label><textarea id="fb-thanks" class="input fb-short" v-model="draft.thanks" maxlength="500"></textarea></div>
        <div class="field"><a href="/apply" target="_blank" rel="noopener">Open the live form in a new tab</a></div>
        <div class="modal-foot"><button class="btn btn-primary" type="button" @click="settings = false">Done</button></div>
      </div>
    </div>
  </main>
</template>

<script>
// HR > Applications > Form builder (9 Dec 2026, Khairul). Steps on the left, the questions of one step in the middle (full width);
// Edit and Preview are popups (bottom sheets on phones).
// The draft lives here; Save sends it to api/apply.js (saveForm), which checks it again and stores a new version.
import { QTYPES, ROLES, COL_TYPES, DEFAULT_FORM, cleanForm, questions } from '@/lib/application-form.js';
import { loadCurrentForm, saveForm } from './applications.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

const clone = v => JSON.parse(JSON.stringify(v));
const rand = () => Math.random().toString(36).slice(2, 9);
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const TEXTISH = ['text', 'long', 'email', 'phone', 'number', 'date'];
const TRIGGERS = ['choice', 'multi', 'yesno', 'check'];
const ICONS = { text: 'Aa', long: '¶', email: '@', phone: '#', number: '123', date: '31', choice: '▾', multi: '☑', yesno: 'Y/N', check: '✓', table: '▦', file: '↑', info: 'i' };

export default {
  data() {
    return { draft: null, saved: '', version: 0, err: '', saving: false, cur: 0, ed: null, edErr: '', settings: false, pvOpen: false, pvi: 0, pv: 'phone',
      drag: -1, over: -1, fold: {}, types: QTYPES, colTypes: COL_TYPES, roles: ROLES, icons: ICONS };
  },
  computed: {
    step() { return this.draft.steps[Math.min(this.cur, this.draft.steps.length - 1)]; },
    // The rows of this step: a follow-up sits right under its parent (folded away when the parent is folded)
    rows() {
      const list = this.step.questions, ids = new Set(list.map(q => q.id)), kids = {};
      for (const q of list) { const p = q.showIf?.id; if (p && ids.has(p)) kids[p] = (kids[p] || 0) + 1; }
      const out = [];
      list.forEach((q, qi) => {
        const p = q.showIf?.id, child = !!(p && ids.has(p));
        if (!(child && this.fold[p])) out.push({ q, qi, child, kids: kids[q.id] || 0 });
      });
      return out;
    },
    pstep() { return this.draft?.steps[Math.min(this.pvi, this.draft.steps.length - 1)]; },
    dirty() { return !!this.draft && JSON.stringify(this.draft) !== this.saved; },
    total() { return questions(this.draft).length; },
    // The right column holds the "when shown" rule and the choices or columns; with none of those the popup is one narrow column
    hasRight() { return !!this.ed && (!this.ed.q.role || ['choice', 'multi', 'table'].includes(this.ed.q.type)); },
    halfable() { return !!this.ed && ['text', 'email', 'phone', 'number', 'date', 'choice'].includes(this.ed.q.type); },
    textish() { return !!this.ed && TEXTISH.includes(this.ed.q.type) && this.ed.q.type !== 'date'; },
    lockedRequired() { return !!this.ed && ['name', 'position'].includes(this.ed.q.role); },
    candidates() {
      const me = this.ed?.q.id;
      return questions(this.draft).filter(q => q.id !== me && TRIGGERS.includes(q.type) && !q.showIf);
    },
    showValues() {
      const ref = questions(this.draft).find(q => q.id === this.ed?.showId);
      if (!ref) return [];
      return ref.type === 'yesno' || ref.type === 'check' ? [['yes', 'Yes'], ['no', 'No']] : ref.options.map(o => [o, o]);
    },
    // The rule as a sentence, so it reads the same way the form behaves
    ruleText() {
      const ed = this.ed, ref = ed && questions(this.draft).find(q => q.id === ed.showId);
      const val = ref && this.showValues.find(o => o[0] === ed.showVal);
      return ref && val ? `Shown only if "${ref.label}" is answered "${val[1]}". For any other answer it stays hidden.` : '';
    },
    // Questions in the saved draft that show only for the question being edited
    dependents() { return this.ed && this.ed.qi >= 0 ? questions(this.draft).filter(x => x.showIf?.id === this.ed.q.id) : []; }
  },
  mounted() {
    this.stay = e => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', this.stay);
    loadCurrentForm().then(({ version, form }) => { this.version = version; this.set(form); }).catch(e => { this.err = e.message || 'Could not load the form.'; });
  },
  beforeUnmount() { window.removeEventListener('beforeunload', this.stay);  },
  async beforeRouteLeave() {
    if (this.dirty && !await askConfirm({ title: 'Leave without saving?', message: 'Your changes to the form are not saved.', confirmText: 'Leave', danger: true })) return false;
  },
  methods: {
    // Groups of a step: [parent, ...follow-ups]. A follow-up whose parent is not in the same step stands alone.
    groupsOf(list) {
      const ids = new Set(list.map(q => q.id)), by = {}, top = [];
      for (const q of list) { const p = q.showIf?.id; if (p && p !== q.id && ids.has(p)) (by[p] ||= []).push(q); else top.push(q); }
      return top.map(q => [q, ...(by[q.id] || [])]);
    },
    // Puts every follow-up directly under its parent
    normalize(form) { for (const s of form.steps) s.questions = this.groupsOf(s.questions).flat(); return form; },
    set(form) { this.draft = this.normalize(clone(form)); this.saved = JSON.stringify(this.draft); this.cur = 0; this.ed = null; },
    canFollow(row) { return !row.child && TRIGGERS.includes(row.q.type); },
    canMove(row, d) {
      const list = this.step.questions, q = row.q;
      if (row.child) { const sibs = list.filter(x => x.showIf?.id === q.showIf.id), i = sibs.indexOf(q); return d < 0 ? i > 0 : i < sibs.length - 1; }
      const groups = this.groupsOf(list), gi = groups.findIndex(g => g[0] === q);
      return d < 0 ? gi > 0 || this.cur > 0 : gi < groups.length - 1 || this.cur < this.draft.steps.length - 1;
    },
    async pick(i) { if (!await this.leaveEdit()) return; this.cur = i; },
    newCol() { return { id: 'c' + rand(), label: '', type: 'text', options: [], opts: [], required: true, short: false }; },
    condText(q) {
      const ref = questions(this.draft).find(x => x.id === q.showIf?.id);
      const val = ref && (ref.type === 'yesno' || ref.type === 'check') ? (q.showIf.value === 'yes' ? 'Yes' : 'No') : q.showIf?.value;
      return ref ? `Only if ${ref.label} is ${val}` : 'Conditional';
    },
    // A choices box that grows with its lines instead of scrolling inside a small box
    // Choices are a list of rows, one input each (k is only a stable key for the list)
    optsFrom(list) { return (list || []).map(v => ({ k: rand(), v })); },
    addOpt(list, after) {
      const o = { k: rand(), v: '' };
      list.splice(after === undefined ? list.length : after + 1, 0, o);
      this.$nextTick(() => document.querySelector(`[data-opt="${o.k}"]`)?.focus());
    },
    moveOpt(list, i, d) { [list[i], list[i + d]] = [list[i + d], list[i]]; },
    texts(list) { return (list || []).map(o => String(o.v).trim()).filter(Boolean); },

    openPreview() { this.pvi = this.ed ? this.ed.step : this.cur; this.pvOpen = true; },
    focusRow(id) { this.$nextTick(() => document.querySelector(`[data-q="${id}"] .fb-editbtn`)?.focus({ preventScroll: true })); },

    // Steps
    addStep() { this.draft.steps.push({ id: 's' + rand(), title: 'New step', intro: '', questions: [] }); this.pick(this.draft.steps.length - 1); },
    moveStep(d) { const s = this.draft.steps, i = this.cur; [s[i], s[i + d]] = [s[i + d], s[i]]; this.cur = i + d; },
    async delStep() {
      const i = this.cur, s = this.draft.steps[i];
      if (s.questions.some(q => q.role && q.role !== 'ic')) { this.err = `"${s.title}" holds the ${ROLES[s.questions.find(q => q.role && q.role !== 'ic').role]} question. Move it to another step first.`; return; }
      this.err = '';
      if (s.questions.length && !await askConfirm({ title: 'Delete this step?', message: `"${s.title}" and its ${s.questions.length} questions will be removed from the form (after you save).`, confirmText: 'Delete', danger: true })) return;
      const gone = new Set(s.questions.map(q => q.id));
      this.ed = null;
      this.draft.steps.splice(i, 1);
      this.cur = Math.max(0, i - 1);
      for (const q of questions(this.draft)) if (q.showIf && gone.has(q.showIf.id)) q.showIf = null;
    },

    // Questions
    // A parent moves with its follow-ups; a follow-up only moves among its own siblings
    moveQ(qi, d) {
      const steps = this.draft.steps, list = this.step.questions, q = list[qi], p = q.showIf?.id;
      if (p && list.some(x => x.id === p)) {
        const sibs = list.filter(x => x.showIf?.id === p), o = sibs[sibs.indexOf(q) + d];
        if (!o) return;
        const x = list.indexOf(q), y = list.indexOf(o);
        [list[x], list[y]] = [list[y], list[x]];
        return;
      }
      const groups = this.groupsOf(list), gi = groups.findIndex(g => g[0] === q), to = gi + d;
      if (to >= 0 && to < groups.length) { [groups[gi], groups[to]] = [groups[to], groups[gi]]; list.splice(0, list.length, ...groups.flat()); return; }
      const ns = this.cur + d;
      if (ns < 0 || ns >= steps.length) return;
      const [moved] = groups.splice(gi, 1);
      list.splice(0, list.length, ...groups.flat());
      if (d < 0) steps[ns].questions.push(...moved); else steps[ns].questions.unshift(...moved);   // jumps to the previous or the next step
      this.cur = ns;
    },
    dropOn(to) {
      const from = this.drag, list = this.step.questions;
      this.drag = -1; this.over = -1;
      if (from < 0 || from === to) return;
      const groups = this.groupsOf(list), fg = groups.findIndex(g => g.includes(list[from])), tg = groups.findIndex(g => g.includes(list[to]));
      if (fg < 0 || tg < 0 || fg === tg) return;
      const [g] = groups.splice(fg, 1);
      groups.splice(tg, 0, g);
      list.splice(0, list.length, ...groups.flat());
    },
    async delQ() {
      const ed = this.ed, q = this.draft.steps[ed.si].questions[ed.qi];
      const deps = questions(this.draft).filter(x => x.showIf?.id === q.id);
      const note = deps.length ? ` ${deps.length} question(s) that show only for it will be always shown: ${deps.map(d => d.label).join(', ')}.` : '';
      if (!await askConfirm({ title: 'Delete this question?', message: `"${q.label}" will be removed from the form (after you save). Old applications keep their answers.${note}`, confirmText: 'Delete', danger: true })) return;
      for (const x of deps) x.showIf = null;
      this.draft.steps[ed.si].questions.splice(ed.qi, 1);
      this.ed = null;
    },
    open(si, qi, q) {
      this.edErr = '';
      this.ed = { si, qi, step: si, q, opts: this.optsFrom(q.options), showId: q.showIf?.id || '', showVal: q.showIf?.value || '',
        cols: q.columns.map(c => ({ ...c, opts: this.optsFrom(c.options) })) };
      this.ed.orig = JSON.stringify(this.build(this.ed));
    },
    async add(parent) {
      if (!await this.leaveEdit()) return;
      this.open(this.cur, -1, { id: 'q' + rand(), type: 'text', label: '', help: '', required: false, hidden: false, placeholder: '', max: 200, digits: 0, options: [], columns: [], half: false, showIf: null, role: '' });
      if (parent) { this.ed.showId = parent.id; this.ed.showVal = ''; this.ed.orig = JSON.stringify(this.build(this.ed)); }   // a follow-up of this question
    },
    async edit(qi) {
      if (this.ed && this.ed.qi === qi && this.ed.si === this.cur) return;
      if (!await this.leaveEdit()) return;
      this.open(this.cur, qi, clone(this.step.questions[qi]));
    },
    // Opens the question this one depends on (asks first if there are unsaved changes in the popup)
    async goTrigger() {
      const id = this.ed.showId;
      if (!await this.leaveEdit()) return;
      const si = this.draft.steps.findIndex(s => s.questions.some(q => q.id === id));
      if (si < 0) return;
      this.cur = si;
      this.open(si, this.draft.steps[si].questions.findIndex(q => q.id === id), clone(this.draft.steps[si].questions.find(q => q.id === id)));
    },
    // True when the popup can be closed: nothing open, nothing changed, or the person agrees to drop the changes
    async leaveEdit() {
      if (!this.ed) return true;
      if (JSON.stringify(this.build(this.ed)) === this.ed.orig && this.ed.step === this.ed.si) { this.ed = null; return true; }
      if (!await askConfirm({ title: 'Discard your changes to this question?', message: 'Press Done in the popup to keep them.', confirmText: 'Discard', danger: true })) return false;
      this.ed = null;
      return true;
    },
    async closeEdit() {
      const id = this.ed?.q.id;
      if (await this.leaveEdit()) this.focusRow(id);
    },
    typeChanged() {
      const ed = this.ed, t = ed.q.type;
      if (t === 'table' && !ed.cols.length) ed.cols = [this.newCol()];
      if (t === 'info') ed.q.required = false;
      if (['choice', 'multi'].includes(t) && !ed.opts.length) { this.addOpt(ed.opts); this.addOpt(ed.opts); }
      if (TEXTISH.includes(t) && !(ed.q.max > 0)) ed.q.max = t === 'long' ? 5000 : 200;
    },
    moveCol(i, d) { const c = this.ed.cols; [c[i], c[i + d]] = [c[i + d], c[i]]; },
    build(ed) {
      return { ...ed.q, options: this.texts(ed.opts), showIf: ed.showId ? { id: ed.showId, value: ed.showVal } : null,
        columns: ed.cols.map(c => ({ id: c.id, label: c.label, type: c.type, required: c.required, short: !!c.short, options: this.texts(c.opts) })) };
    },
    // Questions that show only for this one but would no longer make sense after the edit (type or choices changed, or it became conditional)
    broken(q) {
      return questions(this.draft).filter(x => x.showIf?.id === q.id && x.id !== q.id
        && (!TRIGGERS.includes(q.type) || q.showIf || (['choice', 'multi'].includes(q.type) && !q.options.includes(x.showIf.value))));
    },
    // Puts the edited question into a copy of the draft and runs the same checks the server makes; returns the clean form or null
    apply(ed, q, release) {
      if (ed.showId && !ed.showVal) { this.edErr = 'Pick the answer that makes this question show.'; return null; }
      const cand = clone(this.draft);
      // A follow-up always lives in its parent's step
      let to = ed.step;
      if (q.showIf) { const pi = cand.steps.findIndex(s => s.questions.some(x => x.id === q.showIf.id)); if (pi >= 0) to = pi; }
      const src = cand.steps[ed.si].questions;
      if (ed.qi < 0) cand.steps[to].questions.push(q);
      else if (to === ed.si) src[ed.qi] = q;
      else {
        // moved to another step: its follow-ups travel with it
        src.splice(ed.qi, 1);
        const kids = src.filter(x => x.showIf?.id === q.id);
        for (const k of kids) src.splice(src.indexOf(k), 1);
        cand.steps[to].questions.push(q, ...kids);
      }
      for (const x of questions(cand)) if (release.has(x.id)) x.showIf = null;
      try { return { form: this.normalize(cleanForm(cand)), to }; } catch (e) { this.edErr = e.message; return null; }
    },
    async commit() {
      const ed = this.ed, q = this.build(ed), bad = this.broken(q);
      if (bad.length && !await askConfirm({ title: 'Other questions depend on this one', message: `${bad.map(b => `"${b.label}"`).join(', ')} show only for an answer that will no longer exist. They will be always shown. Continue?`, confirmText: 'Continue' })) return;
      const r = this.apply(ed, q, new Set(bad.map(b => b.id)));
      if (!r) return;
      this.draft = r.form;
      this.cur = r.to;
      this.ed = null;
      this.focusRow(q.id);
    },
    // A copy right after the original, which opens for editing
    async duplicate() {
      const ed = this.ed, q = { ...this.build(ed), id: 'q' + rand(), role: '', label: ed.q.label + ' (copy)' };
      const cand = clone(this.draft);
      cand.steps[ed.si].questions.splice(ed.qi + 1, 0, q);
      let form;
      try { form = this.normalize(cleanForm(cand)); } catch (e) { this.edErr = e.message; return; }
      this.ed = null;
      this.draft = form; this.cur = ed.si;
      const at = form.steps[ed.si].questions.findIndex(x => x.id === q.id);
      this.open(ed.si, at, clone(form.steps[ed.si].questions[at]));
    },

    // Whole form
    async reset() {
      if (!await askConfirm({ title: 'Go back to the Fillout form?', message: 'Every question you changed here is replaced by the original Fillout questions. Nothing changes for people until you press Save.', confirmText: 'Reset', danger: true })) return;
      this.draft = this.normalize(clone(DEFAULT_FORM)); this.cur = 0; this.ed = null;
    },
    async save() {
      this.err = '';
      if (this.ed && !await this.leaveEdit()) return;
      let form;
      try { form = cleanForm(this.draft); } catch (e) { this.err = e.message; return; }
      if (!await askConfirm({ title: 'Save the form?', message: 'People filling in the form get these questions straight away. Applications already received keep the questions they were answered with.', confirmText: 'Save' })) return;
      this.saving = true;
      try {
        const j = await saveForm(form);
        const at = this.cur;
        this.version = j.version; this.set(j.form); this.cur = Math.min(at, j.form.steps.length - 1);
        toast.ok(`Form saved (version ${j.version})`);
      } catch (e) { this.err = e.message || 'Could not save the form.'; }
      this.saving = false;
    }
  }
};
</script>

<style scoped>
.fb-title-row { display: flex; align-items: center; gap: 0.875rem; flex-wrap: wrap; }
.fb-btns { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
.fb-grid { display: grid; grid-template-columns: 13.5rem minmax(0, 1fr); gap: 1rem; align-items: start; }
.fb-cap { font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); }
.fb-rail { padding: 0.5rem; display: flex; flex-direction: column; gap: 2px; margin: 0; }
.fb-rail .fb-cap { padding: 0.375rem 0.625rem 0.25rem; }
.fb-step { display: flex; align-items: center; gap: 0.5rem; width: 100%; text-align: left; padding: 0.4375rem 0.625rem; border: 0; border-radius: 0.625rem; background: transparent; cursor: pointer; color: inherit; font: inherit; font-size: 0.8125rem; }
.fb-step:hover { background: var(--fill-ghost-hover, rgba(0, 0, 0, .05)); }
.fb-step.on { background: var(--accent-soft, #fdece8); font-weight: 700; }
.fb-n { flex: none; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: grid; place-items: center; background: var(--line, #eceef1); font-size: 0.6563rem; font-weight: 700; }
.fb-step.on .fb-n { background: var(--accent); color: #fff; }
.fb-sname { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.fb-count { font-size: 0.7188rem; color: var(--muted); font-weight: 500; }
.fb-add { margin: 0.375rem 0.125rem 0; padding: 0.5rem 0.625rem; border: 1px dashed var(--border); border-radius: 0.625rem; background: transparent; color: var(--muted); font: inherit; font-size: 0.8125rem; font-weight: 600; cursor: pointer; text-align: center; }
.fb-add:hover { color: var(--text); border-color: var(--muted); }
.fb-add.wide { margin: 0; padding: 0.75rem; border-radius: 0.75rem; }
.fb-reset { margin: 0.625rem 0.625rem 0.25rem; text-align: left; font-size: 0.75rem; }
.fb-mid { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
.fb-head { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.fb-stitle { flex: 1 1 14rem; min-width: 0; font-size: 1.125rem; font-weight: 700; }
.fb-stats { font-size: 0.75rem; color: var(--muted); }
.fb-intro { width: 100%; margin-bottom: 0.25rem; }
.fb-danger { color: #b3261e; }
.fb-ic { min-width: 2.25rem; padding-left: 0.5rem; padding-right: 0.5rem; }
.fb-q { display: flex; gap: 0.75rem; align-items: center; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.5rem 0.75rem; }
.fb-q.sub { margin-left: 2rem; position: relative; background: var(--bg); }
.fb-q.sub::before { content: ''; position: absolute; left: -1.125rem; top: -0.625rem; bottom: 50%; width: 1rem; border-left: 2px solid var(--border); border-bottom: 2px solid var(--border); border-bottom-left-radius: 0.5rem; }
.fb-fold { border: 0; background: transparent; color: var(--accent); font: inherit; font-size: 0.75rem; font-weight: 600; cursor: pointer; padding: 0 0.25rem; }
.fb-q.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.fb-q.off { opacity: 0.6; }
.fb-q.over { border-style: dashed; border-color: var(--accent); }
.fb-grip { color: var(--muted); letter-spacing: -2px; cursor: grab; user-select: none; }
.fb-type { flex: none; width: 1.875rem; height: 1.875rem; border-radius: 0.5rem; background: var(--line, #f2f3f5); display: grid; place-items: center; font-size: 0.7188rem; font-weight: 700; }
.fb-qmain { flex: 1; min-width: 0; display: grid; gap: 0.25rem; overflow-wrap: anywhere; font-size: 0.875rem; }
.fb-tags { display: flex; gap: 0.25rem; flex-wrap: wrap; }
.fb-acts { display: flex; gap: 0.25rem; flex: none; }

/* Edit popup */
.fb-modal { max-width: 58rem; }
.fb-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 0 1.5rem; align-items: start; }
.fb-cl, .fb-cr { min-width: 0; }
.fb-modal.slim { max-width: 34rem; }
.fb-cols.one { grid-template-columns: minmax(0, 1fr); }
@media (max-width: 900px) { .fb-cols { grid-template-columns: minmax(0, 1fr); } }
.fb-panel-top { display: flex; align-items: center; gap: 0.75rem; padding-bottom: 0.75rem; margin-bottom: 0.75rem; border-bottom: 1px solid var(--line); }
.fb-panel-title { flex: 1; min-width: 0; font-weight: 700; font-size: 1rem; overflow-wrap: anywhere; }
.fb-x { border: 0; background: transparent; font-size: 1.5rem; line-height: 1; color: var(--muted); cursor: pointer; padding: 0 0.25rem; }
.fb-panel-body { padding: 0.25rem 0 0.5rem; }
.fb-panel-foot { display: flex; gap: 0.5rem; align-items: center; padding-top: 0.75rem; border-top: 1px solid var(--line); position: sticky; bottom: 0; background: var(--surface); }
.fb-grow { flex: 1; }
.fb-optrow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 0.375rem; margin-bottom: 0.375rem; align-items: center; }
.fb-optrow .input { min-width: 0; }
.fb-short { height: 4.5rem; padding-top: 0.5rem; width: 100%; }
.fb-set .select { width: 100%; max-width: 100%; min-width: 0; text-overflow: ellipsis; }
.fb-rule { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.5rem; align-items: center; margin-top: 0.5rem; }
.fb-sentence { margin: 0.5rem 0 0; font-size: 0.8125rem; background: var(--bg); border-radius: 0.5rem; padding: 0.5rem 0.625rem; }
.fb-two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
.fb-switches { display: flex; gap: 1.25rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
.fb-check { display: flex; gap: 0.5rem; align-items: center; font-size: 0.8125rem; }
.fb-set { border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.625rem; margin: 0 0 0.75rem; min-width: 0; }
.fb-set legend { font-weight: 600; font-size: 0.75rem; padding: 0 0.25rem; }
.fb-col { border-bottom: 1px solid var(--line); padding-bottom: 0.5rem; margin-bottom: 0.5rem; display: grid; gap: 0.375rem; }
.fb-col-top { display: grid; grid-template-columns: 1fr 7rem; gap: 0.375rem; }
.fb-col-bot { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }

/* Preview popup */
.fb-pvmodal { max-width: 34rem; }
.fb-prev-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.75rem; }
.fb-prev-top h2 { margin: 0; }
.fb-seg { display: inline-flex; background: var(--line, #eceef1); border-radius: 999px; padding: 2px; }
.fb-seg button { border: 0; background: transparent; padding: 0.1875rem 0.75rem; border-radius: 999px; font: inherit; font-size: 0.75rem; font-weight: 600; color: var(--muted); cursor: pointer; }
.fb-seg button.on { background: var(--surface); color: var(--text); }
.fb-screen { margin: 0 auto; border: 1px solid var(--border); border-radius: 1.125rem; padding: 0.875rem; display: grid; gap: 0.5rem; background: var(--surface); }
.fb-screen.phone { max-width: 20rem; }
.fb-screen.wide { max-width: 100%; }
.fb-pstep { font-size: 0.6563rem; color: var(--muted); }
.fb-bar { height: 4px; border-radius: 4px; background: var(--line); overflow: hidden; }
.fb-bar span { display: block; height: 100%; background: var(--accent); }
.fb-ptitle { font-size: 1.0625rem; font-weight: 700; }
.fb-pintro { font-size: 0.7188rem; color: var(--muted); }
.fb-pq { padding: 0.3125rem; margin: -0.3125rem; border-radius: 0.625rem; border: 1.5px solid transparent; }
.fb-pq.sel { border-color: var(--accent); background: var(--accent-soft, #fdf3f0); }
.fb-plabel { font-size: 0.6875rem; font-weight: 600; margin-bottom: 0.1875rem; }
.fb-pbox { min-height: 1.75rem; border-radius: 0.4375rem; border: 1px solid var(--border); background: var(--bg); padding: 0 0.5625rem; font-size: 0.7188rem; color: var(--muted); display: flex; align-items: center; justify-content: space-between; }
.fb-pbox.tall { min-height: 3.5rem; align-items: flex-start; padding-top: 0.375rem; }
.fb-yn { display: grid; grid-template-columns: 1fr 1fr; gap: 0.375rem; }
.fb-yn span, .fb-pfile { border: 1px solid var(--border); border-radius: 0.4375rem; padding: 0.3125rem; text-align: center; font-size: 0.7188rem; font-weight: 600; }
.fb-pfile { border-style: dashed; color: var(--muted); }
.fb-popts { display: grid; gap: 0.25rem; font-size: 0.7188rem; }
.fb-popts span, .fb-pcheck { display: flex; gap: 0.375rem; align-items: flex-start; font-size: 0.7188rem; }
.fb-box { flex: none; width: 0.8125rem; height: 0.8125rem; border: 1.5px solid var(--muted); border-radius: 3px; margin-top: 1px; }
.fb-ptable { display: flex; gap: 0.25rem; flex-wrap: wrap; border: 1px solid var(--border); border-radius: 0.4375rem; padding: 0.375rem; font-size: 0.6563rem; }
.fb-ptable span { background: var(--line); border-radius: 4px; padding: 1px 6px; }
.fb-ptable em { color: var(--accent); font-style: normal; font-weight: 600; }
.fb-phelp { font-size: 0.6563rem; color: var(--muted); margin-top: 0.1875rem; }
.fb-pinfo { display: grid; gap: 0.125rem; font-size: 0.7188rem; background: var(--line); border-radius: 0.5rem; padding: 0.4375rem 0.5rem; }
.fb-pnote { font-size: 0.6563rem; color: #185fa5; margin-top: 0.1875rem; }
.fb-pfoot { display: flex; justify-content: space-between; margin-top: 0.25rem; }
.fb-pfoot span { border: 1px solid var(--border); border-radius: 0.5625rem; padding: 0.375rem 0.8125rem; font-size: 0.7188rem; font-weight: 600; }
.fb-pfoot .go { background: var(--accent); border-color: var(--accent); color: #fff; }

@media (max-width: 760px) {
  .fb-grid { grid-template-columns: minmax(0, 1fr); }
  .fb-rail { flex-direction: row; flex-wrap: wrap; }
  .fb-rail .fb-cap, .fb-reset { display: none; }
  .fb-step { width: auto; }
  .fb-q { flex-wrap: wrap; }
  .fb-acts { width: 100%; justify-content: flex-end; }
  .fb-two, .fb-col-top { grid-template-columns: 1fr; }
}
</style>
