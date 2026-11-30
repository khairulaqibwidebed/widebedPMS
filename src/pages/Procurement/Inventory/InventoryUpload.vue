<template>
  <main class="content invu">
    <div class="loading-bar" v-show="loading || busy"></div>
    <div class="invu-crumb"><router-link class="link" to="/Procurement/inventory">Inventory</router-link><span class="muted"> / Bulk upload</span></div>
    <div class="page-head">
      <div>
        <h1>Bulk upload items</h1>
        <div class="sub">Add or update hundreds of items from Excel, CSV or PDF: our template, or your own layout such as a quotation or a supplier list. Nothing is saved until you press Import.</div>
      </div>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <div class="notice warn" v-if="!loading && !canEdit">Bulk upload needs Inventory Full.</div>

    <template v-if="canEdit">
      <ol class="invu-steps">
        <li v-for="(s, i) in STEPS" :key="s" :class="{ done: step > i + 1, on: step === i + 1 }"><span class="dot">{{ step > i + 1 ? '✓' : i + 1 }}</span>{{ s }}</li>
      </ol>

      <div class="invu-cols">
        <section class="card invu-main">
          <!-- 1-2: file -->
          <template v-if="step <= 2">
            <div class="invu-drop" :class="{ over: dragOver }" @dragover.prevent="dragOver = true" @dragleave="dragOver = false" @drop.prevent="dropFile">
              <b>Upload your item list</b>
              <span class="muted">Excel (.xlsx, .xls), CSV or PDF. Drop it here, or</span>
              <label class="btn btn-primary">Choose file<input type="file" accept=".xlsx,.xls,.csv,.pdf" hidden @change="pickFile"></label>
            </div>
          </template>

          <!-- 3: match columns -->
          <template v-if="step === 3">
            <div class="invu-head"><div><b>{{ fileName }}</b> <span class="muted">{{ `· ${sheets.length} sheet${sheets.length > 1 ? 's' : ''}` }}</span></div></div>

            <div class="invu-block">
              <div class="form-sec">Which sheets hold the items?</div>
              <label class="invu-sheet" v-for="s in sheets" :key="s.name" :class="{ none: !s.table }">
                <input type="checkbox" v-model="s.use" :disabled="!s.table" @change="onSheets()">
                <span><b>{{ s.name }}</b> <span class="muted small">{{ s.table ? `heading on row ${s.table.headerRow + 1} · ${s.table.columns.length} columns${s.table.sections.length ? ` · sections: ${s.table.sections.slice(0, 4).join(', ')}${s.table.sections.length > 4 ? '…' : ''}` : ''}` : 'no item table found' }}</span></span>
              </label>
            </div>

            <div class="invu-block" v-if="cols.length">
              <div class="form-sec">Match your columns to ours</div>
              <div class="table-wrap">
                <table class="table invu-map">
                  <thead><tr><th>Our field</th><th>Column in your file</th><th>Status</th></tr></thead>
                  <tbody>
                    <tr v-for="f in fieldRows" :key="f.key" :class="{ bad: statusOf(f.key).tone === 'red' }">
                      <td><b>{{ f.label }}</b><span class="invu-req" v-if="f.required">Required</span><div class="muted small" v-if="f.hint">{{ f.hint }}</div></td>
                      <td>
                        <select class="input" v-model="map[f.key]" :aria-label="`Column for ${f.label}`">
                          <option value="">— Not in my file —</option>
                          <option v-for="c in cols" :key="c.id" :value="c.id">{{ colText(c) }}</option>
                        </select>
                      </td>
                      <td><span class="pill" :class="statusOf(f.key).tone">{{ statusOf(f.key).label }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="invu-unused" v-if="unused.length"><span class="muted small">Not imported:</span><span class="chip" v-for="c in unused" :key="c.id">{{ `${c.letter} · ${c.label}` }}</span></div>
              <div class="notice warn" v-for="p in problems" :key="p.text + p.keys.join()">{{ problemText(p) }}</div>
            </div>

            <div class="invu-block" v-if="cols.length">
              <div class="form-sec">Category</div>
              <label class="invu-radio"><input type="radio" value="column" v-model="opts.catSource" :disabled="!map.category"> From the Category column{{ map.category ? '' : ' (not matched)' }}</label>
              <label class="invu-radio" v-if="sections.length"><input type="radio" value="section" v-model="opts.catSource"> {{ `From the section titles in the file (${sections.slice(0, 3).join(', ')}${sections.length > 3 ? '…' : ''})` }}</label>
              <label class="invu-radio"><input type="radio" value="one" v-model="opts.catSource"> One category for every item</label>
              <div class="invu-inline">
                <span class="small">{{ opts.catSource === 'one' ? 'Category:' : 'Rows with no category, or one we don\'t have:' }}</span>
                <select class="input" v-model="opts.missingCat" v-if="opts.catSource !== 'one'" aria-label="Categories we don't have">
                  <option value="create">Add them as new categories</option>
                  <option value="default">Put them under…</option>
                  <option value="error">Show them as needs fixing</option>
                </select>
                <select class="input" v-model="opts.defaultCat" v-if="opts.catSource === 'one' || opts.missingCat === 'default'" aria-label="Default category">
                  <option v-for="c in settings.categories" :key="c.name" :value="c.name">{{ c.name }}</option>
                </select>
              </div>
            </div>

            <div class="invu-foot">
              <span class="help">{{ cols.length ? 'Columns with no heading are shown by their letter, with sample values to help you pick.' : 'Tick a sheet that holds the items.' }}</span>
              <div class="invu-btns">
                <button type="button" class="btn" @click="reset()">Upload another file</button>
                <button type="button" class="btn btn-primary" :disabled="!cols.length || problems.length > 0" @click="check()">Check rows</button>
              </div>
            </div>
          </template>

          <!-- 4-5: check and import -->
          <template v-if="step === 4 || step === 5">
            <div class="invu-head">
              <div><b>{{ fileName }}</b> <span class="muted">{{ `· ${rows.length} items found` }}</span></div>
              <div class="pills">
                <button type="button" class="pill-btn" v-for="k in KINDS" :key="k.id" :class="{ on: kind === k.id }" :aria-pressed="String(kind === k.id)" @click="kind = k.id">{{ `${k.label} · ${countOf(k.id)}` }}</button>
              </div>
            </div>
            <div class="notice warn" v-for="n in sheetNotes" :key="n">{{ n }}</div>
            <Paged :items="shownRows" :size="25" v-slot="{ pageRows }">
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th class="num">Row</th><th>Code</th><th>Name</th><th>Category</th><th class="num">Price we pay</th><th class="num" v-for="s in stores" :key="s.id">{{ s.name }}</th><th>Check</th></tr></thead>
                  <tbody>
                    <tr v-for="r in pageRows" :key="r.sheet + r.n" :class="{ bad: r.kind === 'error' }">
                      <td class="num muted">{{ r.n }}<div class="small" v-if="multiSheet">{{ r.sheet }}</div></td>
                      <td class="mono">{{ r.code || (r.item ? r.item.code : '—') }}</td>
                      <td><b>{{ r.name || '(empty)' }}</b></td>
                      <td>{{ r.category }}<span class="pill amber invu-newcat" v-if="r.newCat">new</span></td>
                      <td class="num">{{ r.cost != null ? rmText(r.cost) : '' }}</td>
                      <td class="num" v-for="s in stores" :key="s.id">{{ r.stock[s.id] ?? '' }}</td>
                      <td><span class="pill" :class="TONE[r.kind]">{{ LABEL[r.kind] }}</span>
                        <div class="small" v-for="(e, i) in r.errors" :key="'e' + i">{{ e }}</div>
                        <div class="small muted" v-for="(n, i) in r.notes" :key="'n' + i">{{ n }}</div></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Paged>
            <div class="invu-foot">
              <span class="help" v-if="countOf('error')">{{ `Fix the ${countOf('error')} rows in your file and upload again, or import the other ${good} now and skip them.` }}</span>
              <span class="help" v-else>Everything checks out.</span>
              <div class="invu-btns">
                <button type="button" class="btn" :disabled="busy" @click="step = 3">Back to matching</button>
                <button type="button" class="btn btn-primary" :disabled="busy || !good || step === 5" @click="doImport()">{{ busy ? `Importing ${progress}` : `Import ${good} item${good === 1 ? '' : 's'}` }}</button>
              </div>
            </div>
          </template>

          <!-- 6: done + photos -->
          <template v-if="step === 6"><div class="notice ok">{{ resultText }}</div></template>
          <div class="invu-photos" v-if="step === 6 || step <= 2">
            <b>{{ step === 6 ? 'Now add the photos in one go' : 'Already have items? Add photos in one go' }}</b>
            <span class="muted">Name each photo with the item's code (<span class="mono">LIN-0015.jpg</span>) and drop them all here. They are shrunk and matched automatically. Items without a photo can't be requested.</span>
            <div class="invu-drop small-drop" :class="{ over: photoOver }" @dragover.prevent="photoOver = true" @dragleave="photoOver = false" @drop.prevent="dropPhotos">
              <label class="btn">Choose photos<input type="file" accept="image/*" multiple hidden @change="pickPhotos"></label>
            </div>
            <div class="invu-match" v-if="photo.done || photo.busy">
              <div class="invu-bar"><i :style="{ width: (photo.total ? photo.done / photo.total * 100 : 0) + '%' }"></i></div>
              <span>{{ `${photo.saved} matched and saved` }}</span><span class="warn" v-if="photo.unmatched.length">{{ `${photo.unmatched.length} no item with that code` }}</span>
              <details v-if="photo.unmatched.length"><summary>See them</summary><div class="small mono" v-for="f in photo.unmatched" :key="f">{{ f }}</div></details>
            </div>
          </div>
        </section>

        <aside class="invu-side">
          <div class="card invu-card">
            <b>Our template (optional)</b>
            <span class="muted small">Easiest for a first upload: your store rooms as columns and a sheet listing your categories. Any other layout works too; you match its columns on the next step.</span>
            <button type="button" class="btn" :disabled="busy" @click="getTemplate()">Download template (.xlsx)</button>
          </div>
          <div class="card invu-card small">
            <b>What the reader understands</b>
            <span>The heading row can be anywhere (a letterhead above it is skipped).</span>
            <span>Section titles like "1) Beddings" can be the category.</span>
            <span>An item split into sizes ("Bedsheet", then "- King") becomes "Bedsheet - King".</span>
            <span>Subtotal, Total and the summary after the list are skipped.</span>
            <span>PDF: only when the text can be selected. A scanned PDF (a picture) can't be read.</span>
          </div>
          <div class="card invu-card small">
            <b>What Import does</b>
            <span>New items get the next code in their category, and their stock is saved as Opening stock with the price.</span>
            <span>A row with an existing code updates that item. Stock differences go to the Directors as a stock count; a new price is added to the item's price history.</span>
          </div>
        </aside>
      </div>
    </template>
  </main>
</template>

<script>
// Procurement > Inventory > Bulk upload (/Procurement/inventory/upload), 30 Nov 2026. Inventory Full: any Excel / CSV / PDF layout
// (lib/inventory-upload.js finds the table and guesses which column is which), a Match columns step, a check of every row
// (lib/inventory.js checkRows), import with codes, prices and Opening stock lines, then photos matched by code.
import { useSession } from '@/stores/session.js';
import { friendlyError, download } from '@/lib/finance-data.js';
import { toast } from '@/lib/toast.js';
import { loadSettings, loadItems, templateFile, checkRows, importUpload, matchPhotos, applyPhotos, canManage, rmText } from '@/lib/inventory.js';
import { readFile, findTable, guessMap, mapProblems, extractRows, sheetColumns, FIELDS } from '@/lib/inventory-upload.js';

const me = useSession();
const STEPS = ['Template (optional)', 'Upload file', 'Match columns', 'Check', 'Import', 'Add photos'];
const KINDS = [{ id: 'all', label: 'All' }, { id: 'new', label: 'New' }, { id: 'update', label: 'Updates existing' }, { id: 'error', label: 'Needs fixing' }];
const TONE = { new: 'green', update: 'blue', error: 'red' };
const LABEL = { new: 'New', update: 'Updates', error: 'Fix' };

export default {
  data() {
    return { STEPS, KINDS, TONE, LABEL, loading: true, busy: false, error: '', settings: { stores: [], categories: [] }, items: [], step: 1, fileName: '',
      sheets: [], map: {}, sure: {}, opts: { catSource: 'column', missingCat: 'create', defaultCat: '' }, rows: [], kind: 'all', sheetNotes: [],
      progress: '', result: null, dragOver: false, photoOver: false, photo: { busy: false, done: 0, total: 0, saved: 0, unmatched: [] } };
  },
  computed: {
    canEdit() { return canManage(me); },
    stores() { return this.settings.stores; },
    used() { return this.sheets.filter(s => s.use && s.table); },
    cols() { return this.used[0]?.table.columns || []; },
    sections() { return [...new Set(this.used.flatMap(s => s.table.sections))]; },
    fieldRows() {
      return [...FIELDS.map(f => ({ ...f, hint: f.key === 'cost' ? 'What we pay per unit. Saved in the price history.' : '' })),
        ...this.stores.map(s => ({ key: `stock:${s.id}`, label: `Stock today in ${s.name}`, hint: 'How many are on the shelf. Leave "Not in my file" for none.' }))];
    },
    problems() { return this.cols.length ? mapProblems(this.map) : []; },
    unused() { const ids = new Set(Object.values(this.map).filter(Boolean)); return this.cols.filter(c => !ids.has(c.id)); },
    multiSheet() { return this.used.length > 1; },
    shownRows() { return this.kind === 'all' ? this.rows : this.rows.filter(r => r.kind === this.kind); },
    good() { return this.rows.filter(r => r.kind !== 'error').length; },
    resultText() {
      const r = this.result; if (!r) return '';
      return `${r.added} item${r.added === 1 ? '' : 's'} added${r.updated ? `, ${r.updated} updated` : ''}.${r.counts ? ` Stock differences on existing items went to the Directors as ${r.counts} stock count${r.counts > 1 ? 's' : ''}.` : ''}`;
    }
  },
  async mounted() {
    try { const [s, items] = await Promise.all([loadSettings(), loadItems()]); this.settings = s; this.items = items; this.opts.defaultCat = s.categories.find(c => c.name === 'Other')?.name || s.categories[0]?.name || ''; }
    catch (e) { this.error = friendlyError(e, 'load the items'); }
    this.loading = false;
  },
  methods: {
    rmText,
    countOf(k) { return k === 'all' ? this.rows.length : this.rows.filter(r => r.kind === k).length; },
    colText(c) { return `${c.letter} · ${c.label}${c.samples.length ? `  (e.g. ${c.samples.join(', ')})` : ''}`; },
    statusOf(key) {
      if (this.problems.some(p => p.keys.length > 1 && p.keys.includes(key))) return { label: 'Used twice', tone: 'red' };
      if (!this.map[key]) return key === 'name' ? { label: 'Pick one', tone: 'red' } : { label: 'Not in file', tone: 'grey' };
      if (this.sure[key] === 'matched' && this.map[key] === this.sure._orig?.[key]) return { label: 'Matched', tone: 'green' };
      if (this.map[key] === this.sure._orig?.[key]) return { label: 'Guessed: check it', tone: 'amber' };
      return { label: 'Your choice', tone: 'blue' };
    },
    problemText(p) {
      const label = k => this.fieldRows.find(f => f.key === k)?.label || k;
      if (p.keys.length > 1) { const c = this.cols.find(x => x.id === this.map[p.keys[0]]); return `Column ${c ? `${c.letter} · ${c.label}` : ''} is matched to ${p.keys.map(label).join(' and ')}. Pick one.`; }
      return p.text;
    },
    async getTemplate() {
      try { download('inventory-template.xlsx', await templateFile(this.settings)); if (this.step < 2) this.step = 2; }
      catch (e) { this.error = e.message; }
    },
    pickFile(e) { const f = e.target.files?.[0]; e.target.value = ''; if (f) this.readIt(f); },
    dropFile(e) { this.dragOver = false; const f = e.dataTransfer.files?.[0]; if (f) this.readIt(f); },
    async readIt(f) {
      this.error = ''; this.busy = true;
      try {
        const sheets = (await readFile(f)).map(s => ({ ...s, table: findTable(s.aoa), use: false }));
        const first = sheets.find(s => s.table);
        if (!first) throw new Error('No item table was found in this file: no row with headings like Name / Description, Qty or Price. Check it, or use our template.');
        first.use = true;
        this.sheets = sheets; this.fileName = f.name; this.step = 3;
        this.guess();
      } catch (e) { this.error = e.message || 'Could not read this file.'; }
      this.busy = false;
    },
    guess() {
      const g = guessMap(this.cols, this.stores);
      this.map = g.map; this.sure = { ...g.sure, _orig: { ...g.map } };
      this.opts.catSource = g.map.category ? 'column' : this.sections.length ? 'section' : 'one';
    },
    onSheets() { if (this.used.length && !this.cols.some(c => c.id === this.map.name)) this.guess(); },
    check() {
      const raw = extractRows(this.used, this.map, { ...this.opts, oneCat: this.opts.catSource === 'one' ? this.opts.defaultCat : '', stores: this.stores });
      if (!raw.length) { this.error = 'No item rows were found under the heading. Check the Name column.'; return; }
      this.error = '';
      this.rows = checkRows(raw, this.settings, this.items, { missingCat: this.opts.catSource === 'one' ? 'default' : this.opts.missingCat, defaultCat: this.opts.defaultCat });
      // Other sheets laid out differently: say which of their columns were used
      this.sheetNotes = this.used.slice(1).map(s => {
        const c = sheetColumns(s.table, this.map, this.stores), guessed = Object.entries(c).filter(([, v]) => v.from === 'guess');
        return guessed.length ? `${s.name} has different headings, so its closest columns were used: ${guessed.map(([k, v]) => `${this.fieldRows.find(f => f.key === k)?.label} ← ${v.label}`).join(', ')}.` : '';
      }).filter(Boolean);
      this.kind = this.countOf('error') ? 'error' : 'all';
      this.step = 4;
    },
    reset() { this.sheets = []; this.rows = []; this.fileName = ''; this.step = 2; this.result = null; this.error = ''; },
    async doImport() {
      this.error = ''; this.busy = true; this.step = 5;
      try {
        this.result = await importUpload(me, this.rows, this.fileName, this.settings, this.items, (d, t) => { this.progress = `${d} / ${t}`; });
        const [s, items] = await Promise.all([loadSettings(), loadItems()]); this.settings = s; this.items = items;
        this.step = 6; toast('Imported');
      } catch (e) { this.error = e.code ? friendlyError(e, 'import the items') : e.message; this.step = 4; }
      this.busy = false; this.progress = '';
    },
    pickPhotos(e) { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) this.savePhotos(fs); },
    dropPhotos(e) { this.photoOver = false; const fs = [...(e.dataTransfer.files || [])]; if (fs.length) this.savePhotos(fs); },
    async savePhotos(files) {
      this.error = '';
      const { matched, unmatched } = matchPhotos(files, this.items);
      this.photo = { busy: true, done: 0, total: matched.length, saved: 0, unmatched: unmatched.map(f => f.name) };
      try {
        const r = await applyPhotos(me, matched, d => { this.photo.done = d; });
        this.photo.saved = r.saved; this.photo.unmatched.push(...r.failed.map(f => `${f.name} (can't be read)`));
        this.items = await loadItems();
        toast(`${r.saved} photo${r.saved === 1 ? '' : 's'} saved`);
      } catch (e) { this.error = e.code ? friendlyError(e, 'save the photos') : e.message; }
      this.photo.busy = false;
    }
  }
};
</script>

