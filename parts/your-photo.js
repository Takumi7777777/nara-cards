// parts/your-photo.js: 「あなたの一枚」 becomes a card you can keep and pass on.
// The card itself is the way in; there is no button and no dialog of the page's own.
//   · tap the lens (the picture window)        → the device's own photo picker opens
//   · a photo is chosen                         → it fills the window, and the place you last held is printed under the line
//   · tap the photo                             → the whole card is made into one picture (PNG, 1080 × 1350) and shared
//                                                 (navigator.share with a file) or, where that is not possible, downloaded
//   · drag the card well out to the left, keep it there until the photo fades (about half a second), let go
//                                               → the photo is gone and the empty lens is back. An ordinary quick
//                                                 swipe does nothing: the card springs back with its photo.
//   · tap the paper (anywhere outside the window) → the card flips, as always. Hold → look closer, as always.
// The photo never leaves the device: it lives in memory only (no upload, no localStorage) and a reload forgets it.
// The line at the bottom left says so in as few words as possible: 写真は送信されません.
// Listens to: 'tap' (where on the card), 'place' (which place to print), 'draw' (the line).
// Paints with: app.cover.draw, kit.art (the window) and kit.depth (so the photo is not cut along the lens's outline).
// Address bar: ?photo=demo puts in a drawn SAMPLE picture instead of opening the picker, and only notes the share
// or download instead of doing it. Tests and the console: window.__cards.yourPhoto (see the end of setup).
// It gives the other parts nothing (no app.data, no event): nobody needs it yet.
export default { name: 'your-photo', needs: [], setup };

// ---- every word this part puts on screen
const NOTE = '写真は送信されません';             // bottom left, while this card is the one you are looking at
const FAIL = '写真を読み込めませんでした';       // the same sentence as LOAD_FAIL in core/data.js (copied: parts do not import the core)
const SEND = 'カードを共有', KEEP = 'カードを保存';   // on the lower edge of the photo: one or the other, by what the device can do
// ---- only in the exported picture
const TITLE = 'NARA · 奈良めぐりカード';         // as at the top left of index.html
const ADDRESS = 'sinastoler.github.io/nara-cards';   // the "Live" line of README.md, without https://
const FILE_NAME = 'nara-card.png';

const MAX_SIDE = 1600;                 // a photo is scaled down to this (longest side) before anything else is done with it
const LENS = { x: 450, y: 416 };       // the bright point of the drawn lens: cx = 414, cy = 380 in artNext (core/faces.js), plus the window's 36
const OUT = { w: 1080, h: 1350, x: 135, y: 48, cw: 810, ch: 1134, r: 43 };   // the exported picture, and the card on it
const THROW = 0.3;                     // how far out the card must be held (0.3 ≈ a 200 px drag: the core rubber-bands a one-card pile)
const HOLD = 500;                      // … and for how long (ms) before letting go empties it. A swipe is over in 100 to 300 ms.
const FADED = 0.3;                     // how much of the photo is left to see once letting go would empty the card

