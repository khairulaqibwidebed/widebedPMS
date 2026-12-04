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
          <router-link class="btn" to="/Procurement/inventory/count">Stock count<span class="pill red" v-if="countsWaiting">{{ `${countsWaiting} to approve` }}</span></router-link>
          <router-link class="btn" to="/Procurement/inventory/upload">Bulk upload</router-link>
          <button type="button" class="btn" @click="openSettings()">Settings</button>
          <button type="button" class="btn" @click="itemForm = { item: null }">Add item</button>
          <button type="button" class="btn btn-primary" @click="openReceive(null)">+ Receive stock</button>
        </template>
        <router-link v-else-if="isDir || myPics.length" class="btn" to="/Procurement/inventory/count">{{ myPics.length ? 'Count my store room' : 'Stock counts' }}<span class="pill red" v-if="countsWaiting">{{ `${countsWaiting} to approve` }}</span></router-link>
      </div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>

    <section class="kpis" aria-label="Summary">
      <button type="button" class="card kpi kpi-link" :class="{ on: stateFilter === 'all' }" @click="stateFilter = 'all'"><div class="label">Items tracked</div><div class="value">{{ active.length }}</div><div class="hint">{{ `Across ${stores.length} store room${stores.length === 1 ? '' : 's'}` }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: stateFilter === 'low' }" @click="stateFilter = 'low'"><div class="label">Low or out of stock</div><div class="value" :class="{ alert: lowCount }">{{ lowCount }}</div><div class="hint">Below the minimum you set</div></button>
      <button type="button" class="card kpi kpi-link" @click="scrollToRequests()"><div class="label">Requests waiting</div><div class="value" :class="{ alert: waiting.length }">{{ waiting.length }}</div><div class="hint">{{ oldestText }}</div></button>
      <button type="button" class="card kpi kpi-link" :class="{ on: stateFilter === 'photo' }" @click="stateFilter = 'photo'"><div class="label">Needs photo</div><div class="value" :class="{ alert: noPhoto.length }">{{ noPhoto.length }}</div><div class="hint">Staff can't request these yet</div></button>
    </section>

    <!-- Requests -->
    <section class="card inv-reqs" ref="reqs" v-if="requests.length">
      <div class="card-head"><h2>{{ `Requests · ${requests.length}` }}</h2><span class="muted small" v-if="unconfirmed.length">{{ `${unconfirmed.length} handed over, waiting for the staff member to confirm` }}</span></div>
      <div class="inv-req" v-for="r in requests" :key="r.id">
        <span class="inv-av">{{ initials(r.name) }}</span>
        <div class="inv-req-text">
          <div><b>{{ r.name }}</b> <span class="muted">{{ `· ${roleLabel(r.role)} · ${r.ref}` }}</span></div>
          <div class="inv-req-items">
            <span class="inv-mini" v-for="x in r.items" :key="x.itemId"><img v-if="photoOf(x.itemId)" :src="photoOf(x.itemId)" alt="">{{ lineText(r, x) }}</span>
          </div>
          <div class="muted small">{{ `For ${r.forWhat} · ${storeName(r.storeId)} · ${stampText(r.createdAt)}` }}</div>
        </div>
        <span class="pill" :class="REQ_STATUS[r.status].tone">{{ r.status === 'owed' ? `Owes ${owedOf(r)}` : REQ_STATUS[r.status].label }}</span>
        <button type="button" class="btn btn-sm" @click="openRequest(r)">{{ canEdit && ['pending', 'owed', 'disputed'].includes(r.status) ? 'Review' : 'View' }}</button>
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
        <label class="inv-off"><input type="checkbox" v-model="showOff"> Show switched off</label>
      </div>
      <Paged :items="shown" :size="25" v-slot="{ pageRows }">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Item</th><th>Category</th><th class="num">{{ storeFilter ? 'In this store' : 'On hand' }}</th><th class="num">Minimum</th><th class="num">Price we pay</th><th>Status</th><th v-if="!storeFilter">Store rooms</th></tr></thead>
            <tbody>
              <tr class="clickable" v-for="it in pageRows" :key="it.id" :class="{ off: it.active === false }" @click="$router.push(`/Procurement/inventory/${it.id}`)">
                <td><div class="inv-name"><span class="inv-thumb" :class="{ none: !it.photo }"><img v-if="it.photo" :src="it.photo" alt=""><template v-else>No photo</template></span>
                  <span><b>{{ it.name }}</b><br><span class="muted small">{{ [it.code || 'No code', it.unit].filter(Boolean).join(' · ') }}{{ it.active === false ? ' · switched off' : '' }}</span></span></div></td>
                <td>{{ it.category }}</td>
                <td class="num"><b>{{ storeFilter ? inStore(it, storeFilter) : total(it) }}</b><div class="muted small" v-if="it.borrowable && it.out">{{ `${it.out} out with staff` }}</div></td>
                <td class="num muted">{{ it.min || 0 }}</td>
                <td class="num">{{ it.cost != null ? rmText(it.cost) : '—' }}<div class="small" :class="lastMove(it).tone" v-if="lastMove(it).text">{{ lastMove(it).text }}</div></td>
                <td><span class="pill" :class="STOCK_PILL[stockState(it)].tone">{{ STOCK_PILL[stockState(it)].label }}</span></td>
                <td v-if="!storeFilter" class="muted small">
                  <!-- 3 Dec 2026: held in one room = its name only (the count is On hand); several rooms = one room per line with its count -->
                  <template v-if="storeList(it).length > 1">
                    <div class="inv-room" v-for="s in storeList(it)" :key="s.id"><span>{{ s.name }}</span><b>{{ s.n }}</b></div>
                  </template>
                  <template v-else>{{ storeList(it)[0]?.name || '—' }}</template>
                </td>
              </tr>
              <SkeletonRows v-if="loading && !items.length" table :cols="7" />
              <tr v-show="!loading && !shown.length"><td colspan="7" class="muted">{{ items.length ? 'No item matches.' : canEdit ? 'No items yet. Use Add item or Bulk upload.' : 'No items yet.' }}</td></tr>
            </tbody>
          </table>
        </div>
      </Paged>
      <div class="card-foot"><span>Every number here comes from the movement log. Nobody edits a count by hand.</span></div>
    </section>

    <ItemForm v-if="itemForm" :item="itemForm.item" :categories="categories" :items="items" @close="itemForm = null" @saved="itemForm = null; go()" @categories="go(true)" />

    <!-- Drawers -->
    <div v-if="drawer">
      <div class="drawer-back" @click="close()"></div>
      <aside class="drawer" role="dialog" :aria-label="drawerTitle" v-esc="close">
        <div class="drawer-head"><h2>{{ drawerTitle }}</h2><button type="button" class="icon-btn" @click="close()" aria-label="Close">×</button></div>

        <!-- A request -->
        <div class="drawer-body" v-if="drawer.kind === 'request'">
          <div class="inv-who">
            <span class="inv-av">{{ initials(drawer.r.name) }}</span>
            <div><b>{{ drawer.r.name }}</b> <span class="muted">{{ `· ${roleLabel(drawer.r.role)} · asked ${stampText(drawer.r.createdAt)}` }}</span>
              <div>{{ `For ${drawer.r.forWhat}` }}<span class="muted" v-if="drawer.r.reason">{{ ` · ${drawer.r.reason}` }}</span></div></div>
            <span class="pill" :class="REQ_STATUS[drawer.r.status].tone">{{ REQ_STATUS[drawer.r.status].label }}</span>
          </div>

          <template v-if="canGive">
            <div class="notice warn" v-if="ownRequest">This is your own request. Ask someone else in Procurement (or a Director) to hand it over, so two people see the stock leave.</div>
            <div class="inv-2">
              <div class="field"><label for="ho-store">Hand over from</label>
                <select id="ho-store" class="input" v-model="drawer.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select></div>
              <div class="field inv-giveall"><button type="button" class="link" @click="giveAll()">Give all available</button></div>
            </div>
            <div class="inv-lines">
              <div class="inv-line" v-for="x in drawer.r.items" :key="x.itemId" v-show="wantOf(x) > 0">
                <span class="inv-thumb lg"><img v-if="photoOf(x.itemId)" :src="photoOf(x.itemId)" alt=""></span>
                <div class="inv-line-text"><b>{{ x.name }}</b>
                  <span class="small" :class="{ short: haveFor(x.itemId) < wantOf(x) }">{{ `${drawer.r.status === 'owed' ? 'Owed' : 'Asked'} ${wantOf(x)} · ${haveFor(x.itemId)} in ${storeName(drawer.storeId)}` }}</span></div>
                <input class="input inv-give" type="number" min="0" :max="wantOf(x)" inputmode="numeric" v-model.number="drawer.given[x.itemId]" :aria-label="`How many ${x.name} to give`">
              </div>
            </div>
            <div class="inv-short" v-if="shortNow">
              <span><b>{{ `${shortNow} short.` }}</b> What should happen to them?</span>
              <label><input type="radio" :value="true" v-model="drawer.owe"> Owe them: give when stock comes in</label>
              <label><input type="radio" :value="false" v-model="drawer.owe"> Not giving them</label>
              <input class="input" v-if="!drawer.owe" v-model="drawer.shortReason" maxlength="300" placeholder="Why not, e.g. discontinued" aria-label="Why the rest isn't given">
            </div>
            <div class="field inv-photo-field">
              <label>Photo of the items <span class="req">Required</span></label>
              <CameraPhotos v-model="drawer.photos" :max="MAX_PHOTOS" required />
              <span class="help">Lay the items out so each one can be counted. On a phone this opens the camera.</span>
            </div>
            <div class="field"><label for="ho-note">Note (optional)</label><input id="ho-note" class="input" v-model="drawer.note" maxlength="300"></div>
            <div class="field" v-if="drawer.rejecting">
              <label for="ho-rej">{{ drawer.r.status === 'owed' ? 'Why won\'t the owed items be given?' : 'Why reject it?' }}</label>
              <textarea id="ho-rej" class="input" v-model="drawer.rejectReason" maxlength="300"></textarea>
            </div>
          </template>

          <template v-else>
            <ul class="inv-list">
              <li v-for="x in drawer.r.items" :key="x.itemId"><span class="inv-mini"><img v-if="photoOf(x.itemId)" :src="photoOf(x.itemId)" alt="">{{ x.name }}</span><b>{{ lineText(drawer.r, x) }}</b></li>
            </ul>
            <p class="inv-note" v-if="drawer.r.status === 'handedOver'">{{ `Handed over by ${drawer.r.handedByName} · ${stampText(drawer.r.handedAt)}. Waiting for ${drawer.r.name} to confirm.` }}</p>
            <p class="inv-note warn" v-if="drawer.r.disputeNote">{{ `${drawer.r.name}: ${drawer.r.disputeNote}` }}</p>
            <div class="field" v-if="drawer.r.status === 'disputed' && canEdit">
              <label for="ho-res">How was it sorted out?</label>
              <textarea id="ho-res" class="input" v-model="drawer.resolveNote" maxlength="300" placeholder="e.g. Gave 1 more bath towel at 15:10"></textarea>
              <span class="help">If you gave more items, record them first (a new request or a return), so the stock stays right.</span>
            </div>
          </template>
          <div class="inv-ph-row" v-if="drawer.photosSaved.length">
            <button type="button" class="inv-ph" v-for="(p, i) in drawer.photosSaved" :key="p.id" @click="viewer = { list: drawer.photosSaved, at: i }" :aria-label="`Open photo ${i + 1}`"><img :src="p.data" alt=""></button>
          </div>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <!-- Receive stock -->
        <div class="drawer-body" v-if="drawer.kind === 'receive'">
          <div class="field">
            <label for="rc-item">Item</label>
            <select id="rc-item" class="input" v-model="drawer.itemId"><option value="" disabled>Pick an item</option><option v-for="it in active" :key="it.id" :value="it.id">{{ `${it.name}${it.code ? ' · ' + it.code : ''}` }}</option></select>
          </div>
          <div class="inv-owed" v-if="owedNow.length">
            <b>{{ `${owedNow.length} request${owedNow.length > 1 ? 's are' : ' is'} owed this item` }}</b>
            <div class="inv-owed-row" v-for="o in owedNow" :key="o.r.id"><span>{{ `${o.r.name} · ${o.r.ref} · ${o.owed} owed` }}</span>
              <button type="button" class="link" v-if="o.r.status === 'owed'" @click="openRequest(o.r)">Hand over</button><span class="muted small" v-else>after they confirm</span></div>
          </div>
          <div class="inv-2">
            <div class="field"><label for="rc-store">Into store room</label>
              <select id="rc-store" class="input" v-model="drawer.storeId"><option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }}</option></select></div>
            <div class="field"><label for="rc-qty">How many came in</label><input id="rc-qty" class="input" type="number" min="1" inputmode="numeric" v-model.number="drawer.qty"></div>
          </div>
          <div class="field">
            <label for="rc-price">Price paid per unit, RM (optional)</label>
            <input id="rc-price" class="input inv-price-in" type="number" min="0" step="0.01" inputmode="decimal" v-model="drawer.unitPrice" :placeholder="receiveItem?.cost != null ? `Last ${rmText(receiveItem.cost)}` : 'e.g. 18.50'">
            <span class="help" v-if="priceNote" :class="priceNote.tone">{{ priceNote.text }}</span>
          </div>
          <div class="field"><label for="rc-note">Supplier, PO or delivery order no. (optional)</label><input id="rc-note" class="input" v-model="drawer.note" maxlength="300"></div>
          <div class="field"><label>Photo of the delivery order (optional)</label><CameraPhotos v-model="drawer.photos" :max="2" /></div>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <!-- Settings -->
        <div class="drawer-body" v-if="drawer.kind === 'settings'">
          <div class="tabs" role="tablist">
            <button type="button" role="tab" :aria-selected="String(drawer.tab === 'cats')" :class="{ on: drawer.tab === 'cats' }" @click="drawer.tab = 'cats'">{{ `Categories and codes · ${drawer.categories.length}` }}</button>
            <button type="button" role="tab" :aria-selected="String(drawer.tab === 'stores')" :class="{ on: drawer.tab === 'stores' }" @click="drawer.tab = 'stores'">{{ `Store rooms · ${drawer.stores.length}` }}</button>
          </div>
          <template v-if="drawer.tab === 'cats'">
            <table class="table inv-cats">
              <thead><tr><th>Category</th><th>Code prefix</th><th>Next code</th><th class="num">Items</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(c, i) in drawer.categories" :key="i">
                  <td><input class="input" v-model="c.name" maxlength="40" :aria-label="`Category ${i + 1} name`"></td>
                  <td><input class="input inv-prefix" v-model="c.prefix" maxlength="4" :disabled="c.count > 0" :aria-label="`Code prefix for ${c.name}`" @input="c.prefix = cleanPrefix(c.prefix)"></td>
                  <td class="inv-mono muted">{{ codeOf(c.prefix || '???', c.next || 1) }}</td>
                  <td class="num">{{ c.count }}</td>
                  <td><button type="button" class="link inv-rm" v-if="!c.count" @click="drawer.categories.splice(i, 1)">Remove</button><span class="muted small" v-else>Prefix fixed</span></td>
                </tr>
                <tr class="inv-newrow">
                  <td><input class="input" v-model="drawer.newCat" maxlength="40" placeholder="New category, e.g. Kitchen" aria-label="New category name" @input="drawer.newPrefix = guessPrefix(drawer.newCat, drawer.categories.map(c => c.prefix))"></td>
                  <td><input class="input inv-prefix" v-model="drawer.newPrefix" maxlength="4" placeholder="KIT" aria-label="New code prefix" @input="drawer.newPrefix = cleanPrefix(drawer.newPrefix)"></td>
                  <td class="inv-mono muted">{{ codeOf(drawer.newPrefix || '???', 1) }}</td><td></td>
                  <td><button type="button" class="btn btn-sm" @click="addCat()">Add</button></td>
                </tr>
              </tbody>
            </table>
            <p class="help">Codes are made as PREFIX-0001 when an item is saved, never edited and never reused. Renaming a category moves its items with it. A prefix is fixed once the category has items.</p>
            <div class="notice warn" v-if="noCode.length">{{ `${noCode.length} item${noCode.length > 1 ? 's have' : ' has'} no code yet (added before codes).` }}
              <button type="button" class="link" :disabled="busy" @click="doCodes()">Give them codes now</button></div>
          </template>
          <template v-else>
            <div class="inv-store-card" v-for="(s, i) in drawer.stores" :key="s.id">
              <div class="inv-set-row">
                <input class="input" v-model="s.name" maxlength="60" :aria-label="`Store room ${i + 1} name`">
                <button type="button" class="icon-btn" v-if="drawer.stores.length > 1 && !hasStock(s.id)" :aria-label="`Remove ${s.name}`" @click="drawer.stores.splice(i, 1)">×</button>
              </div>
              <div class="inv-pics">
                <span class="small muted">Person in charge (PIC):</span>
                <span class="chip inv-pic" v-for="(p, k) in s.pics" :key="p.uid">{{ p.name }} <button type="button" class="inv-x" :aria-label="`Remove ${p.name} as PIC of ${s.name}`" @click="s.pics.splice(k, 1); drawer.dirty = true">×</button></span>
                <select class="input inv-pic-add" v-if="s.pics.length < 5" :value="''" @change="addPic(s, $event.target.value); $event.target.value = ''" :aria-label="`Add a PIC to ${s.name}`">
                  <option value="">{{ drawer.staff.length ? '+ Add PIC' : 'Loading staff…' }}</option>
                  <option v-for="u in drawer.staff.filter(u => !s.pics.some(p => p.uid === u.uid))" :key="u.uid" :value="u.uid">{{ `${u.name} · ${roleLabel(u.role)}` }}</option>
                </select>
              </div>
            </div>
            <div class="inv-set-row"><input class="input" v-model="drawer.newStore" maxlength="60" placeholder="New store room or outlet, e.g. Willow store room" @keydown.enter.prevent="addStore()"><button type="button" class="btn" @click="addStore()">Add</button></div>
            <p class="help">The PIC counts that store room's stock on their phone (Request Items shows them a Count stock button); Procurement or a Director approves the count before stock changes. A store room that still has stock can't be removed.</p>
            <div class="inv-places">
              <span class="help">{{ placesText }}</span>
              <button type="button" class="link" :disabled="busy" @click="refreshPlaces()">Refresh properties and units</button>
            </div>
          </template>
          <div class="notice warn" v-if="drawer.error">{{ drawer.error }}</div>
        </div>

        <div class="drawer-foot">
          <template v-if="drawer.kind === 'request' && canGive">
            <button type="button" class="btn btn-danger" v-if="drawer.rejecting" :disabled="busy" @click="doReject()">{{ drawer.r.status === 'owed' ? 'Cancel what is owed' : 'Reject request' }}</button>
            <button type="button" class="btn" v-else @click="drawer.rejecting = true">{{ drawer.r.status === 'owed' ? 'Won\'t give the rest…' : 'Reject…' }}</button>
            <button type="button" class="btn btn-primary" :disabled="busy || !drawer.photos.length || ownRequest" @click="doHandOver()">{{ busy ? 'Saving…' : handText }}</button>
          </template>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'request' && drawer.r.status === 'disputed' && canEdit" :disabled="busy" @click="doResolve()">Mark sorted out</button>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'receive'" :disabled="busy || !drawer.itemId" @click="doReceive()">{{ busy ? 'Saving…' : 'Add to stock' }}</button>
          <button type="button" class="btn btn-primary" v-else-if="drawer.kind === 'settings'" :disabled="busy" @click="doSaveSettings()">Save</button>
          <button type="button" class="btn" v-else @click="close()">Close</button>
        </div>
      </aside>
    </div>

    <PhotoViewer :images="viewer.list" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Inventory (/Procurement/inventory), 30 Nov 2026 (round 2 the same day). Inventory Base: stock, requests and items.
