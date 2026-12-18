// core/deck.js: the cards and what they are doing. The pile in your hand, the ring of covers and its order,
// the four springs everything else is a function of, and the switch between Deck and 3D Flow.
import * as THREE from 'three';
import { clamp, mod, tones, Spring } from './util.js';
import { PLACES, NP, MAXP, LOAD_FAIL, pad } from './data.js';
import { CW, CH, PH, NX, PAPER, INK, grain, mono, plain, fit, wrap, drawCover, backTones, paintPhoto, paintBack, paintNext, photoDepth } from './faces.js';
import { bake, loadImage, average, makeCard, setFaces, setSecond, bigN } from './scene.js';

const pile = Array.from({ length: MAXP }, (_, i) => makeCard(i));   // the photos in your hand (deck mode)
const ring = PLACES.map((_, j) => makeCard(j));                     // one cover per place (flow mode)

// ---- the order of the ring. ORDER[s] = which place sits at position s; SLOT[j] = the position of place j.
// It starts as the order the places are written in (data.js) and changes only through setOrder(), at the end of this file.
const ORDER = PLACES.map((_, j) => j), SLOT = PLACES.map((_, j) => j);

// ---- cover cards. A part may print something of its own on the covers (app.cover.draw): its painter runs after
// the core's, on the same canvas, each time a cover is painted.
const coverHooks = [];
const KIT = { W: CW, H: CH, PAPER, INK, mono, plain, fit, wrap };
// kit.art = the picture's window on this card; kit.depth = the 2D context of this card's own depth map, for a part
// that paints inside the window and wants the parallax to agree (only the drawn "next" card has one: the photo
// covers share theirs, so there it is null).
function extras(x, pl) {
  const own = pl.kind === 'next';
  KIT.art = { ...(own ? NX : PH) }; KIT.depth = own && coverHooks.length ? pl.depth.image.getContext('2d') : null;
  if (KIT.depth) pl.depth.needsUpdate = true;
  for (const fn of coverHooks) {
    x.save(); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.textAlign = 'left'; plain(x);
    fn(x, pl, KIT); x.restore();
  }
}
// (Re)paint place j's cover with whatever it has by now: its photo, a "could not load" note, or the placeholder.
function paintCover(j) {
  const pl = PLACES[j];
  if (pl.kind === 'next') {
    // the drawn card makes a depth map of its own each time it is painted: hand the new one to every card that was
    // showing the old one, then drop the old one
    const old = pl.depth;
    pl.front = bake((x) => { paintNext(x, pl, SLOT[j]); extras(x, pl); }, pl.front);
    if (old) {
      for (const c of pile.concat(ring)) for (const m of [c.mat, c.rmat]) if (m.uniforms.uDepth.value === old) m.uniforms.uDepth.value = pl.depth;
      old.dispose();
    }
    return;
  }
  const ph = pl.photos[0], label = `${pl.photos.length} PHOTOS`, action = 'TAP TO OPEN →';
  pl.cover = bake((x) => { paintPhoto(x, pl, ph, label, action, pl.coverIm || null, pl.coverFailed); extras(x, pl); }, pl.cover);
}

