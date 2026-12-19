import test from 'node:test';
import assert from 'node:assert/strict';
import { validLocation } from '../core/shared-photos.js';
import { createPhotoStore, photoRecord, getPhotoStore } from '../core/photo-store.js';

test('locations and public photo records are checked', () => {
  assert.equal(validLocation(34.68, 135.83), true);
  assert.equal(validLocation(91, 135), false);
  const client = { storage: { from: () => ({ getPublicUrl: p => ({ data: { publicUrl: 'https://example.test/' + p } }) }) } };
  assert.equal(photoRecord({ id: 'a', name: '依水園', lat: 34.68, lng: 135.83, image_path: 'a.jpg' }, client).image,
    'https://example.test/a.jpg');
  assert.equal(photoRecord({ id: 'a', name: '依水園', lat: 91, lng: 135, image_path: 'a.jpg' }, client), null);
});
test('publishing uploads the image and inserts the location', async () => {
  const calls = [];
  const client = {
    storage: { from: () => ({ upload: async (path, image) => { calls.push(['upload', path, image]); return { error: null }; } }) },
    from: () => ({ insert: async row => { calls.push(['insert', row]); return { error: null }; } })
  };
  const store = createPhotoStore(client), image = new Blob(['photo'], { type: 'image/jpeg' });
  const id = await store.publish({ name: ' 依水園 ', lat: 34.68, lng: 135.83, image });
  assert.equal(calls[0][1], id + '.jpg');
  assert.equal(calls[1][1].name, '依水園');
  assert.equal(calls[1][1].image_path, id + '.jpg');
  await assert.rejects(store.publish({ name: '', lat: 34, lng: 135, image }));
});
test('an unconfigured project does not make requests', async () => {
  assert.equal(await getPhotoStore(), null);
});
