<template>
  <div class="modal-back" @click.self="close()" v-esc="() => close()">
    <div class="modal" role="dialog" aria-label="Set locations" style="max-width:760px;width:calc(100% - 32px)">
      <h2>{{ only ? `Location of ${only.name}` : 'Set locations' }}</h2>
      <p class="help" style="margin:0 0 12px">Press Suggest, or paste the numbers or link from Google Maps. Always open Check on map before saving. Each one is saved in the audit log.</p>
      <div class="sl-top" v-if="!only">
        <input class="input" type="search" v-model="q" placeholder="Search property..." aria-label="Search property">
        <label><input type="checkbox" v-model="missing"> Only without a location</label>
      </div>
      <div class="notice error" v-if="error">{{ error }}</div>
      <div class="sl-list">
        <div class="sl-row" v-for="p in list" :key="p.id">
          <div class="sl-head"><div><b>{{ p.name }}</b><div class="help">{{ [p.info?.address, p.info?.city, stateOf(p)].filter(Boolean).join(', ') || 'No address' }}</div></div>
            <span class="pill" :class="saved[p.id] || validSpot(p.location) ? 'green' : 'grey'">{{ saved[p.id] ? 'Saved' : validSpot(p.location) ? 'Has a location' : 'No location' }}</span></div>
          <div class="sl-edit">
            <input class="input" v-model="f(p).text" :placeholder="validSpot(p.location) ? `${p.location.lat}, ${p.location.lng}` : '3.156812, 101.722188'" :aria-label="`Spot of ${p.name}`" @input="f(p).source = 'manual'; f(p).hits = []">
            <button type="button" class="btn" :disabled="!!busy" @click="suggest(p)">{{ busy === 's:' + p.id ? 'Looking…' : 'Suggest' }}</button>
            <button type="button" class="btn btn-primary" :disabled="!!busy || !spot(p)" @click="save(p)">{{ busy === p.id ? 'Saving…' : 'Save' }}</button>
          </div>
          <div class="sl-hits" v-if="f(p).hits.length"><button type="button" v-for="(h, i) in f(p).hits" :key="i" @click="use(p, h)"><b>{{ h.name }}</b> {{ h.address }}</button></div>
          <div class="sl-msg" v-if="f(p).msg">{{ f(p).msg }}</div>
          <div class="sl-msg" v-else-if="f(p).text.trim() && !spot(p)">This is not a usable spot. Put latitude first, e.g. 3.15, 101.72. Short links (maps.app.goo.gl) have no numbers: open the link, then copy the numbers.</div>
          <div class="sl-foot" v-if="spot(p)">
            <a class="link" :href="`https://www.google.com/maps?q=${spot(p).lat},${spot(p).lng}`" target="_blank" rel="noopener">Check on map</a>
            <label><input type="checkbox" v-model="f(p).approx"> Approximate (area only)</label>
            <span class="sl-msg" v-if="!inMalaysia(spot(p))">This is outside Malaysia. Check that the two numbers are not swapped.</span>
          </div>
        </div>
        <p class="muted" v-if="!list.length">{{ q.trim() ? 'No property matches the search.' : 'Every property has a location.' }}</p>
      </div>
      <div class="modal-foot"><span class="help sl-credit">Suggestions © OpenStreetMap contributors</span><button class="btn btn-primary" type="button" :disabled="!!busy" @click="close()">Done</button></div>
    </div>
  </div>
</template>

<script>
// Set the map location of one property (only) or many. A person checks and saves each one; nothing is saved by itself.
import { parseLatLng } from '@/pages/HR/attendance.js';   // the same "Paste the spot" reading as Attendance settings
import { useSession } from '@/stores/session.js';
import { stateOf } from '@/lib/states.js';
import { friendlyError } from '@/lib/finance-data.js';
import { setPropertyLocation, forgetProperties } from '@/lib/portfolio-data.js';
import { suggestSpots } from '@/lib/property-map.js';
import { validSpot, inMalaysia } from '@/lib/geo.js';

export default {
  props: { properties: { type: Array, required: true }, only: { type: Object, default: null } },
  emits: ['close', 'saved'],
  data() {
    const start = this.only ? [this.only] : this.properties;
    return { q: '', missing: !this.only && start.some(p => !validSpot(p.location)), busy: '', error: '', saved: {},
      forms: Object.fromEntries(start.map(p => [p.id, { text: '', source: 'manual', approx: !!p.location?.approx, hits: [], msg: '' }])) };
  },
  computed: {
    list() {
      const s = this.q.trim().toLowerCase(), all = this.only ? [this.only] : this.properties.filter(p => this.forms[p.id]);
      // A row just saved stays on screen as "Saved"
      return all.filter(p => (!s || p.name.toLowerCase().includes(s)) && (!this.missing || !validSpot(p.location) || this.saved[p.id]));
    }
  },
  methods: {
    stateOf, validSpot, inMalaysia,
    f(p) { return this.forms[p.id]; },
    spot(p) { const at = parseLatLng(this.f(p).text); return validSpot(at) ? at : null; },
    close() { if (!this.busy) this.$emit('close'); },
    use(p, h) { const f = this.f(p); f.text = `${h.lat}, ${h.lng}`; f.source = 'osm'; f.msg = ''; },
    async suggest(p) {
      const f = this.f(p); this.busy = 's:' + p.id; f.msg = ''; f.hits = [];
      try { f.hits = await suggestSpots(p); if (!f.hits.length) f.msg = 'No suggestion found. Find it on Google Maps and paste the numbers or link.'; }
      catch (e) { f.msg = e.message; }
      this.busy = '';
    },
    async save(p) {
      const f = this.f(p), at = this.spot(p);
      if (!at || this.busy) return;
      this.busy = p.id; this.error = '';
      try {
        const location = await setPropertyLocation(useSession(), p, { ...at, approx: f.approx, source: f.source });
        await forgetProperties();
        this.saved = { ...this.saved, [p.id]: true }; f.text = ''; f.hits = []; f.msg = '';
        this.$emit('saved', p.id, location);
      } catch (e) { this.error = friendlyError(e, `save the location of ${p.name}`); }
      this.busy = '';
    }
  }
};
</script>

<style scoped>
.sl-top { display: flex; gap: 1rem; align-items: center; margin-bottom: .75rem; flex-wrap: wrap; } .sl-top .input { flex: 1; min-width: 12rem; }
.sl-top label, .sl-foot label { display: flex; gap: .375rem; align-items: center; font-size: .875rem; }
.sl-list { max-height: 55vh; overflow: auto; }
.sl-row { padding: .875rem .25rem; border-top: 1px solid var(--line); }
.sl-head { display: flex; justify-content: space-between; align-items: flex-start; gap: .75rem; margin-bottom: .5rem; } .sl-head .pill { white-space: nowrap; }
.sl-edit { display: flex; gap: .5rem; flex-wrap: wrap; } .sl-edit .input { flex: 1; min-width: 12rem; }
.sl-hits { display: grid; gap: .25rem; margin-top: .5rem; } .sl-hits button { text-align: left; border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: .5rem; padding: .5rem .625rem; font-size: .8125rem; } .sl-hits button:hover { border-color: var(--accent); }
.sl-msg { font-size: .8125rem; color: var(--amber); margin-top: .375rem; } .sl-foot { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; margin-top: .5rem; } .sl-foot .sl-msg { margin: 0; }
.sl-credit { margin-right: auto; align-self: center; }
</style>
