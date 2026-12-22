<template>
  <div :class="{ 'modal-back': !embedded }" @click.self="!embedded && $emit('close')" v-esc="() => !embedded && $emit('close')">
    <div :class="embedded ? 'ltd-embed' : 'modal ltd'" role="dialog" aria-label="Message templates">
      <h2 v-if="!embedded">Message templates</h2>
      <p class="ltd-sub">Messages staff can send to a lead. Fields in curly brackets are filled in from the lead.</p>
      <div class="ltd-ch" role="radiogroup" aria-label="Channel">
        <button type="button" role="radio" v-for="c in channels" :key="c.k" :class="{ on: channel === c.k }" :aria-checked="channel === c.k" @click="setChannel(c.k)">{{ c.label }}</button>
      </div>
      <p class="muted" v-if="loading">Loading…</p>
      <div class="ltd-two" v-else>
        <div class="ltd-side" role="tablist" aria-label="Templates">
          <button type="button" role="tab" class="ltd-it" v-for="(t, i) in draft" :key="t.id" :class="{ on: i === cur }" :aria-selected="i === cur" @click="cur = i">
            <b>{{ t.name.trim() || 'New template' }}</b><small>{{ t.body.trim() || 'Empty message' }}</small>
          </button>
          <button type="button" class="ltd-add" @click="add()" :disabled="draft.length >= 20">+ Add template</button>
        </div>
        <div class="ltd-main" v-if="draft[cur]">
          <label for="ltdName">Template name</label>
          <input id="ltdName" class="input" v-model="draft[cur].name" placeholder="e.g. First contact" maxlength="60">
          <template v-if="channel === 'email'">
            <label for="ltdSubject">Subject</label>
            <input id="ltdSubject" class="input" v-model="draft[cur].subject" placeholder="e.g. Your enquiry {leadNo}" maxlength="150">
          </template>
          <label for="ltdBody">Message</label>
          <textarea id="ltdBody" ref="body" class="input ltd-body" v-model="draft[cur].body" rows="4" placeholder="Write the message" maxlength="1500" @input="grow()"></textarea>
          <div class="ltd-meta"><span>Click a field to put it in the message</span><span>{{ `${draft[cur].body.length} / 1500` }}</span></div>
          <div class="ltd-chips"><button type="button" v-for="f in fieldList" :key="f" class="ltd-chip" @click="insert(f)">{{ f }}</button></div>
          <label>Preview with a sample lead</label>
          <div class="ltd-pv" :class="{ mail: channel === 'email' }"><div class="ltd-bub"><b class="ltd-subj" v-if="channel === 'email' && previewSubject">{{ previewSubject }}</b>{{ preview || 'Nothing to show yet.' }}</div></div>
        </div>
      </div>
      <div class="notice error" v-show="err">{{ err }}</div>
      <div class="modal-foot"><button class="btn ltd-rm" v-if="draft[cur]" @click="remove()">Remove template</button><span class="grow"></span><button class="btn" @click="$emit('close')">Cancel</button><button class="btn btn-primary" @click="save()" :disabled="saving || loading">Save templates</button></div>
    </div>
  </div>
</template>

<script>
import { loadTemplates, saveTemplates, fillTemplate, TEMPLATE_FIELDS } from '@/lib/lead-contact.js';
import { askConfirm } from '@/lib/confirm.js';
import { friendlyError } from '@/lib/finance-data.js';

// Template editor, opened from the Templates button on the Tenant Leads toolbar (21 Dec 2026): list on the left, editor and live preview on the right
const SAMPLE = { contactName: 'Ilya Eremenko', lookingFor: 'Bukit Bintang · 2 guests · 1 Bedroom', propertyName: 'Bukit Bintang', id: 'LD-0123', assignedTo: 'Damay' };
export default {
  props: { myName: { type: String, default: '' }, embedded: { type: Boolean, default: false } },   // embedded = shown inside the Settings popup (no popup of its own)
  emits: ['close'],
  data() {
    return { channels: [{ k: 'whatsapp', label: 'WhatsApp' }, { k: 'email', label: 'Email' }], channel: 'whatsapp', drafts: { whatsapp: [], email: [] }, loaded: {},
      cur: 0, loading: true, saving: false, err: '', fieldList: TEMPLATE_FIELDS };
  },
  async mounted() {
    try { for (const c of this.channels) { this.drafts[c.k] = (await loadTemplates(c.k)).map(t => ({ ...t })); this.loaded[c.k] = JSON.stringify(this.drafts[c.k]); } }
    catch (e) { this.err = friendlyError(e, 'load the templates'); }
    this.loading = false;
  },
  computed: {
    draft() { return this.drafts[this.channel]; },
    preview() { return this.fill(this.draft[this.cur]?.body); },
    previewSubject() { return this.fill(this.draft[this.cur]?.subject); }
  },
  watch: { cur() { this.$nextTick(() => this.grow()); }, loading() { this.$nextTick(() => this.grow()); } },
  methods: {
    fill(text) { return fillTemplate(text, { lead: SAMPLE, myName: this.myName || 'Your name' }).trim(); },
    setChannel(k) { this.channel = k; this.cur = 0; this.err = ''; this.$nextTick(() => this.grow()); },
    grow() { const el = this.$refs.body; if (el) { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 100) + 'px'; } },
    insert(f) {
      const el = this.$refs.body, t = this.draft[this.cur]; if (!t) return;
      const a = el ? el.selectionStart : t.body.length, b = el ? el.selectionEnd : a;
      t.body = t.body.slice(0, a) + f + t.body.slice(b);
      this.$nextTick(() => { if (el) { el.focus(); el.setSelectionRange(a + f.length, a + f.length); } this.grow(); });
    },
    add() { this.draft.push({ id: 't' + Date.now().toString(36), name: '', body: '' }); this.cur = this.draft.length - 1; },
    async remove() {
      const t = this.draft[this.cur]; if (!t) return;
      if (!await askConfirm({ title: 'Remove this template?', message: `"${t.name.trim() || 'New template'}" will be removed when you press Save templates.`, confirmText: 'Remove', danger: true })) return;
      this.draft.splice(this.cur, 1); this.cur = Math.max(0, Math.min(this.cur, this.draft.length - 1));
    },
    // Only the list that was changed is written
    async save() {
      const changed = this.channels.filter(c => JSON.stringify(this.drafts[c.k]) !== this.loaded[c.k]);
      const empty = changed.find(c => !this.drafts[c.k].some(t => t.name.trim() && t.body.trim()));
      if (empty) { this.setChannel(empty.k); this.err = 'Keep at least one template with a name and a message.'; return; }
      this.saving = true; this.err = '';
      try {
        for (const c of changed) { await saveTemplates(this.drafts[c.k], this.myName, c.k); this.loaded[c.k] = JSON.stringify(this.drafts[c.k]); }
        this.$emit('close');
      }
      catch (e) { this.err = friendlyError(e, 'save the templates'); }
      this.saving = false;
    }
  }
};
</script>

