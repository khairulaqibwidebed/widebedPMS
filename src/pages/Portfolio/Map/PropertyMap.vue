<template>
  <div class="pm-wrap" :style="{ '--top': top + 'px' }">
    <section class="card pm">
      <div class="pm-panel">
        <div class="pm-tools">
          <div class="pm-search">
            <svg class="pm-lens" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input class="input" type="text" v-model="q" :placeholder="stops.length ? 'Add another stop' : 'Search a place or property'" :aria-label="stops.length ? 'Add another stop' : 'Search a place or property'" autocomplete="off"
              role="combobox" :aria-expanded="open" aria-controls="pmDrop" @input="onType()" @focus="q.trim() && (open = true)" @keydown="onKey">
            <button type="button" class="pm-x" v-if="q" @click="resetSearch()" aria-label="Clear search">×</button>
            <Transition name="pm-pop">
              <div class="pm-drop" id="pmDrop" v-if="open">
                <template v-for="(o, i) in options" :key="i">
                  <h3 v-if="o.head">{{ o.head }}</h3>
                  <button type="button" :class="{ act: act === i }" @click="choose(i)"><b>{{ o.name }}</b><small>{{ o.note }}</small></button>
                </template>
                <p v-if="placeMsg && !places.length">{{ placeMsg }}</p>
              </div>
            </Transition>
          </div>
        </div>

        <div class="pm-scroll">
          <Transition name="pm-fold">
            <MapStops v-if="stops.length" :stops="stops" :active-id="activeId" :trip="trip" :state="tripState" :message="tripMsg" :rail="spots?.rail || []"
              @select="select" @move="move" @remove="remove" @clear="clearStops()" @retry="plan()" @whole="whole()" />
          </Transition>

          <div class="pm-around" v-if="active">
            <h2>{{ `Around ${active.name}` }}</h2>
            <div class="seg slide" role="radiogroup" aria-label="Show"><button type="button" role="radio" v-for="t in TABS" :key="t.key" :aria-checked="tab === t.key" :class="{ on: tab === t.key }" @click="tab = t.key">{{ t.label }}</button></div>
            <div class="seg slide light" role="radiogroup" aria-label="Distance"><button type="button" role="radio" v-for="r in RADII" :key="r" :aria-checked="radius === r" :class="{ on: radius === r }" @click="radius = r">{{ `${r} km` }}</button></div>
          </div>

          <Transition name="pm-tab" mode="out-in">
            <div key="props" v-if="!active || tab === 'props'">
              <div class="notice error pm-err" v-if="error"><b>Your properties could not load.</b> Search, stations and facilities still work.<small>{{ error }}</small><button type="button" class="link" @click="load(true)">Try again</button></div>
              <div class="pm-count" v-else><span aria-live="polite">{{ countText }}</span><label><input type="checkbox" v-model="vacantOnly"> Vacant only</label></div>
              <SkeletonRows v-if="loading && !rows.length" />
              <TransitionGroup tag="div" name="pm-rows" class="pm-list">
                <button type="button" class="pm-row" v-for="(p, i) in shown" :key="p.id" :class="{ on: sel?.id === p.id }" @click="show({ kind: 'prop', id: p.id }, true)">
                  <span class="pm-num" :class="{ v: p.vacant }">{{ active ? i + 1 : '' }}</span>
                  <span class="pm-name"><b>{{ p.name }}</b><small>{{ p.location ? p.area : `${p.area} · no location yet` }}</small><small class="pm-drive" v-if="active && driveOf(p.location)">{{ `${driveText(driveOf(p.location))} drive` }}</small></span>
                  <span class="pm-r"><b>{{ active ? kmText(p.km) : units(p) }}</b><small :class="{ v: p.vacant }">{{ vacancy(p) }}</small></span>
                </button>
              </TransitionGroup>
            </div>

            <div key="around" v-else>
              <div class="notice error pm-err" v-if="spotsError">{{ spotsError }} <button type="button" class="link" @click="loadSpots()">Try again</button></div>
              <SkeletonRows v-else-if="!spots" />
              <p class="pm-count" v-else-if="!groups.length">Pick what to show with the buttons on the map.</p>
              <section class="pm-group-list" v-for="g in groups" :key="g.key">
                <h3><span class="pm-ico" :style="{ background: g.color }" v-html="g.icon"></span>{{ g.label }}<em>{{ g.none ? '' : g.rows.length }}</em></h3>
                <p v-if="!g.rows.length || g.none">{{ g.rows.length ? `None within ${radius} km. The closest:` : `None within ${radius} km.` }}</p>
                <button type="button" class="pm-row" v-for="p in more[g.key] ? g.rows : g.rows.slice(0, SHORT)" :key="p.id" :class="{ on: sel?.id === p.id }" @click="show({ kind: 'spot', id: p.id }, true)">
                  <span class="pm-name"><b>{{ p.name }}</b><small v-if="p.lines"><span class="pm-line" v-for="l in p.lines" :key="l.key" :style="{ background: l.color, color: l.ink || '#fff' }">{{ l.code || l.key }}</span></small><small class="pm-drive" v-if="driveOf(p)">{{ `${driveText(driveOf(p))} drive` }}</small></span>
                  <span class="pm-r"><b>{{ kmText(p.km) }}</b><small v-if="p.km <= WALK">{{ `about ${walkMinutes(p.km)} min walk` }}</small></span>
                </button>
                <button type="button" class="link pm-more" v-if="g.rows.length > SHORT" @click="more = { ...more, [g.key]: !more[g.key] }">{{ more[g.key] ? 'Show fewer' : `Show all ${g.rows.length}` }}</button>
              </section>
            </div>
          </Transition>
        </div>
      </div>

      <div class="pm-map" ref="box">
        <div ref="map" class="pm-canvas" :class="[engine, { near: zoom >= 15 }]"></div>
        <Transition name="pm-fade"><div class="pm-off" v-if="mapMsg"><p>{{ mapMsg }}</p><button type="button" class="btn btn-sm" v-if="mapFailed" @click="startMap()">Try again</button></div></Transition>
        <div class="pm-chips" v-if="!mapMsg" role="group" aria-label="Show on the map">
          <button type="button" v-for="c in CATS" :key="c.key" :aria-pressed="!!cats[c.key]" :style="{ '--c': c.color }" @click="cats = { ...cats, [c.key]: !cats[c.key] }"><span class="pm-ico" v-html="c.icon"></span>{{ c.label }}</button>
        </div>
        <div class="pm-legend" v-if="!mapMsg" :class="{ hide: card }"><span><i class="v"></i>Has vacant units</span><span><i></i>Full or no units</span></div>
        <Transition name="pm-card">
          <div class="pm-card" v-if="card" :key="card.key" role="dialog" :aria-label="card.name">
            <button type="button" class="icon-btn" @click="sel = null" aria-label="Close">×</button>
            <b>{{ card.name }}</b>
            <div class="help" v-if="card.note">{{ card.note }}</div>
            <div class="pm-lines" v-if="card.lines"><span class="pm-line" v-for="l in card.lines" :key="l.key" :style="{ background: l.color, color: l.ink || '#fff' }">{{ `${l.name} ${l.code}`.trim() }}</span></div>
            <template v-if="card.prop">
              <p v-if="card.prop.units">{{ `${units(card.prop)}, ` }}<span :class="{ v: card.prop.vacant }">{{ `${card.prop.vacant} vacant today` }}</span></p>
              <p v-else>No units added yet</p>
              <div class="pm-warn" v-if="!card.at">No location yet, so it is not on the map.</div>
              <div class="pm-warn" v-else-if="card.prop.location.approx">Approximate location</div>
              <div class="help" v-if="card.prop.vacant">Confirm dates with Operations before offering a unit.</div>
            </template>
            <p class="pm-from" v-if="active && card.at && !card.stop">{{ fromActive }}</p>
            <div class="pm-acts">
              <button type="button" class="btn btn-primary btn-sm" v-if="card.at && !card.stop" :disabled="stops.length >= MAX" @click="addStop(card)">{{ stops.length >= MAX ? `${MAX} stops at most` : 'Add as stop' }}</button>
              <a class="link" v-if="card.at" :href="googleTrip([card.at])" target="_blank" rel="noopener">Google Maps</a>
              <RouterLink class="link" v-if="card.prop && canOpenProperty(me, card.prop.id)" :to="`/Portfolio/properties?property=${encodeURIComponent(card.prop.id)}`">Open property</RouterLink>
            </div>
          </div>
        </Transition>
      </div>
    </section>
    <p class="pm-credit">Stations, facilities and driving routes © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, routing by <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS</a>. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a></p>
  </div>
