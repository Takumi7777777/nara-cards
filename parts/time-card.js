// parts/time-card.js: the walk printed on each place's cover card, under the photo: 「徒歩 約14分」, and above it,
// very small, where the walk starts from (「奈良公園から」 or 「現在地から」). 約 because it is an estimate.
// It is printed on the card itself rather than shown as a label over the page: the card is the piece.
// The "next" card (あなたの一枚) is not a place to walk to, so nothing is printed on it.
// Needs: walk (place.data.walkMinutes), and through it origin (app.data.origin.label).
// Listens to: 'walk' and 'origin' (either one changing means the covers must be painted again).
// Resting since 2026-12-06: the author took the time off the cards. ?on=time-card brings it back.
export default { name: 'time-card', needs: ['walk'], off: true, setup };

// Where it goes on the 900 × 1260 card face. The core prints two small labels on one line under the photo
// ("10 PHOTOS" on the left, "TAP TO OPEN →" on the right, baseline 1042), then the place's name and the credit.
// The only room left that touches none of them is the middle of that line, between the photo's lower edge
// (y = 976) and the top of the name (y ≈ 1072). The block is centred there and shrinks if it would not fit.
const FREE = { x0: 250, x1: 626 };   // the widest left label ends at x ≈ 229, the right one starts at x ≈ 646
const BASE = 1049;                   // baseline of 「徒歩 約14分」
const TEXT = 40, NUM = 76, SMALL = 24;   // px on the card face; a cover on a phone's ring is about a quarter of that

function setup(app) {
  let ready = false;                 // nothing is printed until the fonts have these characters (see the end of setup)
  const printed = {};                // what is on each cover right now, for tests (window.__cards.timeCard)

  app.cover.draw((c, place, kit) => {
    delete printed[place.id];
    const min = place.data.walkMinutes, from = app.data.origin;
    if (!ready || place.kind !== 'place' || !(min >= 1) || !from) return;
    const n = String(min), fonts = (k) => ({
      text: `700 ${TEXT * k}px "Noto Sans JP"`, num: `900 ${NUM * k}px "Noto Serif JP"`, small: `400 ${SMALL * k}px "Noto Sans JP"` });
    // measure at full size, then shrink the whole block by one factor if it is wider than the room there is
    const measure = (k) => {
      const f = fonts(k), w = {};
      c.font = f.text; w.walk = c.measureText('徒歩 約').width; w.unit = c.measureText('分').width;
      c.font = f.num; w.num = c.measureText(n).width;
      c.font = f.small; w.from = c.measureText(from.label).width;
      w.left = Math.max(w.walk, w.from); w.gap = 8 * k;
      w.all = w.left + w.gap + w.num + w.gap * 0.5 + w.unit;
      return w;
    };
    let k = 1, w = measure(k);
    const room = FREE.x1 - FREE.x0;
    if (w.all > room) { k = room / w.all; w = measure(k); }
    const f = fonts(k), y = BASE;
    let x = (FREE.x0 + FREE.x1 - w.all) / 2;
    c.fillStyle = kit.INK;
    c.globalAlpha = 0.6; c.font = f.small; c.fillText(from.label, x, y - 46 * k);
    c.globalAlpha = 1; c.font = f.text; c.fillText('徒歩 約', x, y); x += w.left + w.gap;
    c.font = f.num; c.fillText(n, x, y); x += w.num + w.gap * 0.5;
    c.font = f.text; c.fillText('分', x, y);
    printed[place.id] = `${from.label} 徒歩 約${n}分`;
  });

  const again = () => app.cover.repaint();
  app.on('walk', again);
  app.on('origin', again);     // the minutes can stay the same while the small 「…から」 changes

  // The Japanese fonts come in slices, by character: ask for ours, and print only once they are here (or have
  // failed: then the browser's own font is better than no time at all), so the covers never flash a wrong typeface.
  const go = () => { ready = true; again(); };
  app.loadText('徒歩約分奈良公園現在地から0123456789').then(go, go);

  app.debug('timeCard', () => ({ ...printed }));
}
