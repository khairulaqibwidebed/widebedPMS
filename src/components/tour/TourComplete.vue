<template>
  <div class="tc-back" @click.self="$emit('close')">
    <div class="tc" role="dialog" aria-modal="true" aria-labelledby="tcTitle">
      <div class="tc-ico" aria-hidden="true">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
      </div>
      <div>
        <h2 id="tcTitle">{{ skipped ? 'Tutorial skipped' : 'Tutorial complete' }}</h2>
        <p v-if="!skipped">You finished <b>{{ title }}</b>. It now shows as completed in your Tutorial Guide, and you can repeat it any time.</p>
        <p v-else>You skipped the rest of <b>{{ title }}</b>. It stays where you left off — come back from the Tutorial Guide any time.</p>
      </div>
      <div class="tc-prog">
        <div class="tc-prog-row"><span>{{ `${doneCount} of ${total} steps` }}</span><b>{{ pct }}%</b></div>
        <div class="tc-track"><div class="tc-bar" :style="{ width: pct + '%' }"></div></div>
      </div>
      <button v-if="next" type="button" class="tc-next" @click="$emit('start', next.id)">
        <span><small>{{ `Up next in ${nextDept}` }}</small><b>{{ `${next.title} · ${next.minutes} min` }}</b></span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </button>
      <div class="tc-acts">
        <button type="button" class="btn" @click="$emit('repeat')">Repeat tutorial</button>
        <button type="button" class="btn btn-primary" ref="main" @click="$emit('guide')">Back to Tutorial Guide</button>
      </div>
    </div>
  </div>
</template>

<script>
// Shown when the last step of a tutorial is done (14 Dec 2026)
export default {
  props: { title: String, total: Number, doneCount: { type: Number, default: 0 }, skipped: Boolean, next: Object, nextDept: String },
  emits: ['close', 'repeat', 'guide', 'start'],
  computed: { pct() { return this.total ? Math.round((this.doneCount / this.total) * 100) : 0; } },
  mounted() { this.$refs.main?.focus({ preventScroll: true }); }
};
</script>

<style scoped>
.tc-back { position: fixed; inset: 0; z-index: 9100; background: rgba(10, 12, 16, .55); display: grid; place-items: center; padding: 16px; animation: tc-fade var(--med, .22s) ease; }
@keyframes tc-fade { from { opacity: 0; } to { opacity: 1; } }
.tc { width: 100%; max-width: 440px; background: var(--surface); color: var(--text); border-radius: 18px; padding: 28px; display: flex; flex-direction: column; gap: 16px;
  text-align: center; box-shadow: 0 24px 60px rgba(10, 12, 16, .35); }
.tc-ico { width: 64px; height: 64px; border-radius: 50%; background: var(--green-soft); color: var(--green); display: grid; place-items: center; margin: 0 auto; }
.tc h2 { margin: 0 0 6px; font-size: 22px; }
.tc p { margin: 0; color: var(--text-2); }
.tc-prog { text-align: left; display: flex; flex-direction: column; gap: 6px; }
.tc-prog-row { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); }
.tc-track { height: 6px; border-radius: 3px; background: var(--chip); overflow: hidden; }
.tc-bar { height: 100%; background: var(--green); transition: width var(--med, .22s) var(--ease, ease); }
.tc-next { display: flex; align-items: center; gap: 12px; text-align: left; border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; background: var(--surface); color: var(--text); cursor: pointer; font: inherit; }
.tc-next:hover { border-color: var(--accent); }
.tc-next span { flex: 1; display: flex; flex-direction: column; }
.tc-next small { color: var(--muted); font-size: 12px; }
.tc-acts { display: flex; flex-wrap: wrap; gap: 10px; }
.tc-acts .btn { flex: 1 1 150px; height: 42px; }
@media (prefers-reduced-motion: reduce) { .tc-back { animation: none; } }
</style>
