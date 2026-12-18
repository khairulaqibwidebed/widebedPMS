// Tutorial Guide progress (14 Dec 2026): one Firestore doc per person, tutorialProgress/{uid} =
//   { items: { <tutorialId>: { step, done, version, updatedAt, completedAt? } }, updatedAt }
// keyed by the Firebase Auth uid, so progress never mixes between employees. A copy is kept in this browser
// (per uid) so the Tutorial Guide paints at once, the same idea as the look in lib/theme.js.
// Needs the tutorialProgress rule in firestore.rules (TUTORIAL_PROGRESS_RULE_TO_PASTE.md). Until it is deployed,
// Firestore refuses the read and write quietly and progress is kept in this browser only.
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';

const KEY = uid => `wb.tutorials.${uid}`;

export function readLocal(uid) {
  try { const v = JSON.parse(localStorage.getItem(KEY(uid)) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
export function writeLocal(uid, items) {
  try { localStorage.setItem(KEY(uid), JSON.stringify(items)); } catch {}
}

// One read when the Tutorial Guide or a tutorial first opens in a session.
export async function loadRemote(uid) {
  try {
    const snap = await getDoc(doc(db, 'tutorialProgress', uid));
    const items = snap.exists() ? snap.data().items : null;
    return items && typeof items === 'object' ? items : {};
  } catch { return null; }   // refused or offline: null, so nothing is sent up from a guess
}

// Several tutorials at once (progress this browser had that Firestore didn't). merge: true keeps the rest.
export function saveAllRemote(uid, items) {
  return setDoc(doc(db, 'tutorialProgress', uid), { items, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

// One write per step moved past. merge: true keeps the other tutorials' entries. Offline: queued by Firestore's cache.
export function saveRemote(uid, id, entry) {
  return setDoc(doc(db, 'tutorialProgress', uid), { items: { [id]: entry }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}
