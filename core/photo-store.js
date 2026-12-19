import { SUPABASE } from './supabase-config.js';
import { validLocation } from './shared-photos.js';

const BUCKET = 'nara-photos';
export class PhotoStoreError extends Error {}
export function photoRecord(row, baseUrl) {
  if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' ||
      !row.name.trim() || !validLocation(row.lat, row.lng) || typeof row.image_path !== 'string') return null;
  const path = row.image_path.split('/').map(encodeURIComponent).join('/');
  return { id: row.id, name: row.name, comment: row.comment || '', lat: row.lat, lng: row.lng,
    image: baseUrl + '/storage/v1/object/public/' + BUCKET + '/' + path, createdAt: row.created_at };
}
export function createPhotoStore({ url, publishableKey }, fetcher = fetch) {
  const base = url.replace(/\/$/, '');
  const headers = { apikey: publishableKey };
  async function request(path, options, failure) {
    let response;
    try { response = await fetcher(base + path, { ...options, headers: { ...headers, ...options?.headers } }); }
    catch { throw new PhotoStoreError('Supabase に接続できませんでした。通信を確認してください。'); }
    if (response.status === 401 || response.status === 403)
      throw new PhotoStoreError('Supabase が接続を許可しませんでした。管理者による準備の確認が必要です。');
    if (!response.ok) throw new PhotoStoreError(failure + '（' + response.status + '）');
    return response;
  }
  return {
    async list() {
      const response = await request('/rest/v1/photo_posts?select=id,name,comment,lat,lng,image_path,created_at&order=created_at.desc&limit=100',
        {}, '投稿データを読み込めませんでした');
      const rows = await response.json();
      return Array.isArray(rows) ? rows.map(row => photoRecord(row, base)).filter(Boolean) : [];
    },
    async publish({ name, comment = '', lat, lng, image }) {
      name = name?.trim(); comment = comment.trim();
      if (!name || name.length > 60 || comment.length > 120 || !validLocation(lat, lng) || !image)
        throw new Error('写真と場所を確認してください。');
      const id = crypto.randomUUID(), imagePath = id + '.jpg';
      await request('/storage/v1/object/' + BUCKET + '/' + imagePath,
        { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: image }, '写真を保存できませんでした');
      await request('/rest/v1/photo_posts', { method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ id, name, comment, lat, lng, image_path: imagePath }) }, '投稿情報を保存できませんでした');
      return id;
    }
  };
}
export function getPhotoStore() {
  return Promise.resolve(SUPABASE.url && SUPABASE.publishableKey ? createPhotoStore(SUPABASE) : null);
}
