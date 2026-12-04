// parts/arc.js: the rim of the wheel. A thin line of light on the floor, right under the ring of covers.
// Two things are drawn, and nothing else: no ticks, no needle, no numbers.
//   · a bead of light under every cover. The beads are part of the wheel: they are placed at the angle the core
//     gives for each cover (app.ring.angle), so they turn exactly as far as the ring turns, sway with it, and slide
//     with a cover when the ring is put in another order. Seeing the beads travel is what says "this is turning".
//   · a lit stretch centred under the cover in front, reaching out the same distance to the left and to the right.
//     Its length is the walk to the place in front: one number (minutes), read off the ring's continuous position
//     so it has a value between two covers too, then put through a critically damped spring, so it opens out to
//     both sides as you turn to a further place and closes in as you turn back. At 「あなたの一枚」 it draws in
//     to nothing.
// It is dimmer at rest and brighter while the ring turns: up at once, down slowly. It never goes dark in flow mode,
// because its length is information.
// It lies on the same circle as the orbit of parts/orbit.js, so with both on it reads as a stretch of that
// orbit lit up rather than as one more line. Without orbit it is a stretch of light and five beads.
// Needs: walk (place.data.walkMinutes). Listens to: 'tick' (the spring and the brightness), 'draw', 'order'.
// Gives the other parts: app.data.arc (see the end of setup). It shows no number itself; the parts that do read it.
export default { name: 'arc', needs: ['walk'], setup };

// How far the lit stretch reaches to each side, for a walk of so many minutes. It can take the whole rim: an hour's
// walk (FULL_MIN) lights the full circle, and anything longer stays there. In between it follows an exponential
// curve, so near places stay short and easy to tell apart in front of you, and far ones sweep right round the ring:
//   reach = half a turn × (e^(CURVE·x) − 1) / (e^CURVE − 1),   x = minutes / FULL_MIN
// CURVE says how sharply it bends: 0 would be a straight line, 4 or 5 a steep exponential. 2.5 is the gentler one the
// author asked for (an exponential, but not a steep one). With it, each side reaches about 13° at 14 min, 18° at 18 min,
// 56° at 36 min, 108° at 49 min, 180° at 60 min.
const FULL_MIN = 60, CURVE = 2.5;
const END_FADE = 0.14;       // each end of the stretch fades out over at most this much of the rim (radians)
const reach = (minutes) => {
  const x = Math.min(Math.max(minutes / FULL_MIN, 0), 1);
  return (Math.PI + END_FADE) * (Math.exp(CURVE * x) - 1) / (Math.exp(CURVE) - 1);   // + END_FADE: at a full hour the two ends overlap at the back, so the circle closes with no gap
};
const HALF = 0.4;            // the band of floor the light is painted on reaches this far either side of the line
const REST = 0.7;            // brightness of the stretch while nothing turns (1 = turning)

