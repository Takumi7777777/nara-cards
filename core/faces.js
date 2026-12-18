// core/faces.js: what is printed on a card. Everything here draws on a 2D canvas; nothing here is 3D yet.
import * as THREE from 'three';
import { TAU, smooth, reseed } from './util.js';
import { NP, INFO_NOTE, LOAD_FAIL, creditLine, pad } from './data.js';

// CW × CH is one card face. PH is the window a photo sits in; NX the (shorter) window of the drawn "next" card.
const CW = 900, CH = 1260;
const PH = { x: 36, y: 36, w: 828, h: 940 };
const AX = 36, AY = 36, AW = 828, AH = 740, NX = { x: AX, y: AY, w: AW, h: AH };
const PAPER = '#f2eadb', INK = '#231f1a';
const noise = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
})();
const grad = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const poly = (c, pts, fill) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); };
const glow = (c, x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };

// The one picture still drawn in code, painted in depth layers: L(d) starts a new layer at depth d (0 = far, 1 = near).
// The layers flatten into the picture, and their silhouettes into a depth map the card shader uses for parallax.
function artNext(c, L) {
  c.fillStyle = grad(c, 0, AH, ['#141230', '#2c2458', '#4b3780']); c.fillRect(0, 0, AW, AH);
  const cx = 414, cy = 380;
  glow(c, cx, cy, 340, 'rgba(157,140,255,.35)');
  L(0.55); c.save(); c.translate(cx, cy);
  for (let k = 0; k < 6; k++) {
    c.save(); c.rotate(k * TAU / 6 + 0.25);
    poly(c, [[0, -60], [210, -150], [250, 40], [40, 60]], k % 2 ? '#1c1840' : '#251f52'); c.restore();
  }
  c.restore(); L(0.9); c.save(); c.translate(cx, cy);
  c.beginPath(); c.arc(0, 0, 260, 0, TAU); c.lineWidth = 34; c.strokeStyle = '#100e26'; c.stroke();
  c.beginPath(); c.arc(0, 0, 278, 0, TAU); c.lineWidth = 2; c.strokeStyle = 'rgba(200,190,255,.4)'; c.stroke();
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 70); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#c9bfff'); g.addColorStop(1, 'rgba(157,140,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 70, 0, TAU); c.fill();
  c.restore();
  c.fillStyle = 'rgba(239,233,255,.7)'; c.font = '500 20px "IBM Plex Mono"'; c.letterSpacing = '8px'; c.textAlign = 'center';
  c.fillText('YOUR PHOTO HERE', cx, 700); c.letterSpacing = '0px'; c.textAlign = 'left';
}

function roundRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
const NO_HEAD = '、。）」』・';   // these never start a line
function wrap(c, text, x, y, maxW, lh) {
  let line = '';
  for (const ch of Array.from(text)) {
    if (c.measureText(line + ch).width > maxW && line && !NO_HEAD.includes(ch)) { c.fillText(line, x, y); y += lh; line = ''; }
    line += ch;
  }
  if (line) c.fillText(line, x, y);
  return y + lh;
}
const mono = (c, size, ls = 6) => { c.font = `500 ${size}px "IBM Plex Mono"`; c.letterSpacing = `${ls}px`; };
const plain = (c) => { c.letterSpacing = '0px'; };
// set the largest font (down to min) at which the text fits; '#' in the font string stands for the size
function fit(c, text, maxW, font, size, min) {
  for (;; size -= 2) { c.font = font.replace('#', size); if (size <= min || c.measureText(text).width <= maxW) return size; }
}
// like CSS object-fit: cover, with an object-position such as "50% 45%"
function drawCover(c, im, r, pos = '50% 50%') {
  const [px, py] = pos.split(' ').map((v) => { const n = parseFloat(v) / 100; return Number.isFinite(n) ? n : 0.5; });
  const s = Math.max(r.w / im.naturalWidth, r.h / im.naturalHeight), sw = r.w / s, sh = r.h / s;
  c.drawImage(im, (im.naturalWidth - sw) * px, (im.naturalHeight - sh) * (py ?? 0.5), sw, sh, r.x, r.y, r.w, r.h);
}

// Every card face is painted on one scratch canvas and sent to the GPU straight away (bake, in scene.js), so the page
// never holds a canvas per card.
const scratch = document.createElement('canvas'); scratch.width = CW; scratch.height = CH;
const sx = scratch.getContext('2d'), grain = sx.createPattern(noise, 'repeat');

