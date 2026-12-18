// parts/arrival.js: you have to be there. When the visitor's real position is at one of the places, a light swells
// up from under the pile and covers it; when it fades, that place's pile is in hand with a few more cards behind
// the cover: one line each, left by "someone who was here". Whoever is not there sees none of it: only small hollow
// dots on the covers in the ring, after 「9 PHOTOS」, that fill in once the place has been reached.
// There is no server, so there are no real "others": the lines are the sample posts of nara-echo (see NOTES), and
// every card says so: the 「サンプル」 its name begins with is printed as a stamp (paper on ink), the largest thing on the
// paper under the line. Nothing here is passed off as a real visitor.
// Needs: origin (the position, and how exact it is). Listens to: 'origin', 'mode', 'tick', 'draw'.
// Uses from the core: app.pile.add / app.pile.repaint (cards of its own in a pile), app.open(id, at), app.cover.draw.
// Gives the other parts: app.data.arrival = { has(id) } and the event 'arrival' with { id } at the moment of unlocking.
// Address bar (so that someone who is not in Nara can see all of it):
//   ?lat=..&lng=..   pretend to stand there (this is origin's own parameter). Not remembered.
//   ?arrived=<id>    play the arrival at that place whatever the position is, every time the page opens. Not remembered.
//   ?arrived=none    never arrive, and forget nothing: the page as a visitor far away sees it.
// Only an arrival found by the device's real position is remembered (localStorage), and then never played twice.
export default { name: 'arrival', needs: ['origin'], setup };

// ---- "how near is there": the one thing the author still wants to think about. Change RADIUS_SCALE and nothing else.
// The radius of each place, in metres: unlockRadiusM, copied as it stands from nara-echo/src/backend/seed.ts.
const RADIUS_M = { 'kyobate-station': 80, 'irie-photo-museum': 80, 'shiga-naoya-house': 60, 'futaiji': 100 };
const RADIUS_SCALE = 1;     // 2 = twice as easy to count as "there"
// The device's own error is added to the radius, up to this many metres. The same rule as withinUnlockRange in
// nara-echo/src/lib/geo.ts:  dist <= radiusM + Math.min(Math.max(accuracyM, 0), 50)
const ACC_MAX = 50;

