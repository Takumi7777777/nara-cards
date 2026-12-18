// core/input.js: hands. Pointer, wheel, keys and the two buttons, turned into targets for the springs in deck.js.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { NP } from './data.js';
import { renderer, cam } from './scene.js';
import { pile, ring, deck, flowRot, mode, zoom, NC, openPlace, setMode, bDeck, bFlow } from './deck.js';

const mouse = new THREE.Vector2(), mouseS = new THREE.Vector2();
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let drag = null;
const vel = [];
const _pp = new THREE.Vector3();
// which card is under the pointer: a photo of the pile in deck mode, a place's cover in flow mode
const pick = (e) => {
  const set = (mode.t > 0.5 ? ring : pile).filter((c) => c.g.visible);
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(set.map((c) => c.mesh))[0];
  if (hit) return hit.object.userData.i;
  // forgiving taps: the nearest card centre within 110 px
  let best = -1, bd = 110;
  set.forEach((c) => {
    _pp.setFromMatrixPosition(c.mesh.matrixWorld).project(cam);
    const dd = Math.hypot((_pp.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - _pp.y * 0.5) * innerHeight - e.clientY);
    if (dd < bd && _pp.z < 1) { bd = dd; best = c.mesh.userData.i; }
  });
  return best;
};
const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} };   // a tick on phones as a card lands
let holdTimer = 0;
// One hand at a time: only the first finger counts. (A second one touching the glass during a press-and-hold used to
// take the drag over, and the card then stayed up close after both had let go.)
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
  drag = { x0: e.clientX, y0: e.clientY, t0: performance.now(), d0: deck.x, f0: flowRot.t, moved: false, held: false };
  vel.length = 0;
  // press and hold on the top card: bring it up close and look around inside the photo
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => {
    if (drag && !drag.moved && mode.t < 0.5 && pick(e) === Math.round(deck.t)) { drag.held = true; zoom.t = 1; buzz(); }
  }, 380);
});
addEventListener('pointermove', (e) => {
  if (!e.isPrimary) return;
  mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
  if (!drag || drag.held) return;
  const dx = e.clientX - drag.x0;
  if (Math.abs(dx) > 6 || Math.abs(e.clientY - drag.y0) > 10) { drag.moved = true; clearTimeout(holdTimer); }
  if (!drag.moved) return;
  if (mode.t < 0.5) {
    let x = drag.d0 - dx / (Math.min(innerWidth, 900) * 0.6);   // ~0.6 of the screen width = one photo
    if (x < 0) x *= 0.35; if (x > NC - 1) x = NC - 1 + (x - NC + 1) * 0.35;   // rubber band at the ends
    deck.t = x; deck.x = lerp(deck.x, x, 0.6);                                  // follow the finger, slightly softened
    vel.push([performance.now(), x]); if (vel.length > 6) vel.shift();
    for (const c of pile) c.flipT = 0;
  } else {
    flowRot.t = drag.f0 - dx / innerWidth * NP * 0.7;
  }
});
const release = (e) => {
  if (!e.isPrimary) return;
  clearTimeout(holdTimer);
  if (!drag) return;
  const d = drag; drag = null;
  if (d.held) { zoom.t = 0; return; }
  if (!d.moved) { tap(pick(e)); return; }
  if (mode.t < 0.5) {
    // release velocity over the last ~100 ms of the drag (cards / s)
    let v = 0;
    const now = performance.now(), recent = vel.filter(([t]) => now - t < 120);
    if (recent.length > 1) { const [t0, x0] = recent[0], [t1, x1] = recent[recent.length - 1]; v = (x1 - x0) / Math.max(8, t1 - t0) * 1000; }
    // A short swipe or flick advances one photo.
    const s0 = Math.round(d.d0), off = deck.t - s0;
    let tgt = s0;
    if (off > 0.2 || v > 1.1) tgt = s0 + 1;
    if (off < -0.2 || v < -1.1) tgt = s0 - 1;
    if (Math.abs(off) > 1.5) tgt = Math.round(deck.t);         // a very long drag can carry further
    deck.t = clamp(tgt, 0, NC - 1);
    deck.v = clamp(v, -8, 8);
    window.__lastRelease = { v: +v.toFixed(2), off: +off.toFixed(2), tgt };
    if (tgt !== s0) buzz();
  } else flowRot.t = Math.round(flowRot.t);
};
addEventListener('pointerup', release);
addEventListener('pointercancel', (e) => {
  if (!e.isPrimary || !drag) return;
  clearTimeout(holdTimer);
  drag = null; zoom.t = 0;
  deck.t = clamp(Math.round(deck.t), 0, NC - 1);
  flowRot.t = Math.round(flowRot.t);
});
// A tap on the top card is offered to the parts first: core.js fills in tapHook.ask, which announces 'tap' and says
// whether a part asked for the card not to flip. (This file cannot import core.js, which imports this one: hence a hook.)
const tapHook = { ask: null };
function tap(i) {
  if (mode.t > 0.5) { if (i >= 0) openPlace(i); return; }
  if (i < 0) return;
  const top = Math.round(deck.t);
  if (i === top) { if (tapHook.ask && tapHook.ask(i)) return; pile[i].flipT = pile[i].flipT ? 0 : 1; }
  else { deck.t = i; for (const c of pile) c.flipT = 0; }
}
let wheelLock = 0;
addEventListener('wheel', (e) => {
  const dv = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (performance.now() < wheelLock || Math.abs(dv) < 4) return;
  wheelLock = performance.now() + 420;
  if (mode.t < 0.5) { deck.t = clamp(Math.round(deck.t) + Math.sign(dv), 0, NC - 1); for (const c of pile) c.flipT = 0; }
  else flowRot.t = Math.round(flowRot.t) + Math.sign(dv);
}, { passive: true });
addEventListener('keydown', (e) => {
  if (e.target instanceof Element && e.target.closest('button, input, select, textarea, dialog')) return;
  const flow = mode.t > 0.5;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const s = e.key === 'ArrowRight' ? 1 : -1;
    if (flow) flowRot.t = Math.round(flowRot.t) + s;             // turn the ring to the next place
    else deck.t = clamp(Math.round(deck.t) + s, 0, NC - 1);      // turn over the next photo
  }
  if (e.key === ' ' || e.key === 'Enter') {
    if (flow) setMode(0);                                        // take the place in front
    else if (e.key === ' ') { const c = pile[Math.round(deck.t)]; c.flipT = c.flipT ? 0 : 1; }
  }
  if (e.key === 'f' || e.key === 'F') setMode(flow ? 0 : 1);
  if (e.key === 'Escape') setMode(0);
});
bDeck.addEventListener('click', () => { setMode(0); bDeck.blur(); });
bFlow.addEventListener('click', () => { setMode(1); bFlow.blur(); });

export { mouse, mouseS, ray, ndc, drag, tapHook };
