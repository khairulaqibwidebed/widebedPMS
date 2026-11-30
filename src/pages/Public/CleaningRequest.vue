<template>
  <div class="pub">
    <!-- 30 Nov 2026 (Khairul): the tenant's cleaning request page (/clean/<token>). No sign-in: everything goes through
         api/cleaning.js, which checks the link. One request at a time. -->
    <header class="pub-top">
      <div class="pub-brand"><span class="brand-mark">W</span><span><b>Widebed</b><small>Cleaning request</small></span></div>
    </header>

    <main class="pub-main">
      <div v-if="stage === 'loading'" class="pub-center"><div class="pub-spin" aria-label="Loading"></div></div>

      <div v-else-if="stage === 'error'" class="card pub-card pub-msg">
        <h1>Link not available</h1>
        <p>{{ error }}</p>
        <p class="pub-small">If you think this is a mistake, please contact the Widebed team who sent you this link.</p>
      </div>

      <template v-else>
        <div class="card pub-card">
          <h1>{{ info.tenant ? 'Hi ' + info.tenant + ',' : 'Hello,' }}</h1>
          <p>Request a cleaning for <b>{{ info.unit }}</b>{{ info.property ? ' at ' + info.property : '' }}.</p>

          <!-- The last request -->
          <div class="pub-last" v-if="info.last" :class="info.last.status">
            <div class="pub-last-h">{{ STATUS_TEXT[info.last.status] || info.last.status }}</div>
            <div>{{ dayText(info.last.date) + ', ' + info.last.slotLabel + (info.last.slotTime ? ' (' + info.last.slotTime + ')' : '') }}</div>
            <div class="pub-small">{{ info.last.typeLabel }}</div>
            <div v-if="info.last.rejectReason" class="pub-why">{{ 'Reason: ' + info.last.rejectReason }}</div>
          </div>

          <template v-if="!info.last || !info.last.open">
            <div class="notice error" v-show="error">{{ error }}</div>
            <div class="pub-empty" v-if="!info.days.length">There are no days left to pick during your stay. Please contact Widebed.</div>
            <form v-else @submit.prevent="send()">
              <div class="field"><label>Day</label>
                <div class="pub-days">
                  <button v-for="d in info.days" :key="d" type="button" class="pub-chip" :class="{ on: form.date === d }" :aria-pressed="String(form.date === d)" @click="form.date = d">
                    <span>{{ dow(d) }}</span><b>{{ +d.slice(8, 10) }}</b><span>{{ mon(d) }}</span>
                  </button>
                </div>
              </div>
              <div class="field"><label>Time</label>
                <div class="pub-slots">
                  <button v-for="s in info.slots" :key="s.id" type="button" class="pub-slot" :class="{ on: form.slotId === s.id }" :aria-pressed="String(form.slotId === s.id)" @click="form.slotId = s.id">
                    <b>{{ s.label }}</b><span v-if="s.time">{{ s.time }}</span>
                  </button>
                </div>
              </div>
              <div class="field" v-if="info.types.length > 1"><label for="pubType">Type of cleaning</label>
                <select class="input" id="pubType" v-model="form.typeId">
                  <option value="">Choose one</option>
                  <option v-for="t in info.types" :key="t.id" :value="t.id">{{ t.label }}</option>
                </select>
              </div>
              <div class="field"><label for="pubPhone">Phone number (optional)</label>
                <input class="input" id="pubPhone" type="tel" v-model="form.phone" maxlength="30" placeholder="So our housekeeper can contact you"></div>
              <div class="field"><label for="pubNotes">Anything we should know? (optional)</label>
                <textarea class="input" id="pubNotes" v-model="form.notes" maxlength="500" style="height:80px" placeholder="e.g. Please focus on the kitchen"></textarea></div>
              <p class="pub-small" v-if="info.note">{{ info.note }}</p>
              <button class="btn btn-primary pub-send" :disabled="busy">{{ busy ? 'Sending…' : 'Request cleaning' }}</button>
            </form>
          </template>
          <p class="pub-small" v-else>You can ask for another cleaning once this one is done.</p>
        </div>
      </template>
    </main>
  </div>
