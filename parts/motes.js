// parts/motes.js: the dust of light floating in the room. It takes the room's accent colour, and swirls around
// the ring in flow mode.
// Listens to: 'draw' (colour, time, how far into flow), 'resize' (dust is sized in screen pixels).
export default { name: 'motes', needs: [], setup };

function setup(app) {
  const { THREE, scene, renderer } = app;

  // The dust is scattered by a small random generator of its own, started from a fixed seed, so it lies in the same
  // places every time (the seed is the one the dust has always started from, back when the page was a single file).
  let seed = 101 + 6 * 17;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  const MOTES = 500;
  const mPos = new Float32Array(MOTES * 3), mSeed = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) { mPos.set([(rnd() - 0.5) * 34, (rnd() - 0.5) * 20, -rnd() * 22 + 4], i * 3); mSeed[i] = rnd(); }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  moteGeo.setAttribute('aS', new THREE.BufferAttribute(mSeed, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color() }, uSize: { value: 30 }, uFlow: { value: 0 } },
    vertexShader: `attribute float aS; uniform float uT, uSize, uFlow; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + uT * (0.15 + aS * 0.25) + 10.0, 20.0) - 10.0;
        p.x += sin(uT * 0.3 + aS * 20.0) * 0.6;
        float a = atan(p.z + 6.0, p.x) + uT * 0.12 * uFlow;            // in flow mode the dust swirls around the ring
        float r = length(vec2(p.x, p.z + 6.0));
        p.xz = mix(p.xz, vec2(cos(a) * r, sin(a) * r - 6.0), uFlow);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.4 + aS) / -mv.z;
        vA = 0.25 + 0.5 * aS;
      }`,
    fragmentShader: `uniform vec3 uC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uC * vA * smoothstep(0.5, 0.0, d), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false; scene.add(motes);

  const fit = () => { moteMat.uniforms.uSize.value = 40 * renderer.getPixelRatio(); };
  fit(); app.on('resize', fit);
  app.on('draw', ({ state }) => {
    moteMat.uniforms.uC.value.copy(app.accent).multiplyScalar(0.8);
    moteMat.uniforms.uT.value = state.time; moteMat.uniforms.uFlow.value = state.flow;
  });
}
