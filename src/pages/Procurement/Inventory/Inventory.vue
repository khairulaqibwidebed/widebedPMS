<template>
  <main class="content inv">
    <div class="loading-bar" v-show="loading || busy"></div>

    <div class="page-head">
      <div>
        <h1>Inventory</h1>
        <div class="sub">Stock in every store room. Nothing leaves a store without a request, a photo of what was handed over, and the staff member's confirmation.</div>
      </div>
      <div class="head-tools">
        <RefreshButton @refresh="go()" />
        <template v-if="canEdit">
          <router-link class="btn" to="/Procurement/inventory/count">Stock count</router-link>
          <button type="button" class="btn" @click="openSettings()">Store rooms</button>
          <button type="button" class="btn" @click="openItem(null)">Add item</button>
          <button type="button" class="btn btn-primary" @click="openReceive(null)">+ Receive stock</button>
        </template>
        <router-link v-else-if="isDir" class="btn" to="/Procurement/inventory/count">Stock counts</router-link>
      </div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <section class="kpis" aria-label="Summary">
      <button type="button" class="card kpi kpi-link" :class="{ on: stateFilter === 'all' }" @click="stateFilter = 'all'"><div class="label">Items tracked</div><div class="value">{{ active.length }}</div><div class="hint">{{ `Across ${stores.length} store room${stores.length === 1 ? '' : 's'}` }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: stateFilter === 'low' }" @click="stateFilter = 'low'"><div class="label">Low or out of stock</div><div class="value" :class="{ alert: lowCount }">{{ lowCount }}</div><div class="hint">Below the minimum you set</div></button>
      <button type="button" class="card kpi kpi-link" @click="scrollToRequests()"><div class="label">Requests waiting</div><div class="value" :class="{ alert: waiting.length }">{{ waiting.length }}</div><div class="hint">{{ oldestText }}</div></button>
      <div class="card kpi"><div class="label">Not confirmed yet</div><div class="value">{{ unconfirmed.length }}</div><div class="hint">Handed over, waiting for the staff member</div></div>
    </section>

    <!-- Requests -->
    <section class="card inv-reqs" ref="reqs" v-if="requests.length">
      <div class="card-head"><h2>{{ `Requests · ${requests.length}` }}</h2></div>
      <div class="inv-req" v-for="r in requests" :key="r.id">
        <span class="inv-av">{{ initials(r.name) }}</span>
        <div class="inv-req-text">
          <div><b>{{ r.name }}</b> <span class="muted">{{ `· ${roleLabel(r.role)} · ${r.ref}` }}</span></div>
          <div class="inv-req-items">{{ r.items.map(x => `${r.status === 'pending' ? x.qty : x.given} × ${x.name}`).join(', ') }}</div>
          <div class="muted small">{{ `For ${r.forWhat} · ${storeName(r.storeId)} · ${stampText(r.createdAt)}` }}</div>
        </div>
        <span class="pill" :class="REQ_STATUS[r.status].tone">{{ REQ_STATUS[r.status].label }}</span>
        <button type="button" class="btn btn-sm" @click="openRequest(r)">{{ canEdit && r.status !== 'handedOver' ? 'Review' : 'View' }}</button>
      </div>
    </section>

    <!-- Stock -->
    <section class="card">
      <div class="card-head"><h2>{{ `Stock · ${shown.length}` }}</h2></div>
      <div class="toolbar">
        <input class="input" type="search" v-model="search" placeholder="Search item, code or category" aria-label="Search items">
        <select class="input inv-store" v-model="storeFilter" aria-label="Store room">
          <option value="">All store rooms</option>
          <option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
        <div class="pills" role="group" aria-label="Category">
          <button type="button" class="pill-btn" v-for="c in catFilters" :key="c.id" :class="{ on: cat === c.id }" :aria-pressed="String(cat === c.id)" @click="cat = c.id">{{ `${c.label} · ${c.n}` }}</button>
        </div>
      </div>
      <Paged :items="shown" :size="25" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Item</th><th>Category</th><th class="num">{{ storeFilter ? 'In this store' : 'On hand' }}</th><th class="num">Minimum</th><th>Status</th><th v-if="!storeFilter">Store rooms</th></tr></thead>
            <tbody>
              <tr class="clickable" v-for="it in pageRows" :key="it.id" @click="$router.push(`/Procurement/inventory/${it.id}`)">
                <td><div class="inv-name"><span class="inv-thumb"><img v-if="it.photo" :src="it.photo" alt=""></span>
                  <span><b>{{ it.name }}</b><br><span class="muted small">{{ [it.code, it.unit].filter(Boolean).join(' · ') }}{{ it.active === false ? ' · switched off' : '' }}</span></span></div></td>
                <td>{{ it.category }}</td>
                <td class="num"><b>{{ storeFilter ? inStore(it, storeFilter) : total(it) }}</b><div class="muted small" v-if="it.borrowable && it.out">{{ `${it.out} out with staff` }}</div></td>
                <td class="num muted">{{ it.min || 0 }}</td>
                <td><span class="pill" :class="STOCK_PILL[stockState(it)].tone">{{ STOCK_PILL[stockState(it)].label }}</span></td>
                <td v-if="!storeFilter" class="muted small">{{ storesText(it) }}</td>
              </tr>
              <SkeletonRows v-if="loading && !items.length" table :cols="6" />
              <tr v-show="!loading && !shown.length"><td colspan="6" class="muted">{{ items.length ? 'No item matches.' : canEdit ? 'No items yet. Use Add item.' : 'No items yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <div class="card-foot"><span>Every number here comes from the movement log. Nobody edits a count by hand.</span></div>
    </section>

    <!-- Drawers -->
    <div v-if="drawer">
      <div class="drawer-back" @click="close()"></div>
      <aside class="drawer" role="dialog" :aria-label="drawerTitle" v-esc="close">
        <div class="drawer-head"><h2>{{ drawerTitle }}</h2><button type="button" class="icon-btn" @click="close()" aria-label="Close">×</button></div>

        <!-- Hand over a request -->
        <div class="drawer-body" v-if="drawer.kind === 'request'">
          <div class="inv-who">
            <span class="inv-av">{{ initials(drawer.r.name) }}</span>
            <div><b>{{ drawer.r.name }}</b> <span class="muted">{{ `· ${roleLabel(drawer.r.role)} · asked ${stampText(drawer.r.createdAt)}` }}</span>
              <div>{{ `For ${drawer.r.forWhat}` }}<span class="muted" v-if="drawer.r.reason">{{ ` · ${drawer.r.reason}` }}</span></div></div>
            <span class="pill" :class="REQ_STATUS[drawer.r.status].tone">{{ REQ_STATUS[drawer.r.status].label }}</span>
          </div>

          <template v-if="drawer.r.status === 'pending' && canEdit">
            <div class="notice warn" v-if="ownRequest">This is your own request. Ask someone else in Procurement (or a Director) to hand it over, so two people see the stock leave.</div>
            <div class="field">
              <label for="ho-store">Hand over from</label>
              <select id="ho-store" class="input" v-model="drawer.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select>
            </div>
            <table class="table inv-ho">
              <thead><tr><th>Item</th><th class="num">Asked</th><th class="num">In store</th><th class="num">Give</th></tr></thead>
              <tbody>
                <tr v-for="x in drawer.r.items" :key="x.itemId">
                  <td>{{ x.name }}</td><td class="num">{{ x.qty }}</td>
                  <td class="num" :class="{ short: haveFor(x.itemId) < x.qty }">{{ haveFor(x.itemId) }}</td>
                  <td class="num"><input class="input inv-give" type="number" min="0" :max="x.qty" inputmode="numeric" v-model.number="drawer.given[x.itemId]" :aria-label="`How many ${x.name} to give`"></td>
                </tr>
              </tbody>
            </table>
            <div class="field inv-photo-field">
              <label>Photo of the items <span class="req">Required</span></label>
              <CameraPhotos v-model="drawer.photos" :max="MAX_PHOTOS" required />
              <span class="help">Lay the items out so each one can be counted. On a phone this opens the camera.</span>
            </div>
            <div class="field">
              <label for="ho-note">Note (optional)</label>
              <input id="ho-note" class="input" v-model="drawer.note" maxlength="300" placeholder="e.g. Only 2 sheet sets left, more coming Tuesday">
            </div>
            <div class="field" v-if="drawer.rejecting">
              <label for="ho-rej">Why reject it?</label>
              <textarea id="ho-rej" class="input" v-model="drawer.rejectReason" maxlength="300"></textarea>
            </div>
          </template>

          <template v-else>
            <ul class="inv-list">
              <li v-for="x in drawer.r.items" :key="x.itemId"><span>{{ x.name }}</span><b>{{ drawer.r.status === 'pending' ? x.qty : `${x.given} of ${x.qty}` }}</b></li>
            </ul>
            <p class="inv-note" v-if="drawer.r.status === 'handedOver'">{{ `Handed over by ${drawer.r.handedByName} · ${stampText(drawer.r.handedAt)}. Waiting for ${drawer.r.name} to confirm.` }}</p>
            <p class="inv-note warn" v-if="drawer.r.disputeNote">{{ `${drawer.r.name}: ${drawer.r.disputeNote}` }}</p>
            <div class="inv-ph-row" v-if="drawer.photosSaved.length">
              <button type="button" class="inv-ph" v-for="(p, i) in drawer.photosSaved" :key="p.id" @click="viewer = { list: drawer.photosSaved, at: i }" :aria-label="`Open photo ${i + 1}`"><img :src="p.data" alt=""></button>
            </div>
            <div class="field" v-if="drawer.r.status === 'disputed' && canEdit">
              <label for="ho-res">How was it sorted out?</label>
              <textarea id="ho-res" class="input" v-model="drawer.resolveNote" maxlength="300" placeholder="e.g. Gave 1 more bath towel at 15:10"></textarea>
              <span class="help">If you gave more items, record them as a new request or a return first, so the stock stays right.</span>
            </div>
          </template>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <!-- Receive stock -->
        <div class="drawer-body" v-if="drawer.kind === 'receive'">
          <div class="field">
            <label for="rc-item">Item</label>
            <select id="rc-item" class="input" v-model="drawer.itemId"><option value="" disabled>Pick an item</option><option v-for="it in active" :key="it.id" :value="it.id">{{ `${it.name}${it.code ? ' · ' + it.code : ''}` }}</option></select>
          </div>
          <div class="inv-2">
            <div class="field"><label for="rc-store">Into store room</label>
              <select id="rc-store" class="input" v-model="drawer.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select></div>
            <div class="field"><label for="rc-qty">How many came in</label><input id="rc-qty" class="input" type="number" min="1" inputmode="numeric" v-model.number="drawer.qty"></div>
          </div>
          <div class="field"><label for="rc-note">Supplier, PO or delivery order no. (optional)</label><input id="rc-note" class="input" v-model="drawer.note" maxlength="300"></div>
          <div class="field"><label>Photo of the delivery order (optional)</label><CameraPhotos v-model="drawer.photos" :max="2" /></div>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <!-- Add / edit item -->
        <div class="drawer-body" v-if="drawer.kind === 'item'">
          <div class="inv-item-top">
            <label class="inv-pic" :aria-label="drawer.f.photo ? 'Change the item photo' : 'Add an item photo'">
              <img v-if="drawer.f.photo" :src="drawer.f.photo" alt=""><span v-else>Add photo</span>
              <input type="file" accept="image/*" hidden @change="pickThumb">
            </label>
            <div class="inv-item-main">
              <div class="field"><label for="it-name">Name</label><input id="it-name" class="input" v-model="drawer.f.name" maxlength="120" placeholder="e.g. Bath towel, white 70×140"></div>
              <div class="inv-2">
                <div class="field"><label for="it-code">Code (optional)</label><input id="it-code" class="input" v-model="drawer.f.code" maxlength="30" placeholder="e.g. LIN-001"></div>
                <div class="field"><label for="it-cat">Category</label><select id="it-cat" class="input" v-model="drawer.f.category"><option v-for="c in categories" :key="c" :value="c">{{ c }}</option></select></div>
              </div>
            </div>
          </div>
          <div class="inv-2">
            <div class="field"><label for="it-unit">Counted by the</label><input id="it-unit" class="input" v-model="drawer.f.unit" maxlength="20" placeholder="piece, set, box, pack"></div>
            <div class="field"><label for="it-min">Low stock below</label><input id="it-min" class="input" type="number" min="0" inputmode="numeric" v-model.number="drawer.f.min"></div>
          </div>
          <label class="inv-check"><input type="checkbox" v-model="drawer.f.borrowable"> Staff borrow it and bring it back (hair dryer, tools)</label>
          <label class="inv-check" v-if="drawer.existing"><input type="checkbox" v-model="drawer.f.active"> In use (untick to hide it from requests)</label>
          <p class="help" v-if="!drawer.existing">The item starts at 0. Use Receive stock to add what is on the shelf, so it is in the log.</p>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <!-- Store rooms and categories -->
        <div class="drawer-body" v-if="drawer.kind === 'settings'">
          <div class="form-sec">Store rooms</div>
          <div class="inv-set-row" v-for="(s, i) in drawer.stores" :key="s.id">
            <input class="input" v-model="s.name" maxlength="60" :aria-label="`Store room ${i + 1} name`">
            <button type="button" class="icon-btn" v-if="drawer.stores.length > 1 && !hasStock(s.id)" :aria-label="`Remove ${s.name}`" @click="drawer.stores.splice(i, 1)">×</button>
          </div>
          <div class="inv-set-row"><input class="input" v-model="drawer.newStore" maxlength="60" placeholder="New store room, e.g. Willow store room" @keydown.enter.prevent="addStore()"><button type="button" class="btn" @click="addStore()">Add</button></div>
          <p class="help">A store room that still has stock can't be removed. Move its stock out first.</p>
          <div class="form-sec">Categories</div>
          <div class="inv-chips"><span class="chip" v-for="(c, i) in drawer.categories" :key="c">{{ c }} <button type="button" class="inv-x" :aria-label="`Remove ${c}`" @click="drawer.categories.splice(i, 1)">×</button></span></div>
          <div class="inv-set-row"><input class="input" v-model="drawer.newCat" maxlength="40" placeholder="New category" @keydown.enter.prevent="addCat()"><button type="button" class="btn" @click="addCat()">Add</button></div>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <div class="drawer-foot">
          <template v-if="drawer.kind === 'request' && drawer.r.status === 'pending' && canEdit">
            <button type="button" class="btn btn-danger" v-if="drawer.rejecting" :disabled="busy" @click="doReject()">Reject request</button>
            <button type="button" class="btn" v-else @click="drawer.rejecting = true">Reject…</button>
            <button type="button" class="btn btn-primary" :disabled="busy || !drawer.photos.length || ownRequest" @click="doHandOver()">{{ busy ? 'Saving…' : `Hand over and ask ${firstName(drawer.r.name)} to confirm` }}</button>
          </template>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'request' && drawer.r.status === 'disputed' && canEdit" :disabled="busy" @click="doResolve()">Mark sorted out</button>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'receive'" :disabled="busy || !drawer.itemId" @click="doReceive()">{{ busy ? 'Saving…' : 'Add to stock' }}</button>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'item'" :disabled="busy" @click="doSaveItem()">{{ busy ? 'Saving…' : drawer.existing ? 'Save item' : 'Add item' }}</button>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'settings'" :disabled="busy" @click="doSaveSettings()">Save</button>
          <button type="button" class="btn" v-else @click="close()">Close</button>
        </div>
      </aside>
    </div>

    <PhotoViewer :images="viewer.list" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Inventory (/Procurement/inventory), 30 Nov 2026. Inventory Base: stock, requests and items. Full: hand items
// over (photo required), receive stock, add and edit items, store rooms. lib/inventory.js, Firestore rules Draft 1.20.
import { useSession } from '@/stores/session.js';
import { ROLE_LABEL } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import RefreshButton from '@/components/RefreshButton.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import CameraPhotos from '@/components/CameraPhotos.vue';
import { loadSettings, saveSettings, storeIdOf, loadItems, saveItem, thumbImage, receiveStock, loadOpenRequests, handOver, rejectRequest, resolveDispute,
  loadPhotos, canManage, isDirectorRole, total, inStore, stockState, STOCK_PILL, REQ_STATUS, MAX_PHOTOS, stampText } from '@/lib/inventory.js';

const me = useSession();
const msg = (e, what) => (e.code ? friendlyError(e, what) : e.message);

export default {
  components: { RefreshButton, PhotoViewer, CameraPhotos },
  data() {
    return { REQ_STATUS, STOCK_PILL, MAX_PHOTOS, loading: true, busy: false, error: '', stores: [], categories: [], items: [], requests: [],
      search: '', storeFilter: '', cat: 'all', stateFilter: 'all', drawer: null, viewer: { list: [], at: null } };
  },
  computed: {
    canEdit() { return canManage(me); },
    isDir() { return isDirectorRole(me); },
    // Firestore rules: nobody but a Director hands over their own request
    ownRequest() { return !!this.drawer?.r && this.drawer.r.uid === me.user?.uid && !this.isDir; },
    active() { return this.items.filter(it => it.active !== false); },
    lowCount() { return this.active.filter(it => stockState(it) !== 'ok').length; },
    waiting() { return this.requests.filter(r => ['pending', 'disputed'].includes(r.status)); },
    unconfirmed() { return this.requests.filter(r => r.status === 'handedOver'); },
    oldestText() {
      const t = this.waiting[0]?.createdAt?.toMillis?.();
      if (!t) return 'Nothing waiting';
      const h = Math.floor((Date.now() - t) / 3600e3);
      return h < 1 ? 'Oldest under an hour ago' : h < 24 ? `Oldest ${h} h ago` : `Oldest ${Math.floor(h / 24)} days ago`;
    },
    catFilters() {
      const list = this.items.filter(it => this.stateFilter === 'all' || stockState(it) !== 'ok');
      return [{ id: 'all', label: 'All', n: list.length }, ...this.categories.map(c => ({ id: c, label: c, n: list.filter(it => it.category === c).length })).filter(c => c.n)];
    },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.items.filter(it => (this.cat === 'all' || it.category === this.cat)
        && (this.stateFilter === 'all' || (it.active !== false && stockState(it) !== 'ok'))
        && (!this.storeFilter || it.stock?.[this.storeFilter] != null)
        && (!q || [it.name, it.code, it.category].some(v => (v || '').toLowerCase().includes(q))));
    },
    drawerTitle() {
      const d = this.drawer; if (!d) return '';
      return d.kind === 'request' ? `${d.r.status === 'pending' && this.canEdit ? 'Hand over' : 'Request'} · ${d.r.ref}`
        : d.kind === 'receive' ? 'Receive stock' : d.kind === 'settings' ? 'Store rooms and categories' : d.existing ? `Edit ${d.existing.name}` : 'Add item';
    }
  },
  async mounted() { await this.go(); },
  methods: {
    total, inStore, stockState, stampText,
    initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''); },
    firstName(n) { return String(n || '').split(/\s+/)[0] || 'them'; },
    roleLabel(r) { return ROLE_LABEL[r] || r || 'Staff'; },
    storeName(id) { return (this.stores.find(s => s.id === id) || {}).name || id || '—'; },
    storesText(it) { return this.stores.filter(s => inStore(it, s.id)).map(s => `${s.name} ${inStore(it, s.id)}`).join(' · ') || '—'; },
    hasStock(storeId) { return this.items.some(it => inStore(it, storeId) > 0); },
    haveFor(itemId) { const it = this.items.find(x => x.id === itemId); return it ? inStore(it, this.drawer.storeId) : 0; },
    scrollToRequests() { this.$refs.reqs?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    async go() {
      this.loading = true; this.error = '';
      try {
        const [s, items, reqs] = await Promise.all([loadSettings(), loadItems(), loadOpenRequests()]);
        this.stores = s.stores; this.categories = s.categories; this.items = items;
        const order = { disputed: 0, pending: 1, handedOver: 2 };
        this.requests = reqs.sort((a, b) => order[a.status] - order[b.status]);
      } catch (e) { this.error = friendlyError(e, 'load the inventory'); }
      this.loading = false;
    },
    async close(force = false) {
      const d = this.drawer;
      if (!force && d && ((d.photos || []).length || d.dirty) && !await askConfirm({ title: 'Close without saving?', message: 'What you entered here will be lost.', confirmText: 'Close', danger: true })) return;
      this.drawer = null;
    },

    // ---- Requests ----
    async openRequest(r) {
      const given = {};
      r.items.forEach(x => { const it = this.items.find(i => i.id === x.itemId); given[x.itemId] = Math.min(x.qty, it ? inStore(it, r.storeId) : 0); });
      this.drawer = { kind: 'request', r, storeId: r.storeId || this.stores[0]?.id, given, photos: [], note: '', rejecting: false, rejectReason: '', resolveNote: '', photosSaved: [], error: '' };
      if ((r.photoIds || []).length) { const d = this.drawer; loadPhotos(r.photoIds).then(p => { d.photosSaved = p; }).catch(() => {}); }
    },
    async doHandOver() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        await handOver(me, d.r, { storeId: d.storeId, given: d.given, note: d.note, photos: d.photos });
        toast(`Handed over. ${this.firstName(d.r.name)} has been asked to confirm.`);
        this.drawer = null; await this.go();
      } catch (e) { d.error = msg(e, 'hand the items over'); }
      this.busy = false;
    },
    async doReject() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await rejectRequest(me, d.r, d.rejectReason); toast('Request rejected'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'reject the request'); }
      this.busy = false;
    },
    async doResolve() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await resolveDispute(me, d.r, d.resolveNote); toast('Marked as sorted out'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'save this'); }
      this.busy = false;
    },

    // ---- Receive stock ----
    openReceive(itemId) { this.drawer = { kind: 'receive', itemId: itemId || '', storeId: this.storeFilter || this.stores[0]?.id, qty: null, note: '', photos: [], error: '' }; },
    async doReceive() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await receiveStock(me, d); toast('Added to stock'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'add the stock'); }
      this.busy = false;
    },

    // ---- Items ----
    openItem(it) {
      this.drawer = { kind: 'item', existing: it, error: '', dirty: false,
        f: it ? { name: it.name, code: it.code, category: it.category, unit: it.unit, min: it.min, borrowable: !!it.borrowable, active: it.active !== false, photo: it.photo || '' }
          : { name: '', code: '', category: this.categories[0] || 'Other', unit: 'piece', min: 0, borrowable: false, active: true, photo: '' } };
    },
    async pickThumb(e) {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      try { this.drawer.f.photo = await thumbImage(f); this.drawer.dirty = true; } catch (err) { this.drawer.error = err.message; }
    },
    async doSaveItem() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        if (!d.existing && this.items.some(it => it.name.trim().toLowerCase() === d.f.name.trim().toLowerCase())
          && !await askConfirm({ title: 'Add it again?', message: `There is already an item called ${d.f.name}.`, confirmText: 'Add anyway' })) { this.busy = false; return; }
        await saveItem(me, d.f, d.existing);
        toast(d.existing ? 'Item saved' : 'Item added');
        this.drawer = null; await this.go();
      } catch (e) { d.error = msg(e, 'save the item'); }
      this.busy = false;
    },

    // ---- Settings ----
    openSettings() { this.drawer = { kind: 'settings', stores: this.stores.map(s => ({ ...s })), categories: [...this.categories], newStore: '', newCat: '', error: '', dirty: false }; },
    addStore() {
      const d = this.drawer, n = d.newStore.trim(); if (!n) return;
      d.stores.push({ id: storeIdOf(n, d.stores.map(s => s.id)), name: n }); d.newStore = ''; d.dirty = true;
    },
    addCat() { const d = this.drawer, n = d.newCat.trim(); if (n && !d.categories.includes(n)) d.categories.push(n); d.newCat = ''; d.dirty = true; },
    async doSaveSettings() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await saveSettings(me, d); toast('Saved'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'save the store rooms'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.inv-store { max-width: 200px; }
.pills { display: flex; gap: 6px; flex-wrap: wrap; }
.inv-reqs { margin-bottom: 24px; }
.inv-req { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--line); flex-wrap: wrap; }
.inv-req-text { flex: 1 1 320px; min-width: 0; display: grid; gap: 2px; }
.inv-req-items { color: var(--text-2); }
.inv-av { width: 36px; height: 36px; border-radius: 50%; background: var(--blue-soft); color: var(--blue); display: grid; place-items: center; font-weight: 600; font-size: 13px; flex: none; }
.small { font-size: 12px; }
.inv-name { display: flex; align-items: center; gap: 12px; }
.inv-thumb { width: 40px; height: 40px; border-radius: 8px; background: var(--hover); flex: none; overflow: hidden; }
.inv-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.inv-who { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 16px; }
.inv-who > div { flex: 1; min-width: 0; }
.inv-ho { margin-bottom: 16px; }
.inv-ho .short { color: var(--red); font-weight: 600; }
.inv-give { width: 72px; height: 34px; text-align: center; font-weight: 700; }
.inv-photo-field .req { color: var(--red); font-weight: 600; font-size: 12px; margin-left: 6px; }
.inv-list { list-style: none; padding: 0; margin: 0 0 12px; }
.inv-list li { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid var(--line); }
.inv-note { font-size: 13px; background: var(--hover); border-radius: 8px; padding: 8px 10px; margin: 0 0 12px; }
.inv-note.warn { background: var(--amber-soft); color: var(--amber); }
.inv-ph-row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.inv-ph { width: 96px; height: 96px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--hover); }
.inv-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.inv-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.inv-item-top { display: flex; gap: 16px; align-items: flex-start; }
.inv-item-main { flex: 1; min-width: 0; }
.inv-pic { width: 112px; height: 112px; border-radius: 12px; background: var(--hover); border: 1.5px dashed var(--border); display: grid; place-items: center; overflow: hidden; cursor: pointer; color: var(--muted); font-size: 12px; flex: none; }
.inv-pic img { width: 100%; height: 100%; object-fit: cover; }
.inv-check { display: flex; gap: 8px; align-items: center; font-size: 14px; margin-bottom: 10px; }
.inv-set-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.inv-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.inv-x { border: 0; background: none; color: var(--muted); cursor: pointer; padding: 0 0 0 4px; }
@media (max-width: 640px) {
  .inv-2 { grid-template-columns: minmax(0, 1fr); }
  .inv-item-top { flex-direction: column; }
}
</style>
