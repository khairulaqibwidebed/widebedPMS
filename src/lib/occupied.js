// The "occupied today" rule, on its own (no Firebase), so the app (lib/rent-status.js) and the server
// (api/property-map.js) always count vacant units the same way.
// A unit is occupied when an eZee or offline booking covers today: arrival on or before today, departure after today.
// A stay that ends today still counts today, unless it was never paid (22 Dec 2026, as on the Units tab).
// Cancelled bookings and bookings removed by hand never count.
export function coversDay(b, today) {
  if (!b.unitId || b.status === 'cancelled' || b.removedByHand || !b.arrival || !b.departure) return false;
  return b.arrival <= today && (b.departure > today || (b.departure === today && b.status !== 'pending'));
}
export const occupiedUnitIds = (bookings, today) => new Set(bookings.filter(b => coversDay(b, today)).map(b => b.unitId));