// Full: hand items over (photo required; what isn't there can stay owed), receive stock, add / edit items (ItemForm),
// categories and codes, store rooms. ?req=<id> opens that request (notification links). lib/inventory.js, rules Draft 1.20.
import { useSession } from '@/stores/session.js';
import { ROLE_LABEL } from '@/lib/firebase.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import RefreshButton from '@/components/RefreshButton.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import CameraPhotos from '@/components/CameraPhotos.vue';
import ItemForm from './ItemForm.vue';
import { loadSettings, saveSettings, storeIdOf, loadItems, receiveStock, loadOpenRequests, loadRequest, handOver, rejectRequest, resolveDispute, cancelOwed,
  loadPhotos, syncPlaces, loadPlaces, giveMissingCodes, guessPrefix, cleanPrefix, codeOf, owedOf, owedFor, canManage, isDirectorRole, total, inStore,
  stockState, STOCK_PILL, REQ_STATUS, MAX_PHOTOS, stampText, priceOf, rmText, loadStaffList, loadCounts, picStores } from '@/lib/inventory.js';

const me = useSession();
const msg = (e, what) => (e.code ? friendlyError(e, what) : e.message);

export default {
  components: { RefreshButton, PhotoViewer, CameraPhotos, ItemForm },
  data() {
    return { REQ_STATUS, STOCK_PILL, MAX_PHOTOS, loading: true, busy: false, error: '', stores: [], categories: [], items: [], requests: [], places: { list: [], at: 0 },
      search: '', storeFilter: '', cat: 'all', stateFilter: 'all', showOff: false, drawer: null, itemForm: null, viewer: { list: [], at: null }, countsWaiting: 0 };
  },
  computed: {
    canEdit() { return canManage(me); },
    isDir() { return isDirectorRole(me); },
    myPics() { return picStores(me, { stores: this.stores }); },
    active() { return this.items.filter(it => it.active !== false); },
    noPhoto() { return this.active.filter(it => !it.photo); },
    noCode() { return this.items.filter(it => !it.code); },
    lowCount() { return this.active.filter(it => stockState(it) !== 'ok').length; },
    waiting() { return this.requests.filter(r => ['pending', 'disputed', 'owed'].includes(r.status)); },
    unconfirmed() { return this.requests.filter(r => r.status === 'handedOver'); },
    oldestText() {
      const t = this.waiting.filter(r => r.status === 'pending')[0]?.createdAt?.toMillis?.();
      if (!t) return this.waiting.length ? 'Owed or flagged requests' : 'Nothing waiting';
      const h = Math.floor((Date.now() - t) / 3600e3);
      return h < 1 ? 'Oldest under an hour ago' : h < 24 ? `Oldest ${h} h ago` : `Oldest ${Math.floor(h / 24)} days ago`;
    },
    base() {
      return this.items.filter(it => (this.showOff || it.active !== false)
        && (this.stateFilter === 'all' || (this.stateFilter === 'low' ? it.active !== false && stockState(it) !== 'ok' : it.active !== false && !it.photo)));
    },
    catFilters() {
      return [{ id: 'all', label: 'All', n: this.base.length }, ...this.categories.map(c => ({ id: c.name, label: c.name, n: this.base.filter(it => it.category === c.name).length })).filter(c => c.n)];
    },
    shown() {
      const q = this.search.trim().toLowerCase();
      return this.base.filter(it => (this.cat === 'all' || it.category === this.cat)
        && (!this.storeFilter || it.stock?.[this.storeFilter] != null)
        && (!q || [it.name, it.code, it.category].some(v => (v || '').toLowerCase().includes(q))));
    },
    drawerTitle() {
      const d = this.drawer; if (!d) return '';
      return d.kind === 'request' ? `${this.canGive ? 'Hand over' : 'Request'} · ${d.r.ref}`
        : d.kind === 'receive' ? 'Receive stock' : 'Inventory settings';
    },
    // Procurement can hand over now: a new request, or one whose owed items can be given
    canGive() { const d = this.drawer; return this.canEdit && d?.kind === 'request' && ['pending', 'owed'].includes(d.r.status); },
    ownRequest() { return !!this.drawer?.r && this.drawer.r.uid === me.user?.uid && !this.isDir; },
    shortNow() {
      const d = this.drawer; if (!this.canGive) return 0;
      return d.r.items.reduce((s, x) => s + Math.max(0, this.wantOf(x) - (Number(d.given[x.itemId]) || 0)), 0);
    },
    giveNow() { const d = this.drawer; return d?.r ? d.r.items.reduce((s, x) => s + Math.min(this.wantOf(x), Number(d.given[x.itemId]) || 0), 0) : 0; },
    handText() { return `Hand over ${this.giveNow}${this.shortNow && this.drawer.owe ? ` · owe ${this.shortNow}` : ''}`; },
    receiveItem() { const d = this.drawer; return d?.kind === 'receive' ? this.items.find(it => it.id === d.itemId) : null; },
    // While typing the price paid: how it compares with the last price
    priceNote() {
      const p = priceOf(this.drawer?.unitPrice), last = this.receiveItem?.cost;
      if (p == null) return null;
      if (last == null || !(last > 0)) return { text: 'First price for this item: the price history starts here.', tone: '' };
      const pct = (p - last) / last * 100;
      if (Math.abs(pct) < 0.05) return { text: `Same as the last price (${rmText(last)}).`, tone: '' };
      return { text: `${rmText(last)} → ${rmText(p)}: ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(1)}% on the last price.`, tone: pct > 0 ? 'inv-up' : 'inv-down' };
    },
    owedNow() { const d = this.drawer; return d?.kind === 'receive' && d.itemId ? owedFor(d.itemId, this.requests) : []; },
    placesText() {
      const n = this.places.list.length;
      return n ? `Request Items lists ${n} propert${n === 1 ? 'y' : 'ies'} with their units (updated ${new Date(this.places.at).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}).`
        : 'Request Items has no property list yet.';
    }
  },
  watch: { '$route.query.req'(id) { if (id) this.openById(id); } },
  async mounted() {
    await this.go();
    if (this.$route.query.req) this.openById(this.$route.query.req);
    if (this.canEdit) syncPlaces(me).then(list => { this.places = { list, at: Date.now() }; }).catch(() => {});
  },
  methods: {
    total, inStore, stockState, stampText, owedOf, guessPrefix, cleanPrefix, codeOf, rmText,
    initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''); },
    firstName(n) { return String(n || '').split(/\s+/)[0] || 'them'; },
    roleLabel(r) { return ROLE_LABEL[r] || r || 'Staff'; },
    storeName(id) { return (this.stores.find(s => s.id === id) || {}).name || id || '—'; },
    // The store rooms holding an item, with how many each holds: [{ id, name, n }]
    storeList(it) { return this.stores.filter(s => inStore(it, s.id)).map(s => ({ id: s.id, name: s.name, n: inStore(it, s.id) })); },
    photoOf(id) { return (this.items.find(x => x.id === id) || {}).photo || ''; },
    hasStock(storeId) { return this.items.some(it => inStore(it, storeId) > 0); },
    haveFor(itemId) { const it = this.items.find(x => x.id === itemId); return it ? inStore(it, this.drawer.storeId) : 0; },
    wantOf(x) { return this.drawer?.r.status === 'owed' ? (x.owed || 0) : x.qty; },
    lineText(r, x) {
      if (['pending', 'rejected', 'cancelled'].includes(r.status)) return `${x.qty} × ${x.name}`;
      return `${x.given}${x.given < x.qty ? ` of ${x.qty}` : ''} × ${x.name}${x.owed ? ` (${x.owed} owed)` : ''}`;
    },
    // The last price change of an item, e.g. "▲ 25% since 3 Nov"
    lastMove(it) {
      const p = it.prices || [];
      if (p.length < 2) return { text: '', tone: '' };
      const a = Number(p[p.length - 2].price), b = Number(p[p.length - 1].price);
      if (!(a > 0) || a === b) return { text: '', tone: '' };
      const pct = (b - a) / a * 100;
      return { text: `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}% last change`, tone: pct > 0 ? 'inv-up' : 'inv-down' };
    },
    scrollToRequests() { this.$refs.reqs?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    async go(settingsOnly = false) {
      this.loading = true; this.error = '';
      try {
        if (settingsOnly) { const s = await loadSettings(); this.stores = s.stores; this.categories = s.categories; }
        else {
          const [s, items, reqs, places] = await Promise.all([loadSettings(), loadItems(), loadOpenRequests(), loadPlaces().catch(() => ({ list: [], at: 0 }))]);
          this.stores = s.stores; this.categories = s.categories; this.items = items; this.places = places;
          const order = { disputed: 0, pending: 1, owed: 2, handedOver: 3 };
          this.requests = reqs.sort((a, b) => order[a.status] - order[b.status]);
          // Stock counts waiting for someone who may approve them (not counts I made, unless I'm a Director)
          if (this.canEdit || this.isDir) loadCounts(me).then(cs => { this.countsWaiting = cs.filter(c => c.status === 'submitted' && (this.isDir || c.by !== me.user?.uid)).length; }).catch(() => {});
        }
      } catch (e) { this.error = friendlyError(e, 'load the inventory'); }
      this.loading = false;
    },
    async close(force = false) {
      const d = this.drawer;
      if (!force && d && ((d.photos || []).length || d.dirty) && !await askConfirm({ title: 'Close without saving?', message: 'What you entered here will be lost.', confirmText: 'Close', danger: true })) return;
      this.drawer = null;
      if (this.$route.query.req) this.$router.replace({ query: {} });
    },

    // ---- Requests ----
    async openById(id) {
      const r = this.requests.find(x => x.id === id) || await loadRequest(id).catch(() => null);
      if (r) this.openRequest(r); else toast.warn('That request could not be found.');
    },
    openRequest(r) {
      const given = {};
      const want = x => (r.status === 'owed' ? (x.owed || 0) : x.qty);
      r.items.forEach(x => { const it = this.items.find(i => i.id === x.itemId); given[x.itemId] = Math.min(want(x), it ? inStore(it, r.storeId) : 0); });
      this.drawer = { kind: 'request', r, storeId: r.storeId || this.stores[0]?.id, given, photos: [], note: '', owe: true, shortReason: '', rejecting: false, rejectReason: '', resolveNote: '', photosSaved: [], error: '' };
      if ((r.photoIds || []).length) { const d = this.drawer; loadPhotos(r.photoIds).then(p => { d.photosSaved = p; }).catch(() => {}); }
    },
    giveAll() { const d = this.drawer; d.r.items.forEach(x => { d.given[x.itemId] = Math.min(this.wantOf(x), this.haveFor(x.itemId)); }); },
    async doHandOver() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        await handOver(me, d.r, { storeId: d.storeId, given: d.given, note: d.note, photos: d.photos, owe: d.owe, shortReason: d.shortReason });
        toast(`Handed over. ${this.firstName(d.r.name)} has been asked to confirm.`);
        this.drawer = null; this.$router.replace({ query: {} }); await this.go();
      } catch (e) { d.error = msg(e, 'hand the items over'); }
      this.busy = false;
    },
    async doReject() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        if (d.r.status === 'owed') { await cancelOwed(me, d.r, d.rejectReason); toast('Owed items cancelled'); }
        else { await rejectRequest(me, d.r, d.rejectReason); toast('Request rejected'); }
        this.drawer = null; await this.go();
      } catch (e) { d.error = msg(e, 'save this'); }
      this.busy = false;
    },
    async doResolve() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await resolveDispute(me, d.r, d.resolveNote); toast('Marked as sorted out'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'save this'); }
      this.busy = false;
    },

    // ---- Receive stock ----
    openReceive(itemId) { this.drawer = { kind: 'receive', itemId: itemId || '', storeId: this.storeFilter || this.stores[0]?.id, qty: null, unitPrice: '', note: '', photos: [], error: '' }; },
    async doReceive() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try {
        await receiveStock(me, d);
        const owed = owedFor(d.itemId, this.requests).filter(o => o.r.status === 'owed');
        toast(owed.length ? `Added to stock. ${owed.length} request${owed.length > 1 ? 's are' : ' is'} owed this item: see Requests.` : 'Added to stock');
        this.drawer = null; await this.go();
      } catch (e) { d.error = msg(e, 'add the stock'); }
      this.busy = false;
    },

    // ---- Settings ----
    openSettings() {
      const count = name => this.items.filter(it => it.category === name).length;
      this.drawer = { kind: 'settings', tab: 'cats', stores: this.stores.map(s => ({ ...s, pics: [...(s.pics || [])] })), newStore: '', newCat: '', newPrefix: '', error: '', dirty: false,
        staff: [], categories: this.categories.map(c => ({ ...c, orig: c.name, count: count(c.name) })) };
      const d = this.drawer;
      loadStaffList().then(list => { d.staff = list; }).catch(e => { d.error = msg(e, 'load the staff list'); });
    },
    addStore() {
      const d = this.drawer, n = d.newStore.trim(); if (!n) return;
      d.stores.push({ id: storeIdOf(n, d.stores.map(s => s.id)), name: n, pics: [] }); d.newStore = ''; d.dirty = true;
    },
    addPic(s, uid) {
      const u = this.drawer.staff.find(x => x.uid === uid);
      if (u && !s.pics.some(p => p.uid === uid)) { s.pics.push({ uid: u.uid, name: u.name }); this.drawer.dirty = true; }
    },
    addCat() {
      const d = this.drawer, n = d.newCat.trim(); d.error = '';
      if (!n) return;
      if (d.categories.some(c => c.name.toLowerCase() === n.toLowerCase())) { d.error = `There is already a category called ${n}.`; return; }
      const p = cleanPrefix(d.newPrefix) || guessPrefix(n, d.categories.map(c => c.prefix));
      if (d.categories.some(c => c.prefix === p)) { d.error = `The prefix ${p} is already used.`; return; }
      d.categories.push({ name: n, prefix: p, next: 1, orig: '', count: 0 }); d.newCat = ''; d.newPrefix = ''; d.dirty = true;
    },
    async doSaveSettings() {
      const d = this.drawer; d.error = ''; this.busy = true;
      try { await saveSettings(me, d); toast('Saved'); this.drawer = null; await this.go(); }
      catch (e) { d.error = msg(e, 'save the settings'); }
      this.busy = false;
    },
    async doCodes() {
      this.busy = true;
      try { const n = await giveMissingCodes(me, this.items); toast(`${n} item${n === 1 ? '' : 's'} given a code`); this.drawer = null; await this.go(); }
      catch (e) { this.drawer.error = msg(e, 'give the codes'); }
      this.busy = false;
    },
    async refreshPlaces() {
      this.busy = true;
      try { const list = await syncPlaces(me, true); this.places = { list, at: Date.now() }; toast('Properties and units refreshed'); }
      catch (e) { this.drawer.error = msg(e, 'refresh the properties'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.inv-store { max-width: 200px; }
.head-tools .btn .pill { margin-left: 6px; }
.inv-up { color: var(--red); font-weight: 600; } .inv-down { color: var(--green); font-weight: 600; }
.inv-price-in { max-width: 220px; }
.pills { display: flex; gap: 6px; flex-wrap: wrap; }
.inv-off { display: flex; gap: 6px; align-items: center; font-size: 13px; color: var(--text-2); }
.inv-reqs { margin-bottom: 24px; }
.inv-reqs .card-head { flex-wrap: wrap; gap: 8px; }
.inv-req { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--line); flex-wrap: wrap; }
.inv-req-text { flex: 1 1 320px; min-width: 0; display: grid; gap: 4px; }
.inv-req-items { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--text-2); }
.inv-mini { display: inline-flex; align-items: center; gap: 6px; }
.inv-mini img { width: 22px; height: 22px; border-radius: 5px; object-fit: cover; }
.inv-av { width: 36px; height: 36px; border-radius: 50%; background: var(--blue-soft); color: var(--blue); display: grid; place-items: center; font-weight: 600; font-size: 13px; flex: none; }
.small { font-size: 12px; }
.inv-name { display: flex; align-items: center; gap: 12px; }
.inv-thumb { width: 40px; height: 40px; border-radius: 8px; background: var(--hover); flex: none; overflow: hidden; display: grid; place-items: center; }
.inv-thumb.none { border: 1px dashed var(--red); color: var(--red); font-size: 9px; font-weight: 600; text-align: center; line-height: 1.1; }
.inv-thumb.lg { width: 48px; height: 48px; }
.inv-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
tr.off td { opacity: .55; }
.inv-who { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 16px; }
.inv-who > div { flex: 1; min-width: 0; }
.inv-giveall { display: flex; align-items: flex-end; justify-content: flex-end; }
.inv-lines { display: grid; gap: 4px; margin-bottom: 14px; }
.inv-line { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.inv-line-text { flex: 1; min-width: 0; display: grid; }
.inv-line-text .small { color: var(--muted); }
.inv-line-text .short { color: var(--red); font-weight: 600; }
.inv-give { width: 76px; height: 38px; text-align: center; font-weight: 700; }
.inv-short { display: grid; gap: 8px; background: var(--amber-soft); color: var(--amber); border-radius: 10px; padding: 12px; margin-bottom: 16px; font-size: 13px; }
.inv-short label { display: flex; gap: 8px; align-items: center; color: var(--text); }
.inv-photo-field .req { color: var(--red); font-weight: 600; font-size: 12px; margin-left: 6px; }
.inv-list { list-style: none; padding: 0; margin: 0 0 12px; }
.inv-list li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px solid var(--line); }
.inv-note { font-size: 13px; background: var(--hover); border-radius: 8px; padding: 8px 10px; margin: 0 0 12px; }
.inv-note.warn { background: var(--amber-soft); color: var(--amber); }
.inv-ph-row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.inv-ph { width: 96px; height: 96px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--hover); }
.inv-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.inv-owed { background: var(--amber-soft); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; display: grid; gap: 6px; font-size: 13px; }
.inv-owed-row { display: flex; justify-content: space-between; gap: 12px; }
.inv-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.inv-cats td { padding: 8px 10px; }
.inv-prefix { width: 84px; font-family: ui-monospace, Consolas, monospace; text-transform: uppercase; }
.inv-mono { font-family: ui-monospace, Consolas, monospace; font-size: 13px; white-space: nowrap; }
.inv-rm { color: var(--red); }
.inv-newrow td { background: var(--accent-soft); }
.inv-set-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.inv-store-card { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
.inv-store-card .inv-set-row { margin-bottom: 6px; }
.inv-pics { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.inv-pic { display: inline-flex; align-items: center; gap: 2px; }
.inv-pic-add { width: auto; min-width: 150px; height: 32px; font-size: 13px; }
.inv-places { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 12px; margin-top: 12px; }
@media (max-width: 640px) { .inv-2 { grid-template-columns: minmax(0, 1fr); } }
.inv-room { display: flex; justify-content: space-between; gap: 12px; max-width: 200px; line-height: 1.6; }
.inv-room b { color: var(--text); font-weight: 600; }
</style>
