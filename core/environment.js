// Approximate solar times for Nara Park. All calendar calculations use Japan time.
const MIN = 60000, JST = 540 * MIN, RAD = Math.PI / 180;
const LAT = 34.68556, LON = 135.84333;
export const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: String(LAT), longitude: String(LON), timezone: 'Asia/Tokyo', forecast_days: '3',
  hourly: 'weather_code,temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_gusts_10m',
}).toString();

export function solarTimes(ms) {
  const local = new Date(ms + JST);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const midnight = Date.UTC(y, m, d) - JST;
  const day = Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  const yearDays = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000;
  const g = 2 * Math.PI * (day - 1) / yearDays;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2*g) - 0.040849 * Math.sin(2*g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2*g) + 0.000907 * Math.sin(2*g)
    - 0.002697 * Math.cos(3*g) + 0.00148 * Math.sin(3*g);
  const noon = 720 - 4 * LON - eq + 540;
  function span(zenith) {
    const cosH = (Math.cos(zenith * RAD) - Math.sin(LAT * RAD) * Math.sin(dec)) / (Math.cos(LAT * RAD) * Math.cos(dec));
    const minutes = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD * 4;
    return [midnight + (noon - minutes) * MIN, midnight + (noon + minutes) * MIN];
  }
  const [sunrise, sunset] = span(90.833), [dawn, dusk] = span(96);
  return { dawn, sunrise, sunset, dusk };
}
export function daylightAt(ms) {
  const s = solarTimes(ms);
  const phase = ms < s.dawn || ms >= s.dusk ? 'night' : ms < s.sunrise ? 'dawn' : ms < s.sunset ? 'day' : 'dusk';
  return { ...s, phase };
}
export function timeBand(ms) {
  const hour = new Date(ms + JST).getUTCHours();
  return hour >= 5 && hour < 11 ? '朝' : hour < 16 && hour >= 11 ? '昼' : hour < 19 && hour >= 16 ? '夕方' : '夜';
}
export function parseForecast(payload) {
  const h = payload?.hourly;
  if (!Array.isArray(h?.time)) return [];
  return h.time.map((t, i) => ({
    time: Date.parse(t + '+09:00'), code: h.weather_code?.[i], temp: h.temperature_2m?.[i],
    feels: h.apparent_temperature?.[i], rain: h.precipitation?.[i],
    probability: h.precipitation_probability?.[i], gust: h.wind_gusts_10m?.[i],
  })).filter(h => Number.isFinite(h.time) && Number.isFinite(h.code));
}
export function forecastAt(hours, ms) {
  return hours.find(h => h.time <= ms && ms < h.time + 60 * MIN) || null;
}
export function weatherLabel(code) {
  if (!Number.isFinite(code)) return '天気不明';
  if (code === 0) return '晴れ';
  if (code <= 2) return '晴れ時々くもり';
  if (code === 3) return 'くもり';
  if (code === 45 || code === 48) return '霧';
  if (code >= 95) return '雷雨';
  if ([71,73,75,77,85,86].includes(code)) return '雪';
  if (code >= 51 && code <= 82) return '雨';
  return '天気不明';
}

const EXPOSURE = {
  noborioji: 'outdoor', sarusawa: 'outdoor', ukimido: 'outdoor', yoshikien: 'outdoor', isuien: 'outdoor',
  futaiji: 'mixed', 'kyobate-station': 'mixed', 'shiga-naoya-house': 'indoor', 'irie-photo-museum': 'indoor',
};
export function assessEnvironment(id, arrival, stay, forecast) {
  const exposure = EXPOSURE[id] || 'unknown', light = daylightAt(arrival + Math.max(0, stay || 0) * MIN / 2);
  const w = forecastAt(forecast || [], arrival), label = weatherLabel(w?.code);
  const wet = !!w && (w.rain > 0 || w.probability >= 60 || (w.code >= 51 && w.code <= 86));
  const storm = !!w && w.code >= 95;
  const windy = !!w && w.gust >= 45;
  const hot = Number.isFinite(w?.feels) && w.feels >= 35, cold = Number.isFinite(w?.feels) && w.feels <= 0;
  const fog = !!w && (w.code === 45 || w.code === 48);
  const notes = []; let score = 0;
  if (light.phase !== 'day') {
    const text = light.phase === 'dawn' ? '日の出前' : light.phase === 'dusk' ? '日没後の薄明' : '夜間';
    notes.push(exposure === 'outdoor' ? text + '・足元に注意' : text);
    if (exposure === 'outdoor') score -= 4;
    if (exposure === 'indoor') score += 2;
  } else if (exposure === 'outdoor') score += 1;
  if (storm || wet || windy || hot || cold || fog) {
    const condition = storm ? '雷雨予報' : windy ? '強風予報' : wet ? '雨・雪の予報' : fog ? '霧の予報' : hot ? '暑さに注意' : '冷え込みに注意';
    notes.unshift(condition + (exposure === 'indoor' ? '・屋内向き' : exposure === 'outdoor' ? (storm ? '・屋外を避ける' : '・屋外は注意') : ''));
    if (exposure === 'outdoor') score -= storm || windy ? 20 : 6;
    if (exposure === 'indoor') score += 5;
    if (exposure === 'mixed') score -= 2;
  }
  if (!notes.length && exposure === 'outdoor') notes.push(timeBand(arrival) === '夕方' ? '夕方の散策向き' : '明るい時間の散策向き');
  if (!notes.length && exposure === 'indoor') notes.push('屋内見学向き');
  if (!w) notes.push('天気予報は取得できていません');
  return { exposure, light, weather: w, weatherLabel: label, score,
    avoid: storm && (exposure === 'outdoor' || exposure === 'mixed'), note: notes.join(' · ') };
}
