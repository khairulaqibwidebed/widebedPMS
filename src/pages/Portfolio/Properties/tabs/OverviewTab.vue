<template>
  <div>
    <section class="kpis">
      <button type="button" class="card kpi kpi-link" @click="$emit('units', 'all')"><div class="label">Units</div><div class="value">{{ units.length }}</div><div class="hint">{{ acc.viewOnly ? typeText(units) || 'None yet' : mixText(units) || 'None yet' }}</div></button>
      <button type="button" class="card kpi kpi-link" v-if="acc.viewOnly" @click="$emit('tab', 'owners')"><div class="label">Owners</div><div class="value">{{ new Set(units.map(x => x.ownerId).filter(Boolean)).size }}</div><div class="hint">Linked to these units</div></button>
      <template v-else>
        <button type="button" class="card kpi kpi-link" @click="$emit('units', 'fixed')"><div class="label">Fixed rent a month</div><div class="value small">{{ `RM ${amt(fixedTotal)}` }}</div><div class="hint">{{ `${units.filter(x => isFixedTerms(x.terms)).length} fixed-rent units` }}</div></button>
        <RouterLink class="card kpi kpi-link" v-if="acc.figures" :to="`/Finance/month-end?property=${property.id}&month=${asOf}`" title="Open Month-end payout"><div class="label">{{ `${monthOnly(asOf)} statements` }}</div><div class="value small">{{ done ? 'Completed' : 'Open' }}</div><div class="hint">Month-end payout</div></RouterLink>
        <button type="button" class="card kpi kpi-link" @click="$emit('units', 'none')"><div class="label">Needs attention</div><div class="value" :class="{ alert: units.filter(x => !x.terms).length }">{{ units.filter(x => !x.terms).length }}</div><div class="hint">Units not set up</div></button>
      </template>
    </section>
    <section class="card">
      <!-- 20 Nov 2026 (Khairul): one place to edit: the Edit property button at the top of the page -->
      <div class="card-head"><h2>Property details</h2></div>
      <div class="info-grid">
        <div>
          <div class="kv"><span>Property name</span><span>{{ property.name }}</span></div>
          <div class="kv"><span>Short code</span><span>{{ property.code || '—' }}</span></div>
          <div class="kv"><span>Address</span><span>{{ info.address || '—' }}</span></div>
          <div class="kv"><span>City · State</span><span>{{ [info.city, info.state].filter(Boolean).join(' · ') || '—' }}</span></div>
          <!-- 24 Dec 2026: the spot on the Property Map -->
          <div class="kv"><span>Map location</span><span>
            <a class="ext-link" v-if="hasSpot" :href="`https://www.google.com/maps?q=${property.location.lat},${property.location.lng}`" target="_blank" rel="noopener">{{ property.location.approx ? 'Approximate ↗' : 'Open map ↗' }}</a><template v-else>Not set</template>
            <button type="button" class="link uf-btn" v-if="canSetSpot" @click="spotOpen = true">{{ hasSpot ? 'Change' : 'Set location' }}</button></span></div>
          <p class="help" v-if="spotOld">Address changed since the location was set. Check the location.</p>
        </div>
        <div>
          <div class="kv"><span>eZee account number</span><span>{{ info.ezeeAccount || '—' }}</span></div>
          <div class="kv"><span>Name in the eZee report</span><span>{{ info.ezeeName || '—' }}</span></div>
          <!-- 17 Nov 2026: the property's folder in its state's Drive folder (Settings > States). Read-only. -->
          <div class="kv"><span>Google Drive folder</span><span><a class="ext-link" v-if="driveLink" :href="driveLink" target="_blank" rel="noopener">Open folder ↗</a><template v-else>{{ driveMsg }}</template></span></div>
          <!-- 17 Nov 2026: where this property's unit folders are (issue photos go to <units folder>/<unit>/Maintenance).
               Usually <property>/Owner; a property can have its own (e.g. D Majestic: Profit Sharing). Directors and Operations change it. -->
          <div class="kv"><span>Units folder</span><span>
            <a class="ext-link" v-if="own" :href="own.link" target="_blank" rel="noopener">{{ `${own.folderName || 'Open folder'} ↗` }}</a>
            <template v-else>Owner (usual)</template>
            <button type="button" class="link uf-btn" v-if="canSetUnits && !unitsEdit" @click="openUnits()">Change</button>
          </span></div>
          <div class="uf-edit" v-if="unitsEdit">
            <input class="input" v-model.trim="unitsPaste" placeholder="Paste the Google Drive folder link" aria-label="Units folder link" @keydown.enter.prevent="saveUnits()">
            <div class="uf-row">
              <button type="button" class="btn btn-primary" @click="saveUnits()" :disabled="unitsBusy || !unitsPaste">{{ unitsBusy ? 'Checking…' : 'Save' }}</button>
              <button type="button" class="btn" v-if="own" @click="saveUnits(true)" :disabled="unitsBusy">Use Owner again</button>
              <button type="button" class="btn" @click="unitsEdit = false" :disabled="unitsBusy">Cancel</button>
            </div>
            <span class="help">The folder that holds this property's unit folders (e.g. "DM 13-11"). Share it with support@widebed.com as Editor.</span>
            <div class="notice error" v-if="unitsErr">{{ unitsErr }}</div>
          </div>
          <p class="help">{{ acc.viewOnly ? 'Each unit\'s owner, type and rooms are on the Units tab.' : 'Unit details (owner, type, rooms, size, car parks, bill accounts, JMB) are on each unit: Units tab, Edit.' }}</p>
        </div>
      </div>
    </section>
    <!-- 4 Dec 2026: the building's photo. Owners see it on My units and on each unit's page in the owner portal
         (properties/{id}.photoFileId, a Drive file in Widebed PMS Files / Property Photos). Same people as Edit property. -->
    <section class="card">
      <div class="card-head"><h2>Building photo</h2></div>
      <div class="bp">
        <div class="bp-frame">
          <img v-if="photoUrl" :src="photoUrl" :alt="`Photo of ${property.name}`">
          <span v-else class="bp-empty">{{ photoMsg }}</span>
          <div class="bp-progress" v-if="photoPct !== null" :style="{ width: Math.round(photoPct * 100) + '%' }"></div>
        </div>
        <div class="bp-side">
          <p class="help">Owners see this photo on My units and on each unit's page in the owner portal. Use a clear photo of the building from outside, taken in daylight. It is made smaller before it is uploaded.</p>
          <div class="uf-row" v-if="!acc.viewOnly">
            <label class="btn btn-primary bp-pick" :class="{ off: photoBusy }">
              {{ photoBusy ? (photoPct !== null ? `Uploading ${Math.round(photoPct * 100)}%` : 'Working…') : property.photoFileId ? 'Replace photo' : 'Upload photo' }}
              <input type="file" accept="image/*" hidden :disabled="photoBusy" @change="pickPhoto">
            </label>
            <button type="button" class="btn" v-if="property.photoFileId" @click="removePhoto()" :disabled="photoBusy">Remove photo</button>
          </div>
          <div class="notice error" v-if="photoErr">{{ photoErr }}</div>
        </div>
      </div>
    </section>
    <SetLocations v-if="spotOpen" :properties="[property]" :only="property" @close="spotOpen = false" @saved="spotOpen = false; $emit('saved', `Location of ${property.name} saved.`)" />
  </div>
