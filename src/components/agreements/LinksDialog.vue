<template>
  <div class="drawer-back" @click="emit('close')"></div>
  <aside class="drawer wide lk" role="dialog" aria-label="Fill-in links" @keydown.esc="emit('close')">
    <div class="drawer-head">
      <!-- 25 Nov 2026 (Khairul): while making or editing a link, its heading is the popup's heading, with a way back to the list -->
      <div class="lk-headtxt">
        <button v-if="edit" type="button" class="link lk-back" @click="edit = null; slugMsg = ''">← All links</button>
        <h2>{{ edit ? editHeading : record ? 'Send to fill in & sign' : 'Fill-in links' }} <small>· {{ record ? record.title : form.name }}</small></h2>
      </div>
      <button class="icon-btn" aria-label="Close" @click="emit('close')">×</button>
    </div>

    <div class="drawer-body">
      <div class="notice error" v-if="error">{{ error }}</div>

      <!-- Just created: what to send -->
      <div class="lk-done" v-if="created">
        <b>Link ready.</b> Send the link and password to {{ created.kind === 'personal' ? 'the person' : 'the people' }} who should fill it in.
        <div class="lk-share">
          <code>{{ linkUrl(created.slug) }}</code>
          <span>Password: <code>{{ created.password }}</code></span>
        </div>
        <div class="ag-bar">
          <button class="btn btn-sm btn-primary" @click="copy(shareText(created), 'Message copied')">Copy message with link & password</button>
          <button class="btn btn-sm" @click="copy(linkUrl(created.slug), 'Link copied')">Copy link only</button>
          <button class="btn btn-sm btn-wa" @click="startWa(created)">Send by WhatsApp</button>
        </div>
        <form class="lk-wa" v-if="wa && wa.c === created" @submit.prevent="sendWa">
          <b>Send by WhatsApp · {{ wa.c.title }}</b>
          <div class="field">
            <label for="waPhone">Their WhatsApp number</label>
            <input id="waPhone" class="input" type="tel" inputmode="tel" v-model="wa.phone" placeholder="e.g. 012-345 6789 or +65 9123 4567" autocomplete="off">
            <span class="help">Leave empty to choose the chat in WhatsApp. Numbers starting with 0 are taken as Malaysian.</span>
          </div>
          <div class="field" v-if="!wa.c.password">
            <label for="waPass">Password to put in the message (optional)</label>
            <input id="waPass" class="input" v-model="wa.password" autocomplete="off" placeholder="Leave empty to send it separately" @input="wa.msg = shareText({ ...wa.c, password: wa.password })">
            <span class="help">Old passwords aren't stored. Type it if you know it, or set a new one with Edit.</span>
          </div>
          <div class="field">
            <label for="waMsg">Message</label>
            <textarea id="waMsg" class="input" rows="6" v-model="wa.msg"></textarea>
          </div>
          <div class="ag-bar">
            <button type="button" class="btn btn-sm" @click="wa = null">Cancel</button>
            <button type="submit" class="btn btn-sm btn-wa">Open WhatsApp</button>
          </div>
        </form>
        <p class="help">The password is not shown again. You can set a new one with Edit.</p>
      </div>

      <!-- New / edit -->
      <form v-if="edit" class="lk-form" @submit.prevent="save">
        <p class="help" v-if="edit.isNew && edit.kind === 'open'">Everyone who opens this link (and knows the password) fills in a new, blank form.</p>
        <p class="help" v-if="edit.isNew && edit.kind === 'personal'">Only for this record: the person checks what you filled in, completes the rest and signs.</p>
        <div class="field">
          <label for="lkSlug">Link name</label>
          <div class="lk-slug"><span :title="`${origin}/f/`">/f/</span><input id="lkSlug" class="input" v-model="edit.slug" :disabled="!edit.isNew" @input="edit.slug = slugify(edit.slug); slugMsg = ''" @blur="checkSlug" required maxlength="60"></div>
          <span class="ag-error" v-if="slugMsg">{{ slugMsg }}</span>
          <span class="help" v-else-if="edit.isNew">Small letters, numbers and dashes, e.g. <code>widebed-tenancy</code>. It can't be changed later.</span>
        </div>
        <div class="field"><label for="lkTitle">Title on the form</label><input id="lkTitle" class="input" v-model="edit.title" maxlength="120" required></div>
        <div class="field"><label for="lkIntro">Message at the top</label><textarea id="lkIntro" class="input" rows="2" v-model="edit.intro" maxlength="1000" placeholder="e.g. Please fill in your details and sign. It takes about 5 minutes."></textarea></div>
        <div class="field">
          <label for="lkTpl">PDF they can download</label>
          <select id="lkTpl" class="input select" v-model="edit.templateId">
            <option value="">No PDF (just send the answers)</option>
            <option v-for="t in templates" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </div>
        <div class="ag-row2">
          <div class="field">
            <!-- 25 Nov 2026 (Khairul): Make one sits by the label, so Password and Closes after are the same width -->
            <div class="lk-lbl"><label for="lkPass">{{ edit.isNew ? 'Password' : 'New password (leave empty to keep)' }}</label><button type="button" class="link lk-gen" @click="edit.password = makePassword()">Make one</button></div>
            <input id="lkPass" class="input" v-model="edit.password" :required="edit.isNew" minlength="4" autocomplete="new-password">
          </div>
          <div class="field"><label for="lkExp">Closes after</label><DateInput id="lkExp" v-model="edit.expiresAt" /></div>
        </div>
        <label class="ag-check-row" v-if="edit.kind === 'personal'"><input type="checkbox" v-model="edit.lockFilled"> Answers you already filled in can't be changed by them</label>
        <label class="ag-check-row"><input type="checkbox" v-model="edit.allowDownload"> They can download their copy after submitting</label>
        <div class="modal-foot">
          <button type="button" class="btn" @click="edit = null">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="busy || (edit.isNew && (!edit.slug || !!slugMsg || checking))">{{ busy ? 'Saving…' : edit.isNew ? 'Create link' : 'Save' }}</button>
        </div>
      </form>

      <div class="ag-bar lk-new" v-if="!edit">
        <!-- 25 Nov 2026 (Khairul): the note on the left, the + New link button on the right -->
        <span class="note" v-if="!record">Personal links for one record are made from the record (Send to fill in & sign).</span>
        <button v-if="record" class="btn btn-primary lk-new-btn" @click="startNew('personal')">+ New link for this record</button>
        <button v-else-if="isAdmin" class="btn btn-primary lk-new-btn" @click="startNew('open')">+ New link for anyone</button>
      </div>

      <form class="lk-wa" v-if="wa && wa.c !== created" @submit.prevent="sendWa">
          <b>Send by WhatsApp · {{ wa.c.title }}</b>
          <div class="field">
            <label for="waPhone">Their WhatsApp number</label>
            <input id="waPhone" class="input" type="tel" inputmode="tel" v-model="wa.phone" placeholder="e.g. 012-345 6789 or +65 9123 4567" autocomplete="off">
            <span class="help">Leave empty to choose the chat in WhatsApp. Numbers starting with 0 are taken as Malaysian.</span>
          </div>
          <div class="field" v-if="!wa.c.password">
            <label for="waPass">Password to put in the message (optional)</label>
            <input id="waPass" class="input" v-model="wa.password" autocomplete="off" placeholder="Leave empty to send it separately" @input="wa.msg = shareText({ ...wa.c, password: wa.password })">
            <span class="help">Old passwords aren't stored. Type it if you know it, or set a new one with Edit.</span>
          </div>
          <div class="field">
            <label for="waMsg">Message</label>
            <textarea id="waMsg" class="input" rows="6" v-model="wa.msg"></textarea>
          </div>
          <div class="ag-bar">
            <button type="button" class="btn btn-sm" @click="wa = null">Cancel</button>
            <button type="submit" class="btn btn-sm btn-wa">Open WhatsApp</button>
          </div>
        </form>

      <!-- 25 Nov 2026 (Khairul): the list hides while a link is being made or edited, and comes back on Cancel or Save -->
      <div class="table-wrap" v-if="shown.length && !edit">
        <table class="table">
          <thead><tr><th>Link</th><th>Type</th><th>Status</th><th class="num">Sent in</th><th>Closes</th><th></th></tr></thead>
          <tbody>
            <tr v-for="l in shown" :key="l.slug">
              <td><b>{{ l.title }}</b><br><small class="muted">/f/{{ l.slug }}</small></td>
              <td>{{ l.kind === 'personal' ? 'Personal' : 'Anyone' }}</td>
              <td><span class="pill" :class="linkState(l).pill">{{ linkState(l).label }}</span></td>
              <td class="num">{{ l.submissions || 0 }}</td>
              <td class="muted">{{ l.expiresAt || '—' }}</td>
              <td class="lk-acts">
                <button class="act-pill" @click="copy(linkUrl(l.slug), 'Link copied')">Copy link</button>
                <button class="act-pill wa" @click="startWa(l)">WhatsApp</button>
                <!-- 25 Nov 2026 (Khairul): Edit and Delete as quiet icons; Copy link and WhatsApp stay as labelled buttons -->
                <button class="lk-icon" type="button" title="Edit link" :aria-label="`Edit ${l.title || l.slug}`" @click="startEdit(l)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
                <button class="act-pill good" v-if="l.active === false" @click="toggle(l)">Turn on</button>
                <template v-if="deleting === l.slug">
                  <button class="act-pill danger" :disabled="busy" @click="remove(l)">{{ busy ? 'Deleting…' : 'Yes, delete' }}</button>
                  <button class="act-pill" @click="deleting = ''">Cancel</button>
                </template>
                <button class="lk-icon del" type="button" v-else-if="canDelete(l)" title="Delete link" :aria-label="`Delete ${l.title || l.slug}`" @click="deleting = l.slug"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="empty" v-else-if="!loading && !edit">No links yet.</p>
      <p class="notice ok lk-toast" v-if="toast">{{ toast }}</p>
    </div>
  </aside>
