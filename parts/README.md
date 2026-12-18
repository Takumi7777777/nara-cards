# parts：一个想法一个文件

这件作品分成两半：

- `core/` 是动画本体：牌堆、翻面、长按凑近、3D Flow 的圈、每一帧怎么画。平时不用动它。
- `parts/` 是一个个“想法”。每个想法一个文件，叫一个**组件**。组件只能往核心上“插”，不能改核心。

最后由 `app.js` 决定用哪些组件：一行一个，想拼什么就留什么。

```
nara-cards/
  index.html   样式和页面骨架，最后一行载入 app.js
  app.js       组件清单（你平时只改这个）
  core/        动画本体
  parts/       一个想法一个文件  ← 你在这里
```

## 怎么开关一个组件

**长期关掉**：打开 `app.js`，在那一行前面加 `//`。

```js
app.use(credit);
// app.use(sparks);   ← 光点关掉了
app.use(motes);
```

**临时试一下**（不改任何文件）：在网址后面加参数。

| 网址 | 效果 |
|---|---|
| `?off=sparks` | 关掉光点，其它照常 |
| `?off=sparks,motes` | 关掉两个 |
| `?only=credit` | 只开署名那一行，其它组件全关 |
| `?on=名字` | 打开一个“默认关着”的组件（见下面），其它照常。可以写几个：`?on=a,b` |

`?off=` 里写的是组件的 `name`（见下表），不是文件名。

**默认关着的组件**：组件在自己那一行写上 `off: true`（`export default { name: 'hello', off: true, needs: [], setup }`），就表示“列在 `app.js` 里，但平时不开”，只有网址里点名才开：`?on=hello`，或者 `?only=` 里写到它。`?off=` 永远优先：`?on=hello&off=hello` 是关。两个组件是“二选一”的时候用它：两个都留在 `app.js` 里，一个默认开、一个默认关，换着看只改网址（`?on=乙&off=甲`）。想把默认关的那个改成长期开着，删掉它的 `off: true` 就行。没有写 `off: true` 的组件完全不受影响。

## 现在有哪些组件

