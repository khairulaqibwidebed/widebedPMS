<template>
  <div class="ap">
    <div class="ap-bg" aria-hidden="true">
      <i class="ap-bg-circle"></i>
      <div class="ap-bg-band">
        <svg class="ap-bg-wave" viewBox="0 0 1200 90" preserveAspectRatio="none"><path d="M0,52 C180,2 380,84 600,46 C820,8 1010,82 1200,44 L1200,90 L0,90 Z"/></svg>
      </div>
    </div>
    <header class="ap-top">
      <div class="ap-brand"><img class="ap-logo" src="/logo-mark.png" alt="Widebed" width="40" height="40"><span><b>Widebed</b><small>{{ form ? form.title : 'Employment application' }}</small></span></div>
      <button type="button" class="ap-theme" :aria-pressed="String(dark)" aria-label="Dark mode" @click="toggleDark">
        <span class="ap-sw" aria-hidden="true"><i></i></span>{{ dark ? 'Dark' : 'Light' }}
      </button>
    </header>
    <main class="ap-main">
      <div class="ap-hero" v-if="form && !done && !loadError && step === 0 && !draftOffer">
        <h2>Join the Widebed team</h2>
        <p>Tell us a little about yourself. You can go back and change an answer at any time.</p>
      </div>
      <div class="card" v-if="loadError">
        <h1>We could not open the form</h1>
        <p>{{ loadError }}</p>
        <button type="button" class="btn btn-primary" @click="load">Try again</button>
      </div>
      <div class="card" v-else-if="!form"><div class="loading-bar" role="status" aria-label="Opening the form"></div></div>

      <!-- Thank you -->
      <div class="card ap-thanks" v-else-if="done">
        <div class="ap-tick" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
        <h1>Thank you</h1>
        <p class="ap-thanks-msg">{{ form.thanks }}</p>
        <div class="ap-ref"><span>Your reference number</span><b>{{ done.ref }}</b></div>
        <p class="ap-next">Our HR team will look through your application. If we would like to talk, we will contact you using the phone number or email you gave.</p>
        <p class="help loading-line" v-if="busy">{{ progress }} Please keep this page open.</p>
        <template v-else-if="failed.length">
          <div class="notice error">These files did not upload: {{ failed.map(f => f.file.name).join(', ') }}. {{ error }}</div>
          <button type="button" class="btn btn-primary" @click="sendFiles(failed)">Try these files again</button>
        </template>
        <p class="help" v-else>You can close this page now.</p>
      </div>

      <form class="card" v-else novalidate @submit.prevent="next">
        <div class="ap-resume" v-if="draftOffer" role="status">
          <div><b>Continue where you left off?</b><span>{{ `You started an application on ${when(draftOffer.at)}. It was saved on this device.` }}</span></div>
          <div class="ap-resume-btns">
            <button type="button" class="btn" @click="startOver">Start over</button>
            <button type="button" class="btn btn-primary" @click="continueDraft">Continue</button>
          </div>
        </div>
        <div class="ap-prog" :class="{ stick: !draftOffer }" aria-live="polite">
          <div class="ap-prog-top"><span>{{ `Step ${step + 1} of ${total}` }}</span><span class="ap-muted" v-if="isReview">Last step</span></div>
          <div class="ap-segs" role="progressbar" :aria-valuenow="step + 1" aria-valuemin="1" :aria-valuemax="total">
            <i v-for="n in total" :key="n" :class="{ on: n - 1 <= step }"></i>
          </div>
        </div>

        <!-- Hidden from people; only robots fill it in -->
        <div class="ap-trap" aria-hidden="true"><label>Website<input type="text" v-model="trap" tabindex="-1" autocomplete="off" name="website"></label></div>

        <transition name="ap-step" mode="out-in">
        <div class="ap-stepbody" :key="step">
        <template v-if="!isReview">
        <h1 ref="heading" tabindex="-1">{{ cur.title }}</h1>
        <p class="help" v-if="cur.intro">{{ cur.intro }}</p>
        <transition-group name="ap-field" tag="div" class="ap-fields">
          <div class="ap-q" v-for="q in visibleQs" :key="q.id" :class="{ half: q.half, bad: errs[q.id] }">
            <div class="ap-info" v-if="q.type === 'info'"><b>{{ q.label }}</b><p v-if="q.help">{{ q.help }}</p></div>

            <fieldset class="ap-set" v-else-if="q.type === 'yesno'">
              <legend>{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></legend>
              <span class="help" v-if="q.help">{{ q.help }}</span>
              <div class="ap-yn">
                <button type="button" class="btn" v-for="v in ['yes', 'no']" :key="v" :class="{ 'btn-primary': a.medical[q.id].answer === v }"
                  :aria-pressed="String(a.medical[q.id].answer === v)" @click="a.medical[q.id].answer = v">{{ v === 'yes' ? 'Yes' : 'No' }}</button>
              </div>
            </fieldset>

            <label class="ap-check" v-else-if="q.type === 'check'"><input type="checkbox" v-model="a.declarations[q.id]"> <span>{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></span></label>

            <fieldset class="ap-set" v-else-if="q.type === 'multi'">
              <legend>{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></legend>
              <span class="help" v-if="q.help">{{ q.help }}</span>
              <label class="ap-check" v-for="o in q.options" :key="o"><input type="checkbox" :value="o" v-model="a[q.id]"> <span>{{ o }}</span></label>
            </fieldset>

            <fieldset class="ap-set" v-else-if="q.type === 'table'">
              <legend>{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></legend>
              <span class="help" v-if="q.help">{{ q.help }}</span>
              <div class="ap-row" v-for="(row, i) in a[q.id]" :key="i" :class="{ shut: !isOpen(q, i) }">
                <template v-if="isOpen(q, i)">
                  <div class="ap-row-head"><b>{{ `${i + 1}.` }}</b><button type="button" class="editlink" @click="removeRow(q, i)">Remove</button></div>
                  <div class="ap-grid">
                    <div class="field" v-for="c in q.columns" :key="c.id" :class="{ half: c.short }">
                      <label :for="`${q.id}-${i}-${c.id}`">{{ c.label + (c.required ? '' : ' (optional)') }}</label>
                      <select v-if="c.type === 'choice'" class="select" :id="`${q.id}-${i}-${c.id}`" v-model="row[c.id]">
                        <option value="" disabled>Choose</option>
                        <option v-for="o in c.options" :key="o" :value="o">{{ o }}</option>
                      </select>
                      <DateInput v-else-if="c.type === 'date'" :id="`${q.id}-${i}-${c.id}`" v-model="row[c.id]" />
                      <input v-else class="input" :id="`${q.id}-${i}-${c.id}`" v-model="row[c.id]" maxlength="200" :inputmode="c.type === 'number' ? 'decimal' : undefined">
                    </div>
                  </div>
                </template>
                <div class="ap-sum" v-else>
                  <button type="button" class="ap-sum-main" :aria-label="`Edit ${i + 1}`" @click="openRow[q.id] = i">
                    <b>{{ `${i + 1}.` }}</b><span>{{ summary(q, row) || 'Empty' }}</span><em v-if="incomplete(q, row)">Incomplete</em>
                  </button>
                  <button type="button" class="editlink" @click="openRow[q.id] = i">Edit</button>
                  <button type="button" class="editlink" @click="removeRow(q, i)">Remove</button>
                </div>
              </div>
              <button type="button" class="btn" v-if="a[q.id].length < maxRows" @click="addRow(q)">+ Add</button>
            </fieldset>

            <div class="field" v-else-if="q.type === 'file'">
              <label class="ap-fl" :for="'a-f-' + q.id">{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></label>
              <label class="ap-drop" :class="{ over: dropOver === q.id }" :for="'a-f-' + q.id"
                @dragover.prevent="dropOver = q.id" @dragleave="dropOver = ''" @drop.prevent="dropFiles(q.id, $event)">
                <input class="ap-file" :id="'a-f-' + q.id" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" @change="addFiles(q.id, $event)">
                <span class="ap-drop-ic" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
                </span>
                <span class="ap-drop-main"><b>Choose files</b><span class="ap-drop-or"> or drop them here</span></span>
                <span class="ap-drop-help">{{ q.help || `Up to ${fileMax} files, ${fileMb} MB each: PDF, Word, JPG or PNG.` }}</span>
              </label>
              <ul class="ap-files" v-if="files[q.id].length">
                <li v-for="(f, i) in files[q.id]" :key="i">
                  <span class="ap-file-ic" aria-hidden="true">{{ (f.name.split('.').pop() || '').slice(0, 4).toUpperCase() }}</span>
                  <span class="ap-file-name">{{ f.name }}<small>{{ fmtSize(f.size) }}</small></span>
                  <button type="button" class="ap-file-view" @click="viewFile(f)">View</button>
                  <button type="button" class="ap-file-x" :aria-label="`Remove ${f.name}`" @click="files[q.id].splice(i, 1); refreshErrs()">×</button>
                </li>
              </ul>
            </div>

            <div class="field" v-else>
              <label :for="'a-' + q.id">{{ q.label }}<span class="ap-req" v-if="q.required"> *</span></label>
              <select v-if="q.type === 'choice'" class="select" :id="'a-' + q.id" v-model="a[q.id]">
                <option value="" disabled>Choose</option>
                <option v-for="o in q.options" :key="o" :value="o">{{ o }}</option>
              </select>
              <textarea v-else-if="q.type === 'long'" class="input ap-long" :id="'a-' + q.id" v-model="a[q.id]" :maxlength="q.max" :placeholder="q.placeholder"></textarea>
              <DateInput v-else-if="q.type === 'date'" :id="'a-' + q.id" v-model="a[q.id]" />
              <input v-else class="input" :id="'a-' + q.id" v-model="a[q.id]" :maxlength="q.max" :placeholder="q.placeholder" :type="inputType[q.type]"
                :inputmode="q.type === 'number' ? 'decimal' : q.digits ? 'numeric' : undefined" :autocomplete="q.role ? ({ name: 'name', phone: 'tel' }[q.role] || 'off') : q.type === 'email' ? 'email' : 'off'">
              <span class="help" v-if="q.help">{{ q.help }}</span>
            </div>
            <p class="ap-err" v-if="errs[q.id]" role="alert">{{ errs[q.id] }}</p>
          </div>
        </transition-group>
        </template>

        <!-- The last step: everything in one place, with a way back to each part -->
        <template v-else>
          <h1 ref="heading" tabindex="-1">Check your answers</h1>
          <p class="help">Look everything over. Press Edit to change a part, then you come straight back here.</p>
          <section class="ap-rev" v-for="(s, i) in steps" :key="s.id">
            <div class="ap-rev-head"><b>{{ s.title }}</b><button type="button" class="editlink" @click="editStep(i)">Edit</button></div>
            <dl>
              <template v-for="q in s.questions" :key="q.id">
                <template v-if="shown(q) && q.type !== 'info'">
                  <dt>{{ q.label }}</dt>
                  <dd :class="{ empty: !reviewValue(q) }">{{ reviewValue(q) || '–' }}</dd>
                </template>
              </template>
            </dl>
          </section>
        </template>
        </div>
        </transition>

        <div class="ap-summary" v-if="Object.keys(errs).length" role="alert">Please check the highlighted answers.</div>
        <div class="notice error" v-if="error" role="alert">{{ error }}</div>
        <div class="ap-foot">
          <button type="button" class="btn" v-if="step > 0" :disabled="busy" @click="back">Back</button>
          <button type="submit" class="btn btn-primary" :disabled="busy">{{ isReview ? (busy ? 'Sending…' : 'Send application') : backToReview ? 'Back to review' : 'Next' }}</button>
        </div>
      </form>
    </main>
    <div class="modal-back" v-if="view" @click.self="closeView" v-esc="closeView">
      <div class="modal ap-viewer" role="dialog" aria-label="File preview">
        <div class="ap-viewer-top"><b>{{ view.name }}</b><button type="button" class="ap-file-x" aria-label="Close" @click="closeView">×</button></div>
        <div class="ap-viewer-body">
          <img v-if="view.kind === 'image'" :src="view.url" :alt="view.name">
          <iframe v-else-if="view.kind === 'pdf'" :src="view.url" :title="view.name"></iframe>
          <p v-else class="help">A preview is not available for Word files. They are sent as they are.</p>
        </div>
        <div class="modal-foot">
          <a class="btn" v-if="view.kind === 'pdf'" :href="view.url" target="_blank" rel="noopener">Open in a new tab</a>
          <button class="btn btn-primary" type="button" @click="closeView">Close</button>
        </div>
      </div>
    </div>
    <footer class="ap-end">© {{ new Date().getFullYear() }} Widebed</footer>
  </div>
</template>

<script>
// The public job application: /apply (9 Dec 2026). No sign-in and no Firestore here: everything goes through api/apply.js.
// The questions come from the server (HR edits them in HR > Applications > Form builder; lib/application-form.js).
// The answers are sent first (that gives the reference number), then each file goes straight to HR's Google Drive.
import DateInput from '@/components/DateInput.vue';
import { MAX_ROWS } from '@/lib/application-fields.js';
import { FILE_MAX, FILE_MB, FILE_EXT } from '@/lib/application-fields.js';
import { questions, isShown, emptyRow, cleanAnswers, problemsBy } from '@/lib/application-form.js';

async function api(body) {
  const r = await fetch('/api/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not send. Check your connection and try again.');
  return j;
}

export default {
  components: { DateInput },
  data() {
    return { errs: {}, backToReview: false, view: null, dropOver: '', dark: false, draftOffer: null, savedAt: 0, openRow: {}, form: null, version: 0, loadError: '', a: {}, files: {}, step: 0, trap: '', error: '', busy: false, done: null, failed: [], progress: '',
      inputType: { email: 'email', phone: 'tel', number: 'text', text: 'text' }, maxRows: MAX_ROWS, fileMax: FILE_MAX, fileMb: FILE_MB };
  },
  computed: {
    // Steps whose questions are all hidden (or answered by an earlier choice) are skipped
    steps() { return this.form ? this.form.steps.filter(s => s.questions.some(q => this.shown(q))) : []; },
    // The questions showing now; one that appears after an answer (a follow-up) eases in
    visibleQs() { return this.cur.questions.filter(q => this.shown(q)); },
    // One more step after the questions: checking everything before it is sent
    total() { return this.steps.length + 1; },
    isReview() { return this.step >= this.steps.length; },
    cur() { return this.steps[Math.min(this.step, this.steps.length - 1)] || { title: '', questions: [] }; }
  },
  watch: {
    a: { deep: true, handler() { this.queueSave(); this.refreshErrs(); } },
    step() { this.queueSave(); }
  },
  mounted() {
    document.title = 'Job application · Widebed';
    let saved = '';
    try { saved = localStorage.getItem('apply-theme') || ''; } catch { /* private mode */ }
    this.setDark(saved ? saved === 'dark' : !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    this.load();
    // A reload would lose everything typed
    this.stay = e => { if (this.busy || (!this.done && this.form && this.touched())) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', this.stay);
  },
  beforeUnmount() {
    clearTimeout(this.saveTimer);
    this.closeView();
    window.removeEventListener('beforeunload', this.stay);
    document.documentElement.classList.remove('ap-dark');   // the rest of the app has no dark mode
    document.documentElement.style.colorScheme = '';
  },
  methods: {
    rowOf: emptyRow,

    // ---- A draft of the answers, kept in this browser only (never sent anywhere), for 7 days. Files cannot be kept. ----
    when(t) { return new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); },
    hasAnswers(a) {
      const filled = r => (typeof r === 'string' ? r.trim() : r && typeof r === 'object' && Object.values(r).some(x => String(x ?? '').trim()));
      return Object.values(a || {}).some(v => (Array.isArray(v) ? v.some(filled) : typeof v === 'string' && v.trim()));
    },
    readDraft() {
      try {
        const d = JSON.parse(localStorage.getItem('apply-draft') || 'null');
        if (d && d.a && Date.now() - d.at < 7 * 864e5) return d;
      } catch { /* private mode or damaged: no draft */ }
      return null;
    },
    clearDraft() { clearTimeout(this.saveTimer); this.savedAt = 0; try { localStorage.removeItem('apply-draft'); } catch { /* private mode */ } },
    queueSave() {
      if (!this.form || this.done || this.draftOffer) return;   // while the offer is open the old draft is kept
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        if (!this.hasAnswers(this.a)) return;
        try { localStorage.setItem('apply-draft', JSON.stringify({ at: Date.now(), version: this.version, step: this.step, a: this.a })); this.savedAt = Date.now(); } catch { /* full or private mode */ }
      }, 700);
    },
    // Copies back only what the current form still asks, with the same kind of answer; the declarations stay unticked
    continueDraft() {
      const d = this.draftOffer, from = d.a, a = this.a;
      for (const q of questions(this.form)) {
        if (q.type === 'yesno') { const m = from.medical?.[q.id]; if (m && ['yes', 'no'].includes(m.answer)) a.medical[q.id] = { answer: m.answer, raw: '' }; }
        else if (q.type === 'multi') { if (Array.isArray(from[q.id])) a[q.id] = from[q.id].filter(x => typeof x === 'string'); }
        else if (q.type === 'table') { if (Array.isArray(from[q.id])) a[q.id] = from[q.id].map(r => ({ ...emptyRow(q), ...Object.fromEntries(q.columns.map(c => [c.id, String(r?.[c.id] ?? '')])) })); if (q.required && !a[q.id].length) a[q.id] = [emptyRow(q)]; }
        else if (q.type !== 'check' && q.type !== 'file' && q.type !== 'info' && typeof from[q.id] === 'string') a[q.id] = from[q.id];
      }
      this.draftOffer = null;
      this.openRow = {};
      this.$nextTick(() => { this.step = Math.min(Math.max(0, Number(d.step) || 0), this.steps.length - 1); });
    },
    startOver() { this.draftOffer = null; this.clearDraft(); },
    // Table rows: only one is open at a time; a finished row folds into one line
    isOpen(q, i) { const o = this.openRow[q.id]; return (o === undefined ? this.a[q.id].length - 1 : o) === i; },
    shut(q) { this.openRow[q.id] = -1; },
    addRow(q) { this.a[q.id].push(emptyRow(q)); this.openRow[q.id] = this.a[q.id].length - 1; },
    removeRow(q, i) { this.a[q.id].splice(i, 1); this.openRow[q.id] = -1; },
    incomplete(q, r) { return q.columns.some(c => c.required && !String(r[c.id] ?? '').trim()); },
    summary(q, r) {
      const v = (c) => (c.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(r[c.id]) ? r[c.id].split('-').reverse().join('/') : r[c.id]);
      return q.columns.map(c => String(v(c) ?? '').trim()).filter(Boolean).slice(0, 3).join(' · ');
    },
    // The class goes on <html> so the date calendar (which opens outside this page) is dark too
    setDark(on) {
      this.dark = on;
      document.documentElement.classList.toggle('ap-dark', on);
      document.documentElement.style.colorScheme = on ? 'dark' : '';
    },
    toggleDark() {
      this.setDark(!this.dark);
      try { localStorage.setItem('apply-theme', this.dark ? 'dark' : 'light'); } catch { /* private mode */ }
    },
    shown(q) { return this.form ? isShown(this.form, q, this.a) : false; },
    touched() { const p = questions(this.form).find(q => q.role === 'position'); return !!(p && this.a[p.id]); },
    async load() {
      this.loadError = '';
      try {
        const { version, form } = await api({ action: 'form' });
        const a = { medical: {}, declarations: {} }, files = {};
        for (const q of questions(form)) {
          if (q.type === 'yesno') a.medical[q.id] = { answer: '', raw: '' };
          else if (q.type === 'check') a.declarations[q.id] = false;
          else if (q.type === 'multi') a[q.id] = [];
          else if (q.type === 'table') a[q.id] = q.required ? [emptyRow(q)] : [];
          else if (q.type === 'file') files[q.id] = [];
          else if (q.type !== 'info') a[q.id] = '';
        }
        Object.assign(this, { version, form, a, files, step: 0, openRow: {}, draftOffer: null, errs: {}, backToReview: false });
        const d = this.readDraft();
        if (d && this.hasAnswers(d.a)) this.draftOffer = d;   // asked first: this may be a shared computer
      } catch (e) { this.loadError = e.message; }
    },
    addFiles(id, e) { this.takeFiles(id, e.target.files); e.target.value = ''; },
    dropFiles(id, e) { this.dropOver = ''; this.takeFiles(id, e.dataTransfer.files); },
    // A look at the file before it is sent (from this device only; nothing is uploaded yet)
    viewFile(f) {
      this.closeView();
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      this.view = { name: f.name, url: URL.createObjectURL(f), kind: ['jpg', 'jpeg', 'png'].includes(ext) ? 'image' : ext === 'pdf' ? 'pdf' : 'other' };
    },
    closeView() { if (this.view) URL.revokeObjectURL(this.view.url); this.view = null; },
    fmtSize(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; },
    takeFiles(id, list) {
      this.error = '';
      for (const f of list) {
        if (!FILE_EXT.test(f.name)) this.error = `${f.name}: only PDF, Word, JPG or PNG files.`;
        else if (f.size > FILE_MB * 1024 * 1024 || !f.size) this.error = `${f.name}: each file must be ${FILE_MB} MB or less.`;
        else if (this.files[id].length >= FILE_MAX) this.error = `At most ${FILE_MAX} files.`;
        else this.files[id].push(f);
      }
      this.refreshErrs();
    },
    // What is missing on a step: { id, short } for each question; the short text goes under that question
    stepProblems(s) {
      const out = [];
      for (const q of s.questions) if (q.type === 'file' && q.required && this.shown(q) && !this.files[q.id].length) out.push({ id: q.id, short: 'Please add at least one file.' });
      return [...out, ...problemsBy(this.form, cleanAnswers(this.form, this.a), this.form.steps.indexOf(s))];
    },
    // Marks what is wrong on this step under each question and takes the person to the first one; true when nothing is wrong
    flag(s) {
      const list = this.stepProblems(s);
      this.errs = Object.fromEntries(list.map(p => [p.id, p.short]));
      if (!list.length) return true;
      for (const q of s.questions) if (q.type === 'table' && this.errs[q.id]) { const bad = this.a[q.id].findIndex(r => this.incomplete(q, r)); if (bad >= 0) this.openRow[q.id] = bad; }
      this.$nextTick(() => {
        const el = this.$el.querySelector('.ap-q.bad');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.querySelector('input, select, textarea, button')?.focus({ preventScroll: true });
      });
      return false;
    },
    // A message goes away as soon as that answer is put right
    refreshErrs() {
      if (!Object.keys(this.errs).length || this.isReview) return;
      const still = new Set(this.stepProblems(this.cur).map(p => p.id));
      this.errs = Object.fromEntries(Object.entries(this.errs).filter(([k]) => still.has(k)));
    },
    cell(c, v) { v = String(v ?? '').trim(); return c.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v; },
    reviewValue(q) {
      const a = this.a;
      if (q.type === 'yesno') return { yes: 'Yes', no: 'No' }[a.medical[q.id]?.answer] || '';
      if (q.type === 'check') return a.declarations[q.id] ? 'Agreed' : '';
      if (q.type === 'multi') return (a[q.id] || []).join(', ');
      if (q.type === 'file') return (this.files[q.id] || []).map(f => f.name).join('\n');
      if (q.type === 'table') return (a[q.id] || []).map(r => q.columns.map(c => this.cell(c, r[c.id])).filter(Boolean).join(' · ')).filter(Boolean).map((t, i) => `${i + 1}. ${t}`).join('\n');
      return this.cell(q, a[q.id]);
    },
    editStep(i) { this.backToReview = true; this.show(i); },
    show(i) {
      this.errs = {};
      this.step = i;
      this.$nextTick(() => { this.$el.scrollTop = 0; });
      setTimeout(() => this.$refs.heading?.focus({ preventScroll: true }), 220);   // after the step has slid in
    },
    back() { this.error = ''; this.backToReview = false; this.show(this.step - 1); },
    async next() {
      if (this.busy) return;
      this.error = '';
      if (!this.isReview) {
        if (!this.flag(this.cur)) return;
        if (this.backToReview || this.step >= this.steps.length - 1) { this.backToReview = false; return this.show(this.steps.length); }
        return this.show(this.step + 1);
      }
      // Sending: look at every step once more, and go to the first one with something missing
      for (let i = 0; i < this.steps.length; i++) {
        if (this.stepProblems(this.steps[i]).length) { this.step = i; this.backToReview = true; this.$nextTick(() => this.flag(this.steps[i])); return; }
      }
      this.busy = true; this.progress = 'Sending your application…';
      try {
        const answers = cleanAnswers(this.form, this.a);
        // Dates are kept as dd/mm/yyyy
        for (const q of questions(this.form)) if (q.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(answers[q.id])) answers[q.id] = answers[q.id].split('-').reverse().join('/');
        this.done = await api({ action: 'submit', answers, trap: this.trap, version: this.version });
        this.clearDraft();
      } catch (e) { this.error = e.message; this.busy = false; return; }
      // A robot that filled the hidden box gets no record, so there is nothing to attach files to
      if (this.trap) { this.busy = false; return; }
      await this.sendFiles(Object.entries(this.files).flatMap(([kind, list]) => list.map(file => ({ kind, file }))));
    },
    async sendFiles(list) {
      this.busy = true; this.error = ''; const failed = [];
      for (const [i, item] of list.entries()) {
        this.progress = `Uploading file ${i + 1} of ${list.length}…`;
        try {
          const { kind, file } = item, id = this.done.id;
          const { uploadUrl } = await api({ action: 'upload', step: 'start', id, kind, name: file.name, mimeType: file.type, size: file.size });
          const r = await fetch(uploadUrl, { method: 'PUT', body: file });
          if (!r.ok) throw new Error(`Upload failed (${r.status}).`);
          await api({ action: 'upload', step: 'done', id, kind, fileId: (await r.json()).id });
        } catch (e) { failed.push(item); this.error = e.message; }
      }
      this.failed = failed; this.busy = false;
    }
  }
};
</script>

<style>
/* Dark mode for the public form: the same variables the rest of the app reads, switched on <html> */
html { --ap-tint: #fbe6df; }
html.ap-dark {
  --ap-tint: #3d261d;
  --bg: #0e1116; --surface: #2a303b; --border: #5b6676; --line: #4b5565; --text: #ffffff; --text-2: #e4e8ee; --muted: #c2cad6;
  --accent: #ff9478; --accent-soft: #4a2b22; --hover: #343b48; --chip: #343b48; --head: #2a303a; --red-soft: #3a211b;
}

/* Dark mode: fields sit darker than the card so they read as inset, the main button keeps a strong fill, and small text stays readable */
html.ap-dark .ap .input, html.ap-dark .ap .select, html.ap-dark .ap textarea.input { background: #0f1318; border: 1.5px solid #66717f; color: #fff; }
html.ap-dark .ap .input::placeholder, html.ap-dark .ap textarea::placeholder { color: #a3adbb; opacity: 1; }
html.ap-dark .ap .input:focus, html.ap-dark .ap .select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(255, 138, 110, 0.25); }
html.ap-dark .ap .btn:not(.btn-primary) { background: #353d4a; border-color: #66717f; color: #fff; }
html.ap-dark .ap .btn:not(.btn-primary):hover { background: #424b5a; border-color: var(--accent); color: #fff; }
html.ap-dark .ap .btn-primary { background: #e8532f; border-color: #e8532f; color: #fff; font-weight: 700; }
html.ap-dark .ap .btn-primary:hover { background: #ec5f3f; }
html.ap-dark .ap .ap-req { color: #ffa88f; }
html.ap-dark .ap .field > label, html.ap-dark .ap legend, html.ap-dark .ap .ap-prog-top { color: #fff; }
html.ap-dark .ap .ap-segs i { background: #556070; }
html.ap-dark .ap .ap-segs i.on { background: var(--accent); }
html.ap-dark .ap .ap-drop { border-color: #66717f; background: #1c2129; }
</style>

<style scoped>
.ap { position: fixed; inset: 0; z-index: 200; overflow-y: auto; background: var(--bg); color: var(--text); display: flex; flex-direction: column; }
.ap-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.ap-bg-band { position: absolute; left: 0; right: 0; bottom: 0; height: clamp(15rem, 38vh, 23rem); background: var(--ap-tint); }
.ap-bg-wave { position: absolute; left: 0; width: 100%; top: -3.8rem; height: 3.85rem; fill: var(--ap-tint); display: block; }
.ap-bg-circle { position: absolute; right: -5rem; bottom: -7rem; width: 21rem; height: 21rem; border-radius: 50%; background: color-mix(in srgb, var(--accent) 9%, transparent); }
.ap-top, .ap-main, .ap-end { position: relative; z-index: 1; }
.ap-hero { text-align: center; margin: 0.25rem 0 1.375rem; }
.ap-hero h2 { margin: 0; font-size: 1.75rem; letter-spacing: -0.015em; }
.ap-hero p { margin: 0.4375rem auto 0; max-width: 28rem; color: var(--muted); font-size: 0.9063rem; line-height: 1.5; }
.ap-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; width: 100%; max-width: 62rem; margin: 0 auto; padding: 1.125rem clamp(1rem, 4vw, 2rem); box-sizing: border-box; }
.ap-brand { display: flex; align-items: center; gap: 0.6875rem; }
.ap-brand span:last-child { display: grid; line-height: 1.15; }
.ap-brand b { font-size: 0.9688rem; }
.ap-brand small { color: var(--muted); font-size: 0.75rem; }
.ap-logo { width: 2.5rem; height: 2.5rem; flex: none; display: block; }
.ap-theme { box-shadow: 0 1px 2px rgba(20, 26, 36, 0.06); display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding: 0.375rem 0.875rem 0.375rem 0.625rem; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
.ap-sw { position: relative; width: 2.125rem; height: 1.25rem; border-radius: 0.625rem; background: #c9ced6; transition: background 0.2s ease; }
.ap-sw i { position: absolute; top: 2px; left: 2px; width: 1rem; height: 1rem; border-radius: 50%; background: #fff; transition: transform 0.2s ease; }
.ap-theme[aria-pressed='true'] .ap-sw { background: var(--accent); }
.ap-theme[aria-pressed='true'] .ap-sw i { transform: translateX(0.875rem); }
.ap-main { flex: 1 0 auto; width: 100%; max-width: 42rem; margin: 0 auto; padding: 0 1rem 2rem; box-sizing: border-box; }
.ap-main .card { border-radius: 1.375rem; padding: 1.875rem 2.125rem 1.75rem; border-color: color-mix(in srgb, var(--border) 80%, transparent); box-shadow: 0 1px 2px rgba(20, 26, 36, 0.04), 0 18px 48px -18px rgba(20, 26, 36, 0.22); }
.ap-main h1 { font-size: 1.625rem; letter-spacing: -0.01em; margin: 0 0 0.375rem; outline: none; }
.ap-prog { margin: 0 0 1.25rem; }
html.ap-dark .ap-main .card { border-color: rgba(255, 255, 255, 0.18); box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.06), 0 28px 70px -18px rgba(0, 0, 0, 0.9); }
.ap-stepbody { min-width: 0; }
.ap-field-enter-active { transition: opacity 0.28s ease, transform 0.28s ease, max-height 0.34s ease; overflow: hidden; }
.ap-field-leave-active { transition: opacity 0.16s ease, max-height 0.22s ease; overflow: hidden; }
.ap-field-enter-from { opacity: 0; transform: translateY(-10px); max-height: 0; }
.ap-field-enter-to { max-height: 42rem; }
.ap-field-leave-from { max-height: 42rem; }
.ap-field-leave-to { opacity: 0; max-height: 0; }
.ap-field-move { transition: transform 0.25s ease; }
@media (prefers-reduced-motion: reduce) { .ap-field-enter-active, .ap-field-leave-active, .ap-field-move { transition: none; } }
.ap-step-enter-active { transition: opacity 0.22s ease, transform 0.22s ease; }
.ap-step-leave-active { transition: opacity 0.12s ease; }
.ap-step-enter-from { opacity: 0; transform: translateX(14px); }
.ap-step-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .ap-step-enter-active, .ap-step-leave-active { transition: none; } }
.ap-err { margin: 0.375rem 0 0; color: var(--danger); font-size: 0.8125rem; font-weight: 500; }
.ap-q.bad :deep(.input), .ap-q.bad :deep(.select) { border-color: var(--danger); }
.ap-q.bad .ap-drop { border-color: var(--danger); }
.ap-q.bad .ap-set legend, .ap-q.bad :deep(.field > label) { color: var(--danger); }
.ap-summary { margin-top: 0.75rem; padding: 0.625rem 0.875rem; border-radius: 0.75rem; background: var(--red-soft); color: var(--danger); font-size: 0.875rem; font-weight: 600; }
.ap-rev { border: 1px solid var(--border); border-radius: 0.9375rem; padding: 0.75rem 1rem 0.375rem; margin: 0 0 0.75rem; }
.ap-rev-head { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.375rem; font-size: 0.9375rem; }
.ap-rev dl { margin: 0; display: grid; grid-template-columns: minmax(0, 38%) minmax(0, 1fr); gap: 0.4375rem 0.875rem; padding-bottom: 0.5rem; }
.ap-rev dt { color: var(--muted); font-size: 0.8125rem; }
.ap-rev dd { margin: 0; font-size: 0.875rem; white-space: pre-line; overflow-wrap: anywhere; }
.ap-rev dd.empty { color: var(--muted); }
.ap-thanks { text-align: center; padding-top: 2.25rem; padding-bottom: 2rem; }
.ap-tick { width: 4rem; height: 4rem; border-radius: 50%; margin: 0 auto 1rem; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
.ap-thanks-msg { color: var(--text-2); margin: 0.25rem 0 1.25rem; }
.ap-ref { display: inline-grid; gap: 0.1875rem; padding: 0.75rem 1.5rem; border: 1px dashed var(--accent); border-radius: 0.9375rem; background: var(--accent-soft); margin-bottom: 1.25rem; }
.ap-ref span { font-size: 0.75rem; color: var(--muted); }
.ap-ref b { font-size: 1.5rem; letter-spacing: 0.06em; color: var(--accent); }
.ap-next { max-width: 26rem; margin: 0 auto 1rem; color: var(--muted); font-size: 0.875rem; line-height: 1.55; }
.ap-prog-top { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; font-size: 0.8125rem; font-weight: 600; }
.ap-muted { color: var(--muted); font-weight: 500; }
.ap-segs { display: flex; gap: 5px; margin-top: 0.625rem; }
.ap-segs i { flex: 1; height: 6px; border-radius: 3px; background: var(--line); transition: background 0.25s ease; }
.ap-segs i.on { background: var(--accent); }
.ap-req { color: var(--accent); }
.ap-resume { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; padding: 0.875rem 1rem; margin-bottom: 1.25rem; border-radius: 0.875rem; background: var(--accent-soft); }
.ap-resume > div:first-child { display: grid; gap: 0.125rem; min-width: 0; }
.ap-resume span { font-size: 0.8125rem; color: var(--text-2); }
.ap-resume-btns { display: flex; gap: 0.5rem; }
.ap-note { text-align: center; color: var(--muted); font-size: 0.78rem; margin: 1rem 0 0; }
.ap-trap { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
.ap-main :deep(.field) { margin-bottom: 1.125rem; }
.ap-main :deep(.field > label), .ap-main :deep(.ap-set legend) { font-size: 0.8125rem; font-weight: 600; margin-bottom: 0.375rem; }
.ap-main :deep(.input:not(textarea)), .ap-main :deep(.select) { min-height: 3rem; border-radius: 0.8125rem; font-size: 0.9063rem; }
.ap-main :deep(.input:focus), .ap-main :deep(.select:focus) { border-color: var(--accent); }
.ap-long { height: 7rem; padding-top: 0.625rem; }
.ap-set { border: 0; padding: 0; margin: 0 0 1.25rem; min-width: 0; }
.ap-set legend { padding: 0; }
.ap-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 0.875rem; }
.ap-q { grid-column: 1 / -1; min-width: 0; }
.ap-q.half { grid-column: auto; }
.ap-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 0.75rem; }
.ap-grid .field { grid-column: 1 / -1; min-width: 0; }
.ap-grid .field.half { grid-column: auto; }
.ap-row { border: 1px solid var(--border); border-radius: 0.875rem; padding: 0.875rem 0.875rem 0.25rem; margin-bottom: 0.625rem; }
.ap-row.shut { padding: 0.25rem 0.75rem; }
.ap-row-foot { display: flex; justify-content: flex-end; padding-bottom: 0.625rem; }
.ap-sum { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; }
.ap-sum-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.5rem; border: 0; background: transparent; padding: 0; font: inherit; font-size: 0.875rem; color: var(--text); text-align: left; cursor: pointer; }
.ap-sum-main span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ap-sum-main em { font-style: normal; font-size: 0.7188rem; font-weight: 600; color: var(--accent); background: var(--accent-soft); border-radius: 999px; padding: 0.0625rem 0.5rem; }
.ap-row-head { display: flex; justify-content: space-between; margin-bottom: 0.5rem; }
.ap-yn { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
.ap-yn .btn { min-height: 3rem; border-radius: 0.8125rem; }
.ap-fl { display: block; }
.ap-drop { position: relative; display: grid; justify-items: center; gap: 0.1875rem; padding: 1.375rem 1rem; border: 1.5px dashed var(--border); border-radius: 0.9375rem; background: var(--bg); text-align: center; cursor: pointer; transition: border-color 0.15s ease, background 0.15s ease; }
.ap-drop:hover, .ap-drop.over, .ap-drop:focus-within { border-color: var(--accent); background: var(--accent-soft); }
.ap-file { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
.ap-drop-ic { width: 2.75rem; height: 2.75rem; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); margin-bottom: 0.25rem; }
.ap-drop:hover .ap-drop-ic, .ap-drop.over .ap-drop-ic { background: var(--surface); }
.ap-drop-main { font-size: 0.9063rem; }
.ap-drop-main b { color: var(--accent); }
.ap-drop-or { color: var(--muted); }
.ap-drop-help { font-size: 0.75rem; color: var(--muted); max-width: 26rem; }
.ap-files { list-style: none; margin: 0.625rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
.ap-files li { display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0.625rem 0.5rem 0.5rem; border: 1px solid var(--border); border-radius: 0.8125rem; background: var(--surface); }
.ap-file-ic { flex: none; width: 2.25rem; height: 2.25rem; border-radius: 0.625rem; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); font-size: 0.625rem; font-weight: 700; letter-spacing: 0.02em; }
.ap-file-name { flex: 1; min-width: 0; display: grid; font-size: 0.8438rem; font-weight: 600; overflow-wrap: anywhere; }
.ap-file-name small { font-weight: 400; color: var(--muted); font-size: 0.75rem; }
.ap-file-view { flex: none; min-height: 2.25rem; padding: 0 0.875rem; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--accent); font: inherit; font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
.ap-file-view:hover { background: var(--accent-soft); border-color: var(--accent); }
.ap-viewer { max-width: 46rem; }
.ap-viewer-top { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; overflow-wrap: anywhere; }
.ap-viewer-body { background: var(--bg); border-radius: 0.75rem; padding: 0.5rem; max-height: 70vh; overflow: auto; }
.ap-viewer-body img { display: block; max-width: 100%; max-height: 66vh; margin: 0 auto; object-fit: contain; }
.ap-viewer-body iframe { display: block; width: 100%; height: 66vh; border: 0; border-radius: 0.5rem; background: #fff; }
.ap-file-x { flex: none; width: 2rem; height: 2rem; border: 0; border-radius: 50%; background: transparent; color: var(--muted); font-size: 1.25rem; line-height: 1; cursor: pointer; }
.ap-file-x:hover { background: var(--chip); color: var(--text); }
.ap-check { display: flex; gap: 0.625rem; align-items: flex-start; margin-bottom: 0.875rem; }
.ap-check input { margin-top: 0.2rem; flex: none; accent-color: var(--accent); }
.ap-info { margin: 0 0 1rem; padding: 0.75rem 0.875rem; border-radius: 0.75rem; background: var(--chip); }
.ap-info p { margin: 0.25rem 0 0; white-space: pre-wrap; }
.ap-foot { display: flex; justify-content: space-between; gap: 0.5rem; margin-top: 1.25rem; padding-top: 0.375rem; }
.ap-foot .btn { min-height: 3rem; border-radius: 0.8125rem; padding-left: 1.5rem; padding-right: 1.5rem; }
.ap-foot .btn-primary { min-width: 8rem; margin-left: auto; }
.ap-end { text-align: center; color: var(--muted); font-size: 0.75rem; padding: 1rem; }
@media (max-width: 340px) { .ap-q.half, .ap-grid .field.half { grid-column: 1 / -1; } }
@media (max-width: 600px) {
  .ap-hero h2 { font-size: 1.4375rem; }
  /* the progress stays on screen while a long step scrolls */
  .ap-prog.stick { position: sticky; top: 0; z-index: 4; background: var(--surface); margin: -1.375rem -1.125rem 1rem; padding: 0.875rem 1.125rem 0.625rem; border-radius: 1.375rem 1.375rem 0 0; box-shadow: 0 1px 0 var(--line); }
  .ap-rev dl { grid-template-columns: minmax(0, 1fr); gap: 0.125rem; }
  .ap-rev dd { margin-bottom: 0.4375rem; }
  .ap-hero { margin-bottom: 1rem; }
  .ap-bg-wave { top: -2.4rem; height: 2.45rem; }
  .ap-main { padding: 0 0.75rem 0; }
  .ap-main .card { padding: 1.375rem 1.125rem 0; border-radius: 1.375rem 1.375rem 0 0; margin-bottom: 0; }
  .ap-theme { padding: 0.25rem; min-width: 2.75rem; justify-content: center; font-size: 0; gap: 0; }
  .ap-foot { position: sticky; bottom: 0; background: var(--surface); margin: 1.25rem -1.125rem 0; padding: 0.75rem 1.125rem calc(0.75rem + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); }
  .ap-foot .btn { flex: 1; }
  .ap-foot .btn-primary { margin-left: 0; }
  .ap-note { margin-bottom: 1rem; }
}
</style>
