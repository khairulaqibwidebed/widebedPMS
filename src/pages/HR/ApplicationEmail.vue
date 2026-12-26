<template>
  <main class="content soft-page">
    <div class="page-head">
      <div><h1>Email messages</h1><div class="sub">The emails HR sends for job applications. Only HR and Directors can change them.</div></div>
      <div class="ae-btns">
        <button class="btn" type="button" v-if="canDesign" @click="$router.push('/HR/applications/design')">✎ Edit design</button>
        <button class="btn" type="button" @click="$router.push('/HR/applications')">← Applications</button>
      </div>
    </div>
    <div class="notice error" v-if="err" role="alert">{{ err }}</div>
    <div class="loading-bar" v-if="loading" role="status" aria-label="Loading"></div>

    <template v-if="!loading">
      <section class="card ae-card">
        <div class="ae-head">
          <div>
            <h3>Rejection email</h3>
            <p class="help">Sent to the applicant from the HR account (hr@widebed.com) when HR rejects an application and ticks "Send the applicant a rejection email". The reason HR picks is never included.</p>
          </div>
          <label class="ae-switch"><input type="checkbox" v-model="d.enabled"> <span>{{ d.enabled ? 'On' : 'Off' }}</span></label>
        </div>

        <div class="ae-grid">
          <div>
            <div class="field"><label for="ae-subject">Subject</label><input id="ae-subject" class="input" v-model="d.subject" :maxlength="limits.subject" placeholder="Your application to Widebed"></div>
            <div class="field">
              <label for="ae-body">Message</label>
              <textarea id="ae-body" ref="body" class="input ae-body" v-model="d.body" :maxlength="limits.body" rows="13"></textarea>
              <div class="ae-chips">
                <span class="help">Put in the person's details:</span>
                <button type="button" class="ae-chip" v-for="p in placeholders" :key="p[0]" :title="p[1]" @click="insert(p[0])">{{ p[0] }}</button>
              </div>
              <span class="help">{{ d.body.length }} of {{ limits.body }} characters. The tags in curly brackets are filled in for each person.</span>
            </div>
            <div class="field">
              <label for="ae-card">Signature card (a picture at the bottom of the email)</label>
              <input id="ae-card" ref="file" type="file" accept="image/jpeg,image/png" hidden @change="pickCard">
              <div class="ae-cardbox">
                <img v-if="d.signature" :src="d.signature" alt="Your signature card">
                <span class="help" v-else>No card yet. Upload your own, as a JPG or PNG.</span>
              </div>
              <div class="ae-cardbtns">
                <button class="btn" type="button" :disabled="reading" @click="$refs.file.click()">{{ reading ? 'Reading…' : d.signature ? 'Change picture' : 'Upload picture' }}</button>
                <button class="btn" type="button" v-if="d.signature" @click="d.signature = ''">Remove</button>
              </div>
            </div>
            <div class="ae-acts">
              <button class="btn" type="button" :disabled="saving" @click="reset">Use the standard message</button>
              <span class="ae-grow"></span>
              <span class="help" v-if="saved && !dirty">Saved</span>
              <button class="btn btn-primary" type="button" :disabled="!dirty || saving" @click="save">{{ saving ? 'Saving…' : 'Save' }}</button>
            </div>
          </div>

          <div>
            <div class="ae-cap">What the applicant sees</div>
            <div class="ae-mail">
              <div class="ae-mail-top"><span>From</span><b>Widebed HR (hr@widebed.com)</b></div>
              <div class="ae-mail-top"><span>To</span><b>Ahmad bin Abdullah</b></div>
              <div class="ae-mail-sub">{{ preview.subject || '(no subject)' }}</div>
              <MailPreview :html="previewHtml" />
            </div>
            <p class="help">Shown with the sample name "Ahmad bin Abdullah" and position "Site Supervisor".</p>
          </div>
        </div>
      </section>

      <section class="card ae-card">
        <div class="ae-head">
          <div>
            <h3>Check the connections</h3>
            <p class="help">Tries the two Google scripts that send these emails and shows what works and what does not. It sends no email and shows no password. Use it when an email did not arrive.</p>
          </div>
          <button class="btn" type="button" :disabled="checking" @click="runCheck">{{ checking ? 'Checking…' : 'Check now' }}</button>
        </div>
        <div class="notice error" v-if="checkErr" role="alert">{{ checkErr }}</div>
        <div class="ae-group" v-for="g in groups" :key="g.name">
          <b>{{ g.name }}</b>
          <ul class="ae-checks">
            <li v-for="(c, i) in g.checks" :key="i" :class="c.ok ? 'ok' : 'bad'">
              <span class="ae-mark" aria-hidden="true">{{ c.ok ? '✓' : '✕' }}</span>
              <span><b>{{ c.label }}</b><small v-if="c.detail">{{ c.detail }}</small></span>
            </li>
          </ul>
        </div>
      </section>

      <section class="card ae-card">
        <h3>New application email to HR</h3>
        <p class="help">When someone applies, the PMS emails HR a short note with the reference, the position and a link. It leaves out the applicant's details on purpose, so no personal data travels by email. The wording is fixed. The addresses that receive it are set by IT in the company Apps Script (the <code>NOTIFY_TO</code> setting).</p>
      </section>
    </template>
  </main>
