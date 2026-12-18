// Regular visitor hours in Japan. Temporary changes still need checking with the venue.
const MIN = 60000;
const HOURS = {
  yoshikien: { open: 540, close: 1020, last: 990, url: 'https://www.pref.nara.lg.jp/n113/39910.html' },
  isuien: { open: 570, close: 990, last: 960, weekly: 2, url: 'https://www.isuien.or.jp/access' },
  'shiga-naoya-house': { open: 570, close: 990, last: 960, url: 'https://www.naragakuen.jp/sgnoy/info/' },
  'irie-photo-museum': { open: 570, close: 1020, last: 990, weekly: 1, url: 'https://naracmp.jp/' },
  futaiji: { open: 540, close: 1020, last: 1010, url: 'https://narashikanko.or.jp/en/spot/detail_10016.html' },
};
// Cabinet Office national holidays, including substitute holidays.
const HOLIDAYS = new Set([
  ...['01-01','01-12','02-11','02-23','03-20','04-29','05-03','05-04','05-05','05-06','07-20','08-11','09-21','09-22','09-23','10-12','11-03','11-23'].map(d => '2026-' + d),
  ...['01-01','01-11','02-11','02-23','03-21','03-22','04-29','05-03','05-04','05-05','07-19','08-11','09-20','09-23','10-11','11-03','11-23'].map(d => '2027-' + d),
]);
const dateKey = d => d.toISOString().slice(0, 10);
const holiday = d => /^(2026|2027)-/.test(dateKey(d)) ? HOLIDAYS.has(dateKey(d)) : null;
const hhmm = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const shifted = (d, days) => new Date(d.getTime() + days * 86400000);

// true means a regular closure, null means the holiday calendar needs checking.
function weeklyClosed(d, weekday) {
  const day = d.getUTCDay();
  if (day === weekday) {
    const h = holiday(d);
    return h === null ? null : !h;
  }
  if (day === 0 || day === 6) return false;
  const daysSince = (day - weekday + 7) % 7;
  if (daysSince > 4) return false;
  const regularDay = shifted(d, -daysSince), h = holiday(regularDay);
  if (h === false) return false;
  for (let i = 1; i < daysSince; i++) {
    const prior = shifted(regularDay, i);
    if (prior.getUTCDay() !== 0 && prior.getUTCDay() !== 6 && holiday(prior) !== true) return false;
  }
  return h === null || holiday(d) === null ? null : !holiday(d);
}

export function openingStatus(id, arrival = Date.now(), stay = 0) {
  const rule = HOURS[id];
  const result = (kind, label, detail, url = rule?.url) => ({ kind, label, detail, url });
  if (!rule) return result('unknown', id === 'kyobate-station' ? '駅・併設施設は要確認' : '屋外・通行状況は要確認', '現地の案内をご確認ください。');
  if (!Number.isFinite(arrival) || !Number.isFinite(stay) || stay < 0) return result('unknown', '要確認', '公式案内をご確認ください。');
  // A shifted UTC date gives Japan's calendar date and time regardless of the device timezone.
  const d = new Date(arrival + 9 * 60 * MIN), key = dateKey(d);
  const month = d.getUTCMonth() + 1, day = d.getUTCDate();
  const minute = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const hours = `${hhmm(rule.open)}〜${hhmm(rule.close)}（受付 ${hhmm(rule.last)}まで）`;
  if (id === 'irie-photo-museum' && key >= '2026-09-28' && key <= '2027-03-15')
    return result('closed', '改修休館中', '2027年3月15日まで改修休館の予定です。');
  if (id === 'yoshikien' && month === 2 && day >= 24)
    return result('closed', '休園日', '2月24日〜月末は休園です。');
  if (id === 'shiga-naoya-house' && ((month === 12 && day >= 28) || (month === 1 && day <= 5)))
    return result('closed', '年末年始の休館日', '12月28日〜1月5日は休館です。');
  if (minute < rule.open || minute > rule.last) return result('closed', '受付時間外', hours);
  if (minute + stay > rule.close) return result('closed', '滞在中に閉館予定', hours);
  if (rule.weekly != null) {
    const closed = weeklyClosed(d, rule.weekly);
    if (closed === true) return result('closed', '休園・休館日', '祝日による振替を含む通常の休業日です。');
    if (closed === null) return result('unknown', '休業日は要確認', hours);
  }
  if (id === 'irie-photo-museum' && d.getUTCDay() >= 1 && d.getUTCDay() <= 5 && holiday(shifted(d, -1)) === true)
    return result('closed', '休館日', '休日の翌日が平日の場合は休館です。');
  if (id === 'irie-photo-museum' && ((month === 12 && day >= 25) || (month === 1 && day <= 5)))
    return result('unknown', '年末年始は要確認', '公式案内で休館日をご確認ください。');
  if (id === 'isuien' && ((month === 12 && day >= 20) || (month === 1 && day <= 20) || (month === 9 && day >= 20)))
    return result('unknown', '庭園整備期間は要確認', '年末年始・9月下旬に整備休園があります。');
  if (id === 'irie-photo-museum' && key < '2026-09-28')
    return result('unknown', '開館状況は要確認', '展示替えなどで休館する場合があります。');
  return result('open', '開館時間内の見込み', hours + '。臨時休館は公式案内をご確認ください。');
}
