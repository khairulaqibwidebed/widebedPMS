<template>
  <main class="content invc">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="invc-crumb" v-if="seeAll"><router-link class="link" to="/Procurement/inventory">Inventory</router-link><span class="muted"> / Stock count</span></div>
    <div class="invc-crumb" v-else><router-link class="link" to="/Procurement/request-items">Request Items</router-link><span class="muted"> / Stock count</span></div>

    <div class="page-head">
      <div>
        <h1>Stock count</h1>
        <div class="sub">Count what is on the shelf without seeing the system number. Any difference needs a reason, and Procurement or a Director approves the count before stock changes.</div>
      </div>
      <div class="head-tools"><RefreshButton @refresh="go()" /></div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <div class="notice warn" v-if="!loading && !canCount && !seeAll">Only the person in charge (PIC) of a store room, Procurement and the Directors count stock. Ask Procurement to make you the PIC of your store room.</div>
    <div class="notice ok" v-if="!canEdit && countStores.length">{{ `You are the PIC of ${countStores.map(s => s.name).join(' and ')}.` }}</div>

    <!-- Waiting for approval -->
    <section class="card invc-sec" v-if="waiting.length">
      <div class="card-head"><h2>{{ `Waiting for approval · ${waiting.length}` }}</h2></div>
      <article class="invc-sub" v-for="c in waiting" :key="c.id">
        <div class="invc-sub-head">
          <div><b>{{ c.storeName }}</b> <span class="muted">{{ `· counted by ${c.byName} · ${stampText(c.at)} · ${c.lines.length} items` }}</span></div>
          <span class="pill" :class="diffs(c).length ? 'amber' : 'green'">{{ diffs(c).length ? `${diffs(c).length} differ` : 'All matched' }}</span>
        </div>
        <table class="table" v-if="diffs(c).length">
          <thead><tr><th>Item</th><th class="num">Expected</th><th class="num">Counted</th><th class="num">Difference</th><th>Reason</th></tr></thead>
          <tbody><tr v-for="l in diffs(c)" :key="l.itemId"><td>{{ l.name }}</td><td class="num">{{ l.expected }}</td><td class="num">{{ l.counted }}</td>
            <td class="num"><b :class="l.diff < 0 ? 'out' : 'in'">{{ l.diff > 0 ? `+${l.diff}` : l.diff }}</b></td><td>{{ l.reason }}</td></tr></tbody>
        </table>
        <p class="muted small" v-if="c.note">{{ `Note: ${c.note}` }}</p>
        <div class="invc-ph-row" v-if="(c.photoIds || []).length">
          <button type="button" class="invc-ph" v-for="(p, i) in photos[c.id] || []" :key="p.id" @click="viewer = { list: photos[c.id], at: i }" :aria-label="`Open shelf photo ${i + 1}`"><img :src="p.data" alt=""></button>
          <button type="button" class="link" v-if="!photos[c.id]" @click="loadFor(c)">{{ `Show ${c.photoIds.length} shelf photo${c.photoIds.length > 1 ? 's' : ''}` }}</button>
        </div>
        <div class="invc-dec" v-if="canApprove(c)">
          <input class="input" v-model="decideNote[c.id]" maxlength="300" placeholder="Note (optional; needed to reject)" :aria-label="`Note on the count of ${c.storeName}`">
          <button type="button" class="btn" :disabled="busy" @click="decide(c, false)">Reject</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="decide(c, true)">{{ diffs(c).length ? 'Approve and adjust stock' : 'Approve' }}</button>
        </div>
        <p class="muted small" v-else>{{ c.by === myUid ? 'You counted this. Someone else in Procurement, or a Director, approves it.' : 'Waiting for Procurement or a Director.' }}</p>
      </article>
    </section>

    <!-- Count now -->
    <section class="card invc-sec" v-if="canCount">
      <div class="card-head"><h2>Count now</h2></div>
      <div class="invc-top">
        <div class="field"><label for="cn-store">Store room</label>
          <select id="cn-store" class="input" v-model="storeId" :disabled="checked"><option v-for="s in countStores" :key="s.id" :value="s.id">{{ s.name }}</option></select></div>
        <div class="invc-pic small muted" v-if="picText">{{ picText }}</div>
        <div class="invc-prog"><b>{{ `${filled} / ${lines.length}` }}</b><span class="muted small">counted</span>
          <div class="invc-bar" role="progressbar" aria-label="Items counted" :aria-valuenow="filled" aria-valuemin="0" :aria-valuemax="lines.length"><i :style="{ width: (lines.length ? filled / lines.length * 100 : 0) + '%' }"></i></div></div>
      </div>
      <div class="table-wrap">
        <table class="table invc-t">
          <thead><tr><th>Item</th><th class="num">On the shelf</th><th class="num" v-if="checked">Expected</th><th class="num" v-if="checked">Difference</th><th v-if="checked">Reason</th></tr></thead>
          <tbody>
            <tr v-for="l in lines" :key="l.itemId" :class="{ picked: checked && diffOf(l) !== 0 }">
              <td><b>{{ l.name }}</b><div class="muted small">{{ l.unit }}</div></td>
              <td class="num"><input class="input invc-in" type="number" min="0" inputmode="numeric" v-model.number="l.counted" :disabled="checked" :aria-label="`How many ${l.name} on the shelf`"></td>
              <template v-if="checked">
                <td class="num">{{ l.expected }}</td>
                <td class="num"><b :class="diffOf(l) < 0 ? 'out' : diffOf(l) > 0 ? 'in' : 'muted'">{{ diffOf(l) > 0 ? `+${diffOf(l)}` : diffOf(l) || 'Matches' }}</b></td>
                <td><input class="input" v-if="diffOf(l) !== 0" v-model="l.reason" maxlength="200" placeholder="e.g. torn, thrown away" :aria-label="`Reason for ${l.name}`"></td>
              </template>
            </tr>
            <tr v-show="!lines.length"><td colspan="5" class="muted">{{ loading ? 'Loading…' : 'No items in use yet.' }}</td></tr>
          </tbody>
        </table>
      </div>
      <p class="help invc-blind" v-if="!checked">The expected number stays hidden until you press Check differences, so the count is honest. Leave a box empty to skip that item.</p>
      <template v-if="checked">
        <div class="field invc-note"><label for="cn-note">Note (optional)</label><input id="cn-note" class="input" v-model="note" maxlength="300"></div>
        <div class="field"><label>Photos of the shelves (optional)</label><CameraPhotos v-model="shelfPhotos" :max="3" label="Photo of shelf" /></div>
      </template>
      <div class="notice warn" v-if="formError">{{ formError }}</div>
      <div class="invc-foot">
        <button type="button" class="btn" v-if="checked" @click="checked = false">Back to counting</button>
        <button type="button" class="btn btn-primary" v-if="!checked" :disabled="!filled" @click="checked = true">Check differences</button>
        <button type="button" class="btn btn-primary" v-else :disabled="busy" @click="send()">{{ busy ? 'Sending…' : 'Send for approval' }}</button>
      </div>
    </section>

    <!-- Past counts -->
    <section class="card invc-sec" v-if="done.length">
      <div class="card-head"><h2>Past counts</h2></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>When</th><th>Store room</th><th>Counted by</th><th class="num">Items</th><th class="num">Differed</th><th>Decision</th></tr></thead>
        <tbody><tr v-for="c in done" :key="c.id"><td class="muted">{{ stampText(c.at) }}</td><td>{{ c.storeName }}</td><td>{{ c.byName }}</td><td class="num">{{ c.lines.length }}</td><td class="num">{{ diffs(c).length }}</td>
          <td><span class="pill" :class="c.status === 'approved' ? 'green' : 'grey'">{{ c.status === 'approved' ? 'Approved' : 'Rejected' }}</span> <span class="muted small">{{ `${c.decidedByName || ''}${c.decideNote ? ' · ' + c.decideNote : ''}` }}</span></td></tr></tbody>
      </table></div>
    </section>

    <PhotoViewer :images="viewer.list" v-model="viewer.at" />
  </main>
