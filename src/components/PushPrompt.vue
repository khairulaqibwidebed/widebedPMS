<template>
  <div class="modal-back" v-if="show">
    <div class="modal pp" role="dialog" aria-modal="true" aria-labelledby="ppTitle">
      <h2 id="ppTitle">Turn on notifications</h2>
      <p>Get your jobs, requests and approvals on this device, even when the PMS is closed.</p>
      <div class="notice warn" v-if="blocked">Notifications are blocked for the PMS. Allow them in this device's settings (Settings &gt; Notifications, or the browser's site settings), then come back here.</div>
      <div class="notice error" v-if="error">{{ error }}</div>
      <div class="modal-foot">
        <button type="button" class="btn" @click="later">Later</button>
        <button type="button" class="btn btn-primary" v-if="!blocked" :disabled="busy" @click="turnOn">{{ busy ? 'Turning on…' : 'Turn on' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
// 10 Dec 2026 (Khairul): the installed app asks for notifications until they are on. "Later" hides it until the next
// day. Browsers only show their Allow box after a tap, and a site cannot turn push on by itself.
// Only where push works (production build with the VAPID key) and only in the installed app, not a browser tab.
import { useSession } from '@/stores/session.js';
import { alerts, turnOnAlerts } from '@/lib/desktop-alerts.js';
import { pushProblem } from '@/lib/push.js';

const KEY = 'wb.pushLater';
const today = () => new Date().toDateString();
const installed = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const snoozed = () => { try { return localStorage.getItem(KEY) === today(); } catch (_) { return false; } };

export default {
  data() { return { alerts, me: useSession(), ready: false, hidden: false, busy: false, error: '' }; },
  computed: {
    show() { return this.ready && !this.hidden && !this.alerts.on; },
    blocked() { return this.alerts.permission === 'denied'; }
  },
  async created() {
    if (!this.alerts.supported || !installed() || snoozed() || await pushProblem()) return;
    this.ready = true;
    // Coming back from the phone's settings: read the permission again
    this.recheck = () => { if (document.visibilityState === 'visible') this.alerts.permission = Notification.permission; };
    document.addEventListener('visibilitychange', this.recheck);
  },
  unmounted() { if (this.recheck) document.removeEventListener('visibilitychange', this.recheck); },
  methods: {
    later() {
      try { localStorage.setItem(KEY, today()); } catch (_) { /* hidden until the next start */ }
      this.hidden = true;
    },
    async turnOn() {
      this.busy = true; this.error = '';
      try {
        if (!(await turnOnAlerts(this.me.role)) && !this.blocked) this.error = 'Notifications were not allowed. Tap Turn on to try again.';
      } catch (e) { console.warn(e); this.error = 'Notifications could not be turned on.'; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.pp { max-width: 420px; }
.pp p { margin: 0 0 12px; color: var(--text-2); }
</style>