// ---- backs. A part may paint the back of a place's cards itself (app.back.draw): its painter is asked first, each
// time a back is painted, and returns true when it has painted the whole face. Otherwise the core paints the back
// it always did (paintBack starts by filling the whole face, so a painter that stopped halfway leaves no trace).
// A painter that throws is unplugged, like a listener.
// pl.backOwn says which it was the last time: true = a part painted this place's back (parts ask with app.back.custom).
const backHooks = [];
function paintBackFace(c, pl, j) {
  pl.backOwn = false;
  const kit = backHooks.length ? { ...KIT, grain, ...backTones(pl) } : null;
  for (let i = 0; i < backHooks.length; i++) {
    let done = false;
    c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.textAlign = 'left'; plain(c);
    try { done = backHooks[i](c, pl, kit) === true; }
    catch (e) { console.error('[parts] a back painter failed and was unplugged', e); backHooks.splice(i--, 1); }
    c.restore();
    if (done) { pl.backOwn = true; return; }
  }
  paintBack(c, pl, j);
}
// The core's own back of a place, painted on a canvas the caller brings (app.back.plain): no part is asked, so this
// is the long back whatever is running. One painter (paintBack) for both, so the two can never drift apart.
function plainBack(c, pl) {
  c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.textAlign = 'left'; plain(c);
  paintBack(c, pl, SLOT[PLACES.indexOf(pl)]);
  c.restore();
}
// a photo laid into the photo window of a face the caller is painting, cropped exactly as the core crops it (app.second.fit)
const fitPhoto = (c, im, ph) => drawCover(c, im, PH, ph.pos);
// what is printed on a photo card in the pile, beside the photo: which photo of the place it is, and what a tap does
const photoLabel = (n, of) => `${pad(n)} / ${pad(of)}`, FLIP = 'TAP TO FLIP ↻';
// The whole front of one of a place's photos, as that photo's own card in the pile is printed (its number, the
// place's name, its own credit), painted on a canvas the caller brings (app.second.front). One painter (paintPhoto)
// for both, so the two can never drift apart. im = the photo, already loaded; without it the placeholder is painted.
function plainFront(c, pl, ph, im) {
  const n = pl.kind === 'place' ? pl.photos.indexOf(ph) : -1;
  if (n < 0) return false;
  c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.textAlign = 'left'; plain(c);
  paintPhoto(c, pl, ph, photoLabel(n + 1, pl.photos.length), FLIP, im || null, false);
  c.restore();
  return true;
}

// each place's back, its cover card, and the drawn "next" card
PLACES.forEach((pl, j) => {
  pl.back = bake((c) => paintBackFace(c, pl, SLOT[j]));
  const c = ring[j]; c.col = pl.col;
  c.slot = SLOT[j];   // where on the ring this cover is right now (it slides to SLOT[j] when the ring is put in a new order)
  paintCover(j);
  if (pl.kind === 'next') { setFaces(c, pl.front, pl.back, pl.depth, NX); return; }
  setFaces(c, pl.cover, pl.back, photoDepth, PH, pl.tintCol);
  c.load = c.loadT = 0;
  loadImage(pl.photos[0].file).then(
    (im) => { pl.coverIm = im; paintCover(j); c.loadT = 1; },
    (e) => { console.warn(LOAD_FAIL, e.message); pl.coverFailed = true; paintCover(j); c.loadT = 1; });
});

// Paint work that can wait (covers and backs to paint again): one a frame, after the pile's own (jobs, below),
// so it never stalls the animation. A face that is already waiting is not queued twice.
const repaints = [], waiting = new Set();
function later(key, fn) { if (waiting.has(key)) return; waiting.add(key); repaints.push(() => { waiting.delete(key); fn(); }); }
const repaintCover = (j) => later('cover' + j, () => paintCover(j));
const repaintBack = (j) => later('back' + j, () => bake((c) => paintBackFace(c, PLACES[j], SLOT[j]), PLACES[j].back));

// ---- state: everything on screen is a function of these few springs
const deck = new Spring(0, 110, 0.86);     // continuous photo position in the pile: 2.4 = between photo 3 and photo 4
const flowRot = new Spring(0, 40, 1);      // ring rotation in flow mode: which place faces you
const mode = new Spring(0, 26, 1);         // 0 = deck, 1 = flow
const zoom = new Spring(0, 70, 0.85);      // 1 = holding the top card up close