</template>

<script>
// Procurement > Inventory > Stock count (/Procurement/inventory/count), 30 Nov 2026 (PICs 1 Dec 2026). Open to every staff member;
// the page decides: Inventory Full counts any store room, a store room's PIC (person in charge, set in Inventory > Settings)
// counts theirs. A blind count is sent to Procurement and the Directors; Procurement (Inventory Full) or a Director approves
// (each difference becomes a "Count adjusted" log line) or rejects. Nobody approves their own count, except a Director.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import RefreshButton from '@/components/RefreshButton.vue';
import PhotoViewer from '@/components/PhotoViewer.vue';
import CameraPhotos from '@/components/CameraPhotos.vue';
import { loadSettings, loadItems, loadCounts, submitCount, decideCount, loadPhotos, canManage, canViewStock, canApproveCount, picStores, isDirectorRole, inStore, stampText } from '@/lib/inventory.js';

const me = useSession();

export default {
  components: { RefreshButton, PhotoViewer, CameraPhotos },
  data() { return { loading: true, busy: false, error: '', formError: '', stores: [], items: [], counts: [], storeId: '', lines: [], checked: false, note: '', shelfPhotos: [], photos: {}, decideNote: {}, viewer: { list: [], at: null } }; },
  computed: {
    canEdit() { return canManage(me); },
    isDir() { return isDirectorRole(me); },
    myUid() { return me.user?.uid; },
    // Sees every count (and approves): Inventory Base/Full or a Director. A PIC only sees their own counts.
    seeAll() { return canViewStock(me) || this.isDir; },
    countStores() { return this.canEdit ? this.stores : picStores(me, { stores: this.stores }); },
    canCount() { return this.countStores.length > 0; },
    picText() { const s = this.stores.find(x => x.id === this.storeId); return s?.pics?.length ? `PIC: ${s.pics.map(p => p.name).join(', ')}` : ''; },
    waiting() { return this.counts.filter(c => c.status === 'submitted'); },
    done() { return this.counts.filter(c => c.status !== 'submitted').slice(0, 20); },
    filled() { return this.lines.filter(l => l.counted !== '' && l.counted != null).length; }
  },
  watch: { storeId() { this.buildLines(); } },
  async mounted() { await this.go(); },
  methods: {
    stampText,
    canApprove(c) { return canApproveCount(me, c); },
    diffs(c) { return (c.lines || []).filter(l => l.diff !== 0); },
    diffOf(l) { return l.counted === '' || l.counted == null ? 0 : Number(l.counted) - l.expected; },
    async go() {
      this.loading = true; this.error = '';
      try {
        const s = await loadSettings();
        this.stores = s.stores;
        const [items, counts] = await Promise.all([this.canCount ? loadItems() : [], loadCounts(me, this.seeAll)]);
        this.items = items.filter(it => it.active !== false); this.counts = counts;
        if (!this.storeId || !this.countStores.some(x => x.id === this.storeId)) this.storeId = this.countStores[0]?.id || ''; else this.buildLines();
      } catch (e) { this.error = friendlyError(e, 'load the stock counts'); }
      this.loading = false;
    },
    buildLines() {
      this.checked = false;
      this.lines = this.items.map(it => ({ itemId: it.id, name: it.name, unit: it.unit, expected: inStore(it, this.storeId), counted: '', reason: '' }));
    },
    async loadFor(c) { try { this.photos = { ...this.photos, [c.id]: await loadPhotos(c.photoIds) }; } catch { /* the link stays */ } },
    async send() {
      this.formError = ''; this.busy = true;
      try {
        const store = this.stores.find(s => s.id === this.storeId);
        const lines = this.lines.filter(l => l.counted !== '' && l.counted != null);
        await submitCount(me, { store, lines, note: this.note, photos: this.shelfPhotos });
        toast('Count sent to Procurement and the Directors for approval');
        this.note = ''; this.shelfPhotos = []; await this.go(); this.buildLines();
      } catch (e) { this.formError = e.code ? friendlyError(e, 'send the count') : e.message; }
      this.busy = false;
    },
    async decide(c, approve) {
      const note = this.decideNote[c.id] || '';
      if (!approve && note.trim().length < 3) { toast.warn('Write a note saying why the count is rejected.'); return; }
      if (approve && this.diffs(c).length && !await askConfirm({ title: 'Adjust the stock?', message: `${this.diffs(c).length} item${this.diffs(c).length > 1 ? 's' : ''} in ${c.storeName} will be changed by the difference counted. This is saved in each item's log.`, confirmText: 'Approve' })) return;
      this.busy = true;
      try { await decideCount(me, c, approve, note); toast(approve ? 'Approved' : 'Rejected'); await this.go(); }
      catch (e) { this.error = e.code ? friendlyError(e, 'save the decision') : e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.invc-crumb { font-size: 13px; margin-bottom: 12px; }
.invc-sec { margin-bottom: 24px; }
.invc-pic { margin-bottom: 18px; }
.invc-sub { border-top: 1px solid var(--line); padding: 14px 0; display: grid; gap: 10px; }
.invc-sub-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: center; }
.invc-dec { display: flex; gap: 8px; flex-wrap: wrap; }
.invc-dec .input { flex: 1 1 260px; }
.invc-top { display: flex; gap: 24px; align-items: flex-end; flex-wrap: wrap; }
.invc-top .field { min-width: 220px; }
.invc-prog { display: grid; gap: 4px; margin-bottom: 16px; min-width: 160px; }
.invc-bar { height: 6px; border-radius: 999px; background: var(--chip); overflow: hidden; }
.invc-bar i { display: block; height: 100%; background: var(--accent); }
.invc-in { width: 90px; text-align: center; font-weight: 700; }
.invc-blind { margin: 12px 0 0; }
.invc-note { margin-top: 16px; }
.invc-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
.invc-ph-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.invc-ph { width: 88px; height: 88px; padding: 0; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; background: var(--hover); }
.invc-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.small { font-size: 12px; }
b.out { color: var(--red); } b.in { color: var(--green); }
</style>