</template>

<script>
// The Property Map: every active property, up to 10 stops, and what is around each stop: our properties, stations and
// facilities, with driving distance. Shown on Portfolio > Properties > Map. Unit counts come from api/property-map.js.
import SkeletonRows from '@/components/SkeletonRows.vue';
import MapStops from './MapStops.vue';
import { useSession } from '@/stores/session.js';
import { validSpot, kmText, nearest, groupPins, distanceKm } from '@/lib/geo.js';
import { loadPropertyMap, canOpenProperty, searchPlaces, placeSpot } from '@/lib/property-map.js';
import { openMap } from '@/lib/map-engine.js';
import { CATS, catOf, loadPlaces, around, findPlaces, walkMinutes, lineText } from '@/lib/map-places.js';
import { tripOf, drivesFrom, driveText, googleTrip } from '@/lib/map-routes.js';

const KL = { lat: 3.146, lng: 101.695 }, MAX = 10, SHORT = 4, WALK = 1.5;
let kept = null;   // the stops, kept while the person moves between pages: { who, stops, activeId, radius, tab, cats }

export default {
  components: { SkeletonRows, MapStops },
  props: { local: { type: Array, default: () => [] } },   // properties this page already holds: a location just saved shows at once
  emits: ['counted'],
  data() {
    const me = useSession(), had = kept?.who === me.user?.uid ? kept : {};
    return { me, CATS, MAX, SHORT, WALK, RADII: [1, 2, 5, 10], TABS: [{ key: 'props', label: 'Properties' }, { key: 'around', label: 'Stations, facilities' }],
      rows: [], loading: true, error: '', q: '', open: false, act: -1, places: [], placeMsg: '', vacantOnly: false,
      stops: had.stops || [], activeId: had.activeId || '', radius: had.radius || 2, tab: had.tab || 'props', cats: had.cats || { rail: true, mall: true },
      sel: null, spots: null, spotsError: '', more: {}, trip: null, tripState: '', tripMsg: '', drives: {},
      engine: '', zoom: 12, moved: 0, mapMsg: 'Loading the map…', mapFailed: false, top: 256 };
  },
  created() { this.map = null; this.marks = new Map(); this.off = {}; this.seq = 0; this.planSeq = 0; this.timer = 0; this.driveTimer = 0; this.gone = false; },   // map objects stay out of Vue's data
  async mounted() {
    document.addEventListener('click', this.outside); window.addEventListener('gm-auth-failure', this.refused);
    this.sizer = new ResizeObserver(() => this.measure()); this.sizer.observe(this.$el.parentElement); this.measure();
    this.loadSpots(); if (this.stops.length > 1) this.plan();
    await Promise.all([this.load(), this.startMap()]);
  },
  beforeUnmount() {
    this.gone = true; this.sizer?.disconnect(); clearTimeout(this.timer); clearTimeout(this.driveTimer); document.removeEventListener('click', this.outside); window.removeEventListener('gm-auth-failure', this.refused);
    kept = { who: this.me.user?.uid, stops: this.stops, activeId: this.activeId, radius: this.radius, tab: this.tab, cats: this.cats };
    this.closeMap();
  },
  computed: {
    all() {
      const mine = Object.fromEntries(this.local.map(p => [p.id, p.location]));
      return this.rows.map(p => (validSpot(mine[p.id]) ? { ...p, location: mine[p.id] } : p));
    },
    active() { return this.stops.find(s => s.id === this.activeId) || null; },
    filtered() { return this.all.filter(p => !this.vacantOnly || p.vacant > 0); },
    near() { return this.active ? nearest(this.filtered, this.active, this.radius) : null; },
    shown() { return this.near ? this.near.rows : this.filtered; },
    groups() {
      if (!this.active || !this.spots) return [];
      return CATS.filter(c => this.cats[c.key]).map(c => ({ ...c, ...around(this.spots[c.key].filter(p => p.id !== this.active.from), this.active, this.radius, c.key === 'rail' ? 3 : 0) }));
    },
    // Facilities drawn on the map: around the active stop, or in view when there is no stop yet
    drawn() {
      if (!this.spots) return [];
      if (this.active) return this.groups.flatMap(g => g.rows.slice(0, 40));
      return this.moved && this.map ? CATS.filter(c => this.cats[c.key] && this.zoom >= (c.key === 'rail' ? 12 : 14)).flatMap(c => this.spots[c.key].filter(p => this.map.sees(p)).slice(0, 60)) : [];
    },
    card() {
      const s = this.sel; if (!s) return null;
      if (s.kind === 'prop') { const p = this.all.find(x => x.id === s.id); return p ? { key: 'p' + p.id, prop: p, name: p.name, note: p.area, at: p.location, from: p.id, stop: this.isStop(p.id) } : null; }
      if (s.kind === 'spot') { const p = this.spots?.[s.id.split('-')[0]]?.find(x => x.id === s.id); return p ? { key: p.id, name: p.name, note: p.lines ? 'Station' : catOf(p.cat).one, lines: p.lines, at: { lat: p.lat, lng: p.lng }, from: p.id, stop: this.isStop(p.id) } : null; }
      return { key: `${s.lat},${s.lng}`, name: 'Point on the map', note: `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}`, at: { lat: s.lat, lng: s.lng } };
    },
    fromActive() {
      const km = distanceKm(this.active, this.card.at), d = this.driveOf(this.card.at);
      return `From ${this.active.name}: ${d ? `${driveText(d)} drive` : `${kmText(km)} in a straight line`}${km <= WALK ? `, about ${walkMinutes(km)} min walk` : ''}`;
    },
    // What needs a driving distance now: the first rows of the open list, and the open card
    wanted() {
      if (!this.active) return [];
      const list = this.tab === 'props' ? this.shown.slice(0, 8).map(p => p.location) : this.groups.flatMap(g => g.rows.slice(0, 2));
      return [this.card?.stop ? null : this.card?.at, ...list].filter(validSpot);
    },
    options() {
      const s = this.q.trim().toLowerCase(); if (!s) return [];
      const own = this.all.filter(p => [p.name, p.code, p.area].some(v => v.toLowerCase().includes(s))).slice(0, 4).map(p => ({ prop: p, name: p.name, note: p.location ? p.area : `${p.area} · no location yet` }));
      const known = findPlaces(this.spots, s).map(p => ({ spot: p, name: p.name, note: p.lines ? lineText(p) : catOf(p.cat).one })), other = this.places.map(h => ({ hit: h, name: h.name, note: h.address }));
      if (own[0]) own[0].head = 'Widebed properties'; if (known[0]) known[0].head = 'Stations and facilities'; if (other[0]) other[0].head = 'Other places';
      return [...own, ...known, ...other];
    },
    countText() {
      if (this.loading && !this.rows.length) return 'Loading properties…';
      const n = this.shown.length, props = `${n} ${n === 1 ? 'property' : 'properties'}`, off = this.all.filter(p => !p.location).length;
      if (!this.near) return props + (off ? `, ${off} without a location` : '');
      const left = off ? `. ${off} without a location not included` : '';
      return (!n ? 'No property to show' : this.near.none ? `Nothing within ${this.radius} km. The closest` : `${props} within ${this.radius} km`) + left;
    }
  },
  watch: {
    shown() { this.draw(); }, drawn() { this.draw(); }, sel() { this.draw(); }, stops() { this.draw(); this.plan(); },
    activeId() { this.drives = {}; this.more = {}; this.draw(); this.fit(); }, radius() { this.fit(); },
    wanted() { this.askDrives(); }
  },
  methods: {
    kmText, canOpenProperty, driveText, googleTrip, walkMinutes,
    units: p => `${p.units} ${p.units === 1 ? 'unit' : 'units'}`,
    vacancy: p => (!p.units ? 'No units' : p.vacant ? `${p.vacant} vacant` : 'Full'),
    isStop(from) { return this.stops.some(s => s.from === from); },
    driveOf(at) { return at ? this.drives[`${at.lat},${at.lng}`] || null : null; },
    async load(fresh = false) {
      this.loading = true; this.error = '';
      try { const d = await loadPropertyMap(fresh); this.rows = d.properties; this.$emit('counted', d.countedAt); }
      catch (e) { this.error = e.message; }
      this.loading = false;
    },
    async loadSpots() { this.spotsError = ''; try { this.spots = Object.freeze(await loadPlaces()); } catch (e) { console.error(e); this.spotsError = 'Could not load the stations and facilities.'; } },

    // ---- search: what we already hold at once, other places after a pause in typing ----
    onType() {
      clearTimeout(this.timer); const s = this.q.trim(), mine = ++this.seq;
      this.places = []; this.act = -1; this.open = !!s;
      if (s.length < 3) { this.placeMsg = 'Type at least 3 letters.'; return; }
      this.placeMsg = 'Searching other places…';
      this.timer = setTimeout(async () => {
        try {
          let hits;
          try { hits = await searchPlaces(s, this.engine === 'google'); } catch (e) { if (this.engine !== 'google') throw e; console.warn('Google place search:', e.message); hits = await searchPlaces(s, false); }
          if (mine !== this.seq) return;
          this.places = hits; this.placeMsg = 'No other place found. Try the road or area, or click the map.';
        } catch (e) { console.error(e); if (mine === this.seq) this.placeMsg = 'Place search is not working now. Click the map instead.'; }
      }, 450);
    },
    onKey(e) {
      const n = this.options.length;
      if (e.key === 'Escape') { this.open = false; return; }
      if (!this.open || !n) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.act = e.key === 'ArrowDown' ? (this.act + 1) % n : (this.act <= 0 ? n : this.act) - 1; }
      if (e.key === 'Enter') { e.preventDefault(); this.choose(Math.max(this.act, 0)); }
    },
    async choose(i) {
      const o = this.options[i]; if (!o) return;
      clearTimeout(this.timer); const mine = ++this.seq;
      if (o.prop && !validSpot(o.prop.location)) { this.resetSearch(); this.show({ kind: 'prop', id: o.prop.id }, true); return; }
      if (o.prop) return this.addStop({ name: o.name, note: o.note, at: o.prop.location, from: o.prop.id });
      if (o.spot) return this.addStop({ name: o.name, note: o.note, at: o.spot, from: o.spot.id });
      try { const s = await placeSpot(o.hit); if (mine === this.seq) this.addStop({ name: s.name, note: s.address, at: s }); }
      catch (e) { console.error(e); if (mine === this.seq) { this.places = []; this.placeMsg = 'Could not get this place. Try again.'; this.open = true; } }
    },
    resetSearch() { clearTimeout(this.timer); this.seq++; this.q = ''; this.open = false; this.places = []; this.placeMsg = ''; },
    outside(e) { if (!e.target.closest?.('.pm-search')) this.open = false; },

    // ---- stops ----
    addStop({ name, note, at, from = '' }) {
      this.resetSearch(); this.sel = null;
      const same = this.stops.find(s => (from && s.from === from) || (s.lat === at.lat && s.lng === at.lng));
      if (same) { this.select(same.id); return; }
      if (this.stops.length >= MAX) { this.placeMsg = `${MAX} stops at most. Remove one first.`; this.open = true; return; }
      const id = `s${Date.now()}${this.stops.length}`;
      this.stops = [...this.stops, { id, name, address: note || '', lat: at.lat, lng: at.lng, from }]; this.activeId = id;
    },
    select(id) { this.sel = null; if (id === this.activeId) this.fit(); else this.activeId = id; },
    move(i, by) { const list = [...this.stops], [s] = list.splice(i, 1); list.splice(i + by, 0, s); this.stops = list; },
    remove(id) {
      const i = this.stops.findIndex(s => s.id === id), left = this.stops.filter(s => s.id !== id);
      this.stops = left; if (this.activeId === id) this.activeId = (left[i] || left[i - 1])?.id || '';
    },
    clearStops() { this.stops = []; this.activeId = ''; this.sel = null; },
    async plan() {
      const mine = ++this.planSeq, list = this.stops; this.trip = null; this.tripMsg = ''; this.drawRoute();
      if (list.length < 2) { this.tripState = ''; return; }
      this.tripState = 'loading';
      try { const t = await tripOf(list, () => mine === this.planSeq && !this.gone); if (mine !== this.planSeq || this.gone || !t) return; this.trip = Object.freeze(t); this.tripState = 'done'; this.drawRoute(); }
      catch (e) { console.warn('Trip:', e.message); if (mine === this.planSeq) { this.tripState = 'failed'; this.tripMsg = /stops/.test(e.message) ? e.message : 'Driving distance is not available now.'; } }
    },
    askDrives() {
      clearTimeout(this.driveTimer);
      this.driveTimer = setTimeout(async () => {
        const from = this.active, need = this.wanted.filter(p => !(`${p.lat},${p.lng}` in this.drives)); if (!from || !need.length) return;
        try {
          const got = await drivesFrom(from, need, () => this.activeId === from.id && !this.gone);
          if (got && this.activeId === from.id) this.drives = { ...this.drives, ...Object.fromEntries(need.map((p, i) => [`${p.lat},${p.lng}`, got[i]])) };
        } catch (e) { console.warn('Drives:', e.message); }   // the straight-line distance stays on screen
      }, 500);
    },
    show(s, move) {
      this.sel = s; if (!move) return;
      const at = this.card?.at; if (!at) return;
      this.map?.go(at, 15);
      if (this.$el.clientWidth <= 700) this.$refs.box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });   // phone: the list is below the map
    },

    // ---- the map ----
    measure() { let y = 0; for (let e = this.$el; e; e = e.offsetParent) y += e.offsetTop; if (y) this.top = y; },   // where the map starts on the page: the header above can be one row or two
    closeMap() { this.marks.forEach(m => m.pin.remove()); this.marks.clear(); Object.values(this.off).forEach(f => f?.()); this.off = {}; this.map?.destroy(); this.map = null; },
    refused() { this.closeMap(); this.startMap(true); },   // Google refused the key: carry on with OpenStreetMap
    async startMap(free = false) {
      this.mapMsg = 'Loading the map…'; this.mapFailed = false;
      try {
        const map = await openMap(this.$refs.map, { center: KL, zoom: 12, onClick: at => { this.open = false; this.sel = { kind: 'point', ...at }; }, onMove: () => { if (this.map) { this.zoom = this.map.zoom(); this.moved++; this.draw(); } } }, { free });
        if (this.gone) { map.destroy(); return; }
        this.map = map; this.engine = map.kind; this.zoom = map.zoom(); this.moved++; this.mapMsg = '';
        this.draw(); this.drawRoute(); this.fit();
      } catch (e) { console.error('Property map:', e); this.mapFailed = true; this.mapMsg = 'The map could not load. The list still works.'; }
    },
    // Pins are matched by key and changed in place, so only new ones animate in
    draw() {
      if (!this.map || this.gone) return;
      const want = new Map(), add = (key, at, cls, html, title, z, click) => want.set(key, { at, cls, html, title, z, click });
      const picked = this.sel?.id, stopIds = new Set(this.stops.map(s => s.from).filter(Boolean));
      const one = (p, n, far) => add('p' + p.id, p.location, `pm-pin${p.vacant ? ' v' : ''}${far ? ' far' : ''}${picked === p.id ? ' on' : ''}`, n, `${p.name}: ${this.vacancy(p)}`, picked === p.id ? 900 : far ? 100 : 500 - (Number(n) || 0), () => this.show({ kind: 'prop', id: p.id }));
      for (const p of this.drawn) if (!stopIds.has(p.id)) add(p.id, p, `pm-spot${picked === p.id ? ' on' : ''}`, `<span style="background:${p.lines?.[0]?.color || catOf(p.cat).color};color:${p.lines?.[0]?.ink || '#fff'}">${catOf(p.cat).icon}</span>`, `${p.name}${p.lines ? ` (${lineText(p)})` : ''}`, picked === p.id ? 890 : p.lines ? 60 : 40, () => this.show({ kind: 'spot', id: p.id }));
      const placed = this.filtered.filter(p => validSpot(p.location) && !stopIds.has(p.id));
      if (this.near) {
        const at = new Map(this.near.rows.map((p, i) => [p.id, i + 1]));
        placed.forEach(p => one(p, at.has(p.id) ? String(at.get(p.id)) : '', !at.has(p.id)));
      } else {
        for (const g of groupPins(placed, this.zoom)) {
          if (g.items.length === 1) one(g.items[0], '', false);
          else add('g' + g.items.map(p => p.id).join(), g, 'pm-group', String(g.items.length), `${g.items.length} properties: ${g.items.map(p => p.name).join(', ')}`, 600, () => this.map.fit(g.items.map(p => p.location)));
        }
      }
      this.stops.forEach((s, i) => add('s' + s.id, s, `pm-stop${s.id === this.activeId ? ' on' : ''}`, String.fromCharCode(65 + i), s.name, s.id === this.activeId ? 1100 : 1000, () => this.select(s.id)));
      if (this.sel?.kind === 'point') add('point' + this.card.key, this.sel, 'pm-point', '', 'Point on the map', 950, null);
      for (const [key, m] of this.marks) if (!want.has(key)) { m.pin.remove(); this.marks.delete(key); }
      for (const [key, w] of want) {
        let m = this.marks.get(key);
        if (m && (m.at.lat !== w.at.lat || m.at.lng !== w.at.lng)) { m.pin.remove(); m = null; }
        if (!m) { const el = document.createElement('div'); el.className = w.cls; el.innerHTML = w.html; m = { at: w.at, el, ...w, pin: null }; m.pin = this.map.mark({ at: w.at, el, title: w.title, z: w.z, click: w.click && (() => this.marks.get(key)?.click()) }); this.marks.set(key, m); }
        if (m.cls !== w.cls) m.el.className = w.cls;
        if (m.html !== w.html) m.el.innerHTML = w.html;
        if (m.z !== w.z) m.pin.z(w.z);
        if (m.title !== w.title) m.pin.title(w.title);
        Object.assign(m, { cls: w.cls, html: w.html, z: w.z, title: w.title, click: w.click });
      }
    },
    whole() { if (this.map && this.trip) this.map.fit(this.trip.path); },
    drawRoute() { this.off.route?.(); this.off.route = this.map && this.trip ? this.map.route(this.trip.path) : null; },
    fit() {
      if (!this.map) return;
      this.off.ring?.(); this.off.ring = null;
      const a = this.active; if (!a) return;
      this.off.ring = this.map.ring(a, this.radius);
      const up = this.radius / 111.2, side = up / Math.cos(a.lat * Math.PI / 180);
      const points = [{ lat: a.lat + up, lng: a.lng + side }, { lat: a.lat - up, lng: a.lng - side }];
      if (this.near.none && this.tab === 'props') points.push(...this.near.rows.map(p => p.location));
      this.map.fit(points);
    }
  }
};
</script>