function setup(app) {
  const { THREE } = app, demoMode = app.params.get('photo') === 'demo';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  let photo = null;        // the chosen photo, scaled down (a canvas), or null
  let spot = null;         // the place last held in hand: its name goes on the card
  let shot = null;         // a copy of the card face as it will be exported (no on-screen hint on it)
  let file = null;         // the exported picture, ready to share or save, or null while it is being made
  let size = null, ready = false, failed = false, last = null, builds = 0;
  let built = null, builtFor = null;        // what the exported picture was made of (photo and place): the same again is not remade
  let armed = false;       // held out long enough: the photo is shown faded, and letting go now empties the card
  let dome = null;         // the soft bump for the depth map, drawn once
  let art = { x: 36, y: 36, w: 828, h: 740 };   // the picture window; replaced by kit.art the first time the card is painted
  const waiting = [];      // tests waiting for the exported picture

  // can this device share a file? (asked once, with an empty file of the right kind)
  let canSend = false;
  try { canSend = !!(navigator.canShare && navigator.canShare({ files: [new File([], FILE_NAME, { type: 'image/png' })] })); } catch (e) {}

  // a little grain of its own, the same numbers as the core's (overlay, 7% on a picture, 6% on paper)
  const noise = mk(128, 128);
  { const g = noise.getContext('2d'), d = g.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); }

  // the place whose name is printed: the one last held; if none was ever held (?p=4), the first place on the ring
  const where = () => spot || app.order.get().map((id) => app.place(id)).find((p) => p && p.kind === 'place') || null;
  const inWindow = (x, y) => x >= art.x && x <= art.x + art.w && y >= art.y && y <= art.y + art.h;

  // ================================================================ painting the card
  app.cover.draw((c, place, kit) => {
    if (place.kind !== 'next') return;
    if (kit.art) art = kit.art;
    const { x, y, w, h } = art;
    if (!photo) {
      // the empty card: a plus on the bright point of the lens, and nothing else
      c.fillStyle = place.paper;
      c.beginPath(); c.roundRect(LENS.x - 32, LENS.y - 5, 64, 10, 5); c.roundRect(LENS.x - 5, LENS.y - 32, 10, 64, 5); c.fill();
      return;
    }
    // the photo in the window, cropped to fill it (like object-fit: cover, a little above the middle), with grain
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 26); c.clip();
    const s = Math.max(w / photo.width, h / photo.height), sw = w / s, sh = h / s;
    if (armed) c.globalAlpha = FADED;           // about to be emptied: the lens underneath shows through
    c.drawImage(photo, (photo.width - sw) * 0.5, (photo.height - sh) * 0.4, sw, sh, x, y, w, h);
    c.globalAlpha = 1;
    c.globalAlpha = 0.07; c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(noise, 'repeat'); c.fillRect(x, y, w, h);
    c.restore();
    // the place, under the line
    const sp = where();
    if (armed) return;                           // no name, no hint, and the exported picture stays as it was
    if (sp) { c.fillStyle = place.ink; kit.fit(c, sp.name, kit.W - 116, '700 #px "Noto Serif JP"', 34, 22); c.fillText(sp.name, 58, 1146); }
    // depth: the window flat, with one soft dome in the middle (the same idea and the same numbers as the photo
    // cards' photoDepth in core/faces.js), so the photo shifts a little as the card tilts and is not cut along the
    // outline of the lens drawn underneath. The dome is worked out point by point on a small canvas and stretched
    // over the window: no canvas filter (blur), which the iPhone's browser does not have.
    const d = kit.depth;
    if (d) {
      if (!dome) {
        const dw = Math.round(w / 8), dh = Math.round(h / 8), sm = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
        dome = mk(dw, dh);
        const dg = dome.getContext('2d'), im = dg.createImageData(dw, dh);
        for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++) {
          const u = (i + 0.5) / dw * w, v = (j + 0.5) / dh * h;
          const k = (j * dw + i) * 4;
          im.data[k] = im.data[k + 1] = im.data[k + 2] = 128 + 72 * sm(Math.min(u, w - u) / 300) * sm(Math.min(v, h - v) / 300);
          im.data[k + 3] = 255;
        }
        dg.putImageData(im, 0, 0);
      }
      d.save(); d.beginPath(); d.rect(x, y, w, h); d.clip();
      d.fillStyle = '#808080'; d.fillRect(x, y, w, h);
      d.imageSmoothingEnabled = true; d.imageSmoothingQuality = 'high'; d.drawImage(dome, x, y, w, h);
      d.restore();
    }
    // this is the card that gets exported: copy it now, before the hint that is only for the screen, and take
    // "TAP TO FLIP" off the copy (a picture cannot be flipped)
    shot = shot || mk(kit.W, kit.H);
    const g = shot.getContext('2d');
    g.drawImage(c.canvas, 0, 0);
    g.fillStyle = place.paper; g.fillRect(560, 1160, 290, 38);
    g.globalAlpha = 0.06; g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(560, 1160, 290, 38); g.globalAlpha = 1;
    if (!file || built !== photo || builtFor !== sp) { built = photo; builtFor = sp; build(place); }
    // on screen only: what a tap on the photo does, on its lower edge
    if (!ready) return;
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 26); c.clip();
    const fade = c.createLinearGradient(0, y + h - 140, 0, y + h); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.5)');
    c.fillStyle = fade; c.fillRect(x, y + h - 140, w, 140);
    c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '700 44px "Noto Sans JP"'; c.textAlign = 'center';
    c.fillText(canSend ? SEND : KEEP, x + w / 2, 742);
    c.restore();
  });
  // the new words need their slices of the Japanese fonts before they are printed
  const go = () => { ready = true; app.cover.repaint(); };
  app.loadText(SEND + KEEP + TITLE).then(go, go);

  // ================================================================ the exported picture
  function build(place) {
    const id = ++builds; file = null;
    const o = mk(OUT.w, OUT.h), g = o.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, OUT.h); bg.addColorStop(0, place.bg[0]); bg.addColorStop(1, place.bg[1]);
    g.fillStyle = bg; g.fillRect(0, 0, OUT.w, OUT.h);
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 60; g.shadowOffsetY = 30;
    g.fillStyle = place.paper; g.beginPath(); g.roundRect(OUT.x, OUT.y, OUT.cw, OUT.ch, OUT.r); g.fill(); g.restore();
    g.save(); g.beginPath(); g.roundRect(OUT.x, OUT.y, OUT.cw, OUT.ch, OUT.r); g.clip();
    g.imageSmoothingQuality = 'high'; g.drawImage(shot, OUT.x, OUT.y, OUT.cw, OUT.ch); g.restore();
    g.fillStyle = place.ink;
    g.globalAlpha = 0.8; g.font = '500 22px "IBM Plex Mono", "Noto Sans JP", sans-serif'; g.letterSpacing = '4px'; g.fillText(TITLE, OUT.x, 1270);
    g.globalAlpha = 0.5; g.font = '500 18px "IBM Plex Mono", monospace'; g.letterSpacing = '1px'; g.textAlign = 'right'; g.fillText(ADDRESS, OUT.x + OUT.cw, 1270);
    o.toBlob((blob) => {
      if (id !== builds || !blob || !photo) return;          // a newer one is on its way, or the photo is gone
      file = new File([blob], FILE_NAME, { type: 'image/png' }); size = [o.width, o.height];
      while (waiting.length) waiting.shift()();
    }, 'image/png');
  }

  // ================================================================ a photo comes in
  // The device's own picker: a file input that is on the page but out of sight (not display: none, which some
  // phones refuse to open). No capture attribute, so a phone offers both the camera and the library.
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.tabIndex = -1; input.setAttribute('aria-hidden', 'true');
  input.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.append(input);
  input.addEventListener('change', () => { const f = input.files && input.files[0]; if (f) take(f); });
  const pick = () => { input.value = ''; input.click(); };

  // Decode (turned the right way up: EXIF), scale down, keep as a canvas. Three ways of decoding, each a fallback
  // for the one before. Returns whether it worked.
  async function take(f) {
    let src = null, url = null;
    try { src = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) {
      try { src = await createImageBitmap(f); } catch (e2) {
        try {
          url = URL.createObjectURL(f);          // an <img> is turned by its EXIF by the browser itself
          src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
        } catch (e3) { src = null; }
      }
    }
    let cv = null;
    if (src && src.width > 0 && src.height > 0) {
      const k = Math.min(1, MAX_SIDE / Math.max(src.width, src.height));   // never enlarged
      cv = mk(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, cv.width, cv.height);
    }
    if (src && src.close) src.close();
    if (url) URL.revokeObjectURL(url);
    if (!cv) { failed = true; setTimeout(() => { failed = false; }, 4000); return false; }
    photo = cv; file = null; app.cover.repaint();
    return true;
  }
  function clear() { if (!photo) return; photo = file = shot = size = built = null; armed = false; builds++; app.cover.repaint(); }

  // a picture that says what it is, for ?photo=demo and for tests (never a real photo, never from the network)
  function sample(w, h, exif) {
    const c = mk(w, h), g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#ff8a5c'); bg.addColorStop(0.5, '#c65bd6'); bg.addColorStop(1, '#3a6bff');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `500 ${Math.round(Math.min(w / 5, h / 2.5))}px "IBM Plex Mono", monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAMPLE', w / 2, h / 2);
    const jpeg = exif || w * h > 4e6;
    return new Promise((res) => c.toBlob(async (blob) => {
      if (exif) {
        // tests only: put an EXIF block that says "Orientation = exif" right after the JPEG's first two bytes
        const b = new Uint8Array(await blob.arrayBuffer());
        const seg = [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, exif, 0, 0, 0, 0, 0, 0, 0];
        blob = new Blob([b.slice(0, 2), new Uint8Array(seg), b.slice(2)], { type: 'image/jpeg' });
      }
      res(new File([blob], jpeg ? 'sample.jpg' : 'sample.png', { type: blob.type }));
    }, jpeg ? 'image/jpeg' : 'image/png', 0.9));
  }

  // ================================================================ the card goes out
  function download() {
    const a = document.createElement('a'), url = URL.createObjectURL(file);
    a.download = FILE_NAME; a.href = url; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // Called straight from the tap (a share sheet opens only from the visitor's own gesture). The picture takes a
  // moment to make after a photo goes in; until then a tap does nothing, and the next one works.
  function save() {
    if (!file) return null;
    const how = canSend ? 'share' : 'download';
    last = { how, name: file.name, bytes: file.size, done: !demoMode };
    if (demoMode) return how;
    if (!canSend) { download(); return how; }
    try { navigator.share({ files: [file] }).catch((e) => { if (!e || e.name !== 'AbortError') download(); }); } catch (e) { download(); }
    return how;
  }

  // ================================================================ hands
  const press = () => {
    if (photo) return save();
    if (demoMode) sample(1600, 1200).then(take); else pick();
    return null;
  };
  // a tap on the window is ours; a tap on the paper, on the back, or one that only just counted as a hit, flips as before
  app.on('tap', (t) => {
    if (t.place.kind !== 'next' || t.back || t.x == null || !inWindow(t.x, t.y)) return;
    t.stop(); press();
  });
  // Enter does what a tap on the window does (for trying it on a computer). The core's own key handler runs first:
  // when Enter has just taken this card off the ring, flow is still near 1, so that same key press must not also
  // open the picker; hence flow < 0.02. A part cannot see which face is up, so Enter also works with the back showing.
  addEventListener('keydown', (e) => {
    const s = app.state;
    if (e.key !== 'Enter' || e.repeat || s.inFlow || s.flow >= 0.02 || s.zoom >= 0.1 || s.place.kind !== 'next') return;
    press();
  });
  // which place to print: the one last held (the card is redone when it changes)
  app.on('place', ({ place }) => {
    if (place.kind !== 'place' || place === spot) return;
    spot = place; if (photo) app.cover.repaint();
  });
  // Emptied: the card is dragged well out to the left, HELD there for HOLD ms (the photo fades: that is the sign),
  // and let go. A quick swipe, the habit from every other pile, never stays out that long, so it cannot empty the
  // card; and whoever sees the photo fade and did not mean it only has to bring the card back before letting go.
  // What is on screen is what happens: only a faded photo (armed) is ever cleared.
  let timer = 0;
  const arm = (on) => { if (armed !== on) { armed = on; app.cover.repaint(); } };
  const rest = () => { clearTimeout(timer); timer = 0; arm(false); };
  // (added after the core's own listener, so state.deck is already where this very movement put the card)
  addEventListener('pointermove', () => {
    const s = app.state;
    if (!(photo && s.dragging && !s.inFlow && s.zoom < 0.1 && s.place.kind === 'next' && s.deck > THROW)) { rest(); return; }
    if (!timer && !armed) timer = setTimeout(() => { timer = 0; if (photo && app.state.dragging) arm(true); }, HOLD);
  });
  // (heard on the way down to the canvas, so this runs just before the core lets go of the drag)
  addEventListener('pointerup', () => { if (armed) clear(); rest(); }, true);
  addEventListener('pointercancel', rest, true);

  // ================================================================ the line at the bottom left
  // (it borrows the look of the credit line, .credit in index.html, and sits where that line would be)
  const line = document.createElement('span');
  line.className = 'credit'; line.style.pointerEvents = 'none';
  app.dom.corner.prepend(line);
  let shown = '';
  app.on('draw', ({ state }) => {
    const text = (state.inFlow ? state.front : state.place).kind === 'next' ? (failed ? FAIL : NOTE) : '';
    if (text !== shown) line.textContent = shown = text;
  });

  // ================================================================ tests and the console: window.__cards.yourPhoto
  // spots: where the middle of the window and a point on the paper are on screen, worked out as if the card lay
  // still at the centre of the pile (for an automatic check that wants to click them, nothing else).
  const v = new THREE.Vector3();
  const at = (x, y) => { const s = app.toScreen(v.set((x / 900 - 0.5) * app.card.W, (0.5 - y / 1260) * app.card.H, 0)); return [Math.round(s.x), Math.round(s.y)]; };
  // demo(w, h, { exif }): tests only. A drawn SAMPLE picture of that size goes through exactly what a chosen file
  // goes through; resolves once the exported picture is made. (The repaint waits for a frame: with the page out of
  // sight, keep calling __cards.advance while you wait.)
  async function demo(w = 1600, h = 1200, opt = {}) {
    if (!(await take(await sample(w, h, opt.exif)))) return { error: FAIL };
    await new Promise((res) => waiting.push(res));
    return { photo: [photo.width, photo.height], card: size, type: file.type, bytes: file.size };
  }
  app.debug('yourPhoto', () => ({
    has: !!photo, place: where() ? where().name : null, how: canSend ? 'share' : 'download',
    card: file ? size : null, bytes: file ? file.size : 0, last, line: shown, armed,
    spots: { picture: at(art.x + art.w / 2, art.y + art.h / 2), paper: at(450, 1010) },
    demo, save, clear, file: () => file,
  }));
}
