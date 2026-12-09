// Who gets a "group" notification (9 Dec 2026, Khairul). Used by api/push.js; files starting with _ are not endpoints.
//
// A group notification (services/notificationService.js notifyGroup) has no recipientUid / recipientRole. Instead:
//   toRoles     roles that get it (e.g. ['operations']). 'director' also means Branch Directors, for their own branch only.
//   toPerm      a page tick (e.g. 'offlinePayments.edit'): anyone whose role or ticks give it gets it (not Directors:
//               they get it only when toRoles has 'director'). Optional.
//   propertyId  the property it is about. Everyone except Directors must have that property. Optional.
//   branchOf    the staff member it is about (uid), for things with no property (a claim, a KPI): Branch Directors get it
//               only when that person is in one of their branches. Optional.
// The server works out the people and writes them onto the notification as recipientUids (the bell listens to that).
import { PRESETS, BD_DENIED, upgradePerms, agreementsUpgrade } from '../src/lib/access.js';

const LOCKED = ['director', 'branchDirector'];

// A person's ticks: their saved list, or their role's list (roles/{id}.perms if the Director changed it, else the preset).
function permsOf(u, roleDocs) {
  const r = u.role;
  if (!r || r === 'ai') return [];
  let list = Array.isArray(u.perms) ? u.perms : null;
  if (!list) {
    const d = roleDocs[r];
    list = !LOCKED.includes(r) && d && Array.isArray(d.perms) ? d.perms : (PRESETS[r] || []);
  }
  return upgradePerms(agreementsUpgrade(list, r));
}

// n = the notification (plain object). users = every staff record [{ id, role, perms, properties, branches, active }].
// roleDocs = { roleId: { perms } }. Returns uids (the sender left out).
export function audienceOf(n, users, roleDocs, senderUid) {
  const roles = Array.isArray(n.toRoles) ? n.toRoles.filter(Boolean) : [];
  const perm = typeof n.toPerm === 'string' && n.toPerm ? n.toPerm : '';
  const pid = typeof n.propertyId === 'string' && n.propertyId ? n.propertyId : '';
  const dirs = roles.includes('director') || roles.includes('branchDirector');
  const target = n.branchOf ? users.find(u => u.id === n.branchOf) : null;
  const targetBranches = Array.isArray(target?.branches) ? target.branches : [];
  const out = [];
  for (const u of users) {
    if (u.id === senderUid || u.active === false || !u.role || u.role === 'ai') continue;
    const props = Array.isArray(u.properties) ? u.properties : [];
    let ok = false;
    if (u.role === 'director') ok = dirs;
    else if (u.role === 'branchDirector') {
      // Director items, or a page a Branch Director may use when the property is in their branches
      // TODO(human): should Branch Directors also get page notifications (toPerm, e.g. a payment to check) for their properties?
      // Today: yes. Remove the third part of this line to send them only Director items.
      ok = (dirs || roles.includes('branchDirector') || (perm && !BD_DENIED.includes(perm) && !!pid));
      if (ok && pid) ok = props.includes(pid);
      else if (ok && n.branchOf) ok = (u.branches || []).some(b => targetBranches.includes(b));
    } else {
      ok = roles.includes(u.role) || (!!perm && permsOf(u, roleDocs).includes(perm));
      if (ok && pid) ok = props.includes(pid);
    }
    if (ok) out.push(u.id);
  }
  return out;
}
