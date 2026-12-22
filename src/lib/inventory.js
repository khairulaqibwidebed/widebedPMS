// lib/inventory.js — Procurement > Inventory (30 Nov 2026; round 2 the same day). Every read and write for the inventory pages.
//
// config/inventory           { stores: [{ id, name }], categories: [{ name, prefix, next }], updatedBy, updatedByName, updatedAt }
//                              Item codes are <prefix>-<0001>: `next` is the next number of that category, taken inside a
//                              transaction so two people never get the same code. Codes are never reused or edited.
// config/inventoryPlaces     { list: [{ id, name, units: [{ id, code }] }], updatedBy, updatedAt } — properties and units for the
//                              Request Items picker (not every role can read Portfolio), refreshed by Inventory Full.
// inventoryItems/{id}        { code, name, category, unit, min, cost, borrowable, photo (small data URL), stock: { storeId: n }, out,
//                              active, lastMoveAt (set by every stock change: an item with it can't be deleted), created*/updated* }
// inventoryRequests/{id}     { ref, uid, name, role, storeId, forWhat, propertyId, propertyName, unitId, unitCode, reason,
//                              items: [{ itemId, name, unit, qty, given, owed }], status, handovers: [{ at, byUid, byName, photoIds,
//                              lines: [{ itemId, n }], note }], photoIds (every handover's), handedByUid, handedByName, handedAt,
//                              handNote, shortReason, rejectReason, confirmedAt, disputeNote, resolveNote, owedCancelReason, ... }
//   status: pending -> handedOver -> confirmed | owed (some still owed: handed over again later) | disputed -> resolved | owed
//           pending -> rejected | cancelled
// inventoryMovements/{id}    the log, never edited or deleted (type receive | issue | return | adjust | move; refType opening for bulk upload)
// inventoryPhotos/{id}       { data, w, h, size, refId, uid, by, at }
// inventoryCounts/{id}       blind stock counts, approved by a Director
// Firestore rules Draft 1.20 ("Procurement: Inventory").
import { collection, doc, getDoc, getDocs, query, where, runTransaction, serverTimestamp, writeBatch, deleteDoc, Timestamp, arrayUnion } from 'firebase/firestore';
// Prices (30 Nov 2026): item.cost = the latest price we pay per unit (optional), item.prices = its history
// [{ at, price, source: 'receive' | 'edit' | 'upload', qty, by }] (last 120), shown as a line on the item page.
import { db } from '@/lib/firebase.js';
import { can } from '@/lib/access.js';
import { notifyGroup, notifyUser } from '@/services/notificationService.js';
import { staffSnap } from '@/lib/staff-list.js';

export const DEFAULT_STORES = [{ id: 'hq', name: 'HQ store' }];
const KNOWN_PREFIX = { linen: 'LIN', amenities: 'AMN', cleaning: 'CLN', appliances: 'APL', tools: 'TLS', other: 'OTH', kitchen: 'KIT', furniture: 'FUR', electrical: 'ELC', stationery: 'STN' };
export const DEFAULT_CATEGORIES = ['Linen', 'Amenities', 'Cleaning', 'Appliances', 'Tools', 'Other'];
export const MAX_PHOTOS = 4;

