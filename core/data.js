// core/data.js: the content. Which places there are, what is written about them, their photos and colours.
// This file waits for photos.json and the fonts, so every file that imports it starts only once both are here.
import * as THREE from 'three';
import { clamp, SRGB, tones } from './util.js';

// The deck in your hand is one place's pile of photos; the 3D Flow ring holds one cover card per place.
// 場所の文章は nara-echo/src/backend/seed.ts から（copy = teaser、desc = story、rows = address / hours.note / fee）。
// 場所名・写真・撮影者・ライセンスは photos/photos.json から読む（ここには手で書かない）。
const PLACE_TEXT = {
  'kyobate-station': {
    copy: '明治の面影をまとった、小さな木造の玄関口',
    desc: '1898年の開業当時の姿をもとに、奈良市が木造駅舎を復元し2019年に完成しました。旧駅務室はカフェに、駅舎の一角は観光案内のスペースになり、列車を待つ人だけでなく、まち歩きの人が立ち寄る場所に生まれ変わっています。ここから北へ歩けば、ならまちの古い町並みへと続きます。',
    rows: [['ADDRESS', '奈良県奈良市南京終町211'], ['HOURS', '駅舎は無人駅として利用可（併設施設の営業時間は要確認）'], ['FEE', '駅舎の見学は無料（併設カフェ等は別途）']] },
  'irie-photo-museum': {
    copy: '一人の写真家が見つめ続けた「奈良」に出会える場所',
    desc: '奈良の風景や仏像を撮り続けた写真家・入江泰吉の作品を収める市立の写真美術館です。建物は黒川紀章の設計で、1992年に開館しました。館を出たら、作品に写っていたような高畑の土塀の小道を、自分の目で探してみてください。',
    rows: [['ADDRESS', '奈良県奈良市高畑町600-1'], ['HOURS', '9:30〜17:00（入館は16:30まで）。月曜休館（祝日の場合は翌平日）、展示替期間・年末年始休館'], ['FEE', '一般 500円（特別展は異なる場合あり）']] },
  'shiga-naoya-house': {
    copy: 'ある文豪が自ら設計に関わった、光の入る家',
    desc: '作家・志賀直哉が自ら設計に関わり、1929年に建てた数寄屋風の住まいです。1938年まで家族とここで暮らし、長編『暗夜行路』を書き上げました。サンルームや食堂には、文人や画家たちが集った「高畑サロン」の空気が今も残っています。',
    rows: [['ADDRESS', '奈良県奈良市高畑町1237-2'], ['HOURS', '9:30〜17:30（12〜2月は16:30まで）、最終入館は閉館30分前。12/28〜1/5休館'], ['FEE', '一般 350円（奈良市観光協会の掲載による）']] },
  'futaiji': {
    copy: '平安の歌人の名で呼ばれる、花の寺',
    desc: '在原業平ゆかりの寺と伝わり、「業平寺」とも呼ばれます。鎌倉時代に建てられた本堂と南門は国の重要文化財。春から秋にかけて境内を彩る花々でも知られ、佐保路の静かな寺めぐりの起点にもなります。',
    rows: [['ADDRESS', '奈良県奈良市法蓮町517'], ['HOURS', '9:00〜17:00（受付16:50頃まで）'], ['FEE', '一般 500円（特別公開時は異なる）']] },
};
const INFO_NOTE = '2026-11時点の情報です。訪問前に公式情報をご確認ください。';
const LOAD_FAIL = '写真を読み込めませんでした';
// the last card on the ring: an invitation, drawn in code (it has no photo of its own yet)
const NEXT = { id: 'next', kind: 'next', name: 'あなたの一枚', nameEn: 'Your Photo', copy: '次の旅人へ、写真をつなごう。',
  desc: 'このカードの写真は、前の旅人が撮ったもの。あなたが撮る一枚が、次の誰かの奈良になります。',
  rows: [['STEP 1', '奈良で一枚、撮る'], ['STEP 2', 'カードにする'], ['STEP 3', '次の人へ渡す']],
  paper: '#1a1830', ink: '#efe9ff', accent: '#9d8cff', bg: ['#08071a', '#2c2458'], photos: [{}] };

let DATA = null;
try {
  const r = await fetch('photos/photos.json');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  DATA = await r.json();
} catch (e) { console.warn('photos/photos.json を読み込めませんでした。写真なしで表示します。', e); }

const PLACES = Object.keys(PLACE_TEXT).filter((id) => DATA?.places?.[id]?.photos?.length).map((id) => {
  const p = DATA.places[id];
  // the cover photo goes on top of the pile, so the cover card on the ring and the first photo in hand are the same picture
  const cover = p.photos.find((ph) => ph.file.endsWith('/' + p.cover)) || p.photos[0];
  const photos = [cover, ...p.photos.filter((ph) => ph !== cover)].map((ph) => ({ ...ph, pos: ph === cover ? p.objectPosition : '50% 50%' }));
  return { id, kind: 'place', name: p.name, nameEn: p.nameEn, tint: p.dominantColor || '#777777', photos, ...PLACE_TEXT[id] };
});
PLACES.push(NEXT);
const NP = PLACES.length;                                      // cards on the ring
const MAXP = Math.max(...PLACES.map((p) => p.photos.length));  // the thickest pile
const creditLine = (ph) => `Photo: ${ph.artist} / ${ph.license}`;
const pad = (n) => String(n).padStart(2, '0');

const ALL_TEXT = PLACES.map((p) => p.name + p.copy + p.desc + p.rows.flat().join('') + p.photos.map((ph) => (ph.artist ? creditLine(ph) : '')).join('')).join('') + '前の旅人' + INFO_NOTE + LOAD_FAIL;
// The Japanese fonts arrive in slices, by character, so every character the cards will print is asked for before
// anything is painted. (A part that prints new words on a card asks for them the same way: app.loadText.)
const TYPE = [['900', 'Noto Serif JP'], ['700', 'Noto Serif JP'], ['400', 'Noto Sans JP'], ['700', 'Noto Sans JP'], ['900', 'Noto Sans JP']];
const loadText = (text) => Promise.all(TYPE.map(([w, f]) => document.fonts.load(`${w} 40px "${f}"`, text)));
try {
  await Promise.all([loadText(ALL_TEXT), document.fonts.load('500 20px "IBM Plex Mono"', 'PHOTO')]);
} catch (e) { console.warn('フォントを読み込めませんでした。', e); }

// the colours each place lends to the room and prints with
const _hsl = { h: 0, s: 0, l: 0 };
for (const p of PLACES) {
  p.data = {};   // an empty drawer: parts keep their own facts about a place here (walking minutes, say)
  if (p.kind === 'next') { p.col = { a: new THREE.Color(p.bg[0]), b: new THREE.Color(p.bg[1]), accent: new THREE.Color(p.accent) }; continue; }
  const c = new THREE.Color(p.tint);
  p.col = tones(c); p.tintCol = c;
  c.getHSL(_hsl, SRGB);
  const s = clamp(_hsl.s * 1.6 + 0.15, 0.3, 0.6);
  p.print = '#' + new THREE.Color().setHSL(_hsl.h, s, 0.36, SRGB).getHexString();   // accent on the pale front
  p.glow = '#' + new THREE.Color().setHSL(_hsl.h, s, 0.7, SRGB).getHexString();     // accent on the dark back
}

export { PLACES, NP, MAXP, INFO_NOTE, LOAD_FAIL, creditLine, pad, loadText };
