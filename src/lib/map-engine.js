// One small set of map actions for the Property Map, on either of two maps:
//   Google Maps          when VITE_GOOGLE_MAPS_KEY is set
//   OpenStreetMap        when there is no key yet, or Google cannot load or refuses the key
// Both give back the same object: mark, ring, route, fit, go, zoom, sees, destroy.
import { HAS_KEY, MAP_ID, loadGoogle } from '@/lib/map-loader.js';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isDark = () => document.documentElement.dataset.mode === 'dark';

export async function openMap(el, opts, { free = false } = {}) {
  if (HAS_KEY && !free) {
    try { return await googleMap(el, opts); } catch (e) { console.warn('Google Maps did not open, using OpenStreetMap:', e.message); }
  }
  return freeMap(el, opts);
}

async function freeMap(el, { center, zoom, onClick, onMove }) {
  const [m] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
  const L = m.default || m, calm = still(), at = p => [p.lat, p.lng];
  const map = L.map(el, { zoomControl: false, zoomAnimation: !calm, fadeAnimation: !calm, markerZoomAnimation: !calm }).setView(at(center), zoom);
  map.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'pm-tiles',
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
  map.on('click', e => onClick({ lat: e.latlng.lat, lng: e.latlng.lng })); map.on('moveend', onMove);
  const size = new ResizeObserver(() => map.invalidateSize({ animate: false })); size.observe(el);
  return {
    kind: 'free',
    mark({ at: p, el: content, title, z, click }) {
      const k = L.marker(at(p), { icon: L.divIcon({ html: content, className: 'pm-mk', iconSize: [0, 0] }), title, zIndexOffset: z, keyboard: !!click, interactive: !!click }).addTo(map);
      if (click) { k.on('click', click); k.getElement()?.setAttribute('aria-label', title); }
      return { z: n => k.setZIndexOffset(n), title: t => { const d = k.getElement(); if (d) { d.title = t; d.setAttribute('aria-label', t); } }, remove: () => k.remove() };
    },
    ring(p, km) { const c = L.circle(at(p), { radius: km * 1000, className: 'pm-ring', color: '#2563A8', weight: 2, fillColor: '#2563A8', fillOpacity: .06, interactive: false }).addTo(map); return () => c.remove(); },
    route(path) {
      const line = (cls, color, weight) => { const k = L.polyline(path.map(at), { className: cls, color, weight, opacity: 1, interactive: false }).addTo(map); k.getElement()?.setAttribute('pathLength', '1'); return k; };
      const both = [line('pm-way-back', '#FFFFFF', 9), line('pm-way', '#2563A8', 5)];
      return () => both.forEach(k => k.remove());
    },
    fit(points) {
      const b = L.latLngBounds(points.map(at)), o = { padding: [44, 44], maxZoom: 16 };
      if (calm || !map.getSize().x) map.fitBounds(b, { ...o, animate: false }); else map.flyToBounds(b, { ...o, duration: .8 });
    },
    go(p, z) { const to = Math.max(map.getZoom(), z); if (calm) map.setView(at(p), to, { animate: false }); else map.flyTo(at(p), to, { duration: .7 }); },
    zoom: () => map.getZoom(), sees: p => map.getBounds().contains(at(p)),
    destroy() { size.disconnect(); map.remove(); }
  };
}

async function googleMap(el, { center, zoom, onClick, onMove }) {
  const g = await loadGoogle(), M = window.google.maps, pt = p => ({ lat: p.lat, lng: p.lng });
  const map = new g.maps.Map(el, { center: pt(center), zoom, mapId: MAP_ID, colorScheme: isDark() ? 'DARK' : 'LIGHT', clickableIcons: false,
    streetViewControl: false, mapTypeControl: false, fullscreenControl: false, cameraControl: false, zoomControl: true, zoomControlOptions: { position: M.ControlPosition.TOP_RIGHT }, gestureHandling: 'greedy' });
  map.addListener('click', e => onClick({ lat: e.latLng.lat(), lng: e.latLng.lng() })); map.addListener('idle', onMove);
  const boundsOf = points => { const b = new M.LatLngBounds(); points.forEach(p => b.extend(pt(p))); return b; };
  return {
    kind: 'google',
    mark({ at: p, el: content, title, z, click }) {
      const box = document.createElement('div'); box.className = 'pm-mk google'; box.appendChild(content);
      const k = new g.marker.AdvancedMarkerElement({ map, position: pt(p), content: box, title, zIndex: z, gmpClickable: !!click });
      if (click) k.addEventListener('gmp-click', click);
      return { z: n => { k.zIndex = n; }, title: t => { k.title = t; }, remove: () => { k.map = null; } };
    },
    ring(p, km) { const c = new g.maps.Circle({ map, center: pt(p), radius: km * 1000, strokeColor: '#2563A8', strokeWeight: 2, fillColor: '#2563A8', fillOpacity: .06, clickable: false }); return () => c.setMap(null); },
    route(path) {
      const line = (strokeColor, strokeWeight, zIndex) => new g.maps.Polyline({ map, path: path.map(pt), strokeColor, strokeWeight, zIndex, clickable: false });
      const both = [line('#FFFFFF', 9, 1), line('#2563A8', 5, 2)];
      return () => both.forEach(k => k.setMap(null));
    },
    fit(points) {
      map.fitBounds(boundsOf(points), 44);
      M.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > 16) map.setZoom(16); });
    },
    go(p, z) { map.panTo(pt(p)); if (map.getZoom() < z) map.setZoom(z); },
    zoom: () => map.getZoom(), sees: p => !!map.getBounds()?.contains(pt(p)),
    destroy() { M.event.clearInstanceListeners(map); el.replaceChildren(); }
  };
}
