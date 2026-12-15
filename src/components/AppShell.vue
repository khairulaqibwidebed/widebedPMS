<template>
  <div class="app" :class="{ collapsed: rail }">
    <!-- Phone: tap outside the slide-in menu to close it -->
    <div class="nav-scrim" v-if="menuOpen && !wide" @click="menuOpen = false"></div>
    <aside class="sidebar" :class="{ open: menuOpen }" v-esc="() => { menuOpen = false }">
      <div class="brand">
        <div class="brand-mark">W</div>
        <div class="brand-text"><div class="brand-name">Widebed</div><div class="brand-sub">Property Management</div></div>
      </div>

      <nav>
        <template v-for="(g, i) in groups" :key="i">
          <div v-if="!g.label" :class="{ 'nav-flat-after': i > 0 && groups[i - 1].label }">
            <NavItem v-for="it in g.items" :key="it.label" :item="it" :active="active" :collapsed="rail" @soon="notBuilt" />
          </div>
          <template v-else>
            <button class="nav-group-btn" :class="{ 'has-active': hasActive(g), 'is-open': isOpen(g, i) }" :aria-expanded="rail ? null : String(isOpen(g, i))" :title="rail ? g.label : null" @click="toggle(g, i)">
              <svg class="grp-icon" viewBox="0 0 24 24" aria-hidden="true" v-html="groupIcon(g)"></svg>
              <span class="grp-label">{{ g.label }}</span>
              <span class="chev">›</span>
            </button>
            <!-- Slides open/closed instead of jumping (was v-show). Closed groups stay in the page but can't be tabbed into. -->
            <div class="nav-fold" :class="{ open: isOpen(g, i) }" :inert="!isOpen(g, i) || null">
              <div class="nav-group">
                <NavItem v-for="it in g.items" :key="it.label" :item="it" :active="active" :collapsed="rail" @soon="notBuilt" />
              </div>
            </div>
          </template>
        </template>
      </nav>

      <!-- Sidebar footer: What's New (orange dot = an update posted since this browser last opened it) and the collapse toggle on one row. -->
      <div class="side-foot">
        <NavItem class="foot-new" :class="{ unread: whatsNew.unread }" :item="{ label: 'What\'s New', icon: 'sparkle', to: '/whats-new' }" :active="active" :collapsed="rail" />
        <button class="sidebar-toggle" type="button" :aria-expanded="wide ? String(!rail) : null" :aria-label="!wide ? 'Close menu' : rail ? 'Expand sidebar' : 'Collapse sidebar'" :title="!wide ? 'Close menu' : rail ? 'Expand sidebar' : 'Collapse sidebar'" @click="toggleSidebar">
          <svg class="toggle-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path class="collapse-arrow" d="m16 15-3-3 3-3"/></svg>
          <span class="toggle-label">{{ wide ? 'Collapse' : 'Close menu' }}</span>
        </button>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="btn menu-btn" aria-label="Open menu" :aria-expanded="String(menuOpen)" @click="menuOpen = !menuOpen">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
        <router-link class="top-brand" to="/" aria-label="Widebed PMS home"><span class="brand-mark">W</span><span>Widebed PMS</span></router-link>
        <button class="search-btn" @click="paletteOpen = true"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="5.5"/><path d="M11 11l4 4"/></svg> <span>Search</span><kbd>Ctrl K</kbd></button>
        <div class="user-menu" v-click-outside="() => { userOpen = false }" v-esc="() => { userOpen = false }">
          <button type="button" class="user-id" :class="{ open: userOpen }" @click="userOpen = !userOpen" aria-haspopup="menu" :aria-expanded="String(userOpen)">
            <Avatar :uid="me.user?.uid" :name="me.name" :role="me.role" :size="30" /><span class="user-name">{{ me.name }}</span>
            <span class="role-badge role-tint" :style="roleTint(me.role)">{{ ROLE_LABEL[me.role] || me.role }}</span>
            <svg class="um-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <!-- Account menu: profile and log out, one click from any page -->
          <div class="um-pop" role="menu" v-show="userOpen">
            <div class="um-head">
              <Avatar :uid="me.user?.uid" :name="me.name" :role="me.role" :size="40" />
              <div class="um-who"><b>{{ me.name }}</b><span>{{ me.user?.email || '' }}</span></div>
            </div>
            <router-link class="um-item" role="menuitem" to="/Settings/appearance" @click="userOpen = false">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
              Profile &amp; Appearance
            </router-link>
            <button type="button" class="um-item" role="menuitem" @click="refreshData">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>
              Refresh saved data
            </button>
            <button type="button" class="um-item danger" role="menuitem" @click="signOutHere">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>
              Log out
            </button>
          </div>
        </div>
        <!-- Notifications: icon only for now (system on Khairul's to-do list). Log out is on Profile & Appearance.
        <button class="btn bell-btn" aria-label="Notifications" title="Notifications" @click="notBuilt('Notifications')"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg></button> -->
        <!-- Neo's Notification -->
        <NotificationBell />
        <!-- <button class="btn bell-btn" aria-label="Notifications" title="Notifications" @click="$router.push('/notifications')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>
          <span v-if="unreadCount > 0" class="notification-dot" :title="`${unreadCount} unread notifications`"></span>
        </button> -->
      </header>
      <div class="quota-bar" role="alert" v-if="quota.hit && !quota.hiddenAt">
        <b>The free daily Firestore limit is used up.</b>
        <span>{{ `Pages can't load or save data until it resets at about ${resetAt}. Saved copies still show. Please stop reloading.` }}</span>
        <button type="button" class="btn" @click="quota.hiddenAt = Date.now()">Hide</button>
      </div>
      <!-- PWA (lib/pwa.js): no connection, and a new version waiting -->
      <div class="pwa-bar off" role="status" v-if="pwa.offline">
        <b>You're offline.</b><span>Pages can't load or save until the connection is back.</span>
      </div>
      <!-- 23 Nov 2026 (Khairul): a new version is a popup in the middle of the screen that can't be closed; Reload is the only way on -->
      <div class="upd-back" v-if="pwa.updateReady" role="alertdialog" aria-modal="true" aria-labelledby="updTitle" aria-describedby="updText">
        <div class="upd-box">
          <span class="upd-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></span>
          <h2 id="updTitle">A new version of the PMS is ready</h2>
          <!-- 4 Dec 2026: forms with drafts (lib/drafts.js) come back after the reload; when the person returns after a
               minute away it updates by itself (lib/pwa.js) -->
          <p id="updText" v-if="pwa.updating">Updating. What you were typing will come back.</p>
          <p id="updText" v-else>Reload to keep working. You come back to this page, and forms that keep drafts come back as you left them. Passwords and files you picked but haven't uploaded are not kept.</p>
          <button type="button" class="btn btn-primary upd-btn" :disabled="reloadingApp || pwa.updating" @click="reloadingApp = true; applyUpdate()" ref="updBtn">{{ reloadingApp || pwa.updating ? 'Reloading…' : 'Reload now' }}</button>
        </div>
      </div>
      <!-- 2 Dec 2026: a page whose route has meta.viewKey stays mounted while only its tab / query changes (it follows $route itself);
           every other page is rebuilt on each address change as before -->
      <RouterView :key="pageKey($route)" />
    </div>
    <!-- Phone tab bar (24 Nov 2026): the pages everyone uses most, one thumb away. Every role has Dashboard, Issues and
         Notifications. Shown on phones only (app.css hides it while a pop-up, side panel or full-screen form is open, or
         while typing). Menu opens the same slide-in sidebar as the button at the top. -->
    <nav class="tabbar" aria-label="Quick links">
      <router-link to="/Dashboard" class="tab-it" :class="{ on: active === 'Dashboard' }">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
        <span>Home</span>
      </router-link>
      <router-link to="/Operations/issues" class="tab-it" :class="{ on: active === 'Issues' }">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
        <span>Issues</span>
      </router-link>
      <button type="button" class="tab-it" @click="paletteOpen = true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <span>Search</span>
      </button>
      <router-link to="/Notifications" class="tab-it" :class="{ on: active === 'Notifications' }">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        <span>Alerts</span>
      </router-link>
      <button type="button" class="tab-it" :class="{ on: menuOpen }" :aria-expanded="String(menuOpen)" @click="menuOpen = !menuOpen">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        <span>Menu</span>
      </button>
    </nav>
    <CommandPalette v-if="paletteOpen" :groups="groups" @close="paletteOpen = false" />
    <PushPrompt />
    <!-- Tutorial Guide walkthroughs (14 Dec 2026): dims the page and points at one element per step -->
    <TourOverlay />
  </div>
</template>

<script>
import { navFor } from '../nav.js';
import { ROLE_LABEL, logOut } from '../lib/firebase.js';
import { refreshPush, forgetDevice } from '../lib/push.js';
import { clearCache } from '../lib/cache.js';
import { quota, resetTime } from '../lib/quota.js';
import { notBuilt } from '../lib/toast.js';
import { useSession } from '../stores/session.js';
import NavItem from './NavItem.vue';
import Avatar from './Avatar.vue';
import { roleTint } from '../lib/avatars.js';
import CommandPalette from './CommandPalette.vue';
import PushPrompt from './PushPrompt.vue';
import { NAV_ICONS } from './NavIcons.js';
import { whatsNew, checkWhatsNew } from '../lib/whats-new.js';
// import { triggerPushNotification } from '../lib/push.js';
import NotificationBell from '@/components/NotificationBell.vue'
import { pwa, applyUpdate } from '../lib/pwa.js';
import { restoreScroll } from '../lib/drafts.js';
import TourOverlay from './tour/TourOverlay.vue';
import { useTour } from '../stores/tour.js';


// Whether the whole sidebar is collapsed to an icon rail, remembered in this browser.
const COLLAPSED_KEY = 'wb.navCollapsed';
function readCollapsed() { try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch (_) { return false; } }

// The icon rail only exists on desktop. Keep this equal to the breakpoint in the <style> block below,
// and one pixel above the 1024px where app.css turns the sidebar into a drawer (24 Nov 2026: was 861 / 860, so a
// half-screen desktop window or a tablet now gets the drawer and the whole width for the page).
const DESKTOP_QUERY = '(min-width: 1025px)';

export default {
  components: { NavItem, CommandPalette, Avatar, NotificationBell, PushPrompt, TourOverlay },
  data: () => ({
    ROLE_LABEL, quota, whatsNew, pwa, reloadingApp: false, menuOpen: false, userOpen: false, paletteOpen: false, openGroup: -1,
    collapsed: readCollapsed(),
    wide: window.matchMedia(DESKTOP_QUERY).matches
  }),
  computed: {
    resetAt: () => resetTime(),
    me: () => useSession(),
    tour: () => useTour(),
    // Main role's sidebar plus the pages of any extra departments (nav.js navFor).
    groups() { return navFor(this.me); },
    // navLabel: a sub-page that keeps its parent's sidebar item lit and its group open (e.g. New booking under Bookings)
    active() { return this.$route.meta.navLabel || this.$route.meta.label; },
    // Collapsed AND on desktop. On mobile the sidebar is always the full drawer.
    rail() { return this.collapsed && this.wide; },
    // Neo's Notification: return a mock unread count (e.g., 2) so it doesn't crash
    // unreadCount() { 
    //   return 2; 
    // }
    
  },
  watch: {
    // Phone: the page behind the open menu doesn't scroll
    menuOpen(v) { document.documentElement.classList.toggle('nav-locked', v && !this.wide); },
    wide(v) { if (v) this.menuOpen = false; },
    // Tutorial Guide (14 Dec 2026): a walkthrough step points at a sidebar item. Open its group, leave the icon rail
    // for this visit (the saved choice is not changed) or open the drawer on small screens. label null = step is on
    // the page: close the drawer again.
    'tour.nav'(n) {
      if (!n.label) { if (!this.wide) this.menuOpen = false; return; }
      const i = this.groups.findIndex(g => g.items.some(it => it.label === n.label));
      if (i !== -1 && this.groups[i].label) this.openGroup = i;
      if (this.wide) this.collapsed = false; else this.menuOpen = true;
    },
    // Only the current page's group is open. On an ungrouped page (Dashboard, What's New) every group stays closed —
    // it used to open the first group (Portfolio), which looked like Portfolio opening by itself.
    $route: {
      immediate: true,
      handler() {
        this.menuOpen = false; this.userOpen = false;
        this.openGroup = this.groups.findIndex(g => g.label && g.items.some(it => it.label === this.active));
      }
    }
  },
  mounted() {
    checkWhatsNew();
    this.$router.isReady().then(restoreScroll);   // after a reload or update, back to where the page was scrolled (lib/drafts.js)
    refreshPush(this.me.role);   // keeps this device's push token fresh, if push is on (lib/push.js)
    this.onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.paletteOpen = true; } };
    document.addEventListener('keydown', this.onKey);
    this.mq = window.matchMedia(DESKTOP_QUERY);
    this.onMq = e => { this.wide = e.matches; };
    this.mq.addEventListener('change', this.onMq);

    // (3 Nov 2026) No browser-notification permission prompt on every load: nothing uses it yet. Ask only when phone
    // push notifications are built, and then from a button the person presses.
    // setTimeout(() => {
    //   triggerPushNotification(
    //     'New Task Assigned',
    //     'AC not cooling in Room 302 has been assigned to you.',
    //     '/Operations/issues'
    //   );
    // }, 3000);
  },
  unmounted() {
    document.removeEventListener('keydown', this.onKey);
    this.mq.removeEventListener('change', this.onMq);
  },
  methods: {
    // Which page instance the address belongs to. keepTabs: only ?tab= changing keeps the page (and its data) as it is;
    // any other change in the address still opens it afresh (3 Dec 2026)
    pageKey(r) {
      if (r.meta.viewKey) return r.meta.viewKey;
      if (!r.meta.keepTabs) return r.fullPath;
      return r.path + JSON.stringify(Object.entries(r.query).filter(([k]) => k !== 'tab').sort());
    },
    applyUpdate,
    // This device stops getting the person's pushes, then sign out
    async signOutHere() { await forgetDevice(); await logOut(); },
    async refreshData() { await clearCache(); location.reload(); },
    notBuilt, roleTint,
    groupIcon(g) { return NAV_ICONS[g.icon] || NAV_ICONS.dot; },
    hasActive(g) { return g.items.some(it => it.label === this.active); },
    setCollapsed(v) {
      this.collapsed = v;
      try { localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0'); } catch (_) {}
    },
    // Desktop: collapse or expand the icon rail. Phone: the sidebar is a drawer, so the same button closes it.
    toggleSidebar() {
      if (!this.wide) { this.menuOpen = false; return; }
      this.setCollapsed(!this.collapsed);
    },
    // Every role (6 Nov 2026, was Directors only): one group open at a time, the current page's. Clicking another
    // header opens it and closes the rest; clicking the open one closes it.
    isOpen(g, i) { return this.openGroup === i; },
    // Open a group (used when a department icon is clicked in the rail).
    reveal(g, i) { this.openGroup = i; },
    toggle(g, i) {
      // Clicking a department icon in the rail expands the sidebar with that department open.
      if (this.rail) { this.setCollapsed(false); this.reveal(g, i); return; }
      this.openGroup = this.openGroup === i ? -1 : i;
    }
  }
};
</script>

