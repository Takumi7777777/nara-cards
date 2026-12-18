// core/scene.js: the stage. The renderer and camera, the background, the card itself (its shape and shader),
// the pool of light on the floor and the big type behind the cards.
import * as THREE from 'three';
import { rnd, SRGB, tones } from './util.js';
import { PLACES, pad } from './data.js';
import { CW, CH, PH, scratch, sx, plain, photoDepth } from './faces.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, Math.min(innerWidth, innerHeight) < 600 ? 1.6 : 2));   // phones: fewer pixels, steadier frames
renderer.autoClear = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

// Every card face is painted on one scratch canvas (faces.js) and sent to the GPU straight away, so the page never
// holds a canvas per card. bake(paint) makes a texture; bake(paint, t) repaints one (placeholder → photo).
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function bake(paint, t) {
  sx.save(); paint(sx); sx.restore();
  sx.globalAlpha = 1; sx.globalCompositeOperation = 'source-over'; sx.textAlign = 'left'; plain(sx);
  if (!t) { t = new THREE.CanvasTexture(scratch); t.colorSpace = SRGB; t.anisotropy = maxAniso; }
  t.needsUpdate = true; renderer.initTexture(t);
  return t;
}
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error(src)); im.src = src; });
}
const avgC = (() => { const c = document.createElement('canvas'); c.width = c.height = 8; return c.getContext('2d', { willReadFrequently: true }); })();
function average(im, out) {
  avgC.drawImage(im, 0, 0, 8, 8);
  const d = avgC.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  return out.setRGB(r / 16320, g / 16320, b / 16320, SRGB);
}

// background: a full-screen gradient that takes on the current card's colours
const bgScene = new THREE.Scene(), bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const bgMat = new THREE.ShaderMaterial({
  uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uM: { value: new THREE.Vector2() }, uT: { value: 0 }, uFlow: { value: 0 }, uAsp: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    varying vec2 vUv; uniform vec3 uA, uB; uniform vec2 uM; uniform float uT, uFlow, uAsp;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0);
      float d = length(p - vec2(uM.x * 0.25, -uM.y * 0.2 + 0.05));
      vec3 c = mix(uB, uA, smoothstep(0.0, 0.9, d));
      c *= 1.0 - 0.35 * smoothstep(0.4, 1.1, length(p));
      c += (h(vUv * 900.0 + floor(uT * 24.0)) - 0.5) * 0.012;       // film grain
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat));