</template>

<script>
// HR > Applications > Email messages (9 Dec 2026, Khairul): the rejection email's subject and message.
// Saved in applicationSettings/rejectEmail (rules Draft 1.53); the server (api/apply.js, action rejectEmail) reads it when HR rejects.
import { loadEmailSettings, saveEmailSettings, checkEmailConnections, loadDesign } from './applications.js';
import MailPreview from '@/components/MailPreview.vue';
import { can } from '@/lib/access.js';
import { DEFAULT_REJECT, MAIL_LIMITS, PLACEHOLDERS, SIGNATURE_MAX, rejectMail, mailHtml } from '@/lib/application-email.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';

const me = useSession();

export default {
  components: { MailPreview },
  data() { return { design: '', checking: false, checkErr: '', groups: [], loading: true, err: '', saving: false, saved: false, reading: false, d: { enabled: true, subject: '', body: '', signature: '' }, snap: '', limits: MAIL_LIMITS, placeholders: PLACEHOLDERS }; },
  computed: {
    dirty() { return JSON.stringify(this.d) !== this.snap; },
    preview() { return rejectMail(this.d, { name: 'Ahmad bin Abdullah', position: 'Site Supervisor' }); },
    previewHtml() {
      return mailHtml(this.preview.text, { design: this.design, who: { name: 'Ahmad bin Abdullah', position: 'Site Supervisor', receivedAt: new Date() }, withCard: !!this.d.signature })
        .replace('cid:card', this.d.signature);
    },
    canDesign() { return ['hr', 'director'].includes(me.role) && can(me, 'mailDesign.view'); }
  },
  async mounted() {
    this.stay = e => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', this.stay);
    loadDesign().then(v => { this.design = v; }).catch(() => {});   // the preview falls back to the standard design
    try {
      const s = await loadEmailSettings();
      this.set({ enabled: s ? s.enabled !== false : true, subject: s?.subject || DEFAULT_REJECT.subject, body: s?.body || DEFAULT_REJECT.body, signature: s?.signature || '' });
    } catch (e) { this.err = friendlyError(e, 'load the email settings'); this.set({ enabled: true, subject: DEFAULT_REJECT.subject, body: DEFAULT_REJECT.body, signature: '' }); }
    this.loading = false;
  },
  beforeUnmount() { window.removeEventListener('beforeunload', this.stay); },
  async beforeRouteLeave() {
    if (this.dirty && !await askConfirm({ title: 'Leave without saving?', message: 'Your changes to the email are not saved.', confirmText: 'Leave', danger: true })) return false;
  },
  methods: {
    async runCheck() {
      this.checking = true; this.checkErr = ''; this.groups = [];
      try { this.groups = (await checkEmailConnections()).groups; }
      catch (e) { this.checkErr = e.message || 'The check could not run.'; }
      this.checking = false;
    },
    // The picture is made small in the browser (at most 960 wide, on white) so it fits in the settings and loads fast in the email
    async pickCard(e) {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      this.err = '';
      if (!/^image\/(jpeg|png)$/.test(file.type) || file.size > 8 * 1024 * 1024) { this.err = 'Pick a JPG or PNG picture, 8 MB at most.'; return; }
      this.reading = true;
      try {
        const bmp = await createImageBitmap(file);
        let out = '';
        for (let width = Math.min(960, bmp.width); width >= 320; width = Math.round(width * 0.8)) {
          const c = document.createElement('canvas');
          c.width = width; c.height = Math.max(1, Math.round(bmp.height * width / bmp.width));
          const x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          x.drawImage(bmp, 0, 0, c.width, c.height);
          out = c.toDataURL('image/jpeg', 0.9);
          if (out.length <= SIGNATURE_MAX) break;
        }
        bmp.close?.();
        if (!out || out.length > SIGNATURE_MAX) throw new Error('too big');
        this.d.signature = out;
      } catch { this.err = 'That picture could not be used. Try another one.'; }
      this.reading = false;
    },
    set(d) { this.d = { ...d }; this.snap = JSON.stringify(this.d); },
    // Puts {name} or {position} where the cursor is in the message
    insert(tag) {
      const el = this.$refs.body, a = el.selectionStart ?? this.d.body.length, z = el.selectionEnd ?? a;
      this.d.body = this.d.body.slice(0, a) + tag + this.d.body.slice(z);
      this.$nextTick(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); });
    },
    async reset() {
      if (!await askConfirm({ title: 'Use the standard message?', message: 'The subject and message go back to the standard wording. Nothing is saved until you press Save.', confirmText: 'Use it' })) return;
      this.d.subject = DEFAULT_REJECT.subject; this.d.body = DEFAULT_REJECT.body;
    },
    async save() {
      this.err = '';
      if (!this.d.subject.trim() || !this.d.body.trim()) { this.err = 'The subject and the message cannot be empty.'; return; }
      this.saving = true;
      try {
        await saveEmailSettings(me, { enabled: this.d.enabled, subject: this.d.subject.trim(), body: this.d.body.trim(), signature: this.d.signature });
        this.set({ ...this.d, subject: this.d.subject.trim(), body: this.d.body.trim() });
        this.saved = true;
        toast.ok('Email settings saved');
      } catch (e) { this.err = friendlyError(e, 'save the email settings'); }
      this.saving = false;
    }
  }
};
</script>