<style>
/* .app { --sidebar-w: 240px; --nav-ease: cubic-bezier(.4, 0, .2, 1); } */
.app {display: flex;min-height: 100vh;min-height: 100dvh;width: 100%;overflow-x: hidden;--sidebar-w: 268px;--topbar-h: 60px;--nav-ease: cubic-bezier(.4, 0, .2, 1);}
/* Main content area sits next to the sidebar and scrolls independently */
.main {flex: 1;display: flex;flex-direction: column;min-width: 0; /* Prevents flex children from pushing wider than screen */height: 100vh;height: 100dvh;overflow-y: auto;}
/* Fixed/sticky topbar height */
.topbar {height: var(--topbar-h);flex-shrink: 0;display: flex;align-items: center;padding: 0 20px;background: var(--surface);border-bottom: 1px solid rgba(128, 128, 128, 0.2);position: sticky;top: 0;z-index: 10;}
/* Global content container for all views */
/* Fills the space beside the sidebar (open or collapsed) and stays centred; only very wide screens hit the cap.
   Side padding grows with the screen so big monitors don't look cramped at the edges. */
main.content {flex: 1;width: 100%;max-width: none;margin: 0;padding: clamp(20px, 2.2vw, 36px) clamp(16px, 3vw, 56px) 48px;box-sizing: border-box;}
/* Ensure flex grids inside dashboards scale down on smaller screens */
.grid-2 {display: grid;grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));gap: 20px;}   /* min(…, 100%): fits small phones (330px) too (24 Nov 2026) */

