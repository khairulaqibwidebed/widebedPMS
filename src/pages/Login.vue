<template>
  <main class="login-wrap">
    <form class="login-card" novalidate @submit.prevent="signIn">
      <div class="brand"><div class="brand-mark">W</div><div><div class="brand-name">Widebed</div><div class="brand-sub">Property Management</div></div></div>
      <!-- 23 Dec 2026: after Forgot password -->
      <template v-if="sent">
        <div class="centre">
          <h1>Check your email</h1>
          <p class="lead">If <b class="who">{{ sent }}</b> has an account, a link is on its way.</p>
        </div>
        <div class="notice error" v-if="err">{{ err }}</div>
        <button type="button" class="btn btn-primary" style="width:100%" @click="sent = ''; err = ''">Back to sign in</button>
        <button type="button" class="btn" style="width:100%;margin-top:0.625rem" :disabled="busy || wait > 0" @click="sendLink(sent)">{{ busy ? 'Sending…' : wait > 0 ? `Sent. Try again in ${wait}s` : 'Send the email again' }}</button>
        <p class="login-foot">Can't find it? Look in your spam folder.</p>
      </template>
      <template v-else>
      <!-- 17 Nov 2026: one form for everyone. Staff type their email; housekeepers type the username HR gave them. -->
      <h1>Sign in</h1>
      <p class="lead">Use your email or username and your password.</p>

      <div class="notice warn" v-if="configMissing">Firebase is not connected yet. Paste your web app config into <b>src/firebase-config.js</b>.</div>
      <div class="notice error" v-if="err">{{ err }}</div>
      <div class="notice ok" v-if="ok">{{ ok }}</div>

      <div class="field">
        <label for="login">Email or username</label>
        <input class="input" id="login" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" v-model.trim="login" required>
      </div>
      <div class="field">
        <label for="password">Password</label>
        <div class="pw">
          <input class="input" id="password" :type="showPw ? 'text' : 'password'" autocomplete="current-password" v-model="password" required>
          <button type="button" @click="showPw = !showPw">{{ showPw ? 'Hide' : 'Show' }}</button>
        </div>
      </div>
      <div class="login-row">
        <span></span>
        <a href="#" class="link" @click.prevent="forgot">Forgot password?</a>
      </div>
      <button class="btn btn-primary" type="submit" style="width:100%" :disabled="busy || configMissing">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
      <p class="login-foot">Widebed staff only. Every sign-in is recorded.</p>
      </template>
    </form>
  </main>
</template>

<script>
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { sendPasswordMail } from '../lib/password-mail.js';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, configMissing, profileOf, ALLOWED_ROLES } from '../lib/firebase.js';
import { useSession } from '../stores/session.js';
import { hkEmail, cleanUsername } from '../lib/housekeeping.js';
import { homeFor } from '../nav.js';
import { guardAttempt } from '../lib/login-guard.js';

const NO_ACCESS = 'Your account has no access to this system yet. Ask a Director to give you a role.';
// 17 Nov 2026: AI Agent logins (role 'ai') read data only, never the screens
const AI_ONLY = "This is an AI Agent account. It reads data only and can't open the PMS screens.";
const MESSAGES = {
  'auth/invalid-credential': 'Email, username or password is wrong.',
  'auth/invalid-email': 'That email or username does not look right.',
  'auth/user-disabled': 'This account has been switched off. Ask a Director or HR.',
  'auth/missing-password': 'Enter your password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
  'auth/network-request-failed': 'No internet connection. Check your connection and try again.'
};

export default {
  popups: false,   // 16 Nov 2026: messages stay on the page here (lib/page-popups.js)
  data: () => ({ configMissing, login: '', password: '', showPw: false, busy: false, err: '', ok: '', sent: '', wait: 0 }),
  computed: {
    // No "@" means a username (housekeeping): it becomes the hidden sign-in address <username>@housekeeping.widebed.com
    isUsername() { return !!this.login && !this.login.includes('@'); },
    signInEmail() { return this.isUsername ? hkEmail(cleanUsername(this.login)) : this.login; }
  },
  beforeUnmount() { clearInterval(this.timer); },
  async created() {
    // Back from the set-password page (pages/SetPassword.vue)
    if ('set' in this.$route.query) this.ok = 'Password saved. Sign in with it.';
    if ('newlink' in this.$route.query) this.ok = 'Type your email, then click Forgot password.';
    if ('noaccess' in this.$route.query) this.err = this.$route.query.noaccess === 'ai' ? AI_ONLY : NO_ACCESS;
    // Already signed in with a working role: go straight to the dashboard.
    if (!configMissing) {
      const me = await useSession().check();
      if (me.user && ALLOWED_ROLES.includes(me.role)) this.$router.replace(me.weakPassword ? '/change-password' : homeFor(me.role));
    }
  },
  methods: {
    async signIn() {
      this.err = this.ok = '';
      if (!this.login) return this.err = 'Enter your email or username.';
      if (!this.password) return this.err = 'Enter your password.';
      this.busy = true;
      try {
        // 26 Nov 2026: the server checks the password first and counts wrong ones (lib/login-guard.js, api/login-guard.js)
        const g = await guardAttempt(this.signInEmail, this.password);
        if (g.ok === false) {
          this.err = g.code === 'auth/invalid-credential' && g.left > 0 && g.left <= 3
            ? `${g.error} ${g.left} ${g.left === 1 ? 'try' : 'tries'} left before sign-in is locked for 15 minutes.` : g.error;
          this.busy = false;
          return;
        }
        const cred = await signInWithEmailAndPassword(auth, this.signInEmail, this.password);
        const profile = await profileOf(cred.user);
        if (g.weak) profile.weakPassword = true;
        if (!ALLOWED_ROLES.includes(profile.role)) { await signOut(auth); throw { code: profile.role === 'ai' ? 'aionly' : 'noaccess' }; }
        try { await updateDoc(doc(db, 'users', cred.user.uid), { lastLoginAt: serverTimestamp() }); } catch (_) {}
        useSession().set({ user: cred.user, ...profile });
        // A staff password that misses the strong rule: change it before anything else (pages/ChangePassword.vue)
        this.$router.replace(profile.weakPassword ? '/change-password' : homeFor(profile.role));
      } catch (e) {
        this.err = e.code === 'aionly' ? AI_ONLY : e.code === 'noaccess' ? NO_ACCESS
          : ['auth/user-not-found', 'auth/wrong-password'].includes(e.code) ? MESSAGES['auth/invalid-credential']
          : (MESSAGES[e.code] || 'Could not sign in. Try again.');
        this.busy = false;
      }
    },
    async forgot() {
      this.err = this.ok = '';
      if (this.isUsername) return this.ok = 'Ask HR to set a new password for you. They can do it straight away on Staff accounts.';
      if (!this.login) return this.err = 'Type your email above first, then click Forgot password.';
      if (!this.busy) await this.sendLink(this.login);
    },
    // The server answers the same whether or not the email has an account, so nobody can test which ones do
    async sendLink(email) {
      this.err = this.ok = ''; this.busy = true;
      try {
        await sendPasswordMail(email);
        this.sent = email; this.wait = 30;
        clearInterval(this.timer);
        this.timer = setInterval(() => { if (--this.wait <= 0) clearInterval(this.timer); }, 1000);
      } catch (e) { this.err = e.message; }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.centre { text-align: center; }
.who { color: var(--text); overflow-wrap: anywhere; }
</style>
