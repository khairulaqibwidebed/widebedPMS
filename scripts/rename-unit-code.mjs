// One-off migration: rename a property's short code (e.g. ROBE -> RB) and resync every place in Firestore
// that stores its own copy of a unit's code, including historical records.
//
// What it changes (document IDs and unitId/propertyId reference fields are NEVER touched):
//   properties/{propertyId}.code
//   units/{id}.unitCode, units/{id}.ezeeRoomMatch                 (current unit codes)
//   bookings, statements, payoutHistory, unitMonths, offlinePayments,
//   utilityBills, issueQuotes, agentCommissions, airconServices,
//   cleaningRequests                                              (each doc's .unitCode field, scoped to this property)
//   statements/{id}/revisions/{rev}.unitCode                      (if present)
//
// What it deliberately does NOT touch, because it's unsafe to rewrite blindly:
//   - Any document's own id (units keep their existing id; nothing is recreated under a new id)
//   - unitId / propertyId reference fields anywhere
//   - approvals/{id}.snapshot (a nested JSON blob that may contain the old code deep inside) -- flagged only
//
// Usage (PowerShell):
//   npm install firebase-admin
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\serviceAccountKey.json"
//   node scripts/rename-unit-code.mjs --property <propertyId> --old ROBE --new RB
//       -> DRY RUN by default: prints every document it would change, writes nothing.
//   node scripts/rename-unit-code.mjs --property <propertyId> --old ROBE --new RB --apply
//       -> Actually writes the changes, in batches, and saves a before/after log next to this script.
//
// Review the dry-run output carefully before adding --apply. Back up / export the Firestore project first.

import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFileSync } from 'fs';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const propertyId = arg('property');
const oldCode = (arg('old') || '').trim().toUpperCase();
const newCode = (arg('new') || '').trim().toUpperCase();
const apply = process.argv.includes('--apply');

if (!propertyId || !oldCode || !newCode) {
  console.error('Usage: node scripts/rename-unit-code.mjs --property <propertyId> --old ROBE --new RB [--apply]');
  process.exit(1);
}

const keyPath = arg('service-account');
initializeApp({ credential: keyPath ? cert(JSON.parse(await import('fs').then(fs => fs.readFileSync(keyPath, 'utf8')))) : applicationDefault() });
const db = getFirestore();

// A code field counts as this property's if it starts with "OLDCODE " (its own token, not a coincidental substring).
const prefix = oldCode + ' ';
function renamed(code) {
  if (typeof code !== 'string') return null;
  if (code === oldCode) return newCode;
  if (code.startsWith(prefix)) return newCode + code.slice(oldCode.length);
  return null;
}

const log = []; // { collection, id, field, old, new }
let writes = 0;
const BATCH_LIMIT = 450;
let batch = db.batch();
let batchCount = 0;
async function queueSet(ref, data) {
  batch.set(ref, data, { merge: true });
  batchCount++; writes++;
  if (batchCount >= BATCH_LIMIT) { if (apply) await batch.commit(); batch = db.batch(); batchCount = 0; }
}
async function flush() { if (batchCount > 0 && apply) await batch.commit(); }

function checkField(docRef, docId, collectionName, data, field) {
  const next = renamed(data[field]);
  if (next == null) return null;
  log.push({ collection: collectionName, id: docId, field, old: data[field], new: next });
  return next;
}

async function run() {
  // 1. The property itself.
  const propRef = db.collection('properties').doc(propertyId);
  const propSnap = await propRef.get();
  if (!propSnap.exists) { console.error(`No property ${propertyId}`); process.exit(1); }
  const propData = propSnap.data();
  if ((propData.code || '').toUpperCase() === oldCode) {
    log.push({ collection: 'properties', id: propertyId, field: 'code', old: propData.code, new: newCode });
    await queueSet(propRef, { code: newCode });
  } else {
    console.warn(`Note: properties/${propertyId}.code is currently "${propData.code}", not "${oldCode}" -- leaving it as is.`);
  }

  // 2. Every unit under this property: unitCode + ezeeRoomMatch. Collect unit ids for reference (not rewritten).
  const unitIds = [];
  const unitsSnap = await db.collection('units').where('propertyId', '==', propertyId).get();
  for (const d of unitsSnap.docs) {
    unitIds.push(d.id);
    const data = d.data();
    const patch = {};
    const nCode = checkField(d.ref, d.id, 'units', data, 'unitCode'); if (nCode) patch.unitCode = nCode;
    const nMatch = checkField(d.ref, d.id, 'units', data, 'ezeeRoomMatch'); if (nMatch) patch.ezeeRoomMatch = nMatch;
    if (Object.keys(patch).length) await queueSet(d.ref, patch);
  }
  console.log(`Property ${propertyId}: ${unitIds.length} units.`);

  // 3. Historical / denormalized collections scoped by propertyId, each with its own unitCode field.
  const PROPERTY_SCOPED = ['bookings', 'statements', 'payoutHistory', 'unitMonths', 'offlinePayments',
    'utilityBills', 'issueQuotes', 'agentCommissions', 'airconServices', 'cleaningRequests'];
  for (const coll of PROPERTY_SCOPED) {
    const snap = await db.collection(coll).where('propertyId', '==', propertyId).get();
    let touched = 0;
    for (const d of snap.docs) {
      const data = d.data();
      const next = checkField(d.ref, d.id, coll, data, 'unitCode');
      if (next) { await queueSet(d.ref, { unitCode: next }); touched++; }
    }
    console.log(`${coll}: scanned ${snap.size}, matched ${touched}.`);
  }

  // 4. statements/{id}/revisions/{rev}: frozen copies of a completed statement, same shape as the parent.
  const stSnap = await db.collection('statements').where('propertyId', '==', propertyId).get();
  for (const st of stSnap.docs) {
    const revSnap = await st.ref.collection('revisions').get();
    for (const r of revSnap.docs) {
      const data = r.data();
      const next = checkField(r.ref, `${st.id}/revisions/${r.id}`, 'statements/revisions', data, 'unitCode');
      if (next) await queueSet(r.ref, { unitCode: next });
    }
  }

  // 5. approvals: has its own top-level unitCode (rewritten) and a nested `snapshot` blob (flagged, not touched).
  const apSnap = await db.collection('approvals').where('propertyId', '==', propertyId).get();
  let flaggedSnapshots = 0;
  for (const d of apSnap.docs) {
    const data = d.data();
    const next = checkField(d.ref, d.id, 'approvals', data, 'unitCode');
    if (next) await queueSet(d.ref, { unitCode: next });
    if (data.snapshot && JSON.stringify(data.snapshot).includes(oldCode)) {
      flaggedSnapshots++;
      log.push({ collection: 'approvals', id: d.id, field: 'snapshot (NOT changed, review manually)', old: '(contains ' + oldCode + ')', new: null });
    }
  }
  if (flaggedSnapshots) console.warn(`${flaggedSnapshots} approvals doc(s) have a snapshot blob containing "${oldCode}" that this script did NOT touch -- review manually.`);

  await flush();

  const outFile = `scripts/rename-unit-code-log-${propertyId}-${Date.now()}.json`;
  writeFileSync(outFile, JSON.stringify({ propertyId, oldCode, newCode, apply, changes: log }, null, 2));
  console.log(`\n${apply ? 'APPLIED' : 'DRY RUN'}: ${log.length} field change(s) ${apply ? 'written' : 'would be written'}.`);
  console.log(`Full log saved to ${outFile}.`);
  if (!apply) console.log('Nothing was written. Re-run with --apply once you\'ve reviewed the log.');
}

run().catch(e => { console.error(e); process.exit(1); });
