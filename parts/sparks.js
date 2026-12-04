// parts/sparks.js: a burst of light shed by a card as it is thrown out (or pulled back).
// Listens to: 'turn' (a photo left or came back to the top of the pile), 'tick' (to move the sparks along).
export default { name: 'sparks', needs: [], setup };

function setup(app) {
  const { THREE, scene } = app, { clamp, lerp } = app.math, CARD_W = app.card.W, CARD_H = app.card.H;

  const SP = 600;
  const spP = new Float32Array(SP * 3), spV = new Float32Array(SP * 3), spC = new Float32Array(SP * 3), spB = new Float32Array(SP * 3), spLife = new Float32Array(SP);
  let spNext = 0;
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spP, 3));
  spGeo.setAttribute('color', new THREE.BufferAttribute(spC, 3));
  const spMat = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: 60 } },
    vertexShader: `attribute vec3 color; varying vec3 vC; uniform float uSize;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize / -mv.z; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.0, d), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(spGeo, spMat); sparks.frustumCulled = false; scene.add(sparks);
  const _sp = new THREE.Vector3(), _sc = new THREE.Color();
  // mesh = the card that moved, dir = which way it went (1 = thrown out, -1 = pulled back), accent = its colour
  function burst({ mesh, dir, accent }) {
    _sc.copy(accent);
    for (let n = 0; n < 140; n++) {
      const i = spNext; spNext = (spNext + 1) % SP;
      // born on the card's trailing edge, scattered over its height
      const ex = dir > 0 ? CARD_W / 2 : -CARD_W / 2;
      _sp.set(ex * (0.6 + Math.random() * 0.4), (Math.random() - 0.5) * CARD_H, 0.05).applyMatrix4(mesh.matrixWorld);
      spP.set([_sp.x, _sp.y, _sp.z], i * 3);
      spV.set([-dir * (1.5 + Math.random() * 5), (Math.random() - 0.3) * 2.4, (Math.random() - 0.2) * 2.5], i * 3);
      spLife[i] = 0.6 + Math.random() * 0.7;
      const w = Math.random() < 0.3 ? 1 : 0;   // some sparks burn white-hot
      spB.set([lerp(_sc.r, 1, w), lerp(_sc.g, 0.95, w), lerp(_sc.b, 0.85, w)], i * 3);
    }
  }
  function stepSparks({ dt }) {
    for (let i = 0; i < SP; i++) {
      if (spLife[i] <= 0) { spC[i * 3] = spC[i * 3 + 1] = spC[i * 3 + 2] = 0; continue; }
      spLife[i] -= dt;
      const drag = Math.exp(-2.2 * dt);
      spV[i * 3] *= drag; spV[i * 3 + 1] = spV[i * 3 + 1] * drag - 1.2 * dt; spV[i * 3 + 2] *= drag;
      spP[i * 3] += spV[i * 3] * dt; spP[i * 3 + 1] += spV[i * 3 + 1] * dt; spP[i * 3 + 2] += spV[i * 3 + 2] * dt;
      const a = clamp(spLife[i] / 0.8) * 1.6;
      spC[i * 3] = spB[i * 3] * a; spC[i * 3 + 1] = spB[i * 3 + 1] * a; spC[i * 3 + 2] = spB[i * 3 + 2] * a;
    }
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
  }

  // 'tick', not 'draw': the sparks move before this frame's burst is born, so new sparks start exactly on the card's edge
  app.on('tick', stepSparks);
  app.on('turn', burst);
  app.debug('sparks', () => spLife.filter((l) => l > 0).length);   // how many sparks are alight (window.__cards.sparks)
}
