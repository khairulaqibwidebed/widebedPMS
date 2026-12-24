// lib/qc-inspection-pdf.js — QC Site Inspection (Staff Center > QC Site Inspection): the checklist and the PDF it makes.
// Same layout as the paper form (WIDEBED SDN BHD · HR Department · QC Site Inspection Form, Dec 2026).
// The page saves the PDF to Google Drive (kind 'qc-inspections') and lists it under History (lib/qc-inspections.js).
// Photo evidence (14 Dec 2026): after the form, a 2-column table: photo on the left, its description / remarks on the right.

export const QC_SECTIONS = [
  { id: 'A', title: 'A. CLEANLINESS & HYGIENE', items: [
    'Work areas, floors, walls and windows are clean.',
    'Toilet, pantry and shared areas are clean and hygienic.',
    'Bins are emptied and waste is properly managed.',
    'Cleaning tools and supplies are stored properly.'] },
  { id: 'B', title: 'B. EMPLOYEE APPEARANCE & DISCIPLINE', items: [
    'Employees are wearing the required uniform / appropriate attire.',
    'Uniforms and personal grooming are neat and presentable.',
    'Employees are present and following their assigned working hours.',
    'Employees follow clock-in / clock-out and workplace rules.',
    'Employees demonstrate professional and respectful behaviour.'] },
  { id: 'C', title: 'C. WORKPLACE ARRANGEMENT & EQUIPMENT', items: [
    'Workstations, furniture and equipment are arranged neatly.',
    'Items and documents are kept in their designated places.',
    'Walkways and emergency exits are clear and accessible.',
    'Company equipment and assets are handled appropriately.'] },
  { id: 'D', title: 'D. SAFETY, MAINTENANCE & OPERATIONS', items: [
    'No visible safety hazards, damage, leaks or electrical concerns.',
    'Fire safety equipment is accessible (where applicable).',
    'Operational duties are being carried out according to instructions / SOP.',
    'Guest / customer issues and maintenance defects are reported to the PIC.',
    'Previous inspection issues have been followed up.'] },
  { id: 'E', title: 'E. OVERALL WORKPLACE & TEAM', items: [
    'Workplace environment is orderly and suitable for daily operations.',
    'Employees communicate and cooperate appropriately.',
    'Person in charge is monitoring the workplace and staff matters.'] }
];

// scores: { 'A0': 5, 'A1': 'NA', ... } → totals. N/A and blank items are left out of the maximum.
export function qcTotals(scores) {
  let total = 0, applicable = 0;
  for (const s of QC_SECTIONS) s.items.forEach((_, i) => {
    const v = scores[s.id + i];
    if (v === '' || v === undefined || v === 'NA') return;
    total += Number(v); applicable++;
  });
  const max = applicable * 5;
  const pct = max ? Math.round(total / max * 1000) / 10 : null;
  return { total, applicable, max, pct };
}