export const REQ_STATUS = {
  pending: { label: 'Waiting', tone: 'blue' },
  handedOver: { label: 'Handed over', tone: 'amber' },
  owed: { label: 'Some still owed', tone: 'amber' },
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
const stampMe = me => ({ updatedAt: serverTimestamp(), updatedBy: me.user.uid, updatedByName: me.name || '' });
export const total = item => Object.values(item?.stock || {}).reduce((s, n) => s + (Number(n) || 0), 0);
export const inStore = (item, storeId) => Number(item?.stock?.[storeId] || 0);
export const shortRef = id => String(id || '').slice(-6).toUpperCase();
export const owedOf = r => (r.items || []).reduce((s, x) => s + (Number(x.owed) || 0), 0);
export const givenOf = r => (r.items || []).reduce((s, x) => s + (Number(x.given) || 0), 0);

export function stockState(item) {
  const t = total(item);
  if (t <= 0) return 'out';
  if (t < Number(item.min || 0)) return 'low';
  return 'ok';
}
export const STOCK_PILL = { ok: { label: 'In stock', tone: 'green' }, low: { label: 'Low', tone: 'amber' }, out: { label: 'Out', tone: 'red' } };

// ---------- Categories and codes ----------
// A prefix for a new category: a known one, else the first letter and the next consonants ("Kitchenware" -> KTC), unique.
export function guessPrefix(name, taken = []) {
  const n = String(name || '').trim();
  let p = KNOWN_PREFIX[n.toLowerCase()];
  if (!p) {
    const up = n.toUpperCase().replace(/[^A-Z]/g, '');
    p = (up[0] || 'X') + up.slice(1).replace(/[AEIOU]/g, '').slice(0, 2);
    p = (p + up.slice(1)).slice(0, 3).padEnd(3, 'X');
  }
  let out = p, i = 2;
  while (taken.includes(out)) out = p.slice(0, 3) + i++;
  return out;
}
export const cleanPrefix = p => String(p || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const codeOf = (prefix, n) => `${prefix}-${String(n).padStart(4, '0')}`;
// Old settings kept categories as plain names: they become { name, prefix, next }.
function normCats(raw) {
  const list = Array.isArray(raw) && raw.length ? raw : DEFAULT_CATEGORIES;
  const out = [];
  for (const c of list) {
    const name = String(typeof c === 'string' ? c : c?.name || '').trim();
    if (!name || out.some(x => x.name.toLowerCase() === name.toLowerCase())) continue;
    const prefix = cleanPrefix(c?.prefix) || guessPrefix(name, out.map(x => x.prefix));
    out.push({ name, prefix, next: Math.max(1, num(c?.next) || 1) });
  }
  return out;
}
// The next free number for a prefix: the saved counter, or past the highest code already used (older items, bulk upload)
function nextFor(cat, items) {
  const re = new RegExp(`^${cat.prefix}-(\\d+)$`);
  const used = items.reduce((m, it) => { const x = re.exec(it.code || ''); return x ? Math.max(m, +x[1]) : m; }, 0);
  return Math.max(cat.next || 1, used + 1);
}

// ---------- Settings ----------
const cfgRef = () => doc(db, 'config', 'inventory');
// A store room (outlet) may have PICs, the people in charge of it: stores[].pics = [{ uid, name }]. A PIC counts that store
// room's stock without the Inventory tick; Procurement or a Director approves the count. config/inventory.pics =
// { storeId: [uid] } is the same list for the security rules (they can't look inside the stores list).
export async function loadSettings() {
  const s = await getDoc(cfgRef());
  const d = s.exists() ? s.data() : {};
  const stores = (Array.isArray(d.stores) && d.stores.length ? d.stores : DEFAULT_STORES).map(x => ({ ...x, pics: Array.isArray(x.pics) ? x.pics : [] }));
  return { stores, categories: normCats(d.categories) };
}
// The store rooms this person is PIC of
export const picStores = (me, settings) => (settings?.stores || []).filter(s => (s.pics || []).some(p => p.uid === me?.user?.uid));
// Active staff for the PIC picker: [{ uid, name, role }]
export async function loadStaffList() {
  const snap = await staffSnap();
  return snap.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.active !== false && u.role && u.role !== 'ai')
    .map(u => ({ uid: u.uid, name: String(u.displayName || u.name || u.email || u.uid).slice(0, 80), role: u.role }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
// categories = [{ name, prefix, orig (the name it had, '' for a new one) }]. Renamed categories move their items with them.
export async function saveSettings(me, { stores, categories }) {
  const cleanStores = stores.map(s => ({ id: String(s.id).trim(), name: String(s.name || '').trim().slice(0, 60),
    pics: (s.pics || []).filter(p => p?.uid).slice(0, 5).map(p => ({ uid: p.uid, name: String(p.name || '').slice(0, 80) })) })).filter(s => s.id && s.name);
  if (!cleanStores.length) throw new Error('Keep at least one store room.');
  const cats = categories.map(c => ({ name: String(c.name || '').trim().slice(0, 40), prefix: cleanPrefix(c.prefix), orig: c.orig || '' })).filter(c => c.name);
  if (!cats.length) throw new Error('Keep at least one category.');
  const lower = cats.map(c => c.name.toLowerCase()), prefixes = cats.map(c => c.prefix);
  if (new Set(lower).size !== lower.length) throw new Error('Two categories have the same name.');
  if (cats.some(c => c.prefix.length < 2)) throw new Error('Each category needs a code prefix of 2 to 4 letters.');
  if (new Set(prefixes).size !== prefixes.length) throw new Error('Two categories have the same code prefix.');
  const renames = cats.filter(c => c.orig && c.orig !== c.name);
  await runTransaction(db, async t => {
    const cur = await t.get(cfgRef());
    const old = normCats(cur.exists() ? cur.data().categories : null);
    const list = cats.map(c => ({ name: c.name, prefix: c.prefix, next: (old.find(o => o.prefix === c.prefix) || {}).next || 1 }));
    const st = cleanStores.slice(0, 20);
    t.set(cfgRef(), { stores: st, pics: Object.fromEntries(st.map(s => [s.id, s.pics.map(p => p.uid)])), categories: list.slice(0, 30),
      updatedBy: me.user.uid, updatedByName: me.name || '', updatedAt: serverTimestamp() });
  });
  if (renames.length) {
    const items = await loadItems();
    const moves = items.filter(it => renames.some(r => r.orig === it.category));
    for (let i = 0; i < moves.length; i += 400) {
      const b = writeBatch(db);
      moves.slice(i, i + 400).forEach(it => b.update(doc(db, 'inventoryItems', it.id), { category: renames.find(r => r.orig === it.category).name, ...stampMe(me) }));
      await b.commit();
    }
  }
}
// A new category straight from the item form; returns it
export async function addCategory(me, name, prefix) {
  const n = String(name || '').trim().slice(0, 40), p = cleanPrefix(prefix);
  if (!n) throw new Error('Give the category a name.');
  if (p.length < 2) throw new Error('The code prefix needs 2 to 4 letters.');
  let added;
  await runTransaction(db, async t => {
    const cur = await t.get(cfgRef());
    const d = cur.exists() ? cur.data() : {};
    const list = normCats(d.categories);
    if (list.some(c => c.name.toLowerCase() === n.toLowerCase())) throw new Error(`There is already a category called ${n}.`);
    if (list.some(c => c.prefix === p)) throw new Error(`The prefix ${p} is already used.`);
    added = { name: n, prefix: p, next: 1 };
    t.set(cfgRef(), { stores: Array.isArray(d.stores) && d.stores.length ? d.stores : DEFAULT_STORES, categories: [...list, added],
      updatedBy: me.user.uid, updatedByName: me.name || '', updatedAt: serverTimestamp() }, { merge: true });   // merge: keeps pics
  });
  return added;
}
export const storeIdOf = (name, taken = []) => {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'store';
  let id = base, n = 2;
  while (taken.includes(id)) id = `${base}-${n++}`;
  return id;
};

// Inside a transaction: codes for new items. wants = [category name, ...] (one per item). Returns codes in the same order and
// writes the new counters. cfg = the config snapshot read in this transaction; items = every item (to skip codes in use).
function takeCodes(t, cfg, wants, items, me) {
  const d = cfg.exists() ? cfg.data() : {};
  const cats = normCats(d.categories);
  const codes = wants.map(name => {
    const cat = cats.find(c => c.name === name) || cats.find(c => c.name === 'Other') || cats[0];
    const n = nextFor(cat, items);
    cat.next = n + 1;
    return codeOf(cat.prefix, n);
  });
  t.set(cfgRef(), { stores: Array.isArray(d.stores) && d.stores.length ? d.stores : DEFAULT_STORES, categories: cats,
    updatedBy: me.user.uid, updatedByName: me.name || '', updatedAt: serverTimestamp() }, { merge: true });   // merge: keeps pics
  return codes;
}

// ---------- Places (Request Items picker) ----------
const placesRef = () => doc(db, 'config', 'inventoryPlaces');
export async function loadPlaces() {
  const s = await getDoc(placesRef());
  return s.exists() ? { list: s.data().list || [], at: s.data().updatedAt?.toMillis?.() || 0 } : { list: [], at: 0 };
}
// Inventory Full rebuilds the list from Portfolio (at most twice a day, or when asked)
export async function syncPlaces(me, force = false) {
  const cur = await loadPlaces().catch(() => ({ list: [], at: 0 }));
  if (!force && Date.now() - cur.at < 12 * 3600e3) return cur.list;
  const [ps, us] = await Promise.all([getDocs(collection(db, 'properties')), getDocs(collection(db, 'units'))]);
  const units = {};
  us.forEach(u => { const x = u.data(); if (x.active === false || !x.propertyId) return; (units[x.propertyId] ||= []).push({ id: u.id, code: String(x.unitCode || '').slice(0, 30) }); });
  const list = [];
  ps.forEach(p => { const x = p.data(); if (x.active === false) return; list.push({ id: p.id, name: String(x.name || p.id).slice(0, 80), units: (units[p.id] || []).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })) }); });
  list.sort((a, b) => a.name.localeCompare(b.name));
  const b = writeBatch(db);
  b.set(placesRef(), { list: list.slice(0, 1000), updatedBy: me.user.uid, updatedAt: serverTimestamp() });
  await b.commit();
  return list;
}

// ---------- Items ----------
export async function loadItems() {
  const snap = await getDocs(collection(db, 'inventoryItems'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
export async function loadItem(id) {
  const s = await getDoc(doc(db, 'inventoryItems', id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
const cost = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v) * 100) / 100));
export const priceOf = cost;
const pricePoint = (me, price, source, qty = 0) => ({ at: Timestamp.now(), price, source, qty, by: me.name || '' });
const addPrice = (list, p) => [...(Array.isArray(list) ? list : []), p].slice(-120);
// Price history, oldest first: [{ t (ms), price, source, qty, by }]
export const priceHistory = item => (item?.prices || []).map(p => ({ t: p.at?.toMillis?.() || 0, price: Number(p.price), source: p.source, qty: p.qty || 0, by: p.by || '' }))
  .filter(p => p.t && Number.isFinite(p.price)).sort((a, b) => a.t - b.t);
export const rmText = n => (n == null || n === '' ? '—' : `RM ${Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
// f = { name, category, unit, min, cost, borrowable, photo, active }. A new item gets its code here. Stock never changes here.
export async function saveItem(me, f, existing = null, allItems = []) {
  const w = who(me);
  const data = {
    name: String(f.name || '').trim().slice(0, 120), category: String(f.category || 'Other').slice(0, 40),
    unit: String(f.unit || 'piece').trim().slice(0, 20) || 'piece', min: Math.max(0, num(f.min)), cost: cost(f.cost),
    borrowable: !!f.borrowable, photo: f.photo || '', active: f.active !== false
  };
  if (!data.name) throw new Error('Give the item a name.');
  if (!data.photo) throw new Error('Add a photo of the item, so staff pick the right one.');
  const ref = existing ? doc(db, 'inventoryItems', existing.id) : doc(collection(db, 'inventoryItems'));
  let code = existing?.code || '';
  await runTransaction(db, async t => {
    const cfg = await t.get(cfgRef());
    const cur = existing ? await t.get(ref) : null;
    if (!code) [code] = takeCodes(t, cfg, [data.category], allItems, me);
    const keep = cur?.exists() ? cur.data() : {};
    // A new or changed price goes into the history
    const priceMoved = data.cost != null && data.cost !== (keep.cost ?? null);
    const prices = priceMoved ? addPrice(keep.prices, pricePoint(me, data.cost, 'edit')) : (keep.prices || []);
    t.set(ref, { ...data, code, prices, ...(priceMoved ? { costAt: serverTimestamp() } : keep.costAt ? { costAt: keep.costAt } : {}),
      stock: keep.stock || {}, out: keep.out || 0, ...(keep.lastMoveAt ? { lastMoveAt: keep.lastMoveAt } : {}),
      createdAt: keep.createdAt || serverTimestamp(), createdBy: keep.createdBy || w.uid, createdByName: keep.createdByName || w.name, ...stampMe(me) });
  });
  return { id: ref.id, code };
}
// Items made before codes: give each one the next code of its category (up to 200 at a time)
export async function giveMissingCodes(me, items) {
  const todo = items.filter(it => !it.code).slice(0, 200);
  if (!todo.length) return 0;
  await runTransaction(db, async t => {
    const cfg = await t.get(cfgRef());
    const codes = takeCodes(t, cfg, todo.map(it => it.category), items, me);
    todo.forEach((it, i) => t.update(doc(db, 'inventoryItems', it.id), { code: codes[i], ...stampMe(me) }));
  });
  return todo.length;
}
export async function setItemActive(me, item, active) {
  const b = writeBatch(db);
  b.update(doc(db, 'inventoryItems', item.id), { active: !!active, ...stampMe(me) });
  await b.commit();
}
// Only an item that never had stock: no log lines and nothing in any store room
export async function canDeleteItem(item) {
  if (item.lastMoveAt || total(item) > 0 || (item.out || 0) > 0) return false;
  const moves = await getDocs(query(collection(db, 'inventoryMovements'), where('itemId', '==', item.id)));
  return moves.empty;
}
export async function deleteItem(me, item) {
  if (!await canDeleteItem(item)) throw new Error('This item has stock history, so it can only be switched off.');
  await deleteDoc(doc(db, 'inventoryItems', item.id));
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
// A small picture for item lists (longest side 320px), as a data URL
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
    receivedByUid: m.receivedByUid || '', receivedByName: m.receivedByName || '', ...(m.unitPrice != null ? { unitPrice: m.unitPrice } : {}), at: serverTimestamp()
  });
}
const moved = me => ({ lastMoveAt: serverTimestamp(), ...stampMe(me) });
export async function loadMovements(itemId) {
  const snap = await getDocs(query(collection(db, 'inventoryMovements'), where('itemId', '==', itemId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
}

// unitPrice (optional): what was paid per unit this time; it becomes the item's price and a point in its price history
export async function receiveStock(me, { itemId, storeId, qty, note, photos = [], unitPrice = null }) {
  const n = num(qty), price = cost(unitPrice);
  if (n <= 0) throw new Error('Enter how many came in.');
  if (unitPrice !== '' && unitPrice != null && price == null) throw new Error('The price paid must be a number, e.g. 18.50.');
  const ref = doc(db, 'inventoryItems', itemId);
  await runTransaction(db, async t => {
    const s = await t.get(ref);
    if (!s.exists()) throw new Error('This item was removed.');
    const it = s.data(), stock = { ...(it.stock || {}) };
    stock[storeId] = (Number(stock[storeId]) || 0) + n;
    const photoIds = photos.map(p => savePhotoIn(t, me, p, itemId));
    t.update(ref, { stock, ...moved(me), ...(price != null ? { cost: price, costAt: serverTimestamp(), prices: addPrice(it.prices, pricePoint(me, price, 'receive', n)) } : {}) });
    moveIn(t, me, { itemId, itemName: it.name, type: 'receive', qty: n, storeId, balance: stock[storeId], note, photoIds, refType: 'receive', unitPrice: price });
  });
}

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
    t.update(ref, { stock, ...moved(me) });
    moveIn(t, me, { itemId, itemName: it.name, type: 'move', qty: -n, storeId: fromId, toStoreId: toId, balance: stock[fromId], note });
    moveIn(t, me, { itemId, itemName: it.name, type: 'move', qty: n, storeId: toId, toStoreId: '', balance: stock[toId], note: `From another store room. ${note || ''}`.trim() });
  });
}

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
    t.update(ref, { stock, out, ...moved(me) });
    moveIn(t, me, { itemId, itemName: it.name, type: 'return', qty: n, storeId, balance: stock[storeId], forWhat: fromName, note, photoIds, refType: 'return' });
  });
}

// ---------- Requests ----------
const reqLink = (page, id) => `/Procurement/${page}?req=${id}`;
export async function loadMyRequests(me) {
  const snap = await getDocs(query(collection(db, 'inventoryRequests'), where('uid', '==', me.user.uid)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
// Waiting for Procurement (new, owed, something wrong) and waiting for the staff member (handed over)
export async function loadOpenRequests() {
  const snap = await getDocs(query(collection(db, 'inventoryRequests'), where('status', 'in', ['pending', 'owed', 'disputed', 'handedOver'])));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}
export async function loadRequest(id) {
  const s = await getDoc(doc(db, 'inventoryRequests', id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
// Requests still owed this item: [{ r, owed }]
export const owedFor = (itemId, requests) => requests.filter(r => r.status === 'owed' || r.status === 'handedOver')
  .map(r => ({ r, owed: (r.items.find(x => x.itemId === itemId) || {}).owed || 0 })).filter(x => x.owed > 0);

// f = { storeId, place: { propertyId, propertyName, unitId, unitCode } | null, other, reason, items: [{ itemId, name, unit, qty }] }
export async function createRequest(me, f) {
  const items = f.items.filter(x => num(x.qty) > 0).map(x => ({ itemId: x.itemId, name: x.name, unit: x.unit || '', qty: num(x.qty), given: 0, owed: 0 }));
  if (!items.length) throw new Error('Add at least one item.');
  const p = f.place || {};
  const forWhat = p.propertyId ? [p.propertyName, p.unitCode].filter(Boolean).join(' · ') : String(f.other || '').trim();
  if (!forWhat) throw new Error(p.propertyId === undefined ? 'Pick the property and unit, or choose Office / other and say what it is for.' : 'Say what the items are for.');
  const w = who(me), ref = doc(collection(db, 'inventoryRequests'));
  const batch = writeBatch(db);
  batch.set(ref, {
    ref: shortRef(ref.id), uid: w.uid, name: w.name, role: me.role || '', storeId: f.storeId, forWhat: forWhat.slice(0, 120),
    propertyId: p.propertyId || '', propertyName: p.propertyName || '', unitId: p.unitId || '', unitCode: p.unitCode || '',
    reason: String(f.reason || '').trim().slice(0, 300), items, status: 'pending', photoIds: [], handovers: [],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  await batch.commit();
  const list = items.map(x => `${x.qty} × ${x.name}`).join(', ');
  // 9 Dec 2026: whoever can work Inventory (Procurement by default, or the Inventory Full tick)
  notifyGroup({ perm: 'inventory.edit', title: `Items requested by ${w.name}`, message: `${list}. For ${forWhat}.`, type: 'inventory', link: reqLink('inventory', ref.id), refId: ref.id }).catch(() => {});
  return ref.id;
}

export async function cancelRequest(me, r) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'cancelled', updatedAt: serverTimestamp() });
  await batch.commit();
}

// Procurement hands items over (a new request, or what is still owed). given = { itemId: qty now }.
// owe: true = what isn't given now stays owed; false = it won't be given (shortReason needed).
export async function handOver(me, r, { storeId, given, note, photos, owe = true, shortReason = '' }) {
  if (!photos?.length) throw new Error('Take at least one photo of the items you are handing over.');
  const first = r.status === 'pending';
  const lines = r.items.map(x => {
    const want = first ? x.qty : (x.owed || 0);
    const g = Math.max(0, Math.min(num(given[x.itemId]), want));
    return { ...x, now: g, short: want - g };
  });
  if (!lines.some(x => x.now > 0)) throw new Error('Nothing to hand over. Enter at least one quantity, or reject the request.');
  const short = lines.reduce((s, x) => s + x.short, 0);
  if (short && !owe && String(shortReason).trim().length < 3) throw new Error('Say why the rest won\'t be given.');
  const reqRef = doc(db, 'inventoryRequests', r.id);
  let owedLeft = 0;
  await runTransaction(db, async t => {
    const cur = await t.get(reqRef);
    if (!cur.exists() || cur.data().status !== r.status) throw new Error('This request changed meanwhile. Refresh and try again.');
    const refs = lines.filter(x => x.now > 0).map(x => ({ x, ref: doc(db, 'inventoryItems', x.itemId) }));
    const snaps = await Promise.all(refs.map(o => t.get(o.ref)));
    const photoIds = photos.map(p => savePhotoIn(t, me, p, r.id, r.uid));
    refs.forEach(({ x, ref }, i) => {
      const it = snaps[i].data();
      if (!it) throw new Error(`${x.name} was removed from the item list.`);
      const stock = { ...(it.stock || {}) }, have = Number(stock[storeId]) || 0;
      if (have < x.now) throw new Error(`Only ${have} ${x.name} in this store room.`);
      stock[storeId] = have - x.now;
      t.update(ref, { stock, out: it.borrowable ? (it.out || 0) + x.now : (it.out || 0), ...moved(me) });
      moveIn(t, me, { itemId: x.itemId, itemName: it.name, type: 'issue', qty: -x.now, storeId, balance: stock[storeId], refType: 'request', refId: r.id,
        forWhat: r.forWhat, note, photoIds, receivedByUid: r.uid, receivedByName: r.name });
    });
    const items = lines.map(({ now, short: s, ...x }) => ({ ...x, given: (x.given || 0) + now, owed: owe ? s : 0 }));
    owedLeft = items.reduce((s, x) => s + x.owed, 0);
    t.update(reqRef, {
      status: 'handedOver', items, storeId, handedByUid: me.user.uid, handedByName: me.name, handedAt: serverTimestamp(), handNote: String(note || '').slice(0, 300),
      shortReason: short && !owe ? String(shortReason).trim().slice(0, 300) : (cur.data().shortReason || ''),
      photoIds: [...(cur.data().photoIds || []), ...photoIds].slice(-12),
      handovers: [...(cur.data().handovers || []), { at: Timestamp.now(), byUid: me.user.uid, byName: me.name || '', photoIds, lines: lines.filter(x => x.now).map(x => ({ itemId: x.itemId, n: x.now })), note: String(note || '').slice(0, 300) }].slice(-10),
      updatedAt: serverTimestamp()
    });
  });
  const extra = owedLeft ? ` ${owedLeft} still owed: you'll get them when stock comes in.` : '';
  notifyUser({ recipientUid: r.uid, title: 'Your items are ready: please confirm', message: `${me.name} handed over your request ${r.ref}. Open it and tap I received these.${extra}`, type: 'inventory', link: reqLink('request-items', r.id), refId: r.id }).catch(() => {});
}

export async function rejectRequest(me, r, reason) {
  if (String(reason || '').trim().length < 3) throw new Error('Say why the request is rejected.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'rejected', rejectReason: reason.trim().slice(0, 300), handedByUid: me.user.uid, handedByName: me.name, updatedAt: serverTimestamp() });
  await batch.commit();
  notifyUser({ recipientUid: r.uid, title: 'Item request rejected', message: `${r.ref}: ${reason.trim()}`, type: 'inventory', link: reqLink('request-items', r.id), refId: r.id }).catch(() => {});
}

// The requester: everything arrived (owed items keep the request open), or something is wrong (a note)
export async function confirmRequest(me, r, ok, note = '') {
  if (!ok && String(note).trim().length < 3) throw new Error('Say what is wrong (missing item, wrong count, damaged).');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), ok
    ? { status: owedOf(r) ? 'owed' : 'confirmed', confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() }
    : { status: 'disputed', disputeNote: note.trim().slice(0, 300), confirmedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await batch.commit();
  if (!ok) notifyGroup({ perm: 'inventory.edit', title: `Problem with request ${r.ref}`, message: `${me.name}: ${note.trim()}`, type: 'inventory', link: reqLink('inventory', r.id), refId: r.id }).catch(() => {});
}

export async function resolveDispute(me, r, note) {
  if (String(note || '').trim().length < 3) throw new Error('Say how it was sorted out.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: owedOf(r) ? 'owed' : 'resolved', resolveNote: note.trim().slice(0, 300), updatedAt: serverTimestamp() });
  await batch.commit();
  notifyUser({ recipientUid: r.uid, title: `Request ${r.ref} sorted out`, message: note.trim(), type: 'inventory', link: reqLink('request-items', r.id), refId: r.id }).catch(() => {});
}

// Procurement won't give what is still owed after all (discontinued, not needed any more)
export async function cancelOwed(me, r, reason) {
  if (String(reason || '').trim().length < 3) throw new Error('Say why the owed items won\'t be given.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'inventoryRequests', r.id), { status: 'confirmed', items: r.items.map(x => ({ ...x, owed: 0 })), owedCancelReason: reason.trim().slice(0, 300), updatedAt: serverTimestamp() });
  await batch.commit();
  notifyUser({ recipientUid: r.uid, title: `Request ${r.ref}: owed items cancelled`, message: reason.trim(), type: 'inventory', link: reqLink('request-items', r.id), refId: r.id }).catch(() => {});
}

// ---------- Stock counts ----------
// Counted by Inventory Full or by a store room's PIC; approved by Procurement (Inventory Full) or a Director, never by the
// person who counted (a Director may approve their own). all = false: only the counts I made (a PIC without the Inventory tick).
export async function loadCounts(me = null, all = true) {
  const q = all ? collection(db, 'inventoryCounts') : query(collection(db, 'inventoryCounts'), where('by', '==', me.user.uid));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
}
export const canApproveCount = (me, c) => isDirectorRole(me) || (canManage(me) && c.by !== me?.user?.uid);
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
  const msg = `${me.name} counted ${store.name}. ${n ? `${n} item${n > 1 ? 's' : ''} differ from the system count.` : 'Everything matched.'}`;
  // 9 Dec 2026: Inventory workers, Directors and the Branch Directors of the counter's branch, in one notification
  notifyGroup({ perm: 'inventory.edit', roles: ['director'], branchOf: me.user.uid, title: `Stock count to approve · ${store.name}`, message: msg, type: 'inventory', link: '/Procurement/inventory/count', refId: ref.id }).catch(() => {});
  return ref.id;
}
export async function decideCount(me, c, approve, note = '') {
  if (!canApproveCount(me, c)) throw new Error('Someone else in Procurement, or a Director, approves a count you made.');
  if (!approve && String(note).trim().length < 3) throw new Error('Write a note saying why the count is rejected.');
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
        t.update(refs[i], { stock, ...moved(me) });
        moveIn(t, me, { itemId: l.itemId, itemName: it.name, type: 'adjust', qty: l.diff, storeId: c.storeId, balance: stock[c.storeId], refType: 'count', refId: c.id,
          note: `Counted ${l.counted}, expected ${l.expected}. ${l.reason}`.trim(), photoIds: c.photoIds || [] });
      });
    }
    t.update(cRef, { status: approve ? 'approved' : 'rejected', decidedBy: me.user.uid, decidedByName: me.name, decidedAt: serverTimestamp(), decideNote: String(note || '').slice(0, 300) });
  });
  if (c.by !== me.user.uid) notifyUser({ recipientUid: c.by, title: `Your count of ${c.storeName} was ${approve ? 'approved' : 'rejected'}`,
    message: approve ? `${me.name} approved it${c.lines.some(l => l.diff) ? ' and the stock was adjusted' : ''}.` : `${me.name}: ${String(note).trim()}`,
    type: 'inventory', link: '/Procurement/inventory/count', refId: c.id }).catch(() => {});
}

