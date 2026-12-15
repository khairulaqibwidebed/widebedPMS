// lib/ezee-match.js (14 Dec 2026): Bulk Upload > New bookings (eZee), for eZee accounts whose rooms don't carry our codes
// (the KL account: "Novo N-11-07B - type A - Novo", "Anggun 20-03 - Anggun 20-03").
//   similarProperties  a building with no property of its code or name: the PMS properties it is most likely, best first
//                      (ANGG / "Anggun" -> Anggun Residence (ANG); NOVO / "Novo" -> NOVO Serviced Suites (N))
//   toPmsUnits         once the property is known, each row's room becomes that property's own unit code, so the clash
//                      check, the booking form and the saved booking use the PMS code (ANGG 20-03 -> ANG 2003,
//                      NOVO N-09-15 -> N-09-15, SG N2805 -> SG N-28-05, LUCE T13007 -> LC T1-30-07)
const alnum = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const WORD_SKIP = new Set(['THE', 'AT', 'OF', 'AND', 'RESIDENCE', 'RESIDENCES', 'RESIDENCY', 'SUITE', 'SUITES', 'SERVICED', 'STUDIO', 'TOWER', 'JLN', 'JALAN']);
const words = s => String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(w => w.length >= 3 && !WORD_SKIP.has(w));

// properties: [{ id, code, name }]. code: the file's code (ANGG); building: the words before the unit ("Anggun").
// Returns the matching properties, best first (empty when nothing is alike).
export function similarProperties(properties, { code, building }) {
  const bw = words(building), c = alnum(code);
  const scored = [];
  for (const p of properties) {
    const pw = words(p.name), pc = alnum(p.code);
    let score = 0;
    // A building word that starts a word of the property's name, or the other way round (Lucentia ~ LUCENTIA, Flexus)
    for (const w of bw) if (pw.some(x => x.startsWith(w) || w.startsWith(x))) score += 10;
    // The file's code against the property's code: ANGG ~ ANG, MEGA ~ MEGAN (2 letters at least, so N alone never counts)
    if (c && pc.length >= 2 && (c.startsWith(pc) || pc.startsWith(c))) score += 3;
    if (score) scored.push({ p, score });
  }
  return scored.sort((a, b) => b.score - a.score || String(a.p.name).localeCompare(String(b.p.name))).map(x => x.p);
}

// The unit part of a code: what is left once the property's code is taken off the front ("ANG 2003" -> "2003")
const unitPart = (unitCode, code) => {
  const u = alnum(unitCode), c = alnum(code);
  return c && u.startsWith(c) && u.length > c.length ? u.slice(c.length) : u;
};
const digits = s => String(s || '').replace(/\D/g, '').replace(/^0+/, '');

// records: readEzee / readArrivalList records of one property. property: { code }. units: its units ({ unitCode, aliases }).
// Returns new records: a room found among the units gets that unit's code (and the property's code); others are kept as
// they are (they show as "not a unit in Portfolio yet"). Matching, first that finds exactly one unit:
//   1. the code itself or an alias                    (DM 0719)
//   2. letters and digits, with either code taken off (ANGG 20-03 ~ ANG 2003, NOVO N-09-15 ~ N-09-15)
//   3. digits only, leading zeros dropped             (FAHR 907 ~ FH-H0907); two units alike (TL B 23-03A / B) = no match
export function toPmsUnits(records, property, units) {
  const list = units.map(u => ({ u, keys: [u.unitCode, ...(u.aliases || [])] }));
  const one = hits => (hits.length === 1 ? hits[0].u : null);
  return records.map(r => {
    if (!r.unitCode) return r;
    if (list.some(x => x.keys.includes(r.unitCode))) return r;
    const fileUnit = unitPart(r.unitCode, r.propertyCode);
    const u = one(list.filter(x => x.keys.some(k => alnum(k) === alnum(r.unitCode) || unitPart(k, property.code) === fileUnit || alnum(k) === fileUnit)))
      || (digits(fileUnit).length >= 3 ? one(list.filter(x => x.keys.some(k => digits(unitPart(k, property.code)) === digits(fileUnit)))) : null);
    return u ? { ...r, unitCode: u.unitCode, propertyCode: property.code, fileUnitCode: r.unitCode } : r;
  });
}