</template>

<script setup>
// Fill-in links for outside people. "Anyone" links (one per form, Agreement Setup) and personal links (one record).
import { ref, computed, onMounted, nextTick } from 'vue';
import { listLinks, getLink, createLink, saveLink, deleteLink } from '@/lib/agreements/data.js';
import { useSession } from '@/stores/session.js';
import { slugify, SLUG_OK, linkUrl, hashPassword, makePassword, linkState } from '@/lib/agreements/links.js';
import DateInput from '@/components/DateInput.vue';

const props = defineProps({
  form: { type: Object, required: true },
  templates: { type: Array, default: () => [] },
  record: { type: Object, default: null },   // { id, title } for a personal link
  isAdmin: Boolean
});
const emit = defineEmits(['close']);
const origin = window.location.origin;
const links = ref([]), loading = ref(true), busy = ref(false), error = ref(''), edit = ref(null), created = ref(null), slugMsg = ref(''), toast = ref('');
const shown = computed(() => (props.record ? links.value.filter(l => l.recordId === props.record.id) : links.value));

onMounted(async () => {
  try { links.value = await listLinks(props.form.id); } catch (e) { error.value = 'Could not load the links: ' + e.message; }
  loading.value = false;
  if (props.record && !shown.value.length) startNew('personal');
});

