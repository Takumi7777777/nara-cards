// A small form for choosing a stop within the visitor's time budget.
export default { name: 'visit-planner', needs: ['goal', 'walk'], setup };

const DETAILS = {
  'kyobate-station': { tags: ['写真', '散歩', 'ひと休み'], stay: 20 },
  'irie-photo-museum': { tags: ['写真', '文化'], stay: 50 },
  'shiga-naoya-house': { tags: ['文化', 'ひと休み', '写真'], stay: 40 },
  'futaiji': { tags: ['文化', '散歩', '写真'], stay: 30 },
};
const INTERESTS = ['おまかせ', 'ひと休み', '写真', '文化', '散歩'];

function setup(app) {
  const goal = app.data.goal;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'planner-launch';
  button.textContent = '寄り道を探す';
  document.body.append(button);

  const dialog = document.createElement('dialog');
  dialog.className = 'planner-dialog';
  dialog.setAttribute('aria-labelledby', 'planner-title');
  dialog.innerHTML = `
    <div class="planner-head"><span>NARA · 寄り道案内</span><button type="button" class="planner-close" aria-label="閉じる">×</button></div>
    <h1 id="planner-title">次の予定まで、どこへ行く？</h1>
    <p class="planner-intro">行き先と時間から、立ち寄れる場所を探します。</p>
    <form class="planner-form">
      <label>最終目的地<select name="destination" required></select></label>
      <label>到着までの残り時間<select name="minutes">
        ${[10, 15, 30, 45, 60, 90, 120].map(n => `<option value="${n}" ${n === 60 ? 'selected' : ''}>${n}分</option>`).join('')}
      </select></label>
      <fieldset><legend>今の気分</legend><div class="planner-interests">
        ${INTERESTS.map((s, i) => `<label><input type="radio" name="interest" value="${s}" ${i === 0 ? 'checked' : ''}><span>${s}</span></label>`).join('')}
      </div></fieldset>
      <button class="planner-submit" type="submit">候補を見る</button>
    </form>
    <section class="planner-results" hidden aria-live="polite"></section>
    <p class="planner-note">徒歩時間と滞在時間は目安です。営業時間・休館日は訪問前に確認してください。</p>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const destination = form.elements.destination;
  const minutes = form.elements.minutes;
  const results = dialog.querySelector('.planner-results');
  for (const d of goal.destinations) destination.add(new Option(d.label, d.id));
  destination.value = 'kintetsu-nara';

  function open() {
    if (dialog.open) return;
    if (goal.on) {
      destination.value = goal.id;
      const left = Math.max(1, Math.ceil((goal.at - Date.now()) / 60000));
      if (goal.at) {
        if (![...minutes.options].some(o => +o.value === left) && left <= 1440) {
          for (const o of [...minutes.options]) if (o.dataset.current) o.remove();
          const option = new Option(`${left}分`, String(left)); option.dataset.current = 'true'; minutes.add(option);
        }
        minutes.value = String(left);
      }
    }
    results.hidden = true;
    dialog.showModal();
    try { sessionStorage.setItem('nara-planner-intro', 'seen'); } catch (e) {}
  }
  button.addEventListener('click', open);
  dialog.querySelector('.planner-close').addEventListener('click', () => dialog.close());
  // Keep the scene's keyboard and wheel controls from handling form interaction.
  for (const event of ['keydown', 'keyup', 'wheel']) dialog.addEventListener(event, e => e.stopPropagation());

  function renderResults(interest) {
    results.replaceChildren(); results.hidden = false;
    const candidates = app.places.filter(p => p.kind === 'place' && DETAILS[p.id]).map(p => ({
      place: p, ...DETAILS[p.id], need: p.data.goalNeed,
      walk: p.data.walkMinutes, match: interest === 'おまかせ' || DETAILS[p.id].tags.includes(interest),
    }));
    const left = Math.max(0, Math.floor(goal.left));
    const feasible = candidates.filter(p => Number.isFinite(p.need) && p.need <= goal.left);
    feasible.sort((a, b) => Number(b.match) - Number(a.match) || a.need - b.need);
    const heading = document.createElement('h2'); heading.textContent = '寄り道の候補'; results.append(heading);
    const summary = document.createElement('p');
    summary.textContent = `${goal.label}まで・残り約${left}分`; results.append(summary);
    if (!feasible.length) {
      const empty = document.createElement('p');
      const nearest = candidates.slice().sort((a, b) => a.walk - b.walk)[0];
      empty.textContent = '今の条件で時間内に収まる候補はありません。残り時間を増やすか、目的地を変更してください。' +
        (nearest ? ` 最寄りは${nearest.place.name}（徒歩 約${nearest.walk}分）です。` : '');
      results.append(empty);
    }
    for (const c of feasible) {
      const row = document.createElement('button'); row.type = 'button'; row.className = 'planner-result';
      const title = document.createElement('strong'); title.textContent = c.place.name;
      const detail = document.createElement('span');
      detail.textContent = `行き 約${c.walk}分 · 滞在 ${c.stay}分 · 目的地まで 約${Math.max(0, c.need - c.walk - c.stay)}分`;
      const reason = document.createElement('small');
      reason.textContent = `${c.match && interest !== 'おまかせ' ? '希望に合う · ' : ''}${c.tags.join('・')} · 余裕 約${Math.max(0, Math.floor(goal.left - c.need))}分`;
      row.append(title, detail, reason);
      row.addEventListener('click', () => { dialog.close(); app.open(c.place.id); });
      results.append(row);
    }
    results.scrollIntoView({ block: 'nearest' });
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (goal.configure(destination.value, Number(minutes.value))) renderResults(form.elements.interest.value);
  });
  form.addEventListener('change', () => { results.hidden = true; });
  try { if (!sessionStorage.getItem('nara-planner-intro')) open(); } catch (e) {}
}
