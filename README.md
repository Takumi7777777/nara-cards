# Nara Cards · 奈良めぐりカード

A full-screen 3D card deck about Nara, built with three.js as plain HTML and JavaScript modules: no build step, no npm.
The deck in your hand is one quiet place's pile of real photos: swipe to turn over the next photo, flip a card to read about the place, hold one up close to look into the picture. Send the pile into the 3D ring to pick another place.

**Live:** https://takumi7777777.github.io/nara-cards/

**日本語：** いまの状況と操作方法は [STATUS.ja.md](STATUS.ja.md) にあります。

## 写真の共有

「写真を投稿」で写真、場所名、地図上の位置、任意のコメントを指定します。写真選択後、端末の許可を得て現在地を入力します。撮影場所が違う場合や位置情報を取得できない場合は、地図で指定してください。地図の表示範囲は OpenStreetMap に送信されます。「写真を保存して GitHub を開く」を押すと、縮小した写真が端末に保存され、場所の情報を入力済みの GitHub Issue 作成画面が開きます。保存した写真を添付して **Submit new issue** を押してください。投稿には GitHub アカウントが必要です。

リポジトリの **Settings → General → Features → Issues** を有効にしてください。公開された投稿は「地図で見る」のカメラマークに表示されます。表示されない場合は「共有写真を更新」を押してください。Issue を閉じると地図から外れます。Issue 自体と添付写真は引き続き GitHub で公開されます。

場所名・位置・コメント・写真は公開されます。写真は投稿前に端末で縮小して JPEG に変換します。GitHub API の取得制限があり、地図では直近100件の Issue を確認します。

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Next / previous photo | Drag left / right, or flick | ← → or the mouse wheel |
| Flip a card (about the place) | Tap the top card | Space |
| Look closer | Press and hold the top card, then move | |
| See the card's other picture | While holding it close, lean it left or right | |
| 3D Flow mode (the ring of places) | The "3D Flow" button | F |
| Turn the ring to another place | Drag left / right | ← → or the mouse wheel |
| Open a place's pile of photos | Tap its cover card | Esc, Enter, Space or F opens the place in front |
| Set where the day ends, and by when | Tap the 「終点」 mark on the floor of the ring | G |

## What's inside

- **A pile per place.** Four out-of-the-way places in Nara (Kyobate Station, the Irie Taikichi Memorial Museum of Photography, the former residence of Shiga Naoya, Futai-ji), nine or ten photos each. The ring holds one cover card per place, plus the "your photo" card. The counter reads photo / photos of this place in the deck, and place / places on the ring.
- **Only the pile in hand is loaded.** Photos are fetched and turned into textures for the current place only; changing place disposes the old textures. Until a photo arrives its card shows the place's dominant colour, and a photo that fails to load leaves a note on the card instead of breaking the page.
- **One continuous state.** The deck is a single number (2.4 = between the 3rd and 4th photo) driven by a critically damped spring. Every card's position, rotation, bend and fade is a function of that number, so dragging, releasing, springing back and pulling a card back are all continuous.
- **Cards in WebGL.** Each card is a curved plane with its own shader: rounded corners, two faces, a bow while it moves, a glossy highlight and a holographic sheen on the picture.
- **Depth inside the pictures.** The shader shifts near parts of a picture against far ones as the card tilts. Photos share one soft dome-shaped depth map; the drawn "your photo" card still builds its own from painted layers.
- **3D Flow.** The pile flies to its place on the ring and melts into that place's cover card, while the other covers slip out, swoop past the camera and settle on a ring over a reflective floor.

## How the files are organised

The deck page is a core plus a list of parts. One idea is one part, in one file; `app.js` says which parts are in.