| name | 文件 | 是什么 |
|---|---|---|
| `credit` | `credit-line.js` | 左下角那行「Photo: 作者 / 授权」，点了打开维基共享资源。卡片上印的署名不归它管（那是授权要求，在核心里，关不掉）。牌堆里它跟的是最上面那张照片；`lenticular` 把牌偏到另一张照片时（`app.data.lenticular.showing`），它跟着换成那张照片的作者和授权，没有 `lenticular` 时和原来一样。 |
| `short-back` | `short-back.js` | 卡片背面只留几个字：地名、一句话、時間 / 料金 / 滞在 三个事实的最短写法、一行极短的「2026-11時点・公式情報を要確認」。两种版式印的事实完全一样：`?back=1`（默认，三个数字很大，像时刻表）和 `?back=2`（一句话竖排当主角，事实缩成底下一行）；想换默认就改文件顶上的 `VARIANT`。`?off=short-back` 回到原来的长背面（长说明的数据一个字没删，在 `core/data.js`）。事实改文件顶上的 `SHORT` 表（出处 `nara-echo/src/backend/seed.ts`，每项旁边注着原文）；随季节变的时间写在 `alt`（例：志賀直哉旧居的「12〜2月 16:30」），它紧跟在大字下面、和大字同样粗，不按当天日期自动切换；表里没有的新地点自动用长背面。用的是核心的 `app.back`（第 6b 节）。署名不在背面，在正面和左下角。控制台里 `__cards.shortBack`（版式、每张背面印了哪几行、有没有哪行放不下）。 |
| `sparks` | `sparks.js` | 翻走（或拉回）一张照片时撒出的那阵光点。 |
| `motes` | `motes.js` | 背景里飘的光尘，进 Flow 后绕着圈转。 |
| `orbit` | `orbit.js` | Flow 地面上的一条光环（原来里面还有一条更淡的，2026-12-04 按作者的意思删掉了）。想在圈底下加别的东西（比如弧光），照着它抄最快。 |
| `origin` | `origin.js` | 出发点。一打开是奈良公園；访客第一次动手之后才问定位，拿到了且离奈良公園 5 km 以内就换成真实位置，拒绝、超时、不支持、太远都悄悄留在奈良公園。网址 `?lat=..&lng=..` 手动指定出发点（这时不问定位），`?geo=off` 完全不问。**提供给别的组件**：`app.data.origin`（`{ lat, lng, here, label, accuracy }`，label 是「奈良公園から」或「現在地から」；accuracy 是设备自己报的误差（米），奈良公園和 `?lat=&lng=` 时是 0；每次变化换一个新对象，所以用的时候现读）和事件 `origin`（内容就是这个对象）。控制台里 `__cards.origin`。 |
| `walk` | `walk.js` | 需要 `origin`。按出发点算每个地点走过去几分钟（直线距离 × 1.3 ÷ 每分钟 80 m），把圈按分钟从近到远排，「あなたの一枚」永远最后；页面一打开手里是最近的地点。出发点变了就重算、重排。**提供给别的组件**：四个地点各自的 `地点.data.walkMinutes`（「あなたの一枚」没有）和事件 `walk`（内容 `{ minutes: { 地点id: 分钟 } }`）。控制台里 `__cards.walk`。 |
| `arrival` | `arrival.js` | 需要 `origin`。到了现场才解锁：真实位置进了某个地点的半径，牌堆脚下涨起一团光盖住牌，光退下去时手里是那个地点的一叠，封面后面多出 2～3 张深色的牌，每张只有一句话和「サンプル旅人F」这样的名字（`nara-echo/src/backend/seed.ts` 的样例留言，逐字照抄；没有服务器，所以没有真的“别人”：名字开头的「サンプル」印成一块深底浅字的印记，是照片下面那片纸上最显眼的东西，截图里也认得出）。没到的人牌堆里什么都没有，只有 Flow 封面上「9 PHOTOS」正上方几个空心小圆点（到过之后变实心；位置在照片和「9 PHOTOS」之间靠左，和 `time-card` 同开也不会撞）。访客手上正忙的时候光不会起、牌也不会被换：正拖着、凑近着、翻到背面在读（`app.state.flipped`）、或者刚翻过一张照片牌堆还没停稳，都等到停手 0.9 秒之后。到的时候手里是别的地点：访客一直在牌堆里就把手里那叠换掉；进过 Flow 就不换，改成圈上那张封面脚下一小团呼吸的地面光，点开它再演。只有真实定位解锁的才记进 localStorage（`nara-cards.arrival`），以后不再演。文件顶上的常量：`RADIUS_M`（每个地点的半径，米）、`RADIUS_SCALE`（“距離感”只改这一个数，2 = 两倍宽松）、`ACC_MAX`（定位误差最多补 50 m）、`AT`（插在第几张照片前）、`HINT`（封面小圆点要不要）、`TAKE_OVER`（要不要替换手里那叠）。网址：`?lat=..&lng=..` 假装站在那里（不记住）；`?arrived=地点id` 不看位置直接演（每次打开都重演，不记住）；`?arrived=none` 永远不到、也不读已经记住的。**提供给别的组件**：`app.data.arrival.has(地点id)`（到过没有）和事件 `arrival`（内容 `{ id }`，解锁的那一刻）。控制台里 `__cards.arrival`（半径、此刻离四个地点多少米、已解锁的、正在等的、光演到第几秒）。用到核心的 `app.pile`（第 10 节）。 |
| `time-card` | `time-card.js` | 需要 `walk`。**默认关着**（`off: true`，2026-12-06 起；打开：`?on=time-card`）。把「徒歩 約14分」印在每张地点封面牌上（照片下面那行两个小标签的中间），上面一行很小的字是出发点。「あなたの一枚」不印。控制台里 `__cards.timeCard` 能看到每张封面上现在印着什么。 |
| `arc` | `arc.js` | 需要 `walk`。弧光：圈底下地面上的一条细光线，就是转轮的轮缘，和 `orbit` 那条光环压在同一个圆上（看起来是那条光环被点亮了一段）。每张封面脚下有一颗光点，跟着圈一起转（用的是 `app.ring.angle`，所以摇摆、换顺序时的滑动都跟得上）；以正面那张牌脚下为中心、向左右两边各亮出一段，长度跟着正面地点的步行分钟走，最长能亮满整圈（60 分 = 整圈，再长也只到这儿）。不是成正比，而是一条稍缓的指数曲线：近的地点短、彼此好分辨，远的地点一下子绕出去很远（每边大约 14 分 13°、18 分 18°、36 分 56°、49 分 108°）。弯得多急由 `arc.js` 顶上的 `CURVE` 一个数决定，转到更远的地点就长出去，转回来就缩，到「あなたの一枚」收回去。不转时稍暗，转起来变亮，停下后慢慢暗回去。Deck 模式下不出现。它自己不显示数字。**提供给别的组件**：`app.data.arc`（`minutes` 亮段现在的长度换成分钟、`show` 正面是不是一个地点（0 到 1）、`glow` 转动的亮度（0 到 1）、`front()` 正前方此刻的角度、`at(角度, 向量, 偏移)` 光线上的一个点）。控制台里 `__cards.arc`（长度、亮度、每颗光点的角度）。 |
| `arc-time-fixed` | `arc-time-fixed.js` | 需要 `arc`。时间固定在一处：只显示一个数「徒歩 約14分」，在正面那张牌脚下、亮段开始的地方，下面一行很轻的小字是出发点。转动时这个数跟着亮段的长度数上去或数下来（就是 `app.data.arc.minutes` 四舍五入），停稳后是那个地点算出来的分钟；转到「あなたの一枚」淡出。竖屏时在光线下面居中；横屏时圈的正前方贴着屏幕底边，没有地方，就挪到正面牌右边、靠着光线。只有字，没有底框。控制台里 `__cards.arcTimeFixed`。 |
| `arc-time-follow` | `arc-time-follow.js` | 需要 `arc`。**默认关着**（`off: true`），和 `arc-time-fixed` 二选一。时间跟着光点走：每颗光点旁边带着自己那个地点的分钟（「14分」，小而淡），跟着轮子一起转；转到正前方的那一个变大变亮，写全「徒歩 約14分」，下面带出发点小字；离开正前方退回小而淡，转到背面淡出。这里的数任何时候都是地点自己的分钟，不数上数下。横屏时到了正前方的那个数会滑到正面牌右边（理由同上）。打开它：`?on=arc-time-follow&off=arc-time-fixed`。控制台里 `__cards.arcTimeFollow`。 |
| `your-photo` | `your-photo.js` | 「あなたの一枚」这张牌变成能存、能发的卡，入口就是牌自己，没有按钮。拿在手里时：点镜头窗（上面那块画）→ 系统自带的选照片界面；选好后照片进到镜头窗里，横线下面印上最近拿过的那个地点的名字；再点照片 → 整张牌做成一张 1080 × 1350 的 PNG（带作品名和网址），能分享文件的设备弹出分享，不能的直接下载 `nara-card.png`。清空：按住牌往左拖出去（约 200 px）**停住半秒**，照片变淡（透出底下的镜头）之后松手 → 回到空镜头；照片还没变淡就松手、或者变淡后又拖回来再松手，都不清空，所以平常的快速左划不会误删。点纸面（镜头窗以外）照旧翻面，长按照旧凑近。照片只在这台设备的内存里，不上传、不存 localStorage，刷新就没了；左下角那行「写真は送信されません」就是说这个。电脑上 Enter = 点镜头窗。`?photo=demo`：不开选择器，放进一张写着 SAMPLE 的样例图，存和发也只是记一笔不真的做。控制台里 `__cards.yourPhoto`（`has place how card bytes last line armed spots`，还有测试用的 `demo(宽, 高)`、`save()`、`clear()`）。用到核心的 `tap` 事件、`kit.art`、`kit.depth`。不给别的组件提供东西。 |
| `goal` | `goal.js` | 需要 `walk`。終点の一枚：终点和“几点前到”，用一张牌来设，不用表单。**平时画面里没有这张牌**，3D Flow 的地面上只有一个记号，用的是弧光那套东西：轮缘那圈细光上、正面牌脚下偏左一点有一颗光点（夹角和横屏时「徒歩 約14分」在右边用的那个一样，所以横屏时两边对称），底下一两行小字，写法和「徒歩 約14分 / 奈良公園から」一样。没设终点：一个空心的细光圈和很淡的「終点」两个字；设了终点：光圈填成一颗暖色的光点，底下是终点的名字；还设了时间：名字上面多一行「あと 90分」（到截止时刻还有几分钟，和牌背面印的是同一个数）。记号跟着圈轻轻摇摆（和「徒歩 約14分」保持距离不变），但不跟着转：各封面自己的光点会从它上面经过。点这个记号（或按 `G`），牌从记号里长出来、在地上立起、升到手里，地上留下那个空心圈；它和别的牌堆一样：正面左右翻 = 换终点（なし / JR奈良駅 / 近鉄奈良駅 / 東大寺（大仏殿）/ 春日大社 / 近鉄新大宮駅 / 出発地に戻る），点一下（`Space`）翻面，背面左右翻 = 换时间（第一张是「時刻なし」，没设过时间时它在最上面：只选终点、不翻到某个时刻就放回 = 只有终点、没有时间，这时封面不变暗、房间不变色、牌不会自己飞来）；点牌以外的地方（`Enter` / `Esc` / `G`，或切换 Deck / 3D Flow）牌落回地面、收进记号（地上荡开一圈细光，光点重新亮起），这时才生效并存在本机（`localStorage` 的 `naracards.goal.v1`）。停在「なし」放回 = 清除。不设终点是默认，这时除了地上那个空心圈和「終点」两个字，别的都和没有这个组件时一样；牌堆模式完全不变。触摸范围是光点连同底下的小字，不小于 44 像素；手指按在记号上往旁边拖，算转圈，原样交还给核心，所以记号不挡转圈。设了之后，来不及去的地点（走过去 + 停留 + 再走到终点 > 剩余时间）封面上的照片褪色变暗，地名和署名那条纸边不动；暗的牌照样能点开。只算时间，不看开放时间。终点坐标抄自 `surprise-card/src/lib/destinations.ts`，停留分钟抄自 `nara-echo/src/backend/seed.ts`。**网址参数**（带任何一个就换成测试时钟，不读不写本机，牌背面印「テスト時刻」）：`?goal=jr-nara\|kintetsu-nara\|todaiji\|kasuga\|shin-omiya\|origin` 加 `&left=分钟`（不写是 90；`left=none` = 只有终点没有时间）；`?goal=off` 不设也不读本机存的；`?now=15:00` 指定现在几点；`?rate=60` 一秒当一分钟（`__cards.advance(1)` = 过一分钟）；`?hand` / `?hand=back` 一打开牌就在手里（截图用）。**提供给别的组件**：`app.data.goal`（只读：`on id label at left back slack phase late(地点id) inHand preview pos size show`，其中 `pos size show` 说的是“终点现在在哪”：牌在外面时是牌，牌收在地上时是那个记号；可写的只有 `sink`，0 = 太阳还高（光点是淡金色）、1 = 快落了（橙色、大一点）；方法 `call()` 请牌从记号里升到手里）、事件 `goal`（终点、时间、phase 或哪些地点来不及有变化时发，内容就是 `app.data.goal`）、四个地点各自的 `地点.data.goalNeed`（分钟）。`at` 是 `null` = 只有终点没有时间；`preview` 在牌上是「なし」或「時刻なし」时是 `Infinity`。`phase` 是 `none`（没设终点，或设了终点没设时间）/ `ok` / `last`（只够走到终点了）/ `over`（已经过了）。控制台里 `__cards.goal`（其中 `mark` 是地上的记号：光点在屏幕上的位置、底下写着什么、`fill` 光点满不满、`hit: [x, y, 宽, 高]` 触摸范围）。`arc` 开着时它读 `app.data.arc`（正前方在哪、转动时轮缘有多亮）；`?off=arc` 时自己算，照样能用，只是地上没有那条细光。这张牌是组件自己画的平面牌，不是核心的牌：没有弯曲、光泽和地面倒影。 |
| `goal-reminder` | `goal-reminder.js` | 需要 `goal`。时间不多了的提醒，用房间说，不用字。自由时间（剩余时间 − 走到终点的时间）进入最后 60 分钟，背景从地点的颜色慢慢变成黄昏（地平线橙、往上玫瑰、靛蓝），地平线上一条余晖越来越亮，地上终点的那颗光点像太阳一样跟着落：从淡金色变成橙色、大一点、四周一小团暖光；牌、照片、弧光、光尘的颜色不动。自由时间用完的那一刻，終点牌自己从那颗光点里升起来、到手里，背后有一团暖光在呼吸；同一个设定（终点 + 截止时刻）只叫一次，手指正在拖或长按凑近时不叫。牌在手里换时间时，房间颜色当场跟着变。文件顶上两个可以调的数：`DUSK_MIN = 60`（最后多少分钟开始变色）、`STRENGTH = 0.45`（最浓时地平线上盖住多少原来的颜色；想比较就在网址里写 `?dusk=0.3` / `?dusk=0.6`，最早一版是 0.85，太重）、`ZENITH = 0.4`（屏幕顶上只剩其中多少，所以头顶仍是地点自己的颜色）。余晖那条亮带只在 3D Flow 的地面上有，牌堆模式没有。只有终点、没有时间时它什么都不做。它只读 `app.data.goal`、只写 `goal.sink`、只调 `goal.call()`。控制台里 `__cards.goalReminder`（`dusk sink called halo`）。十几秒看完整个日落：`?geo=off&flow=1&goal=jr-nara&left=97&rate=60`。 |
| `lenticular` | `lenticular.js` | 変わり絵カード：同一张牌，换个角度看到另一幅画面。**长按凑近**之后把牌往左或往右偏：背面从简述（`short-back` 画的那面）换成详细介绍（核心原来的长背面）；正面换成**同一个地点的另一张照片**（默认，`?front=photo`），或者**同一张照片的铅笔画**（`?front=sketch`）。两幅画面之间就是直接淡入淡出，没有条纹、没有反光（第一版的光栅条纹已经从这个组件里拿掉；核心还会画，见第 6c 节的 `stripes` / `sheen`）。摆正或松手就换回来；不按住时不管牌怎么晃都不换。换到哪一步只看偏了多少度，停在半路就是半路。**偏了多少是从牌凑近那一刻的样子算起的**（`FROM_PRESS`）：牌是跟着手指倾斜的，按在牌边上时牌本来就歪着，如果从正对算起，一凑近就已经是第二幅了；现在不管按在哪里，凑近先看到的都是第一幅，再偏一点才换。左右都能换，上下不换。**`?front=photo` 换成哪一张**：隔半叠的那张（N 张里的第 n 张 → 第 n + ⌈N/2⌉ 张，到头绕回来）。`photos.json` 里没有“这张拍的是什么”的字段（只有文件、标题、作者、授权、尺寸），没法按“外观配室内”来配；它有的是顺序，同一位作者同一次去拍的照片挨在一起，所以隔半叠的那张通常是别人拍的、和手里这张最不像，而且不是下一划就会看到的那张。**署名**：换过去的是那张照片**自己的整张正面**（核心的 `app.second.front` 画的：照片、它在这一叠里的编号、它自己的「Photo: 作者 / 授权」），所以偏到底时卡面上印的是那张照片的作者和授权；左下角那行也跟着换（这个组件把“现在看到的是哪张照片”放在 `app.data.lenticular.showing`，`credit` 组件读它）。偏到一半时两张照片的署名叠在一起，过了一半左下角那行就换成第二张的。**`?front=sketch`**：还是同一张照片，所以署名不变，只重画照片画窗里面，纸边不动。画法：照片除以它自己模糊之后的样子（“颜色减淡”），只有比周围暗的地方留下来，那就是线；再按“这张照片里最暗的 12% / 30% / 52%”铺三层、两层、一层方向不同的排线（排线是用 canvas 一笔一笔画出来的，长短轻重都不一样），比 `SHADE_TOP` 亮的地方永远留白；四边往纸里淡出。全部用 canvas 当场算，不用 `ctx.filter`，不加图片、不联网。**没有第二张正面的**：只有一张照片的地点、组件加进来的牌（`arrival` 的一句话牌）、「あなたの一枚」；它们的背面照样换。背面本来就是长版时（`?off=short-back`，或 `short-back` 不认识的地点）背面不换。**不卡动画的办法**：只给最上面那张和左右相邻的照片准备第二幅（最多 3 张，翻走就 `dispose()`）；活儿切成小步，每帧最多干 `BUDGET` 毫秒；永远先做最上面那张（正在做相邻那张时翻了牌，就放下去做新的最上面那张）；牌堆正在滑动时不做；按住最上面那张时不做相邻的。文件顶上的常量：`START_DEG` / `END_DEG`（偏 5° 开始换、13° 换完）、`FROM_PRESS`（改成 false = 从正对算起）、`SWEEP`、`HOLD`、`FRONT`（网址没写时用哪种）、`KEEP`、`BUDGET`；铅笔画的：`PAPER`、`LEAD`（铅的颜色）、`BLUR`（线的粗细）、`FLOOR`（暗处不乱涂）、`LINE`（线从多暗开始、多暗算满）、`SHADE`（三层排线各盖多少）、`SHADE_TOP`、`HATCH`（三层排线的方向、间距、深浅）、`MARGIN`。用的是核心的 `app.second`（第 6c 节）和 `app.back.custom` / `app.back.plain`（第 6b 节）。**提供给别的组件**：`app.data.lenticular.showing`（最上面那张牌上现在看到的不是它自己那张照片时，是那张照片；否则 `null`）、事件 `lenticular`（它变了的时候发）。`?off=lenticular` 和没有它时一模一样。控制台里 `__cards.lenticular`。 |

