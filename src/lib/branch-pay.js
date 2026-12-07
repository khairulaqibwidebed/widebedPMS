// Branch payment settings (2 Dec 2026, Khairul): each branch's company QR, account name and cleaning price per unit type.
// Set on Settings > Branch Management > a branch > Payment. Used by the tenant portal cleaning (OwnerPortal api/_cleaning.js reads them
// with the server key). Stored apart from the branch record, which is read on every page load:
//   branchPay/{branchId}           { accountName, bankName, accountNo, prices: [{ type, amount }], hasQr, updatedBy, updatedByName, updatedAt }
// 7 Dec 2026 (Khairul): bankName and accountNo added for tenant portal utility bills (tenants pay by QR or bank transfer, then
// upload the receipt). Rules Draft 1.39.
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
  return { accountName: d.accountName || '', bankName: d.bankName || '', accountNo: d.accountNo || '', prices: Array.isArray(d.prices) ? d.prices : [], hasQr: !!d.hasQr, updatedByName: d.updatedByName || '', saved: s.exists() };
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
export async function saveBranchPay(me, id, { accountName, bankName, accountNo, rows, qr, hasQr }) {
  const b = writeBatch(db), who = { updatedBy: me.user.uid, updatedAt: serverTimestamp() };
  const prices = rows.filter(x => x.type && x.amount !== '' && Number(x.amount) >= 0).slice(0, 60).map(x => ({ type: String(x.type).slice(0, 60), amount: r2(Number(x.amount)) }));
  const keep = qr === undefined ? !!hasQr : !!qr;
  b.set(doc(db, 'branchPay', id), { accountName: String(accountName || '').trim().slice(0, 100), bankName: String(bankName || '').trim().slice(0, 60),
    accountNo: String(accountNo || '').replace(/[^0-9-]/g, '').slice(0, 30), prices, hasQr: keep, ...who, updatedByName: (me.name || '').slice(0, 120) });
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
