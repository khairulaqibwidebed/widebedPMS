// One job application as an A4 PDF (22 Dec 2026): every answered section, the HR block when asked for, then the
// attached files as extra pages. PDF, JPG and PNG are appended; a password protected PDF is left out (the file list says so);
// anything else gets a page saying to open it separately.
import { isShown } from './application-form.js';

const W = 595.28, H = 841.89, L = 48, R = W - 48, FULL = R - L, BOTTOM = H - 52;

export function answerText(q, a) {
  const text = plainText(q, a);
  // Yes / No and the ticks are stored as codes, so their words are put in capitals here, on old applications too
  return a.caps || q.type === 'yesno' || q.type === 'check' ? text.toUpperCase() : text;
}
function plainText(q, a) {
  if (q.type === 'yesno') {
    const m = a.medical?.[q.id] || {}, word = { yes: 'Yes', no: 'No', unclear: 'Unclear' }[m.answer] || '';
    return m.raw && m.raw.toLowerCase() !== m.answer ? `${word} (typed: ${m.raw})` : word;
  }
  if (q.type === 'check') return a.declarations?.[q.id] ? 'Agreed' : 'Not ticked';
  if (q.type === 'multi') return (Array.isArray(a[q.id]) ? a[q.id] : []).join(', ');
  return String(a[q.id] ?? '');
}

// The answers grouped by the form's steps; the popup and the PDF both read this
export function sectionsOf(form, a) {
  return form.steps.map(s => {
    const qs = s.questions.filter(q => q.type !== 'info' && q.type !== 'file' && isShown(form, q, a));
    return { id: s.id, title: s.title,
      rows: qs.filter(q => q.type !== 'table').map(q => ({ id: q.id, type: q.type, label: q.label, value: answerText(q, a) })),
      tables: qs.filter(q => q.type === 'table').map(q => ({ id: q.id, label: q.label, columns: q.columns, rows: Array.isArray(a[q.id]) ? a[q.id] : [] })) };
  }).filter(s => s.rows.length || s.tables.length);
}

const isPdf = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
const isJpg = b => b[0] === 0xff && b[1] === 0xd8;
const isPng = b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