`credit` `sparks` `motes` `orbit` 这四个是从原来的单文件里搬出来的。

`origin` → `walk` → `time-card` 是一串，后一个用前一个提供的东西（怎么提供见第 9 节）。关掉前面的，后面的自动不生效：`?off=origin` 就和没有这三个时一模一样。`time-card` 默认关着，所以平时封面上不印时间，只有弧光旁边那一个数；`?on=time-card` 才印。

`arc` 也接在 `walk` 后面。`?off=arc` 就和没有弧光时一模一样；`?off=orbit` 是只剩弧光（一段光和五颗光点，没有整圈的光环）。`arc-time-fixed` 和 `arc-time-follow` 是弧光上显示数字的两种做法，只用其中一个：想把跟随版换成默认，在 `arc-time-follow.js` 里删掉 `off: true`，再在 `app.js` 里把 `arc-time-fixed` 那一行注释掉。如果再打开 `time-card`，同一个数会出现两处，所以它默认关着。

`walk` → `goal` → `goal-reminder` 是一串。`?off=goal` 两个都没有，和没有它们时一模一样；`?off=goal-reminder` 是照样能设终点、封面照样变暗，只是地上的光点一直是淡金色、房间不变色、牌不会自己升起来；`?off=walk` 或 `?off=origin` 时两个都安静地不生效（控制台里各一行说明）。