/* Department header: icon + label + chevron. */
.nav-group-btn { display: flex; align-items: center; gap: 10px; white-space: nowrap; overflow: hidden; transition: gap .25s var(--nav-ease), padding .25s var(--nav-ease), background .2s ease; }
.nav-group-btn .chev { margin-left: auto; }
/* Opening and closing a department: the height animates to whatever the pages need (no measuring in JS),
   while the pages fade and drop in slightly. */
.nav-fold {
  display: grid; grid-template-rows: 0fr; overflow: hidden; opacity: 0;
  transition: grid-template-rows .3s var(--nav-ease), opacity .18s ease;
}
.nav-fold.open { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows .3s var(--nav-ease), opacity .25s ease .05s; }
.nav-fold > .nav-group { min-height: 0; transform: translateY(-6px); transition: transform .3s var(--nav-ease); }
.nav-fold.open > .nav-group { transform: translateY(0); }
.nav-group-btn .chev { transition: transform .25s var(--nav-ease); }
.nav-group-btn:hover .grp-icon, .nav-group-btn.has-active .grp-icon { opacity: 1; }
.grp-icon { transition: opacity .2s ease; }
/* Current page's group, folded shut (6 Nov 2026): the header lights up in the theme colour so you can see where you are */
.nav-group-btn { border-radius: 8px; transition: gap .25s var(--nav-ease), padding .25s var(--nav-ease), background .2s ease, color .2s ease; }
/* The header has more space above the label than below, so the highlight is drawn from 8px down to sit evenly around it */
.nav-group-btn { position: relative; isolation: isolate; }
.nav-group-btn::after { content: ""; position: absolute; inset: 8px 0 0; border-radius: 8px; z-index: -1; background: transparent; transition: background .2s ease; }
.nav-group-btn.has-active:not(.is-open) { color: var(--accent); }
.nav-group-btn.has-active:not(.is-open)::after { background: var(--accent-soft); }