</template>

<script>
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STATUS_TEXT = {
  pending: 'Request sent: waiting for confirmation', assigned: 'Confirmed: a housekeeper is assigned',
  done: 'Last cleaning: done', rejected: 'Last request: not accepted', cancelled: 'Last request: cancelled'
};

export default {
  data() { return { STATUS_TEXT, stage: 'loading', info: null, error: '', busy: false, form: { date: '', slotId: '', typeId: '', phone: '', notes: '' } }; },
  created() { document.title = 'Cleaning request · Widebed'; this.load(); },
  methods: {
    dow(d) { return DOW[new Date(d + 'T00:00:00Z').getUTCDay()]; },
    mon(d) { return MON[+d.slice(5, 7) - 1]; },
    dayText(d) { return d ? `${this.dow(d)} ${+d.slice(8, 10)} ${this.mon(d)}` : ''; },
    async load() {
      try {
        const r = await fetch('/api/cleaning?t=' + encodeURIComponent(this.$route.params.token || ''), { cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'This link could not be opened.');
        this.info = j;
        if (j.types.length === 1) this.form.typeId = j.types[0].id;
        if (j.slots.length === 1) this.form.slotId = j.slots[0].id;
        this.stage = 'form';
      } catch (e) { this.error = e.message || 'This link could not be opened.'; this.stage = 'error'; }
    },
    async send() {
      this.error = '';
      if (!this.form.date) return (this.error = 'Please choose a day.');
      if (!this.form.slotId) return (this.error = 'Please choose a time.');
      if (!this.form.typeId) return (this.error = 'Please choose the type of cleaning.');
      this.busy = true;
      try {
        const r = await fetch('/api/cleaning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: this.$route.params.token, ...this.form }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Your request could not be sent. Please try again.');
        this.info = { ...this.info, last: j.last };
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) { this.error = e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.pub { position: fixed; inset: 0; z-index: 200; overflow-y: auto; background: var(--bg); display: flex; flex-direction: column; }
.pub-top { display: flex; align-items: center; padding: 16px clamp(16px, 4vw, 40px); }
.pub-brand { display: flex; align-items: center; gap: 10px; }
.pub-brand span:last-child { display: grid; line-height: 1.1; }
.pub-brand small { color: var(--muted); font-size: 12px; }
.pub-main { flex: 1; width: 100%; max-width: 560px; margin: 0 auto; padding: 8px 16px 32px; }
.pub-card { padding: 24px 20px; }
.pub-msg { text-align: center; margin-top: 6vh; }
.pub-card h1 { font-size: 22px; margin: 0 0 6px; }
.pub-card p { color: var(--text-2); margin: 0 0 16px; }
.pub-small { font-size: 12.5px; color: var(--muted) !important; }
.pub-center { display: flex; justify-content: center; padding-top: 20vh; }
.pub-spin { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--accent); animation: pub-spin .8s linear infinite; }
@keyframes pub-spin { to { transform: rotate(360deg); } }
.pub-last { border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; background: var(--chip); font-size: 14px; }
.pub-last.pending { background: var(--amber-soft); }
.pub-last.assigned, .pub-last.done { background: var(--green-soft); }
.pub-last.rejected { background: var(--red-soft); }
.pub-last-h { font-weight: 700; margin-bottom: 2px; }
.pub-why { margin-top: 6px; }
.pub-empty { color: var(--text-2); }
.pub-days { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
.pub-chip { flex: 0 0 auto; display: grid; justify-items: center; gap: 1px; width: 62px; padding: 8px 0; border: 1px solid var(--border); border-radius: 10px;
  background: var(--surface); color: var(--text); font: inherit; font-size: 12px; cursor: pointer; }
.pub-chip b { font-size: 18px; }
.pub-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
.pub-slot { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text);
  font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pub-chip.on, .pub-slot.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
.pub-send { width: 100%; justify-content: center; height: 44px; font-size: 15px; }
</style>