## 一个组件长什么样

```js
// parts/hello.js
export default { name: 'hello', needs: [], setup };

function setup(app) {
  // 这里只会在页面打开时跑一次。往场景里加东西、挂事件，都写在这里。
  app.on('place', ({ place }) => console.log('手里换成了', place.name));
}
```

- `name`：给 `?off=` 用的名字，别和别的组件重名。
- `off`：可以不写。写 `off: true` 表示默认关着，网址里 `?on=名字` 才开（见上面“怎么开关一个组件”）。
- `needs`：它离不开的其它组件的 name。比如 `needs: ['walk']`。只要有一个没开，这个组件就安静地不生效，控制台里会有一行说明。没有依赖就写 `[]`。
- `setup(app)`：核心把 `app` 递给你。**组件和核心之间只通过这个 `app` 打交道。**

然后在 `app.js` 里加两行：

```js
import hello from './parts/hello.js';
app.use(hello);
```

### 三条规矩

1. 组件里**不要 `import` core 里的文件，也不要 import 别的组件**。要用 three.js 就用 `app.THREE`。这样删掉任何一个组件文件，别的都不会坏。
2. `app.state` 只能读。想让东西动，用 `app.open()`、`app.order.set()` 这类“请求”。
3. 组件里出错不会把动画弄停：出错的那个监听会被拔掉，控制台里有一行红字告诉你是哪个。

## app 上有什么

### 1. 事件：`app.on(名字, 函数)`

| 名字 | 什么时候 | 函数收到 |
|---|---|---|
| `tick` | 每一帧刚开始：时间和弹簧已经往前走了一步，牌还没摆 | `{ dt, state }`，dt 是这一帧的秒数 |
| `draw` | 每一帧的最后：牌都摆好了，颜色也算好了，马上要画 | `{ dt, state }` |
| `resize` | 窗口大小变了（核心已经处理完） | `{ width, height }` |
| `firstinput` | 访客第一次动手（松开手指、按键或滚轮），只发一次 | `{}` |
| `mode` | Deck ↔ Flow 切换了 | `{ inFlow }` |
| `place` | 手里那一叠换了地点 | `{ place }` |
| `front` | 圈正面的地点变了 | `{ place }` |
| `turn` | 一张照片被翻走（dir = 1）或拉回（dir = -1） | `{ dir, mesh, accent }` |
| `order` | 圈的顺序变了 | `{ order }`（地点 id 数组） |
| `tap` | 牌堆模式下点了最上面那张牌，核心马上要把它翻面之前 | `{ place, index, back, x, y, stop() }`，见下面 |

