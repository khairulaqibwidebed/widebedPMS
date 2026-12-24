// Owner payments with several charges (24 Dec 2026, Khairul). A template carries its own "Payment for" list
// (payFor [{ name, sst }]), SST rate and most charges per receipt. SST is optional and is added ON TOP of the charges,
// worked out on the lines whose "Add SST" box is ticked. The payment keeps items [{ for, amount, note, sst }],
// sst, sstRate and amount = charges + sst. No Firestore here.
export const DEFAULT_RATE = 8, DEFAULT_MAX = 5, MAX_CHARGES = 8;
export const newCharge = () => ({ for: '', amount: '', note: '', by: 'amt', pct: '', sst: false });

const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const money = v => 'RM ' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The settings a form uses, from the chosen template (or the saved default, or none)
export function chargeSetup(tpl, storedRate) {
  const options = (tpl?.payFor || []).filter(o => o.name);
  return { options, rate: options.length ? Number(tpl.sstRate) || 0 : Number(storedRate) || DEFAULT_RATE, max: tpl?.maxLines || MAX_CHARGES };
}

// Renovation items (24 Dec 2026) may be a percentage of the renovation cost and count towards it
export const carriesReno = (item, options) => { const o = options.find(x => x.name === item.for); return o ? !!o.reno : !!item.reno; };

// Only an item marked SST in the template's list can take SST; one no longer in the list keeps what it was saved with
export const canSst = (item, options) => { const o = options.find(x => x.name === item.for); return o ? !!o.sst : !!item.sst; };

// item.sst is the "Add SST" tick on that charge
export function chargeTotals(items, setup, cost = 0) {
  const lines = items.map(x => {
    const reno = carriesReno(x, setup.options), pct = reno && x.by === 'pct' ? Number(x.pct) || 0 : 0;
    return { for: String(x.for || '').trim(), amount: reno && x.by === 'pct' ? r2(r2(cost) * pct / 100) : r2(x.amount), note: String(x.note || '').trim(),
      sst: !!x.sst && canSst(x, setup.options), reno, pct };
  });
  const reno = r2(lines.filter(x => x.reno).reduce((t, x) => t + x.amount, 0));
  const needCost = lines.some(x => x.reno) && !(r2(cost) > 0);
  const noPct = items.some((x, i) => lines[i].reno && x.by === 'pct' && !(lines[i].pct > 0));
  const charges = r2(lines.reduce((t, x) => t + x.amount, 0));
  const base = r2(lines.filter(x => x.sst).reduce((t, x) => t + x.amount, 0));
  const sst = r2(base * setup.rate / 100);
  const error = lines.some(x => !x.for) ? 'Choose what each charge is for.' : needCost ? 'Choose or add the renovation and enter its cost.' : noPct ? 'Enter the percentage of each renovation charge.' : lines.some(x => !(x.amount > 0)) ? 'Enter the amount of each charge.'
    : lines.length > setup.max ? `This template fits ${setup.max} charges.` : '';
  return { items: lines, charges, reno, base, sst, rate: setup.rate, total: r2(charges + sst), error,
    purpose: lines.map(x => (x.note ? `${x.for} (${x.note})` : x.for)).join(', ').slice(0, 1000) };
}

// The three columns a receipt template prints, one text per column with a line per row (a note takes a row of its own).
// A payment without items (an older one) is one line: its purpose.
export function chargeColumns(p) {
  const sst = r2(p.sst), items = p.items?.length ? p.items : [{ for: p.purpose || '', amount: r2(p.amount) - sst }];
  const rows = [];
  items.forEach(x => {
    rows.push([x.for, x.pct ? `${x.pct}%` : '', money(x.amount), x.pct ? money(p.renoCost) : '']);
    if (x.note) rows.push([x.note, '', '', '']);
  });
  if (sst > 0) {
    const rate = p.sstRate || DEFAULT_RATE, on = [...new Set(items.filter(x => x.sst).map(x => x.for))].join(', ');
    rows.push([`SST ${rate}%${on ? ` (${on})` : ''}`, `${rate}%`, money(sst), '']);
  }
  const col = i => rows.map(r => String(r[i]).replace(/\s+/g, ' ')).join('\n');
  return { lineDesc: col(0), lineRate: col(1), lineAmt: col(2), lineCost: col(3) };
}
