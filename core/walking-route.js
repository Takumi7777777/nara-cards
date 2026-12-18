import { validPoint, routePoints } from './map-data.js';

export function walkingRouteUrl(origin, place, destination) {
  if (!validPoint(origin) || !validPoint(place)) return null;
  const coordinates = routePoints(origin, place, destination).map(p => `${p.lng},${p.lat}`).join(';');
  return 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/' + coordinates +
    '?overview=full&geometries=geojson&steps=false';
}

export function readWalkingRoute(payload, expectedLegs) {
  const r = payload?.routes?.[0], coordinates = r?.geometry?.coordinates;
  if (payload?.code !== 'Ok' || r?.geometry?.type !== 'LineString' || !Array.isArray(coordinates) ||
      coordinates.length < 2 || !coordinates.every(c => Array.isArray(c) && c.length >= 2) ||
      !Array.isArray(r.legs) || r.legs.length !== expectedLegs) return null;
  const line = coordinates.map(([lng, lat]) => ({ lat, lng }));
  if (!line.every(validPoint)) return null;
  const legs = r.legs.map(l => ({ distance: l.distance, seconds: l.duration }));
  if (!legs.every(l => Number.isFinite(l.distance) && l.distance >= 0 && Number.isFinite(l.seconds) && l.seconds >= 0)) return null;
  const waypoints = Array.isArray(payload.waypoints) ? payload.waypoints : [];
  const snaps = waypoints.map(w => Number.isFinite(w?.distance) ? w.distance : 0);
  const snapped = waypoints.map(w => Array.isArray(w?.location) && w.location.length >= 2
    ? { lat: w.location[1], lng: w.location[0] } : null);
  return { line, legs, snapped, snaps, maxSnap: Math.max(0, ...snaps) };
}
export const routeMinutes = seconds => Math.max(1, Math.ceil(seconds / 60));
