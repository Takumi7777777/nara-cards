import test from 'node:test';
import assert from 'node:assert/strict';
import { validLocation } from '../core/shared-photos.js';
import { createPhotoStore, photoRecord } from '../core/photo-store.js';

test('locations and public photo records are checked', () => {
  assert.equal(validLocation(34.68, 135.83), true);
  assert.equal(validLocation(91, 135), false);
  const base = 'https://example.test';
  assert.equal(photoRecord({ id: 'a', name: '依水園', lat: 34.68, lng: 135.83, image_path: 'a.jpg' }, base).image,
    base + '/storage/v1/object/public/nara-photos/a.jpg');
  assert.equal(photoRecord({ id: 'a', name: '依水園', lat: 91, lng: 135, image_path: 'a.jpg' }, base), null);
});
test('publishing uploads the image and inserts the location', async () => {
  const calls = [];
  const fetcher = async (url, options) => { calls.push([url, options]); return { ok: true }; };
  const store = createPhotoStore({ url: 'https://example.test', publishableKey: 'test' }, fetcher);
  const image = new Blob(['photo'], { type: 'image/jpeg' });
  const id = await store.publish({ name: ' 依水園 ', lat: 34.68, lng: 135.83, image });
  assert.match(calls[0][0], new RegExp('/nara-photos/' + id + '\\.jpg$'));
  const row = JSON.parse(calls[1][1].body);
  assert.equal(row.name, '依水園');
  assert.equal(row.image_path, id + '.jpg');
  await assert.rejects(store.publish({ name: '', lat: 34, lng: 135, image }));
});
