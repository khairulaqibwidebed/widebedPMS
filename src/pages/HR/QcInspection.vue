<template>
  <main class="content soft-page qc-page">
    <div class="page-head"><div><h1>QC Site Inspection</h1><div class="sub">Twice-monthly property &amp; workplace inspection. Fill it in, preview, submit: the PDF is saved to Google Drive and listed under History.</div></div></div>

    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="String(tab === 'new')" :class="{ on: tab === 'new' }" @click="tab = 'new'">New inspection</button>
      <button type="button" role="tab" :aria-selected="String(tab === 'history')" :class="{ on: tab === 'history' }" @click="showHistory()">History{{ histLoaded ? ` (${history.length})` : '' }}</button>
    </div>

    <div class="notice error" v-show="err">{{ err }}</div>
    <div class="notice ok qc-saved" v-if="saved">
      <span>{{ saved.ref }} saved to Drive as <b>{{ saved.fileName }}</b> (final score {{ saved.pct }}%). A copy was downloaded.</span>
      <button class="btn" type="button" @click="openRecord(saved)">View PDF</button>
      <a class="btn" v-if="saved.folderLink" :href="saved.folderLink" target="_blank" rel="noopener">Open in Drive</a>
    </div>

    <!-- ================= NEW INSPECTION ================= -->
    <template v-if="tab === 'new'">
    <div class="kpis qc-kpis">
      <div class="kpi"><div class="label">Items scored</div><div class="value">{{ scoredCount }}<span class="qc-of"> / {{ itemCount }}</span></div><div class="hint">0–5 or N/A for each item</div></div>
      <div class="kpi"><div class="label">Total score</div><div class="value">{{ totals.total }}<span class="qc-of"> / {{ totals.max }}</span></div><div class="hint">{{ totals.applicable }} applicable items × 5</div></div>
      <div class="kpi"><div class="label">Final score</div><div class="value" :class="{ alert: totals.pct !== null && totals.pct < 60 }">{{ totals.pct === null ? '–' : totals.pct + '%' }}</div><div class="hint">Worked out for you</div></div>
      <div class="kpi"><div class="label">Rating</div><div class="qc-rating"><span class="pill" :class="rating[1]">{{ rating[0] }}</span></div><div class="hint">90+ Excellent · 75+ Good · 60+ Fair</div></div>
    </div>

    <section class="card qc-card">
      <div class="card-head"><h2>Inspection details</h2></div>
      <div class="qc-grid">
        <div class="field"><label for="qcProp">Property</label>
          <select class="input" id="qcProp" v-model="f.property">
            <option value="">{{ propsLoading ? 'Loading properties…' : 'Choose a property…' }}</option>
            <option v-for="p in properties" :key="p.value" :value="p.value">{{ p.value }}</option>
          </select></div>
        <div class="field"><label for="qcDate">Inspection date</label><input class="input" id="qcDate" type="date" v-model="f.date"></div>
        <div class="field"><label for="qcBy">Inspected by</label><input class="input" id="qcBy" v-model="f.inspectedBy"></div>
        <!-- 14 Dec 2026: the PIC is one of our staff: pick from the staff list (typing a name not on it is kept as typed) -->
        <div class="field"><label for="qcPic">Property PIC</label>
          <ComboInput id="qcPic" v-model="f.pic" :options="staffOptions" :max="60" placeholder="Search staff" empty-text="No staff member matches. What you typed is kept as it is."
            @update:model-value="f.picUid = ''" @pick="o => f.picUid = o.key" /></div>
        <div class="field"><label>Visit</label>
          <div class="seg slide inline qc-visit" role="group" aria-label="Visit">
            <button v-for="v in VISITS" :key="v" type="button" :class="{ on: f.visit === v }" :aria-pressed="String(f.visit === v)" @click="f.visit = v">{{ v }}</button>
          </div></div>
        <div class="field"><label for="qcTime">Time</label><input class="input" id="qcTime" type="time" v-model="f.time"></div>
      </div>
      <div class="qc-guide"><b>Scoring guide</b> 5 Very good · 4 Good / minor issue · 3 Fair / improvement needed · 2 Poor / several issues · 1 Serious issue · 0 Unsatisfactory / requirement not met.
        Give a lower score when an issue is found and write it in remarks. <b>N/A</b> is left out of the maximum score.</div>
    </section>

    <section class="card qc-card" v-for="s in SECTIONS" :key="s.id">
      <div class="card-head"><h2><span class="qc-letter">{{ s.id }}</span>{{ niceTitle(s.title) }}</h2>
        <span class="pill" :class="scoredIn(s) === s.items.length ? 'green' : 'grey'">{{ scoredIn(s) }} / {{ s.items.length }} scored</span></div>
      <div class="qc-items">
        <div class="qc-item" v-for="(q, i) in s.items" :key="s.id + i" :class="{ flag: tried && needsRemark(s.id + i) && !(remarks[s.id + i] || '').trim() }">
          <div class="qc-q">{{ q }}</div>
          <div class="seg inline sm qc-scores" role="group" :aria-label="'Score for: ' + q">
            <button v-for="v in SCORES" :key="v" type="button" :class="{ on: scores[s.id + i] === v, danger: v !== 'NA' && Number(v) <= 2, na: v === 'NA' }"
              :aria-pressed="String(scores[s.id + i] === v)" @click="pick(s.id + i, v)">{{ v === 'NA' ? 'N/A' : v }}</button>
          </div>
          <input class="input qc-rem" v-model="remarks[s.id + i]" :aria-label="'Remarks for: ' + q"
            :placeholder="needsRemark(s.id + i) ? 'Remarks / action (needed for a score of 3 or lower)' : 'Remarks / action (optional)'">
        </div>
      </div>
    </section>

    <div class="qc-two">
      <section class="card qc-card">
        <div class="card-head"><h2>Inspection notes &amp; follow-up</h2></div>
        <div class="field"><label for="qcPos">Positive observations</label><textarea class="input qc-ta" id="qcPos" rows="2" v-model="f.positive"></textarea></div>
        <div class="field"><label for="qcIss">Issues / incidents identified</label><textarea class="input qc-ta" id="qcIss" rows="2" v-model="f.issues"></textarea></div>
        <div class="field"><label for="qcAct">Action required / person in charge</label><textarea class="input qc-ta" id="qcAct" rows="2" v-model="f.action"></textarea></div>
        <div class="field"><label for="qcFol">Target date / follow-up</label><input class="input" id="qcFol" v-model="f.followUp" placeholder="e.g. Fix by 21 Dec, re-check on next visit"></div>
        <div class="field" style="margin-bottom:0"><label for="qcOverall">Overall rating / comments</label><textarea class="input qc-ta" id="qcOverall" rows="2" v-model="f.overall" placeholder="Printed after the rating on the PDF"></textarea></div>
      </section>

      <section class="card qc-card">
        <div class="card-head"><h2>Acknowledgement</h2></div>
        <p class="help qc-ack-note">Signature lines are left blank on the PDF for signing on site.</p>
        <div class="qc-who">Inspected by – HR</div>
        <div class="qc-grid">
          <div class="field"><label for="qcHrN">Name</label><input class="input" id="qcHrN" v-model="f.hrName"></div>
          <div class="field"><label for="qcHrD">Date</label><input class="input" id="qcHrD" type="date" v-model="f.hrDate"></div>
        </div>
        <div class="qc-who">Acknowledged by – employee on duty</div>
        <div class="qc-grid">
          <div class="field"><label for="qcEmN">Name</label>
            <ComboInput id="qcEmN" v-model="f.empName" :options="staffOptions" :max="60" placeholder="Search staff" empty-text="No staff member matches. What you typed is kept as it is." /></div>
          <div class="field"><label for="qcEmD">Date</label><input class="input" id="qcEmD" type="date" v-model="f.empDate"></div>
        </div>
      </section>
    </div>

    <!-- Photo evidence (14 Dec 2026): printed after the form, photo on the left, its description on the right -->
    <section class="card qc-card">
      <div class="card-head"><h2>Photo evidence</h2><span class="pill" :class="photos.length ? 'blue' : 'grey'">{{ photos.length }} / {{ MAX_PHOTOS }} photos</span></div>
      <p class="help qc-ack-note">Printed on the pages after the form: each photo on the left with its description on the right. Optional.</p>
      <div class="qc-photos">
        <div class="qc-photo" v-for="(p, i) in photos" :key="p.key">
          <div class="qc-photo-img"><span class="qc-photo-no">Photo {{ i + 1 }}</span><img :src="p.url" :alt="'Photo ' + (i + 1)"></div>
          <div class="qc-photo-txt">
            <textarea class="input qc-ta" v-model="p.remark" :aria-label="'Description of photo ' + (i + 1)" placeholder="Description / remarks for this photo (what it shows, the issue, the action)"></textarea>
            <div class="qc-photo-acts">
              <button class="btn" type="button" :disabled="i === 0" @click="move(i, -1)" aria-label="Move up">↑</button>
              <button class="btn" type="button" :disabled="i === photos.length - 1" @click="move(i, 1)" aria-label="Move down">↓</button>
              <button class="btn" type="button" @click="removePhoto(i)">Remove</button>
            </div>
          </div>
        </div>
        <label class="qc-drop" v-if="photos.length < MAX_PHOTOS" :class="{ over: dragOver }"
          @dragover.prevent="dragOver = true" @dragleave="dragOver = false" @drop.prevent="dragOver = false; addPhotos($event.dataTransfer.files)">
          <input type="file" accept="image/*" multiple hidden @change="addPhotos($event.target.files); $event.target.value = ''">
          <b>+ Add photos</b><span class="help">Choose several at once, or drop them here. Photos are made smaller to keep the PDF light.</span>
        </label>
        <p class="help" v-if="photoBusy">Preparing photos…</p>
      </div>
    </section>

    <div class="qc-bar">
      <button class="btn" type="button" :disabled="busy" @click="previewPdf()">{{ step === 'preview' ? 'Making the preview…' : 'Preview PDF' }}</button>
      <button class="btn btn-primary" type="button" :disabled="busy" @click="submit()">{{ busy && step !== 'preview' ? stepText : 'Submit & save to Drive' }}</button>
      <button class="btn" type="button" :disabled="busy" @click="clearAll()">Clear</button>
      <span class="help">{{ scoredCount }} of {{ itemCount }} items scored · {{ photos.length }} photo{{ photos.length === 1 ? '' : 's' }} · final score {{ totals.pct === null ? '–' : totals.pct + '%' }}</span>
    </div>
    </template>

    <!-- ================= HISTORY ================= -->
    <template v-else>
      <div class="qc-hist-tools">
        <input class="input" type="search" v-model="q" placeholder="Search property, ref or name" aria-label="Search history">
        <span class="help">Every QC PDF made here, newest first. Click a row to see the PDF.</span>
      </div>
      <div class="loading-bar" v-show="histLoading"></div>
      <Paged :items="shownHistory" v-slot="{ pageRows }">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Ref</th><th>Inspection</th><th>Property</th><th>Visit</th><th>Property PIC</th><th>Score</th><th>Photos</th><th>Generated by</th><th>Generated</th></tr></thead>
          <tbody>
            <tr class="clickable" v-for="r in pageRows" :key="r.id" tabindex="0" @click="openRecord(r)" @keydown.enter="openRecord(r)">
              <td data-label="Ref"><b>{{ r.ref }}</b></td><td data-label="Inspection">{{ fmtDate(r.date) }}</td><td data-label="Property">{{ r.property }}</td>
              <td data-label="Visit">{{ r.visit }}</td><td data-label="Property PIC">{{ r.pic || '–' }}</td>
              <td data-label="Score"><span class="pill" :class="ratingOf(r.pct)[1]">{{ r.pct }}% · {{ ratingOf(r.pct)[0] }}</span></td>
              <td data-label="Photos">{{ r.photos || '–' }}</td>
              <td data-label="Generated by"><div class="qc-by"><Avatar :uid="r.byUid" :name="r.byName" :size="24" />{{ r.byName || '–' }}</div></td>
              <td data-label="Generated">{{ when(r.createdAt) }}</td>
            </tr>
            <tr v-show="!histLoading && !shownHistory.length"><td colspan="9" class="muted">{{ history.length ? 'Nothing matches.' : 'No inspections saved yet.' }}</td></tr>
          </tbody>
        </table>
      </div>
      </Paged>
    </template>

    <FileViewer ref="viewer" />
  </main>
