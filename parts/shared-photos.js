import { loadLeaflet } from './visit-map.js';
import { PHOTO_REPO, photoDraftUrl, readPhotoIssue, validLocation } from '../core/shared-photos.js';

export default { name: 'shared-photos', needs: [], setup };

function setup(app) {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'photo-post-launch';
  button.textContent = '写真を投稿'; document.body.append(button);
  const dialog = document.createElement('dialog'); dialog.className = 'photo-post-dialog'; dialog.setAttribute('aria-labelledby', 'photo-post-title');
  dialog.innerHTML = `
    <div class="photo-post-head"><h2 id="photo-post-title">写真を投稿</h2><button type="button" class="photo-post-close" aria-label="閉じる">×</button></div>
    <p>写真と場所を GitHub Issues で公開し、共有地図に表示します。投稿には GitHub ログインが必要です。写真選択後、許可すると現在地を入力します。地図の表示範囲は OpenStreetMap に送信されます。</p>
    <form class="photo-post-form">
      <label>写真<input type="file" accept="image/*" required></label>
      <img class="photo-post-preview" alt="選んだ写真のプレビュー" hidden>
      <p class="photo-post-step" role="status">写真を選ぶと、場所名と位置を確認できます。</p>
      <label>場所の名前（必須）<input class="photo-post-name" maxlength="60" required placeholder="例：依水園"></label>
      <label>既存の場所から選ぶ<select class="photo-post-place"><option value="">地図で指定する</option></select></label>
      <p>位置（必須）· 現在地を自動入力します。撮影場所が違う場合は地図をタップして修正してください。</p>
      <div class="photo-post-map" aria-label="写真の場所を指定する地図"></div>
      <button type="button" class="photo-post-locate">現在地を再取得</button>
      <p class="photo-post-coords" role="status">位置を指定してください。</p>
      <p class="photo-post-location-message" role="status"></p>
      <label>一言コメント（任意）<input class="photo-post-comment" maxlength="120" placeholder="例：池の景色がきれいでした"></label>
      <p>場所名・座標・コメントと、添付する写真は誰でも閲覧できます。自宅などの私的な場所や、他人の顔が写った写真に注意してください。</p>
      <button type="submit" class="photo-post-submit" disabled>写真を保存して GitHub を開く</button>
      <p class="photo-post-message" role="status"></p>
    </form>`;
  document.body.append(dialog);
  const q = s => dialog.querySelector(s), form = q('form'), file = q('input[type=file]'), preview = q('.photo-post-preview');
  const name = q('.photo-post-name'), comment = q('.photo-post-comment'), places = q('.photo-post-place');
  const submit = q('.photo-post-submit'), message = q('.photo-post-message'), coords = q('.photo-post-coords');
  const known = app.places.filter(p => p.kind === 'place' && validLocation(p.data.point?.lat, p.data.point?.lng));
  for (const p of known) places.add(new Option(p.name, p.id));
  let location = null, map = null, marker = null, L = null, imageBlob = null, previewUrl = '', imageVersion = 0;
  let locationRevision = 0;
  const locationMessage = q('.photo-post-location-message'), step = q('.photo-post-step');
  let fetchedAt = 0, fetching = null;
  app.data.sharedPhotos = [];
  async function refresh(force = false) {
    if (fetching) return fetching;
    if (!force && Date.now() - fetchedAt < 300000) return;
    fetching = (async () => {
      try {
        const r = await fetch('https://api.github.com/repos/' + PHOTO_REPO + '/issues?state=open&per_page=100');
        if (!r.ok) throw new Error('GitHub');
        const issues = await r.json();
        app.data.sharedPhotos = Array.isArray(issues) ? issues.map(readPhotoIssue).filter(Boolean) : [];
        fetchedAt = Date.now(); app.data.sharedPhotoStatus = '';
      } catch { app.data.sharedPhotoStatus = '共有写真を読み込めませんでした。GitHub の設定や通信を確認してください。'; }
      finally { fetching = null; app.emit('shared-photos'); }
    })();
    return fetching;
  }
  app.on('load-shared-photos', () => refresh());
  app.on('refresh-shared-photos', () => refresh(true));
  function update() {
    submit.disabled = !imageBlob || !location || !name.value.trim();
    coords.textContent = location ? '指定位置：' + location.lat.toFixed(5) + ', ' + location.lng.toFixed(5) : '位置を指定してください。';
  }
  function setLocation(lat, lng) {
    if (!validLocation(lat, lng)) return;
    locationRevision++; location = { lat, lng }; locationMessage.textContent = '指定位置を確認してください。'; update();
    if (map && L) {
      if (!marker) marker = L.marker([lat, lng], { draggable: true }).addTo(map).on('dragend', () => {
        const p = marker.getLatLng(); setLocation(p.lat, p.lng);
      });
      else marker.setLatLng([lat, lng]);
    }
  }
  button.addEventListener('click', async () => {
    dialog.showModal(); message.textContent = '';
    try {
      L = await loadLeaflet();
      if (!dialog.open) return;
      if (!map) {
        map = L.map(q('.photo-post-map'), { scrollWheelZoom: false }).setView([34.68556, 135.84333], 14);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
        map.on('click', e => { places.value = ''; setLocation(e.latlng.lat, e.latlng.lng); });
        if (location) setLocation(location.lat, location.lng);
      }
      map.invalidateSize();
    } catch { message.textContent = '地図を読み込めません。既存の場所から選ぶこともできます。'; }
  });
  q('.photo-post-close').addEventListener('click', () => dialog.close());
  places.addEventListener('change', () => {
    const p = known.find(p => p.id === places.value);
    if (!p) return;
    name.value = p.name; setLocation(p.data.point.lat, p.data.point.lng);
    if (map) map.setView([location.lat, location.lng], 16);
  });
  function locate() {
    const revision = locationRevision, version = imageVersion;
    if (!navigator.geolocation) { locationMessage.textContent = '現在地を取得できません。地図で指定してください。'; return; }
    locationMessage.textContent = '現在地を取得しています。端末の位置情報の許可を確認してください。';
    navigator.geolocation.getCurrentPosition(p => {
      if (!dialog.open || revision !== locationRevision || version !== imageVersion) return;
      places.value = ''; setLocation(p.coords.latitude, p.coords.longitude);
      if (map) map.setView([location.lat, location.lng], 16);
      locationMessage.textContent = '現在地を入力しました。撮影場所と合っているか確認してください。';
    }, () => {
      if (dialog.open && revision === locationRevision && version === imageVersion)
        locationMessage.textContent = '現在地を取得できません。地図か既存の場所から指定してください。';
    }, { timeout: 8000, maximumAge: 30000 });
  }
  q('.photo-post-locate').addEventListener('click', locate);
  name.addEventListener('input', update);
  file.addEventListener('change', async () => {
    const version = ++imageVersion, f = file.files[0];
    locationRevision++; location = null; places.value = ''; locationMessage.textContent = '';
    if (marker) { marker.remove(); marker = null; }
    imageBlob = null; preview.hidden = true; if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ''; update();
    if (!f) return;
    let bitmap;
    try {
      bitmap = await createImageBitmap(f);
      const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob || version !== imageVersion) return;
      imageBlob = blob; previewUrl = URL.createObjectURL(blob); preview.src = previewUrl; preview.hidden = false;
      message.textContent = ''; update();
      step.textContent = '写真を選びました。場所名を入力し、位置を確認してください。';
      if (dialog.open) {
        name.scrollIntoView({ block: 'nearest' });
        if (!location) locate();
      }
    } catch { if (version === imageVersion) message.textContent = '写真を読み込めませんでした。別の写真を選んでください。'; }
    finally { bitmap?.close(); }
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const url = location && photoDraftUrl({ name: name.value, comment: comment.value, ...location });
    if (!url || !imageBlob) return;
    const a = document.createElement('a'), objectUrl = URL.createObjectURL(imageBlob);
    a.href = objectUrl; a.download = 'nara-photo.jpg'; a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    window.open(url, '_blank', 'noopener,noreferrer');
    message.textContent = 'GitHub の投稿欄に、保存した nara-photo.jpg を添付して Submit new issue を押してください。';
  });
  for (const event of ['keydown', 'keyup', 'wheel']) dialog.addEventListener(event, e => e.stopPropagation());
}
