import test from 'node:test';
import assert from 'node:assert/strict';
import { photoDraftUrl, readPhotoIssue, PHOTO_MARKER, validLocation } from '../core/shared-photos.js';

test('draft carries the chosen location and comment to GitHub', () => {
  const url = new URL(photoDraftUrl({ name: '依水園', lat: 34.68, lng: 135.83, comment: '池の景色' }));
  assert.equal(url.hostname, 'github.com');
  assert.match(url.searchParams.get('body'), /場所: 依水園/);
  assert.match(url.searchParams.get('body'), /緯度: 34.68/);
  assert.equal(photoDraftUrl({ name: '', lat: 34, lng: 135 }), null);
  assert.equal(validLocation(91, 135), false);
});
test('only open photo posts with an attached image appear on the map', () => {
  const issue = { number: 12, state: 'open', body: [PHOTO_MARKER, '場所: 依水園', '緯度: 34.68',
    '経度: 135.83', 'コメント: 池', '![photo](https://github.com/user-attachments/assets/abc-123)'].join('\n') };
  const post = readPhotoIssue(issue);
  assert.equal(post.name, '依水園'); assert.equal(post.lat, 34.68);
  assert.equal(post.image, 'https://github.com/user-attachments/assets/abc-123');
  assert.equal(readPhotoIssue({ ...issue, state: 'closed' }), null);
  assert.equal(readPhotoIssue({ ...issue, pull_request: {} }), null);
  assert.equal(readPhotoIssue({ ...issue, body: issue.body.split('![')[0] }), null);
});
