<template>
  <main class="content ri">
    <div class="loading-bar" v-show="loading || busy"></div>

    <div class="page-head">
      <div>
        <h1>Item Requests</h1>
        <div class="sub">Ask Procurement for stock from the store room. They hand it over with a photo, then you confirm you got it.</div>
      </div>
      <div class="head-tools"><RefreshButton @refresh="go()" /></div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <!-- 1 Dec 2026: the PIC of a store room counts its stock from here -->
    <div class="card ri-pic" v-if="myPics.length">
      <div><b>{{ `You are the PIC of ${myPics.map(s => s.name).join(' and ')}` }}</b>
        <div class="muted small">Count what is on the shelf; Procurement or a Director approves it before the stock changes.</div></div>
      <router-link class="btn btn-primary" to="/Procurement/inventory/count">Count stock</router-link>
    </div>

    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="String(tab === 'new')" :class="{ on: tab === 'new' }" @click="tab = 'new'">New request</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'mine')" :class="{ on: tab === 'mine' }" @click="tab = 'mine'">
        My requests<span class="pill amber ri-badge" v-if="toConfirm">{{ toConfirm }}</span></button>
    </div>

    <!-- New request -->
    <section class="ri-new" v-show="tab === 'new'">
      <div class="card ri-where">
        <div class="ri-where-row">
          <div class="field" v-if="!other">
            <label for="ri-prop">Property</label>
            <select id="ri-prop" class="input" v-model="f.propertyId" @change="f.unitId = ''">
              <option value="" disabled>Pick a property</option>
              <option v-for="p in places" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div class="field" v-if="!other">
            <label for="ri-unit">Unit</label>
            <select id="ri-unit" class="input" v-model="f.unitId" :disabled="!f.propertyId">
              <option value="">Whole property / common area</option>
              <option v-for="u in unitsOf" :key="u.id" :value="u.id">{{ u.code }}</option>
            </select>
          </div>
          <div class="field ri-grow" v-if="other">
            <label for="ri-other">What is it for?</label>
            <input id="ri-other" class="input" v-model="f.other" maxlength="120" placeholder="e.g. Office pantry, marketing photo shoot">
          </div>
          <div class="field">
            <label for="ri-store">Store room</label>
            <select id="ri-store" class="input" v-model="f.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select>
          </div>
        </div>
        <div class="ri-chips">
          <button type="button" class="pill-btn" :class="{ on: other }" :aria-pressed="String(other)" @click="other = !other">{{ other ? 'Pick a property instead' : 'Office / other' }}</button>
          <button type="button" class="pill-btn" v-if="lastReq" @click="repeat(lastReq)">{{ `Repeat last request (${lastReq.items.length} item${lastReq.items.length > 1 ? 's' : ''})` }}</button>
        </div>
        <div class="field ri-reason"><label for="ri-why">Reason (optional)</label>
          <input id="ri-why" class="input" v-model="f.reason" maxlength="300" placeholder="e.g. Check-in prep, 2 guests, 3 nights"></div>
      </div>

      <div class="toolbar ri-tools">
        <input class="input" type="search" v-model="search" placeholder="Search item name or code" aria-label="Search items">
        <div class="pills" role="group" aria-label="Category">
          <button type="button" class="pill-btn" v-for="c in catFilters" :key="c" :class="{ on: cat === c }" :aria-pressed="String(cat === c)" @click="cat = c">{{ c === 'all' ? 'All' : c }}</button>
        </div>
      </div>

      <div class="ri-grid">
        <div class="ri-tile" v-for="it in shownItems" :key="it.id" :class="{ on: qtyOf(it.id) }">
          <button type="button" class="ri-pic" @click="add(it)" :aria-label="`Add ${it.name}`"><img :src="it.photo" alt=""></button>
          <div class="ri-tile-body">
            <div class="ri-name" :title="it.name">{{ it.name }}</div>
            <div class="ri-row">
              <span class="small" :class="stockTone(it)">{{ stockText(it) }}</span>
              <div class="ri-step" v-if="qtyOf(it.id)">
                <button type="button" :aria-label="`One less ${it.name}`" @click="dec(it)">−</button>
                <input type="number" min="1" inputmode="numeric" :value="qtyOf(it.id)" @input="setQty(it, $event.target.value)" :aria-label="`How many ${it.name}`">
                <button type="button" :aria-label="`One more ${it.name}`" @click="add(it)">+</button>
              </div>
              <button type="button" class="ri-add" v-else @click="add(it)" :aria-label="`Add ${it.name}`">+</button>
            </div>
          </div>
        </div>
        <p class="empty" v-if="!loading && !shownItems.length">{{ items.length ? 'No item matches.' : 'No items yet. Ask Procurement to add them.' }}</p>
      </div>

      <div class="ri-bar" v-if="f.items.length">
        <div class="ri-bar-pics"><img v-for="x in f.items.slice(0, 4)" :key="x.itemId" :src="photoOf(x.itemId)" alt=""></div>
        <span class="ri-bar-text">{{ `${f.items.length} item${f.items.length > 1 ? 's' : ''} · ${count} piece${count === 1 ? '' : 's'} · ${forText}` }}</span>
        <span class="notice warn ri-err" v-if="formError">{{ formError }}</span>
        <button type="button" class="btn" @click="f.items = []">Clear</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="send()">{{ busy ? 'Sending…' : 'Send request' }}</button>
      </div>
    </section>

    <!-- My requests -->
    <section class="ri-mine" v-show="tab === 'mine'">
      <p class="empty" v-if="!loading && !mine.length">You haven't requested anything yet.</p>
      <article class="card ri-req" v-for="r in mine" :key="r.id" :id="`req-${r.id}`" :class="{ act: r.status === 'handedOver', hl: r.id === highlight }">
        <div class="ri-req-head">
          <div><b>{{ r.ref }}</b> <span class="muted">· {{ r.forWhat }} · {{ stampText(r.createdAt) }}</span></div>
          <span class="pill" :class="REQ_STATUS[r.status]?.tone">{{ r.status === 'handedOver' ? 'Check and confirm' : REQ_STATUS[r.status]?.label || r.status }}</span>
        </div>
        <div class="ri-items">
          <div class="ri-item" v-for="x in r.items" :key="x.itemId">
            <span class="ri-th"><img v-if="photoOf(x.itemId)" :src="photoOf(x.itemId)" alt=""></span>
            <span class="ri-iname">{{ x.name }}</span>
            <b v-if="['pending', 'rejected', 'cancelled'].includes(r.status)">{{ x.qty }}</b>
            <b v-else :class="{ short: x.given < x.qty }">{{ x.given < x.qty ? `${x.given} of ${x.qty}` : x.given }}</b>
          </div>
        </div>
        <p class="ri-note owed" v-if="owedOf(r)">{{ `${owedOf(r)} still owed. You'll get a notification when they're handed over; no need to ask again.` }}</p>
        <p class="ri-note" v-if="r.shortReason">{{ `Not given: ${r.shortReason}` }}</p>
        <p class="ri-note" v-if="r.rejectReason">{{ `Rejected: ${r.rejectReason}` }}</p>
        <p class="ri-note" v-if="r.owedCancelReason">{{ `Owed items cancelled: ${r.owedCancelReason}` }}</p>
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
            <div class="ri-btns"><button type="button" class="btn ri-bad" @click="disputing = r.id; disputeNote = ''">Something is wrong</button>
              <button type="button" class="btn btn-primary ri-ok" :disabled="busy" @click="answer(r, true)">I received these</button></div>
          </template>
        </div>
        <div class="ri-act ri-foot" v-if="r.status === 'pending'"><button type="button" class="link" :disabled="busy" @click="cancel(r)">Cancel request</button></div>
        <div class="ri-act ri-foot" v-if="['confirmed', 'resolved', 'rejected', 'cancelled'].includes(r.status)"><button type="button" class="link" @click="repeat(r)">Request again</button></div>
      </article>
    </section>

    <PhotoViewer :images="viewer.list" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Request Items (/Procurement/request-items), 30 Nov 2026 (round 2 the same day). Every staff member: pick the
