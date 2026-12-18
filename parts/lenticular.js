// parts/lenticular.js: 変わり絵カード。 One card, two pictures: which one you see depends on the angle you look from,
// like the cards that show another picture when you lean them.
//   back   straight on = the short back (parts/short-back.js)   leaned = the long introduction (the core's own back)
//   front  straight on = the photo                              leaned = ?front=photo   another photo of the same place (default)
//                                                                        ?front=sketch  the same photo, drawn in pencil
// It only happens while the card is held up close (press and hold, the core's own gesture): the card then follows
// the pointer, and leaning it to the left or to the right brings the other picture in. Let go, or hold it straight,
// and the first picture is back. A card that is not held never changes, however much it sways.
// There is no time in it: the picture is a function of the angle alone, so a card held halfway stays halfway.
// The two pictures simply fade into each other. (The first version ran the change along fine upright stripes with a
// line of light on each, like the ridged plastic of a real lenticular card; the author found the plain fade better,
// so the stripes are gone from this part. The core can still do them: app.second.rule({ stripes, sheen }).)
//
// "Leaned" is counted from where the card stands when it has come up close, not from straight on (FROM_PRESS).
// The card follows the pointer, so a press near its edge already leans it a good deal; counted from straight on,
// such a press would open on the second picture, and looking closely at the photo itself would only work from the
// middle of the card. So: wherever you press, you first see the first picture; then lean it a little.
// Left and right both work, up and down does nothing.
//
// ?front=photo. Which other photo: the one half a pile further on (photo n of N shows photo n + ⌈N/2⌉, going round).
// photos.json says nothing about what a photo shows (only file, title, author, licence, size), so there is nothing
// to pair "outside with inside" by; what it does have is an order, in which photos by one author from one visit
// sit next to each other. Half a pile away is therefore the photo least like the one in hand, usually by somebody
// else, and it is never the card you would see anyway with the next swipe.
// Credits: the other photo has an author and a licence of its own. So the leaned front is not just that photo in
// the window but the whole front of that photo's own card, as the core prints it (app.second.front): its number in
// the pile and its own 「Photo: 作者 / 授権」 on the paper. The line at the bottom left of the page changes with it:
// this part says which photo is in view (app.data.lenticular.showing) and parts/credit-line.js reads that.
// ?front=sketch. Same photo, so the same credit: only the photo window is repainted, the paper under it is untouched.
// A place with one photo, the cards a part adds (arrival's one-liners) and 「あなたの一枚」 have no second front; their
// backs change like any other. If the back is already the long one (?off=short-back, or a place short-back does not
// know), the back does not change.
// Adds no word, no button, no DOM element and no gesture.
// Uses from the core: app.second (a second picture per face and the rule that shows it), app.back.custom /
// app.back.plain (is the back a part's? paint the core's own), app.state, app.params. Listens to: 'draw'.
// Gives the other parts: app.data.lenticular = { showing } (the photo in view on the card on top while it is not
// that card's own, else null) and the event 'lenticular' when it changes. Console: __cards.lenticular.
export default { name: 'lenticular', needs: [], setup };

// ---- the numbers to tune
const START_DEG = 5;        // leaned this far (to either side) from where it was when it came up close, the other picture begins to come in
const END_DEG = 13;         // … and here it has taken over completely. (Held up close, a card can reach about 22° either way.)
const FROM_PRESS = true;    // true = count the lean from where the card stood when it came up close. false = from straight on
const SWEEP = 0.3;          // 0 = the whole card changes at once … 1 = each point by its own line of sight (the change sweeps across)
const HOLD = [0.25, 0.9];   // how far the card has come up close (0..1) when the effect starts to work, and when it works fully (the zero point is fixed then)
const FRONT = 'photo';      // the leaned front when the address does not say: 'photo' = another photo of the place, 'sketch' = this photo in pencil
const KEEP = 3;             // second fronts kept at once: for the card on top and the one on either side
const BUDGET = 4;           // milliseconds a frame may spend on preparing them (the work is spread out so that no frame stalls)