// ---------- Bulk upload ----------
// Template columns: fixed ones, then one per store room (stock today)
export const UPLOAD_COLS = ['Code', 'Name', 'Category', 'Counted by', 'Low stock below', 'Borrowable (Y/N)', 'Price we pay (RM)'];
export async function templateFile(settings) {
  const X = await import('xlsx');
  const head = [...UPLOAD_COLS, ...settings.stores.map(s => s.name)];
  const example = ['', 'Bath towel, white 70×140', settings.categories[0]?.name || 'Linen', 'piece', 40, 'N', 18.5, ...settings.stores.map((s, i) => (i === 0 ? 120 : ''))];
  const wb = X.utils.book_new();
  const ws = X.utils.aoa_to_sheet([head, example]);
  ws['!cols'] = head.map((h, i) => ({ wch: i === 1 ? 34 : Math.max(12, h.length + 2) }));
  X.utils.book_append_sheet(wb, ws, 'Items');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Category', 'Code prefix'], ...settings.categories.map(c => [c.name, c.prefix])]), 'Categories');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([
    ['How to fill in the Items sheet'],
    ['Code: leave empty for a new item (a code is made for it). Put an existing code to update that item.'],
    ['Name and Category are required. Category must be one from the Categories sheet.'],
    ['Counted by: piece, set, box, pack... (piece if empty). Low stock below and Price we pay (RM, per unit): numbers, optional.'],
    ['Your own layout also works (a quotation, a supplier list, a PDF): the upload page matches its columns to ours and shows you.'],
    ['Borrowable: Y for items staff bring back (hair dryer, tools), else N or empty.'],
    ['Store room columns: how many are on the shelf today. New items: saved as Opening stock. Existing items: a difference goes to the Directors as a stock count.'],
    ['Delete the example row before uploading.']
  ]), 'How to');
  return new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const yes = v => /^(y|yes|true|1)$/i.test(String(v ?? '').trim());
