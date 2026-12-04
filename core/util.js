// core/util.js: small tools every other file leans on. Nothing here knows about cards or places.
import * as THREE from 'three';

// what the address bar asked for: ?t= ?p= ?i= ?flip ?flow= for tests, ?off= ?only= ?on= to switch parts
const Q = new URLSearchParams(location.search);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const outBack = (x) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const damp = (a, b, r, dt) => lerp(a, b, 1 - Math.exp(-r * dt));
const mod = (a, n) => ((a % n) + n) % n;
const TAU = Math.PI * 2;
let seed = 3;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const reseed = (n) => { seed = n; };   // (another file cannot assign to seed directly)

// colours a place (or one photo) lends to the room: two background tones and an accent for dust and sparks
const SRGB = THREE.SRGBColorSpace, _hsl = { h: 0, s: 0, l: 0 };
function tones(src, out = { a: new THREE.Color(), b: new THREE.Color(), accent: new THREE.Color() }) {
  src.getHSL(_hsl, SRGB);
  out.a.setHSL(_hsl.h, Math.min(0.5, _hsl.s * 1.3 + 0.08), 0.065, SRGB);
  out.b.setHSL(_hsl.h, Math.min(0.5, _hsl.s * 1.3 + 0.1), 0.19, SRGB);
  out.accent.setHSL(_hsl.h, clamp(_hsl.s * 1.8 + 0.15, 0.3, 0.7), 0.64, SRGB);
  return out;
}

// a critically damped spring: position and velocity stay continuous (no jumps when the target changes)
class Spring {
  constructor(x = 0, k = 140, z = 0.92) { this.x = x; this.v = 0; this.t = x; this.k = k; this.c = 2 * Math.sqrt(k) * z; }
  step(dt) { const n = Math.ceil(dt / 0.008), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.t - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } }
}

export { Q, clamp, lerp, smooth, ease, outBack, damp, mod, TAU, rnd, reseed, SRGB, tones, Spring };
