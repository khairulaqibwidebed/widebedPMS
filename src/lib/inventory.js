// lib/inventory.js — Procurement > Inventory (30 Nov 2026). Every read and write for the inventory pages.
//
// config/inventory           { stores: [{ id, name }], categories: [names], updatedBy, updatedByName, updatedAt }
// inventoryItems/{id}        { code, name, category, unit, min, borrowable, photo (small data URL), stock: { storeId: n }, out,
//                              active, createdAt, createdBy, createdByName, updatedAt, updatedBy, updatedByName }
// inventoryRequests/{id}     { ref, uid, name, role, storeId, forWhat, reason, items: [{ itemId, name, unit, qty, given }],
//                              status: pending | handedOver | confirmed | disputed | resolved | rejected | cancelled,
//                              handedByUid, handedByName, handedAt, handNote, photoIds, rejectReason, confirmedAt,
//                              disputeNote, resolveNote, createdAt, updatedAt }
// inventoryMovements/{id}    the log. One line per change in stock, never edited or deleted:
//                              { itemId, itemName, type: receive | issue | return | adjust | move, qty (+/- for storeId), storeId,
//                                toStoreId, balance (storeId after), refType, refId, forWhat, note, photoIds, by, byName,
//                                receivedByUid, receivedByName, at }
// inventoryPhotos/{id}       { data (shrunk JPEG data URL), w, h, size, refId, uid (whose request it is, '' if none), by, at }
// inventoryCounts/{id}       { storeId, storeName, lines: [{ itemId, name, expected, counted, diff, reason }], photoIds, note,
//                              status: submitted | approved | rejected, by, byName, at, decidedBy, decidedByName, decidedAt, decideNote }
// Stock only changes inside a transaction that also writes its movement lines. Firestore rules Draft 1.20.
import { collection, doc, getDoc, getDocs, query, where, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { can } from '@/lib/access.js';
import { notifyRole, notifyUser } from '@/services/notificationService.js';

export const DEFAULT_STORES = [{ id: 'hq', name: 'HQ store' }];
export const DEFAULT_CATEGORIES = ['Linen', 'Amenities', 'Cleaning', 'Appliances', 'Tools', 'Other'];
export const MAX_PHOTOS = 4;

export const REQ_STATUS = {
  pending: { label: 'Waiting', tone: 'blue' },
  handedOver: { label: 'Handed over', tone: 'amber' },
  confirmed: { label: 'Received', tone: 'green' },
  disputed: { label: 'Something wrong', tone: 'red' },
  resolved: { label: 'Sorted out', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'grey' },
  cancelled: { label: 'Cancelled', tone: 'grey' }
};
export const MOVE_TYPE = {
  receive: { label: 'Received', tone: 'grey' },
  issue: { label: 'Handed over', tone: 'blue' },
  return: { label: 'Returned', tone: 'green' },
  adjust: { label: 'Count adjusted', tone: 'red' },
  move: { label: 'Moved', tone: 'grey' }
};

export const canManage = me => can(me, 'inventory.edit');
export const canViewStock = me => can(me, 'inventory.view');
export const isDirectorRole = me => ['director', 'branchDirector'].includes(me?.role);

const who = me => ({ uid: me.user.uid, name: me.name || me.user.email || '' });
const num = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : 0; };
export const total = item => Object.values(item?.stock || {}).reduce((s, n) => s + (Number(n) || 0), 0);
export const inStore = (item, storeId) => Number(item?.stock?.[storeId] || 0);
export const shortRef = id => String(id || '').slice(-6).toUpperCase();

// 'ok' | 'low' | 'out' for the whole item (all stores)
export function stockState(item) {
  const t = total(item);
  if (t <= 0) return 'out';
  if (t < Number(item.min || 0)) return 'low';
  return 'ok';
}
export const STOCK_PILL = { ok: { label: 'In stock', tone: 'green' }, low: { label: 'Low', tone: 'amber' }, out: { label: 'Out', tone: 'red' } };

