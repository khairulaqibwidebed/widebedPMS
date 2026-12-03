// lib/cleaning-access.js (30 Nov 2026, Khairul): who opens the Housekeeping pages. Kept apart from lib/cleaning.js so the
// router and sidebar don't load the whole data layer on start. KEEP IN STEP WITH hkAdmin() / isHK() in firestore.rules (Draft 1.25).
import { dirLike } from '@/lib/access.js';

export const HK_PATH = '/Operations/housekeeping';
// 30 Nov 2026: Requests moved off Housekeeping to their own page (same people). 2 Dec 2026: the Tenant links tab was removed.
export const CR_PATH = '/Operations/cleaning-requests';
export const MY_TASKS_PATH = '/Housekeeping/tasks';
// Directors, Branch Directors and Operations run Housekeeping (a fixed list like Aircon Service, not a tick)
export const canHousekeeping = me => !!me?.role && (dirLike(me) || me.role === 'operations');
// Housekeepers see their own tasks
export const isHousekeeper = me => me?.role === 'housekeeping';
