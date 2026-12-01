<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <!-- 30 Nov 2026 (Khairul): Housekeeping. Directors, Branch Directors and Operations (lib/cleaning.js canHousekeeping).
         Roster = who is on duty where (planned) next to where they clocked in (attendance). Requests = tenant cleaning
         requests to review and assign. Links = one link per booking for the tenant. Points = done cleanings per housekeeper. -->
    <div class="page-head">
      <div>
        <h1>{{ view.title }}</h1>
        <div class="sub">{{ view.sub }}</div>
      </div>
    </div>

    <div class="notice error" v-show="error">{{ error }}</div>

    <!-- 1 Dec 2026: the tabs and the open tab's own buttons (#hk-tab-tools) share one line. The buttons sit outside .tabs
         so the tab styles (underline, padding, colour) don't reach them. -->
    <div class="hk-tabrow">
    <div class="tabs" role="tablist" :aria-label="view.title">
      <button v-for="t in view.tabs" :key="t.key" type="button" role="tab" :class="{ on: tab === t.key }" :aria-selected="String(tab === t.key)" @click="go(t.key)">
        {{ t.label }}<span class="pill amber hk-count" v-if="t.key === 'requests' && pendingCount">{{ pendingCount }}</span>
      </button>
    </div>
    <!-- The open tab can put its own buttons here (HkRoster: Week/Month and + Add duty) -->
    <div id="hk-tab-tools" class="hk-tab-tools"></div>
    </div>

    <template v-if="ready">
      <HkRoster v-if="tab === 'today' || tab === 'plan'" :mode="tab" :cfg="cfg" :properties="props" :units="units" :housekeepers="housekeepers" :requests="requests" />
      <HkRequests v-else-if="tab === 'requests'" :cfg="cfg" :properties="props" :units="units" :housekeepers="housekeepers" :requests="requests" />
      <HkLinks v-else-if="tab === 'links'" :properties="props" :units="units" :links="links" :requests="requests" />
      <HkPoints v-else-if="tab === 'points'" :requests="requests" :housekeepers="housekeepers" />
      <HkSettings v-else-if="tab === 'settings'" :cfg="cfg" :properties="props" @saved="c => cfg = c" />
    </template>
  </main>
</template>

<script>
// Operations > Housekeeping (30 Nov 2026, Khairul). Data and rules: lib/cleaning.js (rules Draft 1.25).
// One address per tab. 30 Nov 2026: two pages share this component (same data):
//   Housekeeping       /Operations/housekeeping/<roster|points|settings>
//   Cleaning Requests  /Operations/cleaning-requests/<requests|links>
// The requests and links are live (use-live), one listener per 30 properties (scoped()), at most 1000 each.
import { collection, doc, getDoc, query, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scoped, getScoped, myProperties, NO_PROPERTY } from '@/lib/property-scope.js';
import { liveMixin } from '@/lib/use-live.js';
import { friendlyError } from '@/lib/finance-data.js';
import { loadHkConfig, loadHousekeepers, HK_PATH, CR_PATH } from '@/lib/cleaning.js';
import HkRoster from './housekeeping/HkRoster.vue';
import HkRequests from './housekeeping/HkRequests.vue';
import HkLinks from './housekeeping/HkLinks.vue';
import HkPoints from './housekeeping/HkPoints.vue';
import HkSettings from './housekeeping/HkSettings.vue';

const me = useSession();
const VIEWS = {
  hk: { base: HK_PATH, title: 'Housekeeping', sub: 'Who is on duty where, housekeeping points and settings.',
    tabs: [{ key: 'today', label: 'Today' }, { key: 'plan', label: 'Plan' }, { key: 'points', label: 'Points' }, { key: 'settings', label: 'Settings' }] },
  cr: { base: CR_PATH, title: 'Cleaning Requests', sub: 'Tenant cleaning requests to review and assign, and the links tenants use to ask.',
    tabs: [{ key: 'requests', label: 'Requests' }, { key: 'links', label: 'Tenant links' }] }
};
const viewOf = route => (route.path.startsWith(CR_PATH) ? VIEWS.cr : VIEWS.hk);
const merge = chunks => { const seen = new Set(), out = []; for (const list of chunks) for (const r of list || []) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } return out; };

