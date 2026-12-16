// Bulk Upload > New bookings (eZee): similar properties for a building the PMS doesn't know by code, and rooms turned into
// the property's own unit codes (lib/ezee-match.js). Properties and units as in Portfolio, Dec 2026.
import { describe, it, expect } from 'vitest';
import { similarProperties, toPmsUnits } from '../ezee-match.js';

const props = [
  { id: 'ang', code: 'ANG', name: 'Anggun Residence' }, { id: 'n', code: 'N', name: 'NOVO Serviced Suites' },
  { id: 'rb', code: 'RB', name: 'The Robertson Residency' }, { id: 'fl', code: 'FL', name: 'Flexus Signature Suites' },
  { id: 'lk', code: 'LK', name: 'Lavile Maluri, Cheras' }, { id: 'la', code: 'LA', name: 'Liberty Arc' },
  { id: 'jbir', code: 'JB-IR', name: 'Idaman Residences (JB)' }, { id: 'ir', code: 'IR', name: 'Idaman Residences (KL)' },
  { id: 'megan', code: 'MEGAN', name: 'Megan Ambassy' }, { id: 'dm', code: 'DM', name: "D'Majestic Place" }
];
const rec = (unitCode, propertyCode) => ({ reservationNo: 'KLSS1', unitCode, propertyCode, status: 'active' });

describe('similarProperties', () => {
  it('finds the property by a word of its name or a code alike, best first', () => {
    expect(similarProperties(props, { code: 'ANGG', building: 'Anggun' }).map(p => p.code)).toEqual(['ANG']);
    expect(similarProperties(props, { code: 'NOVO', building: 'Novo' }).map(p => p.code)).toEqual(['N']);
    expect(similarProperties(props, { code: 'ROBE', building: 'Robertson' }).map(p => p.code)).toEqual(['RB']);
    expect(similarProperties(props, { code: 'FS', building: 'Flexus Studio' }).map(p => p.code)).toEqual(['FL']);
    expect(similarProperties(props, { code: 'MEGA', building: 'Megan' }).map(p => p.code)).toEqual(['MEGAN']);
    expect(similarProperties(props, { code: 'LAVI', building: 'Lavile' }).map(p => p.code)).toEqual(['LK', 'LA']);   // name first, code alike second
  });
  it('lists every property alike when it could be more than one, and none when nothing is alike', () => {
    expect(similarProperties(props, { code: 'IDAM', building: 'Idaman' }).map(p => p.code).sort()).toEqual(['IR', 'JB-IR']);
    expect(similarProperties(props, { code: 'ZZQ', building: 'Zebra Court' })).toEqual([]);
  });
});

describe('toPmsUnits', () => {
  it('gives each room the property\'s own unit code', () => {
    const cases = [
      [{ code: 'ANG' }, [{ unitCode: 'ANG 2003' }], 'ANGG 20-03', 'ANGG', 'ANG 2003'],
      [{ code: 'N' }, [{ unitCode: 'N-09-15' }, { unitCode: 'N-11-07A', aliases: ['N-11-07'] }], 'NOVO N-09-15', 'NOVO', 'N-09-15'],
      [{ code: 'SG' }, [{ unitCode: 'SG N-28-05' }, { unitCode: 'SG N-13-08' }], 'SG N2805', 'SG', 'SG N-28-05'],
      [{ code: 'RR' }, [{ unitCode: 'RR L 36-11' }], 'RR L36-11', 'RR', 'RR L 36-11'],
      [{ code: 'LC' }, [{ unitCode: 'LC T1-20-07' }, { unitCode: 'LC T1-30-07' }], 'LUCE T13007', 'LUCE', 'LC T1-30-07'],
      [{ code: 'FH' }, [{ unitCode: 'FH-H0907' }], 'FAHR 907', 'FAHR', 'FH-H0907'],
      [{ code: 'PJMT' }, [{ unitCode: 'PJMT B-25-08' }], 'PM B-25-08', 'PM', 'PJMT B-25-08']
    ];
    for (const [p, units, from, code, to] of cases) {
      const [r] = toPmsUnits([rec(from, code)], p, units);
      expect(r.unitCode, from).toBe(to);
      expect(r).toMatchObject({ propertyCode: p.code, fileUnitCode: from });
    }
  });
  it('leaves a room alone when it already is a unit, is two units alike, or is not in Portfolio', () => {
    const dm = [rec('DM 0719', 'DM')];
    expect(toPmsUnits(dm, { code: 'DM' }, [{ unitCode: 'DM 0719' }])[0]).toBe(dm[0]);
    expect(toPmsUnits([rec('LUXE B-23-03', 'LUXE')], { code: 'TL' }, [{ unitCode: 'TL B 23-03A' }, { unitCode: 'TL B 23-03B' }])[0].unitCode).toBe('LUXE B-23-03');
    expect(toPmsUnits([rec('ROBE N-23-07', 'ROBE')], { code: 'RB' }, [{ unitCode: 'RB N-25-02' }])[0].unitCode).toBe('ROBE N-23-07');
    expect(toPmsUnits([{ ...rec(null, 'N'), status: 'cancelled' }], { code: 'N' }, [{ unitCode: 'N-09-15' }])[0].unitCode).toBe(null);
  });
});
