// 15 Dec 2026: a small zip reader and writer for filling .xlsx / .docx templates in the browser, no library.
// readZip: stored or deflated entries (deflated ones need DecompressionStream, every current browser has it).
// writeZip: stored (not compressed), which Excel and Word open the same as a compressed file.

const enc = new TextEncoder(), dec = new TextDecoder();

let CRC;
function crc32(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed files. Update the browser and try again.');
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// -> Map(name -> Uint8Array), in the zip's order
export async function readZip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a zip file.');
  const count = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('The zip file is damaged.');
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nLen = v.getUint16(p + 28, true), xLen = v.getUint16(p + 30, true), cLen = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nLen));
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const raw = b.slice(start, start + size);
    if (method === 0) out.set(name, raw);
    else if (method === 8) out.set(name, await inflate(raw));
    else throw new Error(`Unsupported zip entry (${name}).`);
    p += 46 + nLen + xLen + cLen;
  }
  return out;
}

export const zipText = (files, name) => dec.decode(files.get(name));

// files: Map or [[name, Uint8Array | string]] -> Uint8Array
export function writeZip(files) {
  const list = [...files].map(([name, data]) => ({ name: enc.encode(name), data: typeof data === 'string' ? enc.encode(data) : data }));
  const size = list.reduce((t, f) => t + 30 + f.name.length + f.data.length + 46 + f.name.length, 22);
  const b = new Uint8Array(size), v = new DataView(b.buffer);
  let p = 0;
  const heads = [];
  for (const f of list) {
    const crc = crc32(f.data);
    heads.push({ ...f, crc, at: p });
    v.setUint32(p, 0x04034b50, true); v.setUint16(p + 4, 20, true); v.setUint16(p + 6, 0x0800, true); v.setUint16(p + 8, 0, true);
    v.setUint16(p + 10, 0, true); v.setUint16(p + 12, 0x21, true);   // time 00:00:02, date 1980-01-01
    v.setUint32(p + 14, crc, true); v.setUint32(p + 18, f.data.length, true); v.setUint32(p + 22, f.data.length, true);
    v.setUint16(p + 26, f.name.length, true); v.setUint16(p + 28, 0, true);
    b.set(f.name, p + 30); b.set(f.data, p + 30 + f.name.length);
    p += 30 + f.name.length + f.data.length;
  }
  const cd = p;
  for (const f of heads) {
    v.setUint32(p, 0x02014b50, true); v.setUint16(p + 4, 20, true); v.setUint16(p + 6, 20, true); v.setUint16(p + 8, 0x0800, true);
    v.setUint16(p + 10, 0, true); v.setUint16(p + 12, 0, true); v.setUint16(p + 14, 0x21, true);
    v.setUint32(p + 16, f.crc, true); v.setUint32(p + 20, f.data.length, true); v.setUint32(p + 24, f.data.length, true);
    v.setUint16(p + 28, f.name.length, true);   // extra, comment, disk, attrs: 0
    v.setUint32(p + 42, f.at, true);
    b.set(f.name, p + 46);
    p += 46 + f.name.length;
  }
  v.setUint32(p, 0x06054b50, true); v.setUint16(p + 8, heads.length, true); v.setUint16(p + 10, heads.length, true);
  v.setUint32(p + 12, p - cd, true); v.setUint32(p + 16, cd, true);
  return b;
}
