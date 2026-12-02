// Special Conditions that print by themselves under Schedule B (2 Dec 2026).
import { describe, it, expect } from 'vitest';
import { isListField, listItems, findListSlot } from '../auto-list.js';

const line = (y, ...cells) => ({ y, cells: cells.map(([x, str]) => ({ x, w: str.length * 5, size: 10, str })) });
// Schedule B as PDF.js reads it: number and words in separate pieces, 11.5 pt lines, 8 pt between points.
const scheduleB = [{ w: 595, h: 842, lines: [
  line(780, [255, 'SCHEDULE B']),
  line(755, [232, 'SPECIAL CONDITIONS']),
  line(715, [72, '1.'], [90, 'Air-conditioning units are to be serviced and maintained at least once every six']),
  line(703.5, [90, '(6) months at the expense of the Tenant by a reliable contractor.']),
  line(684, [72, '2.'], [90, 'All appliances, furniture, fixtures and fittings, if found in non-functional and non-']),
  line(672.5, [90, 'usable condition, landlord must be notified within 7days.']),
  line(653, [72, '3.'], [90, 'No Pet allowed.'])
] }];

describe('special conditions list', () => {
  it('picks fields named "Special Condition …", unless ticked or unticked by hand', () => {
    expect(isListField({ type: 'textarea', label: 'Special Condition 6' })).toBe(true);
    expect(isListField({ type: 'textarea', label: 'Special Condition 6', autoList: false })).toBe(false);
    expect(isListField({ type: 'text', label: 'Extra rule', autoList: true })).toBe(true);
    expect(isListField({ type: 'date', label: 'Special Condition date' })).toBe(false);
  });
  it('skips empty ones and ones placed by hand', () => {
    const fields = [{ id: 'a', type: 'textarea', label: 'Special Condition 1' }, { id: 'b', type: 'textarea', label: 'Special Condition 2' },
      { id: 'c', type: 'textarea', label: 'Special Condition 3' }];
    expect(listItems(fields, { a: 'No smoking', b: '  ', c: 'Parking B2-15' })).toEqual(['No smoking', 'Parking B2-15']);
    expect(listItems(fields, { a: 'No smoking', c: 'Parking' }, [{ fieldId: 'c' }])).toEqual(['No smoking']);
  });
  it('a list field gives one point per filled box', () => {
    const fields = [{ id: 'l', type: 'list', label: 'Special Condition List' }, { id: 'x', type: 'list', label: 'Inventory' }];
    expect(isListField(fields[0])).toBe(true);
    expect(isListField(fields[1])).toBe(false);
    expect(listItems(fields, { l: ['No smoking', '', ' Parking B2-15 '], x: ['Sofa'] })).toEqual(['No smoking', 'Parking B2-15']);
    expect(listItems(fields, { l: 'Old single answer' })).toEqual(['Old single answer']);
  });
  it('finds where the next point goes, with the same indent and spacing', () => {
    const s = findListSlot(scheduleB);
    expect(s).toMatchObject({ page: 1, numberX: 72, textX: 90, lastNumber: 3, size: 10, lineGap: 11.5, itemGap: 8 });
    expect(s.y).toBe(653 - 11.5 - 8);
  });
  it('gives up when there is no heading', () => {
    expect(findListSlot([{ w: 595, h: 842, lines: scheduleB[0].lines.slice(2) }])).toBeNull();
  });
});
