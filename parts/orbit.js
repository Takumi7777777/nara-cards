// parts/orbit.js: one thin orbit of light on the floor of the flow scene, right under the ring of covers.
// It fades in as the ring opens and takes the room's accent colour.
// (There used to be a second, fainter orbit inside it. The author asked for it to go, 2026-12-04: only the outer one.)
// Listens to: 'draw'. (A good file to copy for anything else that lies on the floor under the ring.)
export default { name: 'orbit', needs: [], setup };

function setup(app) {
  const { THREE, scene } = app, { ease } = app.math, RING_R = app.ring.radius, RING_Z = app.ring.z, FLOOR_Y = app.ring.floorY;

  const orbit = new THREE.Mesh(new THREE.RingGeometry(RING_R - 0.025, RING_R + 0.025, 256), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
  orbit.rotation.x = -Math.PI / 2; orbit.position.set(0, FLOOR_Y, RING_Z); scene.add(orbit);

  app.on('draw', ({ state }) => {
    const fk = ease(state.flow);
    orbit.material.opacity = 0.55 * fk;
    orbit.rotation.z = state.time * 0.05; orbit.position.y = state.floorY;
    orbit.material.color.copy(app.accent).multiplyScalar(0.8).multiplyScalar(1.4);
  });
}