`mode`、`place`、`front` 在第一帧会各发一次，告诉你一开始是什么样。

上面这些是核心发的。组件也可以发自己的事件给别的组件听，见第 9 节。

`tick` 和 `draw` 怎么选：**大多数情况用 `draw`**（这时镜头、颜色、地面高度都是这一帧的新值）。只有自己要算运动的东西（比如光点的位置）才用 `tick`。

```js
// 要定位这类东西，等访客先动过手再问
app.on('firstinput', () => navigator.geolocation?.getCurrentPosition(gotIt, () => {}));
```

`tap` 收到的东西：

- `place`：手里的地点；`index`：点的是这一叠的第几张（从 0 数）；`back`：这张牌此刻是不是背面朝上。
- `x`、`y`：点在牌面上的哪里，单位和 `app.cover.draw` 的画布一样（900 × 1260，左上角是 0,0；背面朝上时也是按“你读这一面时的左上角”算）。手指没真的点到牌、只是离得够近也算点中时，这两个是 `null`。
- `stop()`：调了它，这一下就不翻面。没人听、没人调 `stop()` 时，和以前一模一样。

只有“点一下”会发这个事件：拖动、长按、键盘的 Space 都不发；Flow 里点封面也不发。

```js
// 点「あなたの一枚」的上半张时不翻面，做别的事；点下半张照旧翻面
app.on('tap', (t) => {
  if (t.place.kind !== 'next' || t.back || t.y == null || t.y > 630) return;
  t.stop();
  console.log('点在了', Math.round(t.x), Math.round(t.y));
});
```

### 2. 状态（只读）：`app.state`

| 名字 | 意思 |
|---|---|
| `time` | 开场到现在的秒数 |
| `flow` | 0 = 牌堆，1 = 圈，中间是过渡中的连续值 |
| `inFlow` | 现在是不是朝着 Flow 去（按了 F 之后立刻是 true） |
| `deck` | 牌堆的连续位置，2.4 = 第 3 张和第 4 张之间 |
| `index` / `count` | 最上面是第几张（从 0 数）/ 这一叠共几张 |
| `photo` | 最上面那张照片：`{ file, artist, license, commonsUrl, … }` |
| `place` | 手里的地点 |
| `front` | 圈正面的地点（圈没打开时是上次停的位置；一进 Flow 就等于手里的地点） |
| `ring` / `ringSpeed` | 圈转了多少（单位是“张”，1 = 转过一张封面）/ 每秒转几张 |
| `zoom` | 0 到 1，长按凑近的程度 |
| `flipped` | 最上面那张是不是翻着面（正在看背面，或者正在翻过去、翻回来的路上）。从点下去那一刻起是 true，完全翻回正面才变回 false |
| `dragging` | 手指是不是正按着拖 |
| `floorY` | 地面现在的高度（Deck 模式下地面会沉下去） |

```js
app.on('draw', ({ state }) => {
  glow.material.opacity = Math.min(1, Math.abs(state.ringSpeed)) * state.flow;   // 圈转得越快越亮
});
```

```js
// 访客正在读背面时别打扰：自己要弹出什么、换什么之前先看一眼
app.on('tick', ({ state }) => { if (state.flipped || state.dragging || state.zoom > 0.05) return; /* 这时才动手 */ });
```

### 3. 场景

| 名字 | 意思 |
|---|---|
| `app.THREE` | three.js 本身 |
| `app.scene` / `app.camera` / `app.renderer` | 场景、镜头、渲染器。往场景里加东西：`app.scene.add(mesh)` |
| `app.ring` | 圈的尺寸：`{ radius, z, floorY, count, step }`。圈心在 `(0, floorY, z)`；`step` 是相邻两张封面之间的角度（弧度）；`floorY` 是 Flow 完全打开时地面的高度 |
| `app.ring.angle(id)` | 那个地点的封面牌**此刻**在圈上的角度（弧度）：0 = 正对着你，正数 = 往右绕，负数 = 往左。圈的轻微摇摆、换顺序时封面滑去新位置的过程都算在里面，所以想把东西钉在某张封面脚下，用它就不会和牌错开。它脚下的点是 `(sin(角度) × radius, 地面高度, cos(角度) × radius + z)`。角度不会自己绕回来（转了几圈就是几个 2π），要比较远近时自己折回 −π 到 π。在 `draw` 里读才是这一帧的值 |
| `app.card` | 一张牌在场景里的宽高：`{ W, H }` |
| `app.accent` | 当前的强调色（跟着照片和地点变的那个颜色）。只读，要用就 `copy`。在 `draw` 里读才是这一帧的值。光尘用的是它的 0.8 倍 |
| `app.toScreen(点)` | 把场景里的一个点换成屏幕上的位置：`{ x, y, visible }`，单位是 CSS 像素 |
| `app.dom.labels` | 盖在画面上的一层空 `div`，放小标签用（它不挡手指；标签自己要 `position: absolute`） |
| `app.dom.corner` | 左下角那一栏（署名那一行就放在这里） |
| `app.math` | 核心自己用的几个小函数：`clamp lerp smooth ease damp mod TAU` |

```js
// 在圈底下放一个圆片，跟着地面升降、跟着强调色变
const { THREE } = app;
const disc = new THREE.Mesh(new THREE.CircleGeometry(app.ring.radius, 64), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
disc.rotation.x = -Math.PI / 2; disc.position.set(0, app.ring.floorY, app.ring.z); app.scene.add(disc);
app.on('draw', ({ state }) => { disc.position.y = state.floorY; disc.material.opacity = 0.2 * state.flow; disc.material.color.copy(app.accent); });
```

```js
// 把一个小标签钉在圈心上方
const tag = document.createElement('div'); tag.style.position = 'absolute'; tag.textContent = 'ここ'; app.dom.labels.append(tag);
const p = new app.THREE.Vector3(0, 1, app.ring.z), s = {};
app.on('draw', () => { app.toScreen(p, s); tag.style.transform = `translate(${s.x}px, ${s.y}px)`; tag.style.opacity = s.visible ? 1 : 0; });
```

### 4. 地点

- `app.places`：全部地点的列表（4 个地点 + 最后的「あなたの一枚」，它的 `id` 是 `'next'`、`kind` 是 `'next'`）。每个地点有 `id name nameEn copy desc rows photos`。
- `app.place(id)`：按 id 拿一个地点。
- `地点.data`：一个空抽屉，**组件自己的数据放这里**，起个不容易撞的名字。

