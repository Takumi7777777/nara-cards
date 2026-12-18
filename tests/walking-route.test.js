import test from 'node:test';
import assert from 'node:assert/strict';
import { walkingRouteUrl, readWalkingRoute, routeMinutes } from '../core/walking-route.js';

const a = { lat: 34.68, lng: 135.83 }, b = { lat: 34.69, lng: 135.84 }, c = { lat: 34.7, lng: 135.85 };
test('walking request orders longitude then latitude and includes the stop', () => {
  assert.match(walkingRouteUrl(a, b, c), /135\.83,34\.68;135\.84,34\.69;135\.85,34\.7\?/);
  assert.equal(walkingRouteUrl(null, b, c), null);
});
test('route response validates geometry and leg estimates', () => {
  const payload = { code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: [[135.83,34.68],[135.84,34.69]] },
    legs: [{ distance: 900, duration: 820 }] }], waypoints: [{ location: [135.83,34.68], distance: 25 }] };
  const result = readWalkingRoute(payload, 1);
  assert.equal(result.legs[0].distance, 900);
  assert.equal(result.maxSnap, 25);
  assert.equal(routeMinutes(result.legs[0].seconds), 14);
  assert.equal(readWalkingRoute(payload, 2), null);
  payload.routes[0].geometry.coordinates = [null, [1, 2]];
  assert.equal(readWalkingRoute(payload, 1), null);
  assert.equal(readWalkingRoute({ code: 'NoRoute' }, 1), null);
});
