import { describe, it, expect } from 'vitest';
import { chargeSetup, chargeTotals, chargeColumns } from '../owner-charges.js';

const tpl = { payFor: [{ name: 'Renovation', sst: false }, { name: 'Admin fee', sst: true }], sstRate: 8, maxLines: 3 };
const items = [{ for: 'Renovation', amount: '1200', note: 'Partial' }, { for: 'Admin fee', amount: '1000', note: '', sst: true }];

describe('owner charges', () => {
  it('adds SST of the ticked lines on top', () => {
    const c = chargeTotals(items, chargeSetup(tpl));
    expect([c.charges, c.sst, c.total, c.error]).toEqual([2200, 80, 2280, '']);
  });
  it('has no SST when not ticked', () => {
    expect(chargeTotals(items.map(x => ({ ...x, sst: false })), chargeSetup(tpl)).total).toBe(2200);
  });
  it('refuses more charges than the template fits, and empty ones', () => {
    expect(chargeTotals([...items, ...items], chargeSetup(tpl)).error).toContain('3');
    expect(chargeTotals([{ for: '', amount: 5 }], chargeSetup(tpl)).error).toContain('what each');
  });
  it('prints one row per charge and note, with SST last', () => {
    const c = chargeTotals(items, chargeSetup(tpl));
    const col = chargeColumns({ items: c.items, sst: c.sst, sstRate: c.rate, amount: c.total });
    expect(col.lineDesc).toBe('Renovation\nPartial\nAdmin fee\nSST 8% (Admin fee)');
    expect(col.lineAmt).toBe('RM 1,200.00\n\nRM 1,000.00\nRM 80.00');
    expect(col.lineRate).toBe('\n\n\n8%');
  });
  it('bills a percentage of the renovation cost and prints the cost and percentage', () => {
    const setup = chargeSetup({ payFor: [{ name: 'Second Billing', reno: true, pct: 30 }, { name: 'Admin fee', sst: true }], sstRate: 8 });
    const list = [{ for: 'Second Billing', by: 'pct', pct: '30', amount: '' }, { for: 'Admin fee', amount: '1000', sst: true }];
    const c = chargeTotals(list, setup, '20000');
    expect([c.reno, c.total, c.error]).toEqual([6000, 7080, '']);
    const col = chargeColumns({ items: c.items, sst: c.sst, sstRate: c.rate, renoCost: 20000 });
    expect(col.lineCost).toBe('RM 20,000.00\n\n');
    expect(col.lineRate).toBe('30%\n\n8%');
    expect(chargeTotals(list, setup, '').error).toContain('renovation');
  });
});