</template>

<script>
// A property's Overview tab: summary cards (each opens the Units tab with a filter) and the property's details.
import { amt } from '@/lib/format.js';
import { mixText, typeText, monthOnly, isFixedTerms } from '@/lib/portfolio-data.js';
import { propertyFolder, folderIdOf, checkFolder, uploadFile, fileBlob, removeFile } from '@/lib/drive.js';
import { setPropertyPhoto, forgetProperties } from '@/lib/portfolio-data.js';
import { shrinkImage } from '@/lib/image-shrink.js';
import { askConfirm } from '@/lib/confirm.js';
import { friendlyError } from '@/lib/finance-data.js';
import { loadDriveUnits, saveDriveUnits, canSetUpStates } from '@/lib/drive-states.js';
import { useSession } from '@/stores/session.js';
import { defineAsyncComponent } from 'vue';
import { canSetLocations } from '@/lib/property-map.js';
import { validSpot } from '@/lib/geo.js';

export default {
  components: { SetLocations: defineAsyncComponent(() => import('../../Map/SetLocations.vue')) },
  props: {
    property: { type: Object, required: true },
    units: { type: Array, required: true },
    asOf: { type: String, required: true },
    done: { type: Boolean, default: false },   // the month's statements are completed
    acc: { type: Object, required: true }
  },
  emits: ['units', 'tab', 'edit', 'saved'],
  data() {
    return { driveLink: '', driveMsg: 'Checking…', own: null, unitsEdit: false, unitsPaste: '', unitsBusy: false, unitsErr: '',
      photoUrl: '', photoMsg: '', photoBusy: false, photoPct: null, photoErr: '', spotOpen: false, canSetSpot: canSetLocations(useSession()) };
  },
  watch: {
    'property.id': { immediate: true, handler() { this.findDrive(); } },
    'property.photoFileId': { immediate: true, handler() { this.showPhoto(); } }
  },
  beforeUnmount() { if (this.photoUrl) URL.revokeObjectURL(this.photoUrl); },
  computed: {
    info() { return this.property.info || {}; },
    hasSpot() { return validSpot(this.property.location); },
    spotOld() { return this.hasSpot && (this.property.location.address || '') !== (this.info.address || ''); },
    canSetUnits() { return canSetUpStates(useSession()); },
    fixedTotal() { return this.units.filter(x => isFixedTerms(x.terms)).reduce((s, x) => s + (Number(x.terms.fixedRentAmount) || 0), 0); }
  },
  methods: {
    amt, mixText, typeText, monthOnly, isFixedTerms,
    async findDrive() {
      this.driveLink = ''; this.driveMsg = 'Checking…';
      try {
        loadDriveUnits().then(m => { this.own = m[this.property.id] || null; });
        const f = await propertyFolder(this.property.id);
        this.driveLink = f.link || '';
        this.driveMsg = f.link ? '' : f.why === 'state' ? `${this.info.state || 'Its state'} has no Drive folder yet (Settings > States)` : 'Not found in Drive';
      } catch (e) { this.driveMsg = 'Could not check'; }
    },
    // ---- Building photo (4 Dec 2026) ----
    async showPhoto() {
      if (this.photoUrl) URL.revokeObjectURL(this.photoUrl);
      this.photoUrl = ''; this.photoErr = '';
      const id = this.property.photoFileId;
      if (!id) { this.photoMsg = 'No photo yet. Owners see "Photo coming soon".'; return; }
      this.photoMsg = 'Loading photo…';
      try { const url = await fileBlob('property-photos', id, '', 1600); if (this.property.photoFileId === id) this.photoUrl = url; else URL.revokeObjectURL(url); }
      catch (e) { this.photoMsg = `A photo is set, but it can't be shown here (${e.message}).`; }
    },
    async pickPhoto(e) {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file || this.photoBusy) return;
      this.photoErr = ''; this.photoBusy = true;
      const old = this.property.photoFileId || '';
      try {
        // Longest side 1280 px, JPEG under 300 KB (lib/image-shrink.js), so it opens quickly on owners' phones
        const small = await shrinkImage(file);
        const blob = await (await fetch(small.data)).blob();
        const name = `${this.property.name || this.property.id} building.jpg`.replace(/[\\/]/g, ' ');
        this.photoPct = 0;
        const up = await uploadFile('property-photos', this.property.id, new File([blob], name, { type: 'image/jpeg' }), p => (this.photoPct = p), this.property.name);
        const fileId = up.file?.id;
        if (!fileId) throw new Error('Drive did not return the photo. Please try again.');
        this.photoPct = null;
        await setPropertyPhoto(useSession(), this.property.id, fileId, old);
        if (old) removeFile('property-photos', old).catch(() => {});   // the old one goes to the Drive trash (restorable there)
        await forgetProperties();
        this.$emit('saved', `Building photo ${old ? 'replaced' : 'added'}. Owners see it in the owner portal.`);
      } catch (err) { this.photoErr = friendlyError(err, 'save the photo'); }
      this.photoBusy = false; this.photoPct = null;
    },
    async removePhoto() {
      const old = this.property.photoFileId;
      if (!old || this.photoBusy) return;
      if (!await askConfirm({ title: 'Remove the building photo?', message: 'Owners will see "Photo coming soon" instead. The photo goes to the Google Drive trash, where it can be restored.', confirmText: 'Remove photo', danger: true })) return;
      this.photoErr = ''; this.photoBusy = true;
      try {
        await setPropertyPhoto(useSession(), this.property.id, '', old);
        removeFile('property-photos', old).catch(() => {});
        await forgetProperties();
        this.$emit('saved', 'Building photo removed.');
      } catch (err) { this.photoErr = friendlyError(err, 'remove the photo'); }
      this.photoBusy = false;
    },
    openUnits() { this.unitsEdit = true; this.unitsPaste = this.own?.link || ''; this.unitsErr = ''; },
    // Save a pasted folder link (checked first: the PMS's Drive account must be able to add to it), or go back to Owner
    async saveUnits(reset = false) {
      this.unitsErr = '';
      let folder = null;
      if (!reset) {
        const id = folderIdOf(this.unitsPaste);
        if (!id) return this.unitsErr = 'That is not a Google Drive folder link.';
        this.unitsBusy = true;
        try { folder = await checkFolder(id); } catch (e) { this.unitsBusy = false; return this.unitsErr = e.message; }
      }
      this.unitsBusy = true;
      try {
        this.own = await saveDriveUnits(useSession(), this.property.id, this.property.name, folder);
        this.unitsEdit = false;
      } catch (e) {
        this.unitsErr = e.code === 'permission-denied' ? 'Firestore refused this. The latest security rules (Draft 0.79) may not be published yet.' : (e.message || String(e));
      }
      this.unitsBusy = false;
    }
  }
};
</script>

