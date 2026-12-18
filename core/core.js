// core/core.js: the frame loop, and the socket that parts plug into (createApp, at the end of this file).
// The core never imports a part. It announces what happens (app.on) and lets parts read, never write, its state.
import * as THREE from 'three';
import { Q, clamp, lerp, smooth, ease, outBack, damp, mod, TAU } from './util.js';
import { PLACES, NP, creditLine, pad, loadText } from './data.js';
import { CW, CH } from './faces.js';
import { renderer, scene, cam, bgScene, bgCam, bgMat, CARD_W, CARD_H, FLOOR_Y, mirrorM, RING_R, RING_Z, floorGlow, bigK, bigE, camZ, camFlow, SECOND, secondTexture, setSecond, getSecond, secondLean, ART } from './scene.js';
import { pile, ring, ORDER, SLOT, coverHooks, backHooks, repaints, repaintCover, repaintBack, setOrder, deck, flowRot, mode, zoom,
  place, NC, lastTop, setLastTop, jobs, paintCard, dealPile, addCards, repaintPile, countOf, frontPlace, showMode, openPlace, setMode, plainBack, fitPhoto, plainFront, selectionGuard } from './deck.js';
import { mouse, mouseS, ray, ndc, drag, tapHook } from './input.js';

// ================================================================ what parts hear
// The core says what is happening; parts listen with app.on(name, fn). A listener that throws is unplugged, so a
// broken part cannot stop the animation.
const listeners = {};
function emit(name, info) {
  const list = listeners[name];
  for (let i = 0; list && i < list.length; i++) {
    try { list[i](info); } catch (e) { console.error(`[parts] a "${name}" listener failed and was unplugged`, e); list.splice(i--, 1); }
  }
}
// the names the core itself announces (a part may announce anything else: see app.emit)
const CORE_EVENTS = ['tick', 'draw', 'resize', 'firstinput', 'mode', 'place', 'front', 'turn', 'order', 'tap'];

let time = Q.has('t') ? +Q.get('t') : 0;

// ---- pose of a card in the pile, as a function of d = (card index − deck position)
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function deckPose(c, i, d, out) {
  let x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, op = 1;
  if (d >= 0) {                                   // waiting in the stack
    const k = Math.min(d, 6);
    y = k * 0.2; z = -k * 0.62; s = 1 - k * 0.045; rz = c.jitter * smooth(0, 1, k);
    op = 1 - smooth(3.6, 5, k);
  } else {                                        // thrown out to the left, along an arc, turning away
    const e = Math.min(-d, 1.6);
    x = -e * 7.2; y = e * 0.9 - e * e * 0.9; z = Math.sin(Math.min(e, 1) * Math.PI) * 1.2;
    rz = e * 0.42; ry = -e * 0.9; rx = e * 0.15;
    op = 1 - smooth(1.0, 1.4, e);
  }
  out.pos.set(x, y, z); out.rot.set(rx, ry, rz); out.s = s; out.op = op;
  return out;
}
// ---- pose on the 3D ring. The ring sways a little but never turns by itself: the place in front stays in front.
// Cards turn with the ring at the front and ease back toward you round the far side, so every cover shows its photo.
// (ring[j].slot is place j's position on the ring: j itself until the ring is put in another order.)
// ringAngle(j) = where place j's cover is on the ring right now, in radians: 0 = facing you, positive = round to the
// right. It is the one place this is worked out (parts read it as app.ring.angle), so whatever a part pins under
// a cover stays under it through the sway and through a cover sliding to a new position.
const ringAngle = (j) => (ring[j].slot - flowRot.x) * TAU / NP + Math.sin(time * 0.23) * 0.06;
function flowPose(j, out) {
  const th = ringAngle(j);
  const x = Math.sin(th) * RING_R, z0 = Math.cos(th) * RING_R + RING_Z, y0 = 0.1 + Math.sin(time * 0.7 + j * 1.7) * 0.18;
  out.pos.set(x, y0, z0);
  out.rot.set(0, Math.sin(th) * 0.75, Math.sin(time * 0.5 + j) * 0.04); out.s = 0.86; out.op = 1;
  return out;
}

// ================================================================ frame
const A = { pos: new THREE.Vector3(), rot: new THREE.Euler(), s: 1, op: 1 }, B = { pos: new THREE.Vector3(), rot: new THREE.Euler(), s: 1, op: 1 };
const camDeck = new THREE.Vector3(), look = new THREE.Vector3();
const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), cTmp = new THREE.Color();
const countEl = document.getElementById('count');
const _lc = new THREE.Vector3();
let last = performance.now(), frames = 0, countKey = '';