```js
app.place('futaiji').data.walkMinutes = 14;
```

- `app.creditText(photo)`：照片的署名文字（「Photo: 作者 / 授权」），和卡片上印的一样。

### 5. 圈的顺序：`app.order`

- `app.order.get()`：现在的顺序，地点 id 的数组（往右转圈时依次遇到的顺序）。
- `app.order.set([...id])`：换一个顺序。没写到的地点按原来的先后排在后面，所以只写想提前的那几个也行。「あなたの一枚」（`'next'`）放哪儿由你定。

换顺序时不会跳：正面那张留在正面，其它封面从现在的位置滑到新位置；手里那一叠不会被换掉。右上角的 `03 / 05`、卡片背面的编号、侧边的英文编号会跟着新位置改。

```js
// 按步行分钟从近到远排，「あなたの一枚」留在最后
const near = app.places.filter((p) => p.kind === 'place').sort((a, b) => a.data.walkMinutes - b.data.walkMinutes);
app.order.set(near.map((p) => p.id));
```

在控制台里也能试：`__cards.setOrder(['futaiji', 'next'])`，`__cards.order` 看现在的顺序。

### 6. 在封面牌上加画：`app.cover`

- `app.cover.draw(函数)`：每次画封面时，核心画完之后会叫你的函数：`函数(ctx, 地点, kit)`。`ctx` 是普通的 2D canvas，整张牌面是 900 × 1260；`kit` 里有 `W H PAPER INK`（牌面宽高、纸色、墨色）和核心自己排字用的 `mono plain fit wrap`，还有下面说的 `art` 和 `depth`。
- `kit.art`：这张牌的“画窗”在哪里，`{ x, y, w, h }`。地点封面是放照片的那一块（36, 36, 828 × 940），「あなたの一枚」是画着镜头的那一块（36, 36, 828 × 740）。牌倾斜时画窗里的东西会跟着错开一点（景深），画窗外面的纸面不会。
- `kit.depth`：只有「あなたの一枚」有，别的牌是 `null`。它是这张牌自己那张“景深图”的 2D 画布（也是 900 × 1260）：越白 = 越靠近你，越黑 = 越远，`#808080` = 不动。在画窗里画了自己的东西，就在这张图的同一块地方涂上想要的深浅，不然你画的东西会被底下那幅画的轮廓切开、各动各的。地点封面共用一张景深图（中间鼓、四边平），不能改，所以给 `null`。
- `app.cover.repaint()`：数据变了，请求把所有封面重画一遍。一帧画一张，不会卡动画。
- `app.loadText(文字)`：牌面上要印**新的日文字**时先调它，等字体里这几个字到了再画（日文字体是按字分批下载的，不先要的话会印成别的字体）。

```js
app.cover.draw((c, place, kit) => {
  if (place.kind !== 'place') return;                       // 「あなたの一枚」不印
  c.fillStyle = kit.INK; c.font = '700 44px "Noto Sans JP"';
  c.fillText(`徒歩 約${place.data.walkMinutes}分`, 56, 1010);
});
app.loadText('徒歩約分0123456789').then(() => app.cover.repaint());
```

```js
// 在「あなたの一枚」的画窗里涂一块颜色，并且把那一块设成平的（牌倾斜时它不动、不被镜头的轮廓切开）
app.cover.draw((c, place, kit) => {
  if (!kit.depth) return;
  const { x, y, w, h } = kit.art;
  c.fillStyle = '#c33'; c.fillRect(x, y, w, h / 2);
  kit.depth.fillStyle = '#808080'; kit.depth.fillRect(x, y, w, h / 2);
});
```

注意：「あなたの一枚」的封面和拿在手里的那一张是同一张图，在它上面加画，手里那张也会有。

### 6b. 在卡片背面画：`app.back`

翻面看到的那一面（地点介绍）本来由核心画。组件可以把它整面接过去，或者不接、让核心照旧画。

- `app.back.draw(函数)`：每次画某个地点的背面时，核心**先**叫你的函数：`函数(ctx, 地点, kit)`。函数返回 `true` 表示“这一面我画完了”，核心就不再画；不返回 `true`（比如字体还没到、这个地点你不认识），核心照旧画原来的长背面。所以只画了一半就 `return` 也没关系，核心会整面重画。
- `app.back.repaint()`：数据变了，请求把所有背面重画一遍。一帧画一张，不会卡动画。
- `kit` 比封面那个多四项：`grain bg fg ac`（纸纹、这张背面的底色、字色、强调色）。地点是深墨底、纸色字、强调色跟着照片；「あなたの一枚」是它自己的那套紫色。
- 要印新的日文字，一样先 `app.loadText(文字)`。
- 函数里出错不会把动画弄停：出错的那个会被拔掉，核心接着画原来的背面，控制台里有一行红字。
- `app.back.custom(地点id)`：这个地点的背面，最近一次是不是组件画的（`true`）。`false` = 现在印着的就是核心自己的长背面。
- `app.back.plain(ctx, 地点)`：把**核心自己的长背面**画到你带来的一张 900 × 1260 的 canvas 上，不问任何组件。画法和核心平时用的是同一个函数，所以两边不会走样。想在别处用“原来的长背面”（比如当第二幅画面，见第 6c 节）就用它，不要自己抄一份画法。

注意：**一个地点只有一张背面**，那一叠照片共用。所以别在背面印某一张照片才有的东西（比如署名：署名印在正面和左下角）。「あなたの一枚」的封面牌和手里那张也共用一张背面。

```js
// 把背面画成只有地名一行
app.back.draw((c, place, kit) => {
  c.fillStyle = kit.bg; c.fillRect(0, 0, kit.W, kit.H);
  c.fillStyle = kit.fg; c.font = '900 80px "Noto Serif JP"'; c.fillText(place.name, 64, 200);
  return true;
});
```

### 6c. 一个牌面上的第二幅画面：`app.second`

手里这一叠的每张牌，正面和背面都可以各带一张“第二幅画面”。把牌**往左或往右偏**，第二幅就换上来；摆正就换回去。换到哪一步只由“牌相对镜头偏了多少度”决定，和时间无关：停在半路就是半路。上下偏不换。核心只管“怎么换”，第二幅画的是什么由组件定。

