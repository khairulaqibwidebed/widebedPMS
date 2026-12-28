<template>
  <main class="content wh">
    <div class="page-head">
      <div>
        <h1>Webhooks</h1>
        <div class="sub">Send PMS events to the automation app.</div>
      </div>
    </div>

    <div class="loading-bar" v-show="loading" style="margin-bottom:12px"></div>
    <div class="callout red" v-if="error" style="margin-bottom:12px">{{ error }}</div>

    <form v-if="!loading" @submit.prevent="save">
      <section class="card">
        <div class="wh-top">
          <h2>Issue tickets</h2>
          <label class="wh-sw"><span>{{ form.on ? 'On' : 'Off' }}</span><input type="checkbox" v-model="form.on"><i></i></label>
        </div>
        <label class="wh-l" for="wh-url">Webhook URL</label>
        <input id="wh-url" class="input" type="url" v-model.trim="form.url" placeholder="https://" autocomplete="off">
        <label class="wh-l" for="wh-secret">Signing secret</label>
        <div class="wh-row">
          <input id="wh-secret" ref="secret" class="input" type="password" v-model.trim="form.secret" :readonly="locked" autocomplete="new-password">
          <button type="button" class="btn" v-if="locked" @click="replaceSecret">Replace</button>
        </div>
        <div class="wh-hint">The secret from the webhook step. Turn on "Require HMAC signature" there, or anyone with the URL can call it.</div>
      </section>

      <section class="card">
        <h2>Maintenance email goes to</h2>
        <div class="wh-hint wh-under">Sent when a new On-site ticket is created.</div>
        <div class="wh-tiles">
          <label class="wh-tile" v-for="o in options" :key="o.value" :class="{ on: form.maintenanceTo === o.value }">
            <input type="radio" name="wh-to" :value="o.value" v-model="form.maintenanceTo">
            <span class="wh-ic">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="o.icon"/></svg>
            </span>
            <span class="wh-tick">{{ form.maintenanceTo === o.value ? '✓' : '' }}</span>
            <b>{{ o.title }}</b>
            <small>{{ o.note }}</small>
          </label>
        </div>
      </section>

      <div class="wh-foot">
        <button type="button" class="btn" :disabled="busy || testing || dirty || !saved.url" :title="dirty ? 'Save first' : ''" @click="test">{{ testing ? 'Sending…' : 'Send test' }}</button>
        <span class="wh-last" v-if="last" :class="{ bad: !last.ok }">{{ last.text }}</span>
        <button class="btn btn-primary" :disabled="busy || !dirty">{{ busy ? 'Saving…' : 'Save' }}</button>
      </div>
    </form>
  </main>
</template>

<script>
// Settings > Webhooks (28 Dec 2026). One document, secureConfig/issueWebhook, Director only; api/issue-webhook.js reads it.
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { audit, friendlyError } from '@/lib/finance-data.js';
import { callIssueWebhook } from '@/lib/issue-webhook.js';
import { toast } from '@/lib/toast.js';
import { useSession } from '@/stores/session.js';

const me = useSession();
const BLANK = { on: false, url: '', secret: '', maintenanceTo: 'all' };
const ref = () => doc(db, 'secureConfig', 'issueWebhook');
const pick = d => Object.fromEntries(Object.keys(BLANK).map(k => [k, d[k] ?? BLANK[k]]));

