// lib/checkin.js (10 Dec 2026, Khairul): the "How to check in" guide shown on the tenant portal (OwnerPortal api/_checkin.js).
//   checkInGuides/{propertyId}  the property's guide
//   checkInGuides/{unitId}      a unit's own guide: it REPLACES the property's for that unit (they are never mixed)
//   { propertyId, unitId '' | id, steps [{ id, title, text, link, images [file], video file | null }], updatedBy, updatedByName, updatedAt }
//   file = { fileId, name, mimeType, size }. Files are in Drive, area 'check-in' (api/drive.js).
import { doc, getDoc, getDocs, setDoc, deleteDoc, collection, query, where, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { can } from '@/lib/access.js';

export const MAX_STEPS = 20, MAX_IMAGES = 5, MAX_VIDEO_MB = 100, MAX_VIDEO_SECONDS = 120;
// 24 Dec 2026: also anyone with Portfolio Base or Full (never the AI Agent). KEEP IN STEP with firestore.rules and api/drive.js.
export const canCheckIn = me => !!me && me.role !== 'ai' && (['director', 'branchDirector', 'operations'].includes(me.role) || can(me, 'portfolio.view') || can(me, 'portfolio.edit'));

// { '': property guide or undefined, <unitId>: unit guide }
export async function loadGuides(propertyId) {
  const snap = await getDocs(query(collection(db, 'checkInGuides'), where('propertyId', '==', propertyId)));
  return Object.fromEntries(snap.docs.map(d => [d.data().unitId || '', d.data()]));
}
export const blankStep = () => ({ id: Math.random().toString(36).slice(2, 10), title: '', text: '', link: '', images: [], video: null });
const cleanFile = f => ({ fileId: String(f.fileId), name: String(f.name || 'file').slice(0, 200), mimeType: String(f.mimeType || ''), size: Number(f.size) || 0 });

export async function saveGuide(propertyId, unitId, steps, me) {
  const list = steps.map(s => ({ id: s.id, title: s.title.trim().slice(0, 100), text: s.text.trim().slice(0, 1500), link: s.link.trim().slice(0, 500),
    images: s.images.slice(0, MAX_IMAGES).map(cleanFile), video: s.video ? cleanFile(s.video) : null }))
    .filter(s => s.title || s.text || s.link || s.images.length || s.video);
  if (list.length > MAX_STEPS) throw new Error(`${MAX_STEPS} steps at most.`);
  if (list.some(s => s.link && !/^https:\/\/\S+$/i.test(s.link))) throw new Error('A video link must start with https://');
  const ref = doc(db, 'checkInGuides', unitId || propertyId);
  if (!list.length) { if ((await getDoc(ref)).exists()) await deleteDoc(ref); return null; }
  const data = { propertyId, unitId: unitId || '', steps: list, updatedBy: me.user.uid, updatedByName: (me.name || '').slice(0, 120), updatedAt: serverTimestamp() };
  await setDoc(ref, data);
  return data;
}
export const removeGuide = (propertyId, unitId) => deleteDoc(doc(db, 'checkInGuides', unitId || propertyId));

// A still from a video file just picked, as a data URL ('' when the browser cannot make one). Drive has none yet then.
export const videoFrame = file => new Promise(done => {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  const end = x => { clearTimeout(timer); URL.revokeObjectURL(url); done(x); };
  const timer = setTimeout(() => end(''), 5000);
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 2); };
  v.onseeked = () => {
    try {
      const c = document.createElement('canvas'), k = Math.min(1, 600 / (v.videoWidth || 600));
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      end(c.width ? c.toDataURL('image/jpeg', 0.8) : '');
    } catch (_) { end(''); }
  };
  v.onerror = () => end('');
  v.src = url;
});

// Seconds in a video file, read by the browser before uploading (0 when it cannot tell)
export const videoSeconds = file => new Promise(done => {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  const end = n => { URL.revokeObjectURL(url); done(Number.isFinite(n) ? n : 0); };
  v.preload = 'metadata'; v.onloadedmetadata = () => end(v.duration); v.onerror = () => end(0); v.src = url;
});