```
index.html     styles and page skeleton; loads app.js
app.js         the list of parts: one line each, comment a line out to switch that part off
core/          the animation itself
  util.js        small maths helpers, the spring
  data.js        places, their text, photos and colours (waits for photos.json and the fonts)
  faces.js       what is printed on a card (2D canvas)
  scene.js       renderer, camera, background, the card's shape and shader, the floor
  deck.js        the pile in hand, the ring and its order, Deck ↔ 3D Flow
  input.js       pointer, wheel, keys, buttons
  core.js        the frame loop, and the `app` object that parts plug into
parts/         one idea per file
  credit-line.js the "Photo: author / licence" line at the bottom left
  sparks.js      the burst of light when a photo is thrown out
  motes.js       the floating dust of light
  orbit.js       the orbit of light on the floor under the ring
  origin.js      where the walk starts from: Nara Park, or your real position within 5 km of it
  walk.js        minutes on foot to each place; puts the ring in that order, nearest first
  time-card.js   prints 「徒歩 約14分」 on each cover card (resting by default)
  arc.js         the rim of the wheel: a line of light under the ring, lit for as long as the walk is
  arc-time-fixed.js   the walk as one number at the foot of the cover in front, counting as the ring turns
  arc-time-follow.js  the other way (resting by default): each place's minutes ride round with the ring
  short-back.js  the back of a card in a few words
  lenticular.js  hold a card close and lean it: the front fades into another photo, the back into the long text
  goal.js        「終点」: where the day ends and by when, set with a card that rises from the floor of the ring
  goal-reminder.js  the room turns to dusk as free time runs out, and that card comes up by itself
  arrival.js     being there: the pile lights up and a few one-line cards appear (sample text, marked as such)
  your-photo.js  「あなたの一枚」: put your own photo in, share or save the card as a picture; nothing is uploaded
  README.md      how parts work and how to write one (in Chinese)
```

The core never imports a part, and parts never import each other or the rendering core. Parts use the `app` object and shared calculation modules. To try a combination without editing anything, add `?off=sparks,motes` or `?only=credit` to the address. A part that says `off: true` is listed but resting; `?on=its-name` wakes it.

`holo.html`, `seal.html` and `demo.html` are still single self-contained files.

## Photos and credits

All photos are from Wikimedia Commons (CC BY, CC BY-SA or CC0), cropped to fit the cards. The author and licence of each photo are printed on its card and shown at the bottom left of the page (a link to the photo's Commons page). The full list, with source and licence links, is in `photos/photos.json`; the page reads its credits from that file.

`demo.html` holds two kinetic-type experiments: karaoke-filled words on 3D planes, and letters riding a 3D orbit.

## More pages

- **[holo.html](https://sinastoler.github.io/nara-cards/holo.html): holo card maker.** Upload a character, line art and a background (or use the built-in deer) and get a holographic flash card with emboss, angle-based rainbow foil, glitter, glowing line art and layer parallax. White backgrounds are keyed out and line art can be generated automatically. Tilt with the mouse or gyroscope, drag to flip, save as PNG.
- **[seal.html](https://sinastoler.github.io/nara-cards/seal.html): sealed card.** A lacquered card with a real 3D chamber behind its arched window. A key sits inside, bound by metal chains. Tap the card (or press Space) to break the seal: the chains shatter link by link and the key rises out in front of a magic circle. Tap again to seal it back. Drag to turn the card over.

## Run locally

The pages load three.js and fonts from CDNs, so serve the folder over HTTP (opening the file directly will not work):

```sh
python -m http.server 8000
```

Then open http://localhost:8000/.

## 寄り道の天候・明るさ

奈良公園の固定座標を使い、Open-Meteo の時間別予報を15分ごとに取得します。利用者の位置情報は天気サービスへ送信しません。予報は到着予定時刻に合わせて候補の順位と注意表示に使います。雷雨予報時は屋外・屋外移動を伴う候補をおすすめ一覧から外します。

日の出・日没・薄明は奈良公園の座標から概算します。街灯や現地の照度、警報は取得しません。予報を取得できない場合も時刻と明るさの目安を表示します。

天気データは [Open-Meteo](https://open-meteo.com/) 提供、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) です。公開用途に応じて [API の利用条件](https://open-meteo.com/en/features#terms) を確認してください。

判定のテストは `node --test tests/*.test.js` で実行できます。

## 寄り道の地図

「地図で見る」を開くと、出発地点、寄り道先、設定済みの目的地と徒歩経路を表示します。経路取得中や失敗時は位置関係を示す点線を表示します。

地図表示には [Leaflet](https://leafletjs.com/) 1.9.4 と [OpenStreetMap](https://www.openstreetmap.org/copyright) の地図背景を使用します。地図背景は表示時に取得します。Google の徒歩経路リンクを開くと、選択した地点の座標が Google に送信されます。

地図を開くと [FOSSGIS](https://routing.openstreetmap.de/about.html) の徒歩経路サービスに地点の座標が送信されます。現在地を使う場合は、送信を許可した画面内で自動取得します。サービス側ではリクエストを記録します。道路に沿う線と区間ごとの時間・距離を表示します。目的地を設定済みで道路までの距離が各地点80m以内の場合、取得した候補の時間判定にも反映します。道路までの接続時間は含みません。未取得の候補は概算です。
