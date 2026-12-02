// Working days per department or per person (2 Dec 2026, Crane; Firestore rules Draft 1.32).
//
// attendanceSchedules/{id}, id = 'default' (company default) | 'role_<role id>' (a department) | 'user_<uid>' (one person):
//   { kind: 'default'|'role'|'user', key, name, versions: [{ from: 'YYYY-MM-DD', days: { '1': { s, l, e }, … } | null }],
//     updatedBy, updatedAt }
// versions are oldest first. Each applies from its date until the next one, so a change never touches earlier weeks.
// days: ISO weekday ('1' = Monday … '7' = Sunday) -> minutes after midnight, Malaysia time: s = work starts, l = late after,
// e = work ends. A weekday that is missing is a rest day. days null = "no own days from here" (follow the next level).
// Who wins on a day: the person's own, then their department (PMS role), then the company default, then Office settings
// (config/attendance workDays and hours, which is what everyone used before this).
// KEEP IN STEP with the attendance app (lib/models/work_schedule.dart) and the Firestore rules (attMyDays): the rules only
// look at the newest 3 versions, so at most 2 changes may still be waiting to start.
import { db } from '@/lib/firebase.js';
import { collection, doc, getDocs, query, limit, writeBatch, serverTimestamp } from 'firebase/firestore';
import { audit } from '@/lib/finance-data.js';

