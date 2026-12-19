export const PHOTO_REPO = 'Takumi7777777/nara-cards';
export const PHOTO_MARKER = '<!-- nara-photo:v1 -->';
const clean = (s, max) => typeof s === 'string' ? s.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : '';
export function photoDraftUrl({ name, lat, lng, comment = '' }) {
  name = clean(name, 60); comment = clean(comment, 120);
  if (!name || !validLocation(lat, lng)) return null;
  const body = [PHOTO_MARKER, '場所: ' + name, '緯度: ' + lat, '経度: ' + lng,
    'コメント: ' + comment, '', 'ここに写真を添付してください。'].join('\n');
  return 'https://github.com/' + PHOTO_REPO + '/issues/new?' +
    new URLSearchParams({ title: '奈良写真: ' + name, body });
}
export function validLocation(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
export function readPhotoIssue(issue) {
  if (!issue || issue.pull_request || issue.state !== 'open' || typeof issue.body !== 'string' ||
      !issue.body.startsWith(PHOTO_MARKER) || !Number.isSafeInteger(issue.number)) return null;
  const field = label => issue.body.split(/\r?\n/).find(line => line.startsWith(label + ': '))?.slice(label.length + 2);
  const name = clean(field('場所'), 60), comment = clean(field('コメント'), 120);
  const a = field('緯度'), b = field('経度');
  if (!a?.trim() || !b?.trim()) return null;
  const lat = Number(a), lng = Number(b);
  const image = issue.body.match(/https:\/\/(?:github\.com\/user-attachments\/assets\/[a-zA-Z0-9-]+|user-images\.githubusercontent\.com\/[a-zA-Z0-9_./-]+)/)?.[0];
  if (!name || !validLocation(lat, lng) || !image) return null;
  return { number: issue.number, name, comment, lat, lng, image,
    url: 'https://github.com/' + PHOTO_REPO + '/issues/' + issue.number };
}