// A photo card: the photo fills most of the face; under it, which photo this is, the place, and who took it.
// im = null paints the placeholder (the place's dominant colour) that shows until the photo arrives.
function paintPhoto(c, pl, ph, label, action, im, failed) {
  c.fillStyle = PAPER; c.fillRect(0, 0, CW, CH);
  c.save(); roundRect(c, PH.x, PH.y, PH.w, PH.h, 26); c.clip();
  c.fillStyle = pl.tint; c.fillRect(PH.x, PH.y, PH.w, PH.h);
  if (im) drawCover(c, im, PH, ph.pos);
  else if (failed) { c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '400 30px "Noto Sans JP"'; c.textAlign = 'center'; c.fillText(LOAD_FAIL, CW / 2, PH.y + PH.h / 2); c.textAlign = 'left'; }
  c.globalAlpha = 0.07; c.globalCompositeOperation = 'overlay'; c.fillStyle = grain; c.fillRect(PH.x, PH.y, PH.w, PH.h);
  c.restore();
  c.globalAlpha = 0.06; c.fillStyle = grain; c.fillRect(0, 0, CW, CH); c.globalAlpha = 1;
  c.fillStyle = pl.print; mono(c, 20, 7); c.fillText(label, 58, 1042);
  c.fillStyle = INK; c.globalAlpha = 0.5; mono(c, 16, 5); c.textAlign = 'right'; c.fillText(action, CW - 58, 1042); c.textAlign = 'left'; plain(c); c.globalAlpha = 1;
  fit(c, pl.name, CW - 112, '900 #px "Noto Serif JP"', 64, 34); c.fillText(pl.name, 54, 1128);
  const cr = creditLine(ph);   // author and licence, straight from photos.json
  c.globalAlpha = 0.82; fit(c, cr, CW - 116, '400 #px "Noto Sans JP"', 32, 20); c.fillText(cr, 58, 1200); c.globalAlpha = 1;
}
// The back of every card of a place: what the place is. (The "next" card uses the same layout with its own colours.)
// backTones(pl) = the three colours a back is printed in: its ground, its type, its accent. (Parts that paint a back
// of their own get the same three in their kit: app.back.draw.)
const backTones = (pl) => ({ bg: pl.kind === 'next' ? pl.ink : INK, fg: pl.kind === 'next' ? pl.paper : PAPER, ac: pl.kind === 'next' ? pl.accent : pl.glow });
function paintBack(c, pl, j) {
  const { bg, fg, ac } = backTones(pl);
  c.fillStyle = bg; c.fillRect(0, 0, CW, CH);
  c.globalAlpha = 0.05; c.fillStyle = grain; c.fillRect(0, 0, CW, CH); c.globalAlpha = 1;
  // a big ghost of the title
  c.fillStyle = fg; c.globalAlpha = 0.05; c.font = '900 420px "Noto Serif JP"'; c.fillText(Array.from(pl.name.replace(/^JR/, ''))[0], 420, 560); c.globalAlpha = 1;
  const head = `${pad(j + 1)} / ${pad(NP)} · ${pl.nameEn}`;
  c.fillStyle = ac; for (let s = 18, ls = 7; ; s -= 1, ls = Math.max(2, ls - 1)) { mono(c, s, ls); if (s <= 12 || c.measureText(head).width <= CW - 128) break; }
  c.fillText(head, 64, 110); plain(c);
  c.fillStyle = fg; fit(c, pl.name, CW - 116, '900 #px "Noto Serif JP"', 92, 40); c.fillText(pl.name, 58, 236);
  let y = 350;
  if (pl.kind !== 'next') { c.font = '700 30px "Noto Sans JP"'; c.globalAlpha = 0.95; c.fillText(pl.copy, 64, 312); y = 392; }
  c.font = `400 ${pl.kind === 'next' ? 33 : 30}px "Noto Sans JP"`; c.globalAlpha = 0.86;
  y = wrap(c, pl.desc, 64, y, CW - 128, pl.kind === 'next' ? 62 : 54); c.globalAlpha = 1;
  let ry = pl.kind === 'next' ? Math.max(y + 60, 700) : y + 52;
  for (const [k, v] of pl.rows) {
    c.fillStyle = fg; c.globalAlpha = 0.16; c.fillRect(64, ry - 52, CW - 128, 2); c.globalAlpha = 1;
    c.fillStyle = ac; mono(c, 16, 5); c.fillText(k, 64, ry); plain(c);
    c.fillStyle = fg; c.font = '700 28px "Noto Sans JP"';
    ry = wrap(c, v, 250, ry + 2, CW - 64 - 250, 42) + 60;
  }
  c.fillStyle = fg;
  if (pl.kind !== 'next') { c.globalAlpha = 0.5; c.font = '400 20px "Noto Sans JP"'; c.fillText(INFO_NOTE, 64, 1150); }
  c.globalAlpha = 0.5; mono(c, 16, 5); c.textAlign = 'right'; c.fillText('TAP TO RETURN ↻', CW - 64, 1200); c.textAlign = 'left'; plain(c); c.globalAlpha = 1;
}
// The front of the "next" card, as it always was: a drawn picture with a depth map of its own.
function paintNext(c, card, j) {
  c.fillStyle = card.paper; c.fillRect(0, 0, CW, CH);
  const mk = () => { const k = document.createElement('canvas'); k.width = AW; k.height = AH; return [k, k.getContext('2d')]; };
  const [art, ac] = mk(), [lay, lc] = mk(), [sil, sc] = mk(), [dep, dc] = mk();
  dc.fillStyle = '#000'; dc.fillRect(0, 0, AW, AH);
  let depth = 0;
  const flush = () => {
    ac.drawImage(lay, 0, 0);
    sc.globalCompositeOperation = 'copy'; sc.drawImage(lay, 0, 0);
    sc.globalCompositeOperation = 'source-in'; const g = Math.round(depth * 255); sc.fillStyle = `rgb(${g},${g},${g})`; sc.fillRect(0, 0, AW, AH);
    dc.drawImage(sil, 0, 0);
    lc.save(); lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, AW, AH); lc.restore();
  };
  reseed(101 + 6 * 17);
  artNext(lc, (d) => { flush(); depth = d; });
  flush();
  c.save(); roundRect(c, AX, AY, AW, AH, 26); c.clip(); c.translate(AX, AY);
  c.drawImage(art, 0, 0);
  c.globalAlpha = 0.07; c.globalCompositeOperation = 'overlay'; c.fillStyle = grain; c.fillRect(0, 0, AW, AH);
  c.restore();
  // depth map for the whole card (neutral grey outside the picture), softened so parallax edges don't tear
  const dcv = document.createElement('canvas'); dcv.width = CW; dcv.height = CH;
  const dd = dcv.getContext('2d'); dd.fillStyle = '#808080'; dd.fillRect(0, 0, CW, CH);
  if ('filter' in dd) { dd.filter = 'blur(4px)'; dd.drawImage(dep, AX, AY); dd.filter = 'none'; }
  else {   // Safari has no canvas filter: made small and large again instead
    const sm = document.createElement('canvas'); sm.width = Math.round(AW / 8); sm.height = Math.round(AH / 8);
    sm.getContext('2d').drawImage(dep, 0, 0, sm.width, sm.height); dd.drawImage(sm, AX, AY, AW, AH);
  }
  card.depth = new THREE.CanvasTexture(dcv); card.depth.colorSpace = THREE.NoColorSpace;
  card.depth.generateMipmaps = false; card.depth.minFilter = THREE.LinearFilter;   // read inside a shader loop, where mip selection is undefined
  c.globalAlpha = 0.06; c.globalCompositeOperation = 'source-over'; c.fillStyle = grain; c.fillRect(0, 0, CW, CH); c.globalAlpha = 1;
  c.fillStyle = card.accent; mono(c, 20, 7); c.fillText(`${pad(j + 1)} — ${card.nameEn}`, 58, 846); plain(c);
  c.fillStyle = card.ink; c.font = `900 ${card.name.length > 5 ? 82 : 100}px "Noto Serif JP"`; c.fillText(card.name, 52, 966);
  c.font = '400 30px "Noto Sans JP"'; c.globalAlpha = 0.85; c.fillText(card.copy, 58, 1036); c.globalAlpha = 1;
  c.fillStyle = card.ink; c.globalAlpha = 0.18; c.fillRect(58, 1090, CW - 116, 2); c.globalAlpha = 0.55;
  mono(c, 16, 5); c.fillText('NARA · 2026', 58, 1184); c.textAlign = 'right'; c.fillText('TAP TO FLIP ↻', CW - 58, 1184); c.textAlign = 'left'; plain(c);
  c.globalAlpha = 1;
}
// A photo has no layers to cut a depth map from, so photo cards share one soft dome: the middle of the picture
// sits nearer than its edges. It is enough for the picture to shift a little as the card tilts.
const photoDepth = (() => {
  const w = 90, h = 126, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * CW, v = (y + 0.5) / h * CH;
    const dome = smooth(0, 1, Math.min(u - PH.x, PH.x + PH.w - u) / 300) * smooth(0, 1, Math.min(v - PH.y, PH.y + PH.h - v) / 300);
    const i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + 72 * dome; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;   // read inside a shader loop, where mip selection is undefined
  return t;
})();

export { CW, CH, PH, NX, PAPER, INK, scratch, sx, grain, mono, plain, fit, wrap, drawCover, backTones, paintPhoto, paintBack, paintNext, photoDepth };
