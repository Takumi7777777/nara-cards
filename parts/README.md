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
| `credit` | `credit-line.js` | 左下角那行「Photo: 作者 / 授权」，点了打开维基共享资源。卡片上印的署名不归它管（那是授权要求，在核心里，关不掉）。 |
| `sparks` | `sparks.js` | 翻走（或拉回）一张照片时撒出的那阵光点。 |
| `motes` | `motes.js` | 背景里飘的光尘，进 Flow 后绕着圈转。 |
| `orbit` | `orbit.js` | Flow 地面上的一条光环（原来里面还有一条更淡的，2026-12-04 按作者的意思删掉了）。想在圈底下加别的东西（比如弧光），照着它抄最快。 |
| `origin` | `origin.js` | 出发点。一打开是奈良公園；访客第一次动手之后才问定位，拿到了且离奈良公園 5 km 以内就换成真实位置，拒绝、超时、不支持、太远都悄悄留在奈良公園。网址 `?lat=..&lng=..` 手动指定出发点（这时不问定位），`?geo=off` 完全不问。**提供给别的组件**：`app.data.origin`（`{ lat, lng, here, label }`，label 是「奈良公園から」或「現在地から」；每次变化换一个新对象，所以用的时候现读）和事件 `origin`（内容就是这个对象）。控制台里 `__cards.origin`。 |
| `walk` | `walk.js` | 需要 `origin`。按出发点算每个地点走过去几分钟（直线距离 × 1.3 ÷ 每分钟 80 m），把圈按分钟从近到远排，「あなたの一枚」永远最后；页面一打开手里是最近的地点。出发点变了就重算、重排。**提供给别的组件**：四个地点各自的 `地点.data.walkMinutes`（「あなたの一枚」没有）和事件 `walk`（内容 `{ minutes: { 地点id: 分钟 } }`）。控制台里 `__cards.walk`。 |
| `time-card` | `time-card.js` | 需要 `walk`。把「徒歩 約14分」印在每张地点封面牌上（照片下面那行两个小标签的中间），上面一行很小的字是出发点。「あなたの一枚」不印。控制台里 `__cards.timeCard` 能看到每张封面上现在印着什么。 |
| `arc` | `arc.js` | 需要 `walk`。弧光：圈底下地面上的一条细光线，就是转轮的轮缘，和 `orbit` 那条光环压在同一个圆上（看起来是那条光环被点亮了一段）。每张封面脚下有一颗光点，跟着圈一起转（用的是 `app.ring.angle`，所以摇摆、换顺序时的滑动都跟得上）；以正面那张牌脚下为中心、向左右两边各亮出一段，长度跟着正面地点的步行分钟走，最长能亮满整圈（60 分 = 整圈，再长也只到这儿）。不是成正比，而是一条稍缓的指数曲线：近的地点短、彼此好分辨，远的地点一下子绕出去很远（每边大约 14 分 13°、18 分 18°、36 分 56°、49 分 108°）。弯得多急由 `arc.js` 顶上的 `CURVE` 一个数决定，转到更远的地点就长出去，转回来就缩，到「あなたの一枚」收回去。不转时稍暗，转起来变亮，停下后慢慢暗回去。Deck 模式下不出现。它自己不显示数字。**提供给别的组件**：`app.data.arc`（`minutes` 亮段现在的长度换成分钟、`show` 正面是不是一个地点（0 到 1）、`glow` 转动的亮度（0 到 1）、`front()` 正前方此刻的角度、`at(角度, 向量, 偏移)` 光线上的一个点）。控制台里 `__cards.arc`（长度、亮度、每颗光点的角度）。 |
| `arc-time-fixed` | `arc-time-fixed.js` | 需要 `arc`。时间固定在一处：只显示一个数「徒歩 約14分」，在正面那张牌脚下、亮段开始的地方，下面一行很轻的小字是出发点。转动时这个数跟着亮段的长度数上去或数下来（就是 `app.data.arc.minutes` 四舍五入），停稳后是那个地点算出来的分钟；转到「あなたの一枚」淡出。竖屏时在光线下面居中；横屏时圈的正前方贴着屏幕底边，没有地方，就挪到正面牌右边、靠着光线。只有字，没有底框。控制台里 `__cards.arcTimeFixed`。 |
| `arc-time-follow` | `arc-time-follow.js` | 需要 `arc`。**默认关着**（`off: true`），和 `arc-time-fixed` 二选一。时间跟着光点走：每颗光点旁边带着自己那个地点的分钟（「14分」，小而淡），跟着轮子一起转；转到正前方的那一个变大变亮，写全「徒歩 約14分」，下面带出发点小字；离开正前方退回小而淡，转到背面淡出。这里的数任何时候都是地点自己的分钟，不数上数下。横屏时到了正前方的那个数会滑到正面牌右边（理由同上）。打开它：`?on=arc-time-follow&off=arc-time-fixed`。控制台里 `__cards.arcTimeFollow`。 |

