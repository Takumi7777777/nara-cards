import { openingStatus } from '../core/opening-hours.js';
// parts/short-back.js: the back of a card in a few words. One sentence about the place, then three facts in their
// shortest form (時間 / 料金 / 滞在) and one very short line saying to check before going.
// Switched off (?off=short-back), the core paints the long back it always did: nothing in core/data.js is removed.
// Two layouts printing exactly the same facts, to choose from:
//   ?back=1  数字が主役: the three facts set large, like a timetable (the default, VARIANT below)
//   ?back=2  一句が主役: the sentence set large and vertical, the facts on one line at the foot
// Uses: app.back.draw (the core asks this part first each time a back is painted), app.loadText, app.params.
// Listens to: nothing. Adds no button, no gesture and no DOM element: it is still one tap to turn the card over.
// The credit of a photo is not printed on the back (one back is shared by a place's whole pile of photos): it stays
// on the front of each card and at the bottom left of the page, untouched.
export default { name: 'short-back', needs: [], setup };

const VARIANT = 1;                                  // which layout when the address does not say: 1 or 2
const NOTE = '2026-11時点・公式情報を要確認';       // core/data.js の INFO_NOTE を縮めたもの（日付はそのまま）
const LABELS = ['時間', '料金', '滞在'];

// 事実の出どころ: nara-echo/src/backend/seed.ts（hours.note / fee / stayMin）。字を削っただけで、計算も追加もしていない。
// seed.ts に休館日のない場所（京終駅・不退寺）には休みを書かない（「無休」とも書かない）。
// alt は「季節で変わる時間」: 小さい補足（more）ではなく、時間と同じ段に出す。今日の日付で自動に切り替えることはしない
// （どの日に開いても、?で何も指定しなくても、同じ面が出る）。
// one / tate は一句（place.copy = seed.ts の teaser）の改行位置だけ。つなげると copy と同じ文になる。
const SHORT = {
  'kyobate-station': {
    hours: '無人駅',                                 // hours.note「駅舎は無人駅として利用可（併設施設の営業時間は要確認）」
    more: '',
    fee: '無料',                                     // fee「駅舎の見学は無料（併設カフェ等は別途）」
    stay: '約20分',                                  // stayMin: 20
    one: ['明治の面影をまとった、', '小さな木造の玄関口'],
    tate: ['明治の面影をまとった、', '小さな木造の', '玄関口'] },
  'irie-photo-museum': {
    hours: '9:30〜17:00',                            // hours.note「9:30〜17:00（入館は16:30まで）。月曜休館（祝日の場合は翌平日）、展示替期間・年末年始休館」
    more: '入館16:30まで · 改修休館〜2027/3/15',
    fee: '一般700円・市民500円',
    stay: '約50分',                                  // stayMin: 50
    one: ['一人の写真家が見つめ続けた', '「奈良」に出会える場所'],
    tate: ['一人の写真家が', '見つめ続けた「奈良」に', '出会える場所'] },
  'shiga-naoya-house': {
    hours: '9:30〜16:30',
    more: '入館16:00まで · 12/28〜1/5休',
    fee: '500円',
    stay: '約40分',                                  // stayMin: 40
    one: ['ある文豪が自ら設計に関わった、', '光の入る家'],
    tate: ['ある文豪が', '自ら設計に関わった、', '光の入る家'] },
  'futaiji': {
    hours: '9:00〜17:00',                            // hours.note「9:00〜17:00（受付16:50頃まで）」
    more: '受付16:50頃まで',
    fee: '500円',                                    // fee「一般 500円（特別公開時は異なる）」
    stay: '約30分',                                  // stayMin: 30
    one: ['平安の歌人の名で呼ばれる、', '花の寺'],
    tate: ['平安の歌人の', '名で呼ばれる、', '花の寺'] },
};
// 「あなたの一枚」: core/data.js の NEXT.copy の改行位置だけ（3 つの手順は place.rows をそのまま印刷する）
const NEXT_LINES = ['次の旅人へ、', '写真をつなごう。'];

// ---- the 900 × 1260 card face
const X0 = 64, X1 = 836, WIDE = X1 - X0;            // the type area
const SERIF = '"Noto Serif JP"', SANS = '"Noto Sans JP"';

