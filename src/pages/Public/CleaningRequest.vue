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
            <div class="pub-small">{{ info.last.typeLabel + (PAY_TEXT[info.last.payMethod] ? ' · Payment: ' + PAY_TEXT[info.last.payMethod] : '') + (info.last.amount != null ? ' · RM ' + info.last.amount.toFixed(2) : '') }}</div>
            <div class="pub-small" v-if="info.last.open && info.last.payMethod === 'cash'">{{ `Please pay RM ${(info.last.amount || 0).toFixed(2)} in cash to the housekeeper after the cleaning.` }}</div>
            <div class="pub-small" v-if="info.last.open && info.last.payMethod === 'qr'">Your QR payment was received and will be checked by our team.</div>
            <div v-if="info.last.rejectReason" class="pub-why">{{ 'Reason: ' + info.last.rejectReason }}</div>
          </div>

          <template v-if="!info.last || !info.last.open">
            <div class="notice error" v-show="error">{{ error }}</div>
            <div class="pub-empty" v-if="!info.days.length">There are no days left to pick during your stay. Please contact Widebed.</div>
            <form v-else @submit.prevent="step === 1 ? next() : send()">
              <!-- 2 Dec 2026 (Khairul): two steps. 1: day and time. 2: payment and contact details, then send. -->
              <ol class="pub-steps" aria-label="Steps">
                <li :class="{ on: step === 1, done: step > 1 }" :aria-current="step === 1 ? 'step' : null"><span>1</span>Day and time</li>
                <li :class="{ on: step === 2 }" :aria-current="step === 2 ? 'step' : null"><span>2</span>Payment and contact</li>
              </ol>
              <div v-show="step === 1">
              <!-- 2 Dec 2026 (Khairul): a calendar from Sunday. A week; Week | Month when the days run over more than 7 days.
                   Days that can't be picked (outside the stay, too soon, too far, or a no-cleaning day) are grey. -->
              <!-- 2 Dec 2026 (Khairul): section label with Week | Month on its right; the date range between the arrows below -->
              <div class="field pub-sec">
                <!-- 2 Dec 2026 (Khairul): month view only (the Week | Month switch was taken out) -->
                <div class="pub-sec-h"><label>Day</label></div>
                <div class="cal-bar">
                  <button type="button" class="cal-nav" :disabled="page <= 0" aria-label="Earlier" @click="go(-1)">&#8249;</button>
                  <b class="cal-title">{{ pageTitle }}</b>
                  <button type="button" class="cal-nav" :disabled="page >= pages.length - 1" aria-label="Later" @click="go(1)">&#8250;</button>
                </div>
                <div class="cal-grid cal-head"><span class="cal-dow" v-for="w in DOW" :key="w">{{ w }}</span></div>
                <!-- 2 Dec 2026 (Khairul): swipe (phone) or scroll sideways (trackpad) to the next / previous week or month -->
                <div class="cal-view" @touchstart.passive="swipeStart" @touchend="swipeEnd" @wheel="wheel">
                <Transition :name="slide" mode="out-in">
                <div class="cal-grid" :key="view + page">
                  <template v-for="(c, i) in cells" :key="i">
                    <span v-if="!c" class="cal-blank"></span>
                    <button v-else type="button" class="cal-day" :class="{ on: form.date === c.d, off: !c.ok }" :disabled="!c.ok" :aria-pressed="String(form.date === c.d)"
                      :aria-label="dayText(c.d)" @click="form.date = c.d">
                      <b>{{ +c.d.slice(8, 10) }}</b><span v-if="view === 'week'">{{ mon(c.d) }}</span>
                    </button>
                  </template>
                </div>
                </Transition>
                </div>
              </div>
              <div class="field pub-sec"><div class="pub-sec-h"><label>Time</label></div>
                <div class="pub-slots">
                  <button v-for="s in info.slots" :key="s.id" type="button" class="pub-slot" :class="{ on: form.slotId === s.id }" :aria-pressed="String(form.slotId === s.id)" @click="form.slotId = s.id">
                    <b>{{ s.label }}</b><span v-if="s.time">{{ s.time }}</span>
                  </button>
                </div>
              </div>
              <div class="field pub-sec" v-if="info.types.length > 1"><div class="pub-sec-h"><label for="pubType">Type of cleaning</label></div>
                <select class="input" id="pubType" v-model="form.typeId">
                  <option value="">Choose one</option>
                  <option v-for="t in info.types" :key="t.id" :value="t.id">{{ t.label }}</option>
                </select>
              </div>
              <button class="btn btn-primary pub-send">Next</button>
              </div>

              <div v-if="step === 2">
                <!-- What they picked in step 1, with a way back -->
                <div class="pub-pick">
                  <div><b>{{ dayText(form.date) }}</b><span>{{ pickedSlotText }}</span></div>
                  <button type="button" class="link-btn" @click="back()">Change</button>
                </div>
                <!-- 2 Dec 2026 (Khairul): how the tenant will pay: Cash or QR -->
                <div class="field pub-sec"><div class="pub-sec-h"><label>Payment</label><b class="pub-amt" v-if="amount !== null">{{ 'RM ' + amount.toFixed(2) }}</b></div>
                  <div class="pub-slots">
                    <!-- 2 Dec 2026 (Khairul): no icons; a radio dot on the right shows the pick. QR only when the branch has a QR set. -->
                    <button v-for="p in PAY" :key="p.id" type="button" class="pub-slot pub-pay" :class="{ on: form.payMethod === p.id, off: p.id === 'qr' && !qrOk }"
                      :disabled="p.id === 'qr' && !qrOk" :aria-pressed="String(form.payMethod === p.id)" @click="form.payMethod = p.id">
                      <span class="pub-pay-txt"><b>{{ p.label }}</b><span>{{ p.id === 'qr' && !qrOk ? 'Not available here' : p.hint }}</span></span>
                      <span class="pub-radio" aria-hidden="true"></span>
                    </button>
                  </div>
                  <p class="pub-help" v-if="form.payMethod === 'cash'">{{ amount !== null ? `Pay RM ${amount.toFixed(2)} in cash to the housekeeper after the cleaning.` : 'Pay in cash to the housekeeper after the cleaning.' }}</p>

                  <!-- 2 Dec 2026 (Khairul): QR: pay first, then upload the screenshot (required). It goes to Offline Payments for checking. -->
                  <div class="pub-qr" v-if="form.payMethod === 'qr' && qrOk">
                    <!-- 2 Dec 2026 (Khairul): the QR big and centred, the amount and who it is paid to under it -->
                    <div class="pub-qr-top">
                      <button type="button" class="pub-qr-img" @click="qrFull = true" aria-label="View the QR full screen"><img :src="info.pay.qr" alt="Widebed payment QR"></button>
                      <div class="pub-qr-info">
                        <b class="pub-qr-amt">{{ 'RM ' + (amount || 0).toFixed(2) }}</b>
                        <span class="pub-small">to {{ info.pay.accountName || 'Widebed' }}</span>
                      </div>
                      <div class="pub-qr-acts">
                        <a class="btn btn-sm" :href="info.pay.qr" :download="'Widebed-QR' + qrExt">Save QR</a>
                        <button type="button" class="btn btn-sm" @click="qrFull = true">Full screen</button>
                      </div>
                    </div>
                    <ol class="pub-qr-steps">
                      <li>Scan the QR with your banking app, or save it and pick it from your gallery.</li>
                      <li>{{ `Pay exactly RM ${(amount || 0).toFixed(2)}.` }}</li>
                      <li>Upload the screenshot of your payment below.</li>
                    </ol>
                    <div class="field"><label class="req" for="pubSlip">Payment screenshot</label>
                      <!-- 2 Dec 2026: a preview of the picked file (from the phone itself, nothing extra is downloaded) -->
                      <div class="pub-slip-prev" v-if="slip.url">
                        <button type="button" v-if="!slip.pdf" class="pub-slip-img" @click="slipFull = true" aria-label="View the screenshot full screen"><img :src="slip.url" alt="Your payment screenshot"></button>
                        <a v-else class="pub-slip-pdf" :href="slip.url" target="_blank" rel="noopener">PDF · {{ slip.name }} <u>Open</u></a>
                      </div>
                      <label class="pub-up" :class="{ done: slip.done, busy: slip.busy }" for="pubSlip">
                        <input id="pubSlip" type="file" accept="image/*,application/pdf" @change="pickSlip" :disabled="slip.busy">
                        <span v-if="slip.busy">{{ `Uploading… ${slip.pct}%` }}</span>
                        <span v-else-if="slip.done"><b>Uploaded</b> {{ slip.name }} <u>Change</u></span>
                        <span v-else><b>Choose screenshot</b> Picture or PDF, up to 10 MB</span>
                      </label>
                      <div class="pub-help pub-err" v-if="slip.error">{{ slip.error }}</div>
                    </div>
                  </div>
                </div>
                <div class="field pub-sec"><div class="pub-sec-h"><label>Contact</label></div>
                  <div class="field"><label for="pubPhone">Phone number (optional)</label>
                    <input class="input" id="pubPhone" type="tel" inputmode="tel" autocomplete="tel" v-model="form.phone" maxlength="30" placeholder="e.g. 012 345 6789" aria-describedby="pubPhoneHelp">
                    <div class="pub-help" id="pubPhoneHelp">So our housekeeper can contact you.</div></div>
                  <div class="field"><label for="pubNotes">Anything we should know? (optional)</label>
                    <textarea class="input" id="pubNotes" v-model="form.notes" maxlength="500" style="height:80px" placeholder="e.g. Please focus on the kitchen"></textarea></div>
                </div>
                <p class="pub-small" v-if="info.note">{{ info.note }}</p>
                <div class="pub-foot">
                  <button type="button" class="btn pub-back" @click="back()">Back</button>
                  <button class="btn btn-primary pub-send" :class="{ off: !canSend }" :disabled="busy || !canSend">{{ busy ? 'Sending…' : 'Request cleaning' }}</button>
                </div>
                <p class="pub-small pub-send-why" v-if="!busy && sendWhy">{{ sendWhy }}</p>
              </div>
            </form>
          </template>
          <p class="pub-small" v-else>You can ask for another cleaning once this one is done.</p>

          <!-- The payment screenshot full screen -->
          <div class="pub-full" v-if="slipFull && slip.url && !slip.pdf" role="dialog" aria-modal="true" aria-label="Payment screenshot" @click.self="slipFull = false">
            <div class="pub-full-box">
              <img class="pub-slip-big" :src="slip.url" alt="Your payment screenshot">
              <button type="button" class="btn btn-primary" @click="slipFull = false">Close</button>
            </div>
          </div>

          <!-- The QR full screen (white, so another phone can scan it) -->
          <div class="pub-full" v-if="qrFull && info.pay && info.pay.qr" role="dialog" aria-modal="true" aria-label="Payment QR" @click.self="qrFull = false">
            <div class="pub-full-box">
              <img :src="info.pay.qr" alt="Widebed payment QR">
              <b>{{ info.pay.accountName || 'Widebed' }}</b>
              <span>{{ 'RM ' + (amount || 0).toFixed(2) }}</span>
              <div class="pub-qr-acts">
                <a class="btn" :href="info.pay.qr" :download="'Widebed-QR' + qrExt">Save QR</a>
                <button type="button" class="btn btn-primary" @click="qrFull = false">Close</button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </main>
  </div>
