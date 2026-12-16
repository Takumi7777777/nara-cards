// parts/goal-reminder.js: the reminder that time is running out, said with the room instead of with words.
// Two things, both driven by the free time left (the time to the deadline minus the walk to the end point):
//   · dusk: over the last DUSK_MIN minutes of free time the room's background turns from the place's colour to an
//     evening sky (orange at the horizon, rose, indigo above), an afterglow grows along the horizon, and the end
//     point's bead on the floor (parts/goal.js) goes down with it like the sun: from pale gold to orange, a little
//     bigger, a soft round glow about it. Cards, photos, the arc and the dust keep their own colours.
//   · the last call: at the moment only the walk is left, the 終点 card rises out of that bead and comes into your
//     hand by itself, glowing. Once for each setting (end point + deadline), never while a finger is dragging or
//     holding a card up close.
// It only reads app.data.goal, writes goal.sink and asks goal.call(). Switch it off (?off=goal-reminder) and the
// bead stays pale, nothing changes colour and nothing comes by itself; setting an end point works as before.
// Needs: goal. Listens to: 'tick' 'draw'.
export default { name: 'goal-reminder', needs: ['goal'], setup };

const DUSK_MIN = 60;       // dusk begins when this many minutes of free time are left
const STRENGTH = 0.45;     // how much of the room's own colour the evening sky replaces at the horizon at the very end (0 … 1).
                           // Try another in the address bar: ?dusk=0.3  ?dusk=0.6  (0.85 was the first, heavy version)
const ZENITH = 0.4;        // of that, how much is left at the top of the screen: the place's own colour stays overhead
const CALLED = 'naracards.goal.called.v1';

