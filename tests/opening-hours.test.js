import test from 'node:test';
import assert from 'node:assert/strict';
import { openingStatus } from '../core/opening-hours.js';

const jst = s => Date.parse(s + '+09:00');
test('regular hours, last admission and visit duration use Japan time', () => {
  assert.equal(openingStatus('yoshikien', jst('2026-12-18T10:00:00'), 30).kind, 'open');
  assert.equal(openingStatus('yoshikien', jst('2026-12-18T16:31:00'), 5).kind, 'closed');
  assert.equal(openingStatus('shiga-naoya-house', jst('2026-12-18T15:55:00'), 40).label, '滞在中に閉館予定');
  assert.equal(openingStatus('shiga-naoya-house', jst('2026-12-29T10:00:00'), 10).kind, 'closed');
});
test('temporary closures and holiday exceptions', () => {
  assert.equal(openingStatus('irie-photo-museum', jst('2027-03-15T12:00:00')).label, '改修休館中');
  assert.equal(openingStatus('irie-photo-museum', jst('2027-05-06T12:00:00')).kind, 'closed');
  assert.equal(openingStatus('yoshikien', jst('2027-02-25T12:00:00')).kind, 'closed');
  assert.equal(openingStatus('isuien', jst('2026-12-23T12:00:00')).kind, 'unknown');
  assert.equal(openingStatus('isuien', jst('2026-06-02T12:00:00')).kind, 'closed');
  assert.equal(openingStatus('isuien', jst('2026-05-05T12:00:00')).kind, 'open');
  assert.equal(openingStatus('isuien', jst('2026-05-07T12:00:00')).kind, 'closed');
  assert.equal(openingStatus('isuien', jst('2028-06-06T12:00:00')).kind, 'unknown');
});
test('outdoor locations do not claim verified opening hours', () => {
  assert.equal(openingStatus('sarusawa', jst('2026-12-18T22:00:00')).kind, 'unknown');
});
