// Loads Google Maps once, only when a map is opened.
// Vercel variables: VITE_GOOGLE_MAPS_KEY (limit it to the PMS web addresses, and to Maps JavaScript API and Places API (New))
//                   VITE_GOOGLE_MAPS_MAP_ID (Google Cloud > Map management; the pins need one)
const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY || '';
export const HAS_KEY = !!KEY;   // no key: the free OpenStreetMap map is used (lib/map-engine.js)
export const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';
let loading = null;

export function loadGoogle() {
  if (!KEY) return Promise.reject(new Error('Google Maps is not set up yet (VITE_GOOGLE_MAPS_KEY).'));
  loading ||= new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('Google Maps took too long to load.')), 20000);
    window.gm_authFailure = () => window.dispatchEvent(new Event('gm-auth-failure'));   // Google calls this when it refuses the key
    window.__pmsMapReady = async () => {
      try {
        const [maps, marker, places] = await Promise.all(['maps', 'marker', 'places'].map(n => window.google.maps.importLibrary(n)));
        clearTimeout(timer); done({ maps, marker, places });
      } catch (e) { fail(e); }
    };
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({ key: KEY, v: 'weekly', loading: 'async', callback: '__pmsMapReady', region: 'MY' });
    s.async = true; s.onerror = () => { clearTimeout(timer); s.remove(); fail(new Error('Google Maps could not load. Check the internet or an ad blocker.')); };
    document.head.appendChild(s);
  }).catch(e => { loading = null; throw e; });   // Refresh can try again
  return loading;
}