// tell the parts when the mode, the place in hand or the place in front has changed (and once at the very start)
let wasFlow, wasPlace, wasFront;
function announce() {
  const flow = mode.t > 0.5, front = frontPlace();
  if (flow !== wasFlow) emit('mode', { inFlow: wasFlow = flow });
  if (place !== wasPlace) emit('place', { place: PLACES[wasPlace = place] });
  if (front !== wasFront) emit('front', { place: PLACES[wasFront = front] });
}

// shared tail of a card's frame: fade-in of its photo, parallax tilt, and the mirrored copy under the floor
function finishCard(c, op, k, dt) {
  c.load = damp(c.load, c.loadT, 6, dt);
  const U = c.mat.uniforms, R = c.rmat.uniforms;
  U.uOpacity.value = op; U.uLoad.value = c.load;
  c.g.visible = op > 0.01;
  c.g.updateMatrixWorld();
  // where is the camera, seen from the card? (drives the parallax inside the picture)
  _lc.copy(cam.position); c.mesh.worldToLocal(_lc); _lc.normalize();
  let tx = _lc.x, ty = _lc.y; const tl = Math.hypot(tx, ty); if (tl > 0.38) { tx *= 0.38 / tl; ty *= 0.38 / tl; }
  U.uTilt.value.set(tx, ty); R.uTilt.value.set(tx, ty);
  c.refl.matrix.multiplyMatrices(mirrorM, c.mesh.matrixWorld);
  c.refl.matrixWorldNeedsUpdate = true;
  R.uBend.value = U.uBend.value; R.uLift.value = U.uLift.value; R.uDim.value = U.uDim.value; R.uLoad.value = c.load;
  R.uOpacity.value = op * k;
  c.refl.visible = k > 0.01 && op > 0.01;
}

