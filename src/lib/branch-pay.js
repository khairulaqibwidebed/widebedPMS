// Branch payment settings (2 Dec 2026, Khairul): each branch's company QR, account name and cleaning price per unit type.
// Set on Settings > Branch Management > a branch > Payment. Used by the tenant portal cleaning (OwnerPortal api/_cleaning.js reads them
// with the server key). Stored apart from the branch record, which is read on every page load:
//   branchPay/{branchId}           { accountName, bankName, accountNo, prices: [{ type, amount }], hasQr, updatedBy, updatedByName, updatedAt }
// 7 Dec 2026 (Khairul): bankName and accountNo added for tenant portal utility bills (tenants pay by QR or bank transfer, then
// upload the receipt). Rules Draft 1.39.
// 7 Dec 2026 (Khairul), later: more bank accounts. accounts: [{ accountName, bankName, accountNo }] (up to 4) are the branch's
// other accounts; accountName / bankName / accountNo above stay the first one (the QR's name too). The tenant picks one. Rules Draft 1.40.
// 7 Dec 2026 (Khairul), later still: a logo per bank account, shown to tenants: bankLogo (the first account) and accounts[].logo, each a small
// picture as a data URL (shrinkLogo: longest side 160px, at most LOGO_MAX characters). Rules Draft 1.41.
// 7 Dec 2026 (Khairul), last: cleaning price groups (Branch Management > Cleaning prices tab). priceGroups: [{ id, name, price, types: [type],
// own: [{ type, amount }] }] (up to MAX_GROUPS). A type in a group pays its own price if it has one, else the group price; a type in no group
// pays its starting price. `prices` is still written, worked out from the groups, so everything that reads prices (OwnerPortal
// api/_cleaning.js, loadBaseRange) works unchanged. Rules Draft 1.43.
//   branchPay/{branchId}/files/qr  { data: 'data:image/png;base64,...', updatedBy, updatedAt }   (the QR picture, shrunk here first)
// The unit types listed are every type in the PMS (Portfolio's list, plus types added there later: config/unitTypes), plus
// "Type not set". A type with no saved price uses the starting price: Studio, 1 and 2 bedrooms RM 100; 3+ bedrooms, Dual key
// and Penthouse RM 150; anything else RM 100.
// Rules: Draft 1.33 (same people who edit branches; Branch Directors their own branches only).
// KEEP IN STEP with OwnerPortal api/_cleaning.js (typeKey, startPrice, NO_TYPE).
import { doc, getDoc, getDocs, collection, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase.js';
import { UNIT_TYPES, loadUnitTypes } from '@/lib/portfolio-data.js';

export const NO_TYPE = 'Type not set';
// "2 Bedrooms", "2 bedrooms" and "2-bedrooms" are one type
export const typeKey = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'typenotset';
// The price a type starts at (before anyone saves one)
export function startPrice(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('dual') || t.includes('penthouse')) return 150;
  const m = /(\d+)\s*-?\s*(b|br|bed|bedroom|bedrooms)\b/.exec(t);
  return m && +m[1] >= 3 ? 150 : 100;
}

// Every unit type to price: the PMS list, types added on Portfolio, types already priced here, then "Type not set"
export async function loadPriceTypes(saved = []) {
  const extra = await loadUnitTypes().catch(() => []);
  const out = [], seen = new Set();
  for (const t of [...UNIT_TYPES, ...extra, ...saved.map(x => x.type)]) {
    const k = typeKey(t);
    if (!t || seen.has(k) || k === typeKey(NO_TYPE)) continue;
    seen.add(k); out.push(String(t));
  }
  out.push(NO_TYPE);
  return out;
}

const r2 = v => Math.round(v * 100) / 100;
// [{ type, amount }] -> { typeKey: amount }
export const priceMap = list => Object.fromEntries((Array.isArray(list) ? list : []).filter(x => x && x.type).map(x => [typeKey(x.type), Number(x.amount)]));

