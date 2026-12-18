// parts/goal.js: 終点の一枚. Where the day ends and by when, set with a card instead of a form.
// The card is not in the picture until it is asked for. What is there, in 3D Flow, is a mark on the floor, made of
// the same things as the arc (parts/arc.js): a bead of light on the rim of the wheel, a little to the left of the
// foot of the cover in front, with a line or two of small type under it, like 「徒歩 約14分 / 奈良公園から」 beside it.
//   · no end point: a thin empty ring of light and, very light, 「終点」.
//   · an end point: the ring is filled, a warm bead, and the name of the end point under it.
//   · an end point and a time: over the name, 「あと 90分」, the minutes to the deadline (what the back of the card says).
// Tap the mark (or press G) and the card rises out of it, off the floor and into your hand: it is a pile like any
// other. Turning it left / right changes the end point, a tap flips it, and on the back left / right changes the
// time. A tap anywhere else lets it sink back to the floor and into the mark, and only then is the choice kept.
// No end point is the default, and then nothing else on the page changes.
// An end point alone is a setting too: the time is 「時刻なし」 until the visitor turns the back to one. With no
// time nothing is greyed, nothing changes colour and nothing comes by itself.
// Once an end point is set, a place you can no longer fit in (walk there + stay + walk on to the end point is more
// than the time left) has the photo on its cover drained of colour and darkened. The paper edge with the name and
// the photographer's credit is never touched.
// This part does not change the room's colour or call the card by itself: parts/goal-reminder.js does (needs goal).
// Needs: walk (place.data.walkMinutes), and through it origin (app.data.origin). It reads app.data.arc when the arc
// is running (where "in front" is on the rim, and how bright the rim is), and manages without it when it is not.
// Listens to: 'tick' 'draw' 'resize' 'mode' 'place' 'origin' 'walk' 'order'.
// Gives the other parts: app.data.goal and the event 'goal' (see "what the other parts get", near the end of setup),
// and place.data.goalNeed (minutes: walk there + stay + walk on to the end point) on each of the four places.
// Address bar (all of these switch to a test clock; nothing is then read from or written to this device):
//   ?goal=jr-nara|kintetsu-nara|todaiji|kasuga|shin-omiya|origin   &left=<minutes left, 90 if absent; none = no time>
//   ?goal=off (no end point, and the one kept on this device is not read)   ?now=HH:MM   ?rate=60 (1 s = 1 min)
//   ?hand / ?hand=back: open with the card already in hand (for screenshots).
// The card is this part's own flat mesh, not one of the core's cards: it has no bend, no gloss, no reflection.
import { routeMinutes } from '../core/walking-route.js';
export default { name: 'goal', needs: ['walk'], setup };

