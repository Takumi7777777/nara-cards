import { SUPABASE } from './supabase-config.js';
import { validLocation } from './shared-photos.js';

const BUCKET = 'nara-photos';
export function photoRecord(row, client) {
  if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' ||
      !row.name.trim() || !validLocation(row.lat, row.lng) || typeof row.image_path !== 'string') return null;
  const { data } = client.storage.from(BUCKET).getPublicUrl(row.image_path);
  return { id: row.id, name: row.name, comment: row.comment || '', lat: row.lat, lng: row.lng,
    image: data.publicUrl, createdAt: row.created_at };
}
export function createPhotoStore(client) {
  return {
    async list() {
      const { data, error } = await client.from('photo_posts').select('id,name,comment,lat,lng,image_path,created_at')
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data || []).map(row => photoRecord(row, client)).filter(Boolean);
    },
    async publish({ name, comment = '', lat, lng, image }) {
      name = name?.trim(); comment = comment.trim();
      if (!name || name.length > 60 || comment.length > 120 || !validLocation(lat, lng) || !image)
        throw new Error('写真と場所を確認してください。');
      const id = crypto.randomUUID(), imagePath = id + '.jpg';
      const { error: uploadError } = await client.storage.from(BUCKET).upload(imagePath, image, { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;
      const { error } = await client.from('photo_posts').insert({ id, name, comment, lat, lng, image_path: imagePath });
      if (error) throw error;
      return id;
    }
  };
}
let storePromise;
export function getPhotoStore() {
  if (!SUPABASE.url || !SUPABASE.publishableKey) return Promise.resolve(null);
  if (!storePromise) storePromise = import('https://esm.sh/@supabase/supabase-js@2')
    .then(({ createClient }) => createPhotoStore(createClient(SUPABASE.url, SUPABASE.publishableKey)))
    .catch(error => { storePromise = null; throw error; });
  return storePromise;
}
