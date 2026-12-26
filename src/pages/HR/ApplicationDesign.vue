<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Email design</h1><div class="sub">The layout of the rejection email. HR writes the message; this page sets what is around it.</div></div>
      <div><button class="btn" type="button" @click="$router.push('/HR/applications/email')">← Email messages</button></div>
    </div>
    <div class="notice error" v-if="err" role="alert">{{ err }}</div>
    <div class="loading-bar" v-if="loading" role="status" aria-label="Loading"></div>

    <section class="card" v-else-if="ready">
      <div class="ad-grid">
        <div>
          <label class="ad-cap" for="ad-html">HTML</label>
          <textarea id="ad-html" ref="box" class="ad-code" v-model="html" spellcheck="false" wrap="off"></textarea>
          <div class="ad-chips">
            <button type="button" class="ad-chip" v-for="t in tags" :key="t[0]" :title="t[1]" @click="insert(t[0])">{{ t[0] }}</button>
          </div>
          <span class="help" :class="{ bad: problem }">{{ problem || `${html.length} of ${max} characters.` }}</span>
        </div>
        <div>
          <div class="ad-cap">Preview (sample applicant)</div>
          <div class="ad-view"><MailPreview :html="preview" /></div>
        </div>
      </div>
      <div class="ad-acts">
        <button class="btn" type="button" :disabled="busy || html === standard" @click="useStandard">Use the standard design</button>
        <span class="ad-grow"></span>
        <span class="help" v-if="saved && !dirty">Saved</span>
        <button class="btn" type="button" :disabled="!!busy || !!problem" @click="test">{{ busy === 'test' ? 'Sending…' : 'Send a test to me' }}</button>
        <button class="btn btn-primary" type="button" :disabled="!dirty || !!busy || !!problem" @click="save">{{ busy === 'save' ? 'Saving…' : 'Save' }}</button>
      </div>
    </section>
  </main>
</template>

<script>
// HR > Applications > Email settings > Edit design (24 Dec 2026, Khairul). Directors, or HR with the 'mailDesign' tick.
// Saved in applicationSettings/rejectDesign (rules Draft 1.84); api/apply.js reads it when it sends.
import { loadDesign, saveDesign, testDesign, loadEmailSettings } from './applications.js';
import MailPreview from '@/components/MailPreview.vue';
import { STANDARD_DESIGN, DESIGN_TAGS, DESIGN_MAX, designProblem, rejectMail, mailHtml, signatureParts } from '@/lib/application-email.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';

const me = useSession();
const SAMPLE = { name: 'Ahmad bin Abdullah', position: 'Site Supervisor', receivedAt: new Date() };

export default {
  components: { MailPreview },
  data() { return { loading: true, ready: false, err: '', busy: '', saved: false, html: '', snap: '', settings: null, standard: STANDARD_DESIGN, tags: DESIGN_TAGS, max: DESIGN_MAX }; },
  computed: {
    dirty() { return this.html !== this.snap; },
    problem() { return designProblem(this.html); },
    preview() {
      const card = signatureParts(this.settings?.signature) ? this.settings.signature : '';
      // A design with a problem is still shown as typed, not replaced by the standard one
      const design = this.problem ? this.html + '{message}' : this.html;
      return mailHtml(rejectMail(this.settings, SAMPLE).text, { design, who: SAMPLE, withCard: !!card }).replace('cid:card', card);
    }
  },
  async mounted() {
    this.stay = e => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', this.stay);
    try {
      const [saved, settings] = await Promise.all([loadDesign(), loadEmailSettings()]);
      this.settings = settings;
      this.html = this.snap = saved || STANDARD_DESIGN;
      this.ready = true;   // not shown after a failed load, so a save cannot overwrite a design that was not read
    } catch (e) { this.err = friendlyError(e, 'load the email design'); }
    this.loading = false;
  },
  beforeUnmount() { window.removeEventListener('beforeunload', this.stay); },
  async beforeRouteLeave() {
    if (this.dirty && !await askConfirm({ title: 'Leave without saving?', message: 'Your changes to the design are not saved.', confirmText: 'Leave', danger: true })) return false;
  },
  methods: {
    insert(tag) {
      const el = this.$refs.box, a = el.selectionStart ?? this.html.length, z = el.selectionEnd ?? a;
      this.html = this.html.slice(0, a) + tag + this.html.slice(z);
      this.$nextTick(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); });
    },
    async useStandard() {
      if (!await askConfirm({ title: 'Use the standard design?', message: 'The box goes back to the standard design. Nothing is saved until you press Save.', confirmText: 'Use it' })) return;
      this.html = STANDARD_DESIGN;
    },
    async save() {
      this.err = ''; this.busy = 'save';
      const html = this.html;
      try {
        await saveDesign(me, html === STANDARD_DESIGN ? '' : html);
        this.snap = html;
        this.saved = true;
        toast.ok('Email design saved');
      } catch (e) { this.err = friendlyError(e, 'save the email design'); }
      this.busy = '';
    },
    async test() {
      this.err = ''; this.busy = 'test';
      try { toast.ok(`Test sent to ${(await testDesign(this.html)).to}`); }
      catch (e) { this.err = e.message || 'The test was not sent.'; }
      this.busy = '';
    }
  }
};
</script>

<style scoped>
.ad-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
.ad-cap { display: block; font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); margin-bottom: 0.5rem; }
.ad-code { display: block; width: 100%; height: 34rem; resize: vertical; padding: 0.875rem; border: 1px solid var(--border); border-radius: 0.75rem; background: #111827; color: #e2e8f0; font: 0.8125rem/1.6 Consolas, Menlo, monospace; }
.ad-view { border: 1px solid var(--border); border-radius: 0.75rem; overflow: auto; max-height: 34rem; }
.ad-chips { display: flex; gap: 0.375rem; flex-wrap: wrap; margin: 0.625rem 0 0.375rem; }
.ad-chip { border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 0.25rem 0.75rem; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--accent); cursor: pointer; }
.ad-chip:hover { background: var(--accent-soft); border-color: var(--accent); }
.bad { color: var(--danger, #dc2626); }
.ad-acts { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-top: 1rem; }
.ad-grow { flex: 1; }
@media (max-width: 900px) { .ad-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