function setup(app) {
  const { THREE } = app, { clamp, lerp, smooth, ease, damp } = app.math, goal = app.data.goal, state = app.state;
  const asked = parseFloat(app.params.get('dusk')), K = asked >= 0 && asked <= 1 ? asked : STRENGTH;
  const TEST = ['goal', 'left', 'now', 'rate'].some((k) => app.params.has(k));   // goal's test clock: then nothing is kept on this device

  // ---- the evening sky: one sheet across the whole view, at the very back. It is drawn before everything else in
  // the scene (renderOrder −100) and writes no depth, so it covers only the core's background: every card, mirror
  // image and light on the floor is drawn over it afterwards.
  const mat = new THREE.ShaderMaterial({
    uniforms: { uDusk: { value: 0 }, uHor: { value: 0.4 }, uK: { value: K }, uTop: { value: ZENITH }, uBand: { value: 1 },
      uLo: { value: new THREE.Color('#ff8a3c') }, uMid: { value: new THREE.Color('#b8425a') }, uHi: { value: new THREE.Color('#2a1e4a') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uDusk, uHor, uK, uTop, uBand; uniform vec3 uLo, uMid, uHi;
      void main(){
        float up = clamp((vUv.y - uHor) / max(1.0 - uHor, 0.001), 0.0, 1.0), dn = clamp((uHor - vUv.y) / max(uHor, 0.001), 0.0, 1.0);
        vec3 sky = up < 0.42 ? mix(uLo, uMid, up / 0.42) : mix(uMid, uHi, (up - 0.42) / 0.58);
        vec3 c = vUv.y >= uHor ? sky : mix(uLo, uMid * 0.55, smoothstep(0.0, 0.8, dn));      // the floor: the same light, dying away toward you
        float band = exp(-pow((vUv.y - uHor) / 0.045, 2.0)) * uBand;                              // the afterglow along the horizon
        c += vec3(1.0, 0.78, 0.5) * band * 0.35 * uDusk;
        float a = uDusk * uK * mix(1.0, uTop, smoothstep(0.0, 0.9, up)) * mix(1.0, 0.8, dn);
        gl_FragColor = vec4(c, clamp(a + band * 0.12 * uDusk, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: true, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  sky.frustumCulled = false; sky.renderOrder = -100; sky.visible = false; app.scene.add(sky);

  // ---- the glow: a soft round light, added to whatever is behind it. It is wherever goal says the end point is
  // (goal.pos): about the bead on the floor while the card is down, behind the card once it is up.
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(0.35, 'rgba(255,150,70,.45)'); r.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const haloG = new THREE.Group(); haloG.renderOrder = 945; app.scene.add(haloG);   // behind the card (950), over the dimmed room (940)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, opacity: 0 }));
  haloG.add(halo); halo.visible = false;

  // ---- which settings have already had their call (kept on the device too, so a reload does not call again)
  let calledKeys = [];
  if (!TEST) try { const a = JSON.parse(localStorage.getItem(CALLED) || '[]'); if (Array.isArray(a)) calledKeys = a.slice(-4); } catch (e) {}
  const keyOf = () => `${goal.id}|${goal.at}`;

  let dusk = 0, strong = 0, wasUp = false;
  app.on('tick', ({ dt }) => {
    // an end point with no time (phase 'none') is no reason for dusk; in hand, what is on top decides (Infinity = no time)
    const p = goal.preview, minutes = p !== null ? Math.min(p, DUSK_MIN) : goal.phase !== 'none' ? goal.slack : DUSK_MIN;
    dusk = damp(dusk, 1 - smooth(0, DUSK_MIN, minutes), 1.5, dt);      // it slides there: setting, clearing or coming back to the tab never jumps
    if (dusk < 0.0005) dusk = 0;
    goal.sink = dusk;                                                    // the sun goes down with the colour (goal shows it in its bead)
    const last = goal.phase === 'last' || goal.phase === 'over';
    // the card has come for this deadline before, and the visitor has just put it back with another end point: they have seen it
    if (wasUp && !goal.inHand && last && !calledKeys.includes(keyOf()) && calledKeys.some((k) => k.endsWith(`|${goal.at}`))) calledKeys.push(keyOf());
    wasUp = goal.inHand;
    strong = damp(strong, last ? (goal.inHand ? 1 : 0.45) : goal.phase !== 'none' ? 0.25 : 0, 3, dt);
    if (last && state.time > 2 && !state.dragging && state.zoom < 0.05 && !calledKeys.includes(keyOf()) && goal.call()) {
      calledKeys.push(keyOf()); calledKeys = calledKeys.slice(-4);
      if (!TEST) try { localStorage.setItem(CALLED, JSON.stringify(calledKeys)); } catch (e) {}
      // (a browser refuses to vibrate before the visitor has touched the page, and says so in the console: do not ask then)
      try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([12, 60, 12]); } catch (e) {}
    }
  });

  const far = new THREE.Vector3(), s = {};
  app.on('draw', () => {
    sky.visible = dusk >= 0.004;
    if (sky.visible) {
      // the horizon: the far side of the ring's floor; in deck mode (no floor in sight) 62% down the screen
      app.toScreen(far.set(0, state.floorY, app.ring.z - app.ring.radius), s);
      mat.uniforms.uHor.value = 1 - lerp(0.62, clamp(s.y / innerHeight, 0.2, 0.8), ease(state.flow));
      mat.uniforms.uDusk.value = dusk;
      mat.uniforms.uBand.value = ease(state.flow);   // the afterglow lies on the ring's floor: with no floor in sight (deck mode) there is none
    }
    const a = strong * goal.show * (0.75 + 0.25 * Math.sin(state.time * Math.PI * 2 / 2.4));   // one breath every 2.4 s
    halo.visible = a > 0.004;
    if (halo.visible) {
      halo.position.copy(goal.pos); halo.quaternion.copy(app.camera.quaternion);
      halo.scale.setScalar(goal.size * 2.4); halo.material.opacity = a;
    }
  });

  app.debug('goalReminder', () => ({ dusk: +dusk.toFixed(3), strength: K, sink: +goal.sink.toFixed(3), called: calledKeys.includes(keyOf()), halo: +halo.material.opacity.toFixed(3) }));
}