const numCell = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/,/g, '').replace(/rm/ig, '').trim()); return Number.isFinite(n) ? n : NaN; };
// Checks the rows read from any file (lib/inventory-upload.js extractRows). opts.missingCat: what to do with a category that
// isn't in our list: 'error' (needs fixing), 'create' (made on import) or 'default' (put under opts.defaultCat).
// The same new item twice in the file (no code, same name and category) is one item: stock added up, the last price kept.
// Returns [{ sheet, n, code, name, category, unit, min, cost, borrowable, stock, kind: new|update|error, errors, notes, item, newCat }]
export function checkRows(raw, settings, items, opts = {}) {
  const byCode = new Map(items.filter(it => it.code).map(it => [it.code.toUpperCase(), it]));
  const byName = new Map(items.map(it => [it.name.trim().toLowerCase(), it]));
  const cats = settings.categories, seen = new Set(), rows = [], merged = new Map();
  for (const r of raw) {
    const errors = [], notes = [];
    const catIn = String(r.category || '').trim();
    let cat = cats.find(c => c.name.toLowerCase() === catIn.toLowerCase()), newCat = false;
    if (!r.name) errors.push('Name is empty');
    if (!cat) {
      if (!catIn && opts.defaultCat) cat = cats.find(c => c.name === opts.defaultCat);
      else if (catIn && opts.missingCat === 'create') { cat = { name: catIn.slice(0, 40) }; newCat = true; notes.push(`New category "${catIn}" will be added`); }
      else if (opts.missingCat === 'default' && opts.defaultCat) { cat = cats.find(c => c.name === opts.defaultCat); notes.push(`"${catIn || 'No category'}" goes under ${opts.defaultCat}`); }
      else if (!catIn) errors.push('No category');
      else { const near = cats.find(c => c.name.toLowerCase().startsWith(catIn.toLowerCase().slice(0, 4))); errors.push(`No category "${catIn}"${near ? `. Did you mean ${near.name}?` : ''}`); }
    }
    const min = numCell(r.min), cst = numCell(r.cost);
    if (Number.isNaN(min) || (min !== null && min < 0)) errors.push('Low stock below must be a number');
    if (Number.isNaN(cst) || (cst !== null && cst < 0)) errors.push(`Price must be a number (it says "${r.cost}")`);
    const stock = {};
    Object.entries(r.stock || {}).forEach(([sid, v]) => {
      const n = numCell(v);
      if (n === null) return;
      if (Number.isNaN(n) || n < 0 || !Number.isInteger(n)) errors.push(`${settings.stores.find(s => s.id === sid)?.name || 'Stock'} must be a whole number (it says "${v}")`); else stock[sid] = n;
    });
    let item = null;
    if (r.code) {
      item = byCode.get(r.code);
      if (!item) errors.push(`No item with code ${r.code}. Leave Code empty for a new item.`);
      if (seen.has(r.code)) errors.push(`Code ${r.code} is in the file twice`);
      seen.add(r.code);
    } else if (r.name && byName.has(r.name.toLowerCase())) notes.push(`Same name as ${byName.get(r.name.toLowerCase()).code || 'an existing item'}: will be added as a new item`);
    if (item) {
      Object.entries(stock).forEach(([sid, v]) => { const cur = inStore(item, sid); if (cur !== v) notes.push(`${settings.stores.find(s => s.id === sid)?.name}: ${cur} → ${v} goes to a stock count`); });
      if (cat && item.category !== cat.name) notes.push(`Category ${item.category} → ${cat.name} (code stays ${item.code})`);
      if (cst != null && cst !== item.cost) notes.push(`Price ${rmText(item.cost)} → ${rmText(cst)}`);
    }
    const row = { sheet: r.sheet || '', n: r.n, code: r.code || '', name: String(r.name || '').slice(0, 120), category: cat?.name || catIn, newCat,
      unit: String(r.unit || '').trim().slice(0, 20) || item?.unit || 'piece', min: min === null || Number.isNaN(min) ? (item?.min ?? 0) : min,
      cost: cst === null || Number.isNaN(cst) ? (item?.cost ?? null) : cst, borrowable: String(r.borrowable ?? '').trim() === '' ? !!item?.borrowable : yes(r.borrowable),
      stock, item, errors, notes, kind: errors.length ? 'error' : item ? 'update' : 'new' };
    // The same new item again: add its stock to the first row
    const key = !row.code && row.kind === 'new' ? `${row.name.toLowerCase()}|${row.category.toLowerCase()}` : '';
    const first = key && merged.get(key);
    if (first) {
      Object.entries(stock).forEach(([sid, v]) => { first.stock[sid] = (first.stock[sid] || 0) + v; });
      if (row.cost != null) first.cost = row.cost;
      first.notes.push(`Also on ${row.sheet ? `${row.sheet} ` : ''}row ${row.n}: stock added up`);
      continue;
    }
    if (key) merged.set(key, row);
    rows.push(row);
  }
  return rows;
}

