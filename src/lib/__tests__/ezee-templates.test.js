// Bulk Upload > New bookings (eZee): which eZee export a file is, and the Arrival List reader (lib/ezee-templates.js)
import { describe, it, expect } from 'vitest';
import { parseCSV } from '../engine.js';
import { ezeeTemplateOf, readArrivalList, readEzeeSheet } from '../ezee-templates.js';

const ARRIVAL_HEAD = '"Res. No","Guest","Room","Rate(RM)","Arrival","Departure","Nights","Pax","Pick Up","Drop Off","Res.Type","Company","User","Deposit(RM)","Balance Due(RM)","Market Segment","Business Source","Meal Plan","Check In Remarks","House Keeping Remarks","Reservation Remarks","Reservation Preference",Rate Type';
const emptyArrival = `${ARRIVAL_HEAD}\n\nTotal Reservation,"#(0)",,"0.00",,,," 0 / 0",,,,,,"0.00","0.00"\n`;
// Laid out like the KL account's December 2026 export (made-up guests): times after the dates, building rooms with a
// leading space, Rate(RM) per night before tax, Deposit + Balance Due the guest's total
const arrival = [
  ARRIVAL_HEAD,
  '"KLSS9001","Ms. Test Guest"," SuCasa 10-11 - SuCasa 10-11","113.00","01/12/2026 03:00:00 PM","01/01/2027 11:00:00 AM","31"," 4 / 0"," "," ","Confirm Booking","","Staff","3,500.00","0.00","","Offline","","","","   (1) Rental per month: RM 3,500","",Monthly Rent',
  '"KLSS9002"," Web Guest"," Novo N-27-12 - type E - Novo","160.00","02/12/2026 03:00:00 PM","06/12/2026 11:00:00 AM","4"," 2 / 0"," "," ","Confirm Booking","","web","0.00","691.20","","klshortstay.com.my","","","","","",Daily Rent',
  '"KLSS9003"," Web Guest"," Robertson N-31-11","105.00","30/12/2026 03:00:00 PM","30/01/2027 11:00:00 AM","31"," 2 / 0"," "," ","Online Failed Booking","","web","0.00","3,615.40","","klshortstay.com.my","","","","","",Daily Rent',
  '"KLSS9004","Mr. Long Stay"," Lucentia T12007 - Lucentia T12007","116.12","31/12/2026 03:00:00 PM","31/01/2027 11:00:00 AM","31"," 1 / 1"," "," ","Confirm Booking","","Staff","0.00","72,679.72","","Offline","","","","","",Monthly Rent',
  '"KLSS9005","Mr. No Room"," Novo","120.00","27/12/2026 03:00:00 PM","27/01/2027 11:00:00 AM","31"," 2 / 0"," "," ","Confirm Booking","","Staff","0.00","3,720.00","","Property Agent","","","","","",Monthly Rent',
  '',
  'Total Reservation,"#(5)",,"0.00",,,," 11 / 1",,,,,,"3,500.00","80,706.32"', ''
].join('\n');
const onlyFailed = [ARRIVAL_HEAD, '"KLSS9003"," Web Guest"," Robertson N-31-11","105.00","30/12/2026 03:00:00 PM","30/01/2027 11:00:00 AM","31"," 2 / 0"," "," ","Online Failed Booking","","web","0.00","3,615.40","","klshortstay.com.my","","","","","",Daily Rent'].join('\n');
const REV_HEAD = '"Sr. No","Reservation No","Folio No","Invoice No","Guest Name","Adult","Child","Source","Arrival","Dept.","Nights","Bill To Name","RegNo","Room","Vouc. No","Rate Type","Other Extra Charge (RM) (Exclusive of Tax)","All Room Charges  (RM) (Exclusive of Tax)","Room Rate (RM) (Inclusive of Tax)","Other tax (RM)","Discount (RM)","Adjustment (RM)","Total (RM) (Inclusive of Tax)","Commission (RM)","Revenue at Property(After deduction of commission) (RM) (Inclusive of Tax)","Other Payment Method (RM)",';
const revenue = [
  REV_HEAD,
  '"1","DMRS40010","DMGF40010","DMIV40010","Test Guest","2","0","Ctrip","01/11/2026","03/11/2026","2","Test Guest","","DM 13-03-1 Bedroom Soho Suite","x/1","Standard","30","241.89","145.62","0","0.00","0.00","291.24","0.00","291.24","291.24",',
  '"Grand Total (RM)",,,,,"2.00","0.00",,,,"2",,,,,"","30.00","241.89","145.62","0.00","0.00","0.00","291.24","0.00","291.24","291.24",'
].join('\n');