// { accountName, bankName, accountNo, prices: [{ type, amount }], hasQr, updatedByName, saved }
export async function loadBranchPay(id) {
  const s = await getDoc(doc(db, 'branchPay', id));
  const d = s.exists() ? s.data() : {};
  const accounts = (Array.isArray(d.accounts) ? d.accounts : []).filter(x => x && typeof x === 'object')
    .map(x => ({ accountName: String(x.accountName || ''), bankName: String(x.bankName || ''), accountNo: String(x.accountNo || ''), logo: validLogo(x.logo) }));
  return { accountName: d.accountName || '', bankName: d.bankName || '', accountNo: d.accountNo || '', bankLogo: validLogo(d.bankLogo), accounts, prices: Array.isArray(d.prices) ? d.prices : [],
    priceGroups: Array.isArray(d.priceGroups) ? cleanGroups(d.priceGroups) : null, hasQr: !!d.hasQr, updatedByName: d.updatedByName || '', saved: s.exists() };
}

// ---- Price groups (7 Dec 2026) ----
export const MAX_GROUPS = 20;
const num = v => { const n = Number(v); return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= 0 ? r2(n) : null; };
// Saved or typed groups -> { id, name, price, types: [type], own: [{ type, amount }] }. A type is kept in its first group only.
export function cleanGroups(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(g => g && typeof g === 'object').slice(0, MAX_GROUPS).map((g, i) => {
    const types = (Array.isArray(g.types) ? g.types : []).map(t => String(t || '').slice(0, 60)).filter(t => t && !seen.has(typeKey(t)) && seen.add(typeKey(t))).slice(0, 80);
    const keys = new Set(types.map(typeKey));
    const own = (Array.isArray(g.own) ? g.own : []).filter(x => x && keys.has(typeKey(x.type)) && num(x.amount) !== null)
      .map(x => ({ type: String(x.type).slice(0, 60), amount: num(x.amount) }));
    return { id: String(g.id || `g${i + 1}`).slice(0, 40), name: String(g.name || '').trim().slice(0, 60), price: num(g.price) ?? 0, types, own };
  });
}
// The price of every grouped type: [{ type, amount }] (types in no group are left out: they pay the starting price)
export function pricesFromGroups(groups) {
  const out = [];
  for (const g of cleanGroups(groups)) {
    const own = Object.fromEntries(g.own.map(x => [typeKey(x.type), x.amount]));
    for (const t of g.types) out.push({ type: t, amount: typeKey(t) in own ? own[typeKey(t)] : g.price });
  }
  return out.slice(0, 60);
}
// A branch saved before groups existed: one group per saved price (RM 100 "Standard", RM 150 "Large", else "RM x"). A branch never
// saved: Standard and Large with every type at its starting price. types: every type on the tab.
export function groupsFromPrices(prices, types) {
  const m = priceMap(prices), by = new Map(), saved = Array.isArray(prices) && prices.length > 0;
  for (const t of types) {
    const k = typeKey(t);
    if (saved && !(k in m)) continue;   // never priced: stays out of the groups (pays the starting price)
    const a = saved ? m[k] : startPrice(t);
    if (!by.has(a)) by.set(a, []);
    by.get(a).push(t);
  }
  const name = a => a === 100 ? 'Standard' : a === 150 ? 'Large (3+ bedrooms, dual key, penthouse)' : `RM ${a}`;
  return [...by.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, MAX_GROUPS)
    .map(([a, ts], i) => ({ id: `g${i + 1}`, name: name(a), price: a, types: ts, own: [] }));
}
// The QR picture as a data URL, '' when none
export async function loadBranchQr(id) {
  const s = await getDoc(doc(db, 'branchPay', id, 'files', 'qr'));
  return s.exists() ? String(s.data().data || '') : '';
}
// Which branches have a QR: { branchId: true }
// 2 Dec 2026: the lowest and highest cleaning base price across branches (saved prices plus the start prices RM100 / RM150
// that apply to unit types not priced yet). Housekeeping > Settings > Types and points shows each type's total as this range.
export async function loadBaseRange() {
  const s = await getDocs(collection(db, 'branchPay'));
  const all = [100, 150];
  s.docs.forEach(d => (Array.isArray(d.data().prices) ? d.data().prices : []).forEach(x => { const n = Number(x?.amount); if (Number.isFinite(n) && n >= 0) all.push(n); }));
  return { min: Math.min(...all), max: Math.max(...all) };
}
export async function loadQrFlags() {
  const s = await getDocs(collection(db, 'branchPay'));
  return Object.fromEntries(s.docs.map(d => [d.id, !!d.data().hasQr]));
}