</template>

<script>
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PAY = [{ id: 'cash', label: 'Cash', hint: 'After the cleaning' }, { id: 'qr', label: 'QR', hint: 'Pay now' }];
const PAY_TEXT = { cash: 'Cash', qr: 'QR' };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STATUS_TEXT = {
  pending: 'Request sent: waiting for confirmation', assigned: 'Confirmed: a housekeeper is assigned',
  done: 'Last cleaning: done', rejected: 'Last request: not accepted', cancelled: 'Last request: cancelled'
};

// Dates as 'YYYY-MM-DD', worked out in UTC so the day never shifts
const addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dowOf = d => new Date(d + 'T00:00:00Z').getUTCDay();   // 0 = Sunday
const sundayOf = d => addD(d, -dowOf(d));

export default {
  data() { return { STATUS_TEXT, DOW, PAY, PAY_TEXT, stage: 'loading', info: null, error: '', busy: false, step: 1, view: 'month', page: 0, slide: 'cal-next', touchX: null, touchY: 0, wheelAt: 0, qrFull: false, slipFull: false, slip: { busy: false, done: false, pct: 0, name: '', error: '', payId: '', sig: '', url: '', pdf: false }, form: { date: '', slotId: '', typeId: '', payMethod: '', phone: '', notes: '' } }; },
  created() { document.title = 'Cleaning request · Widebed'; this.load(); },
  beforeUnmount() { if (this.slip.url) URL.revokeObjectURL(this.slip.url); },
  computed: {
    amount() { const a = this.info?.pay?.amount; return Number.isFinite(a) ? a : null; },
    // 2 Dec 2026: Request cleaning stays grey until a payment is picked (and, for QR, the screenshot is uploaded)
    sendWhy() {
      if (!this.form.payMethod) return 'Choose how you will pay.';
      if (this.form.payMethod === 'qr' && this.slip.busy) return 'Waiting for the screenshot to finish uploading…';
      if (this.form.payMethod === 'qr' && !this.slip.done) return 'Upload the screenshot of your QR payment first.';
      return '';
    },
    canSend() { return !this.sendWhy; },
    qrOk() { return !!(this.info?.pay?.qrOk && this.info.pay.qr); },
    qrExt() { return /^data:image\/jpe?g/.test(this.info?.pay?.qr || '') ? '.jpg' : '.png'; },
    pickedSlotText() {
      const s = (this.info?.slots || []).find(x => x.id === this.form.slotId), t = (this.info?.types || []).find(x => x.id === this.form.typeId);
      return [s ? s.label + (s.time ? ' (' + s.time + ')' : '') : '', this.info?.types?.length > 1 && t ? t.label : ''].filter(Boolean).join(' · ');
    },
    allowed() { return new Set(this.info?.days || []); },
    first() { return this.info?.days?.[0] || ''; },
    last() { const d = this.info?.days || []; return d[d.length - 1] || ''; },
    // More than 7 days from the first pickable day to the last: offer Month too
    long() { return !!this.first && addD(this.first, 7) <= this.last; },
    // Week: each Sunday from the first day's week to the last day's week. Month: each 'YYYY-MM' the days run over.
    pages() {
      if (!this.first) return [];
      const out = [];
      if (this.view === 'month') { for (let m = this.first.slice(0, 7); m <= this.last.slice(0, 7); m = addD(m + '-28', 7).slice(0, 7)) out.push(m); }
      else { for (let s = sundayOf(this.first); s <= this.last; s = addD(s, 7)) out.push(s); }
      return out;
    },
    cells() {
      const p = this.pages[this.page]; if (!p) return [];
      const cell = d => ({ d, ok: this.allowed.has(d) });
      if (this.view === 'week') return Array.from({ length: 7 }, (_, i) => cell(addD(p, i)));
      const start = p + '-01', lead = dowOf(start), out = Array(lead).fill(null);
      for (let d = start; d.slice(0, 7) === p; d = addD(d, 1)) out.push(cell(d));
      return out;
    },
    pageTitle() {
      const p = this.pages[this.page]; if (!p) return '';
      if (this.view === 'month') return `${MONTH[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}`;
      const e = addD(p, 6);
      return `${+p.slice(8, 10)} ${this.mon(p)}${p.slice(0, 4) !== e.slice(0, 4) ? ' ' + p.slice(0, 4) : ''} to ${+e.slice(8, 10)} ${this.mon(e)} ${e.slice(0, 4)}`;
    }
  },
  methods: {
    // Step 1 -> 2 once a day, time (and type when there are several) are picked
    next() {
      this.error = '';
      if (!this.form.date) return (this.error = 'Please choose a day.');
      if (!this.form.slotId) return (this.error = 'Please choose a time.');
      if (!this.form.typeId) return (this.error = 'Please choose the type of cleaning.');
      this.step = 2; window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    back() { this.error = ''; this.step = 1; },
    // 2 Dec 2026: the QR payment screenshot, straight to Drive (api/cleaning.js opens the upload). Picking again adds to the same record.
    async pickSlip(e) {
      const file = e.target.files?.[0]; e.target.value = '';
      const s = this.slip; if (!file) return;
      s.error = '';
      if (!/^image\//.test(file.type) && file.type !== 'application/pdf') return (s.error = 'Choose a picture or PDF of your payment.');
      if (file.size > 10 * 1024 * 1024) return (s.error = 'That file is too big (10 MB at most).');
      s.busy = true; s.pct = 0;
      const was = { url: s.url, pdf: s.pdf };
      s.url = URL.createObjectURL(file); s.pdf = file.type === 'application/pdf';
      try {
        const r = await fetch('/api/cleaning', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'slip', t: this.$route.params.token, name: file.name, mimeType: file.type, size: file.size, payId: s.payId, sig: s.sig }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.uploadUrl) throw new Error(j.error || 'The upload could not start. Please try again.');
        await new Promise((resolve, reject) => {
          const x = new XMLHttpRequest();
          x.open('PUT', j.uploadUrl);
          x.upload.onprogress = ev => { if (ev.lengthComputable) s.pct = Math.round(ev.loaded / ev.total * 100); };
          x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('The upload failed. Please try again.')));
          x.onerror = () => reject(new Error('The upload failed. Check your connection and try again.'));
          x.send(file);
        });
        Object.assign(s, { payId: j.payId, sig: j.sig, done: true, name: file.name });
        if (was.url) URL.revokeObjectURL(was.url);
      } catch (err) {
        s.error = err.message;
        URL.revokeObjectURL(s.url); Object.assign(s, s.done ? was : { url: '', pdf: false });
      }
      s.busy = false;
    },
    // One week (or month) back or forward; the grid slides the same way
    go(n) {
      const p = this.page + n; if (p < 0 || p >= this.pages.length) return;
      this.slide = n > 0 ? 'cal-next' : 'cal-prev'; this.page = p;
    },
    swipeStart(e) { const t = e.touches[0]; this.touchX = t.clientX; this.touchY = t.clientY; },
    swipeEnd(e) {
      if (this.touchX === null) return;
      const t = e.changedTouches[0], dx = t.clientX - this.touchX, dy = t.clientY - this.touchY; this.touchX = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) this.go(dx < 0 ? 1 : -1);
    },
    // Sideways trackpad / shift+wheel scroll: one step per gesture
    wheel(e) {
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (Math.abs(dx) < 25 || Math.abs(dx) < Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
      e.preventDefault();
      const now = Date.now(); if (now - this.wheelAt < 450) return;
      this.wheelAt = now; this.go(dx > 0 ? 1 : -1);
    },
    // Switch Week / Month and stay on the picked day (or the first day)
    setView(v) {
      this.view = v;
      const d = this.form.date || this.first;
      const i = this.pages.indexOf(v === 'month' ? d.slice(0, 7) : sundayOf(d));
      this.page = Math.max(0, i);
    },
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
      if (!this.form.payMethod) return (this.error = 'Please choose how you will pay: Cash or QR.');
      const qr = this.form.payMethod === 'qr';
      if (qr && this.slip.busy) return (this.error = 'Please wait for the screenshot to finish uploading.');
      if (qr && !this.slip.done) return (this.error = 'Please upload the screenshot of your QR payment.');
      this.busy = true;
      try {
        const r = await fetch('/api/cleaning', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ t: this.$route.params.token, ...this.form, ...(qr ? { payId: this.slip.payId, sig: this.slip.sig } : {}) }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Your request could not be sent. Please try again.');
        this.info = { ...this.info, last: j.last }; this.step = 1; this.qrFull = false; this.slipFull = false;
        if (this.slip.url) URL.revokeObjectURL(this.slip.url);
        this.slip = { busy: false, done: false, pct: 0, name: '', error: '', payId: '', sig: '', url: '', pdf: false };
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
/* Sections: a clear label (with Week | Month on the right for Day), then the choices */
.pub-sec { margin-bottom: 20px; }
.pub-sec-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 30px; margin-bottom: 8px; }
.pub-sec-h label { margin: 0; font-size: 14px; font-weight: 700; color: var(--text); }
.cal-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.cal-title { font-size: 14px; text-align: center; flex: 1; min-width: 0; }
.cal-nav { width: 32px; height: 32px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.cal-nav:disabled { opacity: .35; cursor: default; }
.cal-mode { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; flex: none; }
.cal-mode button { border: 0; background: var(--surface); color: var(--text-2); font: inherit; font-size: 12.5px; padding: 5px 12px; cursor: pointer; }
.cal-mode button.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.cal-head { margin-bottom: 6px; }
.cal-view { overflow: hidden; touch-action: pan-y; }
.cal-next-enter-active, .cal-next-leave-active, .cal-prev-enter-active, .cal-prev-leave-active { transition: transform .16s ease, opacity .16s ease; }
.cal-next-enter-from, .cal-prev-leave-to { transform: translateX(24px); opacity: 0; }
.cal-next-leave-to, .cal-prev-enter-from { transform: translateX(-24px); opacity: 0; }
.cal-dow { text-align: center; font-size: 12px; color: var(--muted); padding-bottom: 2px; }
.cal-day { display: grid; justify-items: center; align-content: center; gap: 1px; min-height: 52px; padding: 6px 0; border: 1px solid var(--border); border-radius: 10px;
  background: var(--surface); color: var(--text); font: inherit; font-size: 11.5px; cursor: pointer; }
.cal-day b { font-size: 17px; }
.cal-day.off { background: var(--chip); color: var(--muted); border-color: transparent; cursor: not-allowed; opacity: .55; }
.cal-day.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
.pub-slots { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.pub-slot { display: grid; align-content: start; gap: 2px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text);
  font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pub-slot b { font-size: 14px; }
.pub-slot span { color: var(--text-2); font-size: 12.5px; }
.pub-slot.on { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
.pub-send { width: 100%; justify-content: center; height: 44px; font-size: 15px; }
/* 2 Dec 2026: two steps */
.pub-steps { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 0; margin: 0 0 18px; }
.pub-steps li { display: flex; align-items: center; gap: 8px; padding-top: 8px; border-top: 3px solid var(--border); font-size: 12.5px; color: var(--muted); }
.pub-steps li span { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--chip); font-size: 11px; font-weight: 700; flex: none; }
.pub-steps li.on, .pub-steps li.done { border-top-color: var(--accent); color: var(--text); font-weight: 600; }
.pub-steps li.on span, .pub-steps li.done span { background: var(--accent); color: #fff; }
.pub-pick { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; margin-bottom: 20px; border-radius: 10px; background: var(--chip); font-size: 13px; }
.pub-pick > div { display: grid; gap: 2px; }
.pub-pick span { color: var(--text-2); }
.link-btn { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; text-decoration: underline; flex: none; }
.pub-foot { display: grid; grid-template-columns: auto 1fr; gap: 8px; }
.pub-pay { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.pub-pay-txt span, .pub-pay-txt b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pub-pay-txt { display: grid; gap: 2px; min-width: 0; }
.pub-radio { width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--border); background: var(--surface); flex: none; transition: border-color .15s, box-shadow .15s; }
.pub-pay.on .pub-radio { border-color: var(--accent); box-shadow: inset 0 0 0 3px var(--surface), inset 0 0 0 9px var(--accent); }
.pub-pay-txt span { color: var(--text-2); font-size: 12.5px; }
/* 2 Dec 2026: payment amount, QR and screenshot upload */
.pub-amt { font-size: 15px; color: var(--text); }
.pub-pay.off { opacity: .5; cursor: not-allowed; }
.pub-qr { margin-top: 12px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); display: grid; gap: 12px; }
.pub-qr-top { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.pub-qr-img { width: min(280px, 100%); padding: 8px; border: 1px solid var(--border); border-radius: 12px; background: #fff; cursor: zoom-in; }
.pub-qr-img img { width: 100%; height: auto; max-height: 420px; object-fit: contain; display: block; }
.pub-qr-info { display: grid; gap: 2px; min-width: 0; font-size: 14px; }
.pub-qr-info .pub-small { overflow-wrap: anywhere; }
.pub-qr-amt { font-size: 22px; }
.pub-qr-acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 4px; }
.pub-qr-acts .btn { text-decoration: none; }
.pub-qr-steps { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-2); display: grid; gap: 3px; }
.pub-qr .field { margin: 0; }
.pub-slip-prev { display: flex; justify-content: center; margin-bottom: 8px; }
.pub-slip-img { width: min(200px, 100%); padding: 6px; border: 1px solid var(--border); border-radius: 10px; background: #fff; cursor: zoom-in; }
.pub-slip-img img { display: block; width: 100%; height: auto; max-height: 280px; object-fit: contain; }
.pub-slip-pdf { padding: 10px 14px; border: 1px solid var(--border); border-radius: 10px; font-size: 13px; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.pub-full-box img.pub-slip-big { aspect-ratio: auto; max-height: calc(100vh - 140px); }
/* Not ready: the theme colour, faded, not clickable */
.pub-send.off, .pub-send.off:hover { opacity: .45; cursor: not-allowed; box-shadow: none; filter: none; transform: none; }
.pub-send-why { margin: 8px 0 0; text-align: right; }
.pub-up { position: relative; display: block; padding: 14px; border: 1.5px dashed var(--border); border-radius: 10px; text-align: center; font-size: 13px; color: var(--text-2); cursor: pointer; }
.pub-up input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.pub-up b { display: block; color: var(--accent); font-size: 14px; }
.pub-up.done { border-style: solid; border-color: var(--green); background: var(--green-soft); }
.pub-up.done b { color: var(--green); display: inline; margin-right: 4px; }
.pub-up.busy { cursor: progress; }
.pub-up:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.pub-err { color: var(--red) !important; }
.pub-full { position: fixed; inset: 0; z-index: 300; background: rgba(0, 0, 0, .6); display: grid; place-items: center; padding: 16px; }
.pub-full-box { background: #fff; color: #111; border-radius: 16px; padding: 20px; width: min(420px, 100%); display: grid; justify-items: center; gap: 6px; text-align: center; }
.pub-full-box img { width: 100%; max-width: 340px; aspect-ratio: 1; object-fit: contain; }
.pub-full-box .pub-qr-acts { margin-top: 8px; }
.pub-help { margin-top: 4px; font-size: 12.5px; color: var(--muted); }
/* Placeholders are examples: lighter than typed text (16px kept so phones don't zoom in) */
.pub-card .input::placeholder { color: var(--muted); opacity: .7; }
.pub-back { height: 44px; padding: 0 18px; font-size: 15px; }
</style>