</template>

<script>
// Staff Center > QC Site Inspection (14 Dec 2026). The paper QC form on screen. Preview shows the PDF; Submit saves it to
// Google Drive (QC Site Inspections), records it for History (lib/qc-inspections.js) and downloads a copy.
// Photo evidence prints after the form (lib/qc-inspection-pdf.js). Tick: qcInspection (lib/access.js).
import { QC_SECTIONS, qcTotals, buildQcPdf } from '@/lib/qc-inspection-pdf.js';
import { loadQcHistory, saveQcInspection, QC_KIND } from '@/lib/qc-inspections.js';
import { loadPropertyOptions } from '@/lib/agreements/portfolio-options.js';
import { loadStaffList } from '@/lib/inventory.js';
import { friendlyError } from '@/lib/finance-data.js';
import { ROLE_LABEL } from '@/lib/firebase.js';
import { useSession } from '@/stores/session.js';
import ComboInput from '@/components/ComboInput.vue';
import FileViewer from '@/components/FileViewer.vue';
import Avatar from '@/components/Avatar.vue';
import Paged from '@/components/Paged.vue';

const me = useSession();
const VISITS = ['1st visit', '2nd visit', 'Follow-up'];
const VISIT_TEXT = { '1st visit': '1st visit of the month', '2nd visit': '2nd visit of the month', 'Follow-up': 'Follow-up visit' };
const SCORES = ['0', '1', '2', '3', '4', '5', 'NA'];
const MAX_PHOTOS = 20;
const pad = n => String(n).padStart(2, '0');
// Local date and time (not toISOString, which is UTC and gives yesterday before 8 am in Malaysia)
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nowStr = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtTime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
const ratingOf = pct => pct === null || pct === undefined ? ['Not scored yet', 'grey'] : pct >= 90 ? ['Excellent', 'green'] : pct >= 75 ? ['Good', 'green'] : pct >= 60 ? ['Fair', 'amber'] : ['Needs improvement', 'red'];
const blankForm = () => ({ property: '', date: todayStr(), inspectedBy: me.name || '', pic: '', picUid: '', visit: VISITS[0], time: nowStr(), overall: '',
  positive: '', issues: '', action: '', followUp: '', hrName: me.name || '', hrDate: todayStr(), empName: '', empDate: todayStr() });

