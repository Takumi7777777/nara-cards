export function validPoint(p) {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}
export function routePoints(origin, place, destination) {
  return [['origin', origin], ['place', place], ['destination', destination]]
    .filter(([, p]) => validPoint(p)).map(([kind, p]) => ({ kind, lat: p.lat, lng: p.lng }));
}
export function walkingDirections(origin, place, destination) {
  if (!validPoint(origin) || !validPoint(place)) return null;
  const coord = p => `${p.lat},${p.lng}`;
  const query = new URLSearchParams({ api: '1', origin: coord(origin), destination: coord(validPoint(destination) ? destination : place), travelmode: 'walking' });
  if (validPoint(destination)) query.set('waypoints', coord(place));
  return 'https://www.google.com/maps/dir/?' + query.toString();
}