// one step of the whole scene: springs, cards, colours, type, then draw
function tick(dt) {
  time += dt; frames++;
  if (!drag) deck.step(dt); else { const x = deck.x; deck.step(dt); deck.v = (deck.x - x) / Math.max(dt, 1e-3); }
  flowRot.step(dt); mode.step(dt); zoom.step(dt);
  F.dt = dt; announce(); emit('tick', F);                    // parts: the springs have moved, nothing is posed yet
  if (jobs.length) paintCard(jobs.shift(), PLACES[place]);
  else if (repaints.length) repaints.shift()();              // covers and backs waiting to be painted again
  mouseS.x = damp(mouseS.x, mouse.x, 4, dt); mouseS.y = damp(mouseS.y, mouse.y, 4, dt);
  const M = clamp(mode.x, -0.2, 1.2), Z = clamp(zoom.x, 0, 1.15), fm = clamp(M);

  // a photo thrown out (or pulled back): parts hear 'turn' (the sparks shed a burst of light)
  if (!drag) {
    const r = Math.round(deck.t);
    if (r !== lastTop && M < 0.5) { if (r > lastTop) turned(pile[lastTop], 1); else turned(pile[r], -1); }
    setLastTop(r);
  }

  // a cover whose position on the ring has changed slides round to it, the short way (at once while the ring is out of sight)
  ring.forEach((c, j) => {
    const ds = mod(SLOT[j] - c.slot + NP / 2, NP) - NP / 2;
    c.slot = Math.abs(ds) < 0.002 || fm < 0.002 ? SLOT[j] : c.slot + ds * (1 - Math.exp(-5 * dt));
  });

  // camera (stays put while a card is held up close: only the top card comes to the camera, see below)
  camDeck.set(mouseS.x * 0.8 * (1 - Z), -mouseS.y * 0.5 * (1 - Z), camZ);
  cam.position.lerpVectors(camDeck, camFlow, ease(fm));
  look.set(0, lerp(0.05, -0.4, ease(fm)), lerp(0, -3, ease(fm)));
  cam.lookAt(look);

  // ---- the pile of photos
  const intro = clamp(time / 1.6), topI = Math.round(deck.t), v = clamp(deck.v, -6, 6);
  pile.forEach((c, i) => {
    if (i >= NC) { c.g.visible = c.refl.visible = false; return; }
    const d = i - deck.x;
    deckPose(c, i, d, A);
    const top = Math.max(0, 1 - Math.abs(d));
    // motion: tilt and bow with the deck's velocity; hover tilt on the top card
    const reach = 1 + 1.3 * Z;   // held up close, the card follows the pointer much further
    A.rot.y += -v * 0.06 * top + mouseS.x * 0.35 * reach * top * (1 - M);
    A.rot.x += mouseS.y * 0.25 * reach * top * (1 - M);
    A.rot.z += v * 0.025 * top;
    A.pos.y += Math.sin(time * 1.1) * 0.05 * top; A.rot.x += Math.sin(time * 0.8 + 1) * 0.025 * top;   // the top card breathes
    // held up close: only the top card leaves the stack and comes toward the camera (same apparent size as moving the
    // camera in by 36%). It then tilts in open space, so its corners can no longer cut through the cards behind it.
    A.pos.z += camZ * 0.36 * Z * top; A.pos.y += (0.05 - A.pos.y) * clamp(Z) * top;
    // flip about the vertical axis, lifting toward the camera halfway through
    if (Math.abs(d) > 0.5) c.flipT = 0;
    c.flip = damp(c.flip, c.flipT, 7, dt);
    const fl = ease(clamp(c.flip));
    A.rot.y += fl * Math.PI; A.pos.z += Math.sin(fl * Math.PI) * 1.4; A.pos.y += Math.sin(fl * Math.PI) * 0.15;
    // intro: each card drops into the stack
    const ki = clamp((time - 0.15 - (NC - 1 - i) * 0.09) / 0.9);
    if (ki < 1) { const k = outBack(ki); A.pos.y -= (1 - k) * 9; A.rot.z += (1 - k) * (i % 2 ? 0.6 : -0.6); A.rot.x += (1 - k) * 0.8; }

    // deck → flow: the whole pile flies to its place's slot on the ring (the top photo first) and melts into the cover card
    flowPose(place, B);
    const order = Math.abs(i - topI);
    const k = ease(clamp(M * 1.45 - order * 0.075));
    _q.setFromEuler(_e.set(A.rot.x, A.rot.y, A.rot.z, 'YXZ'));
    _q2.setFromEuler(_e.set(B.rot.x, B.rot.y, B.rot.z, 'YXZ'));
    c.g.quaternion.slerpQuaternions(_q, _q2, k);
    c.g.position.lerpVectors(A.pos, B.pos, k);
    c.g.position.z += Math.sin(k * Math.PI) * 2.5;                         // swoop toward the lens on the way
    c.g.rotateZ(Math.sin(k * Math.PI) * (topI % 2 ? 0.5 : -0.5));
    c.g.scale.setScalar(lerp(A.s, B.s, k));
    const op = c.ready ? A.op * (1 - (order ? smooth(0.3, 0.7, k) : smooth(0.55, 0.9, k))) : 0;
    c.mat.uniforms.uBend.value = clamp(v * 0.09, -0.5, 0.5) * top * (1 - k) + Math.sin(k * Math.PI) * 0.3;
    c.mat.uniforms.uLift.value = Math.sin(fl * Math.PI);
    c.mat.uniforms.uDim.value = lerp(clamp(d) * 0.18 + (1 - top) * Z * 0.6, 0, k);
    c.sh.material.opacity = 0.55 * op * (1 - k * 0.7) * intro;
    c.g.renderOrder = Math.round(100 - Math.abs(d) * 10);
    finishCard(c, op, k, dt);
  });

  // ---- the ring of places: the covers slip out of the pile one by one and settle on the ring
  ring.forEach((c, j) => {
    A.pos.set(0, 0, -0.3); A.rot.set(0, 0, 0);
    flowPose(j, B);
    const far = Math.min(mod(SLOT[j] - SLOT[place], NP), mod(SLOT[place] - SLOT[j], NP)), mine = j === place;
    const k = ease(clamp(M * 1.45 - far * 0.11));
    _q.setFromEuler(_e.set(0, 0, 0, 'YXZ'));
    _q2.setFromEuler(_e.set(B.rot.x, B.rot.y, B.rot.z, 'YXZ'));
    c.g.quaternion.slerpQuaternions(_q, _q2, k);
    c.g.position.lerpVectors(A.pos, B.pos, k);
    c.g.position.z += Math.sin(k * Math.PI) * 2.5;
    c.g.rotateZ(Math.sin(k * Math.PI) * ((mine ? topI : j) % 2 ? 0.5 : -0.5));
    if (mine) c.g.translateZ(-0.1 * (1 - smooth(0.9, 1, k)));              // this place's cover waits just behind its pile
    c.g.scale.setScalar(lerp(1, B.s, k));
    const op = mine ? smooth(0.3, 0.5, k) : smooth(0, 0.2, k);
    c.mat.uniforms.uBend.value = Math.sin(k * Math.PI) * 0.3;
    c.mat.uniforms.uLift.value = 0; c.mat.uniforms.uDim.value = 0;
    c.sh.material.opacity = 0.55 * op * (1 - k * 0.7);
    c.g.renderOrder = 50;
    finishCard(c, op, k, dt);
  });
  const fk = ease(fm);
  floorGlow.material.opacity = 0.16 * fk;
  floorGlow.position.y = FLOOR_Y - (1 - fk) * 1.5;   // the floor's light sinks away as the ring closes (parts read this as state.floorY)

  // colours follow the photo on top of the pile; in flow, the place in front
  const i0 = clamp(Math.floor(deck.x), 0, NC - 1), i1 = clamp(i0 + 1, 0, NC - 1), f = clamp(deck.x - i0);
  const r0 = mod(Math.floor(flowRot.x), NP), r1 = (r0 + 1) % NP, rf = flowRot.x - Math.floor(flowRot.x);
  const mix3 = (out, key) => out.copy(pile[i0].col[key]).lerp(pile[i1].col[key], f).lerp(cTmp.copy(PLACES[ORDER[r0]].col[key]).lerp(PLACES[ORDER[r1]].col[key], rf), fm);
  mix3(cA, 'a'); mix3(cB, 'b'); mix3(cC, 'accent');          // cC is what parts read as app.accent
  bgMat.uniforms.uA.value.copy(cA); bgMat.uniforms.uB.value.copy(cB);
  bgMat.uniforms.uM.value.copy(mouseS); bgMat.uniforms.uT.value = time;
  floorGlow.material.color.copy(cC).multiplyScalar(0.8);

  // DOM type: the name of the place in hand; in flow, of the place in front
  const lean = deck.x - Math.round(deck.x);
  PLACES.forEach((_, j) => {
    const dr = mod(ring[j].slot - flowRot.x + NP / 2, NP) - NP / 2;        // signed distance round the ring
    const near = lerp(j === place ? 1 : 0, 1 - smooth(0.2, 0.75, Math.abs(dr)), fm);
    bigK[j].style.opacity = (near * (1 - fm * 0.8) * (1 - clamp(Z))).toFixed(3);
    bigK[j].style.transform = `translate(${(-dr * 18 * fm - lean * 5 * (1 - fm)).toFixed(2)}vw, -50%)`;
    bigE[j].style.opacity = (near * (1 - fm) * (1 - clamp(Z))).toFixed(3);
    bigE[j].style.transform = `translateY(calc(-50% + ${(lean * 24).toFixed(1)}px))`;
  });
  // counter: in the pile, photo n of this place's photos (a card a part added: +n of the added ones); on the ring, place n of all places
  const flow = mode.t > 0.5, front = frontPlace(), cur = clamp(Math.round(deck.x), 0, NC - 1);
  const [cn, cOf, cPlus] = countOf(cur);
  const ck = flow ? `${pad(SLOT[front] + 1)} <span>/ ${pad(NP)}</span>` : `${cPlus ? '+' : ''}${pad(cn)} <span>/ ${pad(cOf)}</span>`;
  if (ck !== countKey) countEl.innerHTML = countKey = ck;

  emit('draw', F);                                           // parts: everything is posed and coloured, about to be drawn
  renderer.clear();
  renderer.render(bgScene, bgCam);
  renderer.clearDepth();
  renderer.render(scene, cam);
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tick(dt);
  requestAnimationFrame(frame);
}

