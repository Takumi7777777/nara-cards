import test from 'node:test';
import assert from 'node:assert/strict';
import { solarTimes, daylightAt, timeBand, parseForecast, forecastAt, assessEnvironment } from '../core/environment.js';

const jst = s => Date.parse(s + '+09:00');
test('solar phases and time bands follow Japan time', () => {
  const noon = jst('2026-12-18T12:00:00'), s = solarTimes(noon);
  assert.ok(s.dawn < s.sunrise && s.sunrise < noon && noon < s.sunset && s.sunset < s.dusk);
  assert.equal(daylightAt(noon).phase, 'day');
  assert.equal(daylightAt(s.sunset + 60000).phase, 'dusk');
  assert.equal(daylightAt(jst('2026-12-18T22:00:00')).phase, 'night');
  assert.equal(timeBand(jst('2026-12-18T17:00:00')), '夕方');
});
test('forecast is matched to arrival and indoor options are preferred in thunderstorms', () => {
  const hours = parseForecast({ hourly: { time: ['2026-12-18T12:00'], weather_code: [95],
    temperature_2m: [12], apparent_temperature: [10], precipitation: [3], precipitation_probability: [90], wind_gusts_10m: [20] } });
  const t = jst('2026-12-18T12:30:00');
  assert.equal(forecastAt(hours, t).code, 95);
  assert.equal(forecastAt(hours, t + 3600000), null);
  const outdoor = assessEnvironment('sarusawa', t, 10, hours);
  const indoor = assessEnvironment('shiga-naoya-house', t, 10, hours);
  assert.equal(outdoor.avoid, true);
  assert.equal(indoor.avoid, false);
  assert.ok(indoor.score > outdoor.score);
});
test('darkness and missing forecast are made explicit', () => {
  const r = assessEnvironment('ukimido', jst('2026-12-18T22:00:00'), 5, []);
  assert.match(r.note, /夜間/);
  assert.match(r.note, /天気予報は取得できていません/);
  assert.equal(r.weather, null);
});