/* Pages inside a department (6 Nov 2026): indented under the header with one thin guide line down the group;
   the current page lights its part of the line in the theme colour. Slightly smaller text than Dashboard and Issues. */
.nav-group { margin-left: 21px; padding-left: 8px; border-left: 1px solid var(--border); margin-bottom: 4px; }
.nav-group .nav-item { position: relative; font-size: 14px; padding-left: 10px; }
.nav-group .nav-item::before { content: ""; position: absolute; left: -10px; top: 50%; width: 3px; height: 0; margin-top: 0; border-radius: 2px;
  background: var(--accent); opacity: 0; transition: opacity .15s, height .15s, margin-top .15s; }
.nav-group .nav-item:hover::before { opacity: .5; height: 16px; margin-top: -8px; }
.nav-group .nav-item.active::before { opacity: 1; height: 22px; margin-top: -11px; }
.nav-group-btn { padding-top: 14px; padding-bottom: 6px; }
.grp-icon { width: 18px; height: 18px; flex-shrink: 0; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; opacity: .8; }
.grp-label { overflow: hidden; max-width: 180px; opacity: 1; transition: max-width .25s var(--nav-ease), opacity .2s ease; }

/* Sidebar toggle: styled like a nav item, shown on every screen size (on a phone it closes the drawer). */
.sidebar-toggle {
  display: flex; align-items: center; gap: 10px;
  width: calc(100% - 16px); margin: 6px 8px 10px; padding: 8px 10px; flex-shrink: 0;
  background: none; border: 0; border-radius: 8px;
  color: inherit; font: inherit; text-align: left; cursor: pointer;
  opacity: .75; transition: opacity .2s ease, background .2s ease, gap .25s var(--nav-ease);
}
.sidebar-toggle:hover { opacity: 1; background: rgba(128, 128, 128, .12); }
.toggle-icon { flex-shrink: 0; }
.toggle-label { white-space: nowrap; overflow: hidden; max-width: 160px; opacity: 1; transition: max-width .25s var(--nav-ease), opacity .2s ease; }
.collapse-arrow { transition: transform .25s var(--nav-ease); transform-origin: 12px 12px; }