const checking = ref(false);
const editHeading = computed(() => (edit.value?.isNew ? (edit.value.kind === 'personal' ? 'New personal link' : 'New link for anyone') : 'Edit ' + (edit.value?.slug || '')));
// 25 Nov 2026 (Khairul): the form opens on a link name nobody uses yet (name, name-2, name-3 ...), so it never starts on an error
async function freeSlug(base) {
  const taken = new Set(links.value.map(l => l.slug));
  for (let n = 1; n <= 30; n++) {
    const s = n === 1 ? base : `${base.slice(0, 56)}-${n}`;
    if (taken.has(s)) continue;
    try { if (await getLink(s)) continue; } catch (_) { /* can't check: let save check again */ }
    return s;
  }
  return `${base.slice(0, 52)}-${Math.random().toString(36).slice(2, 6)}`;
}
async function startNew(kind) {
  created.value = null; slugMsg.value = '';
  let base = slugify(kind === 'personal' ? `${props.record.title}-${props.form.name}` : props.form.name);
  if (base.length < 3) base += '-form';
  edit.value = { isNew: true, kind, slug: base, title: props.form.name, intro: '', templateId: props.templates[0]?.id || '',
    password: makePassword(), expiresAt: '', lockFilled: true, allowDownload: true };
  checking.value = true;
  const free = await freeSlug(base);
  if (edit.value?.isNew && edit.value.slug === base) edit.value.slug = free;
  checking.value = false;
}
function startEdit(l) {
  created.value = null;
  edit.value = { isNew: false, kind: l.kind, slug: l.slug, title: l.title, intro: l.intro || '', templateId: l.templateId || '', password: '',
    expiresAt: l.expiresAt || '', lockFilled: !!l.lockFilled, allowDownload: l.allowDownload !== false };
}
async function checkSlug() {
  const s = edit.value?.slug;
  if (!edit.value?.isNew || !s) return true;
  if (!SLUG_OK.test(s)) { slugMsg.value = 'Use 3 to 60 small letters, numbers or dashes.'; return false; }
  try { if (await getLink(s)) { slugMsg.value = 'This link name is already used. Try another.'; return false; } } catch (_) {}
  return true;
}
async function save() {
  const e = edit.value;
  error.value = '';
  if (!(await checkSlug())) return;
  if (e.password && e.password.length < 4) { error.value = 'Use a password of at least 4 characters.'; return; }
  busy.value = true;
  try {
    const data = { title: e.title.trim(), intro: e.intro.trim(), templateId: e.templateId, expiresAt: e.expiresAt, lockFilled: e.lockFilled, allowDownload: e.allowDownload };
    if (e.password) Object.assign(data, await hashPassword(e.password));
    if (e.isNew) {
      await createLink(e.slug, { ...data, kind: e.kind, formId: props.form.id, ...(e.kind === 'personal' ? { recordId: props.record.id } : {}) });
      created.value = { slug: e.slug, password: e.password, kind: e.kind, title: data.title };
    } else {
      await saveLink(e.slug, data);
      toast.value = e.password ? 'Saved. Send the new password to the people using this link.' : 'Saved.';
    }
    links.value = await listLinks(props.form.id);
    edit.value = null;
  } catch (err) { error.value = err.code === 'permission-denied' ? 'You don\'t have permission to change this link.' : 'Could not save: ' + err.message; }
  busy.value = false;
}
async function toggle(l) {
  try { await saveLink(l.slug, { active: l.active === false }); l.active = l.active === false; }
  catch (e) { error.value = 'Could not change the link: ' + e.message; }
}

