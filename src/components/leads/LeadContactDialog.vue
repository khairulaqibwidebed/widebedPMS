<template>
  <div class="modal-back" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <div class="modal lcd" role="dialog" :aria-label="`Contact ${lead.contactName || lead.id}`">
      <div class="lcd-head">
        <div><h2>{{ `Contact ${lead.contactName || lead.id}` }}</h2>
          <span class="lcd-to">{{ lead.phone ? `WhatsApp · ${lead.phone}` : 'WhatsApp' }}</span></div>
        <button type="button" class="lcd-x" aria-label="Close" @click="$emit('close')">✕</button>
      </div>
      <div class="lcd-lab">Template</div>
      <div class="lcd-tpl" role="radiogroup" aria-label="Template">
        <button type="button" role="radio" class="lcd-t" v-for="t in items" :key="t.id" :class="{ on: t.id === tplId }" :aria-checked="t.id === tplId" @click="tplId = t.id">{{ t.name }}</button>
      </div>
      <div class="lcd-lab">Message <span class="lcd-soft">· click to edit</span></div>
      <div class="lcd-box">
        <textarea id="lcdMsg" ref="msg" class="lcd-msg" v-model="text" aria-label="Message" @input="grow()"></textarea>
        <div class="lcd-bar"><span>Grows as you type</span><span>{{ `${text.length} characters` }}</span></div>
      </div>
      <div class="notice error" v-if="!link">{{ lead.phone ? `${lead.phone} does not look like a phone number WhatsApp can open. Edit the details first.` : 'This lead has no phone number.' }}</div>
      <div class="lcd-steps" v-else>
        <div><b>1</b>Open WhatsApp</div><div><b>2</b>Press send there</div><div><b>3</b>Come back, Confirm sent</div>
      </div>
      <div class="modal-foot">
        <span class="grow"></span>
        <button class="btn" @click="$emit('close')">Cancel</button>
        <button class="btn btn-primary" :disabled="!link || !text.trim()" @click="open()">Open WhatsApp</button>
      </div>
    </div>
  </div>
</template>

<script>
import { loadTemplates, fillTemplate, waLink } from '@/lib/lead-contact.js';

// Template popup for one lead. Emits 'sent' ({ template, text }) when WhatsApp is opened: the page then asks "Did you send it?".
// Editing the templates lives on the Tenant Leads toolbar (LeadTemplatesDialog), not here.
export default {
  props: { lead: { type: Object, required: true }, myName: { type: String, default: '' } },
  emits: ['close', 'sent'],
  data() { return { items: [], tplId: '', text: '' }; },
  async mounted() { this.items = await loadTemplates(); this.tplId = this.items[0]?.id || ''; },
  computed: { link() { return waLink(this.lead.phone, this.text); } },
  watch: {
    tplId(id) { const t = this.items.find(x => x.id === id); if (t) { this.text = fillTemplate(t.body, { lead: this.lead, myName: this.myName }); this.$nextTick(() => this.grow()); } }
  },
  methods: {
    grow() { const el = this.$refs.msg; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } },
    open() {
      const t = this.items.find(x => x.id === this.tplId);
      window.open(this.link, '_blank', 'noopener');
      this.$emit('sent', { template: t?.name || 'Custom message', text: this.text.trim() });
    }
  }
};
</script>

<style scoped>
.lcd { max-width: 600px; width: calc(100% - 32px); }
.lcd-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.lcd-head h2 { margin: 0 0 6px; }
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
