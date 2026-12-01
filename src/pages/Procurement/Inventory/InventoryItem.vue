<template>
  <main class="content invi">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="invi-crumb"><router-link class="link" to="/Procurement/inventory">Inventory</router-link><span class="muted">{{ item ? ` / ${item.category} / ${item.name}` : '' }}</span></div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <p class="empty" v-if="!loading && !item && !error">This item doesn't exist any more.</p>

    <template v-if="item">
      <div class="page-head">
        <div class="invi-head">
          <span class="invi-pic"><img v-if="item.photo" :src="item.photo" alt=""></span>
          <div>
            <div class="invi-tags"><span class="muted invi-code">{{ item.code || 'No code yet' }}</span><span class="pill" :class="STOCK_PILL[stockState(item)].tone">{{ STOCK_PILL[stockState(item)].label }}</span>
              <span class="pill grey" v-if="item.active === false">Switched off</span></div>
            <h1>{{ item.name }}</h1>
            <div class="sub">{{ `${item.category} · counted by the ${item.unit} · low stock below ${item.min || 0}${item.borrowable ? ' · staff borrow and return it' : ''}` }}</div>
          </div>
        </div>
        <div class="head-tools" v-if="canEdit">
          <button type="button" class="btn" @click="openEdit()">Edit</button>
          <button type="button" class="btn" @click="open('return')">Record return</button>
          <button type="button" class="btn" v-if="stores.length > 1" @click="open('move')">Move between stores</button>
          <button type="button" class="btn btn-primary" @click="open('receive')">+ Receive stock</button>
        </div>
      </div>

      <section class="kpis" aria-label="Stock by store room">
        <div class="card kpi"><div class="label">All store rooms</div><div class="value">{{ total(item) }}</div><div class="hint">{{ `Low stock below ${item.min || 0}` }}</div></div>
        <div class="card kpi" v-for="s in stores.slice(0, item.borrowable ? 2 : 3)" :key="s.id"><div class="label">{{ s.name }}</div><div class="value">{{ inStore(item, s.id) }}</div><div class="hint">{{ lastCount(s.id) }}</div></div>
        <div class="card kpi" v-if="item.borrowable"><div class="label">Out with staff</div><div class="value" :class="{ alert: item.out }">{{ item.out || 0 }}</div><div class="hint">Borrowed, not returned yet</div></div>
      </section>

      <section class="card invi-price" aria-label="Price we pay">
        <div class="card-head"><h2>Price we pay per unit</h2><span class="muted small">{{ item.costAt ? `Last changed ${stampText(item.costAt)}` : 'Optional. Enter it on Receive stock or on the item.' }}</span></div>
        <PriceChart :points="priceHistory(item)" />
      </section>

      <div class="invi-cols">
        <section class="card invi-log">
          <div class="card-head"><h2>Movement log</h2><span class="muted small">Every change in stock, newest first. Lines can't be edited or deleted.</span></div>
          <Paged :items="moves" :size="25" v-slot="{ pageRows }">
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>When</th><th>What</th><th class="num">Qty</th><th>Who / for</th><th>Evidence</th><th class="num">Balance</th></tr></thead>
                <tbody>
                  <tr v-for="m in pageRows" :key="m.id" :class="{ picked: sel && sel.id === m.id }">
                    <td class="nowrap muted">{{ stampText(m.at) }}</td>
                    <td><span class="pill" :class="MOVE_TYPE[m.type]?.tone">{{ MOVE_TYPE[m.type]?.label || m.type }}</span><div class="muted small">{{ refText(m) }}</div></td>
                    <td class="num"><b :class="m.qty < 0 ? 'out' : 'in'">{{ m.qty > 0 ? `+${m.qty}` : m.qty }}</b><div class="muted small" v-if="m.unitPrice != null">{{ `@ ${rmText(m.unitPrice)}` }}</div></td>
                    <td><b>{{ m.type === 'issue' ? m.receivedByName : m.byName }}</b><div class="muted small">{{ [m.forWhat, m.note].filter(Boolean).join(' · ') }}</div></td>
                    <td><button type="button" class="link" v-if="(m.photoIds || []).length" @click="pick(m)">{{ `${m.photoIds.length} photo${m.photoIds.length > 1 ? 's' : ''}` }}</button><span class="muted small" v-else>—</span>
                      <div class="small" :class="proof(m).tone">{{ proof(m).text }}</div></td>
                    <td class="num"><b>{{ m.balance }}</b><div class="muted small">{{ storeName(m.storeId) }}</div></td>
                  </tr>
                  <tr v-show="!moves.length"><td colspan="6" class="muted">{{ loading ? 'Loading…' : 'Nothing has moved yet.' }}</td></tr>
                </tbody>
              </table>
            </div>
          </Paged>
        </section>

        <aside class="card invi-ev" v-if="sel">
          <div class="card-head"><h2>{{ `Evidence · ${refText(sel) || MOVE_TYPE[sel.type]?.label}` }}</h2><button type="button" class="icon-btn" aria-label="Close evidence" @click="sel = null">×</button></div>
          <div class="invi-ev-pics">
            <button type="button" class="invi-ev-pic" v-for="(p, i) in selPhotos" :key="p.id" @click="viewer.at = i" :aria-label="`Enlarge photo ${i + 1}`"><img :src="p.data" alt=""></button>
            <p class="muted" v-if="!selPhotos.length">Loading photos…</p>
          </div>
          <div class="kv"><span>Photo taken</span><span>{{ stampText(selPhotos[0]?.at || sel.at) }}</span></div>
          <div class="kv"><span>{{ sel.type === 'issue' ? 'Handed by' : 'Recorded by' }}</span><span>{{ sel.byName }}</span></div>
          <div class="kv" v-if="sel.type === 'issue'"><span>Received by</span><span>{{ sel.receivedByName }}</span></div>
          <div class="kv" v-if="sel.forWhat"><span>For</span><span>{{ sel.forWhat }}</span></div>
          <div class="kv" v-if="sel.type === 'issue'"><span>Confirmed</span><span :class="proof(sel).tone">{{ proof(sel).text }}</span></div>
        </aside>
      </div>
    </template>

    <!-- Receive / move / return -->
    <div v-if="drawer">
      <div class="drawer-back" @click="drawer = null"></div>
      <aside class="drawer" role="dialog" :aria-label="drawer.title" v-esc="() => (drawer = null)">
        <div class="drawer-head"><h2>{{ drawer.title }}</h2><button type="button" class="icon-btn" @click="drawer = null" aria-label="Close">×</button></div>
        <div class="drawer-body">
          <div class="invi-2">
            <div class="field" v-if="drawer.kind === 'move'"><label for="mv-from">From</label>
              <select id="mv-from" class="input" v-model="drawer.fromId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ `${s.name} (${inStore(item, s.id)})` }}</option></select></div>
            <div class="field"><label for="mv-to">{{ drawer.kind === 'move' ? 'To' : 'Store room' }}</label>
              <select id="mv-to" class="input" v-model="drawer.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select></div>
            <div class="field"><label for="mv-qty">How many</label><input id="mv-qty" class="input" type="number" min="1" inputmode="numeric" v-model.number="drawer.qty"></div>
            <div class="field" v-if="drawer.kind === 'receive'"><label for="mv-price">Price paid per unit, RM (optional)</label>
              <input id="mv-price" class="input" type="number" min="0" step="0.01" inputmode="decimal" v-model="drawer.unitPrice" :placeholder="item.cost != null ? `Last ${rmText(item.cost)}` : 'e.g. 18.50'"></div>
          </div>
          <p class="help invi-pchg" v-if="drawer.kind === 'receive' && priceNote">{{ priceNote }}</p>
          <div class="field" v-if="drawer.kind === 'return'"><label for="mv-who">Returned by</label><input id="mv-who" class="input" v-model="drawer.fromName" maxlength="120" placeholder="Name, and the unit or job"></div>
          <div class="field"><label for="mv-note">{{ drawer.kind === 'receive' ? 'Supplier, PO or delivery order no. (optional)' : 'Note (optional)' }}</label><input id="mv-note" class="input" v-model="drawer.note" maxlength="300"></div>
          <div class="field" v-if="drawer.kind !== 'move'"><label>{{ drawer.kind === 'return' ? 'Photo of what came back' : 'Photo of the delivery order (optional)' }}</label>
            <CameraPhotos v-model="drawer.photos" :max="drawer.kind === 'return' ? 3 : 2" :required="drawer.kind === 'return'" /></div>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>
        <div class="drawer-foot"><button type="button" class="btn" @click="drawer = null">Cancel</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="save()">{{ busy ? 'Saving…' : 'Save' }}</button></div>
      </aside>
    </div>

    <ItemForm v-if="editing" :item="item" :categories="categories" :items="allItems" @close="editing = false" @saved="editing = false; go()" @deleted="$router.replace('/Procurement/inventory')" />
    <PhotoViewer :images="selPhotos" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Inventory > one item (/Procurement/inventory/:id), 30 Nov 2026. Stock per store room and the movement log
