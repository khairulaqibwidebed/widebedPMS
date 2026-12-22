<template>
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <div class="modal lcd" role="dialog" :aria-label="`Contact ${lead.contactName || lead.id}`">
      <div class="lcd-head">
        <h2>{{ `Contact ${lead.contactName || lead.id}` }}</h2>
        <button type="button" class="lcd-x" aria-label="Close" @click="$emit('close')">✕</button>
      </div>
      <div class="tabs lcd-tabs" role="tablist">
        <button type="button" role="tab" v-for="c in CHANNELS" :key="c.k" :class="{ on: tab === c.k }" :aria-selected="tab === c.k" @click="tab = c.k">{{ c.label }}</button>
      </div>

      <template v-if="tab !== 'call'">
        <span class="lcd-to" v-if="tab === 'whatsapp'">{{ lead.phone ? `WhatsApp · ${lead.phone}` : 'WhatsApp' }}</span>
        <span class="lcd-to" v-else>{{ lead.email ? `Email · ${lead.email}` : 'Email' }}</span>
        <div class="lcd-lab">Template</div>
        <div class="lcd-tpl" role="radiogroup" aria-label="Template">
          <button type="button" role="radio" class="lcd-t" v-for="t in items[tab]" :key="t.id" :class="{ on: t.id === tplId[tab] }" :aria-checked="t.id === tplId[tab]" @click="pick(tab, t.id)">{{ t.name }}</button>
        </div>
        <template v-if="tab === 'email'">
          <div class="lcd-lab">Subject</div>
          <input class="input lcd-subject" v-model="subject" aria-label="Subject" maxlength="150">
        </template>
        <div class="lcd-lab">Message <span class="lcd-soft">· click to edit</span></div>
        <div class="lcd-box">
          <textarea ref="msg" class="lcd-msg" :class="{ mail: tab === 'email' }" v-model="text[tab]" aria-label="Message" @input="grow()"></textarea>
          <div class="lcd-bar"><span>Grows as you type</span><span>{{ `${text[tab].length} characters` }}</span></div>
        </div>
        <div class="notice error" v-if="!link">{{ problem }}</div>
        <div class="lcd-steps" v-else>
          <div><b>1</b>{{ tab === 'email' ? 'Open your email app' : 'Open WhatsApp' }}</div><div><b>2</b>Press send there</div><div><b>3</b>Come back, Confirm sent</div>
        </div>
      </template>

      <template v-else>
        <div class="lcd-num">
          <strong>{{ lead.phone || 'No phone number' }}</strong>
          <span v-if="lead.phone"><button type="button" class="btn" @click="copy()">Copy</button><a class="btn btn-primary" :href="tel">Call</a></span>
        </div>
        <p class="help">Call opens the phone dialler. On a computer, dial from your phone.</p>
        <div class="lcd-lab">How did it go?</div>
        <div class="lcd-tpl" role="radiogroup" aria-label="Call result">
          <button type="button" role="radio" class="lcd-t" v-for="r in results" :key="r" :class="{ on: r === result }" :aria-checked="r === result" @click="result = r">{{ r }}</button>
        </div>
        <div class="lcd-lab">Call note (optional)</div>
        <textarea class="input lcd-note" v-model="note" aria-label="Call note" maxlength="1000" placeholder="What was said, what to do next"></textarea>
        <p class="help">Saved to Notes and Activity. Only "Answered" sets the Reached out date.</p>
      </template>

      <div class="modal-foot">
        <span class="grow"></span>
        <button class="btn" @click="$emit('close')">Cancel</button>
        <button class="btn btn-primary" v-if="tab === 'call'" :disabled="!result || busy" @click="$emit('call', { result, note: note.trim() })">Save call</button>
        <button class="btn btn-primary" v-else :disabled="!link || !text[tab].trim()" @click="open()">{{ tab === 'email' ? 'Open email' : 'Open WhatsApp' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
import { loadTemplates, fillTemplate, waLink, mailLink, telLink, CALL_RESULTS } from '@/lib/lead-contact.js';
import { toast } from '@/lib/toast.js';

// Contact popup for one lead: WhatsApp, Email, Phone call. Emits 'sent' ({ channel, template, text }) when WhatsApp or the email app is opened
// (the page then asks "Did you send it?") and 'call' ({ result, note }) for a call; the page closes the popup once the call is saved.
// Editing the templates lives in the Settings popup (LeadTemplatesDialog), not here.
const CHANNELS = [{ k: 'whatsapp', label: 'WhatsApp' }, { k: 'email', label: 'Email' }, { k: 'call', label: 'Phone call' }];
export default {
  props: { lead: { type: Object, required: true }, myName: { type: String, default: '' }, busy: Boolean },
  emits: ['close', 'sent', 'call'],
  data() {
    return { CHANNELS, results: CALL_RESULTS, tab: this.lead.phone ? 'whatsapp' : 'email', items: { whatsapp: [], email: [] }, tplId: { whatsapp: '', email: '' },
      text: { whatsapp: '', email: '' }, subject: '', result: '', note: '' };
  },
  async mounted() {
    for (const c of ['whatsapp', 'email']) { this.items[c] = await loadTemplates(c); if (this.items[c][0]) this.pick(c, this.items[c][0].id); }
  },
  computed: {
    link() { return this.tab === 'email' ? mailLink(this.lead.email, this.subject, this.text.email) : waLink(this.lead.phone, this.text.whatsapp); },
    tel() { return telLink(this.lead.phone); },
    problem() {
      if (this.tab === 'email') return this.lead.email ? `${this.lead.email} does not look like an email address. Edit the details first.` : 'This lead has no email address.';
      return this.lead.phone ? `${this.lead.phone} does not look like a phone number WhatsApp can open. Edit the details first.` : 'This lead has no phone number.';
    }
  },
  watch: { tab() { this.$nextTick(() => this.grow()); } },
  methods: {
    // Each channel keeps its own text, so switching tabs does not lose what was typed
    pick(channel, id) {
      const t = this.items[channel].find(x => x.id === id); if (!t) return;
      const ctx = { lead: this.lead, myName: this.myName };
      this.tplId[channel] = id;
      this.text[channel] = fillTemplate(t.body, ctx);
      if (channel === 'email') this.subject = fillTemplate(t.subject, ctx);
      this.$nextTick(() => this.grow());
    },
    grow() { const el = this.$refs.msg; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } },
    async copy() {
      try { await navigator.clipboard.writeText(this.lead.phone); toast('Number copied.'); } catch { toast('Could not copy the number.'); }
    },
    open() {
      const channel = this.tab, t = this.items[channel].find(x => x.id === this.tplId[channel]);
      if (channel === 'email') window.location.href = this.link; else window.open(this.link, '_blank', 'noopener');
      this.$emit('sent', { channel, template: t?.name || 'Custom message', text: this.text[channel].trim() });
    }
  }
};
</script>

<style scoped>
.lcd { max-width: 600px; width: calc(100% - 32px); }
.lcd-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.lcd-head h2 { margin: 0 0 6px; }
.lcd-tabs { margin: 4px 0 14px; }
.lcd-subject { width: 100%; }
.lcd-msg.mail { background: var(--surface); color: var(--text); min-height: 150px; }
.lcd-note { width: 100%; min-height: 100px; resize: vertical; }
.lcd-num { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: var(--surface-2, #f5f6f8); border-radius: 14px; padding: 14px 16px; }
.lcd-num strong { font-size: 21px; }
.lcd-num span { display: flex; gap: 8px; }
.lcd-num a.btn { text-decoration: none; }
.lcd-to { display: inline-block; background: var(--surface-2, #f5f6f8); border-radius: 999px; padding: 4px 12px; font-size: 13.5px; }
.lcd-x { border: 0; background: none; color: var(--muted); font-size: 20px; cursor: pointer; line-height: 1; padding: 2px 6px; }
.lcd-lab { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin: 18px 0 8px; }
.lcd-soft { text-transform: none; letter-spacing: 0; font-weight: 500; }
.lcd-tpl { display: flex; gap: 8px; flex-wrap: wrap; }
.lcd-t { border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 10px; padding: 8px 14px; font: inherit; font-weight: 600; font-size: 14px; cursor: pointer; }
.lcd-t:hover { border-color: var(--accent); }
.lcd-t.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.lcd-box { border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
.lcd-msg { display: block; width: 100%; border: 0; outline: 0; resize: none; background: #e7ffd9; color: #1a2230; margin: 0; padding: 14px 16px; font: inherit; line-height: 1.5; min-height: 110px; }
.lcd-bar { display: flex; justify-content: space-between; border-top: 1px solid var(--border); padding: 8px 14px; color: var(--muted); font-size: 13px; }
.lcd-steps { display: flex; gap: 10px; margin-top: 16px; }
.lcd-steps > div { flex: 1; display: flex; gap: 8px; align-items: center; border-radius: 12px; background: var(--surface-2, #f5f6f8); padding: 10px 12px; font-size: 13px; color: var(--text-2); }
.lcd-steps b { width: 22px; height: 22px; border-radius: 50%; background: var(--accent); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; flex: none; }
@media (max-width: 560px) { .lcd-steps { flex-direction: column; } }
.grow { flex: 1; }
</style>
