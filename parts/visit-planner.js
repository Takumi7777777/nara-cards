import { openingStatus } from '../core/opening-hours.js';
// A small form for choosing a stop within the visitor's time budget.
export default { name: 'visit-planner', needs: ['goal', 'walk'], setup };

const DETAILS = {
  'noborioji': { tags: ['写真', '散歩', 'ひと休み'], reason: '芝生を眺めながら短い散歩や休憩ができます。' },
  'sarusawa': { tags: ['写真', '散歩', 'ひと休み'], reason: '池と柳の景色を眺めて、短時間でも散策できます。' },
  'ukimido': { tags: ['写真', '散歩', 'ひと休み'], reason: '水面に映る六角のお堂を眺めてひと息つけます。' },
  'yoshikien': { tags: ['文化', '写真', '散歩'], reason: '池や苔の日本庭園をゆっくり散策できます。' },
  'isuien': { tags: ['文化', '写真', '散歩'], reason: '庭園と山並みが重なる景色を楽しめます。' },
  'kyobate-station': { tags: ['写真', '散歩', 'ひと休み'], reason: '復元された木造駅舎を見学できます。' },
  'irie-photo-museum': { tags: ['写真', '文化'], reason: '奈良の風景を撮った写真作品を鑑賞できます。' },
  'shiga-naoya-house': { tags: ['文化', 'ひと休み', '写真'], reason: '志賀直哉の住まいと光の入る部屋を見学できます。' },
  'futaiji': { tags: ['文化', '散歩', '写真'], reason: '歴史あるお堂と季節の花を楽しめます。' },
};
const INTERESTS = ['おまかせ', 'ひと休み', '写真', '文化', '散歩'];

