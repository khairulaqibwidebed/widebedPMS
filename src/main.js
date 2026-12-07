import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router.js';
import { applyTheme } from './lib/theme.js';
import { esc, clickOutside } from './directives.js';
import Paged from './components/Paged.vue';
import Capped from './components/Capped.vue';
import SkeletonRows from './components/SkeletonRows.vue';
import ProgressRing from './components/ProgressRing.vue';
import ViewChevron from './components/ViewChevron.vue';
import Icon from './components/Icon.vue';
import { startBusyButtons } from './lib/busy-buttons.js';
import { startRouteProgress } from './lib/route-progress.js';
import { watchErrors } from './lib/scroll-to-error.js';
import { watchQuota } from './lib/quota.js';
import { startPwa } from './lib/pwa.js';
import { startCardTables } from './lib/card-tables.js';
import { startSelectMenus } from './lib/select-menu.js';
import { startTabsIntoView } from './lib/tabs-into-view.js';
import { startTabSwipe } from './lib/tab-swipe.js';
import { pagePopups } from './lib/page-popups.js';
import { draftsMixin } from './lib/drafts.js';
import { startDialogs } from './lib/dialogs.js';
import './app.css';

applyTheme();
watchErrors();
watchQuota();
startPwa();
startCardTables();
startSelectMenus();   // every plain <select> opens the themed list (13 Nov 2026)
startTabsIntoView();   // the chosen tab is slid into view on narrow screens (3 Dec 2026)
startTabSwipe();   // phones: swipe left / right to change tab (3 Dec 2026)
startBusyButtons();
startDialogs();   // every popup: aria-modal, focus moves in, Tab stays inside, focus returns to the opener (4 Dec 2026)
startRouteProgress(router);
createApp(App).mixin(pagePopups).mixin(draftsMixin).use(createPinia()).use(router).component('Paged', Paged).component('Capped', Capped).component('SkeletonRows', SkeletonRows).component('ProgressRing', ProgressRing).component('ViewChevron', ViewChevron).component('Icon', Icon).directive('esc', esc).directive('click-outside', clickOutside).mount('#app');
