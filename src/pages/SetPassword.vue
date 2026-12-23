<template>
  <main class="login-wrap">
    <form class="login-card" novalidate @submit.prevent="save">
      <div class="brand"><div class="brand-mark">W</div><div><div class="brand-name">Widebed</div><div class="brand-sub">Property Management</div></div></div>

      <p class="lead" v-if="state === 'loading'" style="margin-top:1.75rem">Checking your link…</p>

      <template v-else-if="state === 'form'">
        <h1>Set your password</h1>
        <p class="lead">For <b class="who">{{ email }}</b></p>
        <div class="notice error" v-if="err">{{ err }}</div>
        <div class="field">
          <label for="npw">New password</label>
          <div class="pw">
            <input class="input" id="npw" :type="showPw ? 'text' : 'password'" autocomplete="new-password" v-model="pw" required>
            <button type="button" @click="showPw = !showPw">{{ showPw ? 'Hide' : 'Show' }}</button>
          </div>
        </div>
        <ul class="pw-rules">
          <li v-for="r in rules" :key="r.id" :class="{ met: r.met }">{{ r.met ? '✓' : '•' }} {{ r.label }}</li>
        </ul>
        <div class="field">
          <label for="npw2">Type it again</label>
          <input class="input" id="npw2" :type="showPw ? 'text' : 'password'" autocomplete="new-password" v-model="pw2" required>
        </div>
        <button class="btn btn-primary full" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save password' }}</button>
      </template>

      <template v-else>
        <div class="centre">
          <h1>{{ state === 'ended' ? 'This link has ended' : 'Could not check the link' }}</h1>
          <p class="lead">{{ state === 'ended' ? 'It has expired or was already used.' : 'Check your internet connection, then open the link again.' }}</p>
        </div>
        <template v-if="state === 'ended'">
          <button class="btn btn-primary full" type="button" @click="leave('newlink')">Send me a new link</button>
          <p class="login-foot">Already set your password? <a href="#" class="link" @click.prevent="leave()">Sign in</a></p>
        </template>
      </template>
    </form>
  </main>
</template>

<script>
// The page a staff password email opens (23 Dec 2026). Public: the code in the link is what allows the change.
import { verifyPasswordResetCode } from 'firebase/auth';
import { auth, logOut } from '../lib/firebase.js';
import { PW_RULES, passwordProblem } from '../lib/password-rule.js';
import { saveNewPassword } from '../lib/password-mail.js';

export default {
  popups: false,
  data: () => ({ state: 'loading', email: '', pw: '', pw2: '', showPw: false, busy: false, err: '' }),
  computed: { rules() { return PW_RULES.map(r => ({ ...r, met: r.ok(this.pw) })); } },
  async created() {
    this.code = String(this.$route.query.oobCode || '');
    if (!this.code) return void (this.state = 'ended');
    try { this.email = await verifyPasswordResetCode(auth, this.code); this.state = 'form'; }
    catch (e) { this.state = e.code === 'auth/network-request-failed' ? 'failed' : 'ended'; }
  },
  methods: {
    async save() {
      if (this.state !== 'form') return;
      this.err = '';
      const bad = passwordProblem(this.pw);
      if (bad) return this.err = bad;
      if (this.pw !== this.pw2) return this.err = 'The two passwords are not the same.';
      this.busy = true;
      try {
        await saveNewPassword(this.code, this.pw);
        await this.leave('set');
      } catch (e) {
        if (e.status === 410) this.state = 'ended'; else this.err = e.message;
        this.busy = false;
      }
    },
    // Signs out anyone signed in on this browser, then a fresh sign-in page
    async leave(mark = '') {
      try { await logOut(); } catch (_) {}
      location.replace(mark ? `/?${mark}` : '/');
    }
  }
};
</script>

<style scoped>
.pw-rules { list-style: none; padding: 0; margin: -6px 0 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 13px; color: var(--muted); }
.pw-rules li.met { color: var(--ok, #2e7d32); }
.who { color: var(--text); overflow-wrap: anywhere; }
.centre { text-align: center; }
.full { width: 100%; }
</style>
