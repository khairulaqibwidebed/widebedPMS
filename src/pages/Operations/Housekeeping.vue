<template>
  <main class="content">
    <div class="loading-bar" v-show="loading"></div>
    <!-- 30 Nov 2026 (Khairul): Housekeeping. Directors, Branch Directors and Operations (lib/cleaning.js canHousekeeping).
         Roster = who is on duty where (planned) next to where they clocked in (attendance). Requests = tenant cleaning
         requests to review and assign (2 Dec 2026: tenants ask on the tenant portal; the old links were removed).
         Points = done cleanings per housekeeper. -->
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
      <button v-for="t in view.tabs.filter(x => !x.gear)" :key="t.key" type="button" role="tab" :class="{ on: page === t.key }" :aria-selected="String(page === t.key)" @click="go(t.key)">
        {{ t.label }}<span class="pill amber hk-count" v-if="t.key === 'requests' && pendingCount">{{ pendingCount }}</span>
      </button>
    </div>
    <!-- The open tab can put its own buttons here (HkRoster: Week/Month and + Add duty) -->
    <div id="hk-tab-tools" class="hk-tab-tools"></div>
    <!-- 2 Dec 2026: Settings is a gear button on the right, not a tab -->
    <button v-for="t in view.tabs.filter(x => x.gear)" :key="t.key" type="button" class="btn hk-gear" :class="{ on: setOpen }" :aria-pressed="String(setOpen)" :title="t.label" @click="go(t.key)">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
      <span>{{ t.label }}</span>
    </button>
    </div>

    <template v-if="ready">
      <HkRoster v-if="page === 'today' || page === 'plan'" :mode="page" :cfg="cfg" :properties="props" :units="units" :housekeepers="housekeepers" :requests="requests" :cap="cap" @cap="setCap" />
      <HkRequests v-else-if="page === 'requests'" :cfg="cfg" :properties="props" :units="units" :housekeepers="housekeepers" :requests="requests" :cap="cap" />
      <HkPoints v-else-if="page === 'points'" :requests="requests" :housekeepers="housekeepers" />
      <!-- 2 Dec 2026: Settings is a popup over the tab you were on (its address /settings still opens it, over Today) -->
      <HkSettings v-if="setOpen" :cfg="cfg" :properties="props" :cap="cap" @saved="c => cfg = c" @cap="setCap" @close="closeSettings" />
    </template>
    <!-- 2 Dec 2026: skeletons in the shape of the open tab while Housekeeping loads -->
    <div class="hk-sk" v-else-if="loading" role="status" aria-label="Loading">
      <div class="hk-sk-bar"><span class="sk" style="width: 260px"></span><span class="sk" style="width: 200px"></span><span class="sk hk-sk-end" style="width: 140px"></span></div>
      <!-- Plan: the calendar it will show (Week = staff by day table, Month = a month grid; same choice as HkRoster, kept on this browser) -->
      <template v-if="page === 'plan'">
        <div class="hk-sk-month" v-if="planView === 'month'">
          <div class="hk-sk-mh" v-for="w in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']" :key="w">{{ w }}</div>
          <div class="hk-sk-md" v-for="c in 35" :key="c">
            <div class="hk-sk-mtop"><span class="sk" style="width: 18px; height: 14px"></span><span class="sk" v-if="c % 3" style="width: 22px; height: 16px; border-radius: 999px"></span></div>
            <div class="hk-sk-faces" v-if="c % 4 !== 0"><span class="sk hk-sk-face" v-for="f in (c % 5) + 2" :key="f"></span></div>
          </div>
        </div>
        <div class="card table-wrap" v-else>
          <table class="table hk-sk-grid">
            <thead><tr><th>Staff</th><th v-for="d in 7" :key="d"><span class="sk" style="width: 70px; height: 12px"></span></th></tr></thead>
            <tbody><tr v-for="r in 6" :key="r">
              <td><span class="sk" :style="{ width: ['120px', '90px', '140px', '100px', '130px', '110px'][r - 1] }"></span></td>
              <td v-for="d in 7" :key="d"><span class="sk hk-sk-cnt"></span><span class="sk" style="width: 80%; margin-top: 8px"></span></td>
            </tr></tbody>
          </table>
        </div>
      </template>
      <!-- Today: numbers, then property cards -->
      <template v-else-if="page === 'today'">
        <div class="hk-sk-kpis"><div class="card hk-sk-kpi" v-for="k in 4" :key="k"><span class="sk" style="width: 50%"></span><span class="sk" style="width: 35%; height: 22px"></span></div></div>
        <div class="hk-sk-cards"><div class="card hk-sk-card" v-for="c in 6" :key="c">
          <span class="sk" style="width: 55%; height: 14px"></span><span class="sk" style="width: 85%"></span><span class="sk" style="width: 70%"></span>
        </div></div>
      </template>
      <!-- Requests and Points: a table -->
      <div class="card table-wrap" v-else>
        <table class="table"><tbody><SkeletonRows table :rows="6" :cols="page === 'points' ? 4 : 6" /></tbody></table>
      </div>
    </div>
  </main>