// ---- ?front=sketch: the pencil
const PAPER = [242, 234, 219];    // the card's own paper (core/faces.js): the drawing sits straight on it
const LEAD = [46, 43, 40];        // graphite
const HALF = 2;                   // lines and tones are worked out at 1/HALF the size and enlarged: lines as wide as a pencil's, a quarter of the work
const BLUR = 4;                   // radius, at that size, of the blur the picture is divided by: wider = broader, softer lines
const FLOOR = 26;                 // added on both sides of that division, so that the noise in deep shadow does not turn into scribble
const LINE = [0.05, 0.3, 0.95];   // how much darker than its surroundings a spot must be for a line to begin, and to be full; how dark a full line is
const SHADE = [0.12, 0.3, 0.52];  // shares of the picture, darkest first, that get three, two, one layers of hatching
const SHADE_TOP = 208;            // … but nothing brighter than this grey is ever hatched (a sky stays paper)
const SOFT = 14;                  // grey levels over which a layer of hatching fades in
const MARGIN = 46;                // px over which the drawing fades out into the paper at the edges of the window
const HATCH = [[-45, 9, 0.5], [52, 8, 0.55], [-74, 6.5, 0.6]];   // the layers, lightest first: direction (degrees), distance between strokes (px), darkness
const RIM = 2;                    // px the drawing's paper reaches beyond the photo window on every side
const ROWS = 48;                  // rows of the drawing finished between two looks at the clock