export async function buildQcPdf(f) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');   // loaded only when a PDF is made
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ital = await doc.embedFont(StandardFonts.HelveticaOblique);
  const W = 595.28, H = 841.89, M = 42, CW = W - 2 * M;
  const ink = rgb(0.1, 0.11, 0.14), grey = rgb(0.42, 0.45, 0.5), line = rgb(0.6, 0.62, 0.66);
  const band = rgb(0.16, 0.17, 0.2), head = rgb(0.93, 0.94, 0.95);

  // Standard PDF fonts only know Latin-1 (+ a few quotes/dashes): anything else prints as '?'.
  const OK = '–—‘’“”•…€';
  const safe = t => String(t ?? '').replace(/[^\n\x20-\xFF]/g, c => OK.includes(c) ? c : '?');
  const wrap = (text, font, size, width) => {
    const out = [];
    for (const para of safe(text).split('\n')) {
      let lineTxt = '';
      for (const word of para.split(/\s+/)) {
        const tryTxt = lineTxt ? lineTxt + ' ' + word : word;
        if (font.widthOfTextAtSize(tryTxt, size) <= width) { lineTxt = tryTxt; continue; }
        if (lineTxt) out.push(lineTxt);
        lineTxt = word;
        while (font.widthOfTextAtSize(lineTxt, size) > width) {   // one very long word
          let n = lineTxt.length; while (n > 1 && font.widthOfTextAtSize(lineTxt.slice(0, n), size) > width) n--;
          out.push(lineTxt.slice(0, n)); lineTxt = lineTxt.slice(n);
        }
      }
      out.push(lineTxt);
    }
    return out;
  };

  let page, y, pageNo = 0;
  const footer = () => {
    const t = 'WIDEBED SDN BHD | CONFIDENTIAL – INTERNAL HR DOCUMENT';
    page.drawText(t, { x: (W - reg.widthOfTextAtSize(t, 8)) / 2, y: 26, size: 8, font: reg, color: grey });
    const p = 'Page ' + pageNo;
    page.drawText(p, { x: W - M - reg.widthOfTextAtSize(p, 8), y: 26, size: 8, font: reg, color: grey });
  };
  // continued: true = 'CONTINUED' title, or a title of its own (the photo pages)
  const newPage = (continued) => {
    if (page) footer();
    page = doc.addPage([W, H]); pageNo++; y = H - M;
    if (continued) { center(typeof continued === 'string' ? continued : 'QC SITE INSPECTION FORM – CONTINUED', bold, 12); y -= 10; }
  };
  const need = h => { if (y - h < 54) newPage(true); };
  const text = (t, x, size = 9, font = reg, color = ink) => page.drawText(safe(t), { x, y, size, font, color });
  const center = (t, font, size, color = ink) => { page.drawText(safe(t), { x: (W - font.widthOfTextAtSize(safe(t), size)) / 2, y, size, font, color }); y -= size + 4; };
  const sectionBand = title => {
    need(24 + 60);
    page.drawRectangle({ x: M, y: y - 16, width: CW, height: 20, color: band });
    y -= 11; text(title, M + 8, 10, bold, rgb(1, 1, 1)); y -= 17;
  };
  const rule = (x, w) => page.drawLine({ start: { x, y: y - 2 }, end: { x: x + w, y: y - 2 }, thickness: 0.6, color: line });

  // ---- Page 1 header ----
  newPage(false);
  y -= 6;
  center('WIDEBED SDN BHD', bold, 16);
  center('HR DEPARTMENT | INTERNAL USE', reg, 8, grey);
  y -= 2;
  center('QC SITE INSPECTION FORM', bold, 15);
  center('Twice-Monthly Property & Workplace Inspection', ital, 9, grey);
  y -= 10;

  // ---- Details block (two columns) ----
  const info = [
    ['Property:', f.property, 'Inspection Date:', f.dateText],
    ['Inspected By:', f.inspectedBy, 'Property PIC:', f.pic],
    ['Visit:', f.visit, 'Time:', f.timeText]
  ];
  const half = CW / 2;
  for (const [l1, v1, l2, v2] of info) {
    text(l1, M, 9.5, bold); text(v1 || '', M + 84, 9.5); rule(M + 82, half - 96);
    text(l2, M + half, 9.5, bold); text(v2 || '', M + half + 92, 9.5); rule(M + half + 90, half - 90);
    y -= 19;
  }
  y -= 4;
  for (const l of wrap('SCORING GUIDE: 5 = Very Good | 4 = Good / Minor Issue | 3 = Fair / Improvement needed | 2 = Poor / Several Issues | 1 = Serious Issue | 0 = Unsatisfactory / Requirement not met.', reg, 8.5, CW))
    center(l, reg, 8.5);
  y -= 2;
  for (const l of wrap('N/A items are excluded from the maximum score calculation.', ital, 8, CW)) center(l, ital, 8, grey);
  y -= 8;

  // ---- Sections A–E ----
  const cItem = CW * 0.56, cScore = 62, cRem = CW - cItem - cScore;
  const xScore = M + cItem, xRem = xScore + cScore;
  const cell = (x, top, w, h, fill) => page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: line, borderWidth: 0.6, color: fill });
  for (const s of QC_SECTIONS) {
    sectionBand(s.title);
    // header row (drawn again at the top of a new page when the table carries over)
    const tableHead = top => {
      cell(M, top, cItem, 18, head); cell(xScore, top, cScore, 18, head); cell(xRem, top, cRem, 18, head);
      y = top - 12; text('INSPECTION ITEM', M + 6, 8, bold); text('SCORE (0–5)', xScore + 6, 8, bold); text('REMARKS / ACTION', xRem + 6, 8, bold);
      return top - 18;
    };
    let top = tableHead(y + 4);
    s.items.forEach((item, i) => {
      const itemL = wrap(item, reg, 8.8, cItem - 12);
      const remL = wrap(f.remarks[s.id + i] || '', reg, 8.3, cRem - 12);
      const h = Math.max(itemL.length, remL.length, 1) * 11 + 8;
      if (top - h < 54) { y = top; newPage(true); top = tableHead(y); }
      cell(M, top, cItem, h); cell(xScore, top, cScore, h); cell(xRem, top, cRem, h);
      y = top - 13;
      itemL.forEach((l, k) => page.drawText(l, { x: M + 6, y: y - k * 11, size: 8.8, font: reg, color: ink }));
      remL.forEach((l, k) => page.drawText(l, { x: xRem + 6, y: y - k * 11, size: 8.3, font: reg, color: ink }));
      const v = f.scores[s.id + i];
      const sc = v === 'NA' ? 'N/A' : (v === '' || v === undefined ? '    / 5' : v + ' / 5');
      page.drawText(sc, { x: xScore + (cScore - bold.widthOfTextAtSize(sc, 9.5)) / 2, y, size: 9.5, font: bold, color: ink });
      top -= h;
    });
    y = top - 14;
  }

  // ---- Overall score summary ----
  const t = qcTotals(f.scores);
  sectionBand('OVERALL SCORE SUMMARY');
  need(110);
  const sumRow = (label, val, strong) => {
    if (strong) page.drawRectangle({ x: M, y: y - 6, width: CW, height: 20, color: head });
    text(label, M + 6, 10, bold); text(val, M + CW * 0.55, 10, strong ? bold : reg); y -= 22;
  };
  y -= 4;
  sumRow('Total score obtained', String(t.total));
  sumRow('Number of applicable items × 5', `${t.applicable} × 5 = ${t.max}`);
  sumRow('FINAL SCORE (%)', t.pct === null ? '–' : `${t.pct} / 100`, true);
  const cm = wrap(f.overall || '', reg, 9.5, CW * 0.45);
  text('Overall rating / comments', M + 6, 10, bold);
  cm.forEach((l, k) => { page.drawText(l, { x: M + CW * 0.55, y: y - k * 12, size: 9.5, font: reg, color: ink }); });
  y -= Math.max(1, cm.length) * 12 + 6;
  for (const l of wrap('Calculation: Final Score (%) = Total Score Obtained ÷ (Number of Applicable Items × 5) × 100.', reg, 8, CW)) { text(l, M + 6, 8, reg, grey); y -= 11; }
  y -= 10;

  // ---- Notes & follow-up ----
  sectionBand('INSPECTION NOTES & FOLLOW-UP');
  for (const [label, val] of [['Positive observations:', f.positive], ['Issues / incidents identified:', f.issues],
                              ['Action required / person in charge:', f.action], ['Target date / follow-up:', f.followUp]]) {
    const ls = wrap(val || '–', reg, 9.5, CW - 12);
    need(18 + ls.length * 12 + 10);
    text(label, M + 6, 9.5, bold); y -= 14;
    for (const l of ls) { need(14); text(l, M + 12, 9.5); y -= 12; }
    y -= 10;
  }

  // ---- Acknowledgement ----
  need(150);
  y -= 4;
  sectionBand('ACKNOWLEDGEMENT');
  y -= 2;
  text('The signatures below confirm that the inspection was conducted and the findings were communicated.', M, 9); y -= 22;
  text('INSPECTED BY – HR', M, 9.5, bold); text('ACKNOWLEDGED BY – EMPLOYEE ON DUTY', M + half, 9.5, bold); y -= 24;
  for (const [l, a, b] of [['Name:', f.hrName, f.empName], ['Signature:', '', ''], ['Date:', f.hrDate, f.empDate]]) {
    text(l, M, 9.5); text(a || '', M + 58, 9.5); rule(M + 56, half - 80);
    text(l, M + half, 9.5); text(b || '', M + half + 58, 9.5); rule(M + half + 56, half - 70);
    y -= 26;
  }
  text('Note: Acknowledgement does not necessarily mean agreement with every finding.', M, 8, ital, grey);

  // ---- Photo evidence (optional, from page 4): photo on the left, its description / remarks on the right ----
  // f.photos = [{ bytes: Uint8Array (JPEG or PNG), type: 'image/jpeg' | 'image/png', remark }]
  const photos = (f.photos || []).filter(ph => ph && ph.bytes);
  if (photos.length) {
    const PHOTO_TITLE = 'QC SITE INSPECTION FORM – PHOTO EVIDENCE';
    newPage(PHOTO_TITLE);
    center(`${f.property || ''}${f.dateText ? '  ·  ' + f.dateText : ''}  ·  ${photos.length} photo${photos.length > 1 ? 's' : ''}`, reg, 9, grey);
    y -= 6;
    const cImg = CW * 0.5, cTxt = CW - cImg, xTxt = M + cImg, boxW = cImg - 16, boxH = 190;
    const photoHead = top => {
      cell(M, top, cImg, 18, head); cell(xTxt, top, cTxt, 18, head);
      y = top - 12; text('PHOTO', M + 6, 8, bold); text('DESCRIPTION / REMARKS', xTxt + 6, 8, bold);
      return top - 18;
    };
    let top = photoHead(y);
    for (const [n, ph] of photos.entries()) {
      const img = /png/i.test(ph.type || '') ? await doc.embedPng(ph.bytes) : await doc.embedJpg(ph.bytes);
      const k = Math.min(boxW / img.width, boxH / img.height, 1);
      const iw = img.width * k, ih = img.height * k;
      const lines = wrap(ph.remark || '–', reg, 9.5, cTxt - 14);
      const h = Math.max(ih + 34, lines.length * 12.5 + 34);
      if (top - h < 54) { newPage(PHOTO_TITLE); top = photoHead(y); }
      cell(M, top, cImg, h); cell(xTxt, top, cTxt, h);
      page.drawText(`Photo ${n + 1}`, { x: M + 8, y: top - 13, size: 8, font: bold, color: grey });
      page.drawImage(img, { x: M + (cImg - iw) / 2, y: top - 24 - ih, width: iw, height: ih });
      lines.forEach((l, j) => page.drawText(l, { x: xTxt + 7, y: top - 16 - j * 12.5, size: 9.5, font: reg, color: ink }));
      top -= h;
    }
    y = top;
  }
  footer();
  return doc.save();
}