- `app.second.texture(canvas)`：把你画好的一张 canvas（整张牌面 900 × 1260）做成贴图，当场送进显卡。**这张贴图归你**：不用了就调它的 `dispose()`。送进显卡之后那张 canvas 可以接着画下一张。
- `app.second.show(第几张, 'front' 或 'back', 贴图)`：把它放到手里这一叠第几张牌（从 0 数，就是 `app.state.index` 那个数）的那一面上。贴图写 `null` = 拿掉。**贴图透明的地方露出原来的画面**，所以只想换一块（比如只换照片、不动下面印着署名的纸边）就只画那一块。
- `app.second.shown(第几张, 面)`：那一面现在带着哪张贴图（没有是 `null`）。
- 每次发牌（换地点、`app.open(id, 第几张)`），核心会把所有牌上的第二幅都拿掉，但不替你 `dispose()`。所以最省事的写法是每一帧看一眼：`shown` 不是我想要的那张，就 `show` 一次。
- `app.second.rule({ ... })`：换面的规则，所有牌共用一条，七个数想改哪个写哪个：
  - `amount`：0 到 1 的总开关。**默认是 0 = 永远不换**（这时画面和没有第二幅时逐像素一样）。想“只有长按凑近时才换”，就每一帧把它设成跟着 `app.state.zoom` 走的数。
  - `from`、`to`：从零点起偏到多少度开始换、多少度换完（默认 6 和 14）。
  - `center`：零点，也就是“算作没偏”的那个偏角（度，带正负号，和 `lean()` 读出来的是同一个数）。默认 0 = 正对着看算没偏。想“从按下去那一刻的样子算起”，就在牌凑近的那一刻把它设成当时的 `lean()`。
  - `stripes`：牌面上有多少条竖条纹。大于 0 时像光栅卡：每一条从偏过去的那一侧开始被第二幅填满，半路上两幅画的细条交错；0 = 整面直接淡入淡出。
  - `sweep`：0 = 整张牌同时换；1 = 每一点按自己的视线算（近的一边先换，变化从一边扫到另一边）。默认 0.3。
  - `sheen`：每条条纹上那道细反光有多亮（只在有条纹、`amount` 大于 0 时有）。默认 0。
- `app.second.lean(第几张)`：那张牌现在相对镜头往左右偏了多少度（带正负号，0 = 正对）。着色器换面用的就是这个角度。
- `app.second.window`：照片牌上照片那块画窗 `{ x, y, w, h, r }`（r 是圆角）。
- `app.second.fit(ctx, 图片, 照片)`：把一张图片按核心同样的裁切画进画窗（`ctx` 的坐标是整张牌面）。第二幅是“同一张照片的另一种样子”时用它，两幅才对得齐。
- `app.second.front(ctx, 地点, 照片, 图片)`：把**那张照片自己的整张正面**画到你带来的一张 900 × 1260 的 canvas 上：照片、纸边上的「05 / 09」、地名、还有那张照片自己的「Photo: 作者 / 授权」，和它在牌堆里轮到最上面时印的一模一样（同一个画法函数，不会走样）。第二幅是“另一张照片”时用它：换过去之后卡面上印的署名就是那张照片的，不会张冠李戴。`图片`是你自己先加载好的那张照片（`new Image()`，`src` 写 `照片.file`）；照片不是这个地点的就返回 `false`、什么都不画。没有组件调它时，什么都不变。

```js
// 长按凑近并往旁边偏时，背面换成核心原来的长背面
const c = document.createElement('canvas'); c.width = 900; c.height = 1260;
let tex = null, id = '';
app.second.rule({ from: 5, to: 13 });                    // 直接淡入淡出；想要光栅卡那样的竖条纹，再写上 stripes: 64, sheen: 0.07
app.on('draw', ({ state }) => {
  app.second.rule({ amount: state.inFlow ? 0 : Math.min(1, state.zoom) });
  if (id !== state.place.id) {                              // 换了地点：旧的扔掉，画一张新的
    if (tex) tex.dispose();
    id = state.place.id; app.back.plain(c.getContext('2d'), state.place); tex = app.second.texture(c);
  }
  if (app.second.shown(state.index, 'back') !== tex) app.second.show(state.index, 'back', tex);
});
```

一张牌面 900 × 1260 的贴图大约占 6 MB 显存，所以只给用得着的牌准备（最上面那张、顶多加上相邻的），别给一整叠都做。`parts/lenticular.js` 是完整的例子。

### 7. 手里拿哪一叠

- `app.startWith(id)`：在 `setup` 里调，决定页面一打开先拿哪个地点。没人调就是第一个地点（和原来一样）。网址里写了 `?p=` 的话以网址为准。
- `app.open(id)`：页面跑起来之后，把那个地点的一叠拿到手里并回到牌堆，等于在 Flow 里点了它的封面。
- `app.open(id, 第几张)`：第二个参数可以不写。写了的话，就算手里已经是这个地点，也会把这一叠重新发一遍，并让第几张（从 0 数，0 = 封面）在最上面。往一叠里加了牌之后想马上看到，就用它（见第 10 节）。

### 8. 网址参数和调试

- `app.params`：网址参数。`app.params.get('lat')`、`app.params.has('demo')`。
- `app.debug(名字, 函数)`：给 `window.__cards` 加一个只读项，方便在控制台里看、也方便自动检查。

```js
app.debug('walk', () => app.places.map((p) => p.data.walkMinutes));   // 控制台里打 __cards.walk
```

`__cards` 里本来就有的：`advance(秒)`（把动画往前推几秒）、`time deck target mode zoom flips flow place front count loaded photo textures`，新加了 `order`、`setOrder([...])`、`parts`（现在开着哪些组件）。原来的网址参数 `?t= ?p= ?i= ?flip ?flow=` 都还在。

### 9. 组件之间传话：`app.data` 和 `app.emit`

组件之间不能互相 import，但一个组件算出来的东西（比如“现在几点”）别的组件可能要用。办法是两样，都经过 `app`：

- `app.data`：一个空抽屉（和 `地点.data` 一样，只是不属于哪一个地点）。**提供数据的组件把东西放进去，别的组件来读。** 名字用自己的组件名，免得撞。
- `app.emit(名字, 内容)`：**数据变了就喊一声**，别的组件用 `app.on(名字, 函数)` 听，和听核心的事件一样。名字也用自己的组件名。核心自己的那几个名字（`tick draw resize firstinput mode place front turn order tap`）组件不能喊，喊了只会在控制台里得到一行警告。

```js
// parts/clock.js（name: 'clock'）：把“现在几点”提供出去
const tell = () => { app.data.clock = { hour: new Date().getHours() }; app.emit('clock', app.data.clock); };
tell(); setInterval(tell, 60000);
```