// rows: [{ type, amount }] (every type on the tab). qr: undefined = leave the picture, '' = remove it, a data URL = the new picture
export const MAX_ACCOUNTS = 4;   // other accounts, besides the first
// A bank logo: a small picture as a data URL, else ''. KEEP IN STEP with OwnerPortal api/_bills.js (branchPay)
export const LOGO_MAX = 80000;
export const validLogo = v => typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= LOGO_MAX ? v : '';
export const cleanAccounts = list => (Array.isArray(list) ? list : [])
  .map(x => ({ accountName: String(x.accountName || '').trim().slice(0, 100), bankName: String(x.bankName || '').trim().slice(0, 60), accountNo: String(x.accountNo || '').replace(/[^0-9-]/g, '').slice(0, 30), logo: validLogo(x.logo) }))
  .filter(x => x.accountNo).slice(0, MAX_ACCOUNTS);
// groups: the price groups (7 Dec 2026); prices are worked out from them
export async function saveBranchPay(me, id, { accountName, bankName, accountNo, bankLogo, accounts, groups, qr, hasQr }) {
  const b = writeBatch(db), who = { updatedBy: me.user.uid, updatedAt: serverTimestamp() };
  const priceGroups = cleanGroups(groups), prices = pricesFromGroups(priceGroups);
  const keep = qr === undefined ? !!hasQr : !!qr;
  b.set(doc(db, 'branchPay', id), { accountName: String(accountName || '').trim().slice(0, 100), bankName: String(bankName || '').trim().slice(0, 60),
    accountNo: String(accountNo || '').replace(/[^0-9-]/g, '').slice(0, 30), bankLogo: validLogo(bankLogo), accounts: cleanAccounts(accounts), prices, priceGroups, hasQr: keep, ...who, updatedByName: (me.name || '').slice(0, 120) });
  if (qr) b.set(doc(db, 'branchPay', id, 'files', 'qr'), { data: qr, ...who });
  else if (qr === '') b.delete(doc(db, 'branchPay', id, 'files', 'qr'));
  await b.commit();
}

// A picked image -> a small PNG data URL (longest side 800px, white behind any see-through parts)
export function shrinkQr(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file?.type || '')) return reject(new Error('Choose a picture (PNG or JPG) of the QR.'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let out = c.toDataURL('image/png');
      if (out.length > 850000) out = c.toDataURL('image/jpeg', 0.9);   // a photo of a QR: JPEG is much smaller
      if (out.length > 850000) return reject(new Error('That picture is too big. Use a smaller or cropped QR picture.'));
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be read.')); };
    img.src = url;
  });
}

// A picked bank logo -> a small data URL (longest side 160px; PNG keeps a see-through background, else WebP, else JPEG on white)
export function shrinkLogo(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file?.type || '')) return reject(new Error('Choose a picture (PNG or JPG) of the bank logo.'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 160 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let out = c.toDataURL('image/png');
      if (out.length > LOGO_MAX) out = c.toDataURL('image/webp', 0.9);
      if (out.length > LOGO_MAX) { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', 0.85); }
      if (!validLogo(out)) return reject(new Error('That logo is too big. Use a smaller picture.'));
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be read.')); };
    img.src = url;
  });
}