export default {
  mixins: [liveMixin],
  components: { HkRoster, HkRequests, HkLinks, HkPoints, HkSettings },
  data() {
    return { view: viewOf(this.$route), tab: this.tabOf(this.$route), cfg: null, props: [], units: [], housekeepers: [], reqChunks: [], linkChunks: [], loading: true, ready: false, error: '' };
  },
  computed: {
    requests() { return merge(this.reqChunks); },
    links() { return merge(this.linkChunks); },
    pendingCount() { return this.requests.filter(r => r.status === 'pending').length; }
  },
  watch: { $route(to) { if (to.path.startsWith(HK_PATH) || to.path.startsWith(CR_PATH)) { this.view = viewOf(to); this.tab = this.tabOf(to); } } },
  async created() {
    const none = this.noProps();
    if (!none) {
      // Live: cleaning requests and tenant links of my properties
      const rq = scoped(collection(db, 'cleaningRequests')), lq = scoped(collection(db, 'cleaningLinks'));
      this.reqChunks = rq.map(() => []); this.linkChunks = lq.map(() => []);
      const onError = what => e => { this.error = e.friendly || friendlyError(e, what); };
      rq.forEach((q, i) => this.live('rq' + i, query(q, limit(1000)), rows => { this.reqChunks[i] = rows; }, { onError: onError('load the cleaning requests') }));
      lq.forEach((q, i) => this.live('lk' + i, query(q, limit(1000)), rows => { this.linkChunks[i] = rows; }, { onError: onError('load the tenant links') }));
    }
    try {
      const [cfg, hks] = await Promise.all([loadHkConfig(), loadHousekeepers()]);
      this.cfg = cfg; this.housekeepers = hks;
      if (!none) await this.loadPlaces();
      this.ready = true;
    } catch (e) { this.error = friendlyError(e, 'load Housekeeping'); }
    this.loading = false;
  },
  methods: {
    tabOf(route) { const tabs = viewOf(route).tabs, t = String(route.params.tab || ''); return tabs.some(x => x.key === t) ? t : tabs[0].key; },
    go(key) { if (key !== this.tab) this.$router.replace(`${this.view.base}/${key}`); },
    noProps() { const m = myProperties(me); return !!m && m.every(id => id === NO_PROPERTY); },
    // Properties and units of my properties, once per visit (as Aircon Service)
    async loadPlaces() {
      let props;
      try {
        const ps = await getScoped(scoped(collection(db, 'properties'), '__id'));
        props = ps.docs.map(d => ({ id: d.id, name: d.data().name || '', code: d.data().code || '', active: d.data().active !== false }));
      } catch (e) {
        if (e.code !== 'permission-denied') throw e;
        const ids = (myProperties(me) || []).filter(id => id && id !== NO_PROPERTY);
        const snaps = await Promise.all(ids.map(id => getDoc(doc(db, 'properties', id)).catch(() => null)));
        props = snaps.filter(s => s?.exists()).map(s => ({ id: s.id, name: s.data().name || '', code: s.data().code || '', active: s.data().active !== false }));
      }
      this.props = props.filter(p => p.name && p.active).sort((a, b) => a.name.localeCompare(b.name));
      const us = await getScoped(scoped(collection(db, 'units')));
      this.units = us.docs.map(d => ({ id: d.id, propertyId: d.data().propertyId, unitCode: d.data().unitCode, active: d.data().active }))
        .filter(u => u.active !== false && u.unitCode).sort((a, b) => a.unitCode.localeCompare(b.unitCode, 'en', { numeric: true }));
    }
  }
};
</script>

<style scoped>
.hk-count { margin-left: 6px; }
/* One line: tabs on the left (they keep their sideways scroll), the tab's buttons on the right, one grey line under both */
.hk-tabrow { display: flex; align-items: center; gap: 12px; margin: -0.25rem 0 1.25rem; box-shadow: inset 0 -1px 0 var(--border); }
.hk-tabrow > .tabs { flex: 1; min-width: 0; margin: 0; }
.hk-tab-tools { flex: none; display: flex; align-items: center; gap: 8px; }
.hk-tab-tools:empty { display: none; }
</style>