// In the browser a photo is redrawn: phones store it sideways with a note to turn it, which the PDF would ignore
async function upright(bytes) {
  if (typeof createImageBitmap === 'undefined') return bytes;
  const img = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' });
  const k = Math.min(1, 2200 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const blob = await new Promise(done => c.toBlob(done, 'image/jpeg', 0.9));
  if (!blob) throw new Error('The picture could not be read.');
  return new Uint8Array(await blob.arrayBuffer());
}

async function logoBytes() {
  const res = await fetch('/logo-form.png');
  const bytes = new Uint8Array(await res.arrayBuffer());
  return res.ok && isPng(bytes) ? bytes : null;   // a missing file comes back as the app's page
}

/**
 * d: { title, ref, received, source, name, position, stage, stageDate, sections,
 *      files: [{ label, name, bytes, problem }], notUploaded: [label], hr: null | { history: [{date, stage, by, reason}], notes, before: [text] } }
 * kit: pdf-lib and fonts, only passed in by tests. Returns { bytes, skipped: [file name], locked: [file name] }.
 */
export async function buildApplicationPdf(d, kit = null) {
  const { lib, fontkit, fonts } = kit || await (await import('./statement-pdf.js')).loadPdfKit();
  const pdf = await lib.PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const reg = await pdf.embedFont(lib.StandardFonts.Helvetica), bold = await pdf.embedFont(lib.StandardFonts.HelveticaBold);
  const other = await pdf.embedFont(fonts.regular, { subset: true }), otherB = await pdf.embedFont(fonts.bold, { subset: true });
  pdf.setTitle(`${d.ref} - ${d.name}`); pdf.setAuthor('Widebed PMS'); pdf.setCreator('Widebed PMS'); pdf.setProducer('Widebed PMS');

  const rgb = lib.rgb;
  const ink = rgb(0.07, 0.07, 0.07), grey = rgb(0.4, 0.4, 0.4), rule = rgb(0.74, 0.74, 0.74), shade = rgb(0.95, 0.95, 0.95), accent = rgb(0.77, 0.26, 0.17);
  const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ');
  const fontFor = (s, b) => { try { (b ? bold : reg).encodeText(s); return b ? bold : reg; } catch { return b ? otherB : other; } };
  const width = (s, size, b) => fontFor(s, b).widthOfTextAtSize(s, size);

  let page = pdf.addPage([W, H]), y = 44;   // y is measured from the top of the page
  const own = [page];                       // the pages this file writes (attachments are not numbered)
  const newPage = () => { page = pdf.addPage([W, H]); own.push(page); y = 48; };
  const ensure = h => { if (y + h > BOTTOM) { newPage(); return true; } return false; };
  const text = (s, x, top, size = 9, b = false, color = ink) => { const t = clean(s); if (t) page.drawText(t, { x, y: H - top, size, font: fontFor(t, b), color }); };
  const line = (x1, x2, top, color = rule, thickness = 0.6) => page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness, color });
  const rect = (x, top, w, h, opts) => page.drawRectangle({ x, y: H - top - h, width: w, height: h, ...opts });

  // Words wrapped to a width, keeping typed line breaks; one very long word is cut where it has to be
  const wrap = (s, w, size, b) => {
    const out = [];
    for (const part of String(s ?? '').split(/\r?\n/)) {
      let cur = '';
      for (const word of clean(part).split(/\s+/).filter(Boolean)) {
        const next = cur ? `${cur} ${word}` : word;
        if (width(next, size, b) <= w) { cur = next; continue; }
        if (cur) out.push(cur);
        cur = '';
        for (const ch of word) { if (cur && width(cur + ch, size, b) > w) { out.push(cur); cur = ''; } cur += ch; }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : ['-'];
  };

  const heading = (title, keep = 92) => {
    ensure(keep);
    y += 14;
    text(String(title).toUpperCase(), L, y, 8.5, true, accent);
    line(L, R, y + 5);
    y += 11;
  };
  const sub = label => { ensure(40); y += 8; wrap(label, FULL, 8.5, true).forEach(s => { text(s, L, y + 3, 8.5, true, grey); y += 11; }); };
  const paragraph = s => { wrap(s, FULL, 9).forEach(l => { ensure(12); y += 11; text(l, L, y, 9); }); y += 3; };

  // A table that carries on over pages and repeats its head. Returns where each row's last cell was drawn.
  const table = (columns, rows) => {
    const size = columns.length > 6 ? 7.5 : 8.5, lead = size + 2.5;
    const want = columns.map((c, i) => Math.min(34, Math.max(6, String(c).length, ...rows.map(r => String(r[i] ?? '').length))));
    const total = want.reduce((a, b) => a + b, 0), widths = want.map(k => FULL * k / total);
    const lay = (cells, b) => cells.map((s, i) => wrap(s, widths[i] - 8, size, b));
    const draw = (lines, from, count, head) => {
      const h = count * lead + 6;
      let x = L;
      lines.forEach((cell, i) => {
        rect(x, y, widths[i], h, { borderColor: rule, borderWidth: 0.6, ...(head ? { color: shade } : {}) });
        cell.slice(from, from + count).forEach((s, n) => text(s, x + 4, y + 3 + size + n * lead, size, head));
        x += widths[i];
      });
      y += h;
    };
    const head = lay(columns, true), headRows = Math.max(...head.map(c => c.length)), at = [];
    y += 4;
    ensure(headRows * lead + 6 + lead + 6);
    draw(head, 0, headRows, true);
    for (const r of rows) {
      const lines = lay(columns.map((c, i) => r[i] || '-'), false), n = Math.max(...lines.map(c => c.length));
      let from = 0;
      while (from < n) {
        let room = Math.floor((BOTTOM - y - 6) / lead);
        if (room < Math.min(n - from, 3)) { newPage(); draw(head, 0, headRows, true); room = Math.floor((BOTTOM - y - 6) / lead); }
        const count = Math.min(room, n - from);
        if (!from) at.push({ page, x: L + FULL - widths.at(-1) + 4, top: y + 3 + size, size });
        draw(lines, from, count, false);
        from += count;
      }
    }
    return at;
  };

  // Short answers three to a row; a long one takes the whole width
  const grid = rows => {
    const col = (FULL - 24) / 3;
    let group = [];
    const flush = () => {
      if (!group.length) return;
      const laid = group.map(r => ({ label: wrap(r.label, col, 7.5), value: wrap(r.value || '-', col, 9) }));
      const top = Math.max(...laid.map(c => c.label.length));
      const h = top * 9 + Math.max(...laid.map(c => c.value.length)) * 11 + 6;
      ensure(h);
      laid.forEach((c, i) => {
        const x = L + i * (col + 12);
        c.label.forEach((s, n) => text(s, x, y + 8 + n * 9, 7.5, false, grey));
        c.value.forEach((s, n) => text(s, x, y + top * 9 + 9 + n * 11, 9));
      });
      y += h;
      group = [];
    };
    for (const r of rows) {
      if (width(clean(r.value), 9) > col || /\n/.test(r.value) || width(clean(r.label), 7.5) > col * 2) {
        flush();
        const label = wrap(r.label, FULL, 7.5);
        ensure(label.length * 9 + 20);
        label.forEach(s => { text(s, L, y + 8, 7.5, false, grey); y += 9; });
        wrap(r.value || '-', FULL, 9).forEach(s => { ensure(11); text(s, L, y + 9, 9); y += 11; });
        y += 6;
        continue;
      }
      group.push(r);
      if (group.length === 3) flush();
    }
    flush();
  };

  // Yes / No and agreements: the question on the left, the answer on the right
  const asked = rows => rows.forEach(r => {
    const ans = wrap(r.value || '-', 150, 9, true), q = wrap(r.label, FULL - 164, 9);
    const h = Math.max(q.length, ans.length) * 11 + 7;
    ensure(h);
    q.forEach((s, n) => text(s, L, y + 11 + n * 11, 9));
    ans.forEach((s, n) => text(s, R - width(s, 9, true), y + 11 + n * 11, 9, true));
    y += h;
    line(L, R, y, shade);
  });

  // Head of page 1
  let logo = null;
  try { const png = await (d.logo !== undefined ? d.logo : logoBytes()); if (png) logo = await pdf.embedPng(png); } catch (e) { console.warn('Logo left out:', e); }
  if (logo) {
    const k = Math.min(52 / logo.height, 110 / logo.width), w = logo.width * k, h = logo.height * k;
    page.drawImage(logo, { x: R - w, y: H - 36 - h, width: w, height: h });
  }
  wrap(d.title || 'Employment application', FULL - 130, 16, true).forEach(s => { y += 18; text(s, L, y, 16, true); });
  y += 14;
  text([d.ref, d.received && `received ${d.received}`, d.source].filter(Boolean).join('  ·  '), L, y, 8.5, false, grey);
  y = Math.max(y + 10, 96);
  line(L, R, y, ink, 1.4);
  const stageW = Math.max(width(clean(d.stage), 9, true), width(clean(d.stageDate), 8)) + 18;
  rect(R - stageW, y + 10, stageW, 30, { borderColor: ink, borderWidth: 0.7 });
  text(d.stage, R - stageW + 9, y + 22, 9, true);
  text(d.stageDate, R - stageW + 9, y + 34, 8, false, grey);
  const top = y;
  wrap(d.name || d.ref, FULL - stageW - 16, 13, true).forEach(s => { y += 17; text(s, L, y, 13, true); });
  if (d.position) wrap(d.position, FULL - stageW - 16, 9).forEach(s => { y += 12; text(s, L, y, 9); });
  y = Math.max(y + 4, top + 44);

  for (const s of d.sections) {
    heading(s.title);
    const plain = s.rows.filter(r => r.type !== 'yesno' && r.type !== 'check');
    if (plain.length) grid(plain);
    asked(s.rows.filter(r => r.type === 'yesno' || r.type === 'check'));
    for (const t of s.tables) {
      if (s.tables.length > 1 || s.rows.length) sub(t.label);
      if (t.rows.length) table(t.columns.map(c => c.label), t.rows.map(r => t.columns.map(c => r[c.id])));
      else paragraph('Nothing given.');
    }
  }

  // Attached files: read each one first, so the list can say which pages it is on
  const attached = [];
  for (const f of d.files) {
    const a = { ...f, pages: null, image: null, problem: f.problem || '' };
    attached.push(a);
    if (a.problem || !f.bytes) { a.problem ||= 'The file could not be read.'; continue; }
    try {
      if (isPdf(f.bytes)) {
        const src = await lib.PDFDocument.load(f.bytes);
        a.pages = await pdf.copyPages(src, src.getPageIndices());
      } else if (isJpg(f.bytes) || isPng(f.bytes)) {
        const b = await upright(f.bytes);
        a.image = isPng(b) ? await pdf.embedPng(b) : await pdf.embedJpg(b);
      } else a.problem = 'This file type (for example Word) cannot be added to a PDF.';
    } catch (e) {
      a.locked = /encrypt/i.test(e?.message || '');   // no page for it (22 Dec 2026)
      a.problem = a.locked ? 'This PDF is password protected.' : 'The file could not be read. It may be damaged.';
    }
  }
  let rows = [];
  if (attached.length || d.notUploaded?.length) {
    heading('Attached files');
    if (attached.length) rows = table(['Type', 'File', 'In this PDF'], attached.map(f => [f.label, f.name, ' '.repeat(14)]));
    if (d.notUploaded?.length) paragraph(`Not uploaded by the applicant: ${d.notUploaded.join(', ')}`);
  }

  if (d.hr) {
    y += 14;
    ensure(80);
    y += 12;
    text('HR use only', L, y, 11, true);
    line(L, R, y + 6, ink, 0.8);
    y += 6;
    heading('Stage history');
    if (d.hr.history.length) table(['Date', 'Stage', 'By', 'Reason'], d.hr.history.map(h => [h.date, h.stage, h.by, h.reason]));
    else paragraph('No stage changes yet.');
    if (d.hr.notes.trim()) { heading('HR notes'); paragraph(d.hr.notes); }
    if (d.hr.before.length) { heading('Applied before'); d.hr.before.forEach(paragraph); }
  }

  // Where each attachment lands: after all the pages above, in order
  let next = own.length + 1;
  attached.forEach((f, i) => {
    const c = rows[i];
    if (f.locked) {
      if (c) c.page.drawText('Not included', { x: c.x, y: H - c.top, size: c.size, font: reg, color: ink });
      return;
    }
    const count = f.pages ? f.pages.length : 1;
    const where = count > 1 ? `Pages ${next} to ${next + count - 1}` : `Page ${next}`;
    if (c) c.page.drawText(f.problem ? `${where} (not added)` : where, { x: c.x, y: H - c.top, size: c.size, font: reg, color: ink });
    next += count;
  });
  own.forEach((p, i) => {
    page = p;
    const n = `Page ${i + 1} of ${own.length}`;
    text(wrap(`${d.ref}  ·  ${d.name}  ·  Confidential`, FULL - 80, 7.5)[0], L, H - 26, 7.5, false, grey);
    text(n, R - width(n, 7.5), H - 26, 7.5, false, grey);
  });

  const label = f => `${f.label}: ${f.name}`;
  for (const f of attached) {
    if (f.locked) continue;
    if (f.pages) { f.pages.forEach(p => pdf.addPage(p)); continue; }
    page = pdf.addPage([W, H]); y = 40;
    wrap(label(f), FULL, 10, true).forEach(s => { y += 13; text(s, L, y, 10, true); });
    y += 8;
    line(L, R, y);
    if (f.image) {
      const k = Math.min(1, FULL / f.image.width, (H - y - 56) / f.image.height), w = f.image.width * k, h = f.image.height * k;
      page.drawImage(f.image, { x: L + (FULL - w) / 2, y: H - y - 14 - h, width: w, height: h });
    } else {
      y += 24;
      text('This file is not included.', L, y, 11, true);
      y += 6;
      wrap(`${f.problem} Open it from the application in the PMS and print it separately.`, FULL, 9).forEach(s => { y += 13; text(s, L, y, 9); });
    }
  }

  return { bytes: await pdf.save(), skipped: attached.filter(f => f.problem && !f.locked).map(f => f.name), locked: attached.filter(f => f.locked).map(f => f.name) };
}