<style scoped>
/* Sized by the space the map really has (the sidebar may be open or closed), not by the window */
.pm-wrap { container-type: inline-size; animation: pm-in var(--slow) var(--ease); }
@keyframes pm-in { from { opacity: 0; translate: 0 .75rem; } }
.pm { padding: 0; margin: 0; display: grid; --panel: 24rem; grid-template-columns: var(--panel) minmax(0, 1fr); height: max(32rem, calc(100dvh - var(--top) - 4.75rem)); overflow: hidden; }
.pm-panel { display: flex; flex-direction: column; min-height: 0; min-width: 0; border-right: 1px solid var(--border); }
.pm b { font-weight: 600; } .pm small { font-size: .8125rem; color: var(--muted); }
.pm .link { border: 0; background: none; padding: 0; color: var(--accent); font-size: .8125rem; font-weight: 500; }

.pm-tools { position: relative; z-index: 3; padding: 1rem; border-bottom: 1px solid var(--border); }
.pm-search { position: relative; } .pm-search .input { width: 100%; height: 2.75rem; padding: 0 2.75rem 0 2.5rem; }
.pm-lens { position: absolute; left: .8125rem; top: .875rem; width: 1rem; height: 1rem; fill: none; stroke: var(--muted); stroke-width: 2.2; stroke-linecap: round; pointer-events: none; }
.pm-x { position: absolute; right: .125rem; top: .125rem; width: 2.5rem; height: 2.5rem; border: 0; background: none; color: var(--muted); font-size: 1.25rem; border-radius: .5rem; }
.pm-drop { position: absolute; left: 0; right: 0; top: calc(100% + .375rem); max-height: min(26rem, 60vh); overflow: auto; background: var(--surface); border: 1px solid var(--border); border-radius: .75rem; padding: .375rem; box-shadow: 0 12px 32px rgba(0, 0, 0, .18); transform-origin: top; }
.pm-drop h3 { margin: .5rem .625rem .25rem; font-size: .75rem; font-weight: 600; color: var(--muted); }
.pm-drop button { display: block; width: 100%; text-align: left; border: 0; background: none; color: var(--text); padding: .5rem .625rem; border-radius: .5rem; transition: background var(--fast); }
.pm-drop button.act { background: var(--hover); } .pm-drop b, .pm-drop small { display: block; overflow-wrap: anywhere; } .pm-drop p { margin: .5rem .625rem; font-size: .8125rem; color: var(--muted); }

