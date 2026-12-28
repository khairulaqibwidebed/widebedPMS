<template>
  <!-- The list -->
  <div class="modal-back" v-if="!t" @click.self="$emit('close')" v-esc="() => $emit('close')">
    <div class="modal rt-list" role="dialog" aria-label="Receipt templates">
      <div class="rt-head"><h2>Receipt templates</h2><button type="button" class="rt-x" aria-label="Close" @click="$emit('close')">×</button></div>
      <p class="help">For owner payments only. The default is used unless a payment picks another one; other receipts never change.</p>
      <button type="button" class="rt-row" :disabled="opening || loading" @click="editStandard">
        <span><b>Widebed (standard) <span class="pill grey">Default</span></b><small>{{ std ? `Changed: ${std.fileName}` : 'Built in. Open to change it' }}</small></span><span aria-hidden="true">›</span></button>
      <p class="help loading-line" v-if="loading">Loading…</p>
      <button type="button" class="rt-row" v-for="x in list" :key="x.id" :disabled="opening" @click="edit(x)">
        <span><b>{{ x.name }}</b><small>{{ x.fileName }} · {{ x.fields.length }} field{{ x.fields.length === 1 ? '' : 's' }} placed</small></span><span aria-hidden="true">›</span></button>
      <div class="notice error" v-if="err" role="alert">{{ err }}</div>
      <div class="modal-foot">
        <button type="button" class="btn" @click="$emit('close')">Close</button>
        <label class="btn btn-primary rt-file">{{ opening ? 'Opening…' : 'Upload PDF' }}<input type="file" accept="application/pdf,.pdf" :disabled="opening || loading" @change="pick($event, false)"></label>
      </div>
    </div>
  </div>

  <!-- The editor: fields on the left, the PDF with sample values in the middle -->
  <div class="modal-back rt-back" v-else v-esc="close">
    <div class="modal rt-editor" role="dialog" aria-label="Edit receipt template">
      <header class="rt-top">
        <button type="button" class="rt-x" aria-label="Back to the list" @click="close">‹</button>
        <div class="rt-title">
          <input class="rt-name" v-model="t.name" :maxlength="NAME_MAX" :readonly="t.id === 'default'" placeholder="Template name" aria-label="Template name">
          <small>{{ t.fileName }} · {{ placedCount }} of {{ FIELDS.length }} fields placed{{ dirty ? ' · Unsaved changes' : '' }}</small>
        </div>
        <div class="rt-more">
          <button type="button" class="btn" aria-label="More" :aria-expanded="more" @click="more = !more">⋯</button>
          <div class="rt-menu" v-if="more">
            <label class="rt-file">Replace PDF<input type="file" accept="application/pdf,.pdf" @change="pick($event, true)"></label>
            <button type="button" class="del" v-if="t.id && (t.id !== 'default' || std)" @click="remove">{{ t.id === 'default' ? 'Back to the built-in receipt' : 'Delete template' }}</button>
          </div>
        </div>
        <button type="button" class="btn" :disabled="previewing" @click="preview">{{ previewing ? 'Making…' : 'Preview PDF' }}</button>
        <button type="button" class="btn btn-primary" :disabled="saving || !dirty || !t.name.trim()" @click="save">{{ saving ? 'Saving…' : 'Save template' }}</button>
      </header>
      <div class="notice error rt-err" v-if="err" role="alert">{{ err }}</div>
      <div class="rt-main">
        <aside class="rt-side">
          <p class="help rt-narrow">Placing fields needs a wider screen, such as a computer.</p>
          <h4>Numbering</h4>
          <div class="rt-num">
            <label>Prefix<input class="input" v-model="t.prefix" maxlength="12" placeholder="e.g. CSS"></label>
            <label>Next number<input class="input" v-model.trim="num" inputmode="numeric" maxlength="12" placeholder="e.g. 72323"></label>
          </div>
          <p class="help">{{ num ? `The next receipt prints ${(t.prefix || '').trim()}${num}.` : 'Leave the number empty to use the usual RC numbers.' }}</p>
          <h4>Payment for list</h4>
          <div class="rt-pay" v-for="(o, i) in t.payFor" :key="i">
            <input class="input" v-model="o.name" maxlength="120" placeholder="e.g. Admin fee" aria-label="Payment for">
            <label><input type="checkbox" v-model="o.sst"> SST</label>
            <label><input type="checkbox" v-model="o.reno"> Reno</label>
            <input class="input rt-pct" type="number" min="0" max="100" v-model="o.pct" :disabled="!o.reno" placeholder="%" aria-label="Usual percentage">
            <button type="button" class="rt-x" aria-label="Remove" @click="t.payFor.splice(i, 1)">×</button>
          </div>
          <button type="button" class="btn btn-sm rt-add" @click="t.payFor.push({ name: '', sst: false, reno: false, pct: '' })">+ Add</button>
          <div class="rt-num">
            <label>SST %<input class="input" type="number" min="0" max="100" v-model="t.sstRate"></label>
            <label>Max charges per receipt<input class="input" type="number" min="1" max="8" v-model="t.maxLines"></label>
          </div>
          <p class="help">Owner payments with this template choose from this list. Items ticked SST are labelled with the rate in the list; each charge on a payment has its own "Add SST" tick. Reno items can be billed as a % of the renovation cost; the box is the usual %.</p>
          <template v-for="g in groups" :key="g.name">
            <h4>{{ g.name }}</h4>
            <button type="button" class="rt-field" v-for="f in g.fields" :key="f.k" :class="{ on: cur?.k === f.k, free: !count(f.k) }"
              draggable="true" @dragstart="$event.dataTransfer.setData('text/plain', f.k)" @click="choose(f)">
              <span class="rt-grip" aria-hidden="true">⋮⋮</span><span class="rt-f"><b>{{ f.label }}</b><small>{{ f.sample.trim().split('\n')[0] }}</small></span>
              <i>{{ !count(f.k) ? 'Add' : count(f.k) === 1 ? 'Placed' : `Placed x${count(f.k)}` }}</i></button>
          </template>
          <p class="help">Drag a field onto the page, or click it. To print one twice (a duplicate copy), drag it on again.</p>
        </aside>
        <section class="rt-canvas">
          <div class="rt-scroll" ref="scroll" @pointerdown.self="sel = -1" @wheel="wheel">
            <div class="rt-page" ref="page" :style="pageStyle" @dragover.prevent @drop.prevent="drop" @pointerdown="bare">
              <canvas ref="canvas"></canvas>
              <div class="rt-box" v-for="x in onPage" :key="x.i" :class="{ sel: sel === x.i }" :style="boxStyle(x.f)" tabindex="0"
                :aria-label="meta(x.f.k).label" @focus="sel = x.i" @pointerdown="grab($event, x.i, 'move')" @keydown="key($event, x.i)">
                <span v-for="(l, n) in rowsOf(x.f.k)" :key="n" :style="rowStyle(x.f)">{{ l || ' ' }}</span>
                <b class="rt-handle" v-if="sel === x.i" @pointerdown.stop="grab($event, x.i, 'size')"></b>
              </div>
              <i class="rt-guide v" v-if="guide.x != null" :style="{ left: `${guide.x * scale}px` }"></i>
              <i class="rt-guide h" v-if="guide.y != null" :style="{ top: `${guide.y * scale}px` }"></i>
              <div class="rt-bar" v-if="cur" :style="barStyle" @pointerdown.stop>
                <select class="rt-font" :value="cur.f || ''" aria-label="Font" @change="setFont($event.target.value)"><option v-for="o in FONTS" :key="o.v" :value="o.v">{{ o.label }}</option></select>
                <button type="button" title="Use this font on every field" @click="allFonts">All</button><em></em>
                <button type="button" aria-label="Smaller text" @click="size(-0.5)">A−</button><b>{{ cur.s }}</b><button type="button" aria-label="Bigger text" @click="size(0.5)">A+</button><em></em>
                <button type="button" v-for="a in ALIGNS" :key="a.v" :class="{ on: cur.a === a.v }" @click="cur.a = a.v">{{ a.label }}</button><em></em>
                <button type="button" :class="{ on: cur.b }" aria-label="Bold" @click="cur.b = !cur.b"><b>B</b></button><em></em>
                <button type="button" class="del" @click="drop1(sel)">Remove</button>
              </div>
            </div>
          </div>
          <div class="rt-tools">
            <button type="button" aria-label="Zoom out" @click="setZoom(zoom - 0.25)">−</button><b>{{ Math.round(zoom * 100) }}%</b><button type="button" aria-label="Zoom in" @click="setZoom(zoom + 0.25)">+</button>
            <template v-if="pages.length > 1"><em></em><button type="button" aria-label="Previous page" :disabled="!page" @click="turn(-1)">‹</button><span>Page {{ page + 1 }} of {{ pages.length }}</span><button type="button" aria-label="Next page" :disabled="page === pages.length - 1" @click="turn(1)">›</button></template>
            <em></em><span>Sample values shown. Drag to move (it snaps; hold Alt to place freely), pull the handle to set the width. Ctrl + wheel or Ctrl −/+ zooms.</span>
          </div>
        </section>
      </div>
    </div>
  </div>
  <FileViewer ref="viewer" />