<style scoped>
.ltd { max-width: 820px; width: calc(100% - 32px); max-height: 92vh; overflow-y: auto; }
.ltd-embed .modal-foot { margin-top: 14px; }
.ltd-sub { margin: 2px 0 14px; color: var(--muted); font-size: 13.5px; }
.ltd-ch { display: inline-flex; gap: 4px; background: var(--surface-2, #f5f6f8); border-radius: 10px; padding: 3px; margin-bottom: 12px; }
.ltd-ch button { border: 0; background: none; color: var(--muted); font: inherit; font-weight: 600; font-size: 13.5px; padding: 6px 14px; border-radius: 8px; cursor: pointer; }
.ltd-ch button.on { background: var(--surface); color: var(--accent); box-shadow: 0 1px 3px rgba(0,0,0,.14); }
.ltd-pv.mail { background: var(--surface-2, #f5f6f8); }
.ltd-pv.mail .ltd-bub { background: var(--surface); color: var(--text); max-width: 100%; }
.ltd-subj { display: block; margin-bottom: 8px; }
.ltd-two { display: grid; grid-template-columns: 220px minmax(0, 1fr); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
.ltd-side { background: var(--surface-2, #f7f8fa); border-right: 1px solid var(--border); padding: 10px; display: flex; flex-direction: column; gap: 4px; }
.ltd-it { display: block; width: 100%; text-align: left; border: 0; background: none; color: var(--text); font: inherit; padding: 10px 12px; border-radius: 10px; cursor: pointer; min-width: 0; }
.ltd-it b { display: block; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ltd-it small { display: block; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ltd-it:hover { background: var(--surface); }
.ltd-it.on { background: var(--surface); box-shadow: 0 1px 4px rgba(0,0,0,.15); color: var(--accent); }
.ltd-add { border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; padding: 10px 12px; text-align: left; cursor: pointer; }
.ltd-add:disabled { opacity: .5; cursor: default; }
.ltd-main { padding: 16px 18px; display: grid; gap: 6px; align-content: start; min-width: 0; }
.ltd-main label { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin-top: 8px; }
.ltd-main label:first-child { margin-top: 0; }
.ltd-body { resize: none; line-height: 1.5; min-height: 100px; }
.ltd-meta { display: flex; justify-content: space-between; color: var(--muted); font-size: 12.5px; }
.ltd-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ltd-chip { border: 1px solid var(--border); background: var(--surface-2, #f5f6f8); color: var(--text-2); border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 13px; cursor: pointer; }
.ltd-chip:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.ltd-pv { background: #efeae2; border-radius: 14px; padding: 14px; }
.ltd-bub { background: #d9fdd3; color: #1a2230; border-radius: 10px 10px 10px 3px; padding: 9px 12px; max-width: 92%; box-shadow: 0 1px 1px rgba(0,0,0,.15); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
.modal-foot .ltd-rm { color: #b3261e; border: 0; background: none; box-shadow: none; padding: 8px 4px; font-weight: 600; }
.modal-foot .ltd-rm:hover, .modal-foot .ltd-rm:focus-visible { background: none; border: 0; box-shadow: none; text-decoration: underline; }
.grow { flex: 1; }
@media (max-width: 640px) {
  .ltd-two { grid-template-columns: 1fr; }
  .ltd-side { border-right: 0; border-bottom: 1px solid var(--border); flex-direction: row; overflow-x: auto; }
  .ltd-it { width: 160px; flex: none; }
}
</style>