// ---- the pile in hand: which place it is, and how its photos get onto the cards
let place = 0, NC = 1, gen = 0, lastTop = 0;
// Cards a part has put into a place's pile (app.pile.add): EXTRA[p] = [{ paint(ctx, place, kit), at?, … }]. Such a
// card is not a photo: the part paints its front, the back is the place's own. stack(p) is the pile as it is dealt:
// the place's photos with those cards slipped in, each before photo number `at` (1 = right behind the cover; cards
// with the same `at` keep the order they were added in; no `at`, or one past the last photo, goes to the end).
// place.photos itself is never touched, so everything that counts photos still counts photos.
const EXTRA = PLACES.map(() => []);
function stack(p) {
  const photos = PLACES[p].photos, ex = EXTRA[p];
  if (!ex.length) return photos;
  const spot = (e) => (Number.isFinite(e.at) && e.at < photos.length ? Math.max(0, Math.round(e.at)) : photos.length);
  const out = [];
  photos.forEach((ph, k) => { for (const e of ex) if (spot(e) === k) out.push(e); out.push(ph); });
  for (const e of ex) if (spot(e) === photos.length) out.push(e);
  return out;
}
const isOwn = (card) => !!card && typeof card.paint === 'function';   // a part's card, not a photo
function addCards(p, list) {
  if (PLACES[p].kind !== 'place') return false;
  EXTRA[p].push(...list.filter(isOwn));
  return true;
}
const setLastTop = (r) => { lastTop = r; };   // (the frame loop keeps track of the top card; another file cannot assign to lastTop directly)
const _sc = new THREE.Color();
const jobs = [];   // card faces waiting to be painted, one per frame, so dealing a pile never stalls the animation
// paint a pile card's front with whatever it has by now: its photo, a "could not load" note, or the placeholder
function paintCard(c, pl) {
  if (isOwn(c.photo)) {   // a part's card: the core lays the paper, the part paints on it (this runs inside the frame loop, so it may not throw)
    c.own = bake((x) => {
      x.fillStyle = PAPER; x.fillRect(0, 0, CW, CH);
      x.save(); try { c.photo.paint(x, pl, KIT); } catch (e) { console.error('[parts] a pile card failed to paint', e); } x.restore();
      plain(x);
    }, c.own);
    c.mat.uniforms.uFront.value = c.rmat.uniforms.uFront.value = c.own; c.ready = true; c.loadT = 1;
    return;
  }
  const im = c.im, failed = c.failed;
  c.own = bake((x) => paintPhoto(x, pl, c.photo, c.label, FLIP, im, failed), c.own);
  c.mat.uniforms.uFront.value = c.rmat.uniforms.uFront.value = c.own; c.ready = true;
  if (im) { tones(average(im, _sc), c.col); c.im = null; }
  if (im || failed) c.loadT = 1;
}
// Hand over place p's photos. Only this pile's photos live on the GPU: the previous pile's textures are disposed
// here, and the new photos are fetched three at a time, nearest the top of the pile first.
function dealPile(p, at = 0) {
  const g = ++gen, pl = PLACES[p];
  const cards = stack(p), extra = cards.length - pl.photos.length;
  place = p; NC = cards.length; jobs.length = 0;
  while (pile.length < NC) pile.push(makeCard(pile.length));   // a pile a part has made thicker than any place's photos
  let nPhoto = 0, nOwn = 0;
  const top = deck.x = deck.t = lastTop = clamp(Math.round(at), 0, NC - 1); deck.v = 0;
  pile.forEach((c, i) => {
    if (c.own) { c.own.dispose(); c.own = null; }
    setSecond(c, 'front', null); setSecond(c, 'back', null);   // a second picture a part put on this card belonged to the old pile
    c.flip = c.flipT = 0; c.photo = cards[i] || null; c.im = null; c.failed = c.ready = false;
    if (!c.photo) return;
    if (pl.kind === 'next') { setFaces(c, pl.front, pl.back, pl.depth, NX); c.load = c.loadT = 1; c.col = pl.col; c.ready = true; c.n = [i + 1, NC, false]; return; }
    setFaces(c, null, pl.back, photoDepth, PH, pl.tintCol);
    c.col = tones(pl.tintCol);
    if (isOwn(c.photo)) { c.label = ''; c.load = c.loadT = 1; c.n = [++nOwn, extra, true]; return; }
    c.n = [++nPhoto, pl.photos.length, false];   // photos count photos only: a part's cards do not change "03 / 09"
    c.label = photoLabel(nPhoto, pl.photos.length);
    c.load = c.loadT = 0;
    if (c.photo === pl.photos[0] && pl.coverIm) { c.im = pl.coverIm; c.load = c.loadT = 1; }   // the cover photo is already here: no gap between cover card and pile
  });
  if (pl.kind === 'next') return;
  const order = cards.map((_, i) => i).sort((a, b) => Math.abs(a - top) - Math.abs(b - top));
  const queue = order.filter((i) => !pile[i].im && !isOwn(pile[i].photo));           // photos still to fetch
  paintCard(pile[top], pl);                                  // the card on top is ready at once
  for (const i of order) if (i !== top) jobs.push(pile[i]);  // the rest follow, one per frame
  const worker = async () => {
    while (queue.length && g === gen) {
      const c = pile[queue.shift()];
      let im = null;
      try { im = await loadImage(c.photo.file); } catch (e) { console.warn(LOAD_FAIL, e.message); }
      if (g !== gen) return;                     // the pile changed while this photo was on its way
      c.im = im; c.failed = !im;
      if (!jobs.includes(c)) jobs.push(c);
    }
  };
  worker(); worker(); worker();
}