</template>

<script>
// Offline Payments > Settings > Receipt templates (23 Dec 2026). Directors, or the "Receipt templates" tick.
import { markRaw } from 'vue';
import FileViewer from '@/components/FileViewer.vue';
import { FIELDS, FONTS, LINE, ROW, sampleValues, standardFields, drawOnTemplate } from '@/lib/receipt-template-pdf.js';
import { NAME_MAX, FIELD_MAX, loadTemplates, loadTemplateFile, loadNextNo, readUpload, saveTemplate, deleteTemplate } from '@/lib/receipt-templates.js';
import { snapTargets, nearest } from '@/lib/receipt-snap.js';
import { buildReceiptPdf } from '@/lib/receipt-pdf.js';
import { openPdf, readPages } from '@/lib/agreements/pdf.js';
import { loadPdfKit } from '@/lib/statement-pdf.js';
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';

const ALIGNS = [{ v: 'l', label: 'Left' }, { v: 'c', label: 'Centre' }, { v: 'r', label: 'Right' }];
const SNAP = 6;   // screen pixels
const r1 = v => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export default {
  components: { FileViewer },
  emits: ['close', 'changed'],
  data() { return { guide: {}, lastFont: '', FONTS, FIELDS, NAME_MAX, ALIGNS, list: [], std: null, picked: false, num: '', savedNum: '', loading: true, opening: false, saving: false, previewing: false, more: false, err: '',
    t: null, upload: null, bytes: null, pdf: null, pages: [], page: 0, zoom: 1, sel: -1, start: '' }; },
  computed: {
    groups() { return [...new Set(FIELDS.map(f => f.group))].map(name => ({ name, fields: FIELDS.filter(f => f.group === name) })); },
    cur() { return this.t && this.sel >= 0 && this.t.fields[this.sel]?.p === this.page ? this.t.fields[this.sel] : null; },
    onPage() { return this.t.fields.map((f, i) => ({ f, i })).filter(x => x.f.p === this.page); },
    placedCount() { return new Set(this.t.fields.map(f => f.k)).size; },
    dirty() { return this.picked || this.num !== this.savedNum || this.snap(this.t) !== this.start; },
    // Screen pixels per PDF point: 100% shows an A4 page about 600px wide
    scale() { return this.zoom * 600 / 595; },
    pageStyle() { const p = this.pages[this.page]; return p ? { width: `${p.w * this.scale}px`, height: `${p.h * this.scale}px` } : {}; },
    barStyle() {
      const f = this.cur, p = this.pages[this.page], k = this.scale, top = f.y * k - 44;
      return { left: `${clamp(f.x * k, 0, p.w * k - 450)}px`, top: `${top < 0 ? (f.y + f.s * LINE) * k + 8 : top}px` };
    }
  },
  async created() {
    try {
      const all = await loadTemplates();
      this.std = all.find(x => x.id === 'default') || null;
      this.list = all.filter(x => x.id !== 'default');
    } catch (e) { this.err = friendlyError(e, 'load the templates'); }
    this.loading = false;
  },
  mounted() { addEventListener('keydown', this.zoomKey); },
  beforeUnmount() { removeEventListener('keydown', this.zoomKey); this.stopDrag?.(); this.pdf?.destroy(); },
  methods: {
    meta(k) { return FIELDS.find(f => f.k === k) || { label: k, sample: k, w: 100 }; },
    snap(t) { return JSON.stringify([t.name, t.fields, t.prefix || '', t.payFor, String(t.sstRate), String(t.maxLines)]); },
    rowsOf(k) { const m = this.meta(k); return m.multi ? m.sample.split('\n') : [m.sample]; },
    // Each row is as high as a single field; the rest of the row pitch is the gap under it
    rowStyle(f) { return { height: `${f.s * LINE * this.scale}px`, marginBottom: `${(ROW - f.s * LINE) * this.scale}px` }; },
    count(k) { return this.t.fields.filter(f => f.k === k).length; },
    boxStyle(f) {
      const k = this.scale;
      return { left: `${f.x * k}px`, top: `${f.y * k}px`, width: `${f.w * k}px`, height: `${((this.rowsOf(f.k).length - 1) * ROW + f.s * LINE) * k}px`, lineHeight: `${f.s * LINE * k}px`,
        fontSize: `${f.s * k}px`, fontFamily: FONTS.find(o => o.v === (f.f || ''))?.css, fontWeight: f.b ? 700 : 400, textAlign: f.a === 'r' ? 'right' : f.a === 'c' ? 'center' : 'left' };
    },
    async edit(x) {
      this.opening = true; this.err = '';
      try {
        const bytes = await loadTemplateFile(x.fileId), next = x.numbered ? await loadNextNo(x.id) : null;
        await this.show({ ...x, fields: x.fields.map(f => ({ ...f })) }, bytes, await readPages(bytes), null);
        this.num = this.savedNum = next ? String(next).padStart(x.digits || 1, '0') : '';
      } catch (e) { this.err = friendlyError(e, 'open the template'); }
      this.opening = false;
    },
    // The default row: the saved change, or the built-in receipt as a blank PDF with its fields already on it
    async editStandard() {
      if (this.std) return this.edit(this.std);
      this.opening = true; this.err = '';
      try {
        const bytes = await buildReceiptPdf(Object.fromEntries(FIELDS.map(f => [f.k, '']))), pages = await readPages(bytes);
        const fileName = 'Widebed standard receipt.pdf';
        await this.show({ id: 'default', name: 'Widebed (standard)', fileName, fields: standardFields() }, bytes, pages, { bytes, name: fileName, pages });
      } catch (e) { this.err = friendlyError(e, 'open the standard receipt'); }
      this.opening = false;
    },
    async pick(e, replace) {
      const file = e.target.files?.[0]; e.target.value = ''; this.more = false;
      if (!file) return;
      this.opening = true; this.err = '';
      try {
        const up = await readUpload(file);
        const t = replace ? { ...this.t, fileName: up.name, fields: this.t.fields.filter(f => f.p < up.pages.length) }
          : { name: up.name.replace(/\.pdf$/i, '').slice(0, NAME_MAX), fileName: up.name, fields: [] };
        await this.show(t, up.bytes, up.pages, up, replace);
        this.picked = true;
      } catch (x) { this.err = x.message || String(x); }
      this.opening = false;
    },
    async show(t, bytes, pages, upload, keepStart = false) {
      this.pdf?.destroy();
      this.pdf = markRaw(await openPdf(bytes));
      this.bytes = markRaw(bytes); this.pages = pages; this.upload = upload ? markRaw(upload) : null; this.picked = false; this.page = 0; this.sel = -1; this.more = false; this.zoom = 1;
      this.words = {};   // printed text per page, read on the first drag
      this.readWords();
      this.t = { ...t, payFor: (t.payFor || []).map(o => ({ ...o })), sstRate: t.sstRate ?? 8, maxLines: t.maxLines || 5 };
      t = this.t;
      if (!keepStart) { this.start = this.snap(t); this.num = this.savedNum = ''; }
      this.draw();
    },
    async draw() {
      await this.$nextTick();
      const canvas = this.$refs.canvas, doc = this.pdf, turn = this.turnNo = (this.turnNo || 0) + 1;
      if (!canvas || !doc) return;
      const page = await doc.getPage(this.page + 1), ratio = window.devicePixelRatio || 1;
      const vp = page.getViewport({ scale: this.scale * ratio });
      // Drawn off screen first: two quick zooms must not draw on one canvas at once
      const off = document.createElement('canvas');
      off.width = vp.width; off.height = vp.height;
      await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
      if (turn !== this.turnNo) return;
      canvas.width = off.width; canvas.height = off.height;
      canvas.getContext('2d').drawImage(off, 0, 0);
    },
    // Where the PDF's own words sit, so fields can line up with them
    async readWords() {
      const doc = this.pdf, n = this.page;
      if (!doc || this.words[n]) return;
      try {
        const page = await doc.getPage(n + 1), view = page.getViewport({ scale: 1 }), text = await page.getTextContent();
        if (doc !== this.pdf) return;
        this.words[n] = text.items.filter(i => i.str?.trim()).map(i => {
          const [x, base] = view.convertToViewportPoint(i.transform[4], i.transform[5]);
          return { x, base, w: i.width };
        });
      } catch (e) { console.warn('Template text:', e.message); }
    },
    // The lines field i can snap to on this page: printed words and every row of the other fields
    targets(i) {
      const boxes = [...(this.words[this.page] || [])];
      this.t.fields.forEach((f, n) => {
        if (n !== i && f.p === this.page) this.rowsOf(f.k).forEach((_, row) => boxes.push({ x: f.x, w: f.w, base: f.y + row * ROW + f.s * 1.05 }));
      });
      return snapTargets(boxes, this.pages[this.page].w);
    },
    // at = the mouse position: that spot on the page stays under the pointer
    async setZoom(to, at) {
      const next = clamp(Math.round(to * 100) / 100, 0.5, 4), el = this.$refs.page, box = this.$refs.scroll;
      if (next === this.zoom) return;
      const was = at && el.getBoundingClientRect(), fx = was && (at.x - was.left) / was.width, fy = was && (at.y - was.top) / was.height;
      this.zoom = next;
      this.draw();
      if (!was) return;
      await this.$nextTick();
      const now = el.getBoundingClientRect();
      box.scrollLeft += now.left + fx * now.width - at.x; box.scrollTop += now.top + fy * now.height - at.y;
    },
    // Ctrl + wheel and Ctrl -/+/0 zoom the page instead of the whole browser
    wheel(e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
    },
    zoomKey(e) {
      if (!(e.ctrlKey || e.metaKey) || !this.$refs.page || this.$refs.viewer?.file) return;
      const to = { '+': this.zoom + 0.25, '=': this.zoom + 0.25, '-': this.zoom - 0.25, _: this.zoom - 0.25, 0: 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); this.setZoom(to);
    },
    turn(by) { this.page += by; this.sel = -1; this.draw(); this.readWords(); },
    // A field put on the page, its middle-left at (x, y) points
    add(k, x, y) {
      if (this.t.fields.length >= FIELD_MAX) { this.err = `At most ${FIELD_MAX} fields.`; return; }
      const p = this.pages[this.page], w = Math.min(this.meta(k).w, p.w), s = 9;
      this.t.fields.push({ k, p: this.page, x: r1(clamp(x, 0, p.w - w)), y: r1(clamp(y - s * LINE / 2, 0, p.h - s * LINE)), w, s, a: this.meta(k).a || 'l', b: false, ...(this.lastFont ? { f: this.lastFont } : {}) });
      this.sel = this.t.fields.length - 1;
    },
    // Clicked in the list: go to the placed one, or put it in the middle of what is on screen
    choose(f) {
      const i = this.t.fields.findIndex(x => x.k === f.k);
      if (i >= 0) { const p = this.t.fields[i].p; if (p !== this.page) { this.page = p; this.draw(); this.readWords(); } this.sel = i; return; }
      const box = this.$refs.page.getBoundingClientRect(), view = this.$refs.scroll.getBoundingClientRect();
      this.add(f.k, (view.left + view.width / 2 - box.left) / this.scale - f.w / 2, (view.top + view.height / 2 - box.top) / this.scale);
    },
    drop(e) {
      const k = e.dataTransfer.getData('text/plain');
      if (!FIELDS.some(f => f.k === k)) return;
      const box = this.$refs.page.getBoundingClientRect();
      this.add(k, (e.clientX - box.left) / this.scale, (e.clientY - box.top) / this.scale);
    },
    bare(e) { if (e.target === this.$refs.canvas) this.sel = -1; },
    grab(e, i, mode) {
      if (e.button) return;
      e.preventDefault(); this.sel = i; e.currentTarget.focus?.();
      const f = this.t.fields[i], p = this.pages[this.page], from = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, fw: f.w };
      const lines = this.targets(i);
      const move = ev => {
        const dx = (ev.clientX - from.x) / this.scale, dy = (ev.clientY - from.y) / this.scale, reach = ev.altKey ? -1 : SNAP / this.scale;
        if (mode === 'size') {
          const w = from.fw + dx, hit = nearest([f.x + w], lines.xs, reach);
          f.w = r1(clamp(w + (hit?.d || 0), 20, p.w - f.x));
          this.guide = { x: hit?.at };
        } else {
          const x = from.fx + dx, y = from.fy + dy;
          const across = nearest([x, x + f.w / 2, x + f.w], lines.xs, reach), down = nearest([y + f.s * 1.05], lines.ys, reach);
          f.x = r1(clamp(x + (across?.d || 0), 0, p.w - f.w)); f.y = r1(clamp(y + (down?.d || 0), 0, p.h - f.s * LINE));
          this.guide = { x: across?.at, y: down?.at };
        }
      };
      this.stopDrag = () => { this.guide = {}; removeEventListener('pointermove', move); removeEventListener('pointerup', this.stopDrag); removeEventListener('pointercancel', this.stopDrag); };
      addEventListener('pointermove', move); addEventListener('pointerup', this.stopDrag); addEventListener('pointercancel', this.stopDrag);
    },
    // Arrow keys nudge (with Shift: 10 points), Delete removes
    key(e, i) {
      const f = this.t.fields[i], p = this.pages[this.page], n = e.shiftKey ? 10 : 0.5;
      const step = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
      if (step) { e.preventDefault(); f.x = r1(clamp(f.x + step[0], 0, p.w - f.w)); f.y = r1(clamp(f.y + step[1], 0, p.h - f.s * LINE)); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.drop1(i); }
    },
    setFont(v) { this.cur.f = v; this.lastFont = v; },
    allFonts() { const v = this.cur.f || ''; this.t.fields.forEach(f => { f.f = v; }); this.lastFont = v; },
    size(by) { this.cur.s = clamp(this.cur.s + by, 6, 36); },
    drop1(i) { this.t.fields.splice(i, 1); this.sel = -1; },
    async preview() {
      this.previewing = true; this.err = '';
      try {
        const out = await drawOnTemplate(await loadPdfKit(), this.bytes, this.t.fields, sampleValues());
        this.$refs.viewer.openLocal(new Blob([out], { type: 'application/pdf' }), `${this.t.name || 'Receipt'} (sample).pdf`);
      } catch (e) { this.err = friendlyError(e, 'make the preview'); }
      this.previewing = false;
    },
    async close() {
      if (this.saving) return;
      if (this.more) { this.more = false; return; }
      if (this.dirty && !await askConfirm({ title: 'Discard your changes?', message: 'The template is not saved.', confirmText: 'Discard', danger: true })) return;
      this.t = null; this.upload = null; this.picked = false; this.err = '';
    },
    async save() {
      if (!this.t.fields.length && !await askConfirm({ title: 'No fields placed', message: 'Receipts from this template will be your PDF with nothing written on it. Save anyway?', confirmText: 'Save anyway' })) return;
      const num = this.num;
      if (num && !(/^\d+$/.test(num) && Number(num) > 0)) { this.err = 'The next number must be digits only, for example 72323.'; return; }
      this.saving = true; this.err = '';
      try {
        // Zeros at the front are kept (00123); the count is only written when the number was changed here
        const changed = num !== this.savedNum;
        const t = { ...this.t, numbered: !!num, digits: changed ? num.length : this.t.digits };
        const saved = await saveTemplate(useSession(), t, this.upload, changed && num ? Number(num) : null);
        this.savedNum = num;
        this.t = { ...saved, fields: saved.fields.map(f => ({ ...f })), payFor: saved.payFor.map(o => ({ ...o })) }; this.upload = null; this.picked = false;
        this.start = this.snap(this.t);
        if (saved.id === 'default') this.std = saved;
        else {
          this.list = [...this.list.filter(x => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name));
        }
        this.$emit('changed');
        toast.ok('Receipt template saved');
      } catch (e) { this.err = friendlyError(e, 'save the template'); }
      this.saving = false;
    },
    async remove() {
      this.more = false;
      const std = this.t.id === 'default';
      if (!await askConfirm(std
        ? { title: 'Back to the built-in receipt?', message: 'Your changes to the default are removed. Receipts already made stay as they are.', confirmText: 'Use the built-in one', danger: true }
        : { title: 'Delete this template?', message: 'Receipts already made with it stay as they are. A payment that still uses it cannot get a new receipt until another template is picked.', confirmText: 'Delete', danger: true })) return;
      try {
        await deleteTemplate(useSession(), this.t);
        if (std) this.std = null;
        else this.list = this.list.filter(x => x.id !== this.t.id);
        this.$emit('changed');
        this.t = null; this.upload = null; this.picked = false; toast.ok(std ? 'Back to the built-in receipt' : 'Template deleted');
      } catch (e) { this.err = friendlyError(e, 'delete the template'); }
    }
  }
};
</script>

