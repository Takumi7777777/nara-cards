// parts/arc-time-follow.js: the walk as numbers that ride the wheel. Every bead of the arc carries its own place's
// minutes, small and light (「14分」), and travels with it as the ring turns. The one that reaches the front grows,
// brightens and spells itself out (「徒歩 約14分」, with where the walk starts from under it); as it leaves it goes
// back to small and light. Round the back of the ring the numbers fade out, so nothing is ever read from behind.
// Every number here is the place's own minutes at all times: nothing counts up or down, the numbers move instead.
// The "next" card (あなたの一枚) has no walk, so its bead carries nothing.
// One of two ways of showing the number; the other is parts/arc-time-fixed.js. Use one of them, not both.
// On an upright phone the numbers hang under the line. On a wide screen the front of the ring is at the very bottom
// edge, so the number that comes to the front slides out to the open floor just right of the cover instead.
// It rests by default (off: true): open it with ?on=arc-time-follow&off=arc-time-fixed.
// Needs: arc (app.data.arc: where the line is). Listens to: 'draw'.
export default { name: 'arc-time-follow', off: true, needs: ['arc'], setup };

const SMALL = 0.66;          // size of a number that is not in front, against the one that is

function setup(app) {
  const { THREE } = app, { clamp, lerp, smooth, ease, TAU } = app.math, arc = app.data.arc, STEP = app.ring.step;
  const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);   // any angle → −π … π, 0 = facing you
  const R = app.ring.radius, SIDE = Math.asin((app.card.W * 0.86 / 2 + 0.35) / R);   // the angle that clears the edge of the cover in front

  // ---- one label per place: [徒歩 約] 14 分. The number and 分 are what is centred under the bead; 「徒歩 約」 hangs
  // to their left and is only seen in front (the label is then slid over by half its width, so the whole phrase
  // is centred). Sizes are in em: every label is sized once, from how big the scene is on this screen.
  const mk = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = css; if (parent) parent.append(e); return e; };
  const BASE = 'position:absolute;left:0;top:0;opacity:0;white-space:nowrap;will-change:transform,opacity;transform-origin:50% 0;'
    + 'font:400 11px/1 "Noto Sans JP",sans-serif;letter-spacing:.12em;text-shadow:0 0 .7em rgba(0,0,0,.5)';
  const labels = app.places.filter((p) => p.kind === 'place').map((place) => {
    const el = mk('div', BASE, app.dom.labels);
    const pre = mk('span', 'position:absolute;right:100%;bottom:.12em;margin-right:.1em', el); pre.textContent = '徒歩 約';
    const num = mk('span', 'font:700 1.9em/1 "Noto Serif JP",serif;letter-spacing:0;margin-right:.08em', el);
    mk('span', '', el).textContent = '分';
    return { place, el, pre, num, n: 0, f: 0 };
  });
  const from = mk('div', BASE + ';font-size:8.8px;letter-spacing:.18em', app.dom.labels);

  const p = new THREE.Vector3(), q = new THREE.Vector3(), s = {}, s2 = {}, tint = new THREE.Color(), white = new THREE.Color(0xffffff);
  let shownFrom = '', shownCol = '', px = 0, preW = 0;
  app.on('draw', ({ state }) => {
    const fk = ease(state.flow);
    if (fk < 0.004) { for (const L of labels) L.el.style.opacity = 0; from.style.opacity = 0; return; }
    const f0 = arc.front();
    // size of the type, from how many pixels one unit of the scene is at the front of the line
    app.toScreen(arc.at(f0, p), s); app.toScreen(arc.at(f0 + 0.1, q), s2);
    const size = Math.round(clamp(Math.hypot(s2.x - s.x, s2.y - s.y) / p.distanceTo(q) * 0.135, 10, 15) * 2) / 2;
    if (size !== px) { px = size; for (const L of labels) L.el.style.fontSize = px + 'px'; from.style.fontSize = (px * 0.8).toFixed(1) + 'px'; preW = 0; }
    if (!preW) preW = labels[0].pre.offsetWidth;                       // measured once per size: reading a width makes the browser lay the page out
    const col = '#' + tint.copy(app.accent).lerp(white, 0.6).getHexString();
    if (col !== shownCol) { shownCol = col; for (const L of labels) L.el.style.color = col; from.style.color = col; }

    // Is there room under the line at the front? (Judged at the ring's resting place, so it depends on the shape of
    // the screen only.) If not, the place a number goes to when it is in front: on the line, right of the cover.
    app.toScreen(q.set(0, app.ring.floorY, R + app.ring.z), s2);
    const below = s2.y + px * 4.6 + 8 <= innerHeight;
    if (!below) app.toScreen(arc.at(f0 + SIDE, q), s2);
    const sideX = s2.x + px * 4.4, sideY = s2.y - px * 4.8;

    let lead = null;
    for (const L of labels) {
      const n = L.place.data.walkMinutes, a = wrap(app.ring.angle(L.place.id)), off = Math.abs(wrap(a - f0));
      if (!(n >= 1)) { L.el.style.opacity = 0; L.f = 0; continue; }
      if (n !== L.n) L.num.textContent = L.n = n;
      const f = L.f = 1 - smooth(0.06, 0.5, off / STEP);               // 1 = in front, 0 = half a step away or more
      const back = 1 - smooth(1.6, 2.15, Math.abs(a));                 // gone before it is seen from behind (about 92° … 123°)
      app.toScreen(arc.at(a, p), s);
      const k = lerp(SMALL, 1, f), go = below ? 0 : f;
      const x = lerp(s.x, sideX, go) + f * preW * 0.5 * k, y = lerp(s.y + px * lerp(0.75, 1, f), sideY, go);
      L.el.style.opacity = (s.visible ? fk * back * lerp(0.5, 0.86 + 0.14 * arc.glow, f) : 0).toFixed(3);
      L.pre.style.opacity = f.toFixed(3);
      L.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%) scale(${k.toFixed(3)})`;
      if (!lead || f > lead.f) { lead = L; lead.x = lerp(s.x, sideX, go); lead.y = y; }
    }
    // where the walk starts from: said once, under whichever number is in front
    const label = app.data.origin ? app.data.origin.label : '';
    if (label !== shownFrom) from.textContent = shownFrom = label;
    const fa = lead ? fk * 0.5 * smooth(0.55, 1, lead.f) : 0;
    from.style.opacity = fa.toFixed(3);
    if (fa > 0.004) from.style.transform = `translate(${lead.x.toFixed(1)}px, ${(lead.y + px * 2.5).toFixed(1)}px) translateX(-50%)`;
  });

  app.loadText('徒歩約分奈良公園現在地から0123456789').catch(() => {});   // have the type ready before the ring first opens
  app.debug('arcTimeFollow', () => labels.map((L) => ({ id: L.place.id, text: L.f > 0.5 ? `徒歩 約${L.n}分` : `${L.n}分`, front: +L.f.toFixed(2), opacity: +L.el.style.opacity })));
}
