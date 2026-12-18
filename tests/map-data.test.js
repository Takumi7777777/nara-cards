import test from 'node:test';
import assert from 'node:assert/strict';
import { routePoints, validPoint, walkingDirections } from '../core/map-data.js';

const origin = { lat: 34.68, lng: 135.83 }, place = { lat: 34.69, lng: 135.84 }, destination = { lat: 34.7, lng: 135.85 };
test('map points retain route order and omit missing destinations', () => {
  assert.deepEqual(routePoints(origin, place, destination).map(p => p.kind), ['origin', 'place', 'destination']);
  assert.equal(routePoints(origin, place, null).length, 2);
  assert.equal(validPoint({ lat: NaN, lng: 0 }), false);
});
test('walking link includes the selected stop as a waypoint only when needed', () => {
  const url = new URL(walkingDirections(origin, place, destination));
  assert.equal(url.searchParams.get('waypoints'), '34.69,135.84');
  assert.equal(url.searchParams.get('destination'), '34.7,135.85');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
  assert.equal(new URL(walkingDirections(origin, place, null)).searchParams.has('waypoints'), false);
  assert.equal(walkingDirections(null, place, destination), null);
});