</template>

<script>
// Operations > Housekeeping (30 Nov 2026, Khairul). Data and rules: lib/cleaning.js (rules Draft 1.36).
// One address per tab: /Operations/housekeeping/<today|plan|requests|points|settings>.
// 2 Dec 2026: Requests moved back in as a tab (the separate Cleaning Requests page is gone; its address redirects here).
// The requests are live (use-live), one listener per 30 properties (scoped()), at most 1000 each.
// 2 Dec 2026: cap = hkCapacity per property (sessions per property), read once per visit; the tabs that change it send it back (@cap).
import { collection, doc, getDoc, query, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import { scoped, getScoped, myProperties, NO_PROPERTY } from '@/lib/property-scope.js';
import { liveMixin } from '@/lib/use-live.js';
import { friendlyError } from '@/lib/finance-data.js';
import { loadHkConfig, loadHousekeepers, loadCapacity, HK_PATH } from '@/lib/cleaning.js';
import HkRoster from './housekeeping/HkRoster.vue';
import HkRequests from './housekeeping/HkRequests.vue';
import HkPoints from './housekeeping/HkPoints.vue';
import HkSettings from './housekeeping/HkSettings.vue';

const me = useSession();
const VIEWS = {
  hk: { base: HK_PATH, title: 'Housekeeping', sub: 'Who is on duty where, cleaning requests, points and settings.',
    tabs: [{ key: 'plan', label: 'Plan' }, { key: 'today', label: 'Today' }, { key: 'requests', label: 'Requests' }, { key: 'points', label: 'Points' },
      { key: 'settings', label: 'Settings', gear: true }] }
};
const viewOf = () => VIEWS.hk;
const merge = chunks => { const seen = new Set(), out = []; for (const list of chunks) for (const r of list || []) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } return out; };