// The password is only known right after creating a link (it is saved scrambled), so older links say it comes separately.
const shareText = c => `Hi, please fill in and sign "${c.title}" here:\n${linkUrl(c.slug)}\n` +
  (c.password ? `Password: ${c.password}` : 'We will send you the password separately.') + '\n\nThank you,\nWidebed';

// ---- Send by WhatsApp: type their number (or leave it empty to pick the chat in WhatsApp) ----
const wa = ref(null);   // { c: the link, phone, msg }
function startWa(c) {
  wa.value = { c, phone: '', password: '', msg: shareText(c) };
  nextTick(() => document.getElementById('waPhone')?.focus());
}
// 012-345 6789 → 60123456789 (Malaysia). +65 9123 4567 → 6591234567. Empty = no number.
function waNumber(raw) {
  let n = String(raw || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) return n.slice(1).replace(/\D/g, '');
  if (n.startsWith('00')) return n.slice(2);
  if (n.startsWith('0')) return '6' + n;
  return n;
}
function sendWa() {
  const num = waNumber(wa.value.phone);
  if (wa.value.phone && num.length < 9) { error.value = 'That phone number looks too short.'; return; }
  error.value = '';
  window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(wa.value.msg), '_blank', 'noopener');
  wa.value = null;
}
// ---- Delete: Agreement Setup can delete any link; others only the personal links they made (same as the rules) ----
const session = useSession();
const deleting = ref('');
const canDelete = l => props.isAdmin || (l.kind === 'personal' && l.createdBy === session.user?.uid);
async function remove(l) {
  busy.value = true; error.value = '';
  try {
    await deleteLink(l.slug);
    links.value = links.value.filter(x => x.slug !== l.slug);
    if (created.value?.slug === l.slug) created.value = null;
    if (wa.value?.c.slug === l.slug) wa.value = null;
    toast.value = 'Link deleted. Records already sent in are kept.';
    setTimeout(() => { toast.value = ''; }, 2500);
  } catch (e) { error.value = e.code === 'permission-denied' ? 'You don\'t have permission to delete this link.' : 'Could not delete: ' + e.message; }
  deleting.value = ''; busy.value = false;
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast.value = msg; } catch (_) { toast.value = 'Copy did not work. Select the text and copy it.'; }
  setTimeout(() => { toast.value = ''; }, 2500);
}
</script>