// ================================================================ what parts get: the app object
// Everything a part may use is on this one object (parts/README.md explains each entry with an example).
// state is read-only on purpose: a part that wants something to move asks for it (app.open, app.order.set).
const index = (id) => PLACES.findIndex((p) => p.id === id);
const state = {
  get time() { return time; },
  get flow() { return clamp(mode.x); },                 // 0 = the pile in hand … 1 = the ring, every value in between on the way
  get inFlow() { return mode.t > 0.5; },                // which of the two the page is heading for
  get deck() { return deck.x; },                        // continuous photo position: 2.4 = between photo 3 and photo 4
  get index() { return clamp(Math.round(deck.x), 0, NC - 1); },
  get count() { return NC; },
  get photo() { return pile[clamp(Math.round(deck.x), 0, NC - 1)].photo; },   // the photo on top: { file, artist, license, commonsUrl, … }
  get place() { return PLACES[place]; },                // the place in hand
  get front() { return PLACES[frontPlace()]; },         // the place facing you on the ring
  get ring() { return flowRot.x; },                     // how far the ring has turned, in places (1 = one cover further)
  get ringSpeed() { return flowRot.v; },                // places per second
  get zoom() { return zoom.x; },                        // 1 = the top card is held up close
  // is the card on top showing its back, or on its way there or back? (true from the tap that turns it over until it has come all the way round again)
  get flipped() { const c = pile[clamp(Math.round(deck.x), 0, NC - 1)]; return c.flipT > 0.5 || c.flip > 0.02; },
  get dragging() { return !!drag; },
  get floorY() { return floorGlow.position.y; },        // the floor's height right now (it sinks out of sight in deck mode)
};
const F = { dt: 0, state };                             // what 'tick' and 'draw' listeners receive
const turned = (card, dir) => emit('turn', { dir, mesh: card.mesh, accent: card.col.accent });
// A tap on the top card of the pile, announced just before the card flips. x, y say where on the card's face the tap
// landed, in the units of the canvas a face is painted on (CW × CH, 0,0 = top left as you read that face); null when the tap only
// counted as a hit because it was near enough. A part that calls stop() keeps the card from flipping.
// (ray still holds the line of sight of this very tap: input.js aimed it in pick() a moment ago.)
tapHook.ask = (i) => {
  const c = pile[i], back = c.flipT > 0.5, hit = ray.intersectObject(c.mesh)[0];
  let stopped = false;
  emit('tap', { place: PLACES[place], index: i, back,
    x: hit && hit.uv ? (back ? 1 - hit.uv.x : hit.uv.x) * CW : null, y: hit && hit.uv ? (1 - hit.uv.y) * CH : null,
    stop() { stopped = true; } });
  return stopped;
};