export const SCHED_COL = 'attendanceSchedules';
export const MAX_VERSIONS = 60;
export const MAX_WAITING = 2;
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
export const DAY_LONG = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_LETTER = ['', 'M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const schedIdOf = (kind, key) => (kind === 'default' ? 'default' : `${kind}_${key}`);
const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '');
const wdOf = key => { const d = new Date(key + 'T00:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };

// Clean one days map: whole minutes, start <= late < end, only weekdays 1–7. Bad entries are dropped (= rest).
export function cleanDays(days) {
  if (!days || typeof days !== 'object') return null;
  const out = {};
  for (const d of WEEKDAYS) {
    const h = days[d] ?? days[String(d)];
    if (!h) continue;
    const s = Math.round(Number(h.s)), l = Math.round(Number(h.l)), e = Math.round(Number(h.e));
    if ([s, l, e].every(Number.isFinite) && s >= 0 && l >= s && e > s && e <= 24 * 60) out[String(d)] = { s, l, e };
  }
  return out;
}

// Office settings as a days map (the fallback, and how a new schedule starts).
export function officeDays(cfg) {
  const out = {};
  for (const d of cfg.workDays || [1, 2, 3, 4, 5]) out[String(d)] = { s: cfg.workStartMin ?? 540, l: cfg.lateAfterMin ?? 550, e: cfg.workEndMin ?? 1080 };
  return out;
}

// { id: { id, kind, key, name, versions } }. Rules not published yet (or no access): {} and everything falls back to
// Office settings, the same as the rules do.
export async function loadSchedules() {
  try {
    const snap = await getDocs(collection(db, SCHED_COL));
    return Object.fromEntries(snap.docs.map(d => {
      const x = d.data();
      const versions = (Array.isArray(x.versions) ? x.versions : [])
        .filter(v => isDay(v?.from)).map(v => ({ from: v.from, days: v.days == null ? null : cleanDays(v.days) }))
        .sort((a, b) => a.from.localeCompare(b.from));
      return [d.id, { id: d.id, kind: x.kind || (d.id === 'default' ? 'default' : d.id.split('_')[0]), key: x.key || '', name: x.name || '', versions }];
    }));
  } catch (_) { return {}; }
}

// Can this person read the working days? 'ok', or the Firestore error code ('permission-denied' = the rules with
// attendanceSchedules, Draft 1.32, aren't the ones Firestore is using yet).
export async function schedulesAccess() {
  try { await getDocs(query(collection(db, SCHED_COL), limit(1))); return 'ok'; }
  catch (e) { return e?.code || 'error'; }
}

// Firestore's "permission-denied" for a working-days save, in words that say what to do.
export function saveError(e) {
  if (e?.code === 'permission-denied') {
    return 'Firestore refused to save the working days. The Firestore rules in use don\'t have Draft 1.32 (attendanceSchedules) yet: '
      + 'publish firestore.rules / firestore-compact.rules (line 2 says Draft 1.32). If the PMS runs on the Firestore emulator, restart it so it loads the new rules.';
  }
  return null;
}

// The version in use on [day] (the newest that has started), or null when none has started yet.
export function versionOn(sched, day) {
  const vs = sched?.versions || [];
  for (let i = vs.length - 1; i >= 0; i--) if (vs[i].from <= day) return vs[i];
  return null;
}

// The days map that applies to one person on [day], and where it came from.
export function daysFor(scheds, cfg, uid, role, day) {
  for (const [source, id] of [['user', `user_${uid}`], ['role', role ? `role_${role}` : ''], ['default', 'default']]) {
    if (!id || !scheds?.[id]) continue;
    const v = versionOn(scheds[id], day);
    if (v && v.days) return { days: v.days, source };
  }
  return { days: officeDays(cfg), source: 'office' };
}

// One person's day: { work, start, late, end, required, source }. Holidays are not looked at here.
export function planFor(scheds, cfg, uid, role, day) {
  const { days, source } = daysFor(scheds, cfg, uid, role, day);
  const h = days[String(wdOf(day))];
  if (!h) return { work: false, start: cfg.workStartMin ?? 540, late: cfg.lateAfterMin ?? 550, end: cfg.workEndMin ?? 1080, required: 0, source };
  return { work: true, start: h.s, late: h.l, end: h.e, required: Math.max(0, h.e - h.s), source };
}

// Short text for a days map: "Mon–Sat", "Mon–Fri, Sun", "No working days".
export function daysText(days) {
  const on = WEEKDAYS.filter(d => days?.[String(d)]);
  if (!on.length) return 'No working days';
  const S = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const runs = [];
  for (const d of on) { const r = runs[runs.length - 1]; if (r && r[1] === d - 1) r[1] = d; else runs.push([d, d]); }
  return runs.map(([a, b]) => (a === b ? S[a] : b === a + 1 ? `${S[a]}, ${S[b]}` : `${S[a]}–${S[b]}`)).join(', ');
}
const hhmm = m => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// "Mon–Sat, Sunday off · 9:00 AM–6:00 PM (Sat 9:00 AM–1:00 PM)"
export function patternText(days) {
  if (days == null) return 'Follows the department again';
  const on = WEEKDAYS.filter(d => days[String(d)]);
  if (!on.length) return 'No working days';
  const off = WEEKDAYS.filter(d => !days[String(d)]);
  const key = h => `${h.s}-${h.e}`;
  const count = {};
  for (const d of on) count[key(days[d])] = (count[key(days[d])] || 0) + 1;
  const main = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const [ms, me] = main.split('-').map(Number);
  const odd = on.filter(d => key(days[d]) !== main).map(d => `${DAY_LONG[d].slice(0, 3)} ${hhmm(days[d].s)}–${hhmm(days[d].e)}`);
  const offText = off.length ? `, ${off.map(d => DAY_LONG[d]).join(' and ')} off` : '';
  return `${daysText(days)}${offText} · ${hhmm(ms)}–${hhmm(me)}${odd.length ? ` (${odd.join(', ')})` : ''}`;
}

// The Monday on or after [day] (the usual "starts from").
export function nextMonday(day) {
  const t = Date.parse(day + 'T00:00:00Z');
  const wd = wdOf(day);
  return new Date(t + ((8 - wd) % 7 || 7) * 86400000).toISOString().slice(0, 10);
}

// Save a change: [days] (or null = stop own days) from [from]. A change on the same date replaces that one.
export async function saveScheduleChange({ kind, key, name, from, days, existing, today, me }) {
  if (!isDay(from)) throw new Error('Pick the date the change starts from.');
  const clean = days == null ? null : cleanDays(days);
  if (clean && !Object.keys(clean).length) throw new Error('Tick at least one working day.');
  if (clean) {
    for (const d of WEEKDAYS) {
      const raw = days[d] ?? days[String(d)];
      if (raw && !clean[String(d)]) throw new Error(`${DAY_LONG[d]}: work must end after it starts, and "late after" can't be before the start.`);
    }
  }
  if (kind === 'default' && clean == null) throw new Error('The company default always needs working days.');
  const id = schedIdOf(kind, key);
  let versions = (existing?.versions || []).filter(v => v.from !== from);
  versions.push({ from, days: clean });
  versions.sort((a, b) => a.from.localeCompare(b.from));
  if (versions.filter(v => v.from > today).length > MAX_WAITING) {
    throw new Error(`There are already ${MAX_WAITING} changes waiting to start. Cancel one, or wait until it starts.`);
  }
  if (versions.length > MAX_VERSIONS) versions = versions.slice(versions.length - MAX_VERSIONS);
  const b = writeBatch(db);
  b.set(doc(db, SCHED_COL, id), { kind, key: kind === 'default' ? '' : key, name: String(name || '').slice(0, 120), versions,
    updatedBy: me.user.uid, updatedAt: serverTimestamp() });
  audit(b, me, { action: 'attendance.workDays', entity: `${SCHED_COL}/${id}`,
    changes: [{ field: `working days · ${name || id}`, from: patternText(versionOn(existing, from)?.days ?? null), to: `${patternText(clean)} from ${from}` }] });
  await b.commit();
}

// Take one change away (usually one that hasn't started yet). The last one gone = the record is removed.
export async function removeScheduleChange({ sched, from, me }) {
  const versions = (sched?.versions || []).filter(v => v.from !== from);
  const b = writeBatch(db);
  const ref = doc(db, SCHED_COL, sched.id);
  if (versions.length) b.set(ref, { kind: sched.kind, key: sched.key, name: sched.name, versions, updatedBy: me.user.uid, updatedAt: serverTimestamp() });
  else b.delete(ref);
  audit(b, me, { action: 'attendance.workDays', entity: `${SCHED_COL}/${sched.id}`,
    changes: [{ field: `working days · ${sched.name || sched.id}`, from: `change from ${from}`, to: 'cancelled' }] });
  await b.commit();
}