// The end points to choose from: id / label / lat / lng copied as they stand from
// surprise-card/src/lib/destinations.ts, which says of them:
//   座標は 2026-11 に日本語版Wikipediaの記載で確認。駅は駅の代表地点で、出入口とは50〜100mずれることがある
// The last one, 「出発地に戻る」, has no coordinates of its own: it is wherever the walk started (app.data.origin).
const DEST = [
  { id: 'jr-nara', label: 'JR奈良駅', lat: 34.68066, lng: 135.81902 },
  { id: 'kintetsu-nara', label: '近鉄奈良駅', lat: 34.68444, lng: 135.82742 },
  { id: 'todaiji', label: '東大寺（大仏殿）', lat: 34.68897, lng: 135.83983 },
  { id: 'kasuga', label: '春日大社', lat: 34.68139, lng: 135.84833 },
  { id: 'shin-omiya', label: '近鉄新大宮駅', lat: 34.68545, lng: 135.81151 },
  { id: 'origin', label: '出発地に戻る' },
];
const STACK = [null, ...DEST];   // the pile in hand: 「なし」 first, then the end points
// The four places: lat, lng and stayMin (minutes one stays) copied from nara-echo/src/backend/seed.ts.
// (parts/walk.js has the same coordinates: parts do not import each other, so each keeps its own copy.)
const SPOT = {
  'noborioji': [34.68352, 135.8333, 15, 5],
  'sarusawa': [34.68144, 135.83096, 15, 5],
  'ukimido': [34.6799849, 135.8385572, 15, 5],
  'yoshikien': [34.685455, 135.836368, 30, 10],
  'isuien': [34.685646, 135.837674, 40, 15],
  'kyobate-station': [34.66986, 135.82883, 20, 5],
  'irie-photo-museum': [34.67559, 135.84542, 50, 15],
  'shiga-naoya-house': [34.67778, 135.84363, 40, 15],
  'futaiji': [34.69478, 135.81252, 30, 10],
};
// The same estimate as parts/walk.js: straight-line distance × 1.3 ÷ 80 m a minute, rounded, never less than 1.
function distanceM(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const walk = (a, b) => Math.max(1, Math.round(distanceM(a, b) * 1.3 / 80));

// Copied from the core so that this card looks and moves like the others (parts cannot import the core):
// core/faces.js: the paper and ink colours, the card face of 900 × 1260 and the photo's window on it.
const PAPER = '#f2eadb', INK = '#231f1a', CW = 900, CH = 1260, PH = { x: 36, y: 36, w: 828, h: 940, r: 26 };
const DUSK = ['#2a1e4a', '#b8425a', '#ff8a3c'];   // the sky in the card's window: indigo, rose, orange
const KEY = 'naracards.goal.v1';
const MIN = 60000, GRACE = 30;                    // a deadline more than GRACE minutes past is forgotten
const BACK_TIMES = [30, 60, 90, 120, 150, 180];   // 「出発地に戻る」: minutes from now. 90 is surprise-card's default (loadPrefs)
const TEX = 0.8;                                  // the card's texture is 720 × 1008: the face drawn at 0.8

const pad = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${pad(d.getMinutes())}`; };
const mono = (c, size, ls) => { c.font = `500 ${size}px "IBM Plex Mono"`; c.letterSpacing = `${ls}px`; };
const fit = (c, text, maxW, font, size, min) => { for (;; size -= 2) { c.font = font.replace('#', size); if (size <= min || c.measureText(text).width <= maxW) return size; } };
// a tick on phones as a card lands (not before the visitor has touched the page: a browser refuses then, and says so in the console)
const buzz = () => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(8); } catch (e) {} };
// a small spring, the same one as the core's (core/util.js Spring)
const spring = (x, k, z) => ({ x, v: 0, t: x, c: 2 * Math.sqrt(k) * z,
  step(dt) { const n = Math.ceil(dt / 0.008), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.t - this.x) * k - this.v * this.c) * h; this.x += this.v * h; } } });

function setup(app) {
  const { THREE, camera: cam } = app, { clamp, lerp, smooth, ease, damp } = app.math, Q = app.params, state = app.state;
  const W = app.card.W, H = app.card.H, byId = (id) => DEST.find((d) => d.id === id) || null;
  const spots = app.places.filter((p) => p.kind === 'place' && SPOT[p.id]);
  const ll = (id) => ({ lat: SPOT[id][0], lng: SPOT[id][1] });

  // ---------------------------------------------------------------- the clock
  // Real time, unless the address asks for a test: then it starts at a chosen moment and runs with the animation's
  // own time (so __cards.advance(1) at ?rate=60 is one minute), and the back of the card says 「テスト時刻」.
  const TEST = ['goal', 'left', 'now', 'rate'].some((k) => Q.has(k));
  const RATE = parseFloat(Q.get('rate')) > 0 ? parseFloat(Q.get('rate')) : 1;
  let base = Date.now();
  const asked = /^(\d{1,2}):(\d{2})$/.exec(Q.get('now') || '');
  if (asked) { const d = new Date(); d.setHours(+asked[1], +asked[2], 0, 0); base = d.getTime(); }
  const t0 = state.time;
  const now = () => (TEST ? base + (state.time - t0) * 1000 * RATE : Date.now());

  // ---------------------------------------------------------------- what is set: { dest, at, home } or null
  // at = the deadline (ms), or null: an end point with no time. home = [lat, lng] of the start point at the moment 「出発地に戻る」 was chosen.
  let set = null, stored = false;
  const store = {
    read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    write() { if (TEST) return; try { localStorage.setItem(KEY, JSON.stringify(set)); stored = true; } catch (e) { stored = false; } },
    drop() { stored = false; if (TEST) return; try { localStorage.removeItem(KEY); } catch (e) {} },
  };
  const here = () => app.data.origin;
  if (TEST) {
    const d = byId(Q.get('goal')), left = parseFloat(Q.get('left'));
    if (d) set = { dest: d.id, at: Q.get('left') === 'none' ? null : base + (Number.isFinite(left) ? left : 90) * MIN, home: d.id === 'origin' ? [here().lat, here().lng] : null };
  } else {
    const s = store.read();
    if (s && byId(s.dest) && (s.at === null || Number.isFinite(s.at)) && (s.dest !== 'origin' || (Array.isArray(s.home) && s.home.every(Number.isFinite)))) {
      if (s.at !== null && s.at < now() - GRACE * MIN) store.drop(); else { set = { dest: s.dest, at: s.at, home: s.home || null, quick: !!s.quick }; stored = true; }
    }
  }
  // where an end point is. 「出発地に戻る」 is the start point kept with the setting, or today's start point while choosing.
  const where = (d, s = set) => (d.id !== 'origin' ? d : s && s.dest === 'origin' && s.home ? { lat: s.home[0], lng: s.home[1] } : here());
  // Minutes to walk to an end point from where the visitor is. The start point is found once and not followed, and
  // the pile in hand is where the visitor is heading or standing: take the longer of the two walks, so that the
  // reminder can only come early, never late. (「あなたの一枚」 is not a place: then the start point alone.)
  const backTo = (p) => { const h = state.place; return Math.max(walk(here(), p), h && SPOT[h.id] ? walk(ll(h.id), p) : 0); };

  // ---------------------------------------------------------------- the sums, once a second
  const C = { left: 0, back: 0, slack: 0, phase: 'none', late: {}, need: {}, parts: {} };
  const routeEstimates = new Map();
  const routeKey = (d) => {
    const o = here(), target = d && where(d);
    return o && target ? [o.lat, o.lng, target.lat, target.lng].join('|') : '';
  };
  let sig = '';
  function compute() {
    C.late = {}; C.need = {}; C.parts = {};
    if (set && set.at !== null && (set.at - now()) / MIN < -GRACE && !inHand()) { set = null; store.drop(); }   // long past: forget it
    if (!set) { C.left = C.back = C.slack = 0; C.phase = 'none'; for (const p of spots) delete p.data.goalNeed; }
    else {
      const d = where(byId(set.dest)), timed = set.at !== null;
      C.back = backTo(d); C.left = timed ? (set.at - now()) / MIN : 0; C.slack = timed ? C.left - C.back : 0;
      C.phase = !timed ? 'none' : C.left <= 0 ? 'over' : C.slack <= 0 ? 'last' : 'ok';   // no time: no phase, and no place is late
      // time only: opening hours and closing days are not looked at (nothing here has checked them)
      for (const p of spots) {
        const saved = routeEstimates.get(p.id);
        const route = saved?.key === routeKey(byId(set.dest)) ? saved.legs : null;
        const walkTo = route ? routeMinutes(route[0].seconds) : p.data.walkMinutes;
        const walkOn = route ? routeMinutes(route[1].seconds) : walk(ll(p.id), d);
        const stay = stayFor(p.id), n = walkTo + stay + walkOn;
        C.parts[p.id] = { walkTo, walkOn, stay, source: route ? 'route' : 'estimate' };
        p.data.goalNeed = C.need[p.id] = n; C.late[p.id] = timed && n > C.left;
      }
    }
    const s = set ? `${set.dest}|${set.at}|${C.phase}|${spots.map(p => [C.need[p.id], C.parts[p.id]?.walkTo, C.parts[p.id]?.walkOn, C.parts[p.id]?.source, +C.late[p.id]].join(':')).join('|')}` : '';
    if (s === sig) return;
    sig = s; app.cover.repaint(); app.emit('goal', G);
  }
  function stayFor(id) { return set?.quick ? (SPOT[id][3] ?? 10) : SPOT[id][2]; }

  // ---------------------------------------------------------------- covers of places that no longer fit
  app.cover.draw((c, place) => {
    if (!set || place.kind !== 'place' || !C.late[place.id]) return;
    c.beginPath(); c.roundRect(PH.x, PH.y, PH.w, PH.h, PH.r); c.clip();          // the photo only: name and credit stay as they are
    c.globalCompositeOperation = 'saturation'; c.globalAlpha = 0.85; c.fillStyle = '#808080'; c.fillRect(PH.x, PH.y, PH.w, PH.h);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = 'rgba(10,9,24,.55)'; c.fillRect(PH.x, PH.y, PH.w, PH.h);
  });

  // ---------------------------------------------------------------- the pile in hand: end points, and on the back, times
  let sel = set ? STACK.findIndex((d) => d && d.id === set.dest) : 0;   // which end point is on top (0 = なし)
  let handT = 0, flipT = 0, backMode = false, par = 0, shake = 0;
  const hand = spring(0, 26, 1), xd = spring(sel, 110, 0.86), xt = spring(0, 110, 0.86), flip = { x: 0 };
  const inHand = () => handT === 1;
  // The times offered for one end point, worked out when the card is first turned to it and kept until it is put back
  // (so they do not shift under the finger). cur = the one chosen, was = the one chosen when the pile was made.
  // The first card is always 「時刻なし」 (no time), and it is the one on top unless a time is already kept: a time
  // only counts once the visitor has turned to it and so has seen it.
  let times = {};
  function timesFor(id) {
    if (times[id]) return times[id];
    const t = now(), list = [{ none: true }];
    if (id === 'origin') for (const m of BACK_TIMES) list.push({ min: m });
    else {
      // from "now + the walk there (15 minutes at least)", the first :00 or :30, then every half hour, six cards
      let s = Math.ceil((t + Math.max(walk(here(), byId(id)), 15) * MIN) / MIN) * MIN;
      s += ((30 - new Date(s).getMinutes() % 30) % 30) * MIN;
      for (let i = 0; i < 6; i++) list.push({ at: s + i * 30 * MIN });
    }
    const at = (o) => (o.none ? -Infinity : o.at ?? t + o.min * MIN);
    let cur = 0;
    if (set && set.at !== null) {   // the deadline already kept is one of the cards, and the one on top (for another end point too: changing where does not lose by when)
      cur = list.findIndex((o) => Math.abs(at(o) - set.at) < MIN);
      if (cur < 0) { cur = list.findIndex((o) => at(o) > set.at); if (cur < 0) cur = list.length; list.splice(cur, 0, null); }
      list[cur] = { at: set.at };
    }
    return (times[id] = { list, cur, was: cur });
  }
  const resolve = (o) => (o.none ? null : o.at ?? now() + o.min * MIN);   // null = no time

  function pickUp() {
    if (handT) return false;
    times = {}; sel = set ? STACK.findIndex((d) => d && d.id === set.dest) : 0;
    xd.x = xd.t = sel; xd.v = 0; flipT = 0; handT = hand.t = 1;
    ripT = 0; ripK = 0.55;                           // the mark answers the touch: one small ring spreads from it
    return true;
  }
  // Let the card go back to the floor. Only now does the choice count. Nothing touched = nothing changed.
  function putBack() {
    if (!handT) return;
    handT = hand.t = 0; flipT = 0; xd.t = sel;
    const d = STACK[sel];
    if (!d) { if (set) { set = null; store.drop(); } }
    else {
      const tm = timesFor(d.id);
      if (!(set && set.dest === d.id && tm.cur === tm.was)) {
        const o = here();
        const at = resolve(tm.list[tm.cur]);
        set = { dest: d.id, at: at === null ? null : Math.round(at),
          home: d.id !== 'origin' ? null : set && set.dest === 'origin' && set.home ? set.home : [o.lat, o.lng] };
        store.write();
      }
    }
    compute();
  }
  // one card further (dir = 1) or back: end points on the front, times on the back
  function turnTo(i) {
    const tm = flipT && STACK[sel] ? timesFor(STACK[sel].id) : null, n = tm ? tm.list.length : STACK.length;
    const was = tm ? tm.cur : sel, to = clamp(i, 0, n - 1);
    if (tm) { tm.cur = to; xt.t = to; } else { sel = to; xd.t = to; }
    if (to !== was) buzz();
    return to !== was;
  }
  const step = (dir) => { if (!turnTo((flipT && STACK[sel] ? timesFor(STACK[sel].id).cur : sel) + dir)) (flipT ? xt : xd).v += dir * 3; };
  function tapCard() {
    if (!STACK[sel]) { shake = 1; return; }          // 「なし」 has no back: it only shakes its head
    flipT = flipT ? 0 : 1;
    if (flipT) timesFor(STACK[sel].id);
  }

  // ---------------------------------------------------------------- the card: two flat meshes, taking turns
  const aniso = app.renderer.capabilities.getMaxAnisotropy();
  const scratch = document.createElement('canvas'); scratch.width = CW * TEX; scratch.height = CH * TEX;
  const sx = scratch.getContext('2d');
  // paint a face on the scratch canvas (rounded corners go into the alpha) and send it to the GPU at once
  function bake(t, paint) {
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, scratch.width, scratch.height);
    sx.save(); sx.scale(TEX, TEX); sx.beginPath(); sx.roundRect(0, 0, CW, CH, 48); sx.clip();
    sx.globalAlpha = 1; sx.textAlign = 'left'; sx.letterSpacing = '0px'; paint(sx); sx.restore();
    t.needsUpdate = true; app.renderer.initTexture(t);
  }
  function paintFront(c, i) {
    const d = STACK[i];
    c.fillStyle = PAPER; c.fillRect(0, 0, CW, CH);
    c.save(); c.beginPath(); c.roundRect(PH.x, PH.y, PH.w, PH.h, PH.r); c.clip();
    const g = c.createLinearGradient(0, PH.y, 0, PH.y + PH.h); g.addColorStop(0, DUSK[0]); g.addColorStop(0.58, DUSK[1]); g.addColorStop(1, DUSK[2]);
    c.fillStyle = g; c.fillRect(PH.x, PH.y, PH.w, PH.h);
    c.beginPath(); c.arc(CW / 2, 400, 150, 0, Math.PI * 2);
    if (d) { c.shadowColor = '#ffd9a0'; c.shadowBlur = 90 * TEX; c.fillStyle = '#fff3dc'; c.fill(); c.shadowBlur = 0; }   // an end point: the sun
    else { c.lineWidth = 9; c.strokeStyle = 'rgba(255,243,220,.9)'; c.stroke(); }                                      // none: an empty ring
    c.fillStyle = '#fff3dc'; c.font = '900 200px "Noto Serif JP"'; c.textAlign = 'center'; c.fillText('終点', CW / 2, 800);
    c.restore(); c.textAlign = 'left';
    c.fillStyle = '#a03a48'; mono(c, 20, 7); c.fillText(`${pad(i + 1)} / ${pad(STACK.length)}`, 58, 1042);
    c.fillStyle = INK;
    if (d) { c.globalAlpha = 0.5; mono(c, 16, 5); c.textAlign = 'right'; c.fillText('TAP TO FLIP ↻', CW - 58, 1042); c.textAlign = 'left'; c.globalAlpha = 1; }
    c.letterSpacing = '0px';
    const name = d ? d.label : 'なし';
    fit(c, name, CW - 112, '900 #px "Noto Serif JP"', 64, 34); c.fillText(name, 54, 1128);
    if (d && d.id !== 'origin') { c.globalAlpha = 0.82; c.font = '400 32px "Noto Sans JP"'; c.fillText(`徒歩 約${walk(here(), d)}分`, 58, 1200); }
  }
  function paintBack(c, d, o, j, n) {
    const none = !!o.none, at = resolve(o), rem = Math.max(0, Math.round((at - now()) / MIN));
    c.fillStyle = INK; c.fillRect(0, 0, CW, CH);
    c.fillStyle = PAPER; fit(c, d.label, CW - 116, '900 #px "Noto Serif JP"', 92, 40); c.fillText(d.label, 58, 236);
    c.globalAlpha = 0.16; c.fillRect(64, 300, CW - 128, 2); c.globalAlpha = 1;
    // a station or a sight: the time, then how long that is. Back to the start: how long, then the time.
    const back = d.id === 'origin' || none;
    const big = none ? '時刻なし' : back ? `あと ${rem}分` : hm(at), tail = back ? '' : 'まで', small = none ? '' : back ? `${hm(at)} まで` : `あと ${rem}分`;
    c.font = '700 60px "Noto Sans JP"'; const tw = tail ? c.measureText(tail).width + 26 : 0;
    fit(c, big, CW - 122 - tw, '900 #px "Noto Serif JP"', back ? 190 : 260, 80);
    const bw = c.measureText(big).width; c.fillText(big, 54, 640);
    c.font = '700 60px "Noto Sans JP"'; if (tail) c.fillText(tail, 54 + bw + 26, 640);
    c.globalAlpha = 0.86; c.font = '700 64px "Noto Sans JP"'; c.fillText(small, 60, 780);
    c.globalAlpha = 0.5;
    if (TEST && !none) { c.font = '400 24px "Noto Sans JP"'; c.fillText('テスト時刻', 64, 1150); }   // this is not the real time of day
    mono(c, 16, 5); c.fillText(`${pad(j + 1)} / ${pad(n)}`, 64, 1200);
    c.textAlign = 'right'; c.fillText('TAP TO RETURN ↻', CW - 64, 1200); c.textAlign = 'left'; c.globalAlpha = 1;
  }
  // rig: a frame that is moved onto the camera every frame, so the card is posed "as seen", wherever the camera is.
  // (Its children are Groups with a renderOrder of their own: the core's cards are too, and Groups are drawn in that order.)
  const rig = new THREE.Object3D(); app.scene.add(rig);
  const flat = (o) => Object.assign({ transparent: true, depthTest: false, depthWrite: false, side: THREE.FrontSide, opacity: 0 }, o);
  const veil = new THREE.Group(); veil.renderOrder = 940; veil.visible = false;   // the room dims behind the card in hand
  const veilM = new THREE.MeshBasicMaterial(flat({ color: 0x000000 }));
  veil.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200), veilM)); veil.position.z = -6; rig.add(veil);
  const geo = new THREE.PlaneGeometry(W, H);
  const cards = [0, 1].map((n) => {
    const g = new THREE.Group(); g.visible = false; rig.add(g);
    const face = (turned) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(flat({}))); if (turned) m.rotation.y = Math.PI; m.visible = false; g.add(m); return m; };
    return { g, f: face(false), b: face(true), fk: '', bk: '', idx: -9, fade: 1, jitter: n ? 0.03 : -0.035 };
  });
  function face(c, mesh, slot, key, paint) {
    if (c[slot] === key) return;
    c[slot] = key;
    if (!mesh.material.map) { const t = new THREE.CanvasTexture(scratch); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; mesh.material.map = t; mesh.material.needsUpdate = true; }
    bake(mesh.material.map, paint); mesh.visible = true;
  }
  let fontGen = 0;
  // the Japanese fonts arrive by character: ask for ours, then paint every face again
  app.loadText('終点なし近鉄奈良駅東大寺（大仏殿）春日大社新大宮出発地に戻るまであとテスト時刻徒歩約分0123456789:').then(() => fontGen++, () => fontGen++);

  // ---- pose of a card in the pile, d = (card − position). The two formulas are core/core.js deckPose, with two
  // differences: the card waiting behind sits a little higher (y 0.34 instead of 0.2, so that its top edge shows
  // behind a single card), and a card thrown out has faded away by the time it is one card off (the core's are off
  // the screen by then; this pile has only two meshes and reuses the thrown one).
  const P = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, op: 1 };
  function deckPose(d, jitter) {
    P.x = P.y = P.z = P.rx = P.ry = P.rz = 0; P.s = P.op = 1;
    if (d >= 0) { const k = Math.min(d, 6); P.y = k * 0.34; P.z = -k * 0.62; P.s = 1 - k * 0.045; P.rz = jitter * smooth(0, 1, k); }
    else {
      const e = Math.min(-d, 1.6);
      P.x = -e * 7.2; P.y = e * 0.9 - e * e * 0.9; P.z = Math.sin(Math.min(e, 1) * Math.PI) * 1.2;
      P.rz = e * 0.42; P.ry = -e * 0.9; P.rx = e * 0.15; P.op = 1 - smooth(0.55, 0.98, e);
    }
  }
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = {};
  const REST_S = 0.05;                   // the card's size while it is inside the mark (of its size in hand)
  const MARK_SIZE = 0.3;                 // G.size while the card is down: how wide the mark counts as, in the scene
  let D = 14, show = 0, sink = 0;
  const sizes = () => { const T = Math.tan(cam.fov * Math.PI / 360); D = Math.max(W / (0.72 * 2 * T * cam.aspect), H / (0.62 * 2 * T)); };
  sizes(); app.on('resize', sizes);

  // ---------------------------------------------------------------- on the floor: the mark
  // A bead on the rim of the wheel (the circle the arc and the orbit lie on), MARK_A to the left of "in front". It
  // sways with the ring, as the walk's number does, so the two keep their distance, but it does not turn with it:
  // the covers' own beads pass through it. Left, because on a wide screen the walk's number sits at this same angle
  // on the right (parts/arc-time-fixed.js).
  const R = app.ring.radius, MARK_A = Math.asin((W * 0.86 / 2 + 0.35) / R);
  const HOLLOW = 0.16;         // radius of the empty ring on the floor (the cover beads are about 0.1 across)
  const GOLD = new THREE.Color().setRGB(1, 0.85, 0.63), ORANGE = new THREE.Color().setRGB(1, 0.54, 0.24);   // #ffd9a0, #ff8a3c: the card's own sun and sky, in screen values
  const markM = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uFill: { value: 0 }, uHot: { value: 0 }, uRip: { value: 0 }, uRipA: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uA, uFill, uHot, uRip, uRipA; varying vec2 vP;
      void main(){
        float q = dot(vP, vP), r = sqrt(q);
        // the bead: the same two terms as a cover's bead in parts/arc.js, a little bigger as the sun goes down (uHot)
        float bead = (exp(-q / (0.0052 * (1.0 + 1.4 * uHot))) + (0.3 + 0.25 * uHot) * exp(-r / 0.13)) * uFill;
        // the empty ring, and the ring that spreads when the card leaves or lands: thin lines, never thinner than
        // the pixel they fall on (they get fainter instead), as the line of the arc is drawn
        float w = max(0.011, fwidth(r) * 0.75), thin = min(1.0, 0.03 / w);
        float ring = exp(-pow((r - ${HOLLOW.toFixed(2)}) / w, 2.0)) * thin * (1.0 - 0.8 * uFill) * 0.8;
        float rip = exp(-pow((r - uRip) / (w * 1.3), 2.0)) * thin * uRipA;
        float I = bead + ring + rip;
        vec3 col = mix(uC, vec3(1.0), clamp(I - 0.55, 0.0, 0.6)) * I * uA;       // where the light is strongest it burns white
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), markM);
  mark.rotation.x = -Math.PI / 2; mark.frustumCulled = false; mark.visible = false; app.scene.add(mark);
  // the small type under it: [あと 90 分] and, lighter, the end point's name. Cut like the walk's number (arc-time-fixed).
  const mkEl = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = css; if (parent) parent.append(e); return e; };
  const lab = mkEl('div', 'position:absolute;left:0;top:0;opacity:0;white-space:nowrap;text-align:center;will-change:transform,opacity;'
    + 'font:400 11px/1 "Noto Sans JP",sans-serif;letter-spacing:.12em;text-shadow:0 0 .7em rgba(0,0,0,.5)', app.dom.labels);
  const labLine = mkEl('div', 'display:none;margin-bottom:.7em', lab);
  const labTo = mkEl('span', '', labLine); labTo.textContent = 'あと';
  const labNum = mkEl('span', 'font:700 1.9em/1 "Noto Serif JP",serif;letter-spacing:0;margin:0 .08em 0 .22em', labLine);
  mkEl('span', '', labLine).textContent = '分';
  const labName = mkEl('div', 'font-size:.8em;letter-spacing:.18em;opacity:.5', lab);
  let seq = app.order.get();
  app.on('order', ({ order }) => { seq = order; });
  // where "in front" is on the rim right now: the arc's own answer when it is running, else worked out the same way
  const frontAngle = () => (app.data.arc && state.flow > 0.01 ? app.data.arc.front() : app.ring.angle(state.front.id) - (seq.indexOf(state.front.id) - state.ring) * app.ring.step);
  const markP = new THREE.Vector3(), _rest = new THREE.Vector3(), _qr = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _m = new THREE.Vector3(), _s2 = {};
  const tint = new THREE.Color(), cool = new THREE.Color(), _c = new THREE.Color(), white = new THREE.Color(0xffffff);
  let fill = set ? 1 : 0, warm = set ? 1 : 0, ripT = 9, ripK = 0, wasUp = false;
  const seen = { x: 0, y: 0, px: 0, w: 0, h: 0, below: null, slim: null, name: null, num: null, col: '', op: 0, gen: -1, hit: [0, 0, 0, 0] };   // the mark on screen right now (__cards.goal.mark shows it)

  app.on('tick', ({ dt }) => {
    hand.step(dt); xd.step(dt); xt.step(dt);
    flip.x = damp(flip.x, flipT, 7, dt); shake = damp(shake, 0, 5, dt);          // the flip: damp 7, as in the core
    for (const c of cards) c.fade = damp(c.fade, 1, 9, dt);
    if ((acc += dt) >= 1) { acc = 0; compute(); }
    // the mark: its light is in the bead while the card is down, and leaves with the card. It is back, with one
    // ring spreading on the floor, the moment the card has sunk into it.
    const up = hand.x > 0.14 || !!handT;                // (below 0.14 the card has faded into the mark: see its opacity in 'draw')
    if (wasUp && !up) { ripT = 0; ripK = 1; }
    wasUp = up;
    fill = damp(fill, set && !up ? 1 : 0, up ? 14 : 7, dt);
    warm = damp(warm, set ? 1 : 0, 5, dt);
    ripT += dt;
  });
  let acc = 0;

  app.on('draw', () => {
    rig.position.copy(cam.position); rig.quaternion.copy(cam.quaternion); rig.updateMatrixWorld(true);
    const k = ease(clamp(hand.x)), flowK = clamp(state.flow), fk = ease(flowK);
    // ---- on the floor: where the mark is, and the card's place of rest inside it (lying flat, face up, its head
    // toward the middle of the ring, no bigger than the bead), both as seen from the rig
    const fa = frontAngle() - MARK_A, glow = app.data.arc ? app.data.arc.glow : 0;
    markP.set(Math.sin(fa) * R, state.floorY, Math.cos(fa) * R + app.ring.z);
    _rest.copy(markP); _rest.y += 0.03; rig.worldToLocal(_rest);
    _qr.copy(rig.quaternion).invert().multiply(_qf.setFromEuler(_e.set(-Math.PI / 2, fa, 0, 'YXZ')));
    mark.visible = fk > 0.004;
    if (mark.visible) {
      const U = markM.uniforms, rp = clamp(ripT / 0.9);
      mark.position.copy(markP);
      // no end point: the colour of the rim itself (as parts/arc.js mixes it). An end point: the card's sun, pale
      // gold, going to orange as G.sink goes to 1.
      cool.copy(app.accent).multiplyScalar(1.12).convertLinearToSRGB().lerp(white, 0.3 + 0.2 * glow);
      U.uC.value.copy(GOLD).lerp(ORANGE, clamp(sink) * 0.85).lerp(cool, 1 - warm);
      U.uA.value = fk * lerp(0.8, 1, glow) * lerp(0.62, 1, warm);
      U.uFill.value = fill; U.uHot.value = clamp(sink) * warm;
      U.uRip.value = lerp(HOLLOW * 0.5, 0.78, 1 - (1 - rp) * (1 - rp)); U.uRipA.value = ripK * (1 - rp) * (1 - rp);
    }

    // ---- which pile is showing: end points (front up) or times (back up). They change over when the card is edge on.
    const wantBack = flip.x > 0.5 && !!STACK[sel];
    if (wantBack !== backMode) {
      const m = ((backMode ? Math.round(xt.t) : sel) + par) & 1;                   // the mesh on top stays the mesh on top
      backMode = wantBack;
      if (backMode) { const tm = timesFor(STACK[sel].id); xt.x = xt.t = tm.cur; xt.v = 0; }
      par = (m + (backMode ? Math.round(xt.t) : sel)) & 1;
    }
    const tm = backMode ? timesFor(STACK[sel].id) : null, x = backMode ? xt.x : xd.x, n = backMode ? tm.list.length : STACK.length;
    const i0 = Math.floor(x + 0.02), fl = ease(clamp(flip.x)), lift = Math.sin(fl * Math.PI);
    const wob = Math.sin(state.time * 34) * shake;
    let topCard = null, cardS = 0, cardOp = 0;
    for (const c of cards) c.used = false;
    for (let i = i0; i <= i0 + 1; i++) {
      const c = cards[(i + par) & 1]; c.used = true;
      if (i < 0 || i >= n) { c.g.visible = false; c.idx = -9; continue; }
      const d = i - x, isTop = Math.abs(d) <= 0.5;
      if (c.idx !== i) { if (d > 0.5 && c.idx !== -9) c.fade = 0; c.idx = i; }
      // what is printed on it
      const dest = backMode ? STACK[sel] : STACK[i], gen = `${fontGen}|`;
      if (!backMode || isTop) face(c, c.f, 'fk', `${gen}${backMode ? sel : i}|${dest && dest.id !== 'origin' ? walk(here(), dest) : ''}`, (g) => paintFront(g, backMode ? sel : i));
      if (dest && (backMode || (i === sel && (flip.x > 0.01 || flipT)))) {
        const t2 = timesFor(dest.id), j = backMode ? i : t2.cur, o = t2.list[j];
        face(c, c.b, 'bk', `${gen}${dest.id}|${j}|${t2.list.length}|${o.none ? '' : `${Math.round(resolve(o) / MIN)}|${Math.round((resolve(o) - now()) / MIN)}`}`, (g) => paintBack(g, dest, o, j, t2.list.length));
      }
      // where it is: in the pile in hand (as the core poses a pile), and from there down to the mark by `hand`.
      // Off the floor it first stands up and climbs (the first part of the way), then comes across to the hand.
      deckPose(d, c.jitter);
      _q.setFromEuler(_e.set(P.rx, P.ry + fl * Math.PI, P.rz + wob * 0.05, 'YXZ'));
      c.g.quaternion.slerpQuaternions(_qr, _q, smooth(0, 0.7, k));
      c.g.position.set(lerp(_rest.x, P.x + wob * 0.1, k * k), lerp(_rest.y, P.y + lift * 0.15, 1 - (1 - k) * (1 - k)), lerp(_rest.z, -D + P.z + lift * 1.4, k) + Math.sin(k * Math.PI) * 2.5);
      c.g.rotateZ(Math.sin(k * Math.PI) * 0.35);                                  // the small turn of the core's deck → flow
      const s = lerp(REST_S, P.s, k); c.g.scale.setScalar(s);
      const op = P.op * (isTop ? smooth(0.01, 0.16, k) : k * c.fade);
      c.f.material.opacity = c.b.material.opacity = op;
      c.g.visible = op > 0.01; c.g.renderOrder = Math.round(960 - Math.abs(d) * 10);
      if (isTop && op > 0.01) { topCard = c; cardS = s; cardOp = op; }
    }
    for (const c of cards) if (!c.used) c.g.visible = false;
    veilM.opacity = 0.4 * k; veil.visible = k > 0.01;
    rig.updateMatrixWorld(true);
    // what the other parts are told (G.pos · G.size · G.show): the card while it is out, the mark while it is not
    const markShow = fk * (1 - smooth(0, 0.12, k));
    if (topCard) { topCard.g.getWorldPosition(G.pos); G.size = Math.max(W * cardS, MARK_SIZE); show = Math.max(cardOp, markShow); }
    else { G.pos.copy(markP); G.size = MARK_SIZE; show = markShow; }

    // ---- the small type under the mark, and the touch target over both. The type is sized as the walk's number is
    // (from how big the scene is on this screen), and like it moves up beside the line when the front of the rim is
    // at the very bottom of a wide screen.
    const labA = fk * (1 - smooth(0, 0.25, k)) * lerp(0.8, 1, warm) * (0.86 + 0.14 * glow);
    app.toScreen(markP, _s);
    if (labA < 0.004 || !_s.visible) { if (seen.op) { lab.style.opacity = seen.op = 0; } }
    else {
      const d = set ? byId(set.dest) : null, timed = !!set && set.at !== null;
      const name = d ? d.label : '終点', num = timed ? String(Math.max(0, Math.round((set.at - now()) / MIN))) : '';
      let measure = seen.gen !== fontGen;                                          // (type that has just arrived is not as wide as its stand-in)
      seen.gen = fontGen;
      if (name !== seen.name) { labName.textContent = seen.name = name; measure = true; }
      if (num !== seen.num) { if (num) labNum.textContent = num; if (!num !== !seen.num) labLine.style.display = num ? 'block' : 'none'; seen.num = num; measure = true; }
      app.toScreen(_m.set(Math.sin(fa + 0.1) * R, markP.y, Math.cos(fa + 0.1) * R + app.ring.z), _s2);
      const px = Math.round(clamp(Math.hypot(_s2.x - _s.x, _s2.y - _s.y) / markP.distanceTo(_m) * 0.135, 10, 15) * 2) / 2;
      if (px !== seen.px) { lab.style.fontSize = (seen.px = px) + 'px'; measure = true; }
      app.toScreen(_m.set(0, app.ring.floorY, R + app.ring.z), _s2);                // (judged with the ring at rest, so it never flips from frame to frame)
      const below = _s2.y + px * 4.6 + 8 <= innerHeight;
      // beside the cover on a narrow, low screen (a small phone) there is hardly any floor left of it: 「あと」 then
      // goes on a line of its own, over the number, and the type keeps to the edge of the screen
      const slim = !below && innerWidth < 480, low = slim || innerHeight < 480;
      if (below !== seen.below || slim !== seen.slim) {
        seen.below = below; seen.slim = slim;
        lab.style.textAlign = below ? 'center' : slim ? 'left' : 'right';
        labTo.style.cssText = slim ? 'display:block;margin-bottom:.35em' : ''; labNum.style.marginLeft = slim ? '0' : '.22em'; measure = true;
      }
      if (measure) { seen.w = lab.offsetWidth; seen.h = lab.offsetHeight; }
      const col = '#' + tint.copy(app.accent).lerp(white, 0.6).lerp(_c.setRGB(1, 0.89, 0.74, THREE.SRGBColorSpace), warm).getHexString();
      if (col !== seen.col) lab.style.color = seen.col = col;
      // under the line, centred on the bead (kept on the screen at the left); or resting on the line, ending at the bead
      const lx = slim ? 8 : below ? Math.max(_s.x - seen.w / 2, 8) : Math.max(_s.x - px * 1.2 - seen.w, 8), ly = below ? _s.y + px * 1.0 : Math.min(_s.y - px * 1.4, low ? innerHeight - 56 : Infinity) - seen.h;   // (56: clear of the credit)
      lab.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
      lab.style.opacity = seen.op = +labA.toFixed(3);
      seen.x = _s.x; seen.y = _s.y;
      // the touch target: the bead and its type together, never smaller than a fingertip
      const x0 = Math.min(_s.x - 24, lx - 8), x1 = Math.max(_s.x + 24, lx + seen.w + 8), y0 = Math.min(_s.y - 22, ly - 6), y1 = Math.max(_s.y + 22, ly + seen.h + 6);
      seen.hit[0] = x0; seen.hit[1] = y0; seen.hit[2] = x1 - x0; seen.hit[3] = y1 - y0;
    }

    // ---- the hands: a touch target over the mark, and a sheet over everything while the card is in hand
    const tapOn = !handT && flowK >= 0.6 && k < 0.05 && seen.op > 0, sheetOn = !!handT;
    if (tapOn !== tapShown) tap.style.display = (tapShown = tapOn) ? 'block' : 'none';
    if (sheetOn !== sheetShown) sheet.style.display = (sheetShown = sheetOn) ? 'block' : 'none';
    if (tapOn) {
      tap.style.width = seen.hit[2].toFixed(1) + 'px'; tap.style.height = seen.hit[3].toFixed(1) + 'px';
      tap.style.transform = `translate(${seen.hit[0].toFixed(1)}px, ${seen.hit[1].toFixed(1)}px)`;
    }
  });

  // ---------------------------------------------------------------- hands (the core hears none of this)
  const mk = (css) => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:0;top:0;display:none;pointer-events:auto;touch-action:none;' + css; app.dom.labels.append(e); return e; };
  const tap = mk('cursor:pointer'), sheet = mk('width:100%;height:100%');
  let tapShown = false, sheetShown = false, down = null, ptr = null;
  // The mark lies on the floor, where a thumb also starts its swipes. A press that stays put is a tap on the mark.
  // One that moves was meant for the ring: it is handed to the core as if it had begun on the canvas (the same
  // press, at the place it began), and the core turns the ring from there.
  tap.addEventListener('pointerdown', (e) => { down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  tap.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8) return;
    const d = down; down = null;
    try { tap.releasePointerCapture(d.id); } catch (err) {}
    try { app.renderer.domElement.dispatchEvent(new PointerEvent('pointerdown', { pointerId: d.id, clientX: d.x, clientY: d.y, bubbles: true, isPrimary: e.isPrimary, pointerType: e.pointerType, button: 0, buttons: 1 })); } catch (err) {}
  });
  tap.addEventListener('pointerup', (e) => { if (down && e.pointerId === down.id) pickUp(); down = null; });
  tap.addEventListener('pointercancel', () => { down = null; });
  // is this point of the screen on the card in hand? (the box round its four corners)
  function onCard(px, py) {
    const c = cards.find((q) => q.g.visible && Math.abs(q.idx - (backMode ? xt.x : xd.x)) <= 0.5);
    if (!c) return false;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      app.toScreen(c.g.localToWorld(_v.set(a * W / 2, b * H / 2, 0)), _s);
      x0 = Math.min(x0, _s.x); x1 = Math.max(x1, _s.x); y0 = Math.min(y0, _s.y); y1 = Math.max(y1, _s.y);
    }
    return px >= x0 && px <= x1 && py >= y0 && py <= y1;
  }
  sheet.addEventListener('pointerdown', (e) => {
    try { sheet.setPointerCapture(e.pointerId); } catch (err) {}
    const s = flipT && STACK[sel] ? xt : xd;
    ptr = { id: e.pointerId, x0: e.clientX, s, p0: s.x, moved: false, vel: [] };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x0, s = ptr.s, n = s === xt ? timesFor(STACK[sel].id).list.length : STACK.length;
    if (Math.abs(dx) > 6) ptr.moved = true;
    if (!ptr.moved) return;
    let x = ptr.p0 - dx / (Math.min(innerWidth, 900) * 0.6);                       // as the core: 0.6 of the screen = one card
    if (x < 0) x *= 0.35; if (x > n - 1) x = n - 1 + (x - n + 1) * 0.35;           // rubber band at the ends
    s.t = x; s.x = lerp(s.x, x, 0.6);
    ptr.vel.push([performance.now(), x]); if (ptr.vel.length > 6) ptr.vel.shift();
  });
  const up = (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = ptr; ptr = null;
    if (!p.moved) { if (e.type === 'pointerup') { if (onCard(e.clientX, e.clientY)) tapCard(); else putBack(); } return; }
    // as the core: past 30% of a card, or a flick, moves one card; otherwise it springs back
    let v = 0; const t = performance.now(), recent = p.vel.filter(([tt]) => t - tt < 120);
    if (recent.length > 1) { const [ta, xa] = recent[0], [tb, xb] = recent[recent.length - 1]; v = (xb - xa) / Math.max(8, tb - ta) * 1000; }
    const s0 = Math.round(p.p0), off = p.s.t - s0;
    p.s.t = s0; p.s.v = clamp(v, -8, 8);
    turnTo(s0 + (off > 0.3 || v > 1.1 ? 1 : off < -0.3 || v < -1.1 ? -1 : 0));
  };
  sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up);
  // Keys and the wheel: heard on the way down (capture), before the core's own listeners. With the card in hand they
  // are stopped there, so the pile and the ring underneath do not move. F is let through: it changes mode, which
  // puts the card back (see 'mode').
  let wheelLock = 0;
  addEventListener('keydown', (e) => {
    const key = e.key, g = key === 'g' || key === 'G';
    if (g && e.repeat) return;                       // G held down: once is enough
    if (!handT) { if (g && state.flow > 0.6) pickUp(); return; }
    if (key === 'f' || key === 'F') return;
    if (key === 'ArrowRight') step(1); else if (key === 'ArrowLeft') step(-1);
    else if (key === ' ') tapCard();
    else if (key === 'Enter' || key === 'Escape' || g) putBack();
    else return;
    e.stopImmediatePropagation();
  }, { capture: true });
  addEventListener('wheel', (e) => {
    if (!handT) return;
    e.stopImmediatePropagation();
    const dv = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (performance.now() < wheelLock || Math.abs(dv) < 4) return;
    wheelLock = performance.now() + 420; step(Math.sign(dv));
  }, { capture: true, passive: true });
  let modeSeen = false;
  app.on('mode', () => { if (modeSeen) putBack(); modeSeen = true; });   // (the first 'mode' only says how the page opened)
  app.on('place', compute); app.on('origin', compute); app.on('walk', compute);

  // ---------------------------------------------------------------- what the other parts get: app.data.goal
  // Read-only, always there (like app.data.arc):
  //   on · id · label · at (ms)      is an end point set, which, and the deadline (null: an end point with no time)
  //   left · back · slack            minutes to the deadline · minutes to walk to the end point · left − back
  //   phase                          'none' (no end point, or one with no time) | 'ok' | 'last' (slack ≤ 0: only the walk is left) | 'over' (left ≤ 0)
  //   late(placeId)                  true when that place no longer fits
  //   inHand                         the card is in the visitor's hand
  //   preview                        while in hand: the slack the end point and time now on top would give
  //                                  (Infinity when that is 「なし」 or 「時刻なし」); not in hand: null
  //   pos · size · show              the card's centre in the scene (Vector3), its width there, its opacity (0…1)
  // One thing may be written: sink (0 = hanging high … 1 = down at the top edge of the cover in front).
  // One thing may be asked: call(), which brings the card into the visitor's hand (true if it did).
  // The event 'goal' (its content is this same object) is sent when the end point, the deadline, the phase or
  // which places are late has changed.
  const G = {
    destinations: DEST.map(({ id, label }) => ({ id, label })),
    configure(id, minutes) {
      if (!byId(id) || !Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) return false;
      if (handT) putBack();
      const o = here();
      set = { dest: id, at: Math.round(now() + minutes * MIN), home: id === 'origin' ? [o.lat, o.lng] : null, quick: minutes <= 45 };
      store.write(); compute();
      return true;
    },
    stay: id => SPOT[id] ? stayFor(id) : null,
    breakdown(id) {
      const p = spots.find(p => p.id === id);
      if (!set?.at || !p || !Number.isFinite(p.data.walkMinutes) || !Number.isFinite(C.need[id])) return null;
      const { walkTo, stay, walkOn, source } = C.parts[id], total = C.need[id];
      return { walkTo, stay, walkOn, source, total,
        remaining: Math.max(0, Math.ceil(C.left)), slack: C.left < total ? -Math.ceil(total - C.left) : Math.ceil(C.left) - total,
        destination: byId(set.dest).label };
    },
    setWalkingRoute(id, legs) {
      if (!set || !SPOT[id] || !Array.isArray(legs) || legs.length !== 2 ||
          !legs.every(l => Number.isFinite(l?.seconds) && l.seconds >= 0)) return false;
      routeEstimates.set(id, { key: routeKey(byId(set.dest)), legs: legs.map(l => ({ seconds: l.seconds })) });
      compute(); return true;
    },
    availableStay(id) {
      if (!set?.at || !Number.isFinite(C.need[id]) || !SPOT[id]) return null;
      return Math.max(0, Math.floor(C.left - (C.need[id] - stayFor(id))));
    },
    clear() { if (handT) putBack(); set = null; store.drop(); compute(); },
    get on() { return !!set; }, get id() { return set ? set.dest : null; }, get label() { return set ? byId(set.dest).label : null; },
    get destinationPoint() {
      if (!set) return null;
      const p = where(byId(set.dest));
      return { lat: p.lat, lng: p.lng };
    },
    get at() { return set ? set.at : null; }, get now() { return now(); }, get left() { return C.left; }, get back() { return C.back; }, get slack() { return C.slack; },
    get phase() { return C.phase; }, late: (id) => !!C.late[id], get inHand() { return inHand(); },
    get preview() {
      if (!handT) return null;
      const d = STACK[sel], tm = d ? timesFor(d.id) : null, at = tm ? resolve(tm.list[tm.cur]) : null;
      return at === null ? Infinity : (at - now()) / MIN - backTo(where(d));
    },
    pos: new THREE.Vector3(), size: 0, get show() { return show; },
    get sink() { return sink; }, set sink(v) { sink = clamp(+v || 0); },
    call() { if (!set || handT) return false; pickUp(); return true; },
  };
  app.data.goal = G;
  compute();
  if (Q.has('hand')) { pickUp(); hand.x = 1; if (Q.get('hand') === 'back' && STACK[sel]) { timesFor(STACK[sel].id); flipT = flip.x = 1; } }

  const r1 = (n) => Math.round(n * 10) / 10;
  app.debug('goal', () => {
    const d = STACK[sel], tm = flipT && d ? timesFor(d.id) : null;
    return { on: !!set, id: G.id, label: G.label, until: set && set.at !== null ? hm(set.at) : null, clock: hm(now()), left: r1(C.left), back: C.back, slack: r1(C.slack),
      phase: C.phase, late: { ...C.late }, need: { ...C.need }, inHand: inHand(), face: flipT ? 'back' : 'front', index: tm ? tm.cur : sel,
      options: tm ? tm.list.map((o) => (o.none ? '時刻なし' : hm(resolve(o)))) : STACK.map((s) => (s ? s.label : 'なし')), preview: G.preview === null ? null : G.preview === Infinity ? 'none' : r1(G.preview),
      sink: r1(sink), show: r1(show), stored, test: TEST,
      // the mark on the floor: where the bead is on screen, what is written under it, how full the bead is (0 = an
      // empty ring … 1), how warm (0 = the rim's own colour … 1), and the touch target [x, y, width, height]
      mark: { x: Math.round(seen.x), y: Math.round(seen.y), text: seen.op ? (seen.num ? `あと ${seen.num}分 / ` : '') + seen.name : null, opacity: seen.op, px: seen.px,
        where: seen.below ? 'under the line' : 'beside the cover', fill: r1(fill), warm: r1(warm), hit: tapShown ? seen.hit.map(Math.round) : null } };
  });
}