// ---- card material: rounded corners, two faces, bend, glossy sheen
const CARD_W = 3, CARD_H = CARD_W * CH / CW;
const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H, 24, 32);
const CARD_VS = `
  uniform float uBend, uLift;
  varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; varying vec3 vWT; varying float vLean;
  void main(){
    vUv = uv;
    vec3 p = position;
    float bx = p.x / ${(CARD_W / 2).toFixed(2)};
    p.z += uBend * (bx * bx - 0.33) * 0.55 + uLift * (1.0 - bx * bx) * 0.2;   // the card bows while it moves
    vec3 n = normalize(vec3(-uBend * bx * 0.75, 0.0, 1.0));
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * n);
    // for a second picture (app.second): the card's own "to the right", and how far the camera stands to that side of the card's middle
    vWT = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
    vLean = dot(normalize(cameraPosition - modelMatrix[3].xyz), vWT);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
// uArt0 / uArt1: the picture's window on the front face, in uv (photo cards and the "next" card differ).
// uLoad: 0 while the photo is still on its way (the window shows uTint), 1 once it has arrived.
// uFront2 / uBack2, uHas2, uRule, uRule2: a second picture for a face, shown instead of the first as the card is
// leaned to one side (app.second, in core.js; the numbers of the rule are explained at SECOND below). A face with
// no second picture, or a rule whose amount is 0, never enters that branch: the card is drawn exactly as before.
const CARD_FS = `
  uniform sampler2D uFront, uBack, uDepth; uniform float uOpacity, uDim, uMirror, uFloorY, uLoad; uniform vec2 uSize, uTilt, uArt0, uArt1; uniform vec3 uTint;
  uniform sampler2D uFront2, uBack2; uniform vec2 uHas2; uniform vec4 uRule; uniform vec3 uRule2;
  varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; varying vec3 vWT; varying float vLean;
  // how much of [0, x] the second picture covers when it fills the first b of every stripe
  // (not called "under": main() has a local variable of that name, and some phone drivers will not have a function and a variable share one)
  float covered(float x, float b){ return floor(x) * b + min(fract(x), b); }
  float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main(){
    vec2 p = (vUv - 0.5) * uSize;
    float d = sdRound(p, uSize * 0.5, 0.16);
    float aa = fwidth(d) * 1.2;
    float a = 1.0 - smoothstep(-aa, aa, d);
    if (a < 0.01) discard;
    bool front = gl_FrontFacing != (uMirror > 0.5);   // a mirrored copy turns its winding inside out
    // parallax inside the picture: near parts slide against far ones as the viewing angle changes
    vec2 uv = vUv;
    vec2 ia0 = step(uArt0, vUv) * step(vUv, uArt1);
    if (front && ia0.x * ia0.y > 0.5) {
      // Walk along the line of sight from the nearest depth (1) to the farthest (0) and stop at the first painted layer
      // it meets. A layer of depth h is drawn shifted by k * (h - 0.5), so each layer slides as a rigid sheet and a near
      // layer properly covers what is behind it. (Shifting each pixel by its own depth instead stretches and doubles the
      // picture wherever two layers meet, which showed as warped lanterns when a card was held at a steep angle.)
      vec2 k = uTilt * 0.17 * vec2(1.0, ${(CW / CH).toFixed(4)});
      float h = 0.0, hPrev = 1.0, dPrev = 0.0;
      for (int i = 0; i <= 18; i++) {
        float hh = 1.0 - float(i) / 18.0;
        float dd = texture2D(uDepth, vUv + k * (hh - 0.5)).r;
        if (dd >= hh) {
          float over = hPrev - dPrev, under = dd - hh;      // how far above the surface last step, how far below now
          h = i == 0 ? hh : mix(hh, hPrev, under / max(over + under, 1e-4));
          break;
        }
        hPrev = hh; dPrev = dd;
      }
      uv = clamp(vUv + k * (h - 0.5), uArt0 + 0.002, uArt1 - 0.002);
    }
    vec3 col = front ? texture2D(uFront, uv).rgb : texture2D(uBack, vec2(1.0 - vUv.x, vUv.y)).rgb;
    // a second picture on this face: it takes over as the card is leaned to the left or to the right.
    // lean = sine of the angle between the line of sight and the card's upright middle plane (at the card's centre,
    // plus a share, uRule2.x, of how that differs from pixel to pixel: the change then sweeps across the card).
    // off = that angle, counted from the rule's zero point (uRule2.z: straight on unless a part has moved it).
    // b = how far the change has got, 0..1. With stripes (uRule.w of them across the card), b is the share of every
    // stripe the second picture fills, growing from the side the card is leaned to; without, the two simply cross-fade.
    float rib = 0.0;
    if ((front ? uHas2.x : uHas2.y) > 0.5 && uRule.x > 0.0) {
      float lean = mix(vLean, dot(normalize(cameraPosition - vWP), normalize(vWT)), uRule2.x);
      float off = asin(clamp(lean, -1.0, 1.0)) - uRule2.z;
      float b = clamp((abs(off) - uRule.y) / max(uRule.z - uRule.y, 1e-4), 0.0, 1.0) * uRule.x, k2 = b;
      if (uRule.w > 0.5) {
        float xs = vUv.x * uRule.w * (off < 0.0 ? -1.0 : 1.0), w = max(fwidth(xs), 1e-4);
        k2 = (covered(xs + w * 0.5, b) - covered(xs - w * 0.5, b)) / w;          // exact coverage of this pixel: no jagged stripes
        // each stripe is a tiny rounded lens: a thin line of light on it that slides across as the card leans,
        // and a darker groove where two of them meet (fading out where the stripes get too fine to draw)
        float u = fract(vUv.x * uRule.w), fine = 1.0 - smoothstep(0.25, 0.6, w);
        float at = u - 0.5 - clamp(lean * 1.6, -0.36, 0.36);
        rib = (exp(-at * at * 90.0) - 0.22 * exp(-(0.5 - abs(u - 0.5)) * 14.0)) * uRule2.y * uRule.x * fine;
      }
      vec4 c2 = front ? texture2D(uFront2, uv) : texture2D(uBack2, vec2(1.0 - vUv.x, vUv.y));
      col = mix(col, c2.rgb, c2.a * k2);
    }
    // a photo that has just arrived fades up out of the placeholder colour
    vec2 ac = ((uArt0 + uArt1) * 0.5 - 0.5) * uSize, ah = (uArt1 - uArt0) * 0.5 * uSize;
    float inArt = front ? 1.0 - smoothstep(-0.006, 0.006, sdRound(p - ac, ah, ${(26 / CW * CARD_W).toFixed(4)})) : 0.0;
    col = mix(col, uTint, inArt * (1.0 - uLoad));
    vec3 N = normalize(vWN) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(cameraPosition - vWP);
    vec3 L = normalize(vec3(-0.4, 0.7, 0.8));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 60.0);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col = col * (0.82 + 0.25 * max(dot(N, L), 0.0)) * (1.0 - uDim);
    // holographic foil on the picture: hue shifts with the viewing angle as the card tilts
    vec2 ia = step(uArt0, vUv) * step(vUv, uArt1);
    float ph = dot(N, V) * 3.0 + dot(N.xy, vec2(2.0, 1.4)) + vUv.x * 1.5 - vUv.y;
    vec3 foil = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ph));
    col += foil * ia.x * ia.y * (front ? 1.0 : 0.0) * (0.012 + 0.07 * fres + 0.16 * spec);
    col += vec3(1.0, 0.97, 0.92) * (spec * 0.3 + fres * 0.08);
    col += vec3(1.0, 0.97, 0.92) * rib * (0.35 + 0.65 * max(dot(N, L), 0.0) + 2.0 * spec);   // (rib is 0 unless a second picture is in play)
    col = mix(col, vec3(1.0), smoothstep(-0.02, 0.0, d) * 0.18);  // hairline edge
    float fade = uMirror > 0.5 ? pow(smoothstep(uFloorY - 2.0, uFloorY, vWP.y), 2.0) * 0.28 : 1.0;
    gl_FragColor = vec4(col, a * uOpacity * fade);
    #include <colorspace_fragment>
  }`;

const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 340;
  const g = c.getContext('2d'), soft = 'filter' in g; let x = 50;
  if (soft) g.filter = 'blur(22px)';
  else { x -= 1000; g.shadowColor = '#000'; g.shadowBlur = 44; g.shadowOffsetX = 1000; }   // Safari has no canvas filter: the shape is drawn off the canvas and only its shadow falls on it (44 = the same softness)
  g.fillStyle = 'rgba(0,0,0,1)'; g.beginPath(); g.roundRect(x, 50, 156, 240, 20); g.fill();
  return new THREE.CanvasTexture(c);
})();

// ---- a second picture per face (what parts reach as app.second). One rule for all cards:
// SECOND.rule = (amount, from, to, stripes) and SECOND.more = (sweep, sheen, center); the angles in radians.
//   amount   0 = the second picture never shows (as if there were none) … 1 = the lean alone decides
//   from, to the lean, in degrees to the left or right of the zero point, at which the change begins and at which it is complete
//   center   the zero point: the lean (degrees, signed as secondLean gives it) that counts as "not leaned". 0 = straight on
//   stripes  how many upright stripes across the card the change runs along; 0 = a plain cross-fade
//   sweep    0 = the whole card changes at once … 1 = each point by its own line of sight (true perspective)
//   sheen    how bright the fine line of light on every stripe is
const RAD = Math.PI / 180;
const SECOND = { rule: new THREE.Vector4(0, 6 * RAD, 14 * RAD, 0), more: new THREE.Vector3(0.3, 0, 0) };
// a texture for a second picture, from a canvas the caller painted (same settings as every card face; sent to the GPU now, not at first sight)
function secondTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = SRGB; t.anisotropy = maxAniso; renderer.initTexture(t);
  return t;
}
// show (or, with null, stop showing) a second picture on one face of a card: side = 'front' or 'back'
function setSecond(c, side, tex) {
  const k = side === 'back' ? 'uBack2' : 'uFront2', xy = side === 'back' ? 'y' : 'x';
  for (const m of [c.mat, c.rmat]) { m.uniforms[k].value = tex || null; m.uniforms.uHas2.value[xy] = tex ? 1 : 0; }
}
const getSecond = (c, side) => c.mat.uniforms[side === 'back' ? 'uBack2' : 'uFront2'].value;
// how far a card is leaned to the left or right as the camera sees it, in degrees: the very angle the shader goes by
// (vLean above). 0 = seen straight on; the sign says to which side.
const _lp = new THREE.Vector3(), _lt = new THREE.Vector3();
function secondLean(c) {
  c.mesh.updateWorldMatrix(true, false);
  const m = c.mesh.matrixWorld;
  _lt.setFromMatrixColumn(m, 0).normalize(); _lp.setFromMatrixPosition(m).sub(cam.position).negate().normalize();
  return Math.asin(Math.max(-1, Math.min(1, _lp.dot(_lt)))) / RAD;
}
const ART = { ...PH, r: 26 };   // the photo's window on a photo card, with the radius of its corners

const FLOOR_Y = -2.35;
const mirrorM = new THREE.Matrix4().makeTranslation(0, FLOOR_Y, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -FLOOR_Y, 0));
// One card: a group (shadow + two-faced mesh) and its mirrored copy for the glossy floor of the flow scene.
// Which pictures it shows is decided later by setFaces().
function makeCard(i) {
  const mk = (mirror) => new THREE.ShaderMaterial({
    uniforms: { uFront: { value: null }, uBack: { value: null }, uDepth: { value: photoDepth }, uArt0: { value: new THREE.Vector2() }, uArt1: { value: new THREE.Vector2(1, 1) },
      uTint: { value: new THREE.Color() }, uLoad: { value: 1 }, uTilt: { value: new THREE.Vector2() }, uOpacity: { value: 1 }, uDim: { value: 0 },
      uFront2: { value: null }, uBack2: { value: null }, uHas2: { value: new THREE.Vector2() }, uRule: { value: SECOND.rule }, uRule2: { value: SECOND.more },
      uBend: { value: 0 }, uLift: { value: 0 }, uSize: { value: new THREE.Vector2(CARD_W, CARD_H) }, uMirror: { value: mirror }, uFloorY: { value: FLOOR_Y } },
    vertexShader: CARD_VS, fragmentShader: CARD_FS, side: THREE.DoubleSide, transparent: true, depthWrite: !mirror,
  });
  const mat = mk(0), rmat = mk(1);
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(cardGeo, mat); mesh.userData.i = i;
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 1.55, CARD_H * 1.45), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false }));
  sh.position.set(0.12, -0.3, -0.12);
  g.add(sh, mesh); g.visible = false; scene.add(g);
  const refl = new THREE.Mesh(cardGeo, rmat); refl.matrixAutoUpdate = false; refl.renderOrder = -1; refl.visible = false; scene.add(refl);
  return { g, mesh, mat, rmat, refl, sh, flip: 0, flipT: 0, jitter: (rnd() - 0.5) * 0.09, load: 1, loadT: 1, own: null, photo: null, im: null, failed: false, ready: false, label: '', col: tones(new THREE.Color('#777777')) };
}
function setFaces(c, front, back, depth, r, tint) {
  for (const m of [c.mat, c.rmat]) {
    const U = m.uniforms; U.uFront.value = front; U.uBack.value = back; U.uDepth.value = depth;
    U.uArt0.value.set(r.x / CW, 1 - (r.y + r.h) / CH); U.uArt1.value.set((r.x + r.w) / CW, 1 - r.y / CH);
    if (tint) U.uTint.value.copy(tint);
  }
}

// flow scene: a soft pool of light under the ring (the orbits of light on the floor are a part: parts/orbit.js)
const RING_R = 5.2, RING_Z = 3.4 - RING_R;
const radial = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
})();
const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry((RING_R + 4) * 2, (RING_R + 4) * 2), new THREE.MeshBasicMaterial({ map: radial, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.set(0, FLOOR_Y - 0.01, RING_Z); scene.add(floorGlow);

// big background type (DOM), one per place
const bgtext = document.getElementById('bgtext');
const bigK = PLACES.map((p) => {
  const d = document.createElement('div'); d.className = 'bigk'; d.textContent = p.name;
  d.style.fontSize = `min(20vh, 15vw, ${(74 / Array.from(p.name).length).toFixed(1)}vh)`;   // long names still fit the height
  d.style.opacity = 0; bgtext.appendChild(d); return d;
});
// (the number in front of the English name is the place's position on the ring: a text node of its own, so that
// re-sorting the ring can rewrite it)
const bigN = PLACES.map((p, j) => document.createTextNode(`${pad(j + 1)} · ${p.nameEn}`));
const bigE = PLACES.map((p, j) => {
  const d = document.createElement('div'); d.className = 'bigen'; d.append(bigN[j]);
  const b = document.createElement('b');
  p.copy.split('、').forEach((part, n, all) => { b.append(part + (n < all.length - 1 ? '、' : '')); if (n < all.length - 1) b.append(document.createElement('br')); });
  d.append(b, document.createElement('i')); d.style.opacity = 0; bgtext.appendChild(d); return d;
});

// the camera's two homes: in front of the pile (camZ), and above the ring (camFlow)
let camZ = 11.5;
const camFlow = new THREE.Vector3(0, 2.6, 13.2);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  camZ = Math.max(10.4, 4.9 / ((innerWidth <= 600 ? 0.78 : 0.63) * cam.aspect)); // larger cards on phones
  camFlow.set(0, 2.6, Math.max(13.2, 3.4 + 4.6 / (0.63 * cam.aspect)));
  bgMat.uniforms.uAsp.value = cam.aspect;
}
addEventListener('resize', resize); resize();

export { renderer, scene, cam, bake, loadImage, average, bgScene, bgCam, bgMat, CARD_W, CARD_H, FLOOR_Y, mirrorM, makeCard, setFaces,
  RING_R, RING_Z, floorGlow, bigK, bigE, bigN, camZ, camFlow, SECOND, secondTexture, setSecond, getSecond, secondLean, ART };