const _ts = new THREE.Vector3();
const parts = [], running = [];
let firstPlace = 0, started = false;
const app = {
  // ---- parts
  use(part) { parts.push(part); return app; },
  on(name, fn) { (listeners[name] ||= []).push(fn); return app; },
  // ---- parts talking to each other (they never import one another). A part announces something of its own with
  // app.emit and the others hear it with app.on, exactly as they hear the core. The core's own names are refused,
  // so no part can pretend a frame was drawn or a place was opened.
  emit(name, info = {}) {
    if (CORE_EVENTS.includes(name)) console.warn(`[parts] "${name}" is one of the core's own events: a part cannot emit it`);
    else emit(name, info);
    return app;
  },
  data: {},   // an empty drawer, like place.data, for what a part wants the others to read and that is not about one place
  // ---- reading
  state, params: Q, places: PLACES,
  place: (id) => PLACES[index(id)] || null,
  creditText: creditLine,
  // ---- the 3D scene
  THREE, scene, camera: cam, renderer,
  card: { W: CARD_W, H: CARD_H },
  ring: { radius: RING_R, z: RING_Z, floorY: FLOOR_Y, count: NP, step: TAU / NP,
    angle: (id) => { const j = index(id); return j < 0 ? 0 : ringAngle(j); } },   // where that place's cover is right now (see ringAngle)
  accent: cC,
  math: { clamp, lerp, smooth, ease, damp, mod, TAU },
  // a point in the 3D scene → where it is on the screen, in CSS pixels (visible = in front of the camera)
  toScreen(v, out = {}) {
    cam.updateMatrixWorld(); _ts.copy(v).project(cam);
    out.x = (_ts.x * 0.5 + 0.5) * innerWidth; out.y = (0.5 - _ts.y * 0.5) * innerHeight; out.visible = _ts.z > -1 && _ts.z < 1;
    return out;
  },
  dom: { labels: document.getElementById('labels'), corner: document.querySelector('.bottom .left') },
  // ---- the order of the ring
  order: {
    get: () => ORDER.map((j) => PLACES[j].id),
    set(ids) {
      const was = ORDER.join(), turn = setOrder(ids);
      if (turn && drag) drag.f0 += turn;                 // a drag in progress keeps hold of the same cover
      if (ORDER.join() !== was) emit('order', { order: app.order.get() });
      return app.order.get();
    },
  },
  // ---- cover cards: fn(ctx, place, kit) paints on top of every cover; repaint() asks for all of them again, one a frame
  cover: {
    draw(fn) { coverHooks.push(fn); app.cover.repaint(); return app; },
    repaint() { PLACES.forEach((_, j) => repaintCover(j)); },
  },
  // ---- backs: fn(ctx, place, kit) is asked first each time a back is painted and returns true if it painted the
  // whole face (otherwise the core paints its own); repaint() asks for all of them again, one a frame
  back: {
    draw(fn) { backHooks.push(fn); app.back.repaint(); return app; },
    repaint() { PLACES.forEach((_, j) => repaintBack(j)); },
    // was that place's back painted by a part the last time it was painted? (false = it is the core's own back)
    custom: (id) => !!(PLACES[index(id)] || {}).backOwn,
    // the core's own back of a place, painted on a canvas of the caller's (CW × CH): no part is asked
    plain(ctx, pl) { if (!PLACES.includes(pl)) return false; plainBack(ctx, pl); return true; },
  },
  // ---- a second picture on a face of a card in the pile in hand, taking over from the first as the card is leaned
  // to the left or right. texture(canvas) makes one from a canvas the part painted (the part owns it and calls
  // dispose() when done); show(i, side, tex) puts it on card i of the pile ('front' or 'back'; null takes it off);
  // shown(i, side) reads it back. Where the second picture is transparent the first shows through. Dealing a pile
  // takes every second picture off its cards. rule({ amount, from, to, center, stripes, sweep, sheen }) sets the one
  // rule all cards share (any of the seven; see SECOND in scene.js). With amount 0, the default, nothing ever shows.
  // lean(i) is how far card i is leaned right now, in degrees (signed): what from / to / center are measured in.
  second: {
    texture: secondTexture,
    show(i, side, tex) { if (!pile[i] || i >= NC) return false; setSecond(pile[i], side, tex); return true; },
    shown: (i, side) => (pile[i] ? getSecond(pile[i], side) : null),
    lean: (i) => (pile[i] ? secondLean(pile[i]) : 0),
    rule(r = {}) {
      const rad = (deg, lo) => clamp(deg, lo, 89) * Math.PI / 180;
      if (r.amount != null) SECOND.rule.x = clamp(r.amount);
      if (r.from != null) SECOND.rule.y = rad(r.from, 0);
      if (r.to != null) SECOND.rule.z = rad(r.to, 0);
      if (r.center != null) SECOND.more.z = rad(r.center, -89);
      if (r.stripes != null) SECOND.rule.w = Math.max(0, r.stripes);
      if (r.sweep != null) SECOND.more.x = clamp(r.sweep);
      if (r.sheen != null) SECOND.more.y = Math.max(0, r.sheen);
      return app;
    },
    window: ART,                                         // the photo's window on a photo card: { x, y, w, h, r }
    fit: fitPhoto,                                       // fit(ctx, image, photo): the photo into that window, cropped as the core crops it
    // front(ctx, place, photo, image): the whole front of that photo's own card (photo, its number, the place's name,
    // its own credit) on a canvas of the caller's (CW × CH). For a second picture that is another photo: the credit
    // printed under it is then that photo's. false if the photo is not one of that place's.
    front: (ctx, pl, ph, im) => PLACES.includes(pl) && plainFront(ctx, pl, ph, im),
  },
  loadText,
  // ---- which pile is in hand
  // open(id, at): with a second argument the pile is dealt again even if it is already in hand, card number `at` on top
  open(id, at) { const j = index(id); if (j < 0 || !started) return false; return openPlace(j, at); },
  guardSelection(fn) { selectionGuard.check = fn; return app; },
  // ---- cards of a part's own in a place's pile: add(id, card or cards) takes effect the next time that pile is
  // dealt; repaint() paints the ones in hand again, one a frame
  pile: {
    add(id, cards) { const j = index(id); return j >= 0 && addCards(j, [].concat(cards)); },
    repaint() { repaintPile(); },
  },
  startWith(id) { const j = index(id); if (j >= 0) firstPlace = j; return app; },
  // ---- window.__cards: add a read-only entry for tests and for looking around in the console
  debug(name, get) { Object.defineProperty(cards, name, { get, enumerable: true, configurable: true }); return app; },
  start,
};