export default {
  data() {
    return {
      form: { ...BLANK }, saved: { ...BLANK }, lastCall: null, replacing: false, loading: true, busy: false, testing: false, error: '',
      options: [
        { value: 'all', title: 'Everyone on the property', note: 'All Maintenance staff who have this property',
          icon: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.2.8 3.5 2.8 3.5 5.5' },
        { value: 'unassigned', title: 'Only unassigned tickets', note: 'Picked people already get the assignment email',
          icon: 'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c0-3.6 2.9-6 6.5-6 1.6 0 3 .4 4.1 1.2M18 14v6M15 17h6' }
      ]
    };
  },
  computed: {
    dirty() { return JSON.stringify(this.form) !== JSON.stringify(this.saved); },
    locked() { return !!this.saved.secret && !this.replacing; },
    last() {
      const l = this.lastCall;
      if (!l?.lastAt) return null;
      const when = new Date(l.lastAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
      return { ok: l.lastOk, text: `Last sent ${when}: ${l.lastNote}` };
    }
  },
  async mounted() { await this.load(); this.loading = false; },
  methods: {
    async load() {
      try {
        const d = (await getDoc(ref())).data() || {};
        this.saved = pick(d); this.form = pick(d); this.lastCall = d; this.replacing = false;
      } catch (e) { this.error = friendlyError(e, 'load the webhook settings'); }
    },
    replaceSecret() { this.replacing = true; this.form.secret = ''; this.$nextTick(() => this.$refs.secret.focus()); },
    async save() {
      const f = this.form;
      if ((f.on || f.url) && !/^https:\/\//.test(f.url)) return this.error = 'The webhook URL must start with https://';
      this.busy = true; this.error = '';
      try {
        const batch = writeBatch(db);
        batch.set(ref(), { ...f, updatedAt: serverTimestamp(), updatedByName: me.name }, { merge: true });
        // The address and secret stay out of the audit log
        audit(batch, me, { action: 'webhook.update', entity: 'secureConfig/issueWebhook',
          changes: Object.keys(BLANK).filter(k => f[k] !== this.saved[k]).map(k => ({ field: k, old: null, new: ['url', 'secret'].includes(k) ? 'changed' : f[k] })) });
        await batch.commit();
        this.saved = { ...f }; this.replacing = false;
        toast('Webhook saved');
      } catch (e) { this.error = friendlyError(e, 'save the webhook'); }
      this.busy = false;
    },
    async test() {
      this.testing = true; this.error = '';
      try { await callIssueWebhook({ test: true }); toast('The webhook accepted the test'); }
      catch (e) { this.error = e.message; }
      await this.load();
      this.testing = false;
    }
  }
};
</script>

<style scoped>
.wh form { max-width: 44rem; }
.wh .card { margin-bottom: 14px; }
.wh h2 { margin: 0; font-size: 15px; }
.wh-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.wh-l { display: block; font-size: 12px; font-weight: 600; margin: 14px 0 4px; }
.wh .input { width: 100%; box-sizing: border-box; }
.wh-row { display: flex; gap: 8px; }
.wh-row .input { flex: 1; min-width: 0; }
.wh-hint { font-size: 12px; color: var(--muted); margin-top: 6px; }
.wh-under { margin: 4px 0 14px; }
.wh-sw { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; position: relative; }
.wh-sw input { position: absolute; opacity: 0; pointer-events: none; }
.wh-sw i { width: 36px; height: 20px; border-radius: 10px; background: var(--border); position: relative; transition: background var(--fast); }
.wh-sw i::after { content: ''; position: absolute; width: 16px; height: 16px; border-radius: 50%; background: #fff; top: 2px; left: 2px; transition: transform var(--fast); }
.wh-sw input:checked + i { background: var(--accent); }
.wh-sw input:checked + i::after { transform: translateX(16px); }
.wh-sw input:focus-visible + i { outline: 2px solid var(--brand); outline-offset: 2px; }
.wh-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wh-tile { position: relative; display: block; border: 1.5px solid var(--border); border-radius: 12px; padding: 16px; cursor: pointer; transition: border-color var(--fast), background var(--fast); }
.wh-tile.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent-soft) 55%, var(--surface)); }
.wh-tile input { position: absolute; opacity: 0; pointer-events: none; }
.wh-tile:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
.wh-ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; background: var(--chip); color: var(--muted); margin-bottom: 12px; }
.wh-tile.on .wh-ic { background: var(--accent); color: #fff; }
.wh-tile b { display: block; font-size: 14px; margin-bottom: 3px; }
.wh-tile small { display: block; font-size: 12px; line-height: 1.45; color: var(--muted); }
.wh-tick { position: absolute; top: 14px; right: 14px; width: 20px; height: 20px; border-radius: 50%; border: 1.5px solid var(--border); box-sizing: border-box; font-size: 12px; display: grid; place-items: center; }
.wh-tile.on .wh-tick { background: var(--accent); border-color: var(--accent); color: #fff; }
.wh-foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.wh-foot .btn-primary { margin-left: auto; }
.wh-last { font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 12px; background: var(--green-soft); color: var(--green); }
.wh-last.bad { background: var(--red-soft); color: var(--red); }
@media (max-width: 600px) { .wh-tiles { grid-template-columns: 1fr; } }
</style>