```js
// 另一个组件（needs: ['clock']）：先读一次现在的，再听以后的变化
const show = ({ hour }) => console.log('现在', hour, '点');
if (app.data.clock) show(app.data.clock);
app.on('clock', show);
```

“先读一次，再听变化”这两行要一起写：这样不管 `app.js` 里谁排在前面都对（排在后面的组件 `setup` 时，前面那个已经喊过了，只听的话会漏掉第一次）。

用的人记得在 `needs` 里写上提供的人：那个组件关掉时，自己也跟着安静地不生效，不会读到空抽屉。

### 10. 往一叠里加牌：`app.pile`

一个地点的一叠本来只有照片。组件可以往里面加自己画的牌（比如一张写着一句话的牌）。

- `app.pile.add(地点id, 牌 或 牌的数组)`：一张牌是一个对象 `{ paint(ctx, 地点, kit), at }`，别的字段随你加。`at` = 插在第几张照片前面（`1` = 封面后面，`0` = 比封面还靠前）；几张牌写同一个 `at` 就按加入的先后排；不写 `at` 就排在整叠最后。**它不动手里那一叠**，下一次发牌才带上：所以要么在 `setup` 里调（第一次发牌就有），要么调完紧跟一句 `app.open(id, 第几张)`。「あなたの一枚」和不认识的 id 返回 `false`。
- `app.pile.repaint()`：请求把手里这一叠里组件画的牌重画一遍，一帧一张（字体到了时用，和 `app.cover.repaint()` 是一对）。

怎么画：`paint` 拿到的 `ctx` 是整张牌面 900 × 1260，**核心已经先铺好了纸色**；`kit` 和封面那个一样（`W H PAPER INK mono plain fit wrap`）。照片窗口 `36, 36, 828 × 940` 那一块在 3D 里带视差和虹彩，画在那里面的东西倾斜时会跟着轻轻滑动。`paint` 里出错不会弄停动画，控制台里有一行红字。

别的都和照片牌一样：背面仍是这个地点的介绍，能翻、能长按凑近、能翻走。

- 右上角的计数**只数照片**：加了牌，照片还是 `02 / 09`；停在组件的牌上时显示 `+01 / 03`（这一叠里组件牌的第几张 / 共几张）。封面上的「9 PHOTOS」也不变，`地点.photos` 没被动过。
- `app.state.count` 是这一叠的总张数（把组件牌算进去）；`app.state.photo` 停在组件牌上时就是你当初放进去的那个对象（没有 `artist`，所以左下角的署名那一行自动空着）。

```js
// 往不退寺的封面后面加一张写着「メモ」的牌
app.pile.add('futaiji', { at: 1, paint(c, place, kit) {
  c.fillStyle = kit.INK; c.font = '700 80px "Noto Serif JP"';
  c.fillText('メモ', 108, 520);
} });
app.loadText('メモ').then(() => app.pile.repaint());
```

### 10. 组件自己接手指

核心的手势（拖动换卡、点一下、长按）都挂在画布上。组件想让某一块地方归自己管，不用改核心，两招：

- **手指**：往 `app.dom.labels` 里放一个透明的 `div`，给它 `pointer-events: auto`（这一层本身不挡手指，所以要自己打开）和 `touch-action: none`。手指按在这个 `div` 上，核心就收不到那次按下，圈和牌堆不会跟着动。`div` 不需要时设成 `display: none`，手指就又回到核心手里。右下角的 Deck / 3D Flow 按钮和左下角的署名在页面里排在这一层后面，所以就算 `div` 铺满全屏，它们也还点得到。
- **键盘和滚轮**：在 `window` 上用 `capture: true` 监听，轮到自己管的时候调 `e.stopImmediatePropagation()`，核心自己的监听就收不到这一次。只拦自己要用的键，别的放行。

```js
// 一块跟着场景里某个点走的触摸块：点它一下
const hit = document.createElement('div');
hit.style.cssText = 'position:absolute;left:0;top:0;width:60px;height:60px;pointer-events:auto;touch-action:none';
app.dom.labels.append(hit);
const p = new app.THREE.Vector3(0, 3, app.ring.z), s = {};
app.on('draw', () => { app.toScreen(p, s); hit.style.transform = `translate(${s.x - 30}px, ${s.y - 30}px)`; });
hit.addEventListener('pointerup', () => console.log('点到了'));

// 自己“开着”的时候，方向键归自己
let mine = false;
addEventListener('keydown', (e) => {
  if (!mine || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.stopImmediatePropagation();   // 核心这一次不会转圈
  console.log(e.key);
}, { capture: true });
```

`goal.js` 就是这么做的：地上的记号上盖着一块触摸块；牌在手里时铺一张全屏的透明 `div`，自己分辨“拖 / 点在牌上 / 点在牌外”。触摸块至少 44 × 44 像素，手指才点得准。

- **触摸块放在手指常划过的地方时，把拖动还给核心**：触摸块只想要“点一下”，可是按在它上面开始的拖动核心收不到，那一小块地方就转不动圈了。办法是触摸块自己听 `pointermove`：手指挪开超过 8 像素，就在画布上补发一个“按下”（位置用当初按下的位置），之后的移动和松手核心本来就在 `window` 上听，圈就照常跟着转。`goal.js` 的记号在地面上，就是这么做的。

```js
let down = null;
hit.addEventListener('pointerdown', (e) => { down = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
hit.addEventListener('pointermove', (e) => {
  if (!down || e.pointerId !== down.id || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8) return;
  const d = down; down = null;                       // 不是点，是拖：交给核心
  app.renderer.domElement.dispatchEvent(new PointerEvent('pointerdown', { pointerId: d.id, clientX: d.x, clientY: d.y, bubbles: true, isPrimary: e.isPrimary, pointerType: e.pointerType, button: 0, buttons: 1 }));
});
hit.addEventListener('pointerup', (e) => { if (down && e.pointerId === down.id) console.log('点到了'); down = null; });
```

## 用 git 管组件

一个想法 = `parts/` 里一个新文件 + `app.js` 里两行。所以：

- 做一个新想法：一个提交里只有这一个新文件和 `app.js` 的两行。
- 不想要了：`app.js` 里注释掉那一行就行，文件可以留着。
- 两个想法分别在两个分支上做，合并时只会在 `app.js` 那两行上碰到一起，很好解。

如果一个想法发现**非改 core 不可**，那多半是核心少给了一个接口。把“想要核心提供什么”单独做成一次改动（只动 core 和这份说明），再回来写组件。
