// lib/branches.js (23 Nov 2026, Khairul): Settings > Branch Management.
// branches/{id}: { name, state, active, propertyIds: [propertyId], driveLink, sheetLink, links: [{ label, url }],
//   createdAt, createdBy, createdByName, updatedAt, updatedBy, updatedByName }
// A property is in one branch at most (the page moves it). Staff are set to branches on Settings > Staff accounts
// (users/{uid}.branches); their property access is still users/{uid}.properties, so the security rules are unchanged.
// Rules Draft 1.05: every staff member reads branches; Google Drive Folders Full (driveFolders.edit) writes them.
import { collection, doc, getDoc, setDoc, updateDoc, getDocs, writeBatch, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { db, liveProperties } from '@/lib/firebase.js';
import { normState } from '@/lib/states.js';
import { audit } from '@/lib/finance-data.js';
import { can } from '@/lib/access.js';
import { notifyUser } from '@/services/notificationService.js';
import { forgetStaff } from '@/lib/staff-list.js';
// 9 Dec 2026 (Khairul): the person is told when a branch change gives or takes properties (best effort)
const tellAccess = (me, uid, title, ids) => notifyUser({ recipientUid: uid, type: 'access', link: '/', refId: uid, title,
  message: `${ids.join(', ')}`.slice(0, 400) + `. Changed by ${me.name || 'a Director'}. Reload a page to see it.` }).catch(e => console.warn('Notification not sent:', e));

export const MAX_LINKS = 12;
export const canEditBranches = me => can(me, 'driveFolders.edit');
export const newBranchId = () => doc(collection(db, 'branches')).id;

let cache = null;
export async function loadBranches(fresh = false) {
  if (cache && !fresh) return cache;
  const snap = await getDocs(collection(db, 'branches'));
  cache = snap.docs.map(d => normBranch(d.id, d.data())).sort((a, b) => (a.active === b.active ? a.name.localeCompare(b.name) : a.active ? -1 : 1));
  return cache;
}
export const forgetBranches = () => { cache = null; };

export function normBranch(id, d = {}) {
  return {
    id, name: d.name || '', state: d.state || '', active: d.active !== false,
    propertyIds: Array.isArray(d.propertyIds) ? d.propertyIds.filter(Boolean) : [],
    autoRoles: Array.isArray(d.autoRoles) ? d.autoRoles.filter(Boolean) : [],   // roles whose staff here get every property
    driveLink: d.driveLink || '', sheetLink: d.sheetLink || '',
    links: Array.isArray(d.links) ? d.links.map(l => ({ label: l.label || '', url: l.url || '' })) : [],
    updatedByName: d.updatedByName || '', updatedAt: d.updatedAt || null
  };
}
// The branch a property is in ({ id, name } or null)
export const branchOfProperty = (branches, pid) => (branches || []).find(b => b.propertyIds.includes(pid)) || null;

const url = v => /^https?:\/\/\S+$/i.test(String(v || '').trim());
export function branchProblem(b, all) {
  const name = (b.name || '').trim();
  if (!name) return 'Give the branch a name.';
  if (name.length > 60) return 'The name is too long (60 characters at most).';
  if ((all || []).some(x => x.id !== b.id && x.name.trim().toLowerCase() === name.toLowerCase())) return `There is already a branch called ${name}.`;
  if (b.driveLink && !url(b.driveLink)) return 'The Google Drive link should start with https://';
  if (b.sheetLink && !url(b.sheetLink)) return 'The Google Sheet link should start with https://';
  if (b.links.length > MAX_LINKS) return `${MAX_LINKS} other links at most.`;
  for (const l of b.links) {
    if (!l.label.trim() && !l.url.trim()) continue;
    if (!l.label.trim()) return 'Give every other link a name.';
    if (!url(l.url)) return `The link "${l.label}" should start with https://`;
  }
  return '';
}

// Saves one branch. Properties picked here are taken out of any other branch in the same batch (one branch per property).
// hidden: property ids already on the branch that this person can't see; they stay on it.
export async function saveBranch(me, b, { all = [], isNew = false, hidden = [] } = {}) {
  const ids = [...new Set([...b.propertyIds, ...hidden])].sort();
  const data = {
    name: b.name.trim(), state: b.state || '', active: b.active !== false, propertyIds: ids,
    driveLink: (b.driveLink || '').trim(), sheetLink: (b.sheetLink || '').trim(),
    links: b.links.filter(l => l.label.trim() || l.url.trim()).map(l => ({ label: l.label.trim(), url: l.url.trim() })),
    updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || ''
  };
  if (isNew) Object.assign(data, { createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '' });
  const batch = writeBatch(db), before = all.find(x => x.id === b.id);
  // Sent only when changed: only Directors may change it (rules Draft 1.45)
  const roles = [...(b.autoRoles || [])].sort(), rolesChanged = roles.join() !== [...(before?.autoRoles || [])].sort().join();
  if (rolesChanged) data.autoRoles = roles;
  batch.set(doc(db, 'branches', b.id), data, { merge: true });
  const moved = [];
  for (const o of all) {
    if (o.id === b.id) continue;
    const keep = o.propertyIds.filter(id => !ids.includes(id));
    if (keep.length !== o.propertyIds.length) {
      moved.push(...o.propertyIds.filter(id => ids.includes(id)).map(id => `${id} from ${o.name}`));
      batch.set(doc(db, 'branches', o.id), { propertyIds: keep, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' }, { merge: true });
    }
  }
  const changes = [];
  if (!before) changes.push({ field: 'branch', old: null, new: data.name });
  else {
    for (const k of ['name', 'state', 'active', 'driveLink', 'sheetLink']) if (String(before[k] ?? '') !== String(data[k] ?? '')) changes.push({ field: k, old: before[k] ?? null, new: data[k] ?? null });
    if (before.propertyIds.join() !== ids.join()) changes.push({ field: 'properties', old: before.propertyIds.length, new: ids.length });
    if (JSON.stringify(before.links) !== JSON.stringify(data.links)) changes.push({ field: 'links', old: before.links.length, new: data.links.length });
  }
  if (rolesChanged) changes.push({ field: 'autoRoles', old: (before?.autoRoles || []).join(', '), new: roles.join(', ') });
  if (moved.length) changes.push({ field: 'moved', old: null, new: moved.join(', ').slice(0, 400) });
  audit(batch, me, { action: isNew ? 'branch.create' : 'branch.update', entity: `branches/${b.id}`, changes });
  await batch.commit();
  forgetStaff();
  cache = null;
  // Properties that left a branch: removed here, or taken from another branch into this one
  const leaving = [...new Set([...(before?.propertyIds || []).filter(id => !ids.includes(id)),
    ...all.filter(o => o.id !== b.id).flatMap(o => o.propertyIds.filter(id => ids.includes(id)))])];
  const taken = await takeAccess(me, leaving, { id: b.id, ids: data.active ? ids : [], roles });
  const given = data.active ? await giveAccess(me, { id: b.id, ids, roles }) : { given: 0, failed: 0 };
  return { ...taken, given: given.given, giveFailed: given.failed };
}

// 7 Dec 2026 (Khairul): put the branch's properties straight onto the accounts that should have all of them, without waiting
// for the person to sign in: active staff set to the branch whose role is ticked on it, or with "always give all properties".
// One save per person; only those who may edit staff can (the sign-in step in lib/firebase.js is the backup).
export async function giveAccess(me, to) {
  const out = { given: 0, failed: 0 };
  const testing = await loadTesting();
  to = { ...to, ids: await liveProperties(to.ids.filter(id => !testing.includes(id))) };   // 8 Dec 2026: deleted ids left out
  if (!to.ids.length) return out;
  let users;
  try { users = (await getDocs(collection(db, 'users'))).docs; } catch (_) { out.failed = 1; return out; }
  for (const d of users) {
    const u = d.data();
    if (u.active === false || ['director', 'branchDirector', 'ai'].includes(u.role) || !(u.branches || []).includes(to.id)) continue;
    if (!to.roles.includes(u.role) && !(u.autoBranches || []).includes(to.id)) continue;
    const has = Array.isArray(u.properties) ? u.properties : [];
    const add = to.ids.filter(id => !has.includes(id));
    if (!add.length) continue;
    try {
      const batch = writeBatch(db), next = [...has, ...add].sort();
      batch.update(doc(db, 'users', d.id), { properties: next, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
      audit(batch, me, { action: 'staff.update', entity: `users/${d.id}`, changes: [{ field: 'properties', old: has, new: next }], reason: 'Branch gives every property' });
      await batch.commit();
      forgetStaff();
      out.given++;
      if (d.id !== me.user.uid) tellAccess(me, d.id, add.length === 1 ? 'You were given a property' : `You were given ${add.length} properties`, add);
    } catch (e) { console.warn('Could not add properties to a staff account:', e.code || e.message); out.failed++; }
  }
  return out;
}

// 7 Dec 2026 (Khairul): a property moved out of a branch is taken off everyone's account. Kept only by people set to "always
// give all properties" of the branch it moved to (they would get it straight back). Directors and Branch Directors have no
// saved choice to change. One save per person, so a refusal (only those who may edit staff can) doesn't stop the others.
async function takeAccess(me, leaving, to) {
  const out = { removed: 0, failed: 0 };
  if (!leaving.length) return out;
  let users;
  try { users = (await getDocs(collection(db, 'users'))).docs; } catch (_) { out.failed = 1; return out; }
  for (const d of users) {
    const u = d.data();
    if (u.role === 'director' || u.role === 'branchDirector') continue;
    const has = Array.isArray(u.properties) ? u.properties : [];
    const keeps = (u.autoBranches || []).includes(to.id) || ((u.branches || []).includes(to.id) && to.roles.includes(u.role)) ? to.ids : [];
    const gone = has.filter(id => leaving.includes(id) && !keeps.includes(id));
    if (!gone.length) continue;
    try {
      const batch = writeBatch(db), left = has.filter(id => !gone.includes(id));
      batch.update(doc(db, 'users', d.id), { properties: left, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
      audit(batch, me, { action: 'staff.update', entity: `users/${d.id}`, changes: [{ field: 'properties', old: has, new: left }], reason: 'Property moved out of its branch' });
      await batch.commit();
      forgetStaff();
      out.removed++;
      if (d.id !== me.user.uid) tellAccess(me, d.id, gone.length === 1 ? 'A property was taken off your access' : `${gone.length} properties were taken off your access`, gone);
    } catch (e) { console.warn('Could not remove a property from a staff account:', e.code || e.message); out.failed++; }
  }
  return out;
}
// 8 Dec 2026 (Khairul): new properties from Bulk Upload, eZee Upload and owner leads go into the active branch with the
// same state (only when exactly one active branch has it), then giveAccess as Add property does. list: [{ id, name, state }].
// Branch Directors are skipped (giveMeProperties already puts it in their branch). Gives back the end of the message.
export async function branchNewProperties(me, list) {
  const items = (list || []).filter(p => p && p.id);
  if (!items.length || !me || me.role === 'branchDirector') return '';
  const one = items.length === 1;
  if (!canEditBranches(me)) return ` ${one ? 'It is' : 'They are'} not in a branch yet: someone who edits branches should add ${one ? 'it' : 'them'} on Branch Management.`;
  let all;
  try { all = await loadBranches(true); } catch (_) { return ` Branches could not be read, so ${one ? 'it is' : 'they are'} not in a branch yet. Add ${one ? 'it' : 'them'} on Branch Management.`; }
  const put = new Map(), left = [];
  for (const p of items) {
    if (all.some(b => b.propertyIds.includes(p.id))) continue;
    const st = normState(p.state || '');
    const m = st ? all.filter(b => b.active && normState(b.state) === st) : [];
    if (m.length === 1) put.set(m[0].id, [...(put.get(m[0].id) || []), p.id]);
    else left.push(p.name || p.id);
  }
  const placed = [];
  let given = 0, giveFailed = 0;
  for (const [bid, ids] of put) {
    const b = all.find(x => x.id === bid);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'branches', bid), { propertyIds: arrayUnion(...ids), updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
      audit(batch, me, { action: 'branch.update', entity: `branches/${bid}`, changes: [{ field: 'properties', old: b.propertyIds.length, new: b.propertyIds.length + ids.length }], reason: 'New property in the same state' });
      await batch.commit();
      forgetStaff();
      placed.push(`${b.name}${ids.length > 1 ? ` (${ids.length})` : ''}`);
      if (b.active) { const g = await giveAccess(me, { id: bid, ids: [...b.propertyIds, ...ids], roles: b.autoRoles || [] }); given += g.given; giveFailed += g.failed; }
    } catch (e) {
      console.warn('Could not add new properties to a branch:', e.code || e.message);
      left.push(...ids.map(id => items.find(p => p.id === id)?.name || id));
    }
  }
  cache = null;
  return (placed.length ? ` Put in branch: ${placed.join(', ')}.` : '')
    + (left.length ? ` Not in a branch (no single active branch for its state): ${left.slice(0, 5).join(', ')}${left.length > 5 ? ` and ${left.length - 5} more` : ''}. Add on Branch Management.` : '')
    + accessText({ given, giveFailed });
}

// The end of the message after a save
export const accessText = r => (r.given ? ` Properties added to ${r.given} ${r.given === 1 ? 'person' : 'people'}.` : '')
  + (r.giveFailed ? ' Some could not be added: a Director should check Staff accounts.' : '')
  + (r.removed ? ` Access removed from ${r.removed} ${r.removed === 1 ? 'person' : 'people'}.` : '')
  + (r.failed ? ' Some access could not be removed: a Director should check Staff accounts.' : '');

// 7 Dec 2026 (Khairul): testing properties (config/testingProperties { ids }, Directors write): never added automatically
export async function loadTesting() {
  try { return (await getDoc(doc(db, 'config', 'testingProperties'))).data()?.ids || []; } catch (_) { return []; }
}
// Marking takes the property off everyone who gets all of this branch (ticked by hand or not); unmarking gives it back.
export async function setTesting(me, branch, pid, on) {
  const list = (await getDoc(doc(db, 'config', 'testingProperties'))).data()?.ids || [];
  await setDoc(doc(db, 'config', 'testingProperties'), { ids: on ? [...new Set([...list, pid])] : list.filter(id => id !== pid), updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  if (!on) { const g = await giveAccess(me, { id: branch.id, ids: branch.active ? branch.propertyIds : [], roles: branch.autoRoles || [] }); return { given: g.given, giveFailed: g.failed }; }
  const out = { removed: 0, failed: 0 };
  for (const d of (await getDocs(collection(db, 'users'))).docs) {
    const u = d.data(), has = Array.isArray(u.properties) ? u.properties : [];
    if (['director', 'branchDirector'].includes(u.role) || !has.includes(pid) || !(u.branches || []).includes(branch.id)) continue;
    if (!(branch.autoRoles || []).includes(u.role) && !(u.autoBranches || []).includes(branch.id)) continue;
    try {
      const batch = writeBatch(db), left = has.filter(id => id !== pid);
      batch.update(doc(db, 'users', d.id), { properties: left, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
      audit(batch, me, { action: 'staff.update', entity: `users/${d.id}`, changes: [{ field: 'properties', old: has, new: left }], reason: 'Property marked as testing' });
      await batch.commit();
      forgetStaff();
      out.removed++;
    } catch (e) { console.warn('Could not remove a testing property from a staff account:', e.code || e.message); out.failed++; }
  }
  return out;
}

// 7 Dec 2026 (Khairul): Directors delete a branch with no properties and no staff (rules Draft 1.47). Checked on fresh data.
// Returns why it can't be deleted, or '' once it is. Its Drive folder and Google Sheet are not touched.
export async function deleteBranch(me, id) {
  const b = (await loadBranches(true)).find(x => x.id === id);
  if (!b) return 'This branch no longer exists.';
  // Ids of properties that were deleted don't count. Switched-off ones still exist, so they do.
  const found = await Promise.all(b.propertyIds.map(async pid => { const s = await getDoc(doc(db, 'properties', pid)); return s.exists() ? s.data().name || pid : null; }));
  const names = found.filter(Boolean), n = names.length;
  const staff = (await getDocs(collection(db, 'users'))).docs.map(d => d.data()).filter(u => (u.branches || []).includes(id));
  const why = [];
  if (n) why.push(`move out ${names.join(', ')} (switched-off properties are on Portfolio > Properties > Switched off)`);
  if (staff.length) why.push(`take it off ${staff.map(u => u.displayName || u.email).join(', ')} on Staff accounts`);
  if (why.length) return `First ${why.join(', and ')}.`;
  // The rules delete only a branch with an empty list, so the leftover ids are cleared first
  if (b.propertyIds.length) await updateDoc(doc(db, 'branches', id), { propertyIds: [], updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
  const batch = writeBatch(db);
  batch.delete(doc(db, 'branches', id));
  audit(batch, me, { action: 'branch.delete', entity: `branches/${id}`, changes: [{ field: 'branch', old: b.name, new: null }] });
  await batch.commit();
  forgetStaff();
  cache = null;
  return '';
}

// First set-up: one branch per state that has a Drive folder (or has properties), with its properties and folder link
export async function branchesFromStates(me, { driveStates = {}, properties = [], stateOf, shortState }) {
  const byState = new Map();
  for (const p of properties) { const s = stateOf(p); if (s) { if (!byState.has(s)) byState.set(s, []); byState.get(s).push(p.id); } }
  for (const s of Object.keys(driveStates)) if (!byState.has(s)) byState.set(s, []);
  const batch = writeBatch(db), made = [];
  for (const [state, ids] of byState) {
    const id = newBranchId(), name = shortState(state);
    batch.set(doc(db, 'branches', id), { name, state, active: true, propertyIds: ids.sort(), driveLink: driveStates[state]?.link || '', sheetLink: '', links: [],
      createdAt: serverTimestamp(), createdBy: me.user.uid, createdByName: me.name || '', updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
    made.push(name);
  }
  if (!made.length) return [];
  audit(batch, me, { action: 'branch.fromStates', entity: 'branches', changes: [{ field: 'branches', old: null, new: made.join(', ') }] });
  await batch.commit();
  forgetStaff();
  cache = null;
  return made;
}