// Which parts run: the ones listed in app.js, minus ?off=a,b, or only ?only=a,b. A part that needs one that is
// not running stays off too, with one line in the console.
// A part may also be listed but resting: it says off: true next to its name, and then runs only when the address
// asks for it by name (?on=a,b, or ?only=). ?off= still wins over ?on=. This is how two parts that are alternatives
// to each other can both sit in app.js and be compared without editing a file.
function chosen() {
  const names = (key) => new Set((Q.get(key) || '').split(',').map((s) => s.trim()).filter(Boolean));
  const off = names('off'), on = names('on'), only = Q.has('only') ? names('only') : null;
  let list = parts.filter((p) => !off.has(p.name) && (only ? only.has(p.name) : !p.off || on.has(p.name)));
  for (let again = true; again;) {
    again = false;
    for (const p of list) {
      const missing = (p.needs || []).find((n) => !list.some((q) => q.name === n));
      if (!missing) continue;
      console.info(`[parts] "${p.name}" is off: it needs "${missing}", which is not running`);
      list = list.filter((q) => q !== p); again = true; break;
    }
  }
  return list;
}
function start() {
  if (started) return app;
  for (const p of chosen()) {
    try { p.setup(app); running.push(p.name); } catch (e) { console.error(`[parts] "${p.name}" failed to set up and was left out`, e); }
  }
  while (repaints.length) repaints.shift()();            // whatever the parts asked to be repainted: nothing is moving yet, so do it now
  started = true;
  // the first pile: ?p= (a place's number in data.js) wins; otherwise what a part chose with app.startWith; otherwise the first place
  dealPile(Q.has('p') ? clamp(Math.round(+Q.get('p') || 0), 0, NP - 1) : firstPlace, +Q.get('i') || 0);
  if (Q.has('flow')) mode.x = mode.t = +Q.get('flow');
  if (Q.has('flip')) pile[Math.round(deck.t)].flipT = pile[Math.round(deck.t)].flip = 1;
  if (Q.has('flow')) { const m = +Q.get('flow'); setMode(m > 0.5 ? 1 : 0); mode.x = mode.t = m; showMode(); }
  addEventListener('resize', () => emit('resize', { width: innerWidth, height: innerHeight }));
  // the first time the visitor has done anything at all (a part that wants to ask for something, like the position, waits for this)
  const first = () => { for (const ev of ['pointerup', 'keydown', 'wheel']) removeEventListener(ev, first); emit('firstinput', {}); };
  for (const ev of ['pointerup', 'keydown', 'wheel']) addEventListener(ev, first, { passive: true });
  last = performance.now();
  requestAnimationFrame(frame);
  window.__cards = cards;
  return app;
}
const createApp = () => app;

