import { WEATHER_URL, parseForecast, forecastAt, weatherLabel, daylightAt, timeBand, assessEnvironment } from '../core/environment.js';

export default { name: 'environment', setup };
function setup(app) {
  let hours = [], fetched = 0, state = 'loading', pending = false, last = '';
  const badge = document.createElement('aside');
  badge.className = 'environment-badge'; badge.setAttribute('aria-label', '奈良の天候と明るさ');
  const text = document.createElement('span');
  const source = document.createElement('a');
  source.href = 'https://open-meteo.com/'; source.target = '_blank'; source.rel = 'noopener noreferrer';
  source.textContent = 'Open-Meteo';
  const license = document.createElement('a'); license.href = 'https://creativecommons.org/licenses/by/4.0/';
  license.target = '_blank'; license.rel = 'noopener noreferrer'; license.textContent = 'CC BY 4.0';
  badge.append(text, source, document.createTextNode(' · '), license); document.body.append(badge);
  const fresh = () => Date.now() - fetched < 2 * 3600000 ? hours : [];
  const now = () => app.data.goal?.now ?? Date.now();
  app.data.environment = {
    assess(id, arrival = now(), stay = 0) { return assessEnvironment(id, arrival, stay, fresh()); },
    get status() { return state; },
  };
  function update() {
    const t = now(), light = daylightAt(t), w = forecastAt(fresh(), t);
    const phase = { day: '日中', dawn: '日の出前の薄明', dusk: '日没後の薄明', night: '夜間' }[light.phase];
    const weather = w ? `${weatherLabel(w.code)}${Number.isFinite(w.temp) ? ' ' + Math.round(w.temp) + '℃' : ''}（予報）` :
      state === 'loading' ? '天気を取得中' : '天気予報を取得できません';
    const sunset = new Date(light.sunset + 9 * 3600000);
    const sunsetText = `${sunset.getUTCHours()}:${String(sunset.getUTCMinutes()).padStart(2, '0')}`;
    const label = `奈良公園周辺 · ${timeBand(t)}・${phase} · 日没目安 ${sunsetText} · ${weather}`;
    if (label !== last) {
      last = label; text.textContent = label + ' · ';
      app.emit('environment', { time: t });
    }
  }
  async function load() {
    if (pending) return;
    pending = true;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
    try {
      const r = await fetch(WEATHER_URL, { signal: controller.signal });
      if (!r.ok) throw new Error('forecast unavailable');
      const data = parseForecast(await r.json());
      if (!data.length) throw new Error('empty forecast');
      hours = data; fetched = Date.now(); state = 'ready';
    } catch (e) { state = 'unavailable'; }
    finally { clearTimeout(timer); pending = false; update(); app.emit('environment', { time: now() }); }
  }
  update(); load();
  setInterval(update, 60000);
  setInterval(load, 15 * 60000);
}
