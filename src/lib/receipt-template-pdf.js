// Receipt templates (23 Dec 2026): writes a receipt's values onto an uploaded PDF, at the places dragged in
// Offline Payments > Settings > Receipt templates. No Firestore here, so it can be run and checked on its own.
//
// A placed field: { k, p, x, y, w, s, a, b }  k = which value, p = page (0 first), x / y / w in PDF points from the page's
// top-left corner as it is seen, s = text size, a = 'l' | 'c' | 'r', b = bold. The box is s * LINE high.

export const LINE = 1.4;
// A field's font is f.f; none = Helvetica. "Calibri" is drawn with Carlito (public/fonts, free, same letter shapes and widths):
// Microsoft's own Calibri files may not be put on a website.
export const FONTS = [
  { v: '', label: 'Helvetica', css: 'Helvetica, Arial, sans-serif', std: ['Helvetica', 'HelveticaBold'] },
  { v: 'cal', label: 'Calibri', css: "'Carlito', Calibri, sans-serif", files: ['/fonts/Carlito-Regular.ttf', '/fonts/Carlito-Bold.ttf'] },
  { v: 'tim', label: 'Times', css: "'Times New Roman', Times, serif", std: ['TimesRoman', 'TimesRomanBold'] },
  { v: 'cou', label: 'Courier', css: "'Courier New', Courier, monospace", std: ['Courier', 'CourierBold'] }
];
export const MIN_SIZE = 6;
export const ROW = 16;   // points between the rows of a field that prints a list (the same for every column, so they line up)

// key: the name in the receipt's values (lib/receipt-pdf.js receiptValues)
export const FIELDS = [
  { group: 'Receipt', k: 'no', label: 'Receipt no.', sample: 'RC-0042', w: 80 },
  { group: 'Receipt', k: 'issued', label: 'Receipt date', sample: '24/12/2026', w: 80 },
  { group: 'Receipt', k: 'enteredOn', label: 'Entered on', sample: '23/12/2026 10:15:00 AM', w: 130 },
  { group: 'Receipt', k: 'user', label: 'Made by', sample: 'Staff name', w: 120 },
  { group: 'Charge lines', k: 'lineDesc', label: 'Charge descriptions', sample: 'Renovation First Billing\n*Partial\nAdmin fee\nSST 8% (Admin fee)', w: 220, multi: true },
  { group: 'Charge lines', k: 'lineCost', label: 'Renovation cost on its row', sample: 'RM 20,000.00', w: 80, multi: true, a: 'c' },
  { group: 'Charge lines', k: 'lineRate', label: 'Percentage / SST rate', sample: '\n\n\n8%', w: 40, multi: true, a: 'c' },
  { group: 'Charge lines', k: 'lineAmt', label: 'Charge amounts', sample: 'RM 1,200.00\n\nRM 1,000.00\nRM 80.00', w: 90, multi: true, a: 'r' },
  { group: 'Payment', k: 'paymentDate', label: 'Payment date', sample: '23/12/2026', w: 80 },
  { group: 'Payment', k: 'mode', label: 'Payment method', sample: 'Bank transfer', w: 110 },
  { group: 'Payment', k: 'bankRef', label: 'Bank reference', sample: 'REF123456', w: 110 },
  { group: 'Payment', k: 'amount', label: 'Amount', sample: 'RM 5,000.00', w: 90 },
  { group: 'Payment', k: 'reno', label: 'Renovation ID', sample: 'RN-0001', w: 70 },
  { group: 'Payment', k: 'words', label: 'Amount in words', sample: 'Ringgit Malaysia Five Thousand only', w: 260 },
  { group: 'Payment', k: 'remark', label: 'Remark (purpose)', sample: 'Renovation deposit', w: 260 },
  { group: 'Payment', k: 'payCode', label: 'Payment code', sample: 'PC-001', w: 110 },
  { group: 'Payment', k: 'checkedBy', label: 'Checked by', sample: 'Staff name', w: 120 },
  { group: 'Payment', k: 'checkedOn', label: 'Checked on', sample: '24/12/2026', w: 80 },
  { group: 'SST (blank when there is none)', k: 'net', label: 'Amount before SST', sample: 'RM 4,920.00', w: 90 },
  { group: 'SST (blank when there is none)', k: 'sstLabel', label: 'SST line text', sample: 'SST 8% (Admin Fee)', w: 130 },
  { group: 'SST (blank when there is none)', k: 'sstRate', label: 'SST rate', sample: '8%', w: 40 },
  { group: 'SST (blank when there is none)', k: 'sstAmount', label: 'SST amount', sample: 'RM 80.00', w: 90 },
  { group: 'Owner', k: 'guest', label: 'Owner name', sample: 'Sample Name', w: 170 },
  { group: 'Owner', k: 'email', label: 'Owner email', sample: 'owner@example.com', w: 170 },
  { group: 'Owner', k: 'phone', label: 'Owner phone', sample: '+60 12-000 0000', w: 110 },
  { group: 'Owner', k: 'joint', label: 'Joint owners', sample: 'Second Name', w: 170 },
  { group: 'Owner', k: 'room', label: 'Property and unit', sample: 'Sample Property A-12-03', w: 170 },
  { group: 'Owner', k: 'property', label: 'Property', sample: 'Sample Property', w: 150 },
  { group: 'Owner', k: 'unit', label: 'Unit', sample: 'A-12-03', w: 90 },
  { group: 'Owner', k: 'folio', label: 'Booking no. (blank for owners)', sample: 'BK-0001', w: 120 }
];
// The fields of the built-in receipt (lib/receipt-pdf.js buildReceiptPdf), both copies, as a start for changing the default.
// top = where each copy begins; the second number of a row = its text's baseline below that.
export function standardFields() {
  const rows = [['room', 102, 140, 165], ['no', 102, 410, 145], ['guest', 120, 140, 165], ['folio', 120, 410, 145],
    ['paymentDate', 138, 140, 165], ['enteredOn', 138, 410, 145], ['mode', 156, 140, 165], ['amount', 156, 410, 145],
    ['remark', 174, 140, 415], ['user', 207, 140, 150]];
  return [40, 841.89 / 2 + 30].flatMap(top => rows.map(([k, dy, x, w]) =>
    ({ k, p: 0, x, y: Math.round((top + dy - 8.5 * 1.05) * 10) / 10, w, s: 8.5, a: 'l', b: false })));
}
export const sampleValues = () => Object.fromEntries(FIELDS.map(f => [f.k, f.sample]));

