<template>
  <div class="cam">
    <div class="cam-grid">
      <div class="cam-item" v-for="(p, i) in modelValue" :key="i">
        <button type="button" class="cam-open" :aria-label="`Enlarge photo ${i + 1}`" @click="at = i"><img :src="p.data" alt=""></button>
        <button type="button" class="cam-x" :aria-label="`Remove photo ${i + 1}`" @click="remove(i)">×</button>
        <span class="cam-time">{{ p.takenAt }}</span>
      </div>
      <label class="cam-add" :class="{ off: busy || modelValue.length >= max, need: required && !modelValue.length }" v-if="modelValue.length < max">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3"/></svg>
        <span>{{ busy ? 'Preparing…' : label }}</span>
        <input type="file" accept="image/*" capture="environment" hidden :disabled="busy" @change="pick">
      </label>
    </div>
    <span class="cam-err" v-if="error">{{ error }}</span>
    <PhotoViewer :images="modelValue" v-model="at" />
  </div>
</template>

<script>
// Photos taken at the moment (inventory handovers, returns, counts). On a phone the button opens the camera straight away
// (capture="environment"), so an old picture from the gallery isn't the default. Shrunk in the browser (lib/image-shrink.js);
// v-model holds [{ data, w, h, size, takenAt }] until the page saves them.
import { shrinkImage } from '@/lib/image-shrink.js';
import PhotoViewer from '@/components/PhotoViewer.vue';

export default {
  props: { modelValue: { type: Array, required: true }, max: { type: Number, default: 4 }, label: { type: String, default: 'Take photo' }, required: { type: Boolean, default: false } },
  components: { PhotoViewer },
  emits: ['update:modelValue'],
  data() { return { busy: false, error: '', at: null }; },
  methods: {
    async pick(e) {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      this.busy = true; this.error = '';
      try {
        const p = await shrinkImage(f);
        p.takenAt = new Date().toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', hour12: false });
        this.$emit('update:modelValue', [...this.modelValue, p]);
      } catch (err) { this.error = err.message; }
      this.busy = false;
    },
    remove(i) { const out = [...this.modelValue]; out.splice(i, 1); this.at = null; this.$emit('update:modelValue', out); }
  }
};
</script>

<style scoped>
.cam { display: grid; gap: 6px; }
.cam-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 8px; }
.cam-item, .cam-add { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; }
.cam-item { border: 1px solid var(--border); background: var(--hover); }
.cam-open { display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; }
.cam-item img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cam-x { position: absolute; top: 4px; right: 4px; width: 26px; height: 26px; border: 0; border-radius: 50%; background: rgba(0, 0, 0, .6); color: #fff; font-size: 16px; line-height: 1; cursor: pointer; }
.cam-time { position: absolute; left: 4px; bottom: 4px; font-size: 11px; color: #fff; background: rgba(0, 0, 0, .55); border-radius: 4px; padding: 1px 5px; }
.cam-add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border: 1.5px dashed var(--accent); background: var(--accent-soft);
  color: var(--accent); font-weight: 600; font-size: 12px; text-align: center; cursor: pointer; padding: 6px; }
.cam-add.off { opacity: .55; pointer-events: none; }
.cam-add.need { border-style: solid; }
.cam-err { font-size: 12px; color: var(--red); }
</style>