前四个是从原来的单文件里原样搬出来的。全开时画面和搬之前一样；关掉哪个就只少哪个。

`origin` → `walk` → `time-card` 是一串，后一个用前一个提供的东西（怎么提供见第 9 节）。关掉前面的，后面的自动不生效：`?off=origin` 就和没有这三个时一模一样；`?off=time-card` 是圈照样按远近排、只是封面上不印字。

`arc` 也接在 `walk` 后面。`?off=arc` 就和没有弧光时一模一样；`?off=orbit` 是只剩弧光（一段光和五颗光点，没有整圈的光环）。`arc-time-fixed` 和 `arc-time-follow` 是弧光上显示数字的两种做法，只用其中一个：想把跟随版换成默认，在 `arc-time-follow.js` 里删掉 `off: true`，再在 `app.js` 里把 `arc-time-fixed` 那一行注释掉。封面牌上本来就印着时间（`time-card`），开着这两个之一时同一个数会出现两处，要不要留 `time-card` 自己定。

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

`mode`、`place`、`front` 在第一帧会各发一次，告诉你一开始是什么样。

上面这些是核心发的。组件也可以发自己的事件给别的组件听，见第 9 节。

`tick` 和 `draw` 怎么选：**大多数情况用 `draw`**（这时镜头、颜色、地面高度都是这一帧的新值）。只有自己要算运动的东西（比如光点的位置）才用 `tick`。

```js
// 要定位这类东西，等访客先动过手再问
app.on('firstinput', () => navigator.geolocation?.getCurrentPosition(gotIt, () => {}));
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
| `dragging` | 手指是不是正按着拖 |
| `floorY` | 地面现在的高度（Deck 模式下地面会沉下去） |

```js
app.on('draw', ({ state }) => {
  glow.material.opacity = Math.min(1, Math.abs(state.ringSpeed)) * state.flow;   // 圈转得越快越亮
});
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

- `app.cover.draw(函数)`：每次画封面时，核心画完之后会叫你的函数：`函数(ctx, 地点, kit)`。`ctx` 是普通的 2D canvas，整张牌面是 900 × 1260；`kit` 里有 `W H PAPER INK`（牌面宽高、纸色、墨色）和核心自己排字用的 `mono plain fit wrap`。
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

注意：「あなたの一枚」的封面和拿在手里的那一张是同一张图，在它上面加画，手里那张也会有。

### 7. 手里拿哪一叠

- `app.startWith(id)`：在 `setup` 里调，决定页面一打开先拿哪个地点。没人调就是第一个地点（和原来一样）。网址里写了 `?p=` 的话以网址为准。
- `app.open(id)`：页面跑起来之后，把那个地点的一叠拿到手里并回到牌堆，等于在 Flow 里点了它的封面。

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
- `app.emit(名字, 内容)`：**数据变了就喊一声**，别的组件用 `app.on(名字, 函数)` 听，和听核心的事件一样。名字也用自己的组件名。核心自己的那几个名字（`tick draw resize firstinput mode place front turn order`）组件不能喊，喊了只会在控制台里得到一行警告。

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

## 用 git 管组件

一个想法 = `parts/` 里一个新文件 + `app.js` 里两行。所以：

- 做一个新想法：一个提交里只有这一个新文件和 `app.js` 的两行。
- 不想要了：`app.js` 里注释掉那一行就行，文件可以留着。
- 两个想法分别在两个分支上做，合并时只会在 `app.js` 那两行上碰到一起，很好解。

如果一个想法发现**非改 core 不可**，那多半是核心少给了一个接口。把“想要核心提供什么”单独做成一次改动（只动 core 和这份说明），再回来写组件。
