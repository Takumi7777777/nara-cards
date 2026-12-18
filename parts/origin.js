// parts/origin.js: where the walk starts from. Nara Park at first; your real position once the page has it.
// Someone who is not in Nara must be able to play the whole piece, so nothing here waits for a position, and
// every way of not getting one (refused, timed out, no support, too far away) ends the same quiet way: Nara Park.
// Listens to: 'firstinput' (the position is asked for only after the visitor has done something: a page that asks
// the moment it opens is asking before anyone knows why).
// Gives the other parts: app.data.origin = { lat, lng, here, label, accuracy } (read it again each time: a new object replaces
// it when the start point moves; accuracy is the device's own error estimate in metres, 0 when the point was not
// measured: Nara Park, or ?lat=&lng=), and the event 'origin' with that same object.
// Address bar: ?lat=..&lng=.. sets the start point by hand (the device is then never asked); ?geo=off never asks.
export default { name: 'origin', needs: [], setup };

// Nara Park. Source: the coordinates (座標) given in the Japanese Wikipedia article 「奈良公園」.
const NARA_PARK = { lat: 34.68556, lng: 135.84333 };
const NEAR_M = 5000;        // a position further than this from Nara Park is not used: the walking times would mean nothing
const ASK_MS = 8000;        // how long the device may take to answer before Nara Park simply stays

// Straight-line distance in metres (haversine). parts/walk.js has the same few lines: parts do not import each other.
function distanceM(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

function setup(app) {
  // status says how the start point came about, for tests and for looking in the console (window.__cards.origin):
  // park (nothing asked yet) · asking · here · param · and the reasons Nara Park stayed: far, off, denied, timeout,
  // unavailable, unsupported
  let status = 'park';
  const publish = (lat, lng, here, accuracy = 0) => {
    app.data.origin = Object.freeze({ lat, lng, here, label: here ? '現在地から' : '奈良公園から', accuracy });
    app.emit('origin', app.data.origin);
  };
  // Take a position only if it is a real pair of numbers within 5 km of Nara Park. (!(d <= NEAR_M) is also true for NaN.)
  const near = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && distanceM(NARA_PARK, { lat, lng }) <= NEAR_M;

  const Q = app.params;
  if (Q.has('lat') && Q.has('lng')) {
    const lat = parseFloat(Q.get('lat')), lng = parseFloat(Q.get('lng'));
    if (near(lat, lng)) { status = 'param'; publish(lat, lng, true); }
    else { status = 'far'; publish(NARA_PARK.lat, NARA_PARK.lng, false); }
  } else {
    publish(NARA_PARK.lat, NARA_PARK.lng, false);
    if (Q.get('geo') === 'off') status = 'off';
    else app.on('firstinput', ask);
  }

  function ask() {
    if (!navigator.geolocation) { status = 'unsupported'; return; }
    status = 'asking';
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const lat = p.coords.latitude, lng = p.coords.longitude;
          if (near(lat, lng)) { status = 'here'; publish(lat, lng, true, +p.coords.accuracy || 0); } else status = 'far';
        },
        (e) => { status = e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'unavailable'; },
        // a position up to a minute old is fine for "how many minutes on foot", and so is a coarse one
        { timeout: ASK_MS, maximumAge: 60000, enableHighAccuracy: false });
    } catch (e) { status = 'unavailable'; }
  }

  app.debug('origin', () => ({ ...app.data.origin, status }));
}