<style scoped>
@font-face { font-family: 'Carlito'; src: url('/fonts/Carlito-Regular.ttf') format('truetype'); font-weight: 400; }
@font-face { font-family: 'Carlito'; src: url('/fonts/Carlito-Bold.ttf') format('truetype'); font-weight: 700; }
.rt-list { max-width: 30rem; }
.rt-head { display: flex; justify-content: space-between; align-items: center; }
.rt-head h2 { margin: 0; }
.rt-x { border: 0; background: transparent; font-size: 1.5rem; line-height: 1; color: var(--muted); cursor: pointer; min-width: 2.25rem; min-height: 2.25rem; }
.rt-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; width: 100%; text-align: left; border: 1px solid var(--border); border-radius: 0.875rem; background: var(--surface); color: var(--text); padding: 0.75rem 1rem; margin-top: 0.5rem; cursor: pointer; font: inherit; }
.rt-row.fixed { cursor: default; }
.rt-row:not(.fixed):hover { border-color: var(--accent); }
.rt-row small { display: block; color: var(--muted); overflow-wrap: anywhere; }
.rt-file { position: relative; cursor: pointer; }
.rt-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }

.modal-back.rt-back { padding: 0.75rem; align-items: stretch; overflow: hidden; }
.modal.rt-editor { max-width: none; height: 100%; padding: 0; display: flex; flex-direction: column; overflow: hidden; }
.rt-top { display: flex; align-items: center; gap: 0.625rem; padding: 0.625rem 1rem; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.rt-title { flex: 1; min-width: 12rem; }
.rt-name { border: 1px solid transparent; border-radius: 0.5rem; background: transparent; color: var(--text); font: 700 1.0625rem var(--font-display, inherit); width: 100%; max-width: 26rem; padding: 0.125rem 0.375rem; }
.rt-name:hover, .rt-name:focus { border-color: var(--border); }
.rt-title small { display: block; color: var(--muted); padding: 0 0.375rem; overflow-wrap: anywhere; }
.rt-more { position: relative; }
.rt-menu { position: absolute; right: 0; top: calc(100% + 0.375rem); z-index: 5; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; box-shadow: 0 10px 30px rgba(0,0,0,.18); padding: 0.375rem; min-width: 11rem; display: grid; }
.rt-menu > * { border: 0; background: transparent; text-align: left; font: inherit; color: var(--text); padding: 0.5rem 0.75rem; border-radius: 0.5rem; }
.rt-menu > *:hover { background: var(--hover); }
.rt-menu .del { color: var(--danger); cursor: pointer; }
.rt-err { margin: 0.5rem 1rem; }
.rt-main { flex: 1; min-height: 0; display: flex; }
.rt-side { width: clamp(17.5rem, 30vw, 27rem); flex: none; overflow-y: auto; border-right: 1px solid var(--border); padding: 0.25rem 0.75rem 1rem; }
.rt-side h4 { margin: 0.875rem 0.375rem 0.25rem; font-size: 0.6875rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.rt-field { display: flex; align-items: center; gap: 0.625rem; width: 100%; text-align: left; border: 1px solid transparent; border-radius: 0.625rem; background: transparent; color: var(--text); font: inherit; padding: 0.3125rem 0.5rem; cursor: grab; }
.rt-field:hover { background: var(--hover); }
.rt-field.free { border: 1px dashed var(--border); margin: 0.1875rem 0; }
.rt-field.on { background: var(--accent-soft); border-color: var(--accent); }
.rt-grip { color: var(--muted); letter-spacing: -0.2em; }
.rt-f { flex: 1; min-width: 0; }
.rt-f b { display: block; font-size: 0.8438rem; font-weight: 600; }
.rt-f small { display: block; color: var(--muted); font-size: 0.75rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-field i { font-style: normal; font-size: 0.6875rem; border-radius: 99px; padding: 0.0625rem 0.5rem; background: var(--green-soft); color: var(--green); white-space: nowrap; }
.rt-field.free i { background: var(--chip); color: var(--muted); }
.rt-num { display: grid; grid-template-columns: 5.5rem 1fr; gap: 0.5rem; padding: 0 0.375rem; }
.rt-num label { display: grid; align-content: end; gap: 0.25rem; font-size: 0.75rem; color: var(--muted); }
.rt-num .input { min-width: 0; width: 100%; }
.rt-pay { display: flex; align-items: center; gap: 0.375rem; padding: 0 0.375rem; margin-bottom: 0.375rem; }
.rt-pay .input { flex: 1; min-width: 0; }
.rt-pay label { display: flex; align-items: center; gap: 0.25rem; font-size: 0.75rem; }
.rt-pay .input.rt-pct { flex: none; width: 3.5rem; padding-left: 0.5rem; padding-right: 0.25rem; }
.rt-add { margin: 0 0.375rem 0.625rem; }
.rt-narrow { display: none; }
.rt-canvas { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--bg); }
.rt-scroll { flex: 1; overflow: auto; padding: 1.5rem; display: flex; }
/* The page stays white in dark mode: it is paper */
.rt-page { position: relative; flex: none; margin: auto; background: #fff; box-shadow: 0 8px 30px rgba(0,0,0,.18); }
.rt-page canvas { display: block; width: 100%; height: 100%; }
.rt-box { position: absolute; color: #000; font-family: Helvetica, Arial, sans-serif; white-space: nowrap; outline: 1px dashed #E0907C; background: rgba(194,69,43,.06); cursor: move; touch-action: none; user-select: none; font-variant-ligatures: none; }
.rt-box span { display: block; overflow: hidden; text-overflow: ellipsis; }
.rt-box.sel { outline: 1.5px solid #C2452B; background: rgba(194,69,43,.12); z-index: 2; }
.rt-guide { position: absolute; pointer-events: none; z-index: 3; background: #2F6FED; }
.rt-guide.v { top: 0; bottom: 0; width: 1px; }
.rt-guide.h { left: 0; right: 0; height: 1px; }
.rt-handle { position: absolute; right: -7px; top: 50%; width: 12px; height: 12px; margin-top: -6px; background: #fff; border: 1.5px solid #C2452B; border-radius: 3px; cursor: ew-resize; }
.rt-bar { position: absolute; z-index: 3; display: flex; align-items: center; gap: 0.25rem; background: #1B2330; color: #fff; border-radius: 0.625rem; padding: 0.25rem 0.5rem; font-size: 0.8125rem; box-shadow: 0 8px 20px rgba(0,0,0,.3); white-space: nowrap; }
.rt-font { background: #1B2330; color: inherit; border: 1px solid rgba(255,255,255,.25); border-radius: 0.375rem; font: inherit; padding: 0.125rem 0.25rem; }
.rt-bar button { border: 0; background: transparent; color: inherit; font: inherit; padding: 0.25rem 0.375rem; border-radius: 0.375rem; cursor: pointer; }
.rt-bar button:hover, .rt-bar button.on { background: rgba(255,255,255,.16); }
.rt-bar .del { color: #FFB4A4; }
.rt-bar em, .rt-tools em { width: 1px; height: 1rem; background: currentColor; opacity: 0.2; }
.rt-tools { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 0.625rem; padding: 0.5rem; border-top: 1px solid var(--border); background: var(--surface); color: var(--text-2); font-size: 0.8125rem; }
.rt-tools button { border: 0; background: transparent; color: inherit; font-size: 1rem; min-width: 1.75rem; cursor: pointer; }
@media (max-width: 700px) {
  .modal-back.rt-back { padding: 0; }
  .rt-main { flex-direction: column; }
  .rt-side { width: auto; border-right: 0; border-bottom: 1px solid var(--border); max-height: 9rem; }
  .rt-side > :not(.rt-narrow) { display: none; }
  .rt-narrow { display: block; }
  .rt-box, .rt-bar { pointer-events: none; }
  .rt-bar { display: none; }
}
</style>
