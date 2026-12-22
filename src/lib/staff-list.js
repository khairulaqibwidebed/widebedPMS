// The staff records for name lists and drop-downs (22 Dec 2026, Firestore reads): read once and shared for 5 minutes,
// in memory only (never saved in the browser). Screens that change access (Staff accounts, Roles, Branches, HR details)
// read users fresh instead. Saving a staff record calls forgetStaff(). Shaped like a getDocs result.
import { db } from '@/lib/firebase.js';
import { collection, getDocs } from 'firebase/firestore';

const KEEP = 5 * 60 * 1000;
let kept = null, at = 0;

export function forgetStaff() { kept = null; }
if (typeof window !== 'undefined') window.addEventListener?.('wb-cache-cleared', forgetStaff);

export async function staffSnap() {
  if (!kept || Date.now() - at >= KEEP) {
    at = Date.now();
    const read = kept = getDocs(collection(db, 'users')).then(s => s.docs.map(d => [d.id, d.data()]));
    read.catch(() => { if (kept === read) kept = null; });   // a failed read is tried again next time
  }
  const docs = (await kept).map(([id, data]) => ({ id, data: () => ({ ...data }) }));
  return { docs, forEach: fn => docs.forEach(fn) };
}