/* Column layout on every screen size: brand on top, nav scrolls in the middle, toggle pinned at the bottom. */
.sidebar { display: flex; flex-direction: column; }
.sidebar > .brand { flex-shrink: 0; }
.sidebar { padding-bottom: 6px; }
.side-foot { flex: 0 0 auto; display: flex; align-items: center; gap: 4px; margin-top: auto; padding: 6px 0 0; border-top: 1px solid rgba(128, 128, 128, .2); }
.side-foot .foot-new { flex: 1 1 auto; min-width: 0; }
.side-foot .foot-new { position: relative; }
.side-foot .foot-new.unread::after { content: ""; position: absolute; top: 9px; left: 24px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--surface); }
.sidebar > nav { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; }
/* 19 Nov 2026: the menu's scrollbar sits in the sidebar's right padding, not on top of the menu items (a Windows
   scrollbar is drawn inside the box and covered the right end of the highlighted item). Thin, and space kept for it
   so the items don't jump when the list grows long enough to scroll. */
.sidebar > nav { scrollbar-width: thin; scrollbar-gutter: stable; margin-right: -12px; padding-right: 4px; }
/* A long page name ends in … instead of running under the edge */
.sidebar .nav-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.side-foot .sidebar-toggle { flex: 0 0 auto; width: 40px; height: 40px; margin: 0; padding: 0; justify-content: center; gap: 0; border-radius: 8px; }
.side-foot .toggle-label { display: none; }