function setup(app) {
  const goal = app.data.goal;
  function availability(id) {
    const p = goal.breakdown(id);
    return openingStatus(id, goal.now + (p?.walkTo || 0) * 60000, p?.stay || 0);
  }
  function environmentFor(id) {
    const p = goal.breakdown(id);
    return app.data.environment?.assess(id, goal.now + (p?.walkTo || 0) * 60000, p?.stay || 0);
  }
  let activeInterest = 'おまかせ';
  try { const saved = localStorage.getItem('nara-planner-interest'); if (INTERESTS.includes(saved)) activeInterest = saved; } catch (e) {}
  app.data.visitPlanner = {
    reason(id) {
      const d = DETAILS[id];
      if (!d) return '';
      return d.reason;
    }
  };
  app.loadText(Object.values(DETAILS).map(d => d.reason).join('')).then(() => app.back.repaint(), () => {});
  const status = document.createElement('aside'); status.className = 'planner-status'; status.hidden = true;
  status.setAttribute('aria-label', '到着までの残り時間'); document.body.append(status);
  const notice = document.createElement('div'); notice.className = 'planner-notice'; notice.hidden = true;
  notice.setAttribute('role', 'alert'); document.body.append(notice);
  function dismissNotice() { notice.hidden = true; }
  function warn(reason) {
    notice.replaceChildren();
    const title = document.createElement('strong'); title.textContent = '選べません。';
    const text = document.createElement('span'); text.textContent = reason;
    notice.append(title, text); notice.hidden = false;
  }
  function remaining() { return goal.on && goal.at ? Math.max(0, Math.ceil((goal.at - Date.now()) / 60000)) : 0; }
  function updateStatus() {
    status.hidden = !goal.on || !goal.at;
    if (status.hidden) return;
    const time = new Date(goal.at);
    const hm = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
    status.replaceChildren();
    const label = document.createElement('span'); label.textContent = `${goal.label}まで`;
    const value = document.createElement('strong'); value.textContent = `残り ${remaining()}分`;
    const deadline = document.createElement('small'); deadline.textContent = `${hm} 到着期限`;
    status.append(label, value, deadline);
  }
  const matches = p => activeInterest === 'おまかせ' || !!DETAILS[p.id]?.tags.includes(activeInterest);
  app.cover.draw((ctx, p) => {
    if (p.kind !== 'place' || !goal.on || !goal.at || goal.late(p.id)) return;
    if (matches(p) && availability(p.id).kind !== 'closed') return;
    ctx.save(); ctx.beginPath(); ctx.roundRect(36, 36, 828, 940, 26); ctx.clip();
    ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = 0.85; ctx.fillStyle = '#808080';
    ctx.fillRect(36, 36, 828, 940); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(10,9,24,.45)'; ctx.fillRect(36, 36, 828, 940); ctx.restore();
  });
  app.guardSelection(p => {
    if (p.kind !== 'place' || !goal.on || !goal.at) return true;
    const need = p.data.goalNeed;
    if (!Number.isFinite(need)) { warn('この場所の移動時間を計算できません。'); return false; }
    if (need > goal.left) {
      warn(`目的地まで約${need}分必要です（寄り道を含む）。残り約${remaining()}分では時間が足りません。`); return false;
    }
    const hours = availability(p.id);
    if (hours.kind === 'closed') { warn(`${hours.label}の見込みです。 ${hours.detail}`); return false; }
    if (!matches(p)) { warn(`目的地まで約${need}分必要です。「${activeInterest}」の希望に合わない候補です。`); return false; }
    return true;
  });
  for (const event of ['mode', 'place', 'front', 'turn']) app.on(event, dismissNotice);
  app.on('goal', updateStatus);
  setInterval(updateStatus, 1000);
  let lastHours = '';
  setInterval(() => {
    const key = app.places.filter(p => p.kind === 'place').map(p => availability(p.id).label + '|' + (environmentFor(p.id)?.note || '')).join('|');
    if (key === lastHours) return;
    lastHours = key; app.cover.repaint(); app.back.repaint();
    if (dialog.open && !results.hidden) renderResults(activeInterest, false);
  }, 15000);
  updateStatus();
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
      <label>到着までの残り時間<select name="minutes" class="planner-minutes">
        ${[10, 15, 30, 45, 60, 90, 120].map(n => `<option value="${n}" ${n === 60 ? 'selected' : ''}>${n}分</option>`).join('')}
      </select></label>
      <fieldset><legend>今の気分</legend><div class="planner-interests">
        ${INTERESTS.map((s, i) => `<label><input type="radio" name="interest" value="${s}" ${i === 0 ? 'checked' : ''}><span>${s}</span></label>`).join('')}
      </div></fieldset>
      <button class="planner-submit" type="submit">候補を見る</button>
      <button class="planner-clear" type="button">時間・希望の設定を解除</button>
    </form>
    <section class="planner-results" hidden aria-live="polite"></section>
    <p class="planner-note">45分以内は短い立ち寄り時間で計算します。徒歩時間と明るさは概算です。営業時間・休館日は訪問前に確認してください。
      天気予報 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> ·
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      · <a href="https://www.jma.go.jp/bosai/warning/" target="_blank" rel="noopener noreferrer">気象庁の警報・注意報</a>
    </p>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const destination = form.elements.destination;
  const minutes = form.elements.minutes;
  const results = dialog.querySelector('.planner-results');
  for (const d of goal.destinations) destination.add(new Option(d.label, d.id));
  destination.value = 'kintetsu-nara';
  form.elements.interest.value = activeInterest;

  function open() {
    if (dialog.open) return;
    dismissNotice();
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
    form.elements.interest.value = activeInterest;
    results.hidden = true;
    dialog.showModal();
    try { sessionStorage.setItem('nara-planner-intro', 'seen'); } catch (e) {}
  }
  button.addEventListener('click', open);
  app.on('open-planner', open);
  dialog.querySelector('.planner-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('.planner-clear').addEventListener('click', () => {
    activeInterest = 'おまかせ';
    try { localStorage.removeItem('nara-planner-interest'); } catch (e) {}
    goal.clear(); app.cover.repaint(); app.back.repaint(); form.elements.interest.value = activeInterest; results.hidden = true; updateStatus(); dialog.close();
  });
  // Keep the scene's keyboard and wheel controls from handling form interaction.
  for (const event of ['keydown', 'keyup', 'wheel']) dialog.addEventListener(event, e => e.stopPropagation());

  function renderResults(interest, scroll = true) {
    results.replaceChildren(); results.hidden = false;
    const candidates = app.places.filter(p => p.kind === 'place' && DETAILS[p.id]).map(p => ({
      place: p, ...DETAILS[p.id], stay: goal.stay(p.id), need: p.data.goalNeed,
      walk: goal.breakdown(p.id)?.walkTo ?? p.data.walkMinutes, match: interest === 'おまかせ' || DETAILS[p.id].tags.includes(interest),
      routeSource: goal.breakdown(p.id)?.source,
      hours: availability(p.id),
      environment: environmentFor(p.id),
    }));
    const left = Math.max(0, Math.floor(goal.left));
    const feasible = candidates.filter(p => p.match && Number.isFinite(p.need) && p.need <= goal.left && p.hours.kind !== 'closed' && !p.environment?.avoid);
    feasible.sort((a, b) => (b.environment?.score || 0) - (a.environment?.score || 0) || a.need - b.need);
    const heading = document.createElement('h2'); heading.textContent = '寄り道の候補'; results.append(heading);
    const summary = document.createElement('p');
    summary.textContent = `${goal.label}まで・残り約${left}分 · ${app.data.origin?.label || '奈良公園から'}`; results.append(summary);
    if (!feasible.length) {
      const empty = document.createElement('p');
      const nearest = candidates.slice().sort((a, b) => a.walk - b.walk)[0];
      empty.textContent = '時間・希望・営業時間・天候を踏まえた候補がありません。条件を変更してお試しください。' +
        (nearest ? ` 最寄りは${nearest.place.name}（徒歩 約${nearest.walk}分）です。` : '');
      results.append(empty);
    }
    for (const c of feasible) {
      const row = document.createElement('button'); row.type = 'button'; row.className = 'planner-result';
      const title = document.createElement('strong'); title.textContent = c.place.name;
      const detail = document.createElement('span');
      detail.textContent = `行き 約${c.walk}分 · 滞在 ${c.stay}分 · 目的地まで 約${Math.max(0, c.need - c.walk - c.stay)}分` +
        (c.routeSource === 'route' ? ' · 経路データ' : ' · 概算');
      const reason = document.createElement('small');
      reason.textContent = c.reason;
      const slack = document.createElement('small');
      slack.textContent = `${interest !== 'おまかせ' ? '希望に合う · ' : ''}合計 約${c.need}分 · 余裕 約${Math.max(0, Math.ceil(goal.left) - c.need)}分`;
      const hours = document.createElement('small');
      hours.textContent = `到着時 · ${c.hours.label}`;
      row.append(title, detail, reason, slack, hours);
      if (c.environment?.note) {
        const guidance = document.createElement('small'); guidance.className = 'planner-guidance';
        guidance.textContent = c.environment.note; row.append(guidance);
      }
      row.addEventListener('click', () => { dialog.close(); app.open(c.place.id); });
      results.append(row);
      if (c.hours.url) {
        const link = document.createElement('a'); link.className = 'planner-official';
        link.href = c.hours.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = '公式案内を確認';
        results.append(link);
      }
    }
    const closed = candidates.filter(c => c.match && Number.isFinite(c.need) && c.need <= goal.left && c.hours.kind === 'closed');
    if (closed.length) {
      const details = document.createElement('details');
      const summary = document.createElement('summary'); summary.textContent = `営業時間で除外した候補（${closed.length}件）`;
      details.append(summary);
      for (const c of closed) {
        const line = document.createElement('p'); line.textContent = `${c.place.name} · ${c.hours.label}。 ${c.hours.detail} `;
        if (c.hours.url) { const link = document.createElement('a'); link.href = c.hours.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = '公式案内'; line.append(link); }
        details.append(line);
      }
      results.append(details);
    }
    const weatherAvoid = candidates.filter(c => c.match && Number.isFinite(c.need) && c.need <= goal.left && c.hours.kind !== 'closed' && c.environment?.avoid);
    if (weatherAvoid.length) {
      const details = document.createElement('details');
      const summary = document.createElement('summary'); summary.textContent = `雷雨予報でおすすめから外した候補（${weatherAvoid.length}件）`;
      details.append(summary);
      for (const c of weatherAvoid) { const line = document.createElement('p'); line.textContent = `${c.place.name} · ${c.environment.note}`; details.append(line); }
      results.append(details);
    }
    if (scroll) results.scrollIntoView({ block: 'nearest' });
  }
  app.on('walk', () => {
    app.cover.repaint(); app.back.repaint();
    if (dialog.open && !results.hidden) renderResults(activeInterest, false);
  });
  app.on('goal', () => {
    if (dialog.open && !results.hidden) renderResults(activeInterest, false);
  });
  app.on('environment', () => {
    app.back.repaint();
    if (dialog.open && !results.hidden) renderResults(activeInterest, false);
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    activeInterest = form.elements.interest.value;
    try { localStorage.setItem('nara-planner-interest', activeInterest); } catch (e) {}
    if (goal.configure(destination.value, Number(minutes.value))) { app.cover.repaint(); app.back.repaint(); updateStatus(); renderResults(activeInterest); }
  });
  form.addEventListener('change', () => { results.hidden = true; });
  try { if (!sessionStorage.getItem('nara-planner-intro')) open(); } catch (e) {}
}