// kit = loadPdfKit() (lib/statement-pdf.js). Text too long for its box gets smaller, then ends with "…".
export async function drawOnTemplate(kit, bytes, fields, values) {
  const { lib, fontkit, fonts } = kit;
  const pdf = await lib.PDFDocument.load(bytes);
  pdf.registerFontkit(fontkit);
  const made = {}, other = {};
  const load = async (name, bold) => {
    const spec = FONTS.find(x => x.v === name) || FONTS[0];
    if (spec.std) return pdf.embedFont(lib.StandardFonts[spec.std[+bold]]);
    const res = await fetch(spec.files[+bold]);
    if (!res.ok) throw new Error(`The ${spec.label} font could not be loaded.`);
    // Whole font, not a subset: pdf-lib drops letters from a trimmed Carlito (seen 24 Dec 2026)
    // No joined letters: its "ti" pair leaves a gap in the PDF
    return pdf.embedFont(await res.arrayBuffer(), { features: { liga: false, clig: false, dlig: false } });
  };
  // The field's font; anything it can't write (a name in Chinese characters, say) uses the app's Roboto
  const fontFor = async (s, bold, name) => {
    const font = (made[`${name}${bold}`] ||= await load(name, bold)), set = new Set(font.getCharacterSet());
    if ([...s].every(c => set.has(c.codePointAt(0)))) return font;
    return (other[bold] ||= await pdf.embedFont(bold ? fonts.bold : fonts.regular, { subset: true }));
  };
  const pages = pdf.getPages();
  for (const f of fields || []) {
    const page = pages[f.p || 0];
    const raw = String(values?.[f.k] ?? '');
    const rows = FIELDS.find(x => x.k === f.k)?.multi ? raw.split('\n') : [raw];
    for (let [row, s] of rows.entries()) {
    s = s.replace(/\s+/g, ' ').trim();
    if (!page || !s) continue;
    const font = await fontFor(s, !!f.b, f.f || ''), box = page.getCropBox();
    let size = f.s;
    while (size > MIN_SIZE && font.widthOfTextAtSize(s, size) > f.w) size -= 0.5;
    if (font.widthOfTextAtSize(s, size) > f.w) {
      while (s && font.widthOfTextAtSize(s + '…', size) > f.w) s = s.slice(0, -1);
      s += '…';
    }
    const width = font.widthOfTextAtSize(s, size);
    const x = box.x + f.x + (f.a === 'r' ? f.w - width : f.a === 'c' ? (f.w - width) / 2 : 0);
    // The baseline sits where the browser puts it in a box s * LINE high, so the print matches the screen
    page.drawText(s, { x, y: box.y + box.height - (f.y + row * ROW + f.s * 1.05), size, font, color: lib.rgb(0, 0, 0) });
    }
  }
  return pdf.save();
}