<style scoped>
.invu-crumb { font-size: 13px; margin-bottom: 12px; }
.invu-steps { list-style: none; margin: 0 0 20px; padding: 0; display: flex; gap: 22px; flex-wrap: wrap; }
.invu-steps li { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--muted); }
.invu-steps .dot { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; background: var(--chip); color: var(--text-2); }
.invu-steps li.done .dot { background: var(--green); color: #fff; }
.invu-steps li.on { color: var(--text); font-weight: 600; }
.invu-steps li.on .dot { background: var(--accent); color: #fff; }
.invu-cols { display: flex; gap: 24px; flex-wrap: wrap; align-items: flex-start; }
.invu-main { flex: 999 1 640px; min-width: 0; display: grid; gap: 16px; }
.invu-side { flex: 1 1 300px; min-width: 0; display: grid; gap: 16px; }
.invu-card { display: grid; gap: 10px; }
.invu-card.small { font-size: 13px; color: var(--text-2); }
.invu-drop { border: 1.5px dashed var(--accent); background: var(--accent-soft); border-radius: 12px; padding: 28px; display: grid; gap: 10px; justify-items: center; text-align: center; }
.invu-drop.over { background: color-mix(in srgb, var(--accent) 16%, var(--surface)); }
.invu-drop.small-drop { padding: 16px; }
.invu-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.invu-block { display: grid; gap: 8px; }
.invu-sheet { display: flex; gap: 10px; align-items: center; padding: 6px 0; }
.invu-sheet.none { opacity: .6; }
.invu-map td { padding: 8px 12px; vertical-align: middle; }
.invu-map select { min-width: 240px; max-width: 100%; }
.invu-req { margin-left: 6px; font-size: 11px; font-weight: 600; color: var(--red); }
.invu-unused { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.invu-radio { display: flex; gap: 8px; align-items: center; font-size: 14px; }
.invu-inline { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.invu-inline .input { max-width: 260px; }
.invu-newcat { margin-left: 6px; }
.pills { display: flex; gap: 6px; flex-wrap: wrap; }
tr.bad td { background: var(--red-soft); }
.small { font-size: 12px; }
.mono { font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
.invu-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.invu-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.invu-photos { display: grid; gap: 8px; border-top: 1px solid var(--line); padding-top: 16px; }
.invu-match { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; font-size: 13px; }
.invu-match .warn { color: var(--amber); font-weight: 600; }
.invu-bar { flex-basis: 100%; height: 8px; border-radius: 999px; background: var(--chip); overflow: hidden; }
.invu-bar i { display: block; height: 100%; background: var(--green); }
</style>
