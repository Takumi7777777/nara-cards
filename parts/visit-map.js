import { routePoints, validPoint, walkingDirections } from '../core/map-data.js';
import { MAP_ICONS } from '../core/map-icons.js';
import { walkingRouteUrl, readWalkingRoute, routeMinutes } from '../core/walking-route.js';

export default { name: 'visit-map', needs: ['walk', 'goal'], setup };

let leafletPromise;
export function loadLeaflet() {
  if (leafletPromise) return leafletPromise;
  const css = new Promise((resolve, reject) => {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = './vendor/leaflet/leaflet.css';
    link.onload = resolve; link.onerror = reject; document.head.append(link);
  });
  const js = new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = './vendor/leaflet/leaflet.js';
    script.onload = resolve; script.onerror = reject; document.head.append(script);
  });
  leafletPromise = Promise.all([css, js]).then(() => window.L).catch(e => { leafletPromise = null; throw e; });
  return leafletPromise;
}

function setup(app) {
  const goal = app.data.goal;
  const places = app.places.filter(p => p.kind === 'place' && validPoint(p.data.point));
  const launch = document.createElement('button'); launch.type = 'button'; launch.className = 'map-launch';
  launch.textContent = '地図で見る'; document.body.append(launch);
  const anchor = new app.THREE.Vector3(), ringAnchor = new app.THREE.Vector3(), screen = {};
  let buttonWidth = launch.offsetWidth, buttonHeight = launch.offsetHeight, lastPosition = '';
  new ResizeObserver(() => { buttonWidth = launch.offsetWidth; buttonHeight = launch.offsetHeight; }).observe(launch);
  app.on('draw', () => {
    anchor.set(app.card.W / 2 + 0.08, 0, 0);
    const front = app.state.front, angle = app.ring.angle(front.id), rotation = Math.sin(angle) * 0.75;
    ringAnchor.set(
      Math.sin(angle) * app.ring.radius + Math.cos(rotation) * app.card.W * 0.43 + 0.08,
      0.1 + Math.sin(app.state.time * 0.7) * 0.08,
      Math.cos(angle) * app.ring.radius + app.ring.z - Math.sin(rotation) * app.card.W * 0.43
    );
    anchor.lerp(ringAnchor, app.state.flow);
    app.toScreen(anchor, screen);
    const x = Math.max(4, Math.min(innerWidth - buttonWidth - 6, screen.x + 5));
    const y = Math.max(8, Math.min(innerHeight - buttonHeight - 55, screen.y - buttonHeight / 2));
    const position = `${Math.round(x)},${Math.round(y)}`;
    if (position !== lastPosition) {
      lastPosition = position; launch.style.left = Math.round(x) + 'px'; launch.style.top = Math.round(y) + 'px';
    }
  });
  const dialog = document.createElement('dialog'); dialog.className = 'map-dialog';
  dialog.setAttribute('aria-labelledby', 'map-title');
  dialog.innerHTML = `
    <div class="map-head"><h2 id="map-title">寄り道の地図</h2><button type="button" class="map-close" aria-label="閉じる">×</button></div>
    <p class="map-intro">現在地・寄り道先・目的地の位置関係を確認できます。</p>
    <label class="map-select-label">寄り道先<select class="map-select"></select></label>
    <div class="map-canvas" role="region" aria-label="寄り道の位置関係"></div>
    <p class="map-error" role="status" hidden></p>
    <div class="map-legend"><span>${MAP_ICONS.origin} 出発地点</span><span>${MAP_ICONS.place} 寄り道先</span><span>${MAP_ICONS.destination} 目的地</span></div>
    <button type="button" class="map-shared-refresh">共有写真を更新</button>
    <p class="map-shared-status" role="status"></p>
    <p class="map-summary"></p>
    <p class="map-note map-line-note">徒歩経路を自動で読み込みます。点線は位置関係の目安です。</p>
    <button type="button" class="map-route-request" hidden>経路を再取得</button>
    <div class="map-route-consent" hidden>
      <p>現在地を使った徒歩経路の計算には、現在地・寄り道先・目的地の座標を FOSSGIS に送信します。リクエストは同サービスのログに保存されます。この画面を開いている間の経路取得を許可しますか？</p>
      <button type="button" class="map-route-confirm">許可して表示</button>
      <button type="button" class="map-route-cancel">キャンセル</button>
    </div>
    <p class="map-route-status" role="status" hidden></p>
    <p class="map-note">徒歩経路データ © OpenStreetMap contributors · <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener noreferrer">FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">地図を修正</a></p>
    <div class="map-actions">
      <button type="button" class="map-all">全候補を見る</button>
      <button type="button" class="map-plan">目的地を設定</button>
      <button type="button" class="map-open">このカードを見る</button>
    </div>
    <a class="map-directions" target="_blank" rel="noopener noreferrer">徒歩経路を外部地図で確認 ↗</a>
    <p class="map-note">地図背景の取得時に表示範囲が OpenStreetMap に伝わります。外部経路を開くと、出発地点・寄り道先・目的地の座標が Google に送信されます。</p>`;
  document.body.append(dialog);
  const removeDialog = document.createElement('dialog');
  removeDialog.className = 'photo-remove-dialog'; removeDialog.setAttribute('aria-labelledby', 'photo-remove-title');
  removeDialog.innerHTML = `<h2 id="photo-remove-title">投稿の削除・非表示</h2>
    <p class="photo-remove-name"></p>
    <p>投稿の削除は Supabase の管理画面で管理者が行います。</p>
    <div class="photo-remove-actions"><button type="button" class="photo-remove-cancel">戻る</button>
    <a class="photo-remove-link" href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer">Supabase 管理画面へ</a></div>`;
  document.body.append(removeDialog);
  removeDialog.querySelector('.photo-remove-cancel').addEventListener('click', () => removeDialog.close());
  removeDialog.querySelector('.photo-remove-link').addEventListener('click', () => removeDialog.close());
  for (const event of ['keydown', 'keyup', 'wheel']) removeDialog.addEventListener(event, e => e.stopPropagation());
  const q = s => dialog.querySelector(s), select = q('.map-select'), canvas = q('.map-canvas');
  const error = q('.map-error'), summary = q('.map-summary'), directions = q('.map-directions');
  for (const p of places) select.add(new Option(p.name, p.id));
  let chosen = places[0]?.id, map = null, L = null, markers = [], lines = [], baseMarkers = [], sharedMarkers = [];
  let routeKey = '', routeResult = null, controller = null, lastRequest = 0;
  let routeTimer = null, attempted = false, locationAllowed = false;
  const routeCache = new Map(), requestButton = q('.map-route-request'), consent = q('.map-route-consent');
  const routeStatus = q('.map-route-status'), lineNote = q('.map-line-note');
  const routeMessage = text => { routeStatus.textContent = text; routeStatus.hidden = !text; };
  function routeUrl() {
    return walkingRouteUrl(app.data.origin, selected()?.data.point, goal.destinationPoint);
  }
  function resetRoute(key) {
    if (key === routeKey) return;
    controller?.abort(); controller = null; clearTimeout(routeTimer); routeTimer = null;
    routeKey = key; routeResult = null; attempted = false;
    consent.hidden = true; requestButton.hidden = true; routeMessage('');
    lineNote.textContent = '徒歩経路を自動で読み込みます。点線は位置関係の目安です。';
  }
  function scheduleRoute() {
    if (!dialog.open || !routeKey || routeResult || controller || attempted || routeTimer) return;
    if (app.data.origin?.here && !locationAllowed) {
      consent.hidden = false;
      lineNote.textContent = '現在地を使う徒歩経路は、座標の送信を許可すると表示します。';
      return;
    }
    const key = routeKey;
    routeTimer = setTimeout(() => { routeTimer = null; loadRoute(key); }, Math.max(0, 1100 - (Date.now() - lastRequest)));
  }
  const selected = () => places.find(p => p.id === chosen);
  const point = p => [p.lat, p.lng];
  const tell = msg => { error.textContent = msg; error.hidden = !msg; };
  function route() {
    const p = selected(), origin = app.data.origin, dest = goal.destinationPoint;
    if (!p) return [];
    return routePoints(origin, p.data.point, dest);
  }
  function tooltip(layer, label) {
    const el = document.createElement('span'); el.textContent = label;
    layer.bindTooltip(el);
  }
  function clearLayer(list) { for (const layer of list) layer.remove(); list.length = 0; }
  function draw(fit = false, all = false) {
    const p = selected(), points = route(), origin = app.data.origin, dest = goal.destinationPoint;
    if (!p) return;
    resetRoute(routeUrl());
    scheduleRoute();
    const from = p.data.walkMinutes, plan = goal.breakdown(p.id);
    const startName = origin?.here ? '現在地' : '奈良公園';
    const walkTo = routeResult ? routeMinutes(routeResult.legs[0].seconds) : plan?.walkTo ?? from;
    const walkOn = routeResult?.legs[1] ? routeMinutes(routeResult.legs[1].seconds) : plan?.walkOn;
    summary.textContent = `${startName} → ${p.name}` +
      (dest ? ` → ${goal.label}` : '') +
      (Number.isFinite(walkTo) ? ` · 行き 約${walkTo}分` : '') +
      (plan ? ` · 滞在 約${plan.stay}分` : '') +
      (Number.isFinite(walkOn) ? ` · 目的地まで 約${walkOn}分` : '');
    if (routeResult && plan && Number.isFinite(walkTo) && Number.isFinite(walkOn)) {
      const total = walkTo + plan.stay + walkOn, slack = Math.ceil(goal.left) - total;
      summary.textContent += ` · 合計 約${total}分 · ${slack < 0 ? '不足' : '余裕'} 約${Math.abs(slack)}分`;
    }
    const href = walkingDirections(origin, p.data.point, dest);
    directions.hidden = !href; if (href) directions.href = href;
    q('.map-plan').textContent = dest ? '条件を変更' : '目的地を設定';
    if (!map) return;
    clearLayer(markers); clearLayer(lines); clearLayer(baseMarkers); clearLayer(sharedMarkers);
    q('.map-shared-status').textContent = app.data.sharedPhotoStatus ||
      '📷 共有写真 ' + (app.data.sharedPhotos?.length || 0) + '件';
    const colors = { origin: '#1a73e8', place: '#855432', destination: '#d93025' };
    function icon(kind, active = false) {
      const size = kind === 'destination' ? [32, 42] : kind === 'origin' ? [28, 28] : active ? [38, 38] : [30, 30];
      const anchor = kind === 'destination' ? [16, 40] : [size[0] / 2, size[1] / 2];
      return L.divIcon({ className: 'map-symbol' + (active ? ' map-symbol-selected' : ''),
        html: MAP_ICONS[kind], iconSize: size, iconAnchor: anchor });
    }
    for (const item of points.filter(x => x.kind !== 'place')) {
      const layer = L.marker(point(item), { icon: icon(item.kind), title: item.kind === 'origin' ? startName : goal.label }).addTo(map);
      tooltip(layer, item.kind === 'origin' ? startName : goal.label); baseMarkers.push(layer);
    }
    for (const place of places) {
      const active = place.id === chosen;
      const layer = L.marker(point(place.data.point), { icon: icon('place', active), title: place.name }).addTo(map);
      tooltip(layer, place.name);
      layer.on('click', () => { chosen = place.id; select.value = chosen; tell(''); draw(true); });
      markers.push(layer);
    }
    for (const photo of app.data.sharedPhotos || []) {
      const content = document.createElement('div'); content.className = 'shared-photo-popup';
      const title = document.createElement('strong'); title.textContent = photo.name; content.append(title);
      const image = document.createElement('img'); image.src = photo.image; image.alt = photo.name; image.loading = 'lazy'; content.append(image);
      if (photo.comment) { const text = document.createElement('p'); text.textContent = photo.comment; content.append(text); }
      const manage = document.createElement('button'); manage.type = 'button';
      manage.className = 'shared-photo-manage'; manage.textContent = '削除・非表示';
      manage.addEventListener('click', () => {
        removeDialog.querySelector('.photo-remove-name').textContent = '場所：' + photo.name;
        removeDialog.showModal();
      });
      content.append(manage);
      const note = document.createElement('small'); note.textContent = '削除は管理者が Supabase で行います。';
      content.append(note);
      const layer = L.marker([photo.lat, photo.lng], { title: photo.name,
        icon: L.divIcon({ className: 'shared-photo-pin', html: '📷', iconSize: [30, 30] }) }).addTo(map);
      layer.bindPopup(content); sharedMarkers.push(layer);
    }
    if (routeResult) {
      lines.push(L.polyline(routeResult.line.map(point), { color: '#2865ce', weight: 5, opacity: 0.9, interactive: false }).addTo(map));
      routeResult.snapped.forEach((p, i) => {
        if (validPoint(p) && points[i] && routeResult.snaps[i] > 15)
          lines.push(L.polyline([point(points[i]), point(p)], { color: '#655e54', weight: 3, dashArray: '4 5', interactive: false }).addTo(map));
      });
    } else for (let i = 1; i < points.length; i++) {
      lines.push(L.polyline([point(points[i-1]), point(points[i])], { color: i === 1 ? colors.place : colors.destination,
        weight: 3, dashArray: '7 7', interactive: false }).addTo(map));
    }
    if (fit) {
      const bounds = all ? points.filter(x => x.kind !== 'place').map(point).concat(places.map(x => point(x.data.point)),
        (app.data.sharedPhotos || []).map(point)) :
        points.map(point).concat(routeResult ? routeResult.line.map(point) : []);
      if (bounds.length) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
    }
  }
  async function open() {
    const current = app.state.inFlow ? app.state.front : app.state.place;
    if (places.some(p => p.id === current.id)) chosen = current.id;
    select.value = chosen; tell(''); dialog.showModal(); draw(); app.emit('load-shared-photos');
    try {
      L = await loadLeaflet();
      if (!dialog.open) return;
      if (!map) {
        map = L.map(canvas, { scrollWheelZoom: false }).setView([34.68556, 135.84333], 14);
        const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        tiles.on('tileerror', () => tell('地図背景を読み込めません。位置関係と徒歩経路リンクは利用できます。'));
        tiles.on('tileload', () => { if (error.textContent.startsWith('地図背景')) tell(''); });
        L.control.scale({ imperial: false }).addTo(map);
      }
      map.invalidateSize(); draw(true);
    } catch (e) { tell('地図を読み込めません。徒歩経路リンクをご利用ください。'); }
  }
  launch.addEventListener('click', open);
  app.on('open-shared-map', async id => {
    await open();
    const photo = app.data.sharedPhotos?.find(p => p.id === id);
    if (!map || !photo) return;
    map.setView([photo.lat, photo.lng], 16);
    const index = app.data.sharedPhotos.indexOf(photo);
    sharedMarkers[index]?.openPopup();
  });
  q('.map-close').addEventListener('click', () => dialog.close());
  select.addEventListener('change', () => { chosen = select.value; tell(''); draw(true); });
  q('.map-all').addEventListener('click', () => draw(true, true));
  q('.map-shared-refresh').addEventListener('click', () => app.emit('refresh-shared-photos'));
  app.on('shared-photos', () => { if (dialog.open) draw(); });
  requestButton.addEventListener('click', () => { attempted = false; requestButton.hidden = true; scheduleRoute(); });
  q('.map-route-cancel').addEventListener('click', () => { consent.hidden = true; });
  q('.map-route-confirm').addEventListener('click', () => {
    locationAllowed = true;
    consent.hidden = true;
    scheduleRoute();
  });
  async function loadRoute(key) {
    if (!dialog.open || key !== routeKey || controller || (app.data.origin?.here && !locationAllowed)) return;
    attempted = true; requestButton.hidden = true;
    const expectedLegs = goal.destinationPoint ? 2 : 1;
    const placeId = chosen;
    let result = routeCache.get(key);
    if (!result) {
      const request = new AbortController(); controller = request; lastRequest = Date.now();
      const timer = setTimeout(() => request.abort(), 12000);
      routeMessage('徒歩経路を取得中です…');
      try {
        const response = await fetch(key, { signal: request.signal });
        if (!response.ok) throw new Error('route unavailable');
        result = readWalkingRoute(await response.json(), expectedLegs);
        if (!result) throw new Error('route not found');
        if (routeCache.size >= 20) routeCache.delete(routeCache.keys().next().value);
        routeCache.set(key, result);
      } catch (e) {
        if (dialog.open && routeKey === key) {
          routeMessage('経路を取得できませんでした。再取得するか、外部地図をご利用ください。');
          requestButton.hidden = false;
        }
        return;
      } finally { clearTimeout(timer); if (controller === request) controller = null; }
    }
    if (!dialog.open || routeKey !== key) return;
    routeResult = result; requestButton.hidden = true;
    if (goal.destinationPoint && result.maxSnap <= 80) goal.setWalkingRoute(placeId, result.legs);
    lineNote.textContent = '青線は道路データに基づく徒歩経路の目安です。' +
      (result.maxSnap > 15 ? '灰色の点線部分の接続時間は含みません。' : '') +
      (goal.destinationPoint && result.maxSnap <= 80 ? 'この候補の時間判定を経路データで更新しました。' : '候補一覧の時間判定は概算のままです。');
    const distances = result.legs.map((l, i) => `${i === 0 ? '行き' : '目的地まで'} 約${routeMinutes(l.seconds)}分・${Math.round(l.distance)}m`);
    routeMessage(`徒歩の目安 · ${distances.join(' / ')}` + (result.maxSnap > 80 ? '。地点から道路までの接続時間は含まれない場合があります。' : ''));
    draw(true);
  }
  dialog.addEventListener('close', () => {
    controller?.abort(); controller = null; clearTimeout(routeTimer); routeTimer = null;
    if (!routeResult) attempted = false;
    if (app.data.origin?.here) { locationAllowed = false; routeKey = ''; routeResult = null; attempted = false; }
    consent.hidden = true;
  });
  q('.map-plan').addEventListener('click', () => { dialog.close(); app.emit('open-planner'); });
  q('.map-open').addEventListener('click', () => {
    if (chosen && app.open(chosen)) dialog.close();
    else tell('現在の条件では選べません。寄り道条件を確認してください。');
  });
  for (const event of ['keydown', 'keyup', 'wheel']) dialog.addEventListener(event, e => e.stopPropagation());
  for (const event of ['walk', 'goal', 'origin']) app.on(event, () => { if (dialog.open) draw(true); });
}
