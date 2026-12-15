<template>
  <div class="tt" :class="'side-' + side" :style="width ? { width: width + 'px' } : null" role="dialog" aria-modal="false" :aria-labelledby="'ttTitle'" aria-describedby="ttBody">
    <span v-if="arrow !== null && side !== 'center'" class="tt-arrow" :style="arrowStyle" aria-hidden="true"></span>
    <div class="tt-head">
      <span class="tt-count">{{ `Step ${n} of ${total}` }}</span>
      <button type="button" class="tt-x" aria-label="Exit tutorial" title="Exit tutorial" @click="$emit('close')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>
    <div class="tt-bar" role="progressbar" aria-label="Tutorial progress" aria-valuemin="1" :aria-valuemax="total" :aria-valuenow="n">
      <span v-for="i in total" :key="i" :class="{ on: i <= n }"></span>
    </div>
    <h3 class="tt-title" id="ttTitle">{{ title }}</h3>
    <p class="tt-body" id="ttBody">{{ body }}</p>
    <p class="tt-note" v-if="searching">Opening the page…</p>
    <p class="tt-note" v-else-if="missing">This part isn’t on your screen right now. It may still be loading, or need access you don’t have. You can carry on with Next.</p>
    <div class="tt-tip" v-if="tip">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>
      <span>{{ tip }}</span>
    </div>
    <img v-if="image" class="tt-img" :src="image" alt="">
    <div class="tt-foot">
      <button type="button" class="tt-skip" @click="$emit('skip')">Skip tour</button>
      <span class="tt-btns">
        <button type="button" class="btn" v-if="n > 1" @click="$emit('back')">Back</button>
        <button type="button" class="btn btn-primary" ref="next" @click="$emit('next')">{{ n === total ? 'Finish' : 'Next' }}</button>
      </span>
    </div>
  </div>
</template>

<script>
// One step of a tutorial walkthrough (14 Dec 2026). Placed by TourOverlay next to the highlighted element.
// No comment above the root element: in dev it would turn the root into a fragment and TourOverlay could not measure it.
export default {
  props: {
    title: String, body: String, tip: String, image: String,
    n: Number, total: Number, side: { type: String, default: 'center' }, arrow: { type: Number, default: null },
    missing: Boolean, searching: Boolean, width: { type: Number, default: 0 }
  },
  emits: ['next', 'back', 'skip', 'close'],
  computed: {
    arrowStyle() {
      const s = this.side;
      if (s === 'top' || s === 'bottom') return { left: this.arrow - 7 + 'px', [s === 'bottom' ? 'top' : 'bottom']: '-7px' };
      return { top: this.arrow - 7 + 'px', [s === 'right' ? 'left' : 'right']: '-7px' };
    }
  },
  methods: { focusNext() { this.$refs.next?.focus({ preventScroll: true }); } }
};
</script>

<style scoped>
.tt { position: relative; width: 340px; max-width: calc(100vw - 24px); box-sizing: border-box; background: var(--surface); color: var(--text);
  border-radius: 14px; padding: 16px 18px 14px; box-shadow: 0 18px 48px rgba(10, 12, 16, .3); display: flex; flex-direction: column; gap: 10px;
  animation: tt-in var(--med, .22s) var(--ease, ease); }
@keyframes tt-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.tt-arrow { position: absolute; width: 14px; height: 14px; background: var(--surface); transform: rotate(45deg); border-radius: 2px; }
.tt-head { display: flex; align-items: center; justify-content: space-between; }
.tt-count { font-size: 12px; font-weight: 700; color: var(--accent); letter-spacing: .02em; }
.tt-x { width: 32px; height: 32px; margin: -6px -8px -6px 0; border: 0; border-radius: 8px; background: none; color: var(--muted); display: grid; place-items: center; cursor: pointer; }
.tt-x:hover { background: var(--hover); color: var(--text); }
.tt-bar { display: flex; gap: 4px; }
.tt-bar span { flex: 1; height: 4px; border-radius: 2px; background: var(--chip); transition: background var(--med, .22s); }
.tt-bar span.on { background: var(--brand); }
.tt-title { margin: 2px 0 0; font-size: 16px; line-height: 1.3; }
.tt-body { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-2); }
.tt-note { margin: 0; font-size: 12.5px; color: var(--amber); background: var(--amber-soft); border-radius: 8px; padding: 7px 10px; }
.tt-tip { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; color: var(--text-2); background: var(--bg); border-radius: 8px; padding: 8px 10px; }
.tt-tip svg { flex: none; margin-top: 1px; color: var(--amber); }
.tt-img { width: 100%; border-radius: 8px; border: 1px solid var(--border); }
.tt-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px; }
.tt-skip { border: 0; background: none; padding: 8px 0; color: var(--muted); font-size: 13px; font-weight: 500; cursor: pointer; }
.tt-skip:hover { color: var(--text); text-decoration: underline; }
.tt-btns { display: flex; gap: 8px; }
.tt-btns .btn { height: 36px; padding: 0 14px; }
@media (prefers-reduced-motion: reduce) { .tt { animation: none; } }
</style>
