// Receipt templates (23 Dec 2026): writes a receipt's values onto an uploaded PDF, at the places dragged in
// Offline Payments > Settings > Receipt templates. No Firestore here, so it can be run and checked on its own.
//
// A placed field: { k, p, x, y, w, s, a, b }  k = which value, p = page (0 first), x / y / w in PDF points from the page's
// top-left corner as it is seen, s = text size, a = 'l' | 'c' | 'r', b = bold. The box is s * LINE high.

export const LINE = 1.4;
export const MIN_SIZE = 6;

// key: the name in the receipt's values (lib/receipt-pdf.js receiptValues)
export const FIELDS = [
  { group: 'Receipt', k: 'no', label: 'Receipt no.', sample: 'RC-0042', w: 80 },
  { group: 'Receipt', k: 'issued', label: 'Receipt date', sample: '24/12/2026', w: 80 },
  { group: 'Receipt', k: 'enteredOn', label: 'Entered on', sample: '23/12/2026 10:15:00 AM', w: 130 },
  { group: 'Receipt', k: 'user', label: 'Made by', sample: 'Staff name', w: 120 },
  { group: 'Payment', k: 'paymentDate', label: 'Payment date', sample: '23/12/2026', w: 80 },
  { group: 'Payment', k: 'mode', label: 'Payment method', sample: 'Bank transfer', w: 110 },
  { group: 'Payment', k: 'bankRef', label: 'Bank reference', sample: 'REF123456', w: 110 },
  { group: 'Payment', k: 'amount', label: 'Amount', sample: 'RM 5,000.00', w: 90 },
  { group: 'Payment', k: 'words', label: 'Amount in words', sample: 'Ringgit Malaysia Five Thousand only', w: 260 },
  { group: 'Payment', k: 'remark', label: 'Remark (purpose)', sample: 'Renovation deposit', w: 260 },
  { group: 'Payment', k: 'payCode', label: 'Payment code', sample: 'PC-001', w: 110 },
  { group: 'Payment', k: 'checkedBy', label: 'Checked by', sample: 'Staff name', w: 120 },
  { group: 'Payment', k: 'checkedOn', label: 'Checked on', sample: '24/12/2026', w: 80 },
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
  const std = { false: await pdf.embedFont(lib.StandardFonts.Helvetica), true: await pdf.embedFont(lib.StandardFonts.HelveticaBold) };
  const other = {};
  // Helvetica; anything it can't write (a name in Chinese characters, say) uses the app's Roboto
  const fontFor = async (s, bold) => {
    try { std[bold].encodeText(s); return std[bold]; } catch { return (other[bold] ||= await pdf.embedFont(bold ? fonts.bold : fonts.regular, { subset: true })); }
  };
  const pages = pdf.getPages();
  for (const f of fields || []) {
    const page = pages[f.p || 0];
    let s = String(values?.[f.k] ?? '').replace(/\s+/g, ' ').trim();
    if (!page || !s) continue;
    const font = await fontFor(s, !!f.b), box = page.getCropBox();
    let size = f.s;
    while (size > MIN_SIZE && font.widthOfTextAtSize(s, size) > f.w) size -= 0.5;
    if (font.widthOfTextAtSize(s, size) > f.w) {
      while (s && font.widthOfTextAtSize(s + '…', size) > f.w) s = s.slice(0, -1);
      s += '…';
    }
    const width = font.widthOfTextAtSize(s, size);
    const x = box.x + f.x + (f.a === 'r' ? f.w - width : f.a === 'c' ? (f.w - width) / 2 : 0);
    // The baseline sits where the browser puts it in a box s * LINE high, so the print matches the screen
    page.drawText(s, { x, y: box.y + box.height - (f.y + f.s * 1.05), size, font, color: lib.rgb(0, 0, 0) });
  }
  return pdf.save();
}