// ---------- Settings ----------
export async function loadSettings() {
  const s = await getDoc(doc(db, 'config', 'inventory'));
  const d = s.exists() ? s.data() : {};
  return {
    stores: Array.isArray(d.stores) && d.stores.length ? d.stores : DEFAULT_STORES,
    categories: Array.isArray(d.categories) && d.categories.length ? d.categories : DEFAULT_CATEGORIES
  };
}
export async function saveSettings(me, { stores, categories }) {
  const clean = stores.map(s => ({ id: String(s.id).trim(), name: String(s.name || '').trim().slice(0, 60) })).filter(s => s.id && s.name);
  if (!clean.length) throw new Error('Keep at least one store room.');
  const w = who(me), batch = writeBatch(db);
  batch.set(doc(db, 'config', 'inventory'), {
    stores: clean.slice(0, 20), categories: [...new Set(categories.map(c => String(c).trim()).filter(Boolean))].slice(0, 30),
    updatedBy: w.uid, updatedByName: w.name, updatedAt: serverTimestamp()
  });
  await batch.commit();
}
// A short id for a new store room from its name ("Willow store room" -> "willow-store-room")
export const storeIdOf = (name, taken = []) => {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'store';
  let id = base, n = 2;
  while (taken.includes(id)) id = `${base}-${n++}`;
  return id;
};

// ---------- Items ----------
export async function loadItems() {
  const snap = await getDocs(collection(db, 'inventoryItems'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
export async function loadItem(id) {
  const s = await getDoc(doc(db, 'inventoryItems', id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
// f = { code, name, category, unit, min, borrowable, photo, active }. Stock is never set here (only through movements).
export async function saveItem(me, f, existing = null) {
  const w = who(me), ref = existing ? doc(db, 'inventoryItems', existing.id) : doc(collection(db, 'inventoryItems'));
  const data = {
    code: String(f.code || '').trim().slice(0, 30), name: String(f.name || '').trim().slice(0, 120),
    category: String(f.category || 'Other').slice(0, 40), unit: String(f.unit || 'piece').trim().slice(0, 20) || 'piece',
    min: Math.max(0, num(f.min)), borrowable: !!f.borrowable, photo: f.photo || '', active: f.active !== false,
    stock: existing ? (existing.stock || {}) : {}, out: existing ? (existing.out || 0) : 0,
    createdAt: existing ? existing.createdAt : serverTimestamp(), createdBy: existing ? existing.createdBy : w.uid,
    createdByName: existing ? (existing.createdByName || '') : w.name,
    updatedAt: serverTimestamp(), updatedBy: w.uid, updatedByName: w.name
  };
  if (!data.name) throw new Error('Give the item a name.');
  // Saved in a transaction so stock that changed meanwhile (a handover on another phone) is kept
  await runTransaction(db, async t => {
    if (existing) {
      const cur = await t.get(ref);
      if (cur.exists()) { data.stock = cur.data().stock || {}; data.out = cur.data().out || 0; }
    }
    t.set(ref, data);
  });
  return ref.id;
}

// ---------- Photos ----------
function savePhotoIn(t, me, photo, refId, uid = '') {
  const ref = doc(collection(db, 'inventoryPhotos'));
  t.set(ref, { data: photo.data, w: photo.w || 0, h: photo.h || 0, size: photo.size || 0, refId, uid, by: me.user.uid, at: serverTimestamp() });
  return ref.id;
}
export async function loadPhotos(ids = []) {
  const out = await Promise.all(ids.map(id => getDoc(doc(db, 'inventoryPhotos', id)).then(s => (s.exists() ? { id, ...s.data() } : null)).catch(() => null)));
  return out.filter(Boolean);
}
// A small square-ish picture for the item list (longest side 320px), as a data URL
export function thumbImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error(`${file.name} is not a photo.`));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`${file.name} can't be read here. Use a JPG or PNG photo.`)); };
    img.src = url;
  });
}

