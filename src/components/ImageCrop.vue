<template>
  <!-- 7 Dec 2026 (Khairul): square crop for a small picture (first use: bank logos on Branch Management > Payment).
       Drag the picture to move it, use the slider (or + and -) to zoom; the square is what is kept. Arrow keys move it too. -->
  <div class="ic">
    <div class="ic-view" ref="view" tabindex="0" role="application" aria-label="Crop area: drag or use the arrow keys to move the picture"
      :style="{ width: V + 'px', height: V + 'px' }"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="key">
      <img v-if="ready" :src="src" alt="" draggable="false"
        :style="{ left: x + 'px', top: y + 'px', width: w * s + 'px', height: h * s + 'px' }">
      <span v-else class="muted">Loading…</span>
    </div>
    <div class="ic-zoom">
      <button type="button" class="btn btn-sm" aria-label="Zoom out" @click="zoomTo(s / 1.15)" :disabled="!ready">−</button>
      <input type="range" :min="minS" :max="maxS" :step="(maxS - minS) / 200 || 0.001" :value="s" aria-label="Zoom" :disabled="!ready"
        @input="zoomTo(Number($event.target.value))">
      <button type="button" class="btn btn-sm" aria-label="Zoom in" @click="zoomTo(s * 1.15)" :disabled="!ready">+</button>
    </div>
    <div class="ic-acts">
      <button type="button" class="link" @click="fill" :disabled="!ready">Fill the square</button>
      <button type="button" class="link" @click="fit" :disabled="!ready">Show it all</button>
      <span style="flex: 1"></span>
      <button type="button" class="btn btn-sm" @click="$emit('cancel')">Cancel</button>
      <button type="button" class="btn btn-sm btn-primary" @click="use" :disabled="!ready">Use this</button>
    </div>
    <p class="notice error" v-if="error">{{ error }}</p>
  </div>
</template>

<script>
// Props: src (a picture's address, e.g. URL.createObjectURL(file)), size (the square made, in px), max (most characters allowed
// in the result). Emits done(dataUrl) and cancel. Empty space (when zoomed out) is white.
export default {
  name: 'ImageCrop',
  props: { src: { type: String, required: true }, size: { type: Number, default: 160 }, max: { type: Number, default: 80000 } },
  emits: ['done', 'cancel'],
  data() { return { V: 240, ready: false, w: 1, h: 1, s: 1, x: 0, y: 0, drag: null, error: '', img: null }; },
  computed: {
    cover() { return this.V / Math.min(this.w, this.h); },     // the picture just fills the square
    contain() { return this.V / Math.max(this.w, this.h); },   // the whole picture fits in the square
    minS() { return this.contain; },
    maxS() { return this.cover * 4; }
  },
  watch: { src: { immediate: true, handler: 'load' } },
  methods: {
    load() {
      this.ready = false; this.error = '';
      const img = new Image();
      img.onload = () => { this.img = img; this.w = img.naturalWidth || 1; this.h = img.naturalHeight || 1; this.ready = true; this.fill(); this.$nextTick(() => this.$refs.view?.focus()); };
      img.onerror = () => { this.error = 'That picture could not be read.'; };
      img.src = this.src;
    },
    place(s) { this.s = s; this.x = (this.V - this.w * s) / 2; this.y = (this.V - this.h * s) / 2; },
    fill() { this.place(this.cover); },
    fit() { this.place(this.contain); },
    // Keep the picture's middle point in the square, so it can't be lost off the edge
    clamp() {
      const half = this.V / 2, iw = this.w * this.s, ih = this.h * this.s;
      this.x = Math.min(half, Math.max(half - iw, this.x));
      this.y = Math.min(half, Math.max(half - ih, this.y));
    },
    // Zoom around the middle of the square
    zoomTo(n) {
      const s1 = Math.min(this.maxS, Math.max(this.minS, n)), c = this.V / 2, k = s1 / this.s;
      this.x = c - (c - this.x) * k; this.y = c - (c - this.y) * k; this.s = s1; this.clamp();
    },
    down(e) { if (!this.ready) return; this.drag = { id: e.pointerId, px: e.clientX, py: e.clientY, x: this.x, y: this.y }; e.currentTarget.setPointerCapture?.(e.pointerId); },
    move(e) { const d = this.drag; if (!d || d.id !== e.pointerId) return; this.x = d.x + e.clientX - d.px; this.y = d.y + e.clientY - d.py; this.clamp(); },
    up() { this.drag = null; },
    key(e) {
      const step = e.shiftKey ? 20 : 4, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (m) { e.preventDefault(); this.x += m[0]; this.y += m[1]; this.clamp(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); this.zoomTo(this.s * 1.15); }
      else if (e.key === '-') { e.preventDefault(); this.zoomTo(this.s / 1.15); }
    },
    use() {
      const n = this.size, k = n / this.V, c = document.createElement('canvas');
      c.width = n; c.height = n;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.img, this.x * k, this.y * k, this.w * this.s * k, this.h * this.s * k);
      let out = c.toDataURL('image/png');
      if (out.length > this.max) out = c.toDataURL('image/webp', 0.9);
      if (out.length > this.max) out = c.toDataURL('image/jpeg', 0.85);
      if (out.length > this.max) { this.error = 'That picture is still too big. Try another one.'; return; }
      this.$emit('done', out);
    }
  }
};
</script>

<style scoped>
.ic { display: grid; gap: 10px; justify-items: start; }
.ic-view { position: relative; overflow: hidden; border-radius: 12px; border: 1px solid var(--border); background: #fff; cursor: grab; touch-action: none;
  user-select: none; display: grid; place-items: center; outline-offset: 2px; }
.ic-view:active { cursor: grabbing; }
.ic-view img { position: absolute; max-width: none; max-height: none; pointer-events: none; }
.ic-zoom { display: flex; align-items: center; gap: 8px; width: 240px; }
.ic-zoom input { flex: 1; min-width: 0; }
.ic-acts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; width: 100%; }
.ic .notice { margin: 0; }
</style>