function setup(app) {
  const asked = app.params.get('back');
  const variant = asked === '1' || asked === '2' ? +asked : VARIANT;
  let ready = false;                                // the long back stays until the fonts have our characters
  const printed = {}, fits = {}, warned = {};       // what is on each back right now, for tests (window.__cards.shortBack)

  // ---- small tools, all working on the canvas the core hands over
  let c, kit, log, ok;
  // print one line and remember it; maxW is the room it was given (a line wider than that is reported in fits)
  const put = (text, x, y, maxW = WIDE) => {
    if (c.measureText(text).width > maxW + 1) ok = false;
    c.fillText(text, x, y); log.push(text);
  };
  const rule = (y) => { c.save(); c.fillStyle = kit.fg; c.globalAlpha = 0.16; c.fillRect(X0, y, WIDE, 2); c.restore(); };
  // the sentence, broken where this file says; if the place's sentence has changed since, break it by rule instead
  const sentence = (place, lines, fallback) => {
    if (lines && lines.join('') === place.copy) return lines;
    if (!warned[place.id]) { warned[place.id] = true; console.warn(`[short-back] ${place.id}: 一句が変わったので、改行位置を自動で決めます`); }
    return fallback(place.copy);
  };
  const byWidth = (text, size) => {                 // (layout 1) as many characters to a line as fit
    c.font = `700 ${size}px ${SANS}`;
    const out = ['']; for (const ch of Array.from(text)) { if (c.measureText(out.at(-1) + ch).width > WIDE && out.at(-1)) out.push(''); out[out.length - 1] += ch; }
    return out;
  };
  const byComma = (text) => text.match(/[^、]*、?/g).filter(Boolean);   // (layout 2) a new column after each 「、」 (no lookbehind: old Safari cannot even parse one)
  // the two lines at the foot of every back
  const foot = (place) => {
    c.fillStyle = kit.fg;
    if (place.kind === 'place') { c.globalAlpha = 0.55; c.font = `400 26px ${SANS}`; put(NOTE, X0, 1150); }
    c.globalAlpha = 0.5; kit.mono(c, 16, 5); c.textAlign = 'right'; c.fillText('TAP TO RETURN ↻', X1, 1200);
    c.textAlign = 'left'; kit.plain(c); c.globalAlpha = 1;
  };

  // ================================================================ layout 1: 数字が主役
  function layoutNumbers(place, s) {
    // a big ghost of the title, as on the core's back
    c.fillStyle = kit.fg; c.globalAlpha = 0.05; c.font = `900 420px ${SERIF}`;
    c.fillText(Array.from(place.name.replace(/^JR/, ''))[0], 420, 560); c.globalAlpha = 1;
    // the name: one line if it fits at 64px or more, else two lines broken at its space, else smaller still
    const font = `900 #px ${SERIF}`, parts = place.name.split(/[ 　]/);
    let top = 300;
    kit.fit(c, place.name, WIDE, font, 92, 64);
    if (c.measureText(place.name).width > WIDE && parts.length === 2) {
      kit.fit(c, parts[0], WIDE, font, 92, 56); put(parts[0], 58, 170);
      kit.fit(c, parts[1], WIDE, font, 92, 56); put(parts[1], 58, 270);
      top = 400;
    } else { kit.fit(c, place.name, WIDE, font, 92, 40); put(place.name, 58, 190); }
    // the sentence
    const lines = sentence(place, s ? s.one : NEXT_LINES, (t) => byWidth(t, 46));
    let size = 46;
    for (; size > 36; size -= 2) { c.font = `700 ${size}px ${SANS}`; if (lines.every((l) => c.measureText(l).width <= WIDE)) break; }
    c.font = `700 ${size}px ${SANS}`; c.globalAlpha = 0.95;
    lines.forEach((l, i) => put(l, X0, top + i * 70)); c.globalAlpha = 1;
    // three rows, set from the foot of the card upward
    const rows = s ? [[LABELS[0], s.hours, s.more, s.alt], [LABELS[1], s.fee], [LABELS[2], s.stay]] : place.rows.map(([, v], i) => [String(i + 1), v]);
    rows.forEach(([label, value, more, alt], i) => {
      // the first row sits a little higher: it may carry a small second line. With seasonal hours (alt) it starts
      // higher still, and the seasonal hours go right under the main ones in the same heavy type
      const y = i ? 704 + i * 176 : alt ? 626 : 690;
      rule(y - 116);
      if (s) {
        c.fillStyle = kit.ac; c.font = `700 30px ${SANS}`; put(label, X0, y, 180);
        c.fillStyle = kit.fg; c.textAlign = 'right';
        kit.fit(c, value, 560, font, 96, 56); put(value, X1, y, 560);
        if (alt) { kit.fit(c, alt, 560, font, 60, 40); put(alt, X1, y + 68, 560); }
        if (more) { c.globalAlpha = 0.7; kit.fit(c, more, WIDE, `400 #px ${SANS}`, 32, 24); put(more, X1, 742); c.globalAlpha = 1; }
      } else {                                      // あなたの一枚: 1 2 3 where the labels were, the step beside it
        c.fillStyle = kit.ac; c.font = `900 96px ${SERIF}`; put(label, X0, y, 120);
        c.fillStyle = kit.fg; c.textAlign = 'right';
        kit.fit(c, value, 620, `700 #px ${SANS}`, 40, 28); put(value, X1, y, 620);
      }
      c.textAlign = 'left';
    });
  }

  // Larger type for the information needed before making a stop.
  function layoutVisit(place, s) {
    const goal = app.data.goal;
    const row = key => place.rows.find(([k]) => k === key)?.[1] || '要確認';
    function lines(text, y, bottom, size, weight = 700) {
      let out;
      for (; size >= 34; size -= 2) {
        c.font = `${weight} ${size}px ${SANS}`;
        out = [''];
        for (const ch of Array.from(text)) {
          if (out.at(-1) && c.measureText(out.at(-1) + ch).width > WIDE) out.push('');
          out[out.length - 1] += ch;
        }
        if (out.length * size * 1.22 <= bottom - y + size) break;
      }
      out.forEach((line, i) => put(line, X0, y + i * size * 1.22));
    }
    const plan = goal?.breakdown(place.id);
    const opening = openingStatus(place.id, (goal?.now ?? Date.now()) + (plan?.walkTo || 0) * 60000, plan?.stay || 0);
    const environment = app.data.environment?.assess(place.id, (goal?.now ?? Date.now()) + (plan?.walkTo || 0) * 60000, plan?.stay || 0);
    const statusText = `${plan ? '到着時' : '現在'} · ${opening.label}`;
    if (plan) {
      c.fillStyle = opening.kind === 'closed' ? '#a83e2f' : kit.ac;
      kit.fit(c, statusText, WIDE, `700 #px ${SANS}`, 34, 26); put(statusText, X0, 60);
      c.fillStyle = kit.fg; lines(place.name, 130, 220, 60, 900);
      rule(245);
      c.fillStyle = kit.ac; c.font = `700 34px ${SANS}`; put('おすすめ理由', X0, 291);
      c.fillStyle = kit.fg;
      lines(app.data.visitPlanner?.reason(place.id) || place.copy, 340, 411, 38);
      rule(430);
      c.fillStyle = kit.ac; kit.fit(c, `目的地 · ${plan.destination}`, WIDE, `700 #px ${SANS}`, 34, 26);
      put(`目的地 · ${plan.destination}`, X0, 475);
      const rows = [[plan.source === 'route' ? '行きの徒歩（経路）' : '行きの徒歩', plan.walkTo], ['滞在の目安', plan.stay], ['目的地までの徒歩', plan.walkOn]];
      rows.forEach(([label, minutes], i) => {
        const y = 543 + i * 68;
        c.fillStyle = kit.fg; c.font = `700 36px ${SANS}`; put(label, X0, y, 520);
        c.textAlign = 'right'; c.font = `900 48px ${SANS}`; put(`約${minutes}分`, X1, y, 240); c.textAlign = 'left';
      });
      rule(705);
      c.fillStyle = kit.fg; c.font = `900 40px ${SANS}`; put(`合計 約${plan.total}分`, X0, 760, 380);
      c.fillStyle = kit.ac; c.textAlign = 'right'; c.font = `900 36px ${SANS}`;
      put(`${plan.slack < 0 ? '不足' : '余裕'} 約${Math.abs(plan.slack)}分`, X1, 760, 360); c.textAlign = 'left';
      rule(790);
      c.fillStyle = kit.ac; c.font = `700 32px ${SANS}`; put('営業時間', X0, 835);
      c.fillStyle = kit.fg;
      lines(s ? [s.hours, s.alt, s.more].filter(Boolean).join(' · ') : row('HOURS'), 880, 960, 38);
      rule(980);
      c.fillStyle = kit.ac; c.font = `700 32px ${SANS}`; put('住所', X0, 1020);
      c.fillStyle = kit.fg; lines(row('ADDRESS'), 1065, 1130, 38);
      c.fillStyle = kit.ac; kit.fit(c, `料金 · ${s?.fee || row('FEE')}`, WIDE, `700 #px ${SANS}`, 34, 26);
      put(`料金 · ${s?.fee || row('FEE')}`, X0, 1175);
      c.fillStyle = kit.fg; c.globalAlpha = 0.85;
      const note = environment?.note || '徒歩時間は概算';
      kit.fit(c, note, WIDE, `700 #px ${SANS}`, 30, 22); put(note, X0, 1210);
      c.font = `400 23px ${SANS}`; put('訪問前に公式情報をご確認ください', X0, 1240); c.globalAlpha = 1;
      return;
    }
    c.fillStyle = opening.kind === 'closed' ? '#a83e2f' : kit.ac;
    kit.fit(c, statusText, WIDE, `700 #px ${SANS}`, 34, 26); put(statusText, X0, 66);
    c.fillStyle = kit.fg; lines(place.name, 142, 232, 64, 900);
    const available = goal?.availableStay(place.id);
    const stay = goal?.stay(place.id);
    rule(254); c.fillStyle = kit.ac; c.font = `700 36px ${SANS}`; put('滞在できる時間', X0, 305);
    c.fillStyle = kit.fg; c.font = `900 62px ${SANS}`;
    put(available == null ? `目安 約${stay ?? '—'}分` : `約${available}分`, X0, 380);
    c.fillStyle = kit.fg; c.globalAlpha = 0.8; c.font = `400 32px ${SANS}`;
    if (available != null) put('移動時間からの目安', X0, 424);
    c.globalAlpha = 1;
    rule(451); c.fillStyle = kit.ac; c.font = `700 36px ${SANS}`; put('営業時間', X0, 500);
    c.fillStyle = kit.fg;
    const hours = s ? [s.hours, s.alt, s.more].filter(Boolean).join(' · ') : row('HOURS');
    lines(hours, 558, 728, 48);
    rule(754); c.fillStyle = kit.ac; c.font = `700 36px ${SANS}`; put('住所', X0, 805);
    c.fillStyle = kit.fg; lines(row('ADDRESS'), 863, 996, 48);
    rule(1015); c.fillStyle = kit.ac; c.font = `700 36px ${SANS}`; put('料金', X0, 1065);
    c.fillStyle = kit.fg; lines(s?.fee || row('FEE'), 1122, 1190, 44);
    c.fillStyle = kit.fg; c.globalAlpha = 0.85;
    const note = environment?.note || '訪問前に公式情報をご確認ください';
    kit.fit(c, note, WIDE, `700 #px ${SANS}`, 30, 22); put(note, X0, 1230); c.globalAlpha = 1;
  }

  // ================================================================ layout 2: 一句が主役
  // one column of vertical type. Only what these sentences need: 、。 move to the upper right of their square,
  // 「」 are turned a quarter. Everything else is set upright.
  const cells = (text) => Array.from(text).reduce((n, ch) => n + ('「」'.includes(ch) ? 0.5 : 1), 0);   // a bracket takes half a square
  function tate(text, x, y, size) {
    const pitch = size * 1.1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const ch of Array.from(text)) {
      const half = '「」'.includes(ch), cy = y + pitch * (half ? 0.25 : 0.5);
      if ('、。'.includes(ch)) c.fillText(ch, x + size * 0.6, cy - size * 0.6);
      // turned a quarter, 「 has its ink in the lower half of a square and 」 in the upper half: slide it into the half it was given
      else if (half) { c.save(); c.translate(x, cy + size * (ch === '「' ? -0.25 : 0.25)); c.rotate(Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); }
      else c.fillText(ch, x, cy);
      y += pitch * (half ? 0.5 : 1);
    }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    log.push(text);
  }
  function layoutTate(place, s) {
    // the name, small
    c.fillStyle = kit.fg; kit.fit(c, place.name, WIDE, `900 #px ${SERIF}`, 52, 30); put(place.name, X0, 150);
    c.fillStyle = kit.ac; c.fillRect(X0, 186, 56, 3);
    // the sentence, in columns from right to left, each starting a little lower than the one before
    const cols = sentence(place, s ? s.tate : NEXT_LINES, byComma);
    const TOP = 250, ROOM = 710, GAP = 128, STEP = 72;
    const tall = (size) => Math.max(...cols.map((t, i) => cells(t) * size * 1.1 + i * STEP));
    let size = 58; while (size > 30 && tall(size) > ROOM) size -= 2;
    if (tall(size) > ROOM) ok = false;
    const y0 = TOP + (ROOM - tall(size)) / 2, xr = kit.W / 2 + (cols.length - 1) * GAP / 2;
    c.fillStyle = kit.fg; c.font = `700 ${size}px ${SERIF}`;
    cols.forEach((t, i) => tate(t, xr - i * GAP, y0 + i * STEP, size));
    // the facts on one line: the values in the type colour, what joins them in the accent
    rule(1000);
    const bits = s ? [['', s.hours + (s.alt ? `（${s.alt}）` : '')], ['', s.fee], ['', LABELS[2] + s.stay]] : place.rows.map(([, v], i) => [String(i + 1) + ' ', v]);
    const whole = bits.map((b) => b.join('')).join(' · ');
    kit.fit(c, whole, WIDE, `700 #px ${SANS}`, 36, 22);
    if (c.measureText(whole).width > WIDE + 1) ok = false;
    let x = X0;
    bits.forEach(([n, v], i) => {
      for (const [text, col] of [[i ? ' · ' : '', kit.ac], [n, kit.ac], [v, kit.fg]]) { c.fillStyle = col; c.fillText(text, x, 1056); x += c.measureText(text).width; }
    });
    log.push(whole);
    if (s && s.more) { c.fillStyle = kit.fg; c.globalAlpha = 0.65; kit.fit(c, s.more, WIDE, `400 #px ${SANS}`, 28, 20); put(s.more, X0, 1102); c.globalAlpha = 1; }
  }

  // ================================================================ the painter the core asks first
  app.back.draw((ctx, place, k) => {
    delete printed[place.id]; delete fits[place.id];
    const s = SHORT[place.id];
    if (!ready) return;                              // fonts not here yet: the long back for now
    c = ctx; kit = k; log = []; ok = true;
    c.fillStyle = kit.bg; c.fillRect(0, 0, kit.W, kit.H);
    c.globalAlpha = 0.05; c.fillStyle = kit.grain; c.fillRect(0, 0, kit.W, kit.H); c.globalAlpha = 1;
    if (place.kind === 'place') layoutVisit(place, s);
    else { (variant === 2 ? layoutTate : layoutNumbers)(place, null); foot(place); }
    printed[place.id] = log; fits[place.id] = ok;
    return true;
  });

  // The Japanese fonts come in slices, by character: ask for ours, and paint the short backs once they are here
  // (or have failed: then the browser's own font is better than no facts at all).
  const go = () => { ready = true; app.back.repaint(); };
  const words = NOTE + LABELS.join('') + Object.values(SHORT).map((s) => s.hours + (s.alt || '') + s.more + s.fee + s.stay).join('') + '寄り道情報滞在できる時間移動からの目安営業時間住所料金約（）0123456789訪問前に公式情報をご確認くださいおすすめ理由目的地行きの徒歩滞在の目安まで合計余裕不足時間の内訳は概算到着時現在開館時間内の見込み受付終了外休園日休館年末年始改修中庭園整備期間屋通行状況要確認駅併設施設滞在中に閉館予定';
  app.loadText(words).then(go, go);
  app.on('goal', () => app.back.repaint());
  let lastMinute;
  setInterval(() => {
    const goal = app.data.goal;
    const minute = goal?.at ? Math.floor((goal.at - Date.now()) / 60000) : null;
    if (minute !== lastMinute) { lastMinute = minute; if (goal?.at) app.back.repaint(); }
  }, 1000);

  app.debug('shortBack', () => ({ variant, ready, printed: { ...printed }, fits: { ...fits } }));
}
