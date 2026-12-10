<template>
  <!-- 10 Dec 2026, mockup F: steps on the left (drag the handle to reorder); the open step is edited inside a card that
       looks like what the tenant sees -->
  <section class="card ci">
    <div class="ci-head">
      <div class="ci-h">
        <h2>Check-in guide</h2>
        <p class="help">Tenants see this on the tenant portal. A unit with its own guide shows only that one.</p>
      </div>
      <select class="input ci-pick" :value="target" :disabled="busy || !!uploading" aria-label="Which guide" @change="pick($event.target)">
        <option value="">Whole property{{ guides[''] ? '' : ' (not written yet)' }}</option>
        <option v-for="u in sorted" :key="u.id" :value="u.id">{{ u.unitCode + (guides[u.id] ? ' · own guide' : '') }}</option>
      </select>
      <button type="button" class="btn" v-if="target && guides[target]" :disabled="busy || !!uploading" @click="dropUnit">Use the property's guide</button>
      <button type="button" class="btn btn-primary" :disabled="busy || !!uploading || !changed" @click="save">{{ busy ? 'Saving…' : 'Save' }}</button>
    </div>
    <div class="notice error" v-if="error">{{ error }}</div>
    <div class="help" v-if="uploading" aria-live="polite">{{ uploading }}</div>
    <div class="help" v-if="loading">Loading…</div>

    <template v-else>
      <div class="ci-note" v-if="target && !guides[target] && !steps.length">
        <span>This unit shows the property's guide.</span>
        <button type="button" class="btn btn-sm" v-if="guides['']" @click="copyProperty">Copy the property's steps</button>
      </div>

      <div class="ci-cols">
        <nav class="ci-list" aria-label="Steps">
          <TransitionGroup tag="div" name="ci-slide" class="ci-slots" ref="slots">
          <div class="ci-slot" v-for="(x, i) in steps" :key="x.id" :data-id="x.id" :class="{ held: dragId === x.id }">
          <div class="ci-item" :class="{ on: i === sel, drag: dragId === x.id }">
            <button type="button" class="ci-grip" :aria-label="'Move step ' + (i + 1) + ': drag, or use the up and down arrow keys'"
              @pointerdown="dragStart($event, x)" @keydown.up.prevent="moveTo(i, i - 1)" @keydown.down.prevent="moveTo(i, i + 1)">
              <svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true" fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>
            </button>
            <button type="button" class="ci-pickstep" :aria-current="i === sel ? 'step' : null" @click="sel = i">
              <span class="ci-no">{{ i + 1 }}</span>
              <span class="ci-it"><b>{{ x.title || 'Untitled step' }}</b><small>{{ summary(x) }}</small></span>
            </button>
            <button type="button" class="ci-bin" :disabled="!!uploading" :aria-label="'Remove step ' + (i + 1)" title="Remove step" @click="removeStep(i)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>
            </button>
          </div>
          </div>
          </TransitionGroup>
          <p class="help ci-hint" v-if="steps.length > 1">Drag a step to reorder</p>
          <button type="button" class="btn ci-add" :disabled="busy || steps.length >= max.steps" @click="addStep">+ Add step</button>
        </nav>

        <div class="ci-stage" v-if="step" :key="step.id">
          <div class="ci-card">
            <span class="ci-of">Step {{ sel + 1 }} of {{ steps.length }}</span>
            <label class="ci-field"><span class="ci-label">Title</span>
              <input class="ci-title" v-model="step.title" maxlength="100" placeholder="Title, e.g. Collect the key"></label>
            <label class="ci-field"><span class="ci-label">What to do</span>
              <textarea class="ci-text" v-model="step.text" maxlength="1500" rows="2" @input="grow" placeholder="What to do (optional)"></textarea></label>

            <div class="ci-pics" v-if="step.images.length" :class="{ one: step.images.length === 1 }">
              <div class="ci-media" v-for="(f, k) in step.images" :key="f.fileId">
                <div class="ci-pic">
                <img v-if="thumbs[f.fileId]" :src="thumbs[f.fileId]" :alt="f.name"><span v-else>{{ f.name }}</span>
                </div>
                <div class="ci-acts">
                  <label class="ci-act" title="Replace photo"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg><span>Replace</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" class="sr" aria-label="Replace photo" :disabled="!!uploading" @change="replaceImage(step, k, $event.target)"></label>
                  <button type="button" class="ci-act" title="Remove photo" aria-label="Remove photo" :disabled="!!uploading" @click="removeImage(step, k)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg><span>Remove</span></button>
                </div>
              </div>
            </div>

            <div class="ci-media ci-vwrap" v-if="step.video">
              <div class="ci-pic ci-vid">
              <button type="button" class="ci-playbtn" :title="step.video.name" :aria-label="'Play ' + step.video.name" @click="play(step.video)">
                <img v-if="thumbs[step.video.fileId]" :src="thumbs[step.video.fileId]" alt=""><i aria-hidden="true">&#9654;</i>
              </button>
              </div>
              <div class="ci-acts">
                  <label class="ci-act" title="Replace video"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg><span>Replace</span>
                    <input type="file" accept="video/mp4" class="sr" aria-label="Replace video" :disabled="!!uploading" @change="addVideo(step, $event.target)"></label>
                  <button type="button" class="ci-act" title="Remove video" aria-label="Remove video" :disabled="!!uploading" @click="removeVideo(step)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg><span>Remove</span></button>
                </div>
            </div>

            <div class="ci-linkrow" v-if="step.link || linkFor === step.id">
              <input class="input" v-model="step.link" maxlength="500" placeholder="Video link, https://…" aria-label="Video link">
              <button type="button" class="btn btn-sm" aria-label="Remove link" @click="step.link = ''; linkFor = ''">×</button>
            </div>

            <div class="ci-addsec">
            <span class="ci-label">Add to this step</span>
            <div class="ci-adds">
              <label class="btn btn-sm ci-add-file" v-if="step.images.length < max.images"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg> Photo
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple class="sr" :disabled="!!uploading" @change="addImages(step, $event.target)"></label>
              <label class="btn btn-sm ci-add-file" v-if="!step.video && !step.link && linkFor !== step.id" :title="'MP4, up to ' + max.seconds / 60 + ' minutes and ' + max.mb + ' MB'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg> Video
                <input type="file" accept="video/mp4" class="sr" :disabled="!!uploading" @change="addVideo(step, $event.target)"></label>
              <button type="button" class="btn btn-sm" v-if="!step.video && !step.link && linkFor !== step.id" @click="linkFor = step.id"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg> Link</button>
            </div>
            </div>
          </div>
          <p class="help">No door codes that change between stays.</p>
        </div>
        <div class="ci-edit ci-empty" v-else>No steps yet. Press "+ Add step" to start.</div>

      </div>
    </template>

    <div class="modal-back" v-if="player" @click.self="closePlayer" v-esc="closePlayer">
      <div class="modal ci-player" role="dialog" aria-modal="true" :aria-label="player.name">
        <video :src="player.url" controls autoplay playsinline></video>
        <div class="modal-foot"><button type="button" class="btn" @click="closePlayer">Close</button></div>
      </div>
    </div>
  </section>
