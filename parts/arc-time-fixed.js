// parts/arc-time-fixed.js: the walk as one number that stays in one place: 「徒歩 約14分」 at the foot of the cover
// in front, just under the point where the lit stretch of the arc begins. While the ring turns the number counts
// up or down with the length of the stretch (it is that length, rounded), so the light and the number are plainly
// the same thing; once the ring has stopped it is the minutes worked out for that place. Under it, very light,
// where the walk starts from. At 「あなたの一枚」 there is no walk, so it fades away.
// It is type and nothing else: no box, no background, the colour of the light it sits under.
// On an upright phone there is floor to spare under the line, and the label sits there, centred. On a wide screen
// the front of the ring is at the very bottom edge, so the label moves to the open floor just right of the cover in
// front, resting on the line.
// One of two ways of showing the number; the other is parts/arc-time-follow.js. Use one of them, not both.
// Needs: arc (app.data.arc: the length in minutes, and where the front of the line is). Listens to: 'draw'.
export default { name: 'arc-time-fixed', needs: ['arc'], setup };

function setup(app) {
  const { THREE } = app, { clamp, smooth, ease } = app.math, arc = app.data.arc;
  const R = app.ring.radius, SIDE = Math.asin((app.card.W * 0.86 / 2 + 0.35) / R);   // the angle that clears the edge of the cover in front

  // ---- the label: 徒歩 約 [14] 分, and a second, lighter line for 奈良公園から. Sizes are in em: the whole label is
  // sized once, from how big the scene is on this screen (see 'draw').
  const mk = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = css; if (parent) parent.append(e); return e; };
  const el = mk('div', 'position:absolute;left:0;top:0;opacity:0;white-space:nowrap;text-align:center;will-change:transform,opacity;'
    + 'font:400 11px/1 "Noto Sans JP",sans-serif;letter-spacing:.12em;text-shadow:0 0 .7em rgba(0,0,0,.5)', app.dom.labels);
  const line = mk('div', '', el);
  const walk = mk('span', '', line); walk.textContent = '徒歩 約';
  const num = mk('span', 'font:700 1.9em/1 "Noto Serif JP",serif;letter-spacing:0;margin:0 .08em 0 .12em', line);
  mk('span', '', line).textContent = '分';
  const from = mk('div', 'font-size:.8em;letter-spacing:.18em;opacity:.5;margin-top:.7em', el);

  const p = new THREE.Vector3(), q = new THREE.Vector3(), s = {}, s2 = {}, tint = new THREE.Color(), white = new THREE.Color(0xffffff);
  let shownN = 0, shownFrom = '', shownCol = '', shownPx = 0, hidden = true, wasBelow = null, wasSlim = null;
  app.on('draw', ({ state }) => {
    // The number is the arc's length, so it counts as the light grows. Less than a third of the way to a place
    // (leaving or reaching the "next" card) it is not shown at all: a small made-up number would say nothing.
    const n = Math.round(arc.minutes), a = ease(state.flow) * smooth(0.35, 0.9, arc.show) * (0.86 + 0.14 * arc.glow);
    if (a < 0.004 || n < 1) { if (!hidden) { el.style.opacity = 0; hidden = true; } return; }
    hidden = false;
    if (n !== shownN) num.textContent = shownN = n;
    const label = app.data.origin ? app.data.origin.label : '';
    if (label !== shownFrom) from.textContent = shownFrom = label;

    // where the front of the line is on screen, and how many pixels one unit of the scene is there: the type is
    // sized from that, so it keeps its proportion to the card above it on a phone and on a wide screen alike
    const f = arc.front();
    app.toScreen(arc.at(f, p), s); app.toScreen(arc.at(f + 0.1, q), s2);
    const px = Math.round(clamp(Math.hypot(s2.x - s.x, s2.y - s.y) / p.distanceTo(q) * 0.135, 10, 15) * 2) / 2;
    if (px !== shownPx) el.style.fontSize = (shownPx = px) + 'px';
    // Is there room for the label under the line? Judged at the ring's resting place (no sway, floor fully up), so
    // the answer depends on the shape of the screen only and never flips from one frame to the next.
    app.toScreen(q.set(0, app.ring.floorY, R + app.ring.z), s2);
    const below = s2.y + px * 4.6 + 8 <= innerHeight;
    // beside the cover on a narrow, low screen (a small phone): 「徒歩 約」 goes on a line of its own over the number,
    // and the label ends at the edge of the screen, so that none of it is cut off
    const slim = !below && innerWidth < 480, foot = slim || innerHeight < 480 ? innerHeight - 66 : Infinity;   // (66: clear of the DECK / 3D FLOW buttons)
    if (below !== wasBelow || slim !== wasSlim) {
      wasBelow = below; wasSlim = slim;
      el.style.textAlign = below ? 'center' : slim ? 'right' : 'left';
      walk.style.cssText = slim ? 'display:block;margin-bottom:.35em' : '';
    }
    const col = '#' + tint.copy(app.accent).lerp(white, 0.6).getHexString();
    if (col !== shownCol) el.style.color = shownCol = col;
    el.style.opacity = (s.visible ? a : 0).toFixed(3);
    if (below) el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + px * 1.0).toFixed(1)}px) translateX(-50%)`;
    else if (slim) el.style.transform = `translate(${innerWidth - 8}px, ${Math.min(s.y - px * 1.4, foot).toFixed(1)}px) translate(-100%, -100%)`;
    else { app.toScreen(arc.at(f + SIDE, p), s); el.style.transform = `translate(${s.x.toFixed(1)}px, ${Math.min(s.y - px * 1.4, foot).toFixed(1)}px) translateY(-100%)`; }
  });

  app.loadText('徒歩約分奈良公園現在地から0123456789').catch(() => {});   // have the type ready before the ring first opens
  app.debug('arcTimeFixed', () => (hidden ? null : { text: `徒歩 約${shownN}分`, from: shownFrom, opacity: +el.style.opacity, px: shownPx, where: wasBelow ? 'under the line' : 'beside the cover' }));
}