// property and unit (or Office / other), tap item pictures to build the request, then confirm (or flag a problem) once
// Procurement hands it over with a photo. Items without a photo or switched off aren't offered. ?req=<id> opens one request.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { myProperties, NO_PROPERTY } from '@/lib/property-scope.js';
import RefreshButton from '@/components/RefreshButton.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import { loadSettings, loadItems, loadPlaces, loadMyRequests, createRequest, cancelRequest, confirmRequest, loadPhotos, inStore, owedOf, picStores, REQ_STATUS, stampText } from '@/lib/inventory.js';

const me = useSession();
const blank = storeId => ({ storeId, propertyId: '', unitId: '', other: '', reason: '', items: [] });

export default {
  components: { RefreshButton, PhotoViewer },
  data() {
    return { REQ_STATUS, tab: 'new', loading: true, busy: false, error: '', formError: '', stores: [], items: [], allPlaces: [], mine: [], search: '', cat: 'all',
      other: false, f: blank(''), photos: {}, viewer: { list: [], at: null }, disputing: '', disputeNote: '', highlight: '' };
  },
  computed: {
    // Staff limited to some properties see those; everyone else (or nobody given properties yet) sees them all
    myPics() { return picStores(me, { stores: this.stores }); },
    places() { const m = myProperties(me); return !m || m.includes(NO_PROPERTY) ? this.allPlaces : this.allPlaces.filter(p => m.includes(p.id)); },
    unitsOf() { return (this.places.find(p => p.id === this.f.propertyId) || {}).units || []; },
    requestable() { return this.items.filter(it => it.active !== false && it.photo); },
    catFilters() { return ['all', ...new Set(this.requestable.map(it => it.category))]; },
    shownItems() {
      const q = this.search.trim().toLowerCase();
      return this.requestable.filter(it => (this.cat === 'all' || it.category === this.cat) && (!q || [it.name, it.code].some(v => (v || '').toLowerCase().includes(q))));
    },
    count() { return this.f.items.reduce((s, x) => s + (Number(x.qty) || 0), 0); },
    toConfirm() { return this.mine.filter(r => r.status === 'handedOver').length; },
    lastReq() { return this.mine.find(r => r.status !== 'cancelled'); },
    place() {
      if (this.other) return null;
      const p = this.places.find(x => x.id === this.f.propertyId); if (!p) return {};
      const u = p.units.find(x => x.id === this.f.unitId);
      return { propertyId: p.id, propertyName: p.name, unitId: u?.id || '', unitCode: u?.code || '' };
    },
    forText() { return this.other ? (this.f.other || 'say what it is for') : this.place?.propertyName ? [this.place.propertyName, this.place.unitCode].filter(Boolean).join(' · ') : 'pick a property'; }
  },
  watch: {
    '$route.query.req'(id) { if (id) this.focus(id); },
    // The picked tab goes into the address, so refresh keeps it (3 Dec 2026)
    '$route.query.tab'(t) { if (this.$route.path === '/Procurement/request-items') this.tab = t === 'mine' ? 'mine' : 'new'; },
    tab(t) { if (this.$route.path === '/Procurement/request-items' && (this.$route.query.tab || 'new') !== t) this.$router.replace({ query: { ...this.$route.query, tab: t } }); }
  },
  async mounted() {
    await this.go();
    if (this.$route.query.req) this.focus(this.$route.query.req);
    else if (['new', 'mine'].includes(this.$route.query.tab)) this.tab = this.$route.query.tab;
    else if (this.toConfirm) this.tab = 'mine';
  },
  methods: {
    stampText, owedOf,
    photoOf(id) { return (this.items.find(x => x.id === id) || {}).photo || ''; },
    left(it) { return inStore(it, this.f.storeId); },
    stockText(it) { const n = this.left(it); return n <= 0 ? 'Out: you can still ask' : n < (it.min || 0) ? `Low: ${n} left` : `${n} in stock`; },
    stockTone(it) { const n = this.left(it); return n <= 0 ? 'bad' : n < (it.min || 0) ? 'warn' : 'muted'; },
    qtyOf(id) { return (this.f.items.find(x => x.itemId === id) || {}).qty || 0; },
    add(it) { const x = this.f.items.find(l => l.itemId === it.id); if (x) x.qty++; else this.f.items.push({ itemId: it.id, name: it.name, unit: it.unit, qty: 1 }); this.formError = ''; },
    dec(it) { const i = this.f.items.findIndex(l => l.itemId === it.id); if (i < 0) return; if (this.f.items[i].qty > 1) this.f.items[i].qty--; else this.f.items.splice(i, 1); },
    setQty(it, v) { const n = Math.max(0, Math.round(Number(v) || 0)); const i = this.f.items.findIndex(l => l.itemId === it.id); if (i < 0) return; if (n) this.f.items[i].qty = n; else this.f.items.splice(i, 1); },
    async go() {
      this.loading = true; this.error = '';
      try {
        const [s, items, mine, places] = await Promise.all([loadSettings(), loadItems(), loadMyRequests(me), loadPlaces().catch(() => ({ list: [] }))]);
        this.stores = s.stores; this.items = items; this.mine = mine; this.allPlaces = places.list;
        if (!this.f.storeId) this.f.storeId = s.stores[0]?.id || '';
        if (!this.allPlaces.length) this.other = true;
        mine.filter(r => r.status === 'handedOver').forEach(r => this.loadFor(r));
      } catch (e) { this.error = friendlyError(e, 'load the items'); }
      this.loading = false;
    },
    focus(id) {
      this.tab = 'mine'; this.highlight = id;
      const r = this.mine.find(x => x.id === id); if (r) this.loadFor(r);
      this.$nextTick(() => document.getElementById(`req-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    },
    repeat(r) {
      const ok = r.items.filter(x => this.requestable.some(it => it.id === x.itemId));
      this.f.items = ok.map(x => ({ itemId: x.itemId, name: x.name, unit: x.unit, qty: x.qty }));
      if (r.propertyId && this.places.some(p => p.id === r.propertyId)) { this.other = false; this.f.propertyId = r.propertyId; this.f.unitId = r.unitId || ''; }
      else if (!r.propertyId) { this.other = true; this.f.other = r.forWhat; }
      this.tab = 'new';
      if (ok.length < r.items.length) toast.warn('Some items can\'t be requested any more and were left out.');
    },
    async send() {
      this.formError = '';
      if (!this.other && !this.f.propertyId) { this.formError = 'Pick the property (or tap Office / other).'; return; }
      const over = this.f.items.find(x => x.qty > this.left(this.items.find(i => i.id === x.itemId)));
      if (over && !await askConfirm({ title: 'More than in stock?', message: `${over.name}: you asked for ${over.qty}, the store room has ${this.left(this.items.find(i => i.id === over.itemId))}. Procurement gives what is there and owes you the rest. Send anyway?`, confirmText: 'Send anyway' })) return;
      this.busy = true;
      try {
        const id = await createRequest(me, { storeId: this.f.storeId, place: this.place, other: this.f.other, reason: this.f.reason, items: this.f.items });
        toast('Request sent to Procurement');
        this.f = { ...blank(this.f.storeId), propertyId: this.f.propertyId };
        this.mine = await loadMyRequests(me);
        this.focus(id);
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
.ri-pic { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; border-color: var(--accent); background: var(--accent-soft); }
.ri-new { display: grid; gap: 16px; padding-bottom: 88px; }
.ri-where { display: grid; gap: 10px; }
.ri-where-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0 16px; }
.ri-where-row .field { margin-bottom: 0; }
.ri-chips { display: flex; gap: 8px; flex-wrap: wrap; }
.ri-reason { margin-bottom: 0; }
.ri-tools { margin-bottom: 0; }
.pills { display: flex; gap: 6px; flex-wrap: wrap; }
.ri-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
.ri-tile { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
.ri-tile.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.ri-pic { aspect-ratio: 4 / 3; padding: 0; border: 0; background: var(--hover); cursor: pointer; }
.ri-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ri-tile-body { padding: 8px 10px 10px; display: grid; gap: 6px; }
.ri-name { font-weight: 600; font-size: 13px; line-height: 1.3; min-height: 34px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ri-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.small { font-size: 12px; }
.small.warn { color: var(--amber); font-weight: 600; } .small.bad { color: var(--red); font-weight: 600; }
.ri-add { width: 36px; height: 36px; border-radius: 9px; border: 0; background: var(--accent); color: #fff; font-size: 18px; font-weight: 700; cursor: pointer; flex: none; }
.ri-step { display: flex; align-items: center; gap: 3px; }
.ri-step button { width: 30px; height: 32px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); font-weight: 700; cursor: pointer; color: var(--text); }
.ri-step input { width: 38px; height: 32px; border: 1px solid var(--border); border-radius: 8px; text-align: center; font-weight: 700; background: var(--surface); color: var(--text); padding: 0; }
.ri-bar { position: sticky; bottom: 12px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--accent); border-radius: 14px; padding: 10px 14px; box-shadow: 0 10px 30px rgba(0, 0, 0, .12); z-index: 5; }
.ri-bar-pics { display: flex; }
.ri-bar-pics img { width: 30px; height: 30px; border-radius: 7px; object-fit: cover; border: 2px solid var(--surface); margin-left: -8px; }
.ri-bar-pics img:first-child { margin-left: 0; }
.ri-bar-text { flex: 1 1 200px; font-size: 13px; color: var(--text-2); }
.ri-err { margin: 0; flex-basis: 100%; order: 5; }
.ri-badge { margin-left: 8px; }
.ri-mine { display: grid; gap: 12px; max-width: 820px; }
.ri-req { display: grid; gap: 10px; }
.ri-req.act { border-color: var(--accent); }
.ri-req.hl { box-shadow: 0 0 0 2px var(--accent); }
.ri-req-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ri-items { display: grid; }
.ri-item { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.ri-th { width: 40px; height: 40px; border-radius: 8px; background: var(--hover); overflow: hidden; flex: none; }
.ri-th img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ri-iname { flex: 1; min-width: 0; }
.ri-item b { font-variant-numeric: tabular-nums; }
.ri-item b.short { color: var(--amber); }
.ri-note { margin: 0; font-size: 13px; color: var(--text-2); background: var(--hover); border-radius: 8px; padding: 8px 10px; }
.ri-note.owed { background: var(--amber-soft); color: var(--amber); font-weight: 500; }
.ri-photos { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.ri-ph { width: 88px; height: 88px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--hover); }
.ri-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ri-act { display: grid; gap: 8px; }
.ri-foot { justify-items: end; }
.ri-lbl { font-weight: 500; font-size: 13px; color: var(--text-2); }
.ri-btns { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.ri-bad { color: var(--red); }
.ri-ok { background: var(--green); border-color: var(--green); }
@media (max-width: 640px) {
  .ri-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .ri-btns .btn, .ri-bar .btn-primary { flex: 1; }
}
</style>