function setup(app) {
  const { second, state } = app;
  const { clamp, smooth } = app.math;
  const asked = app.params.get('front'), front = asked === 'sketch' || asked === 'photo' ? asked : FRONT;
  second.rule({ amount: 0, from: START_DEG, to: END_DEG, center: 0, stripes: 0, sweep: SWEEP, sheen: 0 });

  const W = second.window, FW = W.x * 2 + W.w, FH = Math.round(FW * app.card.H / app.card.W);   // a whole face: 900 × 1260
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // One face-sized canvas for everything this part paints. A picture is sent to the GPU the moment it is finished,
  // so the canvas is free again for the next one (the core does the same with its own faces).
  const face = canvas(FW, FH), fx = face.getContext('2d');
  let amount = 0;
  // the zero point: the lean that counts as "not leaned". While the card is on its way up it simply is the card's
  // lean (so nothing shows yet); once the card is up (HOLD[1]) it stays put, and the lean is counted from there.
  // On the way back down the card swings back by itself: the zero point goes along, so that swing changes nothing.
  let center = 0, fixed = false, was = 0, lean = 0;
  const share = app.data.lenticular = { showing: null };

  // ================================================================ back: the core's long back behind the short one
  let back = null;            // { id, key, tex, on: Set of pile cards it is on }
  function dropBack() {
    if (!back) return;
    for (const i of back.on) if (second.shown(i, 'back') === back.tex) second.show(i, 'back', null);
    back.tex.dispose(); back = null;
  }
  function tendBack(place, i) {
    // only a back that a part has rewritten has a longer one behind it. The number printed on the long back follows
    // the place's position on the ring, so a new order means a new print.
    const want = app.back.custom(place.id), key = app.order.get().indexOf(place.id);
    if (back && (!want || back.id !== place.id || back.key !== key)) dropBack();
    if (!want) return;
    if (!back) {
      if (!app.back.plain(fx, place)) return;
      back = { id: place.id, key, tex: second.texture(face), on: new Set() };
    }
    if (second.shown(i, 'back') !== back.tex && second.show(i, 'back', back.tex)) back.on.add(i);
  }

  // ================================================================ front: another photo, or this one in pencil
  const fronts = new Map();   // photo → { tex, of, at }   (of = the photo the second front shows; at = the pile card it was last put on)
  let job = null;             // the one being made: { place, photo, of, im, failed, run }
  const failed = new Set();   // photos whose second front could not be made (never tried twice)
  const isPhoto = (ph) => !!ph && typeof ph.file === 'string' && typeof ph.paint !== 'function';
  // which photo the second front of a photo shows (null = it has none)
  function partner(place, ph) {
    if (place.kind !== 'place' || !isPhoto(ph) || failed.has(ph)) return null;
    if (front === 'sketch') return ph;
    const n = place.photos.indexOf(ph), N = place.photos.length, of = n < 0 || N < 2 ? null : place.photos[(n + Math.ceil(N / 2)) % N];
    return isPhoto(of) ? of : null;
  }

  // ---- ?front=photo: the whole front of the other photo's own card, credit and all, exactly as the core prints it
  function* another(j) { if (!second.front(fx, j.place, j.of, j.im)) throw new Error('not a photo of this place'); }

  // ---- ?front=sketch. A pencil drawing has two things a photo has not: outlines, and shading made of strokes.
  // Outlines: divide the picture by a blurred copy of itself (the "colour dodge" trick). Wherever a spot is as bright
  // as its surroundings the result is 1, white paper; only where it is darker than them (the dark side of an edge)
  // does it drop, and that is a line. Being a ratio, it draws a dim photo and a bright one equally firmly.
  // Shading: three layers of hatching, each a sheet of hand-uneven strokes in one direction, drawn once. The darkest
  // SHADE[0] of the picture gets all three crossed over each other, the next share two, the next one, the rest none:
  // by share of the picture, not by fixed greys, so every photo gets its lights and its darks.
  // Every step leaves the frame after a few milliseconds (a generator: `yield` = "that is enough for now"). So the
  // heavy lifting is done here, row by row, and not by one big call to the canvas, which could not be interrupted.
  const hw = Math.round(W.w / HALF), hh = Math.round(W.h / HALF);
  let pen = null;             // canvases and arrays for the drawing, made the first time one is needed
  function* tools() {
    const big = canvas(W.w, W.h), sheet = canvas(W.w, W.h);
    const hx = sheet.getContext('2d', { willReadFrequently: true });
    // the three layers of hatching, one in each colour channel of one sheet. A few thousand strokes, a few rows at
    // a time; and each time one pixel is read back, because a canvas only really draws once somebody looks
    let seed = 7, rows = 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const far = Math.hypot(W.w, W.h) / 2;
    hx.fillStyle = '#000'; hx.fillRect(0, 0, W.w, W.h);
    hx.globalCompositeOperation = 'lighter'; hx.lineCap = 'round';
    hx.translate(W.w / 2, W.h / 2);
    for (const [k, [deg, gap, dark]] of HATCH.entries()) {
      hx.save(); hx.rotate(deg * Math.PI / 180); hx.strokeStyle = ['#f00', '#0f0', '#00f'][k];
      for (let v = -far; v < far; v += gap * (0.6 + 0.8 * rnd())) {
        for (let u = -far - rnd() * 120; u < far;) {          // a row of strokes: each its own length, weight and slight slope
          const len = 50 + rnd() * 190, slope = (rnd() - 0.5) * 0.05 * len;
          hx.globalAlpha = dark * (0.4 + 0.6 * rnd()); hx.lineWidth = 1.1 + rnd() * 1.4;
          hx.beginPath(); hx.moveTo(u, v + (rnd() - 0.5) * 3); hx.lineTo(u + len, v + slope); hx.stroke();
          u += len + 6 + rnd() * 26;
        }
        if (++rows % 4 === 0) { hx.getImageData(0, 0, 1, 1); yield; }
      }
      hx.restore();
    }
    // for every column of the window: the two columns of the small picture it lies between, how far along, and the nearest one
    const xa = new Uint16Array(W.w), xf = new Float32Array(W.w), xn = new Uint16Array(W.w);
    for (let x = 0; x < W.w; x++) { const s = clamp((x + 0.5) / HALF - 0.5, 0, hw - 1); xa[x] = Math.min(hw - 2, s | 0); xf[x] = s - xa[x]; xn[x] = Math.min(hw - 1, (x / HALF) | 0); }
    const bc = big.getContext('2d');
    pen = { big, bc, out: bc.createImageData(W.w, W.h), sc: canvas(hw, hh).getContext('2d', { willReadFrequently: true }), hatch: hx.getImageData(0, 0, W.w, W.h).data,
      grey: new Float32Array(hw * hh), soft: new Float32Array(hw * hh), tmp: new Float32Array(hw * hh), col: new Float32Array(hw), xa, xf, xn,
      edge: Float32Array.from({ length: MARGIN + 1 }, (_, e) => smooth(0, MARGIN, e)) };
  }
  // The loops below are plain functions on purpose: the generator only says in which order and when to pause.
  // the small picture in greys, and how many spots there are of each grey
  function greys(q, grey, hist) {
    for (let i = 0, p = 0; i < grey.length; i++, p += 4) { const v = (q[p] * 77 + q[p + 1] * 150 + q[p + 2] * 29) / 256; grey[i] = v; hist[v | 0]++; }
  }
  // one pass of a box blur over the small picture: along the rows, or (down = true) down the columns
  function box(src, dst, down, col) {
    const n = 2 * BLUR + 1;
    if (!down) {
      for (let y = 0; y < hh; y++) {
        const o = y * hw; let sum = 0;
        for (let x = -BLUR; x <= BLUR; x++) sum += src[o + clamp(x, 0, hw - 1)];
        for (let x = 0; x < hw; x++) { dst[o + x] = sum / n; sum += src[o + Math.min(hw - 1, x + BLUR + 1)] - src[o + Math.max(0, x - BLUR)]; }
      }
      return;
    }
    col.fill(0);
    for (let y = -BLUR; y <= BLUR; y++) { const o = clamp(y, 0, hh - 1) * hw; for (let x = 0; x < hw; x++) col[x] += src[o + x]; }
    for (let y = 0; y < hh; y++) {
      const o = y * hw, add = Math.min(hh - 1, y + BLUR + 1) * hw, sub = Math.max(0, y - BLUR) * hw;
      for (let x = 0; x < hw; x++) { dst[o + x] = col[x] / n; col[x] += src[add + x] - src[sub + x]; }
    }
  }
  // the lines, written over the greys they are worked out from: 0 = bare paper … LINE[2] = a full line
  function lines(grey, soft) {
    const gain = LINE[2] / (LINE[1] - LINE[0]);
    for (let i = 0; i < grey.length; i++) { const v = (1 - (grey[i] + FLOOR) / (soft[i] + FLOOR) - LINE[0]) * gain; grey[i] = v < 0 ? 0 : v > LINE[2] ? LINE[2] : v; }
  }
  // rows y0 … y1 of the drawing itself, at full size: the lines enlarged smoothly, the soft greys (they only choose
  // the hatching) taken from the nearest spot. What counts is how much of its white the paper keeps after the line
  // and each layer of hatching have gone over it; towards the edges of the window the pencil lifts off
  function pencil({ out, hatch, grey, soft, xa, xf, xn, edge }, [l0, l1, l2], y0, y1) {
    const d = out.data;
    for (let y = y0; y < y1; y++) {
      const s = clamp((y + 0.5) / HALF - 0.5, 0, hh - 1), ya = Math.min(hh - 2, s | 0), fy = s - ya, r0 = ya * hw, r1 = r0 + hw;
      const rn = Math.min(hh - 1, (y / HALF) | 0) * hw, edgeY = Math.min(y, W.h - 1 - y, MARGIN);
      for (let x = 0, p = y * W.w * 4; x < W.w; x++, p += 4) {
        const a = r0 + xa[x], b = r1 + xa[x], f = xf[x], t = soft[rn + xn[x]] | 0;
        const up = grey[a] + (grey[a + 1] - grey[a]) * f, down = grey[b] + (grey[b + 1] - grey[b]) * f;
        const white = (1 - (up + (down - up) * fy)) * (1 - hatch[p] * l0[t]) * (1 - hatch[p + 1] * l1[t]) * (1 - hatch[p + 2] * l2[t]);
        const dark = (1 - white) * edge[Math.min(x, W.w - 1 - x, edgeY)];
        d[p] = PAPER[0] + (LEAD[0] - PAPER[0]) * dark; d[p + 1] = PAPER[1] + (LEAD[1] - PAPER[1]) * dark; d[p + 2] = PAPER[2] + (LEAD[2] - PAPER[2]) * dark; d[p + 3] = 255;
      }
    }
  }
  function* sketch(j) {
    if (!pen) { yield* tools(); yield true; }
    const { big, bc, out, sc, grey, soft, tmp, col } = pen;
    // the photo, cropped as on the card, at the small size. (Reading it back is the one step that cannot be cut up:
    // the browser unpacks the JPEG in it. The core pays the same once for every card it prints.)
    sc.save(); sc.scale(1 / HALF, 1 / HALF); sc.translate(-W.x, -W.y); second.fit(sc, j.im, j.photo); sc.restore();
    const q = sc.getImageData(0, 0, hw, hh).data, hist = new Uint32Array(256);
    yield true;
    greys(q, grey, hist); yield;
    // where the layers of hatching begin: by share of the picture
    const cuts = [];
    for (let v = 0, seen = 0; v < 256 && cuts.length < SHADE.length; v++) { seen += hist[v]; while (cuts.length < SHADE.length && seen >= SHADE[cuts.length] * grey.length) cuts.push(Math.min(SHADE_TOP, v + 0.5)); }
    // its blurred copy (two box blurs each way come close to a round, soft one), then the lines
    box(grey, tmp, false); yield; box(tmp, soft, true, col); yield; box(soft, tmp, false); yield; box(tmp, soft, true, col); yield;
    lines(grey, soft); yield;
    // how strongly each layer of hatching goes on at each grey: the lightest layer over the widest share
    const luts = [2, 1, 0].map((c) => Float32Array.from({ length: 256 }, (_, v) => (1 - smooth(cuts[c] - SOFT, cuts[c] + SOFT, v)) / 255));
    for (let y = 0; y < W.h; y += ROWS) { pencil(pen, luts, y, Math.min(W.h, y + ROWS)); yield; }
    yield true;
    // only the photo window is painted: the rest of the face stays clear, and there the first picture's paper, with
    // its credit, shows through. (The sheet of paper under the drawing is laid a hair wider than the window, so that
    // no dark rim of the photo behind it shows along the edge.)
    bc.putImageData(out, 0, 0);
    fx.clearRect(0, 0, FW, FH);
    fx.save(); fx.beginPath(); fx.roundRect(W.x - RIM, W.y - RIM, W.w + 2 * RIM, W.h + 2 * RIM, W.r + RIM); fx.clip();
    fx.fillStyle = `rgb(${PAPER})`; fx.fillRect(0, 0, FW, FH); fx.drawImage(big, W.x, W.y); fx.restore();
  }

  function begin(place, photo) {
    const j = job = { place, photo, of: partner(place, photo), im: null, failed: false, run: null };
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { j.im = im; }; im.onerror = () => { j.failed = true; };
    im.src = j.of.file;       // a file the pile shows anyway: it comes from the browser's cache, or is on its way there
  }
  // one frame's worth of work on the second front in hand
  function work() {
    const j = job;
    if (j.failed) { failed.add(j.photo); job = null; return; }
    if (!j.im) return;
    try {
      j.run ||= (front === 'sketch' ? sketch : another)(j);
      for (const t0 = performance.now(); ;) {
        const step = j.run.next();
        if (step.done) { fronts.set(j.photo, { tex: second.texture(face), of: j.of, at: -1 }); job = null; return; }
        if (step.value || performance.now() - t0 > BUDGET) return;   // (a step that says `true` was a heavy one: nothing more this frame)
      }
    } catch (e) { console.warn('[lenticular] no second front for', j.photo.file, e); failed.add(j.photo); job = null; }
  }
  function dropFront(photo) {
    const f = fronts.get(photo);
    if (f.at >= 0 && second.shown(f.at, 'front') === f.tex) second.show(f.at, 'front', null);
    f.tex.dispose(); fronts.delete(photo);
  }
  function tendFront(place, i) {
    // the cards worth preparing: the one on top first, then the ones next to it in this place's pile
    const top = partner(place, state.photo) ? state.photo : null, wanted = [];
    if (top) {
      const n = place.photos.indexOf(top);
      for (const m of [n, n + 1, n - 1]) if (n >= 0 && partner(place, place.photos[m]) && wanted.length < KEEP) wanted.push(place.photos[m]);
    }
    for (const ph of [...fronts.keys()]) if (!wanted.includes(ph)) dropFront(ph);
    // always the first of them that has none yet: work on a neighbour's is put aside the moment the card on top needs one
    const next = wanted.find((ph) => !fronts.has(ph)) || null;
    if (job && job.photo !== next) job = null;
    if (!job && next) begin(place, next);
    // … and only while the pile is not on the move (being swiped, or springing to the next card), so that whatever a
    // step costs, no moving frame pays for it. A neighbour's also waits while the card on top is being held
    const moving = Math.abs(state.deck - state.index) > 0.02 || (state.dragging && state.zoom < 0.02);
    if (job && !moving && (job.photo === top || state.zoom < 0.02)) work();
    const f = top && fronts.get(top);
    if (f && second.shown(i, 'front') !== f.tex && second.show(i, 'front', f.tex)) f.at = i;
  }

  app.on('draw', () => {
    // only while the card is held up close, and never on the way to or in the ring
    const z = clamp(state.zoom);
    amount = state.flow > 0.001 ? 0 : smooth(HOLD[0], HOLD[1], z);
    lean = second.lean(state.index);
    if (!FROM_PRESS) center = 0;
    else if (z < HOLD[0]) { fixed = false; center = lean; }
    else if (!fixed) { center = lean; fixed = z >= HOLD[1]; }
    else if (z < HOLD[1]) center += lean - was;
    was = lean;
    second.rule({ amount, center });
    if (!state.inFlow) { tendBack(state.place, state.index); tendFront(state.place, state.index); }
    // whose photo is in view? Once the other photo is the stronger of the two, the credit at the bottom left is its
    const f = fronts.get(state.photo), k = amount * clamp((Math.abs(lean - center) - START_DEG) / (END_DEG - START_DEG));
    const now = f && f.of !== state.photo && k >= 0.5 && !state.inFlow && !state.flipped && second.shown(state.index, 'front') === f.tex ? f.of : null;
    if (now !== share.showing) { share.showing = now; app.emit('lenticular', share); }
  });

  app.debug('lenticular', () => {
    const f = fronts.get(state.photo);
    return {
      mode: front, amount: +amount.toFixed(3), lean: +lean.toFixed(2), center: +center.toFixed(2), fixed, from: START_DEG, to: END_DEG,
      back: back ? back.id : null, backOn: !!back && second.shown(state.index, 'back') === back.tex,
      front: f ? 'ready' : job && job.photo === state.photo ? 'working' : 'none', frontOn: !!f && second.shown(state.index, 'front') === f.tex,
      of: f ? f.of.file : null, showing: share.showing ? share.showing.file : null,
      fronts: fronts.size, working: job ? job.photo.file : null,
    };
  });
}