// A photo made smaller in the browser (longest side 1,400 px, JPEG), so a PDF with many photos still previews from Drive (4 MB cap)
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.75));
  if (!blob) throw new Error('Could not read the photo.');
  return { blob, bytes: new Uint8Array(await blob.arrayBuffer()) };
}

export default {
  components: { ComboInput, FileViewer, Avatar, Paged },
  data() {
    return { tab: 'new', SECTIONS: QC_SECTIONS, VISITS, SCORES, MAX_PHOTOS, f: blankForm(), scores: {}, remarks: {}, photos: [], photoBusy: false, dragOver: false,
      properties: [], propsLoading: true, staff: [], busy: false, step: '', tried: false, err: '', saved: null,
      history: [], histLoaded: false, histLoading: false, q: '' };
  },
  computed: {
    totals() { return qcTotals(this.scores); },
    rating() { return ratingOf(this.totals.pct); },
    itemCount() { return QC_SECTIONS.reduce((n, s) => n + s.items.length, 0); },
    scoredCount() { return Object.values(this.scores).filter(Boolean).length; },
    staffOptions() { return this.staff.map(s => ({ value: s.name, hint: ROLE_LABEL[s.role] || s.role, key: s.uid })); },
    stepText() { return { pdf: 'Making the PDF…', drive: 'Saving to Drive…' }[this.step] || 'Working…'; },
    shownHistory() { const q = this.q.trim().toLowerCase(); return this.history.filter(r => !q || [r.ref, r.property, r.byName, r.pic].join(' ').toLowerCase().includes(q)); }
  },
  async mounted() {
    const [props, staff] = await Promise.allSettled([loadPropertyOptions(), loadStaffList()]);
    if (props.status === 'fulfilled') this.properties = props.value; else this.err = friendlyError(props.reason, 'load the property list');
    if (staff.status === 'fulfilled') this.staff = staff.value;   // no staff list: the PIC box still takes a typed name
    this.propsLoading = false;
  },
  beforeUnmount() { this.photos.forEach(p => URL.revokeObjectURL(p.url)); },
  methods: {
    ratingOf, fmtDate,
    when(t) { return t?.toDate ? t.toDate().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–'; },
    niceTitle(t) { const s = t.slice(3); return s.charAt(0) + s.slice(1).toLowerCase(); },
    scoredIn(s) { return s.items.filter((_, i) => this.scores[s.id + i]).length; },
    pick(key, v) { this.scores = { ...this.scores, [key]: this.scores[key] === v ? '' : v }; },
    needsRemark(key) { const v = this.scores[key]; return !!v && v !== 'NA' && Number(v) <= 3; },
    async addPhotos(list) {
      const files = [...(list || [])].filter(x => x.type.startsWith('image/')).slice(0, MAX_PHOTOS - this.photos.length);
      if (!files.length) return;
      this.photoBusy = true;
      for (const file of files) {
        try { const s = await shrink(file); this.photos.push({ key: Math.random().toString(36).slice(2), url: URL.createObjectURL(s.blob), bytes: s.bytes, remark: '' }); }
        catch { this.err = `Could not read ${file.name}. Try a JPG or PNG photo.`; }
      }
      this.photoBusy = false;
    },
    move(i, d) { const p = this.photos.splice(i, 1)[0]; this.photos.splice(i + d, 0, p); },
    removePhoto(i) { URL.revokeObjectURL(this.photos[i].url); this.photos.splice(i, 1); },
    reset() { this.photos.forEach(p => URL.revokeObjectURL(p.url)); this.f = blankForm(); this.scores = {}; this.remarks = {}; this.photos = []; this.tried = false; },
    clearAll() { this.reset(); this.err = ''; this.saved = null; },
    check() {
      const missing = [];
      if (!this.f.property) missing.push('property');
      if (!this.f.date) missing.push('inspection date');
      if (!this.f.inspectedBy.trim()) missing.push('inspected by');
      const keys = QC_SECTIONS.flatMap(s => s.items.map((_, i) => s.id + i));
      const unscored = keys.filter(k => !this.scores[k]).length;
      if (unscored) missing.push(`${unscored} item score${unscored > 1 ? 's' : ''} (pick 0–5 or N/A)`);
      const noRemark = keys.filter(k => this.needsRemark(k) && !(this.remarks[k] || '').trim()).length;
      if (noRemark) missing.push(`remarks for ${noRemark} item${noRemark > 1 ? 's' : ''} scored 3 or lower`);
      return missing;
    },
    pdfInput() {
      const f = this.f;
      return { property: f.property, dateText: fmtDate(f.date), inspectedBy: f.inspectedBy.trim(), pic: f.pic.trim(), visit: VISIT_TEXT[f.visit] || f.visit, timeText: fmtTime(f.time),
        scores: this.scores, remarks: this.remarks, overall: [this.rating[0], f.overall.trim()].filter(Boolean).join(' – '),
        positive: f.positive.trim(), issues: f.issues.trim(), action: f.action.trim(), followUp: f.followUp.trim(),
        hrName: f.hrName.trim(), hrDate: fmtDate(f.hrDate), empName: f.empName.trim(), empDate: fmtDate(f.empDate),
        photos: this.photos.map(p => ({ bytes: p.bytes, type: 'image/jpeg', remark: p.remark.trim() })) };
    },
    fileName() { return `QC Inspection - ${this.f.property.replace(/[\\/:*?"<>|]/g, '') || 'No property'} - ${this.f.date}.pdf`; },
    // The PDF as it is now, even half filled in. Nothing is saved.
    async previewPdf() {
      this.err = ''; this.busy = true; this.step = 'preview';
      try {
        const bytes = await buildQcPdf(this.pdfInput());
        this.$refs.viewer.openLocal(new Blob([bytes], { type: 'application/pdf' }), 'Preview - ' + this.fileName());
      } catch (e) { this.err = 'Could not make the preview: ' + e.message; }
      this.busy = false; this.step = '';
    },
    async submit() {
      this.err = ''; this.saved = null; this.tried = true;
      const missing = this.check();
      if (missing.length) { this.err = 'Still needed: ' + missing.join(', ') + '.'; window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      this.busy = true;
      try {
        const f = this.f, t = this.totals;
        this.step = 'pdf';
        const bytes = await buildQcPdf(this.pdfInput());
        const file = new File([bytes], this.fileName(), { type: 'application/pdf' });
        this.step = 'drive';
        const rec = await saveQcInspection(me, file, { property: f.property, date: f.date, visit: f.visit, pic: f.pic.trim(), picUid: f.picUid || '',
          pct: t.pct, total: t.total, max: t.max, rating: this.rating[0], photos: this.photos.length });
        // A copy on this computer too
        const url = URL.createObjectURL(file), a = document.createElement('a');
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        if (this.histLoaded) this.history.unshift(rec);
        this.saved = rec; this.reset();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) { this.err = 'Not saved: ' + (e.code ? friendlyError(e, 'save the inspection') : e.message) + ' Use Preview PDF to download it meanwhile.'; }
      this.busy = false; this.step = '';
    },
    async showHistory() {
      this.tab = 'history';
      if (this.histLoaded || this.histLoading) return;
      this.histLoading = true;
      try { this.history = await loadQcHistory(); this.histLoaded = true; }
      catch (e) { this.err = friendlyError(e, 'load the history'); }
      this.histLoading = false;
    },
    openRecord(r) { this.$refs.viewer.open({ id: r.fileId, name: r.fileName, url: r.fileLink, kind: QC_KIND, download: true }); }
  }
};
</script>

<style scoped>
.qc-page { max-width: 68rem; }
.qc-card { margin-bottom: 1rem; }
.qc-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 1rem; }
.qc-of { font-size: 1rem; font-weight: 500; color: var(--muted); letter-spacing: 0; }
.qc-rating { min-height: 2.5rem; display: flex; align-items: center; }
.qc-rating .pill { font-size: 0.8125rem; padding: 0.25rem 0.75rem; }
.qc-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 1rem; }
.qc-visit { width: 100%; }
.qc-guide { background: var(--head); border: 1px solid var(--line); border-radius: 0.625rem; padding: 0.625rem 0.75rem; font-size: 0.8125rem; color: var(--text-2); }
.qc-guide b { color: var(--text); margin-right: 0.25rem; }
.qc-letter { display: inline-grid; place-items: center; width: 1.625rem; height: 1.625rem; margin-right: 0.5rem; border-radius: 0.4375rem;
  background: var(--accent-soft); color: var(--accent); font-size: 0.8125rem; font-weight: 700; vertical-align: 1px; }