// ask for the part-painted cards of the pile in hand to be painted again, one a frame (app.pile.repaint)
function repaintPile() {
  for (let i = 0; i < NC; i++) { const c = pile[i]; if (isOwn(c.photo) && !jobs.includes(c)) jobs.push(c); }
}
// what the counter says for card i of the pile in hand: [n, of how many, is it a part's card]
const countOf = (i) => pile[i].n || [i + 1, NC, false];

// ---- Deck ↔ 3D Flow
const frontPlace = () => ORDER[mod(Math.round(flowRot.t), NP)];   // the place facing you on the ring
const bDeck = document.getElementById('mDeck'), bFlow = document.getElementById('mFlow');
const showMode = () => {
  const m = mode.t > 0.5;
  bDeck.classList.toggle('on', !m); bFlow.classList.toggle('on', m);
  bDeck.setAttribute('aria-pressed', String(!m)); bFlow.setAttribute('aria-pressed', String(m));
};
const selectionGuard = { check: null };
// leave the ring with place j's photos in hand (a new pile is dealt only if the place changed, or if the caller
// says which card should be on top: then it is dealt again even for the same place)
function openPlace(j, at) {
  if (selectionGuard.check && !selectionGuard.check(PLACES[j])) return false;
  flowRot.t = Math.round(flowRot.t);
  if (j !== place || at != null) dealPile(j, at ?? 0);
  mode.t = 0; showMode();
  return true;
}
function setMode(m) {
  if (m === 1) {
    if (mode.t < 0.5) { flowRot.x = flowRot.t = SLOT[place]; flowRot.v = 0; }   // the ring opens on the place in hand
    for (const c of pile) c.flipT = 0;
    zoom.t = 0; mode.t = 1; showMode();
  } else if (mode.t > 0.5 && !openPlace(frontPlace())) { mode.t = 0; showMode(); }
}

// ---- Put the ring in a new order: place ids, in the order you meet them turning the ring to the right. Ids left
// out keep their present order, after the ones given; ids nobody knows are ignored.
// Nothing jumps. The ring is turned by as much as the place in front has moved, so that place stays in front, and
// every other cover keeps its spot on screen for now (c.slot) and then slides round to its new one (the frame loop
// eases c.slot to SLOT[j]). The pile in hand is not touched: it is a place, not a position.
// Returns how far the ring was turned, in places (the caller shifts a drag in progress by the same amount).
function setOrder(ids) {
  const next = [...new Set(Array.from(ids || [], (id) => PLACES.findIndex((p) => p.id === id)).filter((j) => j >= 0))];
  for (const j of ORDER) if (!next.includes(j)) next.push(j);
  if (next.every((j, s) => j === ORDER[s])) return 0;
  const front = frontPlace(), was = SLOT.slice();
  next.forEach((j, s) => { ORDER[s] = j; SLOT[j] = s; });
  const turn = SLOT[front] - was[front];
  flowRot.x += turn; flowRot.t += turn;
  for (const c of ring) c.slot += turn;
  // the numbers printed on the backs, on the "next" card and in the type at the side follow the position on the ring
  PLACES.forEach((pl, j) => {
    if (SLOT[j] === was[j]) return;
    bigN[j].textContent = `${pad(SLOT[j] + 1)} · ${pl.nameEn}`;
    repaintBack(j); if (pl.kind === 'next') repaintCover(j);
  });
  return turn;
}

export { pile, ring, ORDER, SLOT, coverHooks, backHooks, repaints, repaintCover, repaintBack, setOrder, deck, flowRot, mode, zoom, selectionGuard,
  place, NC, lastTop, setLastTop, jobs, paintCard, dealPile, addCards, repaintPile, countOf, frontPlace, bDeck, bFlow, showMode, openPlace, setMode, plainBack, fitPhoto, plainFront };