</template>

<script>
// Portfolio > Properties > Check-in guide (10 Dec 2026, Khairul). Data and limits: lib/checkin.js.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { uploadFile, fileBlob } from '@/lib/drive.js';
import { loadGuides, saveGuide, removeGuide, blankStep, videoSeconds, videoFrame, MAX_STEPS, MAX_IMAGES, MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from '@/lib/checkin.js';

const me = useSession();
const copy = steps => JSON.parse(JSON.stringify(steps || []));

export default {
  props: { property: { type: Object, required: true }, units: { type: Array, default: () => [] } },
  data() { return { guides: {}, target: '', sel: 0, linkFor: '', player: null, dragId: '', steps: [], saved: '[]', thumbs: {}, loading: true, busy: false, uploading: '', error: '', max: { steps: MAX_STEPS, images: MAX_IMAGES, mb: MAX_VIDEO_MB, seconds: MAX_VIDEO_SECONDS } }; },
  computed: {
    sorted() { return this.units.filter(u => u.propertyId === this.property.id && u.active !== false).sort((a, b) => String(a.unitCode).localeCompare(String(b.unitCode), undefined, { numeric: true })); },
    step() { return this.steps[this.sel] || null; },
    changed() { return JSON.stringify(this.steps) !== this.saved; }
  },
  watch: { 'property.id': { immediate: true, handler() { this.load(); } } },
  beforeUnmount() { this.dragEnd(); this.closePlayer(); Object.values(this.thumbs).forEach(u => URL.revokeObjectURL(u)); },
  // The text box grows with what is typed (no drag handle)
  updated() { this.grow(); },
  methods: {
    grow() {
      const t = this.$el.querySelector?.('.ci-text');
      if (!t) return;
      t.style.height = 'auto';
      t.style.height = t.scrollHeight + 2 + 'px';
    },
    summary(x) {
      const n = x.images.length;
      return [x.text ? 'Text' : '', n ? n + (n === 1 ? ' photo' : ' photos') : '', x.video || x.link ? 'Video' : ''].filter(Boolean).join(' · ') || 'Empty';
    },
    addStep() { this.steps.push(blankStep()); this.sel = this.steps.length - 1; },
    async removeStep(i) {
      const x = this.steps[i];
      if ((x.title || x.text || x.link || x.images.length || x.video)
        && !(await askConfirm({ title: `Remove step ${i + 1}?`, message: 'It is removed from the guide when you press Save.', confirmText: 'Remove', danger: true }))) return;
      const at = this.steps.indexOf(x), open = this.step;
      if (at < 0) return;
      this.steps.splice(at, 1);
      this.sel = Math.max(0, open && open !== x ? this.steps.indexOf(open) : Math.min(at, this.steps.length - 1));
    },
    // Reorder: the step being edited stays open wherever it moves
    moveTo(from, to) {
      if (to < 0 || to >= this.steps.length || from === to) return;
      const open = this.step, [x] = this.steps.splice(from, 1);
      this.steps.splice(to, 0, x);
      this.sel = this.steps.indexOf(open);
    },
    // Pointer events, so it works with a mouse and by touch. Listens on window: the dragged row moves in the page.
    dragStart(e, x) {
      if (e.button) return;
      e.preventDefault();
      const box = this.$refs.slots.$el;
      const slot = id => [...box.children].find(el => el.dataset.id === id);
      // Where the finger sits inside the card, so the card stays under it. offsetTop ignores the animations.
      const grab = e.clientY - slot(x.id).getBoundingClientRect().top;
      let y = e.clientY;
      // Set on the element itself, not through Vue: a re-render on every movement restarts the other cards' slide
      const follow = () => {
        const el = slot(x.id);
        if (el && this.dragId === x.id) el.firstElementChild.style.transform = `translateY(${y - grab - box.getBoundingClientRect().top - el.offsetTop}px) scale(1.03) rotate(-1deg)`;
      };
      this.held = () => slot(x.id)?.firstElementChild;
      this.dragId = x.id;
      this.onDrag = ev => {
        y = ev.clientY;
        const el = slot(x.id), middle = y - grab - box.getBoundingClientRect().top + el.offsetHeight / 2;
        const to = [...box.children].filter(c => c.dataset.id !== x.id && !c.classList.contains('ci-slide-leave-active') && c.offsetTop + c.offsetHeight / 2 < middle).length;
        this.moveTo(this.steps.findIndex(s => s.id === x.id), to);
        this.$nextTick(follow);   // after a reorder the slot has its new place
      };
      this.onDrop = () => this.dragEnd();
      window.addEventListener('pointermove', this.onDrag);
      window.addEventListener('pointerup', this.onDrop);
      window.addEventListener('pointercancel', this.onDrop);
    },
    // Letting go: the card glides from where it is into its slot (the .ci-item transition)
    dragEnd() {
      const card = this.held?.();
      if (card) card.style.transform = '';
      this.held = null;
      this.dragId = '';
      window.removeEventListener('pointermove', this.onDrag);
      window.removeEventListener('pointerup', this.onDrop);
      window.removeEventListener('pointercancel', this.onDrop);
    },
    // Plays here when the file is small enough to preview (4 MB); a larger one opens in Drive
    async play(v) {
      if (v.size > 4 * 1024 * 1024) { window.open(`https://drive.google.com/file/d/${encodeURIComponent(v.fileId)}/view`, '_blank', 'noopener'); return; }
      try { this.player = { name: v.name, url: await fileBlob('check-in', v.fileId) }; }
      catch (e) { this.error = e.message; }
    },
    closePlayer() { if (this.player) URL.revokeObjectURL(this.player.url); this.player = null; },
    async load() {
      const id = this.property.id;
      if (!id) return;
      this.loading = true; this.error = ''; this.target = '';
      try { const g = await loadGuides(id); if (id !== this.property.id) return; this.guides = g; this.show(''); }
      catch (e) { this.error = friendlyError(e, 'load the check-in guide') + ' The new Firestore rules may not be published yet.'; }
      this.loading = false;
    },
    show(target) {
      if (target !== this.target) this.sel = 0;
      this.target = target;
      this.steps = copy(this.guides[target]?.steps);
      this.saved = JSON.stringify(this.steps);
      this.sel = Math.max(0, Math.min(this.sel, this.steps.length - 1));
      this.stepThumbs();
    },
    async pick(box) {
      if (this.changed && !(await askConfirm({ title: 'Discard your changes?', message: 'This guide has unsaved changes.', confirmText: 'Discard', danger: true }))) { box.value = this.target; return; }
      this.show(box.value);
    },
    async thumb(f) {
      if (this.thumbs[f.fileId]) return;
      try { this.thumbs[f.fileId] = await fileBlob('check-in', f.fileId, '', 600); } catch (_) { /* the name shows instead */ }
    },
    copyProperty() { this.sel = 0; this.steps = copy(this.guides[''].steps); this.stepThumbs(); },
    stepThumbs() { this.steps.forEach(s => [...s.images, ...(s.video ? [s.video] : [])].forEach(f => this.thumb(f))); },
    async send(file) {
      const record = (this.target || this.property.id).replace(/[^A-Za-z0-9_-]/g, '-').slice(-64);
      const r = await uploadFile('check-in', record, file, p => { this.uploading = `Uploading ${file.name}: ${Math.round(p * 100)}%`; }, this.property.name);
      if (!r.file?.id) throw new Error('Drive did not confirm the upload. Try again.');
      return { fileId: r.file.id, name: r.file.name || file.name, mimeType: r.file.mimeType || file.type, size: file.size };
    },
    // Replace keeps the photo's place in the row
    async replaceImage(step, k, input) {
      const file = input.files[0], old = step.images[k];
      input.value = ''; this.error = '';
      if (!file) return;
      try {
        const x = await this.send(file), at = step.images.indexOf(old);
        this.thumbs[x.fileId] = URL.createObjectURL(file);
        if (at >= 0) step.images.splice(at, 1, x);
      } catch (e) { this.error = e.message; }
      this.uploading = '';
    },
    // Remove, with a few seconds to take it back (nothing is final until Save)
    removeImage(step, k) {
      const [f] = step.images.splice(k, 1);
      toast.info('Photo removed', { action: { label: 'Undo', run: () => { if (!step.images.includes(f) && step.images.length < MAX_IMAGES) step.images.splice(k, 0, f); } } });
    },
    removeVideo(step) {
      const v = step.video;
      step.video = null;
      toast.info('Video removed', { action: { label: 'Undo', run: () => { if (!step.video && !step.link) step.video = v; } } });
    },
    async addImages(step, input) {
      const files = [...input.files].slice(0, MAX_IMAGES - step.images.length);
      input.value = ''; this.error = '';
      try { for (const f of files) { const x = await this.send(f); step.images.push(x); this.thumbs[x.fileId] = URL.createObjectURL(f); } }
      catch (e) { this.error = e.message; }
      this.uploading = '';
    },
    async addVideo(step, input) {
      const f = input.files[0];
      input.value = ''; this.error = '';
      if (!f) return;
      if (f.type !== 'video/mp4') { this.error = 'Choose an MP4 video.'; return; }
      if (f.size > MAX_VIDEO_MB * 1024 * 1024) { this.error = `The video is larger than ${MAX_VIDEO_MB} MB.`; return; }
      if (await videoSeconds(f) > MAX_VIDEO_SECONDS + 1) { this.error = `The video is longer than ${MAX_VIDEO_SECONDS / 60} minutes.`; return; }
      try {
        const still = await videoFrame(f), x = await this.send(f);
        if (still) this.thumbs[x.fileId] = still;
        step.video = x;
      } catch (e) { this.error = e.message; }
      this.uploading = '';
    },
    async save() {
      const target = this.target;
      this.busy = true; this.error = '';
      try {
        const data = await saveGuide(this.property.id, target, this.steps, me);
        if (data) this.guides[target] = data; else delete this.guides[target];
        this.show(target);
        toast.ok(data ? 'Check-in guide saved' : 'Check-in guide removed');
      } catch (e) { this.error = e.code ? friendlyError(e, 'save the guide') : e.message; }
      this.busy = false;
    },
    async dropUnit() {
      const target = this.target;
      if (!(await askConfirm({ title: "Use the property's guide for this unit?", message: "This unit's own steps are removed.", confirmText: 'Remove', danger: true }))) return;
      this.busy = true; this.error = '';
      try { await removeGuide(this.property.id, target); delete this.guides[target]; this.show(target); toast.ok('This unit now uses the property guide'); }
      catch (e) { this.error = friendlyError(e, 'remove the unit guide'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.ci { display: grid; gap: 14px; }
.ci-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ci-h { margin-right: auto; }
.ci-h h2 { margin: 0; font-size: 17px; }
.ci-h p { margin: 4px 0 0; }
.ci-pick { width: auto; min-width: 220px; }
.ci-note { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px; border: 1px dashed var(--border); border-radius: 10px; color: var(--text-2); }
.ci-cols { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 28px; align-items: start; }
.ci-list { display: grid; gap: 8px; }
.ci-item { display: flex; align-items: center; gap: 2px; padding: 6px 4px; background: var(--surface); border: 2px solid var(--border); border-radius: 12px; }
.ci-item.on { border-color: var(--accent); background: var(--accent-soft); }
.ci-item { transition: transform .22s cubic-bezier(.2,.8,.2,1), box-shadow .18s ease; }
.ci-item.drag { transition: box-shadow .18s ease; box-shadow: 0 14px 30px rgba(0,0,0,.18); border-color: var(--accent); cursor: grabbing; }
.ci-item.drag .ci-grip { cursor: grabbing; }
/* The card in hand sits above the others; the gap it will drop into shows as a dashed outline */
.ci-slots { position: relative; display: grid; gap: 8px; }
.ci-slot { border-radius: 12px; }
.ci-slot.held { transform: none !important; position: relative; z-index: 2; background: var(--head, #eef0f2); outline: 2px dashed var(--border); outline-offset: -2px; }
.ci-slot.held.ci-slide-move { transition: transform 1ms; }   /* not "none": Vue would then skip sliding the others */
.ci-slide-move { transition: transform .34s cubic-bezier(.4,0,.2,1); }
.ci-grip, .ci-bin, .ci-pickstep { border: 0; background: none; font: inherit; color: var(--text); cursor: pointer; }
.ci-grip { flex: none; width: 32px; height: 44px; display: flex; align-items: center; justify-content: center; color: var(--text-2); cursor: grab; touch-action: none; }
.ci-pickstep { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 4px 0; text-align: left; }
.ci-bin { flex: none; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border-radius: 10px; color: var(--red); }
.ci-hint { margin: 0; text-align: center; }
.ci-no { flex: none; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; background: var(--head, #eef0f2); }
.ci-item.on .ci-no { background: var(--accent); color: #fff; }
.ci-it { display: grid; min-width: 0; font-size: 14px; }
.ci-it b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ci-it small { color: var(--text-2); font-size: 12px; }
.ci-add { border-style: dashed; }
.ci-stage { display: grid; gap: 10px; justify-items: start; min-width: 0; }
.ci-stage > .help { margin: 0; padding: 0 4px; font-size: 12px; }
.ci-card { width: 100%; max-width: 640px; display: grid; gap: 14px; padding: 24px 24px 0; overflow: hidden; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
.ci-of { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); }
.ci-field { display: grid; gap: 6px; margin: 0; }
.ci-field + .ci-field { padding-top: 14px; border-top: 1px solid var(--border); }
.ci-title, .ci-text { width: 100%; border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; background: var(--head, #f7f8f9); color: var(--text); font: inherit; transition: background .15s ease, border-color .15s ease; }
.ci-title { font-size: 22px; line-height: 1.3; font-weight: 700; }
.ci-title:hover, .ci-text:hover { border-color: var(--accent); background: var(--accent-soft); }
.ci-text { font-size: 15px; font-weight: 400; line-height: 1.6; resize: none; overflow: hidden; }
.ci-title:focus, .ci-text:focus { outline: none; border-color: var(--accent); background: var(--surface); }
.ci-pics { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 130px)); gap: 8px; }
.ci-pics.one { grid-template-columns: minmax(0, 280px); }
.ci-pic { position: relative; overflow: hidden; aspect-ratio: 1; border: 1px solid var(--border); border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 11px; overflow-wrap: anywhere; }
.ci-pics.one .ci-pic, .ci-vid { aspect-ratio: 16 / 9; width: 100%; }
.ci-playbtn img { display: block; }
.ci-pic > img, .ci-vid .ci-playbtn { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ci-linkrow, .ci-adds { display: flex; align-items: center; gap: 8px; }
.ci-linkrow .input { flex: 1; min-width: 0; }
.ci-adds { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; }
.ci-addsec { display: grid; gap: 8px; margin: 6px -24px 0; padding: 14px 24px 20px; border-top: 1px solid var(--border); background: var(--head, #f7f8f9); }
.ci-label { font-size: 12px; font-weight: 700; color: var(--text-2); }
.ci-adds .btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border: 1px dashed var(--border); background: var(--surface); font-weight: 500; }
.ci-adds .btn:hover { border-color: var(--accent); color: var(--accent); }
.ci-add-file { position: relative; margin: 0; cursor: pointer; }
.ci-add-file:focus-within { outline: 2px solid var(--accent); }
.ci-empty { padding: 30px; border: 1px dashed var(--border); border-radius: 12px; color: var(--text-2); text-align: center; }
.ci-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ci-media { display: grid; gap: 8px; align-content: start; min-width: 0; }
.ci-vwrap { width: 100%; max-width: 280px; }
.ci-acts { display: flex; gap: 4px; }
.ci-act { position: relative; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; margin: 0; padding: 0 8px; border: 0; border-radius: 8px; background: none; color: var(--text-2); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.ci-act:hover { background: var(--head, #f5f6f8); color: var(--text); }
button.ci-act:hover { color: var(--red); }
.ci-act:focus-within, .ci-act:focus-visible { outline: 2px solid var(--accent); }
/* Small tiles (several photos): icons only */
.ci-pics:not(.one) .ci-act span { display: none; }
.sr { position: absolute; width: 1px; height: 1px; opacity: 0; }
.ci-vid { background: var(--text); }
.ci-playbtn { width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: pointer; }
.ci-playbtn img { width: 100%; height: 100%; object-fit: cover; }
.ci-vid i { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.65); color: #fff; font-style: normal; font-size: 18px; pointer-events: none; }
.ci-player { max-width: 720px; }
.ci-player video { width: 100%; max-height: 70vh; background: #000; border-radius: 10px; }
@media (max-width: 1100px) { .ci-cols { grid-template-columns: 260px minmax(0, 1fr); gap: 18px; } }
@media (prefers-reduced-motion: reduce) { .ci-item, .ci-slide-move { transition: none; } }
@media (max-width: 700px) { .ci-cols { grid-template-columns: minmax(0, 1fr); } .ci-pick { width: 100%; } }
</style>