<style scoped>
.ae-btns { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.ae-card { margin-bottom: 1rem; }
.ae-group { margin-top: 0.75rem; }
.ae-checks { list-style: none; margin: 0.375rem 0 0; padding: 0; display: grid; gap: 0.375rem; }
.ae-checks li { display: flex; gap: 0.625rem; align-items: flex-start; font-size: 0.875rem; }
.ae-checks small { display: block; color: var(--muted); font-size: 0.78rem; line-height: 1.45; overflow-wrap: anywhere; }
.ae-mark { flex: none; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: grid; place-items: center; font-size: 0.7188rem; font-weight: 700; color: #fff; margin-top: 1px; }
.ae-checks li.ok .ae-mark { background: var(--green, #17705f); }
.ae-checks li.bad .ae-mark { background: var(--danger, #dc2626); }
.ae-checks li.bad > span:last-child > b { color: var(--danger, #dc2626); }
.ae-card h3 { margin: 0 0 0.25rem; font-size: 1rem; }
.ae-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1rem; }
.ae-head p { margin: 0.25rem 0 0; max-width: 42rem; }
.ae-switch { display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 600; font-size: 0.875rem; white-space: nowrap; }
.ae-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
.ae-body { width: 100%; line-height: 1.55; padding-top: 0.625rem; resize: vertical; min-height: 14rem; }
.ae-chips { display: flex; gap: 0.375rem; align-items: center; flex-wrap: wrap; margin: 0.5rem 0 0.25rem; }
.ae-chip { border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 0.25rem 0.75rem; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--accent); cursor: pointer; }
.ae-chip:hover { background: var(--accent-soft); border-color: var(--accent); }
.ae-acts { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.75rem; }
.ae-grow { flex: 1; }
.ae-cap { font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); margin-bottom: 0.5rem; }
.ae-mail { border: 1px solid var(--border); border-radius: 0.875rem; background: var(--surface); overflow: hidden; }
.ae-mail-top { display: flex; gap: 0.75rem; padding: 0.5rem 0.875rem; border-bottom: 1px solid var(--line); font-size: 0.8125rem; }
.ae-mail-top span { width: 2.5rem; color: var(--muted); }
.ae-mail-sub { padding: 0.75rem 0.875rem 0.25rem; font-weight: 700; font-size: 0.9375rem; overflow-wrap: anywhere; }
.ae-cardbox { border: 1px dashed var(--border); border-radius: 0.75rem; padding: 0.625rem; background: #fff; min-height: 3.5rem; display: grid; place-items: center; }
.ae-cardbox img { max-width: 100%; height: auto; }
.ae-cardbtns { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
@media (max-width: 900px) { .ae-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
