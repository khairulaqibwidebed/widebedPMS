// 18 Dec 2026: the files of several claims in one zip, a folder per claim ("CL-0018 Name/"): receipts, e-Invoices and, once
// paid, the proof of payment slip. Fetched from Drive in the browser, three at a time; a file that fails is listed, not fatal.
import { fetchFile, listFiles, driveId } from '@/lib/drive.js';
import { writeZip } from '@/lib/zip-lite.js';
import { safeFileName } from '@/lib/agreements/bytes.js';

async function eachOf(list, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await fn(list[i++]); }));
}

// -> { zip (Uint8Array, or null when there is nothing to put in it), count, failed: [text] }
export async function zipClaimFiles(claims, onProgress = () => {}) {
  const jobs = [], failed = [], used = new Set();
  const add = (c, kind, f, prefix = '') => {
    const folder = safeFileName(`${c.ref} ${c.name || ''}`);
    const name = safeFileName(f.name), dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    let path = `${folder}/${prefix}${name}`;
    for (let n = 2; used.has(path.toLowerCase()); n++) path = `${folder}/${prefix}${stem} (${n})${ext}`;
    used.add(path.toLowerCase());
    jobs.push({ kind, claimId: c.id, id: f.id || driveId(f.url), path });
  };
  const slipGroups = new Map();
  for (const c of claims) {
    const lists = [];
    // Claims sent before 14 Dec keep no file list: read the claim's Drive folder
    if (c.items?.length) c.items.forEach(x => [...(x.receipts || []), ...(x.einvoiceFiles || [])].forEach(f => add(c, 'claims', f)));
    else lists.push(['claims', '']);
    // A group's one slip is added once, in a folder named after the group (19 Dec: not once per claim)
    if (c.status === 'paid') { if (!c.groupId) lists.push(['claim-slips', 'Payment slip - ']); else if (!slipGroups.has(c.groupId)) slipGroups.set(c.groupId, c.groupRef); }
    for (const [kind, prefix] of lists) {
      try { (await listFiles(kind, c.id, c.ref)).files.forEach(f => add(c, kind, f, prefix)); }
      catch (e) { failed.push(`${c.ref} ${kind === 'claims' ? 'receipts' : 'payment slip'}: ${e.message}`); }
    }
  }
  for (const [gid, gref] of slipGroups) {
    try { (await listFiles('claim-slips', gid, gref)).files.forEach(f => add({ id: gid, ref: gref, name: '' }, 'claim-slips', f, 'Payment slip - ')); }
    catch (e) { failed.push(`${gref} payment slip: ${e.message}`); }
  }
  const got = new Array(jobs.length);
  let done = 0;
  await eachOf(jobs.map((j, i) => [j, i]), 3, async ([j, i]) => {
    try { got[i] = [j.path, new Uint8Array(await (await fetchFile(j.kind, j.id, j.claimId)).arrayBuffer())]; }
    catch (e) { failed.push(`${j.path}: ${e.message}`); }
    onProgress(++done, jobs.length);
  });
  const files = got.filter(Boolean), count = files.length;
  if (count && failed.length) files.push(['Not downloaded.txt', failed.join('\r\n')]);
  return { zip: count ? writeZip(files) : null, count, failed };
}