export default {
  mixins: [liveMixin],
  components: { HkRoster, HkRequests, HkPoints, HkSettings },
  data() {
    const tab = this.tabOf(this.$route);
    return { view: viewOf(this.$route), tab, lastTab: tab === 'settings' ? 'today' : tab, settingsOpen: tab === 'settings', planView: (() => { try { return localStorage.getItem('hkRosterView') === 'month' ? 'month' : 'week'; } catch { return 'week'; } })(), cfg: null, props: [], units: [], housekeepers: [], reqChunks: [], cap: {}, loading: true, ready: false, error: '' };
  },
  computed: {
    requests() { return merge(this.reqChunks); },
    // The tab shown under the Settings popup
    // 2 Dec 2026: Settings opens without changing the address. AppShell rebuilds the page on every address change
    // (RouterView :key = fullPath), which reloaded all of Housekeeping. /settings typed in still opens it (over Today).
    setOpen() { return this.settingsOpen; },
    page() { return this.tab === 'settings' ? this.lastTab : this.tab; },
    pendingCount() { return this.requests.filter(r => r.status === 'pending').length; }
  },
  watch: { $route(to) { if (to.path.startsWith(HK_PATH)) { this.view = viewOf(to); this.tab = this.tabOf(to); if (this.tab !== 'settings') this.lastTab = this.tab; } } },
  async created() {
    const none = this.noProps();
    if (!none) {
      // Live: cleaning requests of my properties
      const rq = scoped(collection(db, 'cleaningRequests'));
      this.reqChunks = rq.map(() => []);
      const onError = what => e => { this.error = e.friendly || friendlyError(e, what); };
      rq.forEach((q, i) => this.live('rq' + i, query(q, limit(1000)), rows => { this.reqChunks[i] = rows; }, { onError: onError('load the cleaning requests') }));
    }
    try {
      const [cfg, hks] = await Promise.all([loadHkConfig(), loadHousekeepers()]);
      this.cfg = cfg; this.housekeepers = hks;
      if (!none) {
        await this.loadPlaces();
        this.cap = await loadCapacity(this.props.map(p => p.id)).catch(e => { this.error = friendlyError(e, 'load the cleaning session limits'); return {}; });
      }
      this.ready = true;
    } catch (e) { this.error = friendlyError(e, 'load Housekeeping'); }
    this.loading = false;
  },
  methods: {
    tabOf(route) { const tabs = viewOf(route).tabs, t = String(route.params.tab || ''); return tabs.some(x => x.key === t) ? t : tabs[0].key; },
    closeSettings() { this.settingsOpen = false; if (this.tab === 'settings') this.$router.replace(`${this.view.base}/${this.lastTab}`); },
    setCap(pid, data) { this.cap = { ...this.cap, [pid]: data }; },
    go(key) { if (key === 'settings') { this.settingsOpen = true; return; } if (key !== this.tab) this.$router.replace(`${this.view.base}/${key}`); },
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
/* Loading skeletons (2 Dec 2026) */
.hk-sk .sk { height: 10px; }
.hk-sk-bar { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; }
.hk-sk-bar .sk { height: 2.25rem; border-radius: 10px; max-width: 30%; }
.hk-sk-end { margin-left: auto; }
/* Plan, Month: same grid as the real calendar */
.hk-sk-month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 10px; background: var(--surface); overflow: hidden; }
.hk-sk-mh { background: var(--head); padding: 8px 10px; font-size: 13px; font-weight: 600; color: var(--text-2); border-bottom: 1px solid var(--border); }
.hk-sk-md { min-height: 120px; padding: 10px 12px; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); display: grid; gap: 10px; align-content: start; }
.hk-sk-md:nth-child(7n) { border-right: 0; }
.hk-sk-mtop { display: flex; justify-content: space-between; align-items: center; }
.hk-sk-faces { display: flex; flex-wrap: wrap; gap: 4px; }
.hk-sk .hk-sk-face { width: 24px; height: 24px; border-radius: 50%; }
/* Plan, Week: staff by day table */
.hk-sk-grid td, .hk-sk-grid th { vertical-align: top; }
.hk-sk .hk-sk-cnt { width: 26px; height: 26px; border-radius: 8px; }
.hk-sk-card, .hk-sk-kpi { display: grid; gap: 10px; align-content: start; padding: 14px; }
.hk-sk-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.hk-sk-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.hk-sk-card { min-height: 120px; }
@media (max-width: 800px) { .hk-sk-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.hk-count { margin-left: 6px; }
/* One line: tabs on the left (they keep their sideways scroll), the tab's buttons on the right, one grey line under both */
.hk-tabrow { display: flex; align-items: center; gap: 12px; margin: -0.25rem 0 1.25rem; box-shadow: inset 0 -1px 0 var(--border); }
.hk-tabrow > .tabs { flex: 1; min-width: 0; margin: 0; }
.hk-tab-tools { flex: none; display: flex; align-items: center; gap: 8px; }
.hk-tab-tools:empty { display: none; }
.hk-gear { flex: none; display: inline-flex; align-items: center; gap: 6px; }
.hk-gear.on { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
/* 4 Dec 2026: phones and narrow windows. The tabs, Week/Month, + Add duty and Settings don't fit on one line (the tabs were
   squeezed to nothing and Settings ran off the screen). Now: the tabs on their own full line (still swipeable), then the tab's
   buttons on a second line with Settings as just the gear on the right. */
@media (max-width: 860px) {
  .hk-tabrow { flex-wrap: wrap; row-gap: 10px; box-shadow: none; }
  .hk-tabrow > .tabs { flex: 1 0 100%; }
  .hk-tab-tools { flex: 1 1 auto; min-width: 0; flex-wrap: wrap; }
  .hk-gear { margin-left: auto; padding: 0; width: 2.75rem; }
  .hk-gear span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
}
</style>