.qc-items { border-top: 1px solid var(--line); }
.qc-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; padding: 0.75rem 0; border-bottom: 1px solid var(--line); }
.qc-item:last-child { border-bottom: 0; padding-bottom: 0; }
.qc-item.flag .qc-rem { border-color: var(--red); }
.qc-q { font-size: 0.875rem; }
.qc-scores { grid-auto-columns: 2.125rem; }
.qc-scores button { padding: 0; }
.qc-scores button.na { width: 2.75rem; }
.qc-scores button.on.na { background: var(--muted); }
.qc-rem { grid-column: 1 / -1; height: 2.125rem; font-size: 0.8125rem; }
.qc-ta { height: auto; padding: 0.625rem 0.75rem; resize: vertical; }
.qc-two { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
.qc-ack-note { margin: -0.25rem 0 0.75rem; }
.qc-who { font-size: 0.75rem; font-weight: 700; color: var(--text-2); text-transform: uppercase; letter-spacing: .04em; margin: 0.25rem 0 0.5rem; }
/* Photo evidence: photo on the left, description on the right (same as the PDF's photo pages) */
.qc-photos { display: grid; gap: 0.75rem; }
.qc-photo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.75rem; border: 1px solid var(--border); border-radius: 0.75rem; padding: 0.625rem; background: var(--surface); }
.qc-photo-img { position: relative; background: var(--head); border-radius: 0.5rem; overflow: hidden; display: grid; place-items: center; min-height: 10rem; }
.qc-photo-img img { width: 100%; max-height: 16rem; object-fit: contain; display: block; }
.qc-photo-no { position: absolute; top: 0.5rem; left: 0.5rem; background: rgba(27, 35, 48, .75); color: #fff; font-size: 0.75rem; font-weight: 600; padding: 0.125rem 0.5rem; border-radius: 999px; }
.qc-photo-txt { display: flex; flex-direction: column; gap: 0.5rem; }
.qc-photo-txt textarea { flex: 1; min-height: 7rem; }
.qc-photo-acts { display: flex; gap: 0.375rem; justify-content: flex-end; }
.qc-photo-acts .btn { height: 2rem; padding: 0 0.625rem; font-size: 0.8125rem; }
.qc-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.25rem; border: 1.5px dashed var(--border); border-radius: 0.75rem;
  padding: 1.25rem; color: var(--text-2); cursor: pointer; text-align: center; transition: border-color var(--fast), background var(--fast), color var(--fast); }
.qc-drop:hover, .qc-drop.over { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.qc-drop b { font-size: 0.875rem; }
.qc-bar { position: sticky; bottom: 0; z-index: 2; display: flex; gap: 0.625rem; align-items: center; flex-wrap: wrap; padding: 0.75rem 0;
  background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(4px); border-top: 1px solid var(--border); }
.qc-saved { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.qc-saved .btn { height: 2rem; font-size: 0.8125rem; }
.qc-hist-tools { display: flex; gap: 0.625rem; align-items: center; flex-wrap: wrap; margin-bottom: 0.75rem; }
.qc-hist-tools .input { max-width: 20rem; }
tr.clickable { cursor: pointer; }
tr.clickable:hover td { background: var(--hover); }
.qc-by { display: flex; align-items: center; gap: 0.5rem; }
@media (max-width: 60rem) {
  .qc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .qc-two { grid-template-columns: minmax(0, 1fr); gap: 0; }
}
@media (max-width: 40rem) {
  .qc-grid, .qc-item, .qc-photo { grid-template-columns: minmax(0, 1fr); }
}
</style>