<style scoped>
.lk .drawer-head small { color: var(--muted); font-weight: 500; font-size: 14px; }
.lk-done { background: var(--green-soft); border: 1px solid color-mix(in srgb, var(--green) 30%, transparent); border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; display: grid; gap: 10px; }
.lk-share { display: grid; gap: 4px; font-size: 13px; }
.lk-share code { background: var(--surface); padding: 4px 8px; border-radius: 6px; font-size: 13px; overflow-wrap: anywhere; }
.lk-form { margin-bottom: 16px; }
.lk-headtxt { display: grid; gap: 2px; min-width: 0; }
.lk-back { justify-self: start; font-size: 12px; }
.lk-form h3 { margin: 0 0 4px; font-size: 15px; }
.lk-slug { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--surface); }
.lk-slug span { align-self: stretch; display: flex; align-items: center; padding: 0 12px; margin-right: 10px; color: var(--muted); font-size: 13px; white-space: nowrap; background: var(--hover); border-right: 1px solid var(--border); }
.lk-lbl { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.lk-gen { font-size: 12px; }
.lk-slug .input { border: 0; border-radius: 0; padding-left: 0; }
.lk-new { margin-bottom: 12px; }
.lk-acts { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.lk-toast { position: sticky; bottom: 0; margin-top: 12px; }
code { font-size: 12px; }
.lk-wa { display: grid; gap: 10px; background: var(--surface); border: 1px solid color-mix(in srgb, #25D366 45%, transparent); border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; animation: rise var(--med, .2s) var(--ease, ease) both; }
.lk-wa .field { margin: 0; }
.lk-wa .ag-bar { justify-content: flex-end; }
.btn-wa { background: #25D366; border-color: #25D366; color: #fff; }
.btn-wa:hover { background: #1EBE5A; border-color: #1EBE5A; color: #fff; }
.act-pill.wa { color: #128C7E; border-color: color-mix(in srgb, #25D366 45%, transparent); background: color-mix(in srgb, #25D366 10%, transparent); }
.lk-icon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; cursor: pointer; padding: 0; vertical-align: middle; }
.lk-icon svg { width: 17px; height: 17px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: stroke var(--fast, .15s); }
.lk-icon:hover, .lk-icon:focus-visible { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.lk-icon:hover svg, .lk-icon:focus-visible svg { stroke: var(--accent); }
.lk-icon.del:hover, .lk-icon.del:focus-visible { background: var(--red-soft); }
.lk-icon.del:hover svg, .lk-icon.del:focus-visible svg { stroke: var(--danger); }
.lk-new-btn { margin-left: auto; }
</style>