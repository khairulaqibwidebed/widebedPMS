// Follow-up to rename-unit-code.mjs: fixes the approvals/{id}.snapshot blobs that script
// deliberately left untouched (they're nested JSON, and a blind text-replace inside a string
// value risks corrupting unrelated text, e.g. "WARDROBE" -> "WARDRB" if "ROBE" matched as a substring).
//
// This script instead walks the snapshot recursively and only replaces a string VALUE that is
// exactly the old code or starts with "OLDCODE " (the same strict check rename-unit-code.mjs
// uses) -- never a substring match inside a longer string. Numbers, booleans, and unrelated
// strings are left completely alone.
//
// Usage (PowerShell), same credentials as rename-unit-code.mjs:
//   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\serviceAccountKey.json"
//   node scripts/rename-unit-code-snapshots.mjs --property <propertyId> --old ROBE --new RB
//       -> DRY RUN by default: prints every snapshot field it would change, writes nothing.
//   node scripts/rename-unit-code-snapshots.mjs --property <propertyId> --old ROBE --new RB --apply
//       -> Actually writes the changes and saves a before/after log next to this script.
//
// Run rename-unit-code.mjs first (it handles every other collection + the approvals' own
// top-level unitCode field). This script only touches the nested snapshot blob.

import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFileSync, readFileSync } from 'fs';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const propertyId = arg('property');
const oldCode = (arg('old') || '').trim().toUpperCase();
const newCode = (arg('new') || '').trim().toUpperCase();
const apply = process.argv.includes('--apply');

if (!propertyId || !oldCode || !newCode) {
  console.error('Usage: node scripts/rename-unit-code-snapshots.mjs --property <propertyId> --old ROBE --new RB [--apply]');
  process.exit(1);
}

const keyPath = arg('service-account');
initializeApp({ credential: keyPath ? cert(JSON.parse(readFileSync(keyPath, 'utf8'))) : applicationDefault() });
const db = getFirestore();

const prefix = oldCode + ' ';
function renamed(value) {
  if (typeof value !== 'string') return null;
  if (value === oldCode) return newCode;
  if (value.startsWith(prefix)) return newCode + value.slice(oldCode.length);
  return null;
}

// Walks a cloned value, replacing only string leaves that exactly match renamed(). Records each
// change with a dotted path for the log. Returns the (possibly new) value.
function walk(value, path, changes) {
  if (Array.isArray(value)) return value.map((v, i) => walk(v, `${path}[${i}]`, changes));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, path ? `${path}.${k}` : k, changes);
    return out;
  }
  const next = renamed(value);
  if (next != null) { changes.push({ path, old: value, new: next }); return next; }
  return value;
}

async function run() {
  const apSnap = await db.collection('approvals').where('propertyId', '==', propertyId).get();
  const log = []; // { collection, id, path, old, new }
  let docsTouched = 0;

  for (const d of apSnap.docs) {
    const data = d.data();
    if (!data.snapshot) continue;
    const changes = [];
    const newSnapshot = walk(data.snapshot, '', changes);
    if (!changes.length) continue;
    docsTouched++;
    for (const c of changes) log.push({ collection: 'approvals', id: d.id, field: `snapshot${c.path ? '.' + c.path : ''}`, old: c.old, new: c.new });
    if (apply) await d.ref.update({ snapshot: newSnapshot });
  }

  console.log(`approvals snapshots: ${apSnap.size} docs scanned for property ${propertyId}, ${docsTouched} doc(s) had snapshot fields to fix, ${log.length} field change(s).`);

  const outFile = `scripts/rename-unit-code-snapshots-log-${propertyId}-${Date.now()}.json`;
  writeFileSync(outFile, JSON.stringify({ propertyId, oldCode, newCode, apply, changes: log }, null, 2));
  console.log(`\n${apply ? 'APPLIED' : 'DRY RUN'}: ${log.length} field change(s) ${apply ? 'written' : 'would be written'}.`);
  console.log(`Full log saved to ${outFile}.`);
  if (!apply) console.log('Nothing was written. Re-run with --apply once you\'ve reviewed the log.');
}

run().catch(e => { console.error(e); process.exit(1); });