/* Neo's Notification: */
.bell-btn {position: relative;}
.notification-dot {position: absolute;top: 8px;right: 8px;width: 8px;height: 8px;background-color: #e53935;border-radius: 50%;border: 2px solid var(--surface);}

/* Drawer (half screen, tablet, phone): dvh so the pinned button is not hidden under the browser's address bar; keep clear of the home bar. */
@media (max-width: 1024px) {
  .app .sidebar { height: 100vh; height: 100dvh; }
  .app .side-foot { padding-bottom: env(safe-area-inset-bottom, 0px); }
}

@media (min-width: 1025px) { /* keep equal to DESKTOP_QUERY in the script, and one above the drawer breakpoint (1024px) in app.css */
  .app.collapsed { --sidebar-w: 68px; }
  .app.collapsed .sidebar-toggle { justify-content: center; gap: 0; }
  .app.collapsed .toggle-label { max-width: 0; opacity: 0; }
  .app.collapsed .collapse-arrow { transform: rotate(180deg); }

  .sidebar { width: var(--sidebar-w); overflow-x: hidden; transition: width .25s var(--nav-ease); }
  .app.collapsed .sidebar-toggle { padding-left: 0; padding-right: 0; }
  .app.collapsed .side-foot { flex-direction: column; align-items: stretch; }
  .app.collapsed .side-foot .sidebar-toggle { width: 100%; }

  .brand-text { white-space: nowrap; overflow: hidden; max-width: 200px; opacity: 1; transition: max-width .25s var(--nav-ease), opacity .2s ease; }
  .app.collapsed .brand-text { max-width: 0; opacity: 0; }
  .app.collapsed .brand { justify-content: center; gap: 0; }

  /* Icon rail: only the Dashboard icon and one icon per department. Item lists are hidden. */
  .app.collapsed .nav-fold { display: none; }
  .app.collapsed .nav-group-btn { justify-content: center; gap: 0; padding-left: 0; padding-right: 0; }
  .app.collapsed .grp-label { max-width: 0; opacity: 0; }
  .app.collapsed .nav-group-btn .chev { display: none; }
  .app.collapsed .grp-icon { opacity: .8; }
  .app.collapsed .nav-group-btn:hover .grp-icon,
  .app.collapsed .nav-group-btn.has-active .grp-icon { opacity: 1; }
  .app.collapsed .nav-group-btn.has-active { color: var(--accent); }
  .app.collapsed .nav-group-btn.has-active::after { background: var(--accent-soft); }
}

@media (prefers-reduced-motion: reduce) {
  .sidebar, .brand-text, .nav-group-btn, .grp-label, .collapse-arrow, .toggle-label, .sidebar-toggle,
  .nav-fold, .nav-fold.open, .nav-fold > .nav-group, .nav-group-btn .chev, .grp-icon { transition: none; }
  .nav-fold > .nav-group { transform: none; }
}
/* Phone menu: dim backdrop behind the slide-in sidebar (sidebar is z-index 30 in app.css) */
.nav-scrim { position: fixed; inset: 0; z-index: 29; background: rgba(26, 29, 35, .35); animation: fade var(--fast) ease-out; }
html.nav-locked, html.nav-locked body { overflow: hidden; }
.top-brand { display: none; align-items: center; gap: 8px; margin-right: auto; color: var(--text); font-weight: 700; font-size: 15px; text-decoration: none; white-space: nowrap; }
.top-brand .brand-mark { width: 28px; height: 28px; font-size: 14px; }
.menu-btn { width: 44px; height: 44px; padding: 0; }
/* Half screen and tablet: menu button on the left, then search, account and bell. */
@media (max-width: 1024px) {
  .menu-btn { margin-right: auto; }
  .topbar { gap: 8px; }
}
/* Phone top bar: menu button on the left, account and bell on the right. No logo or search (Khairul, 3 Nov). */
@media (max-width: 860px) {
  .topbar .search-btn { display: none; }
}
.pwa-bar { display: flex; align-items: center; gap: 8px 14px; flex-wrap: wrap; padding: 10px 20px; background: var(--accent-soft); color: var(--accent); border-bottom: 1px solid var(--border); font-size: 13px; }
.pwa-bar span { flex: 1; min-width: 180px; color: var(--text-2); }
.upd-back { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 16px; background: rgba(10,12,16,.65); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.upd-box { width: 100%; max-width: 420px; background: var(--surface); border-radius: 16px; padding: 28px 26px 24px; text-align: center; box-shadow: 0 24px 60px rgba(0,0,0,.3); display: grid; justify-items: center; gap: 10px; }
.upd-ico { width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
.upd-box h2 { margin: 6px 0 0; font-size: 19px; }
.upd-box p { margin: 0 0 8px; font-size: 14px; line-height: 1.5; color: var(--text-2); }
.upd-btn { width: 100%; min-height: 44px; font-size: 15px; }
.pwa-bar.off { background: var(--amber-soft); color: var(--amber); }
.quota-bar { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; padding: 10px 20px; background: var(--red-soft); color: var(--red); border-bottom: 1px solid var(--border); font-size: 13px; }
.quota-bar span { flex: 1; min-width: 200px; color: var(--text-2); }

/* ---------- Phone tab bar (24 Nov 2026) ---------- */
.tabbar { display: none; }
@media (max-width: 600px) {
  .tabbar { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 25; background: var(--surface);
    border-top: 1px solid var(--border); padding-bottom: env(safe-area-inset-bottom, 0px); box-shadow: 0 -4px 16px rgba(26,29,35,.05); }
  .tab-it { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
    height: 58px; border: 0; background: none; padding: 0; color: var(--muted); font: inherit; font-size: 11px; font-weight: 600;
    text-decoration: none; -webkit-tap-highlight-color: transparent; }
  .tab-it.on { color: var(--accent); }
  .tab-it:active { background: var(--hover); }
  /* Room under every page so the last row isn't hidden behind the bar */
  .app .main { padding-bottom: calc(58px + env(safe-area-inset-bottom, 0px)); }
  /* Out of the way while a pop-up, side panel or full-screen form is open, or while typing (the keyboard is up) */
  /* body:has, not .app:has: some pop-ups (file viewer, guides) are moved to the end of the page */
  /* 25 Nov 2026: a closed pop-up kept on the page with v-show (display: none, e.g. Issues) doesn't count */
  body:has(.modal-back:not([style*="display: none"]), .drawer:not([style*="display: none"]), .drawer-back:not([style*="display: none"]), .palette-back:not([style*="display: none"]), .form-frame.sheet:not([style*="display: none"])) .tabbar,
  body:has(input:focus, textarea:focus, select:focus, [contenteditable="true"]:focus) .tabbar { display: none; }
  body:has(.modal-back:not([style*="display: none"]), .drawer:not([style*="display: none"]), .drawer-back:not([style*="display: none"]), .form-frame.sheet:not([style*="display: none"])) .app .main,
  body:has(input:focus, textarea:focus, select:focus, [contenteditable="true"]:focus) .app .main { padding-bottom: 0; }
}
</style>