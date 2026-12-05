const counters = [
  'dashes',
  'ewgf',
  'tries',
  'tongbal',
  'hellsweep',
  'giwon',
  'jfsr',
  'tju',
  'maxChain',
  'maxStreak',
  'tightEwgf',
  'donate'
];
const trials = ['wave10', 'wave5', 'ewgf20', 'combo10', 'rush30', 'bd10'];
const slots = ['head', 'top', 'arms', 'legs', 'shoes', 'skin'];
const targets = {
  red_head: ['dashes', 10],
  red_top: ['ewgf', 1],
  red_arms: ['both', 1],
  red_legs: ['maxChain', 5],
  red_shoes: ['rush30', 1],
  red_skin: ['days', 3],
  thunder_head: ['dashes', 500],
  thunder_top: ['ewgf', 50],
  thunder_arms: ['maxStreak', 3],
  thunder_skin: ['both', 30],
  master_head: ['dashes', 3000],
  master_top: ['ewgf', 300],
  master_arms: ['maxStreak', 5],
  master_legs: ['maxChain', 20],
  master_shoes: ['maxStreak', 7],
  master_skin: ['tightEwgf', 10],
  devil_head: ['dashes', 10000],
  devil_top: ['ewgf', 1000],
  devil_arms: ['maxStreak', 10],
  devil_legs: ['maxStreak', 20],
  devil_skin: ['days', 30],
  bowl_head: ['donate', 1]
};
const recordItems = ['thunder_legs', 'thunder_shoes', 'devil_shoes'];
const daily = [
  'head_blue',
  'head_gold',
  'top_tank',
  'top_gi',
  'arms_blue',
  'arms_black',
  'legs_black',
  'legs_navy',
  'shoes_white',
  'shoes_red',
  'skin_pale',
  'skin_dark'
].map((k) => 'daily_' + k);
export const items = [...Object.keys(targets), ...recordItems, ...daily];
export const slotOf = (id) => id.split('_')[1];
export function requireValue(ok) {
  if (!ok) throw new RangeError('invalid');
}
export const fields = (obj, keys) =>
  requireValue(
    obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every((k) => keys.includes(k))
  );
const integer = (n) => Number.isSafeInteger(n) && n >= 0;
function date(day, today) {
  requireValue(
    typeof day === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().startsWith(day)
  );
  return day > today ? today : day;
}
export function blank() {
  return {
    life: {
      ...Object.fromEntries(counters.map((k) => [k, 0])),
      trials: Object.fromEntries(trials.map((k) => [k, 0])),
      days: 0,
      giftDay: ''
    },
    ach: {},
    pendingRewards: [],
    fit: Object.fromEntries(slots.map((k) => [k, 'base'])),
    attendance: ''
  };
}
function reserve(p, id, now, day = p.life.days) {
  if (!p.ach[id] && !p.pendingRewards.some((j) => j.id === id))
    p.pendingRewards.push({ id, kind: daily.includes(id) ? 'daily' : 'ach', at: now, day });
}
function applyFit(p, fit) {
  fields(fit, slots);
  for (const [slot, id] of Object.entries(fit)) {
    requireValue(id === 'base' || (items.includes(id) && slotOf(id) === slot));
    if (id === 'base' || p.ach[id]) p.fit[slot] = id;
  }
}
export function importProfile(src, today, now) {
  fields(src, ['life', 'fit', 'ach', 'pendingRewards', 'attendance']);
  const p = blank(),
    l = src.life;
  fields(l, [...counters, 'trials', 'days', 'giftDay']);
  fields(l.trials, trials);
  for (const k of [...counters, 'days']) {
    requireValue(integer(l[k]));
    p.life[k] = l[k];
  }
  for (const k of trials) {
    requireValue(integer(l.trials[k]));
    p.life.trials[k] = l.trials[k];
  }
  p.life.giftDay = l.giftDay === '' ? '' : date(l.giftDay, today);
  p.attendance = src.attendance === '' ? '' : date(src.attendance, today);
  fields(src.ach, items);
  for (const [id, at] of Object.entries(src.ach)) {
    requireValue(integer(at) && at > 0);
    p.ach[id] = at;
  }
  requireValue(Array.isArray(src.pendingRewards) && src.pendingRewards.length <= items.length);
  for (const j of src.pendingRewards) {
    fields(j, ['kind', 'id', 'at', 'day']);
    requireValue(items.includes(j.id) && integer(j.at) && integer(j.day));
    reserve(p, j.id, j.at, j.day);
  }
  applyFit(p, src.fit);
  evaluate(p, now);
  return p;
}
function evaluate(p, now) {
  const l = p.life,
    stats = { ...l, ...l.trials, both: Math.min(l.tongbal, l.hellsweep) };
  for (const [id, [stat, target]] of Object.entries(targets)) if (stats[stat] >= target) reserve(p, id, now);
}
export function validateDelta(d, today) {
  fields(d, ['counts', 'earned', 'claim', 'fit', 'day', 'gift']);
  fields(d.counts, [...counters, ...trials]);
  requireValue(Object.values(d.counts).every((n) => integer(n) && n <= 1e9));
  for (const [list, allowed] of [
    [d.earned, [...Object.keys(targets), ...recordItems]],
    [d.claim, items]
  ])
    requireValue(Array.isArray(list) && list.length <= items.length && list.every((id) => allowed.includes(id)));
  fields(d.fit, slots);
  for (const [k, id] of Object.entries(d.fit))
    requireValue(id === 'base' || (items.includes(id) && slotOf(id) === k));
  const day = d.day === '' ? '' : date(d.day, today);
  requireValue(typeof d.gift === 'boolean' && (!d.gift || !!day));
  return { ...d, day };
}
export function merge(p, d, attend, gift, now, giftRequest) {
  for (const [k, n] of Object.entries(d.counts)) {
    const group = trials.includes(k) ? p.life.trials : p.life;
    group[k] = k.startsWith('max') ? Math.max(group[k], n) : group[k] + n;
    requireValue(integer(group[k]));
  }
  if (attend) {
    p.life.days++;
    if (d.day > p.attendance) p.attendance = d.day;
  }
  if (gift) {
    const pool = daily.filter((id) => !p.ach[id] && !p.pendingRewards.some((j) => j.id === id));
    if (pool.length) {
      reserve(p, pool[Math.floor(Math.random() * pool.length)], now);
      if (giftRequest) p.pendingRewards.at(-1).giftRequest = giftRequest;
    }
    if (d.day > p.life.giftDay) p.life.giftDay = d.day;
  }
  for (const id of d.earned) if (recordItems.includes(id)) reserve(p, id, now);
  evaluate(p, now);
  p.pendingRewards = p.pendingRewards.filter((j) => {
    if (!d.claim.includes(j.id)) return true;
    p.ach[j.id] = now;
    return false;
  });
  applyFit(p, d.fit);
  return p;
}