// ---------- Movements ----------
function moveIn(t, me, m) {
  const w = who(me), ref = doc(collection(db, 'inventoryMovements'));
  t.set(ref, {
    itemId: m.itemId, itemName: m.itemName || '', type: m.type, qty: m.qty, storeId: m.storeId, toStoreId: m.toStoreId || '',
    balance: m.balance, refType: m.refType || '', refId: m.refId || '', forWhat: String(m.forWhat || '').slice(0, 120),
    note: String(m.note || '').slice(0, 300), photoIds: m.photoIds || [], by: w.uid, byName: w.name,
    receivedByUid: m.receivedByUid || '', receivedByName: m.receivedByName || '', at: serverTimestamp()
  });
}
export async function loadMovements(itemId) {
  const snap = await getDocs(query(collection(db, 'inventoryMovements'), where('itemId', '==', itemId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
}

// Receive stock from a supplier: + qty into a store, with an optional photo of the delivery order
export async function receiveStock(me, { itemId, storeId, qty, note, photos = [] }) {
  const n = num(qty);
  if (n <= 0) throw new Error('Enter how many came in.');
  const ref = doc(db, 'inventoryItems', itemId);
  await runTransaction(db, async t => {
    const s = await t.get(ref);
    if (!s.exists()) throw new Error('This item was removed.');
    const it = s.data(), stock = { ...(it.stock || {}) };
    stock[storeId] = (Number(stock[storeId]) || 0) + n;
    const photoIds = photos.map(p => savePhotoIn(t, me, p, itemId));
    t.update(ref, { stock, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name });
    moveIn(t, me, { itemId, itemName: it.name, type: 'receive', qty: n, storeId, balance: stock[storeId], note, photoIds, refType: 'receive' });
  });
}

// Move stock between store rooms (two log lines: out of one, into the other)
export async function moveStock(me, { itemId, fromId, toId, qty, note }) {
  const n = num(qty);
  if (n <= 0) throw new Error('Enter how many to move.');
  if (fromId === toId) throw new Error('Pick two different store rooms.');
  const ref = doc(db, 'inventoryItems', itemId);
  await runTransaction(db, async t => {
    const s = await t.get(ref);
    const it = s.data(), stock = { ...(it.stock || {}) };
    if ((Number(stock[fromId]) || 0) < n) throw new Error(`Only ${stock[fromId] || 0} in that store room.`);
    stock[fromId] = (Number(stock[fromId]) || 0) - n;
    stock[toId] = (Number(stock[toId]) || 0) + n;
    t.update(ref, { stock, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name });
    moveIn(t, me, { itemId, itemName: it.name, type: 'move', qty: -n, storeId: fromId, toStoreId: toId, balance: stock[fromId], note });
    moveIn(t, me, { itemId, itemName: it.name, type: 'move', qty: n, storeId: toId, toStoreId: '', balance: stock[toId], note: `From another store room. ${note || ''}`.trim() });
  });
}

// A borrowed item (hair dryer, tools) or unused stock comes back: + qty, with a photo
export async function recordReturn(me, { itemId, storeId, qty, fromName, note, photos = [] }) {
  const n = num(qty);
  if (n <= 0) throw new Error('Enter how many came back.');
  if (!photos.length) throw new Error('Take a photo of what came back.');
  const ref = doc(db, 'inventoryItems', itemId);
  await runTransaction(db, async t => {
    const s = await t.get(ref);
    const it = s.data(), stock = { ...(it.stock || {}) };
    stock[storeId] = (Number(stock[storeId]) || 0) + n;
    const photoIds = photos.map(p => savePhotoIn(t, me, p, itemId));
    const out = it.borrowable ? Math.max(0, (it.out || 0) - n) : (it.out || 0);
    t.update(ref, { stock, out, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name });
    moveIn(t, me, { itemId, itemName: it.name, type: 'return', qty: n, storeId, balance: stock[storeId], forWhat: fromName, note, photoIds, refType: 'return' });
  });
}

// ---------- Requests ----------
export async function loadMyRequests(me) {
  const snap = await getDocs(query(collection(db, 'inventoryRequests'), where('uid', '==', me.user.uid)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
// Waiting for Procurement: new requests and "something is wrong" ones
export async function loadOpenRequests() {
  const snap = await getDocs(query(collection(db, 'inventoryRequests'), where('status', 'in', ['pending', 'disputed', 'handedOver'])));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

// f = { storeId, forWhat, reason, items: [{ itemId, name, unit, qty }] }
export async function createRequest(me, f) {
  const items = f.items.filter(x => num(x.qty) > 0).map(x => ({ itemId: x.itemId, name: x.name, unit: x.unit || '', qty: num(x.qty), given: 0 }));
  if (!items.length) throw new Error('Add at least one item.');
  if (!String(f.forWhat || '').trim()) throw new Error('Say what the items are for (the unit or the job).');
  const w = who(me), ref = doc(collection(db, 'inventoryRequests'));
  const batch = writeBatch(db);
  batch.set(ref, {
    ref: shortRef(ref.id), uid: w.uid, name: w.name, role: me.role || '', storeId: f.storeId,
    forWhat: String(f.forWhat).trim().slice(0, 120), reason: String(f.reason || '').trim().slice(0, 300), items,
    status: 'pending', photoIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  await batch.commit();
  const list = items.map(x => `${x.qty} × ${x.name}`).join(', ');
  notifyRole({ recipientRole: 'procurement', title: `Items requested by ${w.name}`, message: `${list}. For ${f.forWhat}.`, type: 'inventory', link: '/Procurement/inventory', refId: ref.id }).catch(() => {});
  return ref.id;
}

export async function cancelRequest(me, r) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'cancelled', updatedAt: serverTimestamp() });
  await batch.commit();
}

// Procurement hands the items over: stock goes down now, one log line per item, photos required.
// given = { itemId: qty }
export async function handOver(me, r, { storeId, given, note, photos }) {
  if (!photos?.length) throw new Error('Take at least one photo of the items you are handing over.');
  const lines = r.items.map(x => ({ ...x, given: Math.max(0, Math.min(num(given[x.itemId]), x.qty)) }));
  if (!lines.some(x => x.given > 0)) throw new Error('Nothing to hand over. Enter at least one quantity, or reject the request.');
  const reqRef = doc(db, 'inventoryRequests', r.id);
  await runTransaction(db, async t => {
    const cur = await t.get(reqRef);
    if (!cur.exists() || cur.data().status !== 'pending') throw new Error('This request was already handled or cancelled.');
    const refs = lines.filter(x => x.given > 0).map(x => ({ x, ref: doc(db, 'inventoryItems', x.itemId) }));
    const snaps = await Promise.all(refs.map(o => t.get(o.ref)));
    const photoIds = photos.map(p => savePhotoIn(t, me, p, r.id, r.uid));
    refs.forEach(({ x, ref }, i) => {
      const it = snaps[i].data();
      if (!it) throw new Error(`${x.name} was removed from the item list.`);
      const stock = { ...(it.stock || {}) }, have = Number(stock[storeId]) || 0;
      if (have < x.given) throw new Error(`Only ${have} ${x.name} in this store room.`);
      stock[storeId] = have - x.given;
      t.update(ref, { stock, out: it.borrowable ? (it.out || 0) + x.given : (it.out || 0), updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name });
      moveIn(t, me, { itemId: x.itemId, itemName: it.name, type: 'issue', qty: -x.given, storeId, balance: stock[storeId], refType: 'request', refId: r.id,
        forWhat: r.forWhat, note, photoIds, receivedByUid: r.uid, receivedByName: r.name });
    });
    t.update(reqRef, { status: 'handedOver', items: lines, storeId, handedByUid: me.user.uid, handedByName: me.name, handedAt: serverTimestamp(),
      handNote: String(note || '').slice(0, 300), photoIds, updatedAt: serverTimestamp() });
  });
  notifyUser({ recipientUid: r.uid, title: 'Your items are ready: please confirm', message: `${me.name} handed over your request ${r.ref}. Open it and tap I received these.`, type: 'inventory', link: '/Procurement/request-items', refId: r.id }).catch(() => {});
}

export async function rejectRequest(me, r, reason) {
  if (String(reason || '').trim().length < 3) throw new Error('Say why the request is rejected.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'rejected', rejectReason: reason.trim().slice(0, 300), handedByUid: me.user.uid, handedByName: me.name, updatedAt: serverTimestamp() });
  await batch.commit();
  notifyUser({ recipientUid: r.uid, title: 'Item request rejected', message: `${r.ref}: ${reason.trim()}`, type: 'inventory', link: '/Procurement/request-items', refId: r.id }).catch(() => {});
}

// The requester: everything arrived, or something is wrong (with a note)
export async function confirmRequest(me, r, ok, note = '') {
  if (!ok && String(note).trim().length < 3) throw new Error('Say what is wrong (missing item, wrong count, damaged).');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), ok
    ? { status: 'confirmed', confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() }
    : { status: 'disputed', disputeNote: note.trim().slice(0, 300), confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await batch.commit();
  if (!ok) notifyRole({ recipientRole: 'procurement', title: `Problem with request ${r.ref}`, message: `${me.name}: ${note.trim()}`, type: 'inventory', link: '/Procurement/inventory', refId: r.id }).catch(() => {});
}

export async function resolveDispute(me, r, note) {
  if (String(note || '').trim().length < 3) throw new Error('Say how it was sorted out.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'resolved', resolveNote: note.trim().slice(0, 300), updatedAt: serverTimestamp() });
  await batch.commit();
  notifyUser({ recipientUid: r.uid, title: `Request ${r.ref} sorted out`, message: note.trim(), type: 'inventory', link: '/Procurement/request-items', refId: r.id }).catch(() => {});
}

// ---------- Stock counts ----------
export async function loadCounts() {
  const snap = await getDocs(collection(db, 'inventoryCounts'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
}
// lines = [{ itemId, name, expected, counted, reason }]. Saved for a Director to approve; stock does not change yet.
export async function submitCount(me, { store, lines, note, photos = [] }) {
  const clean = lines.map(l => ({ itemId: l.itemId, name: l.name, expected: num(l.expected), counted: num(l.counted), diff: num(l.counted) - num(l.expected), reason: String(l.reason || '').trim().slice(0, 200) }));
  const bad = clean.find(l => l.diff !== 0 && l.reason.length < 3);
  if (bad) throw new Error(`Give a reason for the difference on ${bad.name}.`);
  const ref = doc(collection(db, 'inventoryCounts'));
  await runTransaction(db, async t => {
    const photoIds = photos.map(p => savePhotoIn(t, me, p, ref.id));
    t.set(ref, { storeId: store.id, storeName: store.name, lines: clean, photoIds, note: String(note || '').slice(0, 300), status: 'submitted',
      by: me.user.uid, byName: me.name, at: serverTimestamp() });
  });
  const n = clean.filter(l => l.diff !== 0).length;
  notifyRole({ recipientRole: 'director', title: `Stock count to approve · ${store.name}`, message: n ? `${n} item${n > 1 ? 's' : ''} differ from the system count.` : 'Everything matched.', type: 'inventory', link: '/Procurement/inventory/count', refId: ref.id }).catch(() => {});
  return ref.id;
}
// Director: approve applies each difference as a "Count adjusted" line (added to what is there now, so movements since
// the count are kept); reject changes nothing.
export async function decideCount(me, c, approve, note = '') {
  const cRef = doc(db, 'inventoryCounts', c.id);
  await runTransaction(db, async t => {
    const cur = await t.get(cRef);
    if (cur.data()?.status !== 'submitted') throw new Error('This count was already decided.');
    if (approve) {
      const diffs = c.lines.filter(l => l.diff !== 0);
      const refs = diffs.map(l => doc(db, 'inventoryItems', l.itemId));
      const snaps = await Promise.all(refs.map(r => t.get(r)));
      diffs.forEach((l, i) => {
        const it = snaps[i].data();
        if (!it) return;
        const stock = { ...(it.stock || {}) };
        stock[c.storeId] = Math.max(0, (Number(stock[c.storeId]) || 0) + l.diff);
        t.update(refs[i], { stock, updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name });
        moveIn(t, me, { itemId: l.itemId, itemName: it.name, type: 'adjust', qty: l.diff, storeId: c.storeId, balance: stock[c.storeId], refType: 'count', refId: c.id,
          note: `Counted ${l.counted}, expected ${l.expected}. ${l.reason}`.trim(), photoIds: c.photoIds || [] });
      });
    }
    t.update(cRef, { status: approve ? 'approved' : 'rejected', decidedBy: me.user.uid, decidedByName: me.name, decidedAt: serverTimestamp(), decideNote: String(note || '').slice(0, 300) });
  });
}

// "30 Nov, 14:32"
export const stampText = ts => {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
};
