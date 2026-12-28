// lib/aircon.js (30 Nov 2026, Khairul): Aircon Service records (Operations > Aircon Service, under Issues in the sidebar).
// airconServices/{auto id}: propertyId, propertyName, unitId, unitCode, serviceDate 'YYYY-MM-DD' (Malaysia time), staffUids [uid],
//   staff [{ uid, name }], notes, createdBy, createdByName, createdAt, updatedBy, updatedByName, updatedAt.
// Who opens the page: Directors, Branch Directors, Operations and the custom role named "Maintenance" (Settings > Roles).
// 28 Dec 2026: anyone else may be ticked for it (Aircon Service Base = see, Full = record and edit). Own properties only;
// only Directors delete. KEEP IN STEP WITH airconStaff() / acView() / acEdit() in firestore.rules (Draft 1.87).
import { CUSTOM_ROLES } from '@/lib/firebase.js';
import { dirLike, can } from '@/lib/access.js';

export const AIRCON_PATH = '/Operations/aircon-service';

// The role is the custom role named "Maintenance" (any capitals), same test as maintenanceRoleId() in lib/maintenance.js
export const isMaintenanceRole = role => !!role && (CUSTOM_ROLES[role]?.name || '').trim().toLowerCase() === 'maintenance';
const byRole = me => dirLike(me) || me.role === 'operations' || isMaintenanceRole(me.role);
export const canAircon = me => !!me?.role && (byRole(me) || can(me, 'aircon.view'));
export const canEditAircon = me => !!me?.role && (byRole(me) || can(me, 'aircon.edit'));
export const canDeleteAircon = me => !!me?.role && can(me, 'airconDelete.view');

// Next service: 6 months after the last one, 'YYYY-MM-DD'. A day the month doesn't have goes to its last day (31 Aug -> 28/29 Feb).
export const SERVICE_MONTHS = 6;
export function nextService(ymd, months = SERVICE_MONTHS) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || '')) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const total = y * 12 + (m - 1) + months, ny = Math.floor(total / 12), nm = total % 12 + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
// A unit's status from its last service date and today (both 'YYYY-MM-DD', Malaysia time):
// 'overdue' (next service date has passed), 'soon' (within 30 days), else 'ok'
export const DUE_SOON_DAYS = 30;
export function serviceStatus(lastYmd, todayYmd) {
  const next = nextService(lastYmd);
  if (!next) return 'ok';
  if (next < todayYmd) return 'overdue';
  const soon = new Date(Date.parse(todayYmd + 'T00:00:00Z') + DUE_SOON_DAYS * 86400e3).toISOString().slice(0, 10);
  return next <= soon ? 'soon' : 'ok';
}

// Named aircons (30 Nov 2026, rules Draft 1.21). units/{id}.airconList [{ id, name, added? }]; airconServices.airconIds / airconNames
// are the aircons ticked as serviced. A unit with no list shows placeholders: "Aircon 1".."Aircon n" from its count (Draft 1.20),
// or one "Aircon" when nothing is set. Placeholder ids are a1..an, so naming them later keeps their history.
// A record with no airconIds (made before ticks) counts for every aircon except ones added by name later (they have `added`).
export const MAX_AIRCONS = 20, AIRCON_NAME_MAX = 40;
export function airconsOf(u) {
  if (Array.isArray(u?.airconList) && u.airconList.length) return u.airconList.map(a => ({ id: a.id, name: a.name || 'Aircon', ...(a.added ? { added: a.added } : {}) }));
  const n = Number(u?.aircons) > 0 ? Math.floor(Number(u.aircons)) : 0;
  if (!n) return [{ id: 'a1', name: 'Aircon', placeholder: true }];
  return Array.from({ length: n }, (_, i) => ({ id: 'a' + (i + 1), name: 'Aircon ' + (i + 1), placeholder: true }));
}
export const newAirconId = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Did this record service this aircon?
export const recordCovers = (r, a) => (Array.isArray(r.airconIds) ? r.airconIds.includes(a.id) : !a.added);
// Worst first: one overdue or never-serviced aircon decides the unit's status
const RANK = { overdue: 0, never: 1, soon: 2, ok: 3 };
export const isServiced = s => s === 'ok' || s === 'soon';
// A unit's aircons with their own last record, next service and status, plus the unit's summary.
// records: this unit's records, newest first.
export function unitAircons(u, records, todayYmd) {
  const list = airconsOf(u).map(a => {
    const last = records.find(r => recordCovers(r, a)) || null;
    return { ...a, last, next: last ? nextService(last.serviceDate) : '', status: last ? serviceStatus(last.serviceDate, todayYmd) : 'never' };
  });
  const status = list.reduce((w, a) => (RANK[a.status] < RANK[w] ? a.status : w), 'ok');
  const nexts = list.map(a => a.next).filter(Boolean).sort();
  return { list, status, next: nexts[0] || '', total: list.length, serviced: list.filter(a => isServiced(a.status)).length };
}
// Names typed on the unit popup -> what is wrong, or ''
export function airconListProblem(list) {
  if (!list.length) return 'Keep at least one aircon.';
  if (list.length > MAX_AIRCONS) return `A unit can have up to ${MAX_AIRCONS} aircons.`;
  const seen = new Set();
  for (const a of list) {
    const n = (a.name || '').trim();
    if (!n) return 'Give every aircon a name.';
    if (n.length > AIRCON_NAME_MAX) return `Keep names to ${AIRCON_NAME_MAX} characters.`;
    if (seen.has(n.toLowerCase())) return `"${n}" is used twice in this unit.`;
    seen.add(n.toLowerCase());
  }
  return '';
}