function setup(app) {
  const { THREE, scene } = app, { clamp, lerp, smooth, ease, damp, mod, TAU } = app.math;
  const R = app.ring.radius, N = app.ring.count, STEP = app.ring.step;
  const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);   // any angle → −π … π, 0 = facing you

  // ---- the band: a flat ring on the floor. Each vertex carries its angle round the ring (0 = front, positive to
  // the right, like app.ring.angle) and its distance from the line, so the shader works in those two numbers.
  const SEG = 360, pos = [], ang = [], off = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const a = -Math.PI + TAU * i / SEG, s = Math.sin(a), c = Math.cos(a);
    pos.push(s * (R - HALF), 0, c * (R - HALF), s * (R + HALF), 0, c * (R + HALF)); ang.push(a, a); off.push(-HALF, HALF);
    if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aAng', new THREE.Float32BufferAttribute(ang, 1));
  geo.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 1));
  geo.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uLen: { value: 0 }, uFront: { value: 0 }, uGlow: { value: 0 },
      uDot: { value: new Array(N).fill(0) }, uDotA: { value: new Array(N).fill(0) } },
    vertexShader: `attribute float aAng, aOff; varying float vAng, vOff;
      void main(){ vAng = aAng; vOff = aOff; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uC; uniform float uA, uLen, uFront, uGlow, uDot[${N}], uDotA[${N}];
      varying float vAng, vOff;
      float wrap(float a){ return a - 6.2831853 * floor((a + 3.1415927) / 6.2831853); }
      void main(){
        float d = vOff;
        // the line: thin, but a little thicker and much brighter than the orbit it lies on, or its length could
        // not be read on a phone. Seen from far away it would be thinner than a pixel and flicker, so it is never
        // drawn thinner than the pixel it falls on; it gets fainter instead.
        float w = max(0.03, fwidth(d) * 0.75);
        float line = exp(-d * d / (w * w)) * min(1.0, 0.06 / w);
        float halo = exp(-abs(d) / 0.15) * (0.3 + 0.2 * uGlow);
        // along the ring: s = 0 at the cover in front, negative to its left, positive to its right. The stretch
        // runs from -uLen to +uLen, so it grows out of the middle to both sides, as far as right round to the back.
        // Almost even along its length (its length is what it says), a touch brighter in the middle, and each end
        // is a short fade, not a cut: a fixed stretch of rim at most, so a long arc does not get a long tail.
        float s = wrap(vAng - uFront);
        float t = 1.0 - abs(s) / max(uLen, 0.0001);            // 1 under the front cover, 0 at either end
        float fade = max(min(0.12 * uLen, ${END_FADE.toFixed(2)}), 0.0001);
        float lit = smoothstep(0.0, fade, uLen - abs(s)) * mix(0.9, 1.0, clamp(t, 0.0, 1.0)) * smoothstep(0.0, 0.02, uLen);
        float I = (line * 1.4 + halo) * lit * mix(${REST.toFixed(2)}, 1.0, uGlow);
        // the beads: one under each cover, round on the floor (so the camera sees them as flat ovals)
        for (int i = 0; i < ${N}; i++) {
          float a = wrap(vAng - uDot[i]) * ${R.toFixed(3)};
          float q = a * a + d * d;
          I += (exp(-q / 0.0052) + 0.3 * exp(-sqrt(q) / 0.13)) * uDotA[i];
        }
        vec3 col = mix(uC, vec3(1.0), clamp(I - 0.55, 0.0, 0.6)) * I * uA;     // where the light is strongest it burns white
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, app.ring.floorY, app.ring.z); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);

  // ---- the ring's order, as places (read again whenever it changes)
  let seq = [];
  const reorder = () => { seq = app.order.get().map((id) => app.place(id)); };
  reorder(); app.on('order', reorder);
  const minutesOf = (p) => (p.kind === 'place' && p.data.walkMinutes >= 1 ? p.data.walkMinutes : 0);

  // ---- motion. len is the stretch's length in minutes: a spring that follows the walk to whatever is in front.
  const K = 70, C = 2 * Math.sqrt(K);                    // critically damped: it arrives without overshooting
  let len = 0, vel = 0, target = 0, show = 0, glow = 0, front = 0, started = false;
  app.on('tick', ({ dt, state }) => {
    // the walk to "what is in front", for any position of the ring: halfway between two covers, halfway between
    // their minutes. The "next" card has no walk, so the stretch draws in toward it (and show goes to 0).
    const r = mod(state.ring, N), i0 = Math.floor(r) % N, k = r - Math.floor(r), a = seq[i0], b = seq[(i0 + 1) % N];
    target = lerp(minutesOf(a), minutesOf(b), k);
    show = lerp(minutesOf(a) ? 1 : 0, minutesOf(b) ? 1 : 0, k);
    if (!started || state.flow < 0.002) { len = target; vel = 0; started = true; }   // out of sight: no catching up to do
    for (let n = Math.ceil(dt / 0.008), h = dt / n, i = 0; i < n; i++) { vel += ((target - len) * K - vel * C) * h; len += vel * h; }
    // brightness: up at once when the ring moves, down slowly when it stops
    const moving = clamp(Math.abs(state.ringSpeed) / 0.7);
    glow = damp(glow, moving, moving > glow ? 16 : 1.3, dt);
  });

  const U = mat.uniforms, white = new THREE.Color(0xffffff);
  app.on('draw', ({ state }) => {
    const fk = ease(state.flow);
    mesh.visible = fk > 0.004;
    if (!mesh.visible) return;
    mesh.position.y = state.floorY;
    // Where "in front" is right now. The whole ring sways a little, so it is not simply angle 0: it is where the
    // cover in front would be if the ring had stopped exactly on it.
    const f = state.front;
    front = app.ring.angle(f.id) - (seq.indexOf(f) - state.ring) * STEP;
    app.places.forEach((p, j) => {
      const a = wrap(app.ring.angle(p.id));
      U.uDot.value[j] = a;
      U.uDotA.value[j] = lerp(0.42, 1, 1 - smooth(0, STEP * 0.6, Math.abs(wrap(a - front)))) * lerp(0.8, 1, glow);   // the bead in front is the brightest
    });
    U.uA.value = fk; U.uGlow.value = glow; U.uFront.value = front;
    U.uLen.value = reach(len);
    // The same colour as the orbit it lies on, a little toward white, whiter still while it turns. The shader adds
    // its light straight onto the screen, so the colour is handed over already in screen (sRGB) values: the soft
    // edges then fade the way they are written, instead of being stretched wide by a conversion afterwards.
    U.uC.value.copy(app.accent).multiplyScalar(1.12).convertLinearToSRGB().lerp(white, 0.3 + 0.2 * glow);
  });

  // ---- for the parts that show the number. A single object that is kept up to date (motion is worked out in
  // 'tick', so a 'draw' listener reads this frame's values whichever part app.js lists first):
  //   minutes  the stretch's length right now, in minutes (a moving number; at rest it is the place's own)
  //   show     1 while a place is in front, 0 at the "next" card, in between on the way
  //   glow     0 at rest … 1 while the ring turns
  //   front()  the angle of "in front" right now (the ring sways)
  //   at(angle, out, side)  a point on the line as a THREE.Vector3; side moves it across the line, toward you if positive
  const _v = new THREE.Vector3();
  app.data.arc = {
    get minutes() { return len; }, get show() { return show; }, get glow() { return glow; },
    front: () => front,
    at(angle, out = _v, side = 0) { return out.set(Math.sin(angle) * (R + side), app.state.floorY, Math.cos(angle) * (R + side) + app.ring.z); },
  };

  const deg = (a) => +(a * 180 / Math.PI).toFixed(1);
  app.debug('arc', () => ({
    minutes: +len.toFixed(2), target: +target.toFixed(2), degrees: Math.min(360, deg(U.uLen.value * 2)), eachSide: Math.min(180, deg(U.uLen.value)), brightness: +lerp(REST, 1, glow).toFixed(3), show: +show.toFixed(2),
    front: deg(front), dots: Object.fromEntries(app.places.map((p) => [p.id, deg(wrap(app.ring.angle(p.id)))])),
  }));
}