// Where the places are: lat / lng copied as they stand from nara-echo/src/backend/seed.ts. (parts/walk.js has the
// same four lines: parts do not import each other.)
const LAT_LNG = {
  'kyobate-station': [34.66986, 135.82883],
  'irie-photo-museum': [34.67559, 135.84542],
  'shiga-naoya-house': [34.67778, 135.84363],
  'futaiji': [34.69478, 135.81252],
};
// Straight-line distance in metres (haversine). The third copy of these few lines (origin.js, walk.js), for the same reason.
function distanceM(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

// What was left at each place: [body, authorName] of every entry of SEED_ECHOES in nara-echo/src/backend/seed.ts,
// copied as they stand and in the same order (category, scene, daysAgo and likes are not used). That file says of them:
//   「すべてテスト用のサンプル投稿（実在の利用者の投稿ではありません）」
// They are samples, and the name printed on each card (サンプル旅人…) is what tells the visitor so: never cut it.
// The first word of every name, SAMPLE, is printed as a stamp so that it still reads in a small screenshot; a name
// that did not begin with it would get the stamp all the same.
const SAMPLE = 'サンプル';
const NOTES = {
  'kyobate-station': [
    ['駅舎の木の柱を触ってみてください。思っていたよりずっと温かい色でした。', 'サンプル旅人A'],
    ['ここから北へ歩くと、ならまちの古い町家が少しずつ増えていきます。地図を閉じて歩くのがおすすめ。', 'サンプル旅人B'],
    ['夕方、駅舎の窓に西日が差し込む時間がいちばんきれいでした。', 'サンプル旅人C'],
  ],
  'irie-photo-museum': [
    ['白黒写真の中の奈良が、外に出ると色つきで続いていて不思議な気持ちに。', 'サンプル旅人D'],
    ['月曜は休館なので注意。開館日に、時間に余裕を持って来るのがいいです。', 'サンプル旅人E'],
  ],
  'shiga-naoya-house': [
    ['サンルームの光が本当に柔らかい。ここで小説を書いていたのか…と想像してしまう。', 'サンプル旅人F'],
    ['庭側の縁側から見る木々がおすすめ。座って少しぼーっとしてみて。', 'サンプル旅人G'],
    ['靴を脱いで上がるので、脱ぎやすい靴で来ると楽です。', 'サンプル旅人H'],
  ],
  'futaiji': [
    ['本堂の前、花越しに屋根を見上げる角度が好きでした。', 'サンプル旅人I'],
    ['観光客がほとんどいなくて、鳥の声だけが聞こえる時間があった。', 'サンプル旅人J'],
  ],
};
const IDS = Object.keys(NOTES);

const KEY = 'nara-cards.arrival';   // localStorage: the ids of the places already reached, as a JSON array
const AT = 1;               // where the cards go in the pile: 1 = right behind the cover photo
const CALM = 0.9;           // seconds the pile must have been left alone before the light starts
const AFTER_INTRO = 2.4;    // not before the opening animation has settled
const HINT = true;          // the small dots on the covers in the ring (false = no sign at all that something waits)
const TAKE_OVER = true;     // arriving while another place is in hand swaps the pile for the place reached (only if the visitor has not been to the ring since)
const RISE = 0.5, GONE = 2.5;   // the light: seconds to its brightest, and when it is put away

function setup(app) {
  const { THREE, scene } = app, { clamp, ease, lerp } = app.math, Q = app.params;

  // ---- what is unlocked, and what is waiting to be
  const unlocked = new Set();
  let pending = null;       // the place reached, its light not yet played
  let mayTake = false;      // may the light swap the pile in hand? (only while the visitor has stayed in the pile since arriving)
  let ready = false;        // are the fonts for the lines here?
  let calm = 0, playing = false, T = 0, fired = false, dud = false, wait = 0;
  // a test address: no memory, no position. (An id nobody knows counts as not written at all.)
  const forced = Q.get('arrived') === 'none' || IDS.includes(Q.get('arrived')) ? Q.get('arrived') : null;
  const sim = forced !== null || (Q.has('lat') && Q.has('lng'));   // not a real arrival: never remembered
  let stored = false;
  if (forced === null) {
    try {
      const list = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(list)) for (const id of list) if (IDS.includes(id)) { unlocked.add(id); stored = true; }
    } catch (e) { /* no storage, or not ours: start with nothing */ }
  } else if (IDS.includes(forced)) { pending = forced; mayTake = true; }

  // ---- the cards: a dark window with one line in it, and on the paper under it who said so. Nothing else.
  const cardsOf = (id) => NOTES[id].map(([body, who]) => ({ at: AT, note: who, paint: (c, pl, kit) => face(c, pl, kit, body, who) }));
  function face(c, pl, kit, body, who) {
    c.beginPath(); c.roundRect(36, 36, 828, 940, 26);
    c.fillStyle = pl.tint; c.fill();
    c.globalAlpha = 0.72; c.fillStyle = kit.INK; c.fill(); c.globalAlpha = 1;
    if (!ready) return;     // the Japanese fonts arrive in slices: print nothing rather than the wrong face
    const n = Array.from(body).length, size = n <= 24 ? 58 : n <= 36 ? 50 : 44, lh = size * 1.75;
    c.font = `700 ${size}px "Noto Serif JP"`; c.fillStyle = kit.PAPER;
    c.globalAlpha = 0;      // set it once unseen to learn how many lines it takes, then centre the block in the window
    const lines = Math.round(kit.wrap(c, body, 108, 0, 684, lh) / lh);
    c.globalAlpha = 1;
    kit.wrap(c, body, 108, 506 - (lines - 1) * lh / 2 + size * 0.36, 684, lh);
    // who said so, on the paper: 「サンプル」 as a stamp, then the rest of the name. The same characters in the same order.
    const rest = who.startsWith(SAMPLE) ? who.slice(SAMPLE.length) : who;
    c.font = '700 50px "Noto Sans JP"';
    const w = c.measureText(SAMPLE).width;
    c.fillStyle = kit.INK; c.beginPath(); c.roundRect(58, 1078, w + 44, 84, 12); c.fill();
    c.fillText(rest, 58 + w + 44 + 22, 1138);
    c.fillStyle = kit.PAPER; c.fillText(SAMPLE, 80, 1138);
  }
  for (const id of unlocked) app.pile.add(id, cardsOf(id));   // reached on an earlier visit: there from the first deal
  const all = IDS.flatMap((id) => NOTES[id].flat()).join('');
  Promise.race([app.loadText(all), new Promise((res) => setTimeout(res, 4000))]).catch(() => {}).then(() => { ready = true; app.pile.repaint(); });

  // ---- the hint: right above 「9 PHOTOS」 on a cover, one small dot per line that waits there. Hollow until reached.
  // (They sit in the strip of paper between the photo and that label, at the left edge: x 58 … 136, y 998 … 1014.
  // Nothing else prints there, with time-card on either: its two lines keep to x 250 … 626.)
  if (HINT) app.cover.draw((c, place, kit) => {
    const notes = NOTES[place.id];
    if (!notes) return;
    const on = unlocked.has(place.id);
    c.fillStyle = c.strokeStyle = kit.INK; c.lineWidth = 2.5; c.globalAlpha = on ? 0.85 : 0.4;
    notes.forEach((_, i) => { c.beginPath(); c.arc(66 + i * 28, 1006, on ? 8 : 6.75, 0, Math.PI * 2); if (on) c.fill(); else c.stroke(); });
    c.globalAlpha = 1;
  });

  // ---- is the visitor there? Only a real position counts (here), never the Nara Park default.
  const radius = (id) => RADIUS_M[id] * RADIUS_SCALE;
  const slack = (o) => Math.min(Math.max(+o.accuracy || 0, 0), ACC_MAX);
  const metres = (o, id) => distanceM(o, { lat: LAT_LNG[id][0], lng: LAT_LNG[id][1] });
  function check(o) {
    if (forced !== null || !o || !o.here || pending) return;
    let best = null, bestD = Infinity;
    for (const id of IDS) {
      const d = metres(o, id);
      if (!unlocked.has(id) && d <= radius(id) + slack(o) && d < bestD) { best = id; bestD = d; }
    }
    if (best) { pending = best; mayTake = !app.state.inFlow; }
  }
  if (app.data.origin) check(app.data.origin);
  app.on('origin', check);
  app.on('mode', ({ inFlow }) => { if (inFlow) mayTake = false; });   // once the visitor has gone to choose, the pile is theirs
  app.on('turn', () => { calm = 0; });                                // a photo just thrown out or pulled back: the hand is still busy
  // Is the visitor in the middle of something on the pile? A hand on a card, a card held close, a card turned over
  // to read its back, or the pile still sliding to the next photo. The light never starts, and never swaps the
  // pile, while any of these is so: it waits (state.flipped is the core's; the rest were always there). Nor while the
  // end point's card (parts/goal.js) is in hand: the light would play behind it, unseen.
  const busy = (state) => (app.data.goal && app.data.goal.inHand) || state.dragging || state.zoom >= 0.05 || state.flipped || Math.abs(state.deck - Math.round(state.deck)) > 0.02;

  // ---- the light: two soft discs. bloom swells over the pile; floor waits under the cover in the ring.
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    // solid out to half the radius (past the card's corners, so at its brightest nothing of the pile shows), then fading to nothing at the rim
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,1)'); r.addColorStop(0.75, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    // no mipmaps: the disc on the floor is seen almost edge-on, where small mip levels would smear it
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
  })();
  const light = () => new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, opacity: 0 });
  const bloom = new THREE.Mesh(new THREE.PlaneGeometry(app.card.H * 2.2, app.card.H * 2.2), light());
  // (three.js sorts by the top-level group's renderOrder first: every card is a group of its own, at up to 100.
  // So the bloom gets a group too, above them all; alone, it would be drawn before the cards and end up behind them.)
  const over = new THREE.Group(); over.renderOrder = 200; over.add(bloom); bloom.visible = false; scene.add(over);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(app.card.W * 0.8, app.card.W * 0.8), light());
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = 40; floor.visible = false; scene.add(floor);
  const WHITE = new THREE.Color(1, 1, 1);
  let lum = 0, size = 0.15, sizeV = 0, lift = 0;   // the bloom's brightness, scale (and its speed), and how far it has risen (0 … 1)

  // the brightest frame, once: this is where the pile is swapped, hidden by the light
  function unlock() {
    const id = pending;
    unlocked.add(id); app.pile.add(id, cardsOf(id)); app.open(id, AT);
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([8, 60, 14]); } catch (e) { /* no vibration: nothing lost */ }
    if (!sim) { try { localStorage.setItem(KEY, JSON.stringify([...unlocked])); stored = true; } catch (e) { /* private mode: it will simply play again next time */ } }
    app.cover.repaint(); app.emit('arrival', { id });
    pending = null;
    if (app.data.origin) check(app.data.origin);
  }

  // Everything is counted in the frame's own dt (no setTimeout), so __cards.advance(seconds) moves it too.
  app.on('tick', ({ dt, state }) => {
    if (!playing) {
      if (wait > 0) { wait -= dt; calm = 0; return; }
      if (!pending) return;
      const quiet = ready && state.time > AFTER_INTRO && !state.inFlow && state.flow < 0.02 && !busy(state)
        && (state.place.id === pending || (TAKE_OVER && mayTake));
      calm = quiet ? calm + dt : 0;
      if (calm > CALM) { playing = true; T = 0; fired = dud = false; lum = 0; size = 0.15; sizeV = 0; lift = 0; }
      return;
    }
    T += dt;
    if (T < RISE) {                               // a point of light rises from the foot of the pile and swells over it
      const k = T / RISE;
      lum = k * k; lift = ease(k); size = lerp(0.15, 1.25, k * k * k);
      return;
    }
    if (!fired) {
      fired = true; lum = 1; lift = 1; size = 1.25; sizeV = 0;
      // a hand on the card, a card held close or turned over, or the ring opened in the meantime: not now. The light just goes, and waits again.
      if (busy(state) || state.inFlow) dud = true; else unlock();
    }
    lum *= Math.exp(-(dud ? 8 : 3) * dt);
    // the disc settles from 1.25 to 1 on an under-damped spring (k 60, damping ratio 0.55): one soft overshoot
    for (let n = Math.ceil(dt / 0.008), h = dt / n, i = 0; i < n; i++) { sizeV += ((1 - size) * 60 - sizeV * 2 * Math.sqrt(60) * 0.55) * h; size += sizeV * h; }
    if (T > GONE || (dud && lum < 0.01)) { playing = false; lum = 0; calm = 0; if (dud) wait = 1.5; }
  });

  app.on('draw', ({ state }) => {
    bloom.visible = playing && lum > 0.002;
    if (bloom.visible) {
      bloom.position.set(0, lerp(-app.card.H / 2, 0.05, lift), 2.0);
      bloom.quaternion.copy(app.camera.quaternion);           // always facing the lens
      bloom.scale.setScalar(size);
      bloom.material.opacity = clamp(lum * 1.6);              // held at full for the brightest moments, so the swap is never seen
      bloom.material.color.copy(app.accent).lerp(WHITE, 0.5 + 0.5 * clamp(lum * 1.6));
    }
    // in the ring: a small pool of light breathing on the floor under the cover of the place reached. No words.
    const k = pending && !playing ? ease(state.flow) : 0;
    floor.visible = k > 0.01;
    if (floor.visible) {
      const a = app.ring.angle(pending), R = app.ring.radius;
      floor.position.set(Math.sin(a) * R, state.floorY + 0.01, Math.cos(a) * R + app.ring.z);
      floor.material.opacity = k * (0.35 + 0.2 * Math.sin(state.time * 2.2));
      floor.material.color.copy(app.accent).lerp(WHITE, 0.5);
    }
  });

  // ---- for the other parts, and for looking around (window.__cards.arrival)
  app.data.arrival = { has: (id) => unlocked.has(id) };
  app.debug('arrival', () => {
    const o = app.data.origin;
    return {
      ready, radius: Object.fromEntries(IDS.map((id) => [id, radius(id)])),
      distance: o && o.here ? Object.fromEntries(IDS.map((id) => [id, Math.round(metres(o, id))])) : null,
      slack: o ? slack(o) : 0, unlocked: [...unlocked], pending, playing: playing ? +T.toFixed(2) : 0, light: +lum.toFixed(3), stored,
      notes: Object.fromEntries(IDS.map((id) => [id, NOTES[id].length])),
    };
  });
}