describe('eZee template by header row', () => {
  it('knows the Arrival List, the Detail Revenue report and neither', () => {
    expect(ezeeTemplateOf(parseCSV(emptyArrival))).toBe('arrival');
    expect(ezeeTemplateOf(parseCSV(revenue))).toBe('revenue');
    expect(ezeeTemplateOf([['Name', 'Phone']])).toBe('');
    expect(ezeeTemplateOf([['eZee Absolute'], ['Arrival List'], [], ...parseCSV(arrival)])).toBe('arrival');   // title lines above
  });
});

describe('Arrival List reader', () => {
  it('says plainly when the file has no bookings', () => {
    expect(() => readArrivalList(parseCSV(emptyArrival))).toThrow(/No bookings in this file/);
    expect(() => readEzeeSheet(parseCSV(emptyArrival))).toThrow(/No bookings in this file/);
  });

  it('says so when every reservation is an Online Failed Booking', () => {
    expect(() => readArrivalList(parseCSV(onlyFailed))).toThrow(/1 reservation is Online Failed Booking/);
  });

  it('maps each row onto the same booking fields as the Reservation report', () => {
    const { records, failed } = readArrivalList(parseCSV(arrival));
    expect(failed).toBe(1);                                    // the Online Failed Booking is left out
    expect(records.map(r => r.reservationNo)).toEqual(['KLSS9001', 'KLSS9002', 'KLSS9004', 'KLSS9005']);   // Total row left out
    const [a, b, c, d] = records;
    expect(a).toMatchObject({
      source: 'Offline', otaKey: 'direct', rateType: 'Monthly Rent',
      arrival: '2026-12-01', departure: '2027-01-01', departureMonth: '2027-01', nights: 31,
      roomRaw: 'SuCasa 10-11 - SuCasa 10-11', building: 'SuCasa', propertyCode: 'SUCA', unitCode: 'SUCA 10-11', status: 'active',
      allRoomCharges: 3503, totalInclTax: 3500, sst: 0, commission: 0, fromArrivalList: true
    });
    expect(a.private.guestName).toBe('Ms. Test Guest');
    expect(b).toMatchObject({ unitCode: 'NOVO N-27-12', allRoomCharges: 640, totalInclTax: 691.2 });   // 160 x 4, + 8% SST
    expect(b.private.guestName).toBe('Web Guest');
    expect(c).toMatchObject({ allRoomCharges: 3599.72, totalInclTax: 3599.72 });   // carried-over balance: rate x nights instead
    expect(d).toMatchObject({ status: 'cancelled', unitCode: null });               // building but no unit: no room, as in the report
  });
});

describe('readEzeeSheet', () => {
  it('reads the Detail Revenue report as before (the Grand Total row left out)', () => {
    const { records } = readEzeeSheet(parseCSV(revenue));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ reservationNo: 'DMRS40010', unitCode: 'DM 1303', allRoomCharges: 241.89, totalInclTax: 291.24 });
  });
  it('still names the missing columns for a file that is neither', () => {
    expect(() => readEzeeSheet([['Name', 'Phone'], ['A', '1']])).toThrow(/Missing columns/);
  });
});
