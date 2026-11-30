// Inventory > Bulk upload reader (lib/inventory-upload.js): our template, and a quotation laid out like the Skyline one
// (letterhead, heading row further down, "1) Beddings" sections, sizes on their own rows, a COST column with no heading).
import { describe, it, expect } from 'vitest';
import { findTable, guessMap, mapProblems, extractRows, letterOf } from '../inventory-upload.js';

const stores = [{ id: 'hq', name: 'HQ store' }];

const quotation = [
  ['', '', '', '', '', 'Some Company Sdn Bhd'],
  ['QUOTATION'],
  ['Project name:', '', 'Skyline Embassy'],
  [],
  ['1) Beddings'],
  ['No', 'Description', '', '', 'Unit Price RM', 'Qty', '', 'Total RM', '', 'Margin'],
  ['', 'Bedding, Linen & Soft Touches', '', 'COST'],
  [1, 'Bedsheet'],
  ['', '- Super Single', '', 45, 63, 0, '', 0, '', 0],
  ['', '- King', '', 59, 82.6, 4, '', 330.4, '', 94.4],
  [2, 'Pillow cases', '', 10, 15, 16, '', 240, '', 80],
  ['Subtotal     MYR', '', '', '', '', '', '', 570.4],
  [],
  ['2)  Electrical Appliances'],
  ['No', 'Description', '', '', 'Unit Price RM', 'Qty', '', 'Total RM'],
  [1, 'Hair Dryer', '', 80, 78, 1, '', 78],
  ['ORDER CONFIRMATION'],
  [1, 'Beddings', '', '', '', '', '', 570.4]
];

describe('inventory upload reader', () => {
  it('finds the heading row under a letterhead, the unnamed COST column and the first section', () => {
    const t = findTable(quotation);
    expect(t.headerRow).toBe(5);
    expect(t.firstSection).toBe('Beddings');
    expect(t.columns.find(c => c.letter === 'D').label).toBe('COST');
    expect(t.sections).toEqual(['Beddings', 'Electrical Appliances']);
  });

  it('matches Description to Name, COST to the price and Qty to the stock; Unit Price RM is not taken as Counted by', () => {
    const t = findTable(quotation);
    const { map } = guessMap(t.columns, stores);
    expect(map.name).toBe('h:description');
    expect(map.cost).toBe('h:cost');
    expect(map['stock:hq']).toBe('h:qty');
    expect(map.unit).toBe('');
    expect(mapProblems(map)).toEqual([]);
  });

  it('joins sizes to their item, uses sections as categories and stops at the summary', () => {
    const t = findTable(quotation);
    const { map } = guessMap(t.columns, stores);
    const rows = extractRows([{ name: 'Q', aoa: quotation, table: t }], map, { catSource: 'section', stores });
    expect(rows.map(r => r.name)).toEqual(['Bedsheet - Super Single', 'Bedsheet - King', 'Pillow cases', 'Hair Dryer']);
    expect(rows.map(r => r.category)).toEqual(['Beddings', 'Beddings', 'Beddings', 'Electrical Appliances']);
    expect(rows[1].cost).toBe(59);
    expect(rows[1].stock.hq).toBe(4);
  });

  it('reads our own template exactly', () => {
    const aoa = [['Code', 'Name', 'Category', 'Counted by', 'Low stock below', 'Borrowable (Y/N)', 'Price we pay (RM)', 'HQ store'],
      ['', 'Bath towel', 'Linen', 'piece', 40, 'N', 18.5, 120]];
    const t = findTable(aoa);
    const { map, sure } = guessMap(t.columns, stores);
    expect(Object.values(sure).every(s => s === 'matched')).toBe(true);
    const [r] = extractRows([{ name: 'Items', aoa, table: t }], map, { catSource: 'column', stores });
    expect(r).toMatchObject({ name: 'Bath towel', category: 'Linen', unit: 'piece', min: 40, cost: 18.5, stock: { hq: 120 } });
  });

  it('flags a column matched to two fields', () => {
    expect(mapProblems({ name: 'h:description', cost: 'h:qty', 'stock:hq': 'h:qty' })[0].keys).toEqual(['cost', 'stock:hq']);
    expect(letterOf(0)).toBe('A');
    expect(letterOf(27)).toBe('AB');
  });
});