// state for automated interaction tests: read-only, plus advance(s) to run the animation s seconds ahead
// (a hidden browser pane hardly calls requestAnimationFrame, so a test cannot simply wait)
const cards = {
  advance(s = 1) { for (let t = 0; t < s; t += 1 / 60) tick(1 / 60); return +time.toFixed(2); },
  hits(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
    return ray.intersectObjects(pile.concat(ring).map((c) => c.mesh)).map((h) => [pile.some((c) => c.mesh === h.object) ? 'pile' : 'ring', h.object.userData.i, +h.distance.toFixed(2), h.object.parent.visible]); },
  get time() { return time; }, get frames() { return frames; },
  get deck() { return deck.x; }, get target() { return deck.t; }, get mode() { return mode.x; }, get zoom() { return zoom.x; },
  get flips() { return pile.slice(0, NC).map((c) => c.flipT); }, get flow() { return flowRot.x; },
  get place() { return PLACES[place].id; }, get front() { return PLACES[frontPlace()].id; }, get count() { return NC; },
  get loaded() { return pile.slice(0, NC).filter((c) => c.ready && c.loadT === 1 && !c.im).length; },
  get photo() { const c = pile[clamp(Math.round(deck.x), 0, NC - 1)]; return c.photo && c.photo.file || null; },
  get textures() { return renderer.info.memory.textures; },
  // the ring's order (place ids) and a way to change it by hand; which parts are running
  get order() { return app.order.get(); }, setOrder(ids) { return app.order.set(ids); },
  get parts() { return running.slice(); } };

export { createApp };
