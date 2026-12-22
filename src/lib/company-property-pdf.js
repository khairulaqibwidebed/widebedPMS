// The company property acknowledgement as a PDF, A4, laid out like HR's paper form (16 Dec 2026). Helvetica; anything it
// can't write (a name in Chinese characters, say) uses the app's Roboto.
import { loadPdfKit } from '@/lib/statement-pdf.js';
import { COMPANIES } from '@/lib/company-property.js';

const W = 595.28, H = 841.89, L = 48, R = W - 48, MIN_ROWS = 7;
const dmy = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const AGREE = 'I agree to keep the property in working condition, and to notify management should the property malfunction in any way, '
  + 'or should the property be lost or stolen. Further, I agree to return this property at the end of my employment. '
  + 'When I no longer need one or more of the items, I will return it immediately to my supervisor or HR Department.';

// The company logo as on the paper form (public/logo-form.png: the stacked logo with the tagline)
async function logoPng() {
  const res = await fetch('/logo-form.png');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!res.ok || bytes[0] === 0x3c) throw new Error('The logo file is missing.');   // a missing file comes back as the app's page
  return bytes;
}

export async function buildPropertyPdf(f) {
  const { lib, fontkit, fonts } = await loadPdfKit();
  const pdf = await lib.PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const reg = await pdf.embedFont(lib.StandardFonts.Helvetica), bold = await pdf.embedFont(lib.StandardFonts.HelveticaBold);
  const other = await pdf.embedFont(fonts.regular, { subset: true }), otherB = await pdf.embedFont(fonts.bold, { subset: true });
  const fontFor = (s, b) => { try { (b ? bold : reg).encodeText(s); return b ? bold : reg; } catch { return b ? otherB : other; } };
  pdf.setTitle(`Company property - ${f.name}`); pdf.setAuthor('Widebed PMS'); pdf.setCreator('Widebed PMS'); pdf.setProducer('Widebed PMS');
  let logo = null;
  try { logo = await pdf.embedPng(await logoPng()); } catch (e) { console.warn('Logo left out:', e); }

  const black = lib.rgb(0, 0, 0);
  let page = pdf.addPage([W, H]), y = 40;   // y is measured from the top of the page
  const width = (s, size, b) => fontFor(s, b).widthOfTextAtSize(s, size);
  const text = (s, x, top, size = 10, b = false) => page.drawText(s, { x, y: H - top, size, font: fontFor(s, b), color: black });
  const box = (x, top, w, h) => page.drawRectangle({ x, y: H - top - h, width: w, height: h, borderColor: black, borderWidth: 0.7 });
  const line = (x1, x2, top) => page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness: 0.7, color: black });
  // Words wrapped to a width; one long word (a serial number) is cut where it has to be
  const wrap = (s, w, size, b) => {
    const out = [];
    let cur = '';
    for (const word of String(s || '').split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word;
      if (width(next, size, b) <= w) { cur = next; continue; }
      if (cur) out.push(cur);
      cur = '';
      for (const ch of word) { if (width(cur + ch, size, b) > w) { out.push(cur); cur = ''; } cur += ch; }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  };
  // One table row: cells [{ s, w, b, centre }]
  const row = (cells, min = 22, size = 10) => {
    const all = cells.map(c => String(c.s || '').split('\n').flatMap(s => wrap(s, c.w - 10, size, c.b)));
    const h = Math.max(min, Math.max(...all.map(l => l.length)) * 12 + 9);
    let x = L;
    cells.forEach((c, i) => {
      box(x, y, c.w, h);
      all[i].forEach((s, n) => { if (s) text(s, c.centre ? x + (c.w - width(s, size, c.b)) / 2 : x + 5, y + 14 + n * 12, size, c.b); });
      x += c.w;
    });
    y += h;
  };
  const newPage = () => { page = pdf.addPage([W, H]); y = 48; };

  const co = COMPANIES[f.company] || COMPANIES.oneworld;
  if (logo) {
    const k = Math.min(96 / logo.height, 130 / logo.width), w = logo.width * k, h = logo.height * k;
    page.drawImage(logo, { x: R - w, y: H - 28 - h, width: w, height: h });
  }
  text(co.name, L, y + 62, 13, true);
  if (co.under) text(co.under, L, y + 77);
  y += 96;   // under the logo

  const full = R - L;
  [[['Name', f.name], ['Department', f.department]], [['NRIC', f.ic], ['Position', f.position]]].forEach(([[a, av], [b, bv]]) =>
    row([{ s: a, w: full * 0.14, b: true }, { s: av, w: full * 0.38 }, { s: b, w: full * 0.17, b: true }, { s: bv, w: full * 0.31 }], 30));
  y += 22;
  text('I hereby acknowledge that I have received the following Company Property.', L, y);
  y += 12;

  const widths = [0.065, 0.355, 0.30, 0.14, 0.14].map(k => full * k);
  const cells = (vals, b, centre) => vals.map((s, i) => ({ s, w: widths[i], b, centre: centre || i !== 1 && i !== 2 }));
  const head = () => row(cells(['No.', 'Name of Item', 'Serial/Identifying Number/\nIMEI 1 Number', 'Date of\nReceived', 'Date of\nReturned'], true, true), 36);
  head();
  const items = f.items || [];
  for (let i = 0; i < Math.max(MIN_ROWS, items.length); i++) {
    if (y > H - 90) { newPage(); head(); }
    const x = items[i];
    row(cells([x ? String(i + 1) : '', x?.name, x?.serial, x ? dmy(x.received) : '', x ? dmy(x.returned) : '']), 24);
  }

  // The agreement, the four signing boxes and the foot stay together
  if (y + 320 > H - 30) newPage();
  y += 24;
  // Justified, so both edges line up with the table (the last line stays as it is)
  wrap(AGREE, full, 10).forEach((s, i, all) => {
    const words = s.split(' ');
    if (i === all.length - 1 || words.length < 2) text(s, L, y);
    else {
      const gap = (full - words.reduce((n, word) => n + width(word, 10), 0)) / (words.length - 1);
      let x = L;
      words.forEach(word => { text(word, x, y); x += width(word, 10) + gap; });
    }
    y += 13;
  });
  y += 20;
  const bw = 135, bh = 88;
  ['Employee Signature:', 'Supervisor Signature:'].forEach(who => {
    [[L + 2, 'Date:'], [R - bw - 68, who]].forEach(([x, label]) => {
      box(x, y, bw, bh);
      line(x + 24, x + bw - 24, y + 62);
      text(label, x + (bw - width(label, 10)) / 2, y + 78);
    });
    y += bh + 30;
  });
  y = Math.max(y + 20, H - 80);
  text('DISTRIBUTION: Company Property/Asset', L, y);
  text('CC: HR Department', L, y + 30);
  return pdf.save();
}