<style scoped>
.uf-btn { margin-left: 8px; font-size: 13px; }
/* 20 Nov 2026: Drive links look like links (magenta), not plain values */
.ext-link { color: var(--accent); text-decoration: none; }
.ext-link:hover { text-decoration: underline; }
.uf-edit { display: grid; gap: 8px; margin: 4px 0 12px; }
.uf-row { display: flex; gap: 8px; flex-wrap: wrap; }
/* Building photo (4 Dec 2026) */
.bp { display: grid; grid-template-columns: minmax(0, 360px) minmax(0, 1fr); gap: 18px; align-items: start; }
@media (max-width: 720px) { .bp { grid-template-columns: 1fr; } }
.bp-frame { position: relative; aspect-ratio: 16 / 10; border-radius: 12px; overflow: hidden; background: var(--surface-2, #f3f4f6); display: grid; place-items: center; }
.bp-frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
.bp-empty { padding: 16px; text-align: center; font-size: 13px; color: var(--muted, #6b7280); }
.bp-progress { position: absolute; left: 0; bottom: 0; height: 4px; background: var(--accent); transition: width .2s; }
.bp-side { display: grid; gap: 10px; align-content: start; }
.bp-pick { cursor: pointer; }
.bp-pick.off { opacity: .6; pointer-events: none; }
</style>