// with the photos behind each line. Full: receive, move between store rooms, record a return. lib/inventory.js.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import PhotoViewer from '@/components/PhotoViewer.vue';
import CameraPhotos from '@/components/CameraPhotos.vue';
import ItemForm from './ItemForm.vue';
import PriceChart from './PriceChart.vue';
import { priceHistory, priceOf, rmText, loadItems, loadSettings, loadItem, loadMovements, loadPhotos, receiveStock, moveStock, recordReturn, canManage, total, inStore, stockState,
  STOCK_PILL, MOVE_TYPE, stampText, shortRef } from '@/lib/inventory.js';
import { collection, documentId, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';

const me = useSession();
const TITLE = { receive: 'Receive stock', move: 'Move between store rooms', return: 'Record a return' };

export default {
  components: { PhotoViewer, CameraPhotos, ItemForm, PriceChart },
  data() { return { STOCK_PILL, MOVE_TYPE, loading: true, busy: false, error: '', item: null, stores: [], categories: [], allItems: [], editing: false, moves: [], reqStatus: {}, sel: null, selPhotos: [], viewer: { at: null }, drawer: null }; },
  computed: {
    canEdit() { return canManage(me); },
    // "RM 2.00 → RM 3.00: up 50% on the last price" while typing the price paid
    priceNote() {
      const p = priceOf(this.drawer?.unitPrice), last = this.item?.cost;
      if (p == null || last == null || !(last > 0)) return '';
      const pct = (p - last) / last * 100;
      return Math.abs(pct) < 0.05 ? `Same as the last price (${rmText(last)}).` : `${rmText(last)} → ${rmText(p)}: ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(1)}% on the last price.`;
    }
  },
  watch: { '$route.params.id'() { this.go(); } },
  async mounted() { await this.go(); },
  methods: {
    total, inStore, stockState, stampText, priceHistory, rmText,
    storeName(id) { return (this.stores.find(s => s.id === id) || {}).name || id || ''; },
    refText(m) { return m.refType === 'request' ? `REQ ${shortRef(m.refId)}` : m.refType === 'count' ? `Count ${shortRef(m.refId)}` : m.type === 'move' && m.toStoreId ? `To ${this.storeName(m.toStoreId)}` : ''; },
    lastCount(storeId) {
      const m = this.moves.find(x => x.type === 'adjust' && x.storeId === storeId);
      return m ? `Last count adjusted ${stampText(m.at)}` : 'No count adjustment yet';
    },
    // Whether the person who got a handover confirmed it
    proof(m) {
      if (m.type !== 'issue') return { text: m.type === 'move' ? 'No photo needed' : '', tone: 'muted' };
      const s = this.reqStatus[m.refId];
      if (s === 'confirmed' || s === 'resolved') return { text: `Confirmed by ${m.receivedByName}`, tone: 'ok' };
      if (s === 'disputed') return { text: `${m.receivedByName} says something is wrong`, tone: 'bad' };
      return { text: 'Not confirmed yet', tone: 'wait' };
    },
    async go() {
      this.loading = true; this.error = ''; this.sel = null;
      try {
        const id = this.$route.params.id;
        const [s, item, moves] = await Promise.all([loadSettings(), loadItem(id), loadMovements(id)]);
        this.stores = s.stores; this.categories = s.categories; this.item = item; this.moves = moves;
        // Confirmation state of the requests behind the handovers (one read of the open and done requests for these ids)
        const ids = [...new Set(moves.filter(m => m.refType === 'request').map(m => m.refId))];
        const st = {};
        for (let i = 0; i < ids.length; i += 30) {
          const snap = await getDocs(query(collection(db, 'inventoryRequests'), where(documentId(), 'in', ids.slice(i, i + 30))));
          snap.forEach(d => { st[d.id] = d.data().status; });
        }
        this.reqStatus = st;
      } catch (e) { this.error = friendlyError(e, 'load this item'); }
      this.loading = false;
    },
    // The other items are needed only when this one still has no code (so the new code can't clash)
    async openEdit() {
      if (!this.item.code && !this.allItems.length) this.allItems = await loadItems().catch(() => []);
      this.editing = true;
    },
    async pick(m) {
      this.sel = m; this.selPhotos = [];
      try { const p = await loadPhotos(m.photoIds); if (this.sel === m) this.selPhotos = p; } catch { /* stays empty */ }
    },
    open(kind) {
      const first = this.stores[0]?.id;
      this.drawer = { kind, title: TITLE[kind], storeId: kind === 'move' ? (this.stores[1]?.id || first) : first, fromId: first, qty: null, unitPrice: '', note: '', fromName: '', photos: [], error: '' };
    },
    async save() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        const itemId = this.item.id;
        if (d.kind === 'receive') await receiveStock(me, { itemId, storeId: d.storeId, qty: d.qty, note: d.note, photos: d.photos, unitPrice: d.unitPrice });
        if (d.kind === 'move') await moveStock(me, { itemId, fromId: d.fromId, toId: d.storeId, qty: d.qty, note: d.note });
        if (d.kind === 'return') await recordReturn(me, { itemId, storeId: d.storeId, qty: d.qty, fromName: d.fromName, note: d.note, photos: d.photos });
        toast('Saved'); this.drawer = null; await this.go();
      } catch (e) { d.error = e.code ? friendlyError(e, 'save this') : e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.invi-crumb { font-size: 13px; margin-bottom: 12px; }
.invi-head { display: flex; gap: 20px; align-items: flex-start; }
.invi-pic { width: 96px; height: 96px; border-radius: 12px; background: var(--hover); overflow: hidden; flex: none; }
.invi-pic img { width: 100%; height: 100%; object-fit: cover; }
.invi-price { margin-bottom: 24px; }
.invi-price .card-head { flex-wrap: wrap; gap: 8px; }
.invi-pchg { margin: -6px 0 12px; }
.invi-code { font-family: ui-monospace, Consolas, monospace; }
.invi-tags { display: flex; gap: 8px; align-items: center; margin-bottom: 4px; font-size: 13px; }
.invi-cols { display: flex; gap: 24px; flex-wrap: wrap; align-items: flex-start; }
.invi-log { flex: 999 1 640px; min-width: 0; }
.invi-log .card-head { flex-wrap: wrap; gap: 8px; }
.invi-ev { flex: 1 1 300px; min-width: 0; position: sticky; top: 16px; }
.invi-ev-pics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.invi-ev-pic { aspect-ratio: 4 / 3; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--hover); cursor: zoom-in; }
.invi-ev-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.small { font-size: 12px; }
.nowrap { white-space: nowrap; }
b.out { color: var(--red); } b.in { color: var(--green); }
.ok { color: var(--green); } .bad { color: var(--red); } .wait { color: var(--amber); }
.invi-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0 16px; }
</style>
