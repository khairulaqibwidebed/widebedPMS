<template>
  <main class="content ri">
    <div class="loading-bar" v-show="loading || busy"></div>

    <div class="page-head">
      <div>
        <h1>Request Items</h1>
        <div class="sub">Ask Procurement for stock from the store room. They hand it over with a photo, then you confirm you got it.</div>
      </div>
      <div class="head-tools"><RefreshButton @refresh="go()" /></div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="String(tab === 'new')" :class="{ on: tab === 'new' }" @click="tab = 'new'">New request</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'mine')" :class="{ on: tab === 'mine' }" @click="tab = 'mine'">
        My requests<span class="pill red ri-badge" v-if="toConfirm">{{ toConfirm }}</span></button>
    </div>

    <!-- New request -->
    <section class="card ri-new" v-show="tab === 'new'">
      <div class="ri-form">
        <div class="field">
          <label for="ri-store">Store room</label>
          <select id="ri-store" class="input" v-model="f.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select>
        </div>
        <div class="field">
          <label for="ri-for">What is it for?</label>
          <input id="ri-for" class="input" v-model="f.forWhat" maxlength="120" placeholder="e.g. Willow W-12-03, or Office pantry">
        </div>
        <div class="field ri-wide">
          <label for="ri-why">Reason (optional)</label>
          <input id="ri-why" class="input" v-model="f.reason" maxlength="300" placeholder="e.g. Check-in prep, 2 guests, 3 nights">
        </div>
      </div>

      <div class="ri-pick">
        <label for="ri-search" class="ri-lbl">Add items</label>
        <input id="ri-search" class="input" type="search" v-model="search" placeholder="Search item name or code" autocomplete="off">
        <div class="ri-results" v-if="search.trim()">
          <button type="button" class="ri-result" v-for="it in found" :key="it.id" @click="add(it)">
            <span class="ri-thumb"><img v-if="it.photo" :src="it.photo" alt=""></span>
            <span class="ri-rtext"><b>{{ it.name }}</b><small :class="{ low: left(it) <= 0 }">{{ left(it) > 0 ? `${left(it)} ${it.unit} in ${storeName(f.storeId)}` : `None in ${storeName(f.storeId)}` }}</small></span>
            <span class="link">Add</span>
          </button>
          <p class="empty" v-if="!found.length">No item matches. Ask Procurement to add it.</p>
        </div>
      </div>

      <div class="ri-lines">
        <div class="ri-line" v-for="(x, i) in f.items" :key="x.itemId">
          <span class="ri-thumb"><img v-if="photoOf(x.itemId)" :src="photoOf(x.itemId)" alt=""></span>
          <div class="ri-ltext"><b>{{ x.name }}</b><small :class="{ low: x.qty > leftId(x.itemId) }">{{ x.qty > leftId(x.itemId) ? `Only ${leftId(x.itemId)} in stock` : `${leftId(x.itemId)} in stock` }}</small></div>
          <div class="ri-step">
            <button type="button" class="btn" :aria-label="`One less ${x.name}`" @click="x.qty > 1 ? x.qty-- : f.items.splice(i, 1)">−</button>
            <input class="input ri-qty" type="number" min="1" inputmode="numeric" v-model.number="x.qty" :aria-label="`How many ${x.name}`">
            <button type="button" class="btn" :aria-label="`One more ${x.name}`" @click="x.qty++">+</button>
          </div>
          <button type="button" class="icon-btn" :aria-label="`Remove ${x.name}`" @click="f.items.splice(i, 1)">×</button>
        </div>
        <p class="empty" v-if="!f.items.length">No items yet. Search above and tap Add.</p>
      </div>

      <div class="notice warn" v-if="formError">{{ formError }}</div>
      <div class="ri-foot">
        <span class="help">Procurement hands the items over and takes a photo. You then confirm here that you got them.</span>
        <button type="button" class="btn btn-primary" :disabled="busy || !f.items.length" @click="send()">{{ busy ? 'Sending…' : `Send request · ${count} item${count === 1 ? '' : 's'}` }}</button>
      </div>
    </section>

    <!-- My requests -->
    <section class="ri-mine" v-show="tab === 'mine'">
      <p class="empty" v-if="!loading && !mine.length">You haven't requested anything yet.</p>
      <article class="card ri-req" v-for="r in mine" :key="r.id" :class="{ act: r.status === 'handedOver' }">
        <div class="ri-req-head">
          <div><b>{{ r.ref }}</b> <span class="muted">· {{ r.forWhat }} · {{ stampText(r.createdAt) }}</span></div>
          <span class="pill" :class="REQ_STATUS[r.status]?.tone">{{ REQ_STATUS[r.status]?.label || r.status }}</span>
        </div>
        <ul class="ri-items">
          <li v-for="x in r.items" :key="x.itemId"><span>{{ x.name }}</span>
            <b v-if="['pending', 'rejected', 'cancelled'].includes(r.status)">{{ x.qty }}</b>
            <b v-else :class="{ short: x.given < x.qty }">{{ x.given < x.qty ? `${x.given} of ${x.qty}` : x.given }}</b></li>
        </ul>
        <p class="ri-note" v-if="r.rejectReason">{{ `Rejected: ${r.rejectReason}` }}</p>
        <p class="ri-note" v-if="r.handNote">{{ `Note from ${r.handedByName || 'Procurement'}: ${r.handNote}` }}</p>
        <p class="ri-note" v-if="r.disputeNote">{{ `You said: ${r.disputeNote}` }}</p>
        <p class="ri-note" v-if="r.resolveNote">{{ `Procurement: ${r.resolveNote}` }}</p>

        <div class="ri-photos" v-if="(r.photoIds || []).length">
          <button type="button" class="ri-ph" v-for="(p, i) in photos[r.id] || []" :key="p.id" @click="viewer = { list: photos[r.id], at: i }" :aria-label="`Open handover photo ${i + 1}`"><img :src="p.data" alt=""></button>
          <button type="button" class="link" v-if="!photos[r.id]" @click="loadFor(r)">Show handover photos</button>
        </div>

        <div class="ri-act" v-if="r.status === 'handedOver'">
          <template v-if="disputing === r.id">
            <label class="ri-lbl" :for="`ri-d-${r.id}`">What is wrong?</label>
            <textarea class="input" :id="`ri-d-${r.id}`" v-model="disputeNote" maxlength="300" placeholder="e.g. Only 3 bath towels, not 4"></textarea>
            <div class="ri-btns"><button type="button" class="btn" @click="disputing = ''">Back</button>
              <button type="button" class="btn btn-danger" :disabled="busy" @click="answer(r, false)">Send to Procurement</button></div>
          </template>
          <template v-else>
            <span class="help">{{ `Handed over by ${r.handedByName || 'Procurement'} · ${stampText(r.handedAt)}. Check the photo and the count.` }}</span>
            <div class="ri-btns"><button type="button" class="btn" @click="disputing = r.id; disputeNote = ''">Something is wrong</button>
              <button type="button" class="btn btn-primary ri-ok" :disabled="busy" @click="answer(r, true)">I received these</button></div>
          </template>
        </div>
        <div class="ri-act" v-if="r.status === 'pending'">
          <button type="button" class="link" :disabled="busy" @click="cancel(r)">Cancel request</button>
        </div>
      </article>
    </section>

    <PhotoViewer :images="viewer.list" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Request Items (/Procurement/request-items), 30 Nov 2026. Every staff member: ask for items from a store
