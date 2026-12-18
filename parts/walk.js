// parts/walk.js: how many minutes on foot each place is from the start point, and the ring put in that order:
// the nearest place first, further with every turn to the right, 「あなたの一枚」 always last.
// The page opens with the nearest place in hand (?p= in the address still wins).
// Needs: origin (the start point). Listens to: 'origin'.
// Gives the other parts: place.data.walkMinutes on each of the four places (the "next" card has none), and the
// event 'walk' with { minutes: { id: minutes } } whenever a number has changed.
export default { name: 'walk', needs: ['origin'], setup };

// Where the places are: lat / lng copied as they stand from nara-echo/src/backend/seed.ts (the author checked those).
const LAT_LNG = {
  'noborioji': [34.68352, 135.8333],
  'sarusawa': [34.68144, 135.83096],
  'ukimido': [34.6799849, 135.8385572],
  'yoshikien': [34.685455, 135.836368],
  'isuien': [34.685646, 135.837674],
  'kyobate-station': [34.66986, 135.82883],
  'irie-photo-museum': [34.67559, 135.84542],
  'shiga-naoya-house': [34.67778, 135.84363],
  'futaiji': [34.69478, 135.81252],
};

// The same estimate as surprise-card/src/lib/geo.ts: straight-line distance (haversine) × 1.3, because streets
// are never straight, ÷ 80 m a minute, rounded, never less than 1. An estimate: nothing here knows the streets.
function distanceM(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const walkMinutes = (m) => Math.max(1, Math.round(m * 1.3 / 80));

function setup(app) {
  // the places this part can say something about, in the order they are written in the core
  const known = app.places.filter((p) => p.kind === 'place' && LAT_LNG[p.id]);
  for (const p of known) {
    const [lat, lng] = LAT_LNG[p.id];
    p.data.point = Object.freeze({ lat, lng });
  }
  const minutes = () => Object.fromEntries(known.map((p) => [p.id, p.data.walkMinutes]));

  function update(origin) {
    let changed = false;
    for (const p of known) {
      const [lat, lng] = LAT_LNG[p.id], m = walkMinutes(distanceM(origin, { lat, lng }));
      if (m !== p.data.walkMinutes) { p.data.walkMinutes = m; changed = true; }
    }
    if (!changed) return;
    // Nearest first. sort() keeps places with equal minutes in the order they had, so a tie never makes the ring
    // shuffle. The "next" card is named last; a place without coordinates would go between (order.set puts the
    // ids it was not given after the ones it was, and 'next' is given).
    const near = known.slice().sort((a, b) => a.data.walkMinutes - b.data.walkMinutes);
    const rest = app.places.filter((p) => p.kind === 'place' && !known.includes(p));
    app.order.set([...near, ...rest].map((p) => p.id).concat('next'));
    // The pile the page opens with. This counts only while the parts are being set up; once the page is running
    // it changes nothing, which is what we want: a pile already in hand is never swapped for another.
    if (near[0]) app.startWith(near[0].id);
    app.emit('walk', { minutes: minutes() });
  }

  // read the start point once now, then hear every change (both lines, so the order in app.js does not matter)
  if (app.data.origin) update(app.data.origin);
  app.on('origin', update);

  app.debug('walk', () => ({ minutes: minutes(), order: app.order.get() }));
}