// Imports the good rows. New items: code, item and Opening stock lines (40 rows per transaction). Existing items: details
// updated; stock differences go to the Directors as one stock count per store room. onProgress(done, total).
export async function importUpload(me, rows, fileName, settings, items, onProgress = () => {}) {
  const fresh = rows.filter(r => r.kind === 'new'), upd = rows.filter(r => r.kind === 'update');
  const all = [...items], w = who(me), note = `Opening stock · ${fileName}`.slice(0, 300);
  let done = 0;
  const totalRows = fresh.length + upd.length;
  // Categories the file brings that we don't have yet ("Add as new category"), each with its own code prefix
  const newCats = [...new Set(rows.filter(r => r.kind !== 'error' && r.newCat).map(r => r.category))];
  if (newCats.length) {
    await runTransaction(db, async t => {
      const cur = await t.get(cfgRef());
      const d = cur.exists() ? cur.data() : {}, list = normCats(d.categories);
      newCats.forEach(n => { if (!list.some(c => c.name.toLowerCase() === n.toLowerCase())) list.push({ name: n, prefix: guessPrefix(n, list.map(c => c.prefix)), next: 1 }); });
      t.set(cfgRef(), { stores: Array.isArray(d.stores) && d.stores.length ? d.stores : DEFAULT_STORES, categories: list.slice(0, 30),
        updatedBy: me.user.uid, updatedByName: me.name || '', updatedAt: serverTimestamp() }, { merge: true });   // merge: keeps pics
    });
  }
  for (let i = 0; i < fresh.length; i += 40) {
    const chunk = fresh.slice(i, i + 40);
    const made = await runTransaction(db, async t => {
      const cfg = await t.get(cfgRef());
      const codes = takeCodes(t, cfg, chunk.map(r => r.category), all, me);
      return chunk.map((r, k) => {
        const ref = doc(collection(db, 'inventoryItems')), stock = { ...r.stock }, any = Object.values(stock).some(v => v > 0), price = cost(r.cost);
        t.set(ref, { code: codes[k], name: r.name.slice(0, 120), category: r.category, unit: r.unit.slice(0, 20), min: Math.max(0, num(r.min)), cost: price,
          ...(price != null ? { costAt: serverTimestamp(), prices: [pricePoint(me, price, 'upload', Object.values(stock).reduce((s, v) => s + v, 0))] } : { prices: [] }),
          borrowable: !!r.borrowable, photo: '', active: true, stock, out: 0, ...(any ? { lastMoveAt: serverTimestamp() } : {}),
          createdAt: serverTimestamp(), createdBy: w.uid, createdByName: w.name, ...stampMe(me) });
        Object.entries(stock).forEach(([sid, v]) => { if (v > 0) moveIn(t, me, { itemId: ref.id, itemName: r.name, type: 'receive', qty: v, storeId: sid, balance: v, refType: 'opening', note, unitPrice: price }); });
        return { id: ref.id, code: codes[k], name: r.name };
      });
    });
    made.forEach(m => all.push(m));
    done += chunk.length; onProgress(done, totalRows);
  }
  const countLines = {};
  for (let i = 0; i < upd.length; i += 400) {
    const b = writeBatch(db);
    upd.slice(i, i + 400).forEach(r => {
      const price = cost(r.cost), changed = price != null && price !== (r.item.cost ?? null);
      b.update(doc(db, 'inventoryItems', r.item.id), { name: r.name.slice(0, 120), category: r.category, unit: r.unit.slice(0, 20), min: Math.max(0, num(r.min)),
        cost: price, borrowable: !!r.borrowable, ...stampMe(me),
        ...(changed ? { costAt: serverTimestamp(), prices: addPrice(r.item.prices, pricePoint(me, price, 'upload')) } : {}) });
      Object.entries(r.stock).forEach(([sid, v]) => { const cur = inStore(r.item, sid); if (cur !== v) (countLines[sid] ||= []).push({ itemId: r.item.id, name: r.name, expected: cur, counted: v, reason: `From bulk upload ${fileName}` }); });
    });
    await b.commit();
    done += Math.min(400, upd.length - i); onProgress(done, totalRows);
  }
  for (const [sid, lines] of Object.entries(countLines)) {
    const store = settings.stores.find(s => s.id === sid);
    if (store) await submitCount(me, { store, lines, note: `Bulk upload ${fileName}` });
  }
  return { added: fresh.length, updated: upd.length, counts: Object.keys(countLines).length };
}

// Photos named by code (LIN-0015.jpg): matched to items. Returns { matched: [{ item, file }], unmatched: [file] }
export function matchPhotos(files, items) {
  const byCode = new Map(items.filter(it => it.code).map(it => [it.code.toUpperCase(), it]));
  const matched = [], unmatched = [];
  for (const f of files) {
    const key = f.name.replace(/\.[^.]+$/, '').trim().toUpperCase().replace(/\s*\(\d+\)$/, '');
    const item = byCode.get(key);
    if (item && f.type.startsWith('image/')) matched.push({ item, file: f }); else unmatched.push(f);
  }
  return { matched, unmatched };
}
export async function applyPhotos(me, matched, onProgress = () => {}) {
  let done = 0, failed = [];
  for (let i = 0; i < matched.length; i += 20) {
    const b = writeBatch(db);
    for (const m of matched.slice(i, i + 20)) {
      try { b.update(doc(db, 'inventoryItems', m.item.id), { photo: await thumbImage(m.file), ...stampMe(me) }); }
      catch { failed.push(m.file); }
    }
    await b.commit();
    done += Math.min(20, matched.length - i); onProgress(done, matched.length);
  }
  return { saved: matched.length - failed.length, failed };
}

export const stampText = ts => {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
};