// room, then confirm (or flag a problem) once Procurement hands them over with a photo. lib/inventory.js, rules Draft 1.20.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import RefreshButton from '@/components/RefreshButton.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import { loadSettings, loadItems, loadMyRequests, createRequest, cancelRequest, confirmRequest, loadPhotos, inStore, REQ_STATUS, stampText } from '@/lib/inventory.js';

const me = useSession();
const blank = storeId => ({ storeId, forWhat: '', reason: '', items: [] });

export default {
  components: { RefreshButton, PhotoViewer },
  data() {
    return { REQ_STATUS, tab: 'new', loading: true, busy: false, error: '', formError: '', stores: [], items: [], mine: [], search: '', f: blank(''),
      photos: {}, viewer: { list: [], at: null }, disputing: '', disputeNote: '' };
  },
  computed: {
    found() {
      const q = this.search.trim().toLowerCase();
      return this.items.filter(it => it.active !== false && !this.f.items.some(x => x.itemId === it.id)
        && [it.name, it.code, it.category].some(v => (v || '').toLowerCase().includes(q))).slice(0, 8);
    },
    count() { return this.f.items.reduce((s, x) => s + (Number(x.qty) || 0), 0); },
    toConfirm() { return this.mine.filter(r => r.status === 'handedOver').length; }
  },
  async mounted() {
    await this.go();
    if (this.toConfirm) this.tab = 'mine';
  },
  methods: {
    stampText,
    storeName(id) { return (this.stores.find(s => s.id === id) || {}).name || 'the store room'; },
    left(it) { return inStore(it, this.f.storeId); },
    leftId(id) { const it = this.items.find(x => x.id === id); return it ? inStore(it, this.f.storeId) : 0; },
    photoOf(id) { return (this.items.find(x => x.id === id) || {}).photo || ''; },
    async go() {
      this.loading = true; this.error = '';
      try {
        const [s, items, mine] = await Promise.all([loadSettings(), loadItems(), loadMyRequests(me)]);
        this.stores = s.stores; this.items = items; this.mine = mine;
        if (!this.f.storeId) this.f.storeId = s.stores[0]?.id || '';
        mine.filter(r => r.status === 'handedOver').forEach(r => this.loadFor(r));
      } catch (e) { this.error = friendlyError(e, 'load the items'); }
      this.loading = false;
    },
    add(it) { this.f.items.push({ itemId: it.id, name: it.name, unit: it.unit, qty: 1 }); this.search = ''; },
    async send() {
      this.formError = '';
      const over = this.f.items.find(x => x.qty > this.leftId(x.itemId));
      if (over && !await askConfirm({ title: 'More than in stock?', message: `${over.name}: you asked for ${over.qty}, the store room has ${this.leftId(over.itemId)}. Procurement may give you fewer. Send anyway?`, confirmText: 'Send anyway' })) return;
      this.busy = true;
      try {
        await createRequest(me, this.f);
        toast('Request sent to Procurement');
        this.f = blank(this.f.storeId);
        this.mine = await loadMyRequests(me);
        this.tab = 'mine';
      } catch (e) { this.formError = e.code ? friendlyError(e, 'send the request') : e.message; }
      this.busy = false;
    },
    async loadFor(r) {
      if (this.photos[r.id] || !(r.photoIds || []).length) return;
      try { this.photos = { ...this.photos, [r.id]: await loadPhotos(r.photoIds) }; } catch { /* the link stays */ }
    },
    async answer(r, ok) {
      this.busy = true;
      try {
        await confirmRequest(me, r, ok, this.disputeNote);
        toast(ok ? 'Thanks, marked as received' : 'Sent to Procurement');
        this.disputing = ''; this.mine = await loadMyRequests(me);
      } catch (e) { toast.error(e.code ? friendlyError(e, 'save your answer') : e.message); }
      this.busy = false;
    },
    async cancel(r) {
      if (!await askConfirm({ title: `Cancel ${r.ref}?`, message: 'Procurement will no longer see this request.', confirmText: 'Cancel request', danger: true })) return;
      this.busy = true;
      try { await cancelRequest(me, r); this.mine = await loadMyRequests(me); toast('Request cancelled'); }
      catch (e) { this.error = friendlyError(e, 'cancel the request'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.ri-new { display: grid; gap: 16px; max-width: 820px; }
.ri-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.ri-form .field { margin-bottom: 0; }
.ri-wide { grid-column: 1 / -1; margin-top: 12px; }
.ri-lbl { font-weight: 500; font-size: 13px; color: var(--text-2); }
.ri-pick { display: grid; gap: 6px; }
.ri-results { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.ri-result { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--line); background: var(--surface); text-align: left; color: var(--text); }
.ri-result:hover { background: var(--accent-soft); }
.ri-rtext, .ri-ltext { flex: 1; min-width: 0; display: grid; }
.ri-rtext small, .ri-ltext small { color: var(--muted); font-size: 12px; }
small.low { color: var(--amber); font-weight: 600; }
.ri-thumb { width: 40px; height: 40px; border-radius: 8px; background: var(--hover); flex: none; overflow: hidden; }
.ri-thumb img { width: 100%; height: 100%; object-fit: cover; }
.ri-lines { display: grid; gap: 8px; }
.ri-line { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; }
.ri-step { display: flex; align-items: center; gap: 6px; }
.ri-step .btn { width: 40px; padding: 0; font-size: 18px; }
.ri-qty { width: 64px; text-align: center; font-weight: 700; padding: 0 6px; }
.ri-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ri-badge { margin-left: 8px; }
.ri-mine { display: grid; gap: 12px; max-width: 820px; }
.ri-req { display: grid; gap: 10px; }
.ri-req.act { border-color: var(--accent); }
.ri-req-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ri-items { list-style: none; margin: 0; padding: 0; display: grid; }
.ri-items li { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.ri-items b { font-variant-numeric: tabular-nums; }
.ri-items b.short { color: var(--amber); }
.ri-note { margin: 0; font-size: 13px; color: var(--text-2); background: var(--hover); border-radius: 8px; padding: 8px 10px; }
.ri-photos { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.ri-ph { width: 88px; height: 88px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--hover); }
.ri-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ri-act { display: grid; gap: 8px; }
.ri-btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.ri-ok { background: var(--green); border-color: var(--green); }
@media (max-width: 640px) {
  .ri-form { grid-template-columns: minmax(0, 1fr); }
  .ri-form .field + .field { margin-top: 12px; }
  .ri-foot .btn, .ri-btns .btn { width: 100%; }
}
</style>