.pm-scroll { flex: 1; min-height: 0; overflow: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; }
.pm-scroll > * { width: calc(var(--panel) - 1px); }   /* the scrollbar sits in the side padding, so everything lines up with the search box */
.pm-around { padding: 1rem 1rem .25rem; animation: pm-in var(--slow) var(--ease); } .pm-around h2 { margin: 0 0 .75rem; font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; } .pm-around .seg { margin: 0 0 .5rem; }
.pm-err { margin: 1rem; width: auto; display: block; } .pm-err small { display: block; margin: .375rem 0; color: inherit; overflow-wrap: anywhere; }
.pm-count { display: flex; justify-content: space-between; align-items: center; gap: .75rem; margin: 0; padding: .625rem 1rem; font-size: .8125rem; color: var(--text-2); } .pm-count label { flex: none; display: flex; gap: .375rem; align-items: center; cursor: pointer; } .pm-count input { accent-color: var(--accent); }
.pm-list { position: relative; }
.pm-row { display: flex; gap: .75rem; align-items: center; width: 100%; min-height: 3.5rem; text-align: left; border: 0; border-top: 1px solid var(--line); background: none; color: var(--text); padding: .625rem 1rem; transition: background var(--med) var(--ease); }
.pm-row.on { background: var(--accent-soft); }
.pm-name { flex: 1; min-width: 0; overflow-wrap: anywhere; } .pm-name > b, .pm-name > small, .pm-r > b, .pm-r > small { display: block; }
.pm-drive { color: var(--text-2) !important; font-variant-numeric: tabular-nums; animation: pm-fade var(--slow) var(--ease); } @keyframes pm-fade { from { opacity: 0; } }
.pm-r { flex: none; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pm-num { flex: none; width: .75rem; height: .75rem; border-radius: 50%; background: #6B7280; color: #fff; font-size: .75rem; font-weight: 700; display: grid; place-items: center; transition: width var(--med) var(--ease), height var(--med) var(--ease); }
.pm-num:not(:empty) { width: 1.625rem; height: 1.625rem; } .pm-num.v { background: #17705F; }
.pm small.v, .pm-card .v { color: var(--green); font-weight: 600; }
.pm-group-list { padding-bottom: .5rem; animation: pm-in var(--slow) var(--ease); } .pm-group-list h3 { display: flex; align-items: center; gap: .625rem; margin: 0; padding: .75rem 1rem .5rem; font-size: .875rem; font-weight: 600; } .pm-group-list em { font-style: normal; font-weight: 500; color: var(--muted); }
.pm-group-list p { margin: 0; padding: 0 1rem .625rem; font-size: .8125rem; color: var(--muted); } .pm-more { margin: .375rem 1rem .5rem; min-height: 2rem; }
.pm-ico { flex: none; width: 1.5rem; height: 1.5rem; border-radius: .4375rem; color: #fff; display: grid; place-items: center; } .pm-ico :deep(svg) { width: .875rem; height: .875rem; }
.pm-line { display: inline-block; margin: .1875rem .25rem 0 0; padding: .0625rem .4375rem; border-radius: .3125rem; font-size: .75rem; font-weight: 600; line-height: 1.4; }

.pm-map { position: relative; min-width: 0; overflow: hidden; } .pm-canvas { position: absolute; inset: 0; isolation: isolate; background: var(--chip); font-family: inherit; }
.pm-off { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1.5rem; background: var(--chip); color: var(--text-2); }
.pm-chips { position: absolute; z-index: 1; top: .75rem; left: .75rem; right: 3.75rem; display: flex; gap: .5rem; flex-wrap: wrap; pointer-events: none; }
.pm-chips button { pointer-events: auto; display: inline-flex; align-items: center; gap: .4375rem; height: 2.25rem; padding: 0 .75rem 0 .4375rem; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--text-2); font-size: .8125rem; font-weight: 500; white-space: nowrap; box-shadow: 0 2px 8px rgba(0, 0, 0, .12); transition: background var(--med) var(--ease), color var(--med) var(--ease), border-color var(--med) var(--ease), scale var(--fast) var(--ease); }
.pm-chips .pm-ico { border-radius: 50%; background: var(--chip); color: var(--text-2); transition: background var(--med) var(--ease), color var(--med) var(--ease); }
.pm-chips button[aria-pressed='true'] { border-color: var(--c); color: var(--text); font-weight: 600; } .pm-chips button[aria-pressed='true'] .pm-ico { background: var(--c); color: #fff; } .pm-chips button:active { scale: .96; }
.pm-legend { position: absolute; left: .75rem; bottom: .75rem; display: flex; gap: .875rem; padding: .4375rem .75rem; font-size: .8125rem; background: var(--surface); border: 1px solid var(--border); border-radius: .5625rem; pointer-events: none; transition: opacity var(--med) var(--ease); } .pm-legend.hide { opacity: 0; }
.pm-legend span { display: flex; gap: .375rem; align-items: center; } .pm-legend i { width: .6875rem; height: .6875rem; border-radius: 50%; background: #6B7280; } .pm-legend i.v { background: #17705F; }
.pm-card { position: absolute; z-index: 2; left: .75rem; bottom: .75rem; width: min(21rem, calc(100% - 1.5rem)); padding: 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: .875rem; box-shadow: 0 10px 28px rgba(0, 0, 0, .2); }
.pm-card > b { display: block; padding-right: 2.25rem; font-size: 1rem; overflow-wrap: anywhere; } .pm-card p { margin: .5rem 0; } .pm-card .icon-btn { position: absolute; top: .5rem; right: .5rem; } .pm-card .pm-from { font-size: .8125rem; color: var(--text-2); }
.pm-lines { margin-top: .25rem; } .pm-warn { color: var(--amber); font-size: .8125rem; margin-bottom: .25rem; } .pm-acts { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; margin-top: .75rem; }
.pm-credit { margin: .5rem .25rem 0; font-size: .75rem; color: var(--muted); } .pm-credit a { text-decoration: underline; }
@media (hover: hover) { .pm-row:not(.on):hover, .pm-drop button:hover { background: var(--hover); } .pm-chips button:hover { border-color: var(--c); } .pm .link:hover { text-decoration: underline; } }

/* Motion */
.pm-pop-enter-active, .pm-pop-leave-active { transition: opacity var(--med) var(--ease), scale var(--med) var(--ease); } .pm-pop-enter-from, .pm-pop-leave-to { opacity: 0; scale: 1 .96; }
.pm-card-enter-active, .pm-card-leave-active { transition: opacity var(--slow) var(--ease), translate var(--slow) var(--ease); } .pm-card-enter-from, .pm-card-leave-to { opacity: 0; translate: 0 1rem; }
.pm-fade-leave-active { transition: opacity .4s; } .pm-fade-leave-to { opacity: 0; }
.pm-tab-enter-active, .pm-tab-leave-active { transition: opacity var(--fast) var(--ease), translate var(--fast) var(--ease); } .pm-tab-enter-from { opacity: 0; translate: .75rem 0; } .pm-tab-leave-to { opacity: 0; translate: -.75rem 0; }
.pm-fold-enter-active, .pm-fold-leave-active { transition: opacity var(--slow) var(--ease), translate var(--slow) var(--ease); } .pm-fold-enter-from, .pm-fold-leave-to { opacity: 0; translate: 0 -.5rem; }
.pm-rows-enter-active, .pm-rows-leave-active, .pm-rows-move { transition: opacity var(--slow) var(--ease), transform var(--slow) var(--ease), background var(--med) var(--ease); } .pm-rows-enter-from, .pm-rows-leave-to { opacity: 0; } .pm-rows-leave-active { position: absolute; }

/* Pins are made by the script, so they need :deep */
.pm-canvas :deep(.pm-mk) { background: none; border: 0; } .pm-canvas :deep(.pm-mk.google) { translate: 0 50%; }
.pm-canvas.free :deep(.pm-mk > div) { position: absolute; transform: translate(-50%, -50%); }
.pm-canvas :deep(.pm-mk > div) { display: grid; place-items: center; border-radius: 50%; color: #fff; font: 700 .75rem Inter, sans-serif; box-shadow: 0 2px 6px rgba(0, 0, 0, .35); animation: pm-pin-in .32s cubic-bezier(.2, 1.2, .4, 1) backwards; transition: background var(--med) var(--ease), opacity var(--med) var(--ease), scale var(--med) var(--ease); }
@keyframes pm-pin-in { from { scale: 0; opacity: 0; } }
.pm-canvas :deep(.pm-mk > .pm-pin) { width: 1.625rem; height: 1.625rem; border: 2px solid #fff; background: #6B7280; } .pm-canvas :deep(.pm-mk > .pm-pin.v) { background: #17705F; } .pm-canvas :deep(.pm-mk > .pm-pin.far) { opacity: .5; } .pm-canvas :deep(.pm-mk > .pm-pin.on) { background: var(--accent); scale: 1.25; }
.pm-canvas :deep(.pm-mk > .pm-group) { width: 2.375rem; height: 2.375rem; border: 3px solid #fff; background: #17705F; font-size: .875rem; }
.pm-canvas :deep(.pm-mk > .pm-stop) { width: 2rem; height: 2rem; border: 3px solid #fff; background: #1B2330; font-size: .875rem; } .pm-canvas :deep(.pm-mk > .pm-stop.on) { background: #2563A8; scale: 1.2; }
.pm-canvas :deep(.pm-mk > .pm-point) { width: 1.125rem; height: 1.125rem; border: 3px solid #fff; background: var(--accent); }
.pm-canvas :deep(.pm-mk > .pm-spot) { width: 1.25rem; height: 1.25rem; border-radius: .375rem; box-shadow: none; } .pm-canvas :deep(.pm-spot span) { width: 100%; height: 100%; display: grid; place-items: center; border-radius: inherit; border: 1.5px solid #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, .35); } .pm-canvas :deep(.pm-spot svg) { width: .75rem; height: .75rem; }
.pm-canvas.near :deep(.pm-mk > .pm-spot) { width: 1.625rem; height: 1.625rem; } .pm-canvas.near :deep(.pm-spot svg) { width: 1rem; height: 1rem; } .pm-canvas :deep(.pm-mk > .pm-spot.on) { scale: 1.4; }
@media (hover: hover) { .pm-canvas :deep(.pm-mk.leaflet-interactive:hover > div) { scale: 1.2; } }
.pm-canvas :deep(.pm-way) { stroke-dasharray: 1; animation: pm-draw .9s var(--ease); } @keyframes pm-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.pm-canvas :deep(.pm-ring) { animation: pm-fade .5s var(--ease); }
.pm-canvas :deep(.leaflet-tile-pane) { filter: saturate(.6) brightness(1.04); } :root[data-mode='dark'] .pm-canvas :deep(.leaflet-tile-pane) { filter: invert(1) hue-rotate(180deg) saturate(.45) brightness(.9) contrast(.9); }
.pm-canvas :deep(.leaflet-bar) { border: 1px solid var(--border); border-radius: .625rem; overflow: hidden; box-shadow: 0 2px 8px rgba(0, 0, 0, .12); } .pm-canvas :deep(.leaflet-bar a) { width: 2.25rem; height: 2.25rem; line-height: 2.25rem; background: var(--surface); color: var(--text); border-color: var(--border); }
.pm-canvas :deep(.leaflet-control-attribution) { font-size: .6875rem; background: color-mix(in srgb, var(--surface) 85%, transparent); color: var(--text-2); } .pm-canvas :deep(.leaflet-control-attribution a) { color: inherit; }

/* Half screen: a slimmer panel; the map buttons wrap into neat rows */
@container (max-width: 1020px) { .pm { --panel: 20rem; } .pm-chips { gap: .375rem; } }
/* Phone: search, map, then the stops and lists, all in the page's own scroll */
@container (max-width: 700px) {
  .pm { display: flex; flex-direction: column; height: auto; overflow: visible; } .pm-panel { display: contents; }
  .pm-tools { order: 1; } .pm-map { order: 2; height: min(26rem, 52vh); border-bottom: 1px solid var(--border); } .pm-scroll { order: 3; overflow: visible; } .pm-scroll > * { width: 100%; }
  .pm-chips { top: .5rem; left: 0; right: 0; padding: 0 .5rem .5rem; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; pointer-events: auto; } .pm-chips button { flex: none; }
  .pm-canvas.google ~ .pm-chips { right: 3.25rem; } .pm-canvas :deep(.leaflet-top.leaflet-right) { top: auto; bottom: 1.625rem; }   /* zoom moves down, out of the buttons' way */
  .pm-card { left: .5rem; bottom: 1.625rem; width: calc(100% - 1rem); padding: .875rem; } .pm-legend { left: .5rem; bottom: 1.625rem; }
}
@media (pointer: coarse) { .pm-chips button { height: 2.5rem; } .pm .link { min-height: 2.5rem; display: inline-flex; align-items: center; } }
</style>
