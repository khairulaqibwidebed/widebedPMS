// Property Map: the list from the server (api/property-map.js), place search (Google, or OpenStreetMap when Google is not in use) and location suggestions (OpenStreetMap).
import { auth } from '@/lib/firebase.js';
import { can } from '@/lib/access.js';
import { canSee } from '@/lib/property-scope.js';
import { loadGoogle } from '@/lib/map-loader.js';

let kept = null;   // { uid, at, data }: 5 minutes in this tab, so moving between pages does not ask again

export async function loadPropertyMap(fresh = false) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in again.');
  if (!fresh && kept && kept.uid === user.uid && Date.now() - kept.at < 300000) return kept.data;
  const r = await fetch('/api/property-map', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ fresh }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(j?.properties)) throw new Error(j?.error || 'Could not load the property map.');
  kept = { uid: user.uid, at: Date.now(), data: j };
  return j;
}

// Open property only where the person could already open it
export const canOpenProperty = (me, id) => can(me, 'portfolio.view') && canSee(id, me);
// Directors and Accounting (Portfolio Full). The rules already let them save it: portfolioEditor().
export const canSetLocations = me => can(me, 'portfolio.edit');

// ---- Any place in Malaysia. Google: one session = the typing plus the pick, which Google bills together. ----
let session = null;
export async function searchPlaces(input, google) {
  if (!google) return (await askPhoton(input, 6)).filter((h, i, all) => all.findIndex(x => x.name === h.name && x.address === h.address) === i);
  const g = await loadGoogle();
  session ||= new g.places.AutocompleteSessionToken();
  const { suggestions } = await g.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input, sessionToken: session, includedRegionCodes: ['my'], locationBias: { center: { lat: 3.15, lng: 101.7 }, radius: 50000 } });
  return suggestions.filter(s => s.placePrediction).slice(0, 6).map(s => ({ name: s.placePrediction.mainText?.text || s.placePrediction.text.text,
    address: s.placePrediction.secondaryText?.text || '', prediction: s.placePrediction }));
}
export async function placeSpot(hit) {
  if (!hit.prediction) return hit;   // OpenStreetMap answers with the spot already
  const place = hit.prediction.toPlace();
  // Only these two fields: asking for more (even the name) moves the request to a dearer price
  try { await place.fetchFields({ fields: ['location', 'formattedAddress'] }); } finally { session = null; }
  if (!place.location) throw new Error('Google has no location for this place.');
  return { name: hit.name, address: place.formattedAddress || hit.address, lat: place.location.lat(), lng: place.location.lng() };
}

// ---- A suggested spot for a property, from OpenStreetMap (its data may be stored; Google's may not) ----
// One request per click, with the building's name and city only. A person always checks it before saving.
async function askPhoton(q, limit = 5) {
  const r = await fetch('https://photon.komoot.io/api/?' + new URLSearchParams({ q, limit, lat: 3.15, lon: 101.7, bbox: '99.5,0.8,119.5,7.5' }));
  if (!r.ok) throw new Error('The suggestion service is not available now. Paste the spot instead.');
  return (await r.json()).features.filter(f => f.properties.countrycode === 'MY').map(f => {
    const x = f.properties;
    return { name: x.name || x.street || q, address: [...new Set([x.street, x.district, x.city, x.state])].filter(v => v && v !== x.name).join(', '),
      lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
  });
}
export async function suggestSpots(p) {
  const city = p.info?.city || p.info?.state || '', found = await askPhoton([p.name, city].filter(Boolean).join(' '));
  return (found.length || !city ? found : await askPhoton(p.name)).slice(0, 3);
}
