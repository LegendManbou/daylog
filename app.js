'use strict';
/* DayLog — 1日の記録タイマー
 * 開始・終了の「時刻」を保存するので、アプリを閉じても画面を消しても時間はズレない。 */

const KEY = 'daylog.v1';
const MIN = 60000, HOUR = 3600000, DAYMS = 86400000;
const PXH = 64; // タイムライン 1時間あたりの高さ(px)
const PALETTE = ['#5B8CFF', '#FF6B6B', '#2EC4B6', '#FFB020', '#9B5DE5', '#00A6FB', '#F15BB5', '#7BC950', '#FF8C42', '#E07A5F', '#3D9970', '#C0A16B'];
const BREAK_ID = 'break', SLEEP_ID = 'sleep';
const SYS = [
  { id: BREAK_ID, name: '休憩', color: '#94A3B8', system: true },
  { id: SLEEP_ID, name: '睡眠', color: '#6366F1', system: true },
];
const GOALS = [0, 15, 30, 45, ...Array.from({ length: 19 }, (_, i) => 60 + i * 30)]; // なし・15〜45分・1時間〜10時間（30分きざみ）
const AIS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
];
const SYNC_KEY = 'daylog.sync', GIST_FILE = 'daylog.json'; // 同期設定（トークン）はバックアップに入れないよう別キーに保存
const POMO_OPTS = { work: [15, 20, 25, 30, 45, 50, 60], short: [3, 5, 10], long: [10, 15, 20, 30], every: [2, 3, 4, 5, 6] };
const VIDEOS = {
  5: [
    { id: '40tPuU6jrgQ', t: '波の音とリラックス音楽', ch: 'Tick Tock Countdown Timer' },
    { id: 'zBbhaqCSTnw', t: 'Lo-Fi・シャボン玉と蝶', ch: 'Chill Countdown Timers' },
    { id: 'wbQY3aOX31U', t: 'リラックス音楽＋アラーム', ch: 'Better Timers' },
  ],
  10: [
    { id: 'yxu0qHbG_2c', t: 'リラックス音楽', ch: 'Tick Tock Countdown Timer' },
    { id: 'KNdjMEcG0mw', t: 'やわらかいアンビエント', ch: 'Chill Countdown Timers' },
    { id: 'Zi25gUmfsio', t: 'リラックス音楽＋アラーム', ch: 'Better Timers' },
  ],
  15: [
    { id: 'SDXGjgi7r_o', t: '禅ミュージック', ch: 'Tick Tock Countdown Timer' },
    { id: 'sasjlpt7zWM', t: 'リラックス音楽', ch: 'Chill Countdown Timers' },
    { id: 'nipO4XWtHaw', t: 'リラックス音楽＋アラーム', ch: 'Better Timers' },
  ],
};
const DEFAULT_PROMPT =
`以下は私の1日（0:00〜24:00）の時間の使い方の記録です。「空白」は何も記録していない時間です。「：」のあとは、そのとき何をしたかのメモです。
この記録をもとに、次の3点をフィードバックしてください。
1. 良かった点
2. 改善点（特に空白時間・休憩の取り方・睡眠・集中が続いた時間帯、目標やタスクに対して足りなかったこと）
3. 最終ゴールに近づくための、今日の具体的な時間割の提案`;
const DEFAULT_PROMPT_WEEK =
`以下は私の1週間の時間の使い方の記録です。「空白」は何も記録していない時間です。「：」のあとは、そのとき何をしたかのメモです。
この記録をもとに、次の3点をフィードバックしてください。
1. この1週間の傾向（よくできた日とそうでない日の違い、睡眠との関係など）
2. 目標・タスクに対しての達成度と、足りなかった原因
3. 最終ゴールから逆算した、来週の具体的な改善プラン`;

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const WD = '日月火水木金土';
function dayStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function addDays(ds, n) { const d = new Date(ds); d.setDate(d.getDate() + n); return d.getTime(); }
function weekStart(ds) { const d = new Date(ds); return addDays(dayStart(ds), -((d.getDay() + 6) % 7)); } // 月曜はじまり
const weekDays = ws => [0, 1, 2, 3, 4, 5, 6].map(i => addDays(ws, i));
function hm(t, ds) { if (ds != null && t >= addDays(ds, 1)) return '24:00'; const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function dur(ms) { const m = Math.floor(ms / MIN), h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? `${h}時間${mm}分` : `${h}時間`) : `${mm}分`; }
function clock(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; }
function mmss(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }
function dateLabel(ds) { const d = new Date(ds); return `${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`; }
function md(ds) { const d = new Date(ds); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; }
function isoDate(ds) { const d = new Date(ds); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function today() { return dayStart(Date.now()); }
function vibrate(p = 12) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } }
const isSys = id => SYS.some(x => x.id === id);
const okKey = k => /^(y\d{4}|m\d{4}-\d{2}|[wd]\d{4}-\d{2}-\d{2})$/.test(k);

/* ---------- 期間（1年・1か月・1週間・1日。カレンダー通り） ---------- */
const LV = { y: '1年', m: '1か月', w: '1週間', d: '1日' };
const LV_NOW = { y: '今年', m: '今月', w: '今週', d: '今日' };
const LV_PREV = { y: '去年', m: '先月', w: '先週', d: '昨日' };
function pStart(lv, t) {
  const d = new Date(dayStart(t));
  if (lv === 'y') return new Date(d.getFullYear(), 0, 1).getTime();
  if (lv === 'm') return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  if (lv === 'w') return weekStart(t);
  return d.getTime();
}
function pAdd(lv, ps, n) {
  const d = new Date(ps);
  if (lv === 'y') d.setFullYear(d.getFullYear() + n);
  else if (lv === 'm') d.setMonth(d.getMonth() + n);
  else d.setDate(d.getDate() + (lv === 'w' ? 7 : 1) * n);
  return d.getTime();
}
function pKey(lv, ps) {
  const d = new Date(ps);
  return lv === 'y' ? 'y' + d.getFullYear() : lv === 'm' ? `m${d.getFullYear()}-${pad(d.getMonth() + 1)}` : lv + isoDate(ps);
}
function pLabel(lv, ps) {
  const d = new Date(ps);
  if (lv === 'y') return `${d.getFullYear()}年`;
  if (lv === 'm') return `${d.getFullYear()}年${d.getMonth() + 1}月`;
  if (lv === 'w') return `${md(ps)}〜${md(addDays(ps, 6))}`;
  return dateLabel(ps);
}

/* ---------- state ---------- */
function fresh() {
  return {
    v: 2, subjects: SYS.map(x => ({ ...x })), entries: [], prompt: DEFAULT_PROMPT, promptWeek: DEFAULT_PROMPT_WEEK,
    video: { 5: 0, 10: 0, 15: 0 }, lastSubject: null, lastBackup: null, backupSnooze: 0,
    pomo: { on: false, work: 25, short: 5, long: 15, every: 4 },
    goal: { text: '', deadline: null }, plans: {}, carryDone: {},
  };
}
/* 壊れた／書き換えられたデータで画面が落ちないように整える */
function sanitize(d) {
  const okColor = c => typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c);
  const okId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v); // HTMLに埋め込むIDは英数字のみ許可
  const s = Object.assign(fresh(), d);
  s.subjects = d.subjects.filter(x => x && okId(x.id) && typeof x.name === 'string')
    .map(x => ({
      ...x, name: x.name.slice(0, 40), color: okColor(x.color) ? x.color : '#64748B',
      goal: Number.isInteger(x.goal) && x.goal >= 0 && x.goal <= 1440 ? x.goal : 0,
      system: isSys(x.id) || undefined,
    }));
  for (const sys of SYS) if (!s.subjects.some(x => x.id === sys.id)) s.subjects.push({ ...sys });
  // 2000年〜現在+1年の範囲だけ（極端な値だと日数ループで固まるため）
  const okT = t => Number.isFinite(t) && t > 946684800000 && t < Date.now() + 366 * DAYMS;
  s.entries = d.entries.filter(e => e && okId(e.id) && okId(e.subjectId) && okT(e.start) && (e.end == null ? e.start <= Date.now() + 10 * MIN : okT(e.end) && e.end > e.start))
    .map(e => {
      const x = { ...e };
      if (x.end != null || !Number.isFinite(x.plannedEnd)) delete x.plannedEnd;
      if (x.mins != null) x.mins = Number.isInteger(+x.mins) && +x.mins > 0 && +x.mins <= 60 ? +x.mins : undefined;
      if (x.end != null || !Number.isFinite(x.pomoEnd)) delete x.pomoEnd;
      if (!okId(x.pomoResume)) delete x.pomoResume;
      if (!(Number.isInteger(x.pomoN) && x.pomoN > 0)) delete x.pomoN;
      if (typeof x.note === 'string' && x.note.trim()) x.note = x.note.trim().slice(0, 200); else delete x.note;
      return x;
    });
  const run = s.entries.filter(e => e.end == null);
  // 記録中は1つだけ：いちばん新しく始めたものを残し、ほかは次の開始時刻で終える
  run.sort((a, b) => a.start - b.start).slice(0, -1).forEach((e, i) => { e.end = Math.max(e.start + 1000, Math.min(Date.now(), run[i + 1].start)); delete e.plannedEnd; delete e.pomoEnd; });
  if (typeof s.prompt !== 'string') s.prompt = DEFAULT_PROMPT;
  if (typeof s.promptWeek !== 'string') s.promptWeek = DEFAULT_PROMPT_WEEK;
  const v = s.video && typeof s.video === 'object' ? s.video : {};
  s.video = {};
  for (const m of [5, 10, 15]) s.video[m] = Number.isInteger(v[m]) && v[m] >= -1 && v[m] < VIDEOS[m].length ? v[m] : 0;
  if (!okId(s.lastSubject) || isSys(s.lastSubject)) s.lastSubject = null;
  if (!okId(s.lastTaskSub)) s.lastTaskSub = null;
  if (!Number.isFinite(s.lastBackup)) s.lastBackup = null;
  if (!Number.isFinite(s.backupSnooze)) s.backupSnooze = 0;
  const p = s.pomo && typeof s.pomo === 'object' ? s.pomo : {};
  const pick = (k, d) => POMO_OPTS[k].includes(+p[k]) ? +p[k] : d;
  s.pomo = { on: p.on === true, work: pick('work', 25), short: pick('short', 5), long: pick('long', 15), every: pick('every', 4) };
  const g = s.goal && typeof s.goal === 'object' ? s.goal : {};
  s.goal = { text: typeof g.text === 'string' ? g.text.slice(0, 200) : '', deadline: Number.isFinite(g.deadline) ? g.deadline : null };
  const plans = {};
  if (s.plans && typeof s.plans === 'object') for (const [k, pl] of Object.entries(s.plans)) {
    if (!okKey(k) || !pl || typeof pl !== 'object') continue;
    plans[k] = {
      goal: typeof pl.goal === 'string' ? pl.goal.slice(0, 200) : '',
      tasks: (Array.isArray(pl.tasks) ? pl.tasks : []).filter(t => t && okId(t.id) && typeof t.text === 'string' && t.text.trim()).slice(0, 100)
        .map(t => ({ id: t.id, text: t.text.trim().slice(0, 200), done: t.done === true, ...(okId(t.subjectId) ? { subjectId: t.subjectId } : {}), ...(t.carried === true ? { carried: true } : {}), ...(okKey(t.from) ? { from: t.from } : {}) })),
    };
  }
  s.plans = plans;
  const cd = {};
  if (s.carryDone && typeof s.carryDone === 'object') for (const k of Object.keys(s.carryDone)) if (okKey(k)) cd[k] = true;
  s.carryDone = cd;
  delete s.savedAt;
  return s;
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.subjects) && Array.isArray(s.entries)) return sanitize(s);
  } catch (e) { }
  // 読めないデータでも上書きで消さないよう、別の名前で残しておく
  try { const raw = localStorage.getItem(KEY); if (raw && raw !== 'null') localStorage.setItem(KEY + '.corrupt-' + Date.now(), raw); } catch (e) { }
  return fresh();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('保存できませんでした（ブラウザの容量／プライベートモードを確認）'); }
  scheduleSync();
}
// ブラウザが容量不足のときに記録を勝手に消さないよう、永続保存をお願いしておく
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }

let view = 'home';
let viewDay = today();
let lineMode = 'day'; // 'day' | 'week'
let lineScrolled = false;

const subj = id => S.subjects.find(s => s.id === id) || { id, name: '（削除した科目）', color: '#64748B' };
const userSubjects = () => S.subjects.filter(s => !s.system && !s.deleted);
const running = () => S.entries.find(e => e.end == null);

/* 休憩が予定時刻を過ぎていたら、その時刻で終了扱いにする。
 * ポモドーロ中は「集中が終わったら休憩へ」「休憩が終わったら作業へ」を自動で切り替える。 */
let pomoEvent = null;
const subjAlive = id => S.subjects.some(s => s.id === id && !s.deleted);
function settle() {
  pomoEvent = null;
  let changed = false;
  for (let guard = 0; guard < 4; guard++) {
    const r = running(); if (!r) break;
    const now = Date.now();
    if (r.plannedEnd && now >= r.plannedEnd) {
      const t = r.plannedEnd; r.end = t; delete r.plannedEnd; changed = true;
      // 作業への自動復帰は、アプリを見ているときだけ（離れている間に勝手に記録を作らない）
      if (r.pomoResume && !isSys(r.pomoResume) && S.pomo.on && !document.hidden && now - t < 90000 && subjAlive(r.pomoResume)) {
        S.entries.push({ id: uid(), subjectId: r.pomoResume, start: t, end: null, pomoEnd: t + S.pomo.work * MIN, pomoN: (r.pomoN || 0) + 1 });
        pomoEvent = 'work';
      } else pomoEvent = 'breakEnd';
      continue;
    }
    if (r.pomoEnd && now >= r.pomoEnd) {
      const t = r.pomoEnd; r.end = t; delete r.pomoEnd; changed = true;
      const n = r.pomoN || 1, long = n % S.pomo.every === 0, len = long ? S.pomo.long : S.pomo.short;
      S.entries.push({ id: uid(), subjectId: BREAK_ID, start: t, end: null, plannedEnd: t + len * MIN, mins: len, pomoResume: r.subjectId, pomoN: n });
      pomoEvent = long ? 'long' : 'short';
      continue;
    }
    break;
  }
  if (changed) save();
  return changed;
}
/* 連続記録日数（休憩・睡眠以外を1分以上記録した日が何日続いているか） */
function streak() {
  const days = new Set();
  for (const e of S.entries) {
    if (isSys(e.subjectId)) continue;
    const end = e.end ?? Date.now(); if (end - e.start < MIN) continue;
    for (let d = dayStart(e.start); d < end; d = addDays(d, 1))
      if (Math.min(end, addDays(d, 1)) - Math.max(e.start, d) >= MIN) days.add(d); // その日に1分以上あるときだけ数える
  }
  let d = today(), n = 0;
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return { n, todayDone: days.has(today()) };
}
function stopRunning(t = Date.now()) {
  const r = running(); if (!r) return null;
  r.end = t; delete r.plannedEnd;
  if (r.end - r.start < 10000) S.entries = S.entries.filter(e => e !== r); // 誤タップ(10秒未満)は記録しない
  return r;
}
/* 終わった科目にメモを書けるか */
const canMemo = e => e && e.end != null && S.entries.includes(e) && !isSys(e.subjectId) && e.end - e.start >= MIN;
function offerMemo(e, msg) {
  snack(msg, '📝 メモを書く', () => { const x = S.entries.find(z => z.id === e.id); if (x) entrySheet(x, null, null, true); });
}
function toggleSubject(id) {
  const before = running(); settle();
  const r = running(), now = Date.now();
  // 休憩が終わった瞬間に押したとき、自動で再開した作業を止めてしまわないようにする
  if (r && r !== before && r.subjectId === id) { vibrate(); save(); render(); return; }
  if (r && r.subjectId === id && !r.plannedEnd) {
    const f = stopRunning(now);
    if (id === SLEEP_ID) toast('おはようございます ☀');
    else if (canMemo(f)) offerMemo(f, `${subj(id).name} を停止（${dur(f.end - f.start)}）`);
    else toast(`${subj(id).name} を停止`);
  } else {
    const prev = stopRunning(now);
    const e = { id: uid(), subjectId: id, start: now, end: null };
    // ポモドーロの休憩中に同じ科目を押して戻ったときは回数を引き継ぐ（長い休憩が来るように）
    if (!isSys(id) && S.pomo.on) { e.pomoEnd = now + S.pomo.work * MIN; e.pomoN = prev && prev.subjectId === BREAK_ID && prev.pomoResume === id ? (prev.pomoN || 0) + 1 : 1; unlockAudio(); }
    S.entries.push(e);
    if (!isSys(id)) S.lastSubject = id;
    const msg = id === SLEEP_ID ? 'おやすみなさい 🌙' : `${subj(id).name} を開始`;
    if (canMemo(prev)) offerMemo(prev, `${msg}（${subj(prev.subjectId).name} にメモ？）`); else toast(msg);
  }
  vibrate(); save(); render();
}
function startBreak(min) {
  settle();
  const now = Date.now();
  const prev = stopRunning(now);
  S.entries.push({ id: uid(), subjectId: BREAK_ID, start: now, end: null, plannedEnd: now + min * MIN, mins: min });
  vibrate(); save(); render();
  if (canMemo(prev)) offerMemo(prev, `${min}分休憩（${subj(prev.subjectId).name} にメモ？）`);
  openVideo(min);
}
function openVideo(min) {
  const v = VIDEOS[min] && VIDEOS[min][S.video[min]];
  if (v) window.open('https://www.youtube.com/watch?v=' + v.id, '_blank', 'noopener');
}

/* 手入力・編集：重なった他の記録は切り詰める（新しい方を優先） */
function commit(e) {
  const E = x => x.end == null ? Infinity : x.end;
  const eEnd = E(e), out = [];
  for (const o of S.entries) {
    if (o.id === e.id) continue;
    const os = o.start, oe = E(o);
    if (oe <= e.start || os >= eEnd) { out.push(o); continue; }
    let kept = false;
    if (os < e.start) { const p = { ...o, end: e.start }; delete p.plannedEnd; if (p.end - p.start >= 10000) { out.push(p); kept = true; } }
    if (oe > eEnd) { const p = { ...o, id: kept ? uid() : o.id, start: eEnd }; if (E(p) - p.start >= 10000) out.push(p); }
  }
  out.push(e);
  S.entries = out.sort((a, b) => a.start - b.start);
  save();
}
/* 消す・上書きする操作は、あとから「元に戻す」ができるようにする */
function undoable(msg, fn, onUndo) {
  const snap = JSON.stringify(S);
  fn();
  const after = JSON.stringify(S);
  snack(msg, '元に戻す', () => {
    // そのあとに別の操作（タイマー開始・チェックなど）があれば、それを消さないよう戻さない
    if (JSON.stringify(S) !== after) { toast('そのあとの操作があるため元に戻せません'); return; }
    S = sanitize(JSON.parse(snap)); if (onUndo) onUndo(); save(); closeSheet(); render(); toast('元に戻しました');
  }, 8000);
}

/* 1日分の区間（0:00〜24:00 で切り取り）と空白 */
function daySegments(ds) {
  const de = addDays(ds, 1), now = Date.now(), lim = Math.min(de, now);
  const segs = S.entries
    .map(e => ({ e, a: Math.max(e.start, ds), b: Math.min(e.end ?? now, de) }))
    .filter(s => s.b > s.a).sort((x, y) => x.a - y.a);
  const gaps = []; let cur = ds;
  for (const s of segs) { if (s.a > cur) gaps.push({ a: cur, b: s.a }); cur = Math.max(cur, s.b); }
  if (lim > cur) gaps.push({ a: cur, b: lim });
  return { segs, gaps, ds, de, lim };
}
function totals(ds) {
  const { segs, gaps } = daySegments(ds);
  const m = new Map();
  for (const s of segs) m.set(s.e.subjectId, (m.get(s.e.subjectId) || 0) + (s.b - s.a));
  const blank = gaps.reduce((a, g) => a + g.b - g.a, 0);
  const rec = [...m.values()].reduce((a, b) => a + b, 0);
  return { list: [...m.entries()].sort((a, b) => b[1] - a[1]), blank, rec };
}
function weekTotals(ws) {
  const m = new Map(); let blank = 0, rec = 0, n = 0;
  for (const d of weekDays(ws)) {
    if (d > today()) break;
    n++; const t = totals(d);
    t.list.forEach(([id, ms]) => m.set(id, (m.get(id) || 0) + ms));
    blank += t.blank; rec += t.rec;
  }
  return { list: [...m.entries()].sort((a, b) => b[1] - a[1]), blank, rec, n };
}
const studyTime = list => list.filter(([id]) => !isSys(id)).reduce((a, x) => a + x[1], 0);

/* ---------- AI 用コピー文 ---------- */
function dayLines(ds) {
  const { segs, gaps } = daySegments(ds);
  const isT = ds === today();
  return [
    ...segs.map(s => ({ a: s.a, b: s.b, name: subj(s.e.subjectId).name, note: s.e.note, live: s.e.end == null && isT })),
    ...gaps.map(g => ({ a: g.a, b: g.b, name: '空白' })),
  ].filter(i => i.b - i.a >= MIN).sort((x, y) => x.a - y.a)
    .map(i => `${hm(i.a, ds)}-${i.live ? '現在' : hm(i.b, ds)}　${i.name}（${dur(i.b - i.a)}）${i.note ? '：' + i.note : ''}`);
}
function goalText(id, ms, days = 1) {
  const g = (subj(id).goal || 0) * days * MIN;
  return g ? `（目標 ${dur(g)}・${Math.floor(ms / g * 100)}%）` : '';
}
/* AI用コピーに入れる目標とタスク（kind: 'd' = その日 / 'w' = その週） */
function taskLine(t) { const s = subjOf(t); return `${t.done ? '✓' : '□'} ${t.text}${s ? `［${s.name}］` : ''}${t.carried ? '（次へ繰り越し）' : ''}`; }
function planText(ds, kind) {
  const L = [];
  if (S.goal.text) L.push(`最終ゴール：${S.goal.text}${S.goal.deadline ? `（期限 ${isoDate(S.goal.deadline)}・${leftText()}）` : ''}`);
  const ups = kind === 'w' ? ['y', 'm', 'w'] : ['y', 'm', 'w', 'd'];
  for (const lv of ups) { const g = plan(pKey(lv, pStart(lv, ds))).goal; if (g) L.push(`${LV[lv]}の目標：${g}`); }
  const sec = [];
  if (L.length) sec.push(`■ 目標\n${L.join('\n')}`);
  const own = plan(pKey(kind, pStart(kind, ds))).tasks;
  if (own.length) sec.push(`■ ${kind === 'w' ? 'この週' : 'この日'}のタスク（${own.filter(t => t.done).length}/${own.length} 完了）\n${own.map(taskLine).join('\n')}`);
  if (kind === 'w') {
    const days = weekDays(ds).filter(d => d <= today()).map(d => { const ts = plan(pKey('d', d)).tasks; return ts.length ? `【${md(d)}】${ts.filter(t => t.done).length}/${ts.length} 完了\n${ts.map(taskLine).join('\n')}` : ''; }).filter(Boolean);
    if (days.length) sec.push(`■ 毎日のタスク\n${days.join('\n')}`);
  }
  return sec.length ? '\n\n' + sec.join('\n\n') : '';
}
function buildCopy(ds) {
  const isToday = ds === today();
  const lines = dayLines(ds);
  const t = totals(ds);
  const sum = t.list.map(([id, ms]) => `${subj(id).name}：${dur(ms)}${goalText(id, ms)}`);
  sum.push(`空白：${dur(t.blank)}`);
  const head = `■ ${isoDate(ds)}(${WD[new Date(ds).getDay()]}) の記録${isToday ? `（${hm(Date.now())} 時点）` : ''}`;
  return `${S.prompt.trim()}\n\n${head}\n${lines.length ? lines.join('\n') : '（記録なし）'}\n\n■ 合計\n${sum.join('\n')}\n勉強など（休憩・睡眠以外）：${dur(studyTime(t.list))} ／ 空白：${dur(t.blank)}${planText(ds, 'd')}`;
}
function buildWeekCopy(ws) {
  const t = weekTotals(ws);
  const days = weekDays(ws).filter(d => d <= today());
  const body = days.map(d => { const l = dayLines(d); return `【${md(d)}】\n${l.length ? l.join('\n') : '（記録なし）'}`; }).join('\n\n');
  const sum = t.list.map(([id, ms]) => `${subj(id).name}：${dur(ms)}（1日平均 ${dur(ms / Math.max(1, t.n))}）${goalText(id, ms, t.n)}`);
  sum.push(`空白：${dur(t.blank)}`);
  return `${S.promptWeek.trim()}\n\n■ ${isoDate(ws)}〜${isoDate(addDays(ws, 6))} の記録（${t.n}日分）\n\n${body}\n\n■ 1週間の合計\n${sum.join('\n')}\n勉強など（休憩・睡眠以外）：${dur(studyTime(t.list))}${planText(ws, 'w')}`;
}
function copySync(text) {
  const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.fontSize = '16px';
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
  ta.remove(); return ok;
}
// iPhone は await のあとだとタップ扱いにならず失敗するので、先に同期のコピーを試す
async function copyText(text) {
  if (copySync(text)) return true;
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}

/* ---------- render ---------- */
function render() {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + view));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.v === view));
  if (view === 'home') renderHome();
  if (view === 'line') lineMode === 'week' ? renderWeek() : renderLine();
  if (view === 'set') renderSet();
  if (view === 'goal') renderGoal();
}
/* 裏で起きる再描画（時間切れ・日付の変わり目・同期など）は、入力中の文字やキーボードを消さないように待つ */
function bgRender() {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.view')) return;
  render();
}

function dayPre(t) { const n = Math.round((today() - dayStart(t)) / DAYMS); return n <= 0 ? '' : n === 1 ? '昨日の ' : md(dayStart(t)) + ' '; }
function nowCardHTML() {
  const r = running(), now = Date.now();
  if (r && r.plannedEnd) {
    const total = r.plannedEnd - r.start, left = r.plannedEnd - now;
    const pomo = r.pomoResume && S.pomo.on && subjAlive(r.pomoResume);
    return `<div class="now live" style="--c:${subj(BREAK_ID).color}">
      <div class="lbl"><span class="dot"></span>${pomo ? `🍅 ${r.pomoN || 1}回目のあとの休憩` : '休憩中'}（${r.mins || Math.round(total / MIN)}分）</div>
      <div class="big" id="tick">${mmss(left)}</div>
      <div class="meta">${hm(r.start)} から ・ ${hm(r.plannedEnd)} に${pomo ? `「${esc(subj(r.pomoResume).name)}」を自動で再開` : '自動で終了'}</div>
      <div class="prog"><i id="tickbar" style="width:${Math.min(100, (now - r.start) / total * 100)}%"></i></div>
      <div class="row">${VIDEOS[r.mins] && VIDEOS[r.mins][S.video[r.mins]] ? `<button class="btn" data-act="video" data-m="${r.mins}">▶ 動画を開く</button>` : ''}<button class="btn ${pomo ? 'go' : 'stop'}" data-act="stop">${pomo ? '作業に戻る' : '休憩を終える'}</button></div>
    </div>`;
  }
  if (r && r.pomoEnd) {
    const s = subj(r.subjectId), total = r.pomoEnd - r.start;
    return `<div class="now live" style="--c:${s.color}">
      <div class="lbl"><span class="dot"></span>🍅 ポモドーロ ${r.pomoN || 1}回目・集中</div>
      <div class="name">${esc(s.name)}</div>
      <div class="big" id="tick">${mmss(r.pomoEnd - now)}</div>
      <div class="meta">${hm(r.start)} から ・ ${hm(r.pomoEnd)} に休憩へ${r.note ? ` ・ ${esc(r.note)}` : ''}</div>
      <div class="prog"><i id="tickbar" style="width:${Math.min(100, (now - r.start) / total * 100)}%"></i></div>
      <div class="row"><button class="btn" data-act="edit" data-id="${r.id}">📝 メモ</button><button class="btn stop" data-act="stop">■ 停止</button></div>
    </div>`;
  }
  if (r && r.subjectId === SLEEP_ID) {
    return `<div class="now live" style="--c:${subj(SLEEP_ID).color}">
      <div class="lbl"><span class="dot"></span>睡眠中</div>
      <div class="big" id="tick">${clock(now - r.start)}</div>
      <div class="meta">${dayPre(r.start)}${hm(r.start)} に就寝</div>
      ${now - r.start > 14 * HOUR ? `<div class="warn">14時間以上つづいています。起床を押し忘れていたら「時間を直す」で直せます。</div>` : ''}
      <div class="row">${now - r.start > 14 * HOUR ? `<button class="btn" data-act="fixLong" data-id="${r.id}">時間を直す</button>` : ''}<button class="btn go" data-act="stop">☀ おはよう（起床）</button></div>
    </div>`;
  }
  if (r) {
    const s = subj(r.subjectId), long = now - r.start > 3 * HOUR;
    return `<div class="now live" style="--c:${s.color}">
      <div class="lbl"><span class="dot"></span>記録中</div>
      <div class="name">${esc(s.name)}</div>
      <div class="big" id="tick">${clock(now - r.start)}</div>
      <div class="meta">${dayPre(r.start)}${hm(r.start)} から${r.note ? ` ・ ${esc(r.note)}` : ''}</div>
      ${long ? `<div class="warn">3時間以上つづいています。止め忘れていたら「時間を直す」で終了時刻を直せます。</div>` : ''}
      <div class="row">${long ? `<button class="btn" data-act="fixLong" data-id="${r.id}">時間を直す</button>` : `<button class="btn" data-act="edit" data-id="${r.id}">📝 メモ</button>`}<button class="btn stop" data-act="stop">■ 停止</button></div>
    </div>`;
  }
  const last = S.entries.filter(e => e.end != null).sort((a, b) => b.end - a.end)[0];
  const lastSub = S.lastSubject && !subj(S.lastSubject).deleted && S.subjects.some(s => s.id === S.lastSubject) ? subj(S.lastSubject) : null;
  return `<div class="now">
    <div class="lbl">記録していません</div>
    <div class="big" id="tick" style="color:var(--sub)">${last && last.end > today() - 12 * HOUR ? clock(now - last.end) : '--:--'}</div>
    <div class="meta">${last ? `空白の時間（${hm(last.end)} に最後の記録が終了）` : '下の科目をタップすると記録が始まります'}</div>
    ${lastSub ? `<div class="row"><button class="btn go" data-act="toggle" data-id="${lastSub.id}">▶ ${esc(lastSub.name)} を再開</button></div>` : ''}
  </div>`;
}

function barHTML(ds) {
  const { segs } = daySegments(ds), W = 24 * HOUR, isT = ds === today();
  const bars = segs.map(s => `<i style="left:${(s.a - ds) / W * 100}%;width:${(s.b - s.a) / W * 100}%;--c:${subj(s.e.subjectId).color}"></i>`).join('');
  const nowM = isT ? `<b style="left:calc(${(Date.now() - ds) / W * 100}% - 1px)"></b>` : '';
  return `<div class="bar">${bars}${nowM}</div>`;
}
function stripHTML(ds) {
  return `<button class="strip" data-act="tab" data-v="line" data-today="1">${barHTML(ds)}<div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></button>`;
}

function totalsHTML(list, blank, days = 1) {
  if (!list.length) return `<div class="tot"><div class="note">まだ記録がありません</div></div>`;
  const max = Math.max(blank, ...list.map(x => x[1]));
  const row = (name, color, ms, extra = '', cls = '') => `<div class="r ${cls}"><span class="nm"><span class="dot" style="--c:${color}"></span>${esc(name)}</span><span class="bar"><i style="width:${ms / max * 100}%;--c:${color}"></i></span><span class="v">${dur(ms)}${extra}</span></div>`;
  return `<div class="tot">${list.map(([id, ms]) => {
    const g = (subj(id).goal || 0) * days * MIN;
    return row(subj(id).name, subj(id).color, ms, g ? `<small> / ${dur(g)}${ms >= g ? ' ✓' : ''}</small>` : '');
  }).join('')}${row('空白', 'var(--faint)', blank, '', 'blank')}</div>`;
}

function backupDue() {
  if (!S.entries.length || Date.now() < (S.backupSnooze || 0)) return null;
  const base = S.lastBackup || S.entries.reduce((a, e) => Math.min(a, e.start), Infinity);
  const days = Math.floor((Date.now() - base) / DAYMS);
  return days >= 7 ? { days, never: !S.lastBackup } : null;
}

function renderHome() {
  const r = running(), t = today();
  const tot = totals(t);
  const byId = Object.fromEntries(tot.list);
  const subs = userSubjects();
  const bk = backupDue();
  const st = streak();
  $('#v-home').innerHTML = `
    <header class="top">
      <div><div class="date">${dateLabel(t)}${st.n ? ` <span class="streak ${st.todayDone ? '' : 'pending'}" title="${st.todayDone ? '連続記録' : '今日も記録すると連続がつながります'}">🔥 ${st.n}日連続</span>` : ''}</div><h1>今日</h1></div>
      <button class="pill" data-act="copy"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>AI用にコピー</button>
    </header>
    ${bk ? `<div class="banner"><div>💾 ${bk.never ? 'まだ一度もバックアップしていません。' : `最後のバックアップから${bk.days}日たちました。`}スマホの故障や機種変更に備えて書き出しておきましょう。</div>
      <div class="row2"><button class="btn go" data-act="export">書き出す</button><button class="btn ghost" data-act="snoozeBackup">あとで</button></div></div>` : ''}
    ${syncConflict ? `<div class="banner"><div>☁ ほかの端末で、クラウドの記録が更新されています。</div>
      <div class="row2"><button class="btn go" data-act="syncPull">読み込む</button><button class="btn ghost" data-act="syncForce">この端末で上書き</button></div></div>` : ''}
    ${nowCardHTML()}
    ${stripHTML(t)}
    ${goalCardHTML()}
    <h2>科目 <small>タップで開始 / もう一度で停止</small></h2>
    <button class="pomo-toggle ${S.pomo.on ? 'on' : ''}" data-act="pomoToggle" aria-pressed="${S.pomo.on}">
      <span>🍅 ポモドーロ <b>${S.pomo.on ? 'ON' : 'OFF'}</b></span><small>${S.pomo.work}分集中 → ${S.pomo.short}分休憩</small></button>
    <div class="grid">
      ${subs.map(s => {
        const on = !!(r && r.subjectId === s.id), ms = byId[s.id] || 0, g = (s.goal || 0) * MIN;
        return `<button class="sbj ${on ? 'on live' : ''}" style="--c:${s.color}" data-act="toggle" data-id="${s.id}" aria-pressed="${on}">
        <span class="n"><span class="dot"></span>${esc(s.name)}</span>
        <span class="t">${on ? '記録中 ・ ' : '今日 '}${dur(ms)}${g ? ` / ${dur(g)}${ms >= g ? ' ✓' : ''}` : ''}</span>
        ${g ? `<span class="gbar"><i style="width:${Math.min(100, ms / g * 100)}%"></i></span>` : ''}</button>`;
      }).join('')}
      ${subs.length ? '' : '<div class="empty-hint">まずは「科目を追加」から、数学・英語などを登録しましょう。</div>'}
      <button class="sbj add" data-act="addSubject"><span>＋</span>科目を追加</button>
    </div>
    <h2>休憩 <small>押すと動画が開き、時間になったら自動で終了</small></h2>
    <div class="breaks">
      ${[5, 10, 15].map(m => `<button class="brk" data-act="break" data-m="${m}">${m}分<small>${S.video[m] >= 0 ? '動画あり' : '動画なし'}</small></button>`).join('')}
    </div>
    <button class="linkbtn" data-act="videos">♪ 休憩の動画を選ぶ</button>
    ${r && r.subjectId === SLEEP_ID ? '' : `<button class="sleepbtn" data-act="toggle" data-id="${SLEEP_ID}" style="--c:${subj(SLEEP_ID).color}">🌙 おやすみ <small>押してから起床するまでを「睡眠」として記録</small></button>`}
    <h2>今日の合計</h2>
    ${totalsHTML(tot.list, tot.blank)}
  `;
}

function lineHead(inner) {
  return `<div class="tl-head">
    <div class="seg"><button class="${lineMode === 'day' ? 'on' : ''}" data-act="mode" data-m="day">1日</button><button class="${lineMode === 'week' ? 'on' : ''}" data-act="mode" data-m="week">1週間</button></div>
    ${inner}</div>`;
}

function renderLine() {
  const ds = viewDay, isT = ds === today();
  const { segs, gaps } = daySegments(ds);
  const y = t => (t - ds) / HOUR * PXH;
  const t = totals(ds);
  let hours = '';
  for (let h = 0; h <= 24; h++) {
    hours += `<div class="hr" style="top:${h * PXH}px"><span>${h}:00</span></div>`;
    if (h < 24) hours += `<div class="hr half" style="top:${h * PXH + PXH / 2}px"></div>`;
  }
  const blocks = segs.map(s => {
    const sb = subj(s.e.subjectId), top = y(s.a), h = Math.max(4, y(s.b) - top), live = s.e.end == null && isT;
    return `<button class="blk ${h < 34 ? 'thin' : ''} ${live ? 'live' : ''}" style="top:${top}px;height:${h}px;--c:${sb.color}" data-act="edit" data-id="${s.e.id}">
      <b>${esc(sb.name)}</b><span>${hm(s.a, ds)} – ${live ? '記録中' : hm(s.b, ds)} ・ ${dur(s.b - s.a)}</span>${s.e.note && h >= 52 ? `<i>${esc(s.e.note)}</i>` : ''}</button>`;
  }).join('');
  const gapH = gaps.filter(g => g.b - g.a >= 5 * MIN).map(g => {
    const top = y(g.a), h = y(g.b) - top;
    return `<button class="gap" style="top:${top + 1}px;height:${h - 2}px" data-act="fill" data-a="${g.a}" data-b="${g.b}">${h >= 26 ? `空白 ${dur(g.b - g.a)}　<em>＋記録する</em>` : ''}</button>`;
  }).join('');
  const nowY = isT ? y(Date.now()) : null;
  $('#v-line').innerHTML = `
    ${lineHead(`<div class="daynav">
      <button class="arrow" data-act="day" data-d="-1" aria-label="前の日">‹</button>
      <div class="d"><b>${dateLabel(ds)}</b><small>${isT ? '今日' : ds === addDays(today(), -1) ? '昨日' : `<button data-act="goToday" class="linkbtn" style="padding:0">今日に戻る</button>`}</small></div>
      <button class="arrow" data-act="day" data-d="1" ${isT ? 'disabled' : ''} aria-label="次の日">›</button>
    </div>
    <div class="tl-actions">
      <button class="pill" data-act="manual">＋ 手入力で記録</button>
      <button class="pill primary" data-act="copy" data-k="day" data-v="${ds}">AI用にコピー</button>
    </div>`)}
    <div class="chips"><span class="chip">記録 <b>${dur(t.rec)}</b></span><span class="chip">空白 <b>${dur(t.blank)}</b></span>${t.list.slice(0, 3).map(([id, ms]) => `<span class="chip" style="--c:${subj(id).color}"><span class="dot"></span> ${esc(subj(id).name)} <b>${dur(ms)}</b></span>`).join('')}</div>
    <div class="tl" id="tl" style="height:${24 * PXH}px">
      ${hours}
      ${isT ? `<div class="future" style="top:${nowY}px"></div>` : ''}
      ${gapH}${blocks}
      ${isT ? `<div class="nowline" style="top:${nowY}px"></div>` : ''}
    </div>
    <p class="note">ブロックをタップで編集・メモ・削除、点線の「空白」をタップでその時間に記録を追加できます。0時をまたいだ記録は自動で2日に分けて表示されます。</p>
  `;
  if (!lineScrolled) {
    lineScrolled = true;
    const target = isT ? nowY : (segs[0] ? y(segs[0].a) : 7 * PXH);
    const tl = $('#tl');
    requestAnimationFrame(() => window.scrollTo({ top: Math.max(0, tl.offsetTop + target - innerHeight * 0.4) }));
  }
}

function renderWeek() {
  const ws = weekStart(viewDay), cur = weekStart(today()), isCur = ws === cur;
  const t = weekTotals(ws);
  const rows = weekDays(ws).map(d => {
    const fut = d > today();
    const st = fut ? 0 : studyTime(totals(d).list);
    return `<button class="wrow" ${fut ? 'disabled' : ''} data-act="openDay" data-day="${d}">
      <span class="wd ${d === today() ? 'is-today' : ''}">${md(d)}</span>${fut ? '<div class="bar"></div>' : barHTML(d)}<span class="wv">${fut ? '' : dur(st)}</span></button>`;
  }).join('');
  $('#v-line').innerHTML = `
    ${lineHead(`<div class="daynav">
      <button class="arrow" data-act="week" data-d="-1" aria-label="前の週">‹</button>
      <div class="d"><b>${md(ws)} 〜 ${md(addDays(ws, 6))}</b><small>${isCur ? '今週' : ws === addDays(cur, -7) ? '先週' : `<button data-act="goToday" class="linkbtn" style="padding:0">今週に戻る</button>`}</small></div>
      <button class="arrow" data-act="week" data-d="1" ${isCur ? 'disabled' : ''} aria-label="次の週">›</button>
    </div>
    <div class="tl-actions"><button class="pill primary" data-act="copy" data-k="week" data-v="${ws}">この週をAI用にコピー</button></div>`)}
    <div class="chips"><span class="chip">勉強など <b>${dur(studyTime(t.list))}</b></span><span class="chip">1日平均 <b>${dur(studyTime(t.list) / Math.max(1, t.n))}</b></span><span class="chip">空白 <b>${dur(t.blank)}</b></span></div>
    <div class="week"><div class="wticks"><span></span><div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div><span class="wv">勉強など</span></div>${rows}</div>
    <h2>科目ごとの合計 <small>${t.n}日分・目標は ${t.n}日ぶん</small></h2>
    ${totalsHTML(t.list, t.blank, t.n)}
    <p class="note">日付をタップすると、その日のタイムラインを開きます。「勉強など」は休憩と睡眠を除いた合計です。</p>
  `;
}

function renderSet() {
  const subs = userSubjects();
  const sysRow = id => `<button class="it" data-act="editSubject" data-id="${id}"><span class="dot" style="--c:${subj(id).color}"></span><span class="grow">${esc(subj(id).name)} <small style="color:var(--sub);font-weight:500">（色のみ変更可）</small></span><span class="chev">›</span></button>`;
  $('#v-set').innerHTML = `
    <header class="top"><div><h1>設定</h1></div></header>
    <h2>科目 <small>タップで変更・↑↓で並べ替え</small></h2>
    <div class="list">
      ${subs.map((s, i) => `<div class="it has-mv"><button class="itmain" data-act="editSubject" data-id="${s.id}"><span class="dot" style="--c:${s.color}"></span><span class="grow">${esc(s.name)}${s.goal ? ` <small style="color:var(--sub);font-weight:500">目標 ${dur(s.goal * MIN)}/日</small>` : ''}</span></button>
        <button class="mv" data-act="move" data-id="${s.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="上へ">↑</button><button class="mv" data-act="move" data-id="${s.id}" data-d="1" ${i === subs.length - 1 ? 'disabled' : ''} aria-label="下へ">↓</button></div>`).join('')}
      ${sysRow(BREAK_ID)}${sysRow(SLEEP_ID)}
      <button class="it add" data-act="addSubject">＋ 科目を追加</button>
    </div>
    <h2>ポモドーロ <small>タイマー画面の🍅でON/OFF</small></h2>
    <div class="list pomo-set">
      ${[['work', '集中'], ['short', '休憩'], ['long', '長い休憩'], ['every', '長い休憩の間隔']].map(([k, l]) => `<label class="it"><span class="grow">${l}</span><select class="sel" data-pomo="${k}">${POMO_OPTS[k].map(v => `<option value="${v}" ${S.pomo[k] === v ? 'selected' : ''}>${k === 'every' ? `${v}回ごと` : `${v}分`}</option>`).join('')}</select></label>`).join('')}
    </div>
    <p class="note">ONにして科目を押すと、集中の時間が終わったら自動で休憩に切り替わります。休憩が終わると、アプリを開いていれば自動で作業に戻ります（閉じていたら勝手には再開しません）。</p>
    ${syncSectionHTML()}
    <h2>AIへの依頼文（1日） <small>コピー時に先頭に付きます</small></h2>
    <textarea class="prompt" id="prompt">${esc(S.prompt)}</textarea>
    <h2>AIへの依頼文（1週間）</h2>
    <textarea class="prompt" id="promptW">${esc(S.promptWeek)}</textarea>
    <div class="row2"><button class="linkbtn" data-act="resetPrompt">依頼文を初期の文に戻す</button></div>
    <h2>休憩の動画</h2>
    <div class="list"><button class="it" data-act="videos"><span class="grow">5分・10分・15分の動画を選ぶ</span><span class="chev">›</span></button></div>
    <h2>バックアップ</h2>
    <div class="row2">
      <button class="btn" data-act="export">書き出す</button>
      <button class="btn" data-act="import">読み込む</button>
    </div>
    <p class="note">最後の書き出し：${S.lastBackup ? `${isoDate(S.lastBackup)} ${hm(S.lastBackup)}` : 'まだありません'}<br>記録はこのスマホのブラウザ内だけに保存されます。7日以上書き出していないと、タイマー画面でお知らせします。</p>
    <h2>使い方のコツ</h2>
    <p class="note">・ホーム画面に追加すると、アプリのように全画面で使えます（iPhone：共有 → ホーム画面に追加 ／ Android：メニュー → ホーム画面に追加）。<br>
    ・記録は「開始時刻」で保存されるので、アプリを閉じても画面を消しても計測は続きます。<br>
    ・寝る前に「🌙 おやすみ」、起きたら「☀ おはよう」。睡眠が空白にならず、AIのフィードバックが正確になります。<br>
    ・停止したときに出る「📝 メモを書く」で、何をしたかを残せます。<br>
    ・押し忘れたときは、タイムラインの空白をタップして後から記録できます。<br>
    ・朝、「AI用にコピー」→「ChatGPT」などのボタンでAIを開いて貼り付け。週末は「1週間」でまとめてフィードバック。</p>
    <h2>危険な操作</h2>
    <button class="btn ghost danger-t" data-act="wipe" style="width:100%">すべての記録を消去</button>
    <p class="note" style="text-align:center;margin-top:16px">DayLog</p>
  `;
  $('#prompt').addEventListener('input', e => { S.prompt = e.target.value; save(); });
  $('#promptW').addEventListener('input', e => { S.promptWeek = e.target.value; save(); });
  document.querySelectorAll('[data-pomo]').forEach(el => el.addEventListener('change', () => { S.pomo[el.dataset.pomo] = +el.value; save(); toast('保存しました'); }));
  const sa = $('#syncAuto'); if (sa) sa.addEventListener('change', () => { setSync({ ...syncCfg(), auto: sa.checked }); toast(sa.checked ? '自動で同期します' : '自動同期をオフにしました'); });
}

/* ---------- 同期（GitHub の非公開 Gist） ---------- */
let syncConflict = false, syncBusy = false, syncT = null, syncErrMsg = '';
function syncCfg() { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } }
function setSync(c) { localStorage.setItem(SYNC_KEY, JSON.stringify(c)); }
async function gh(path, opt = {}) {
  const c = syncCfg();
  const r = await fetch('https://api.github.com' + path, {
    ...opt, cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + c.token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r.json();
}
const payload = () => JSON.stringify({ ...S, savedAt: Date.now() });
async function readGist(g) {
  const f = g.files && g.files[GIST_FILE]; if (!f) throw new Error('nofile');
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  const d = JSON.parse(text);
  if (!Array.isArray(d.subjects) || !Array.isArray(d.entries)) throw new Error('bad');
  return d;
}
function syncFail(e) {
  syncErrMsg = e && e.status === 401 ? 'トークンが無効か期限切れです。接続し直してください。' : e && e.status === 404 ? 'クラウドのデータが見つかりません。接続し直してください。' : navigator.onLine === false ? 'オフラインのため同期できませんでした。' : '同期に失敗しました。しばらくしてから試してください。';
  if (view === 'set') render();
}
function scheduleSync() {
  const c = syncCfg(); if (!c.gistId || !c.auto) return;
  if (!c.dirty) setSync({ ...c, dirty: true }); // 送る前にアプリが閉じられても、次に開いたとき送れるように
  clearTimeout(syncT); syncT = setTimeout(() => { syncT = null; syncPush().catch(syncFail); }, 15000);
}
async function syncPush(force) {
  const c = syncCfg(); if (!c.gistId) return;
  if (syncBusy) { scheduleSync(); return 'busy'; } // 実行中なら、あとでもう一度
  if (!force && !S.entries.length) return 'empty'; // 空のデータでクラウドを上書きしない（全消去の事故防止）
  syncBusy = true;
  try {
    if (!force) {
      const g = await gh('/gists/' + c.gistId);
      if (c.syncedAt && Date.parse(g.updated_at) > c.syncedAt + 2000) { syncConflict = true; if (!sheetOpen()) bgRender(); return 'conflict'; }
    }
    const r = await gh('/gists/' + c.gistId, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content: payload() } } }) });
    setSync({ ...syncCfg(), syncedAt: Date.parse(r.updated_at), lastPush: Date.now(), dirty: false });
    syncConflict = false; syncErrMsg = '';
    if (view === 'set') bgRender();
    return 'ok';
  } finally { syncBusy = false; }
}
async function syncPull() {
  const c = syncCfg(); if (!c.gistId) return;
  const g = await gh('/gists/' + c.gistId);
  const d = await readGist(g);
  const keep = { lastBackup: S.lastBackup, backupSnooze: S.backupSnooze }; // バックアップの日付はこの端末のもの
  undoable('クラウドの記録を読み込みました', () => { S = Object.assign(sanitize(d), keep); localStorage.setItem(KEY, JSON.stringify(S)); },
    // 元に戻したら「クラウドの方が新しい」状態に戻し、古いデータでクラウドを上書きしないようにする
    () => { setSync({ ...syncCfg(), syncedAt: c.syncedAt }); syncConflict = true; });
  setSync({ ...syncCfg(), syncedAt: Date.parse(g.updated_at), lastPull: Date.now() });
  syncConflict = false; syncErrMsg = '';
  render();
}
async function syncCheck() {
  const c = syncCfg(); if (!c.gistId || syncBusy || navigator.onLine === false) return;
  try {
    const g = await gh('/gists/' + c.gistId);
    const newer = c.syncedAt && Date.parse(g.updated_at) > c.syncedAt + 2000;
    if (newer !== syncConflict) { syncConflict = newer; if (!sheetOpen()) bgRender(); }
    if (!newer && c.dirty && c.auto && !syncT) scheduleSync(); // 前回送りきれなかった変更
  } catch (e) { syncFail(e); }
}
function syncSectionHTML() {
  const c = syncCfg();
  if (!c.gistId) return `
    <h2>PC・ほかの端末と同期 <small>任意</small></h2>
    <p class="note">記録を GitHub の<b>非公開</b>の保管場所（Gist）に保存して、PCやほかのスマホと共有します。<br>
    ① 下のボタンで GitHub を開く（「gist」にチェックが入った状態で開きます）<br>
    ② 「Expiration（期限）」を <b>No expiration</b> か長めにして、いちばん下の「Generate token」<br>
    ③ 表示された <b>ghp_</b> で始まる文字をコピーして、下に貼り付けて「接続」<br>
    ほかの端末でも、同じURLを開いて同じトークンで接続すると同じ記録になります。</p>
    <a class="btn" href="https://github.com/settings/tokens/new?scopes=gist&description=DayLog" target="_blank" rel="noopener">① GitHub でトークンを作る</a>
    <label class="field" style="margin-top:12px"><span>トークン</span><input class="input" id="ghToken" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ghp_..."></label>
    <div class="err" id="syncErr">${esc(syncErrMsg)}</div>
    <button class="btn go" data-act="syncConnect" style="width:100%">接続</button>`;
  const t = v => v ? `${md(dayStart(v))} ${hm(v)}` : '—';
  return `
    <h2>PC・ほかの端末と同期 <small>接続中</small></h2>
    <div class="list">
      <div class="it"><span class="grow">最後に保存</span><span class="chev">${t(c.lastPush)}</span></div>
      <div class="it"><span class="grow">最後に読み込み</span><span class="chev">${t(c.lastPull)}</span></div>
      <label class="it"><span class="grow">変更したら自動で保存</span><input type="checkbox" id="syncAuto" ${c.auto ? 'checked' : ''}></label>
    </div>
    ${syncErrMsg ? `<div class="err" style="margin-top:8px">${esc(syncErrMsg)}</div>` : ''}
    <div class="row2" style="margin-top:10px"><button class="btn" data-act="syncNow">今すぐ保存</button><button class="btn" data-act="syncPull">クラウドから読み込む</button></div>
    <button class="linkbtn" data-act="syncOff">接続を解除</button>
    <p class="note">トークンはこの端末の中だけに保存され、バックアップファイルには入りません。別の端末で更新されたときは、上書きせずにお知らせします。</p>`;
}

/* ---------- 目標とタスク ---------- */
let goalLv = 'd', goalPs = today();
function plan(key, create) {
  if (S.plans[key]) return S.plans[key];
  const p = { goal: '', tasks: [] };
  if (create) S.plans[key] = p;
  return p;
}
function findTask(key, id) { return (S.plans[key] ? S.plans[key].tasks : []).find(t => t.id === id); }
function daysLeft() { return S.goal.deadline ? Math.round((S.goal.deadline - today()) / DAYMS) : null; }
function leftText() {
  const n = daysLeft(); if (n == null) return '';
  return n > 0 ? `あと${n}日` : n === 0 ? '今日が期限' : `期限を${-n}日過ぎました`;
}
const subjOf = t => t.subjectId && S.subjects.some(s => s.id === t.subjectId) ? subj(t.subjectId) : null;
function taskRow(t, key) {
  const s = subjOf(t);
  return `<div class="task ${t.done ? 'done' : ''} ${t.carried ? 'carried' : ''}">
    <button class="chk" data-act="taskToggle" data-k="${key}" data-id="${t.id}" aria-pressed="${t.done}" aria-label="完了" ${t.carried ? 'disabled' : ''}>${t.done ? '✓' : ''}</button>
    <button class="ttext" data-act="taskEdit" data-k="${key}" data-id="${t.id}"><span>${esc(t.text)}</span>${s ? ` <span class="tsub" style="--c:${s.color}"><span class="dot"></span>${esc(s.name)}</span>` : ''}${t.carried ? ' <small>→ 繰り越し済み</small>' : ''}</button>
    ${s && !s.deleted && !t.done && !t.carried ? `<button class="tplay" data-act="taskStart" data-k="${key}" data-id="${t.id}" aria-label="タイマー開始" style="--c:${s.color}">▶</button>` : ''}
  </div>`;
}
/* 前の期間の未完了タスク（今の期間を見ているときだけ繰り越しを提案） */
/* 開かなかった日（週・月）があっても、さかのぼっていちばん近い未完了を見つける */
function carrySource(lv, ps) {
  if (ps !== pStart(lv, today()) || S.carryDone[pKey(lv, ps)]) return null;
  let q = pAdd(lv, ps, -1);
  for (let i = 0; i < { y: 2, m: 12, w: 8, d: 31 }[lv]; i++, q = pAdd(lv, q, -1)) {
    const key = pKey(lv, q), pl = S.plans[key];
    if (pl && pl.tasks.length) { const c = pl.tasks.filter(t => !t.done && !t.carried); return c.length ? { key, ps: q, tasks: c } : null; }
  }
  return null;
}
function carryCandidates(lv, ps) { const s = carrySource(lv, ps); return s ? s.tasks : []; }
function carryHTML(lv, ps) {
  const src = carrySource(lv, ps); if (!src) return '';
  const c = src.tasks, when = pAdd(lv, src.ps, 1) === ps ? LV_PREV[lv] : pLabel(lv, src.ps);
  return `<div class="banner"><div>↪ ${when}の未完了が${c.length}件あります：${c.slice(0, 3).map(t => esc(t.text)).join('、')}${c.length > 3 ? ' ほか' : ''}</div>
    <div class="row2"><button class="btn go" data-act="carry" data-lv="${lv}" data-ps="${ps}">${LV_NOW[lv]}に繰り越す</button><button class="btn ghost" data-act="carrySkip" data-lv="${lv}" data-ps="${ps}">しない</button></div></div>`;
}
function goalCardHTML() {
  const key = pKey('d', today()), p = plan(key), done = p.tasks.filter(t => t.done).length;
  const head = S.goal.text
    ? `<button class="g-final" data-act="goalTab" data-lv="d"><span>🎯 ${esc(S.goal.text)}</span>${S.goal.deadline ? `<b>${leftText()}</b>` : ''}</button>`
    : `<button class="g-final empty" data-act="editFinal">🎯 最終ゴールを設定する</button>`;
  return `<div class="goalcard">${head}
    ${carryHTML('d', today())}
    ${p.goal ? `<div class="g-sub">今日の目標：${esc(p.goal)}</div>` : ''}
    ${p.tasks.length ? `<div class="g-prog">今日のタスク ${done}/${p.tasks.length}</div>${p.tasks.map(t => taskRow(t, key)).join('')}` : ''}
    <button class="linkbtn" data-act="goalTab" data-lv="d">＋ 今日の目標・タスクを書く</button>
  </div>`;
}
function renderGoal() {
  const lv = goalLv, ps = goalPs, key = pKey(lv, ps), p = plan(key), isNow = ps === pStart(lv, today());
  const done = p.tasks.filter(t => t.done).length;
  const upper = { y: [], m: ['y'], w: ['y', 'm'], d: ['m', 'w'] }[lv]
    .map(u => { const g = plan(pKey(u, pStart(u, ps))).goal; return g ? `<div class="g-ctx"><span>${LV[u]}</span>${esc(g)}</div>` : ''; }).join('');
  const subs = userSubjects();
  const lastSub = S.lastTaskSub && subs.some(s => s.id === S.lastTaskSub) ? S.lastTaskSub : '';
  $('#v-goal').innerHTML = `
    <header class="top"><div><h1>目標</h1></div><button class="pill" data-act="aiPlan">🤖 AIで計画を作る</button></header>
    <button class="finalcard" data-act="editFinal">
      <span class="lbl">🎯 最終ゴール</span>
      <b>${S.goal.text ? esc(S.goal.text) : 'タップして設定'}</b>
      ${S.goal.deadline ? `<span class="dl">期限 ${isoDate(S.goal.deadline)} ・ <em>${leftText()}</em></span>` : '<span class="dl">期限：未設定</span>'}
    </button>
    <div class="seg" style="margin-top:14px">${Object.keys(LV).map(k => `<button class="${k === lv ? 'on' : ''}" data-act="goalLv" data-lv="${k}">${LV[k]}</button>`).join('')}</div>
    <div class="daynav">
      <button class="arrow" data-act="goalNav" data-d="-1" aria-label="前へ">‹</button>
      <div class="d"><b>${pLabel(lv, ps)}</b><small>${isNow ? LV_NOW[lv] : `<button data-act="goalNow" class="linkbtn" style="padding:0">${LV_NOW[lv]}に戻る</button>`}</small></div>
      <button class="arrow" data-act="goalNav" data-d="1" aria-label="次へ">›</button>
    </div>
    ${upper}
    ${carryHTML(lv, ps)}
    <label class="field"><span>${isNow ? LV_NOW[lv] : 'この期間'}の目標</span><input class="input" id="pGoal" data-k="${key}" maxlength="100" placeholder="${{ y: '例：英検2級に合格する', m: '例：単語帳を1周する', w: '例：数学の二次関数を終わらせる', d: '例：問題集を15ページ進める' }[lv]}" value="${esc(p.goal)}"></label>
    <h2>やること <small>${p.tasks.length ? `${done}/${p.tasks.length} 完了` : 'まだありません'}</small></h2>
    ${p.tasks.length ? `<div class="tasks">${p.tasks.map(t => taskRow(t, key)).join('')}</div>` : ''}
    <div class="addtask">
      <input class="input" id="newTask" maxlength="100" placeholder="やることを入力" enterkeyhint="done">
      <div class="row2"><select class="sel" id="newTaskSub"><option value="">科目なし</option>${subs.map(s => `<option value="${s.id}" ${s.id === lastSub ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <button class="btn go" data-act="taskAdd" data-k="${key}">追加</button></div>
    </div>
    <p class="note">✓ をタップで完了、文字をタップで編集・削除。科目つきのタスクは ▶ でそのままタイマーを開始できます（記録のメモにタスク名が入ります）。</p>
  `;
  $('#pGoal').addEventListener('input', e => { plan(key, true).goal = e.target.value.trim().slice(0, 100); save(); });
  $('#newTask').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); ACT.taskAdd({ dataset: { k: key } }); } });
}
function finalSheet() {
  openSheet(`${sheetTitle('🎯 最終ゴール')}
    <label class="field"><span>ゴール</span><input class="input" id="fText" maxlength="100" placeholder="例：〇〇大学に合格する" value="${esc(S.goal.text)}"></label>
    <label class="field"><span>期限（任意）</span><input class="input" type="date" id="fDate" value="${S.goal.deadline ? isoDate(S.goal.deadline) : ''}"></label>
    <div class="row2">${S.goal.deadline ? '<button class="btn ghost" data-act="clearDeadline">期限を消す</button>' : ''}<button class="btn go" data-act="saveFinal">保存</button></div>`);
}
function taskSheet(key, id) {
  const t = findTask(key, id); if (!t) return;
  openSheet(`${sheetTitle('タスクを編集')}
    <label class="field"><span>やること</span><input class="input" id="tText" maxlength="100" value="${esc(t.text)}"></label>
    <label class="field"><span>科目</span><select class="input" id="tSub"><option value="">科目なし</option>${t.subjectId && !userSubjects().some(s => s.id === t.subjectId) && S.subjects.some(s => s.id === t.subjectId) ? `<option value="${t.subjectId}" selected>${esc(subj(t.subjectId).name)}（削除済み）</option>` : ''}${userSubjects().map(s => `<option value="${s.id}" ${s.id === t.subjectId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <div class="row2"><button class="btn ghost danger-t" data-act="taskDel" data-k="${key}" data-id="${id}">削除</button><button class="btn go" data-act="taskSave" data-k="${key}" data-id="${id}">保存</button></div>`);
}
/* AI に計画を作ってもらう依頼文 */
function buildPlanPrompt() {
  const t = today(), y = new Date(t).getFullYear();
  const subs = userSubjects().map(s => s.name);
  const cur = ['y', 'm', 'w', 'd'].map(lv => { const g = plan(pKey(lv, pStart(lv, t))).goal; return g ? `・${LV_NOW[lv]}の目標：${g}` : ''; }).filter(Boolean);
  return `あなたは学習計画のコーチです。次の最終ゴールに向けて、具体的な計画を立ててください。

最終ゴール：${S.goal.text || '（未設定）'}
期限：${S.goal.deadline ? `${isoDate(S.goal.deadline)}（${leftText()}）` : '未定'}
今日：${isoDate(t)}(${WD[new Date(t).getDay()]})
科目：${subs.length ? subs.join('、') : '（未登録）'}
${cur.length ? `今立てている目標：\n${cur.join('\n')}\n` : ''}
次の形式だけで、コードブロックの中に出力してください。説明文は不要です。

\`\`\`
#年 ${y}
目標: その年の目標を1文で
- やること [科目名]
#月 ${y}-${pad(new Date(t).getMonth() + 1)}
目標: ...
- ...
#週 ${isoDate(weekStart(t))}
目標: ...
- ...
#日 ${isoDate(t)}
目標: ...
- ...
\`\`\`

ルール：
- #年：今年（期限が来年以降なら来年も）
- #月：今月から3か月分
- #週：今週と来週（日付はその週の月曜日）
- #日：今日から7日分
- やることは量や範囲がわかるように具体的に。科目に関係するものは末尾に [科目名] を付ける（科目名は上の一覧から選ぶ）
- 1日のやることは3〜5個まで`;
}
function parsePlan(text) {
  const out = [], subs = userSubjects();
  let cur = null, fences = 0;
  for (let line of String(text).normalize('NFKC').split(/\r?\n/)) {
    line = line.trim().replace(/\*\*/g, '').trim();
    if (line.startsWith('```')) { if (++fences >= 2 && out.length) break; continue; } // コードブロックのあとの補足は読まない
    if (!line) continue;
    let m = line.match(/^#+\s*#?\s*(年|月|週|日)\s*[:：]?\s*(.*)$/);
    if (m) {
      cur = null;
      const lv = { 年: 'y', 月: 'm', 週: 'w', 日: 'd' }[m[1]];
      let y, mo = 1, d = 1;
      if (lv === 'y') { const dm = m[2].match(/^(\d{4})/); if (!dm) continue; y = +dm[1]; }
      else {
        const dm = m[2].match(/^(?:(\d{4})\s*[-/年.]\s*)?(\d{1,2})(?:\s*[-/月.]\s*(\d{1,2}))?/);
        if (!dm || (lv !== 'm' && !dm[3])) continue;
        mo = +dm[2]; d = dm[3] ? +dm[3] : 1;
        // 年が書いていなければ今年（今より半年以上前の月なら来年）
        const now = new Date();
        y = dm[1] ? +dm[1] : now.getFullYear() + (mo < now.getMonth() + 1 - 6 ? 1 : 0);
      }
      if (y < 2000 || y > 2100 || mo < 1 || mo > 12) continue;
      const dt = new Date(y, mo - 1, d);
      if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) continue; // 2月30日などは取り込まない
      const ps = pStart(lv, dt.getTime());
      cur = { lv, ps, key: pKey(lv, ps), goal: '', tasks: [] }; out.push(cur); continue;
    }
    if (line.startsWith('#')) { cur = null; continue; } // 読めない見出しの下は前の期間に混ぜない
    if (!cur) continue;
    m = line.match(/^(?:[-・*●□+•]\s*)?目標\s*[:：]\s*(.+)$/);
    if (m) { cur.goal = m[1].trim().slice(0, 100); continue; }
    m = line.match(/^(?:[-・*●□+•]|\d+[.)．])\s*(?:\[[ xX✓]\]\s*)?(.+)$/);
    if (m) {
      let tx = m[1].trim(), sid;
      const sm = tx.match(/\s*[\[［【]([^\]］】]+)[\]］】]\s*$/);
      if (sm) {
        const nm = sm[1].trim();
        const s = subs.find(x => x.name === nm) || subs.find(x => nm.includes(x.name) || x.name.includes(nm));
        if (s) { sid = s.id; tx = tx.slice(0, sm.index).trim(); } // 科目でない［30分］などは残す
      }
      if (tx) cur.tasks.push({ text: tx.slice(0, 100), subjectId: sid });
    }
  }
  return out.filter(p => p.goal || p.tasks.length);
}
function planSheet() {
  openSheet(`${sheetTitle('🤖 AIで計画を作る')}
    ${S.goal.text ? '' : '<div class="banner">先に最終ゴールを設定すると、AIがそれに合わせた計画を作れます。<div class="row2"><button class="btn go" data-act="editFinal">最終ゴールを設定</button></div></div>'}
    <p class="note" style="margin-top:-6px">① 依頼文をコピーしてAIに貼る → ② AIの答えを<b>まるごと</b>コピー → ③ 下に貼り付けて「取り込む」。今年・3か月分・2週間分・7日分の目標とタスクがまとめて入ります（今ある目標は上書き、タスクは追加）。</p>
    <div class="ai-row"><span>① 依頼文をコピーして開く</span>${AIS.map(a => `<a class="aibtn" href="${a.url}" target="_blank" rel="noopener" data-act="copyOpen" data-src="plan">${a.name}</a>`).join('')}</div>
    <button class="linkbtn" data-act="planCopy">依頼文だけコピー</button>
    <textarea class="prompt" id="planIn" placeholder="② AIの答えをここに貼り付け" style="min-height:160px"></textarea>
    <div class="err" id="planErr"></div>
    <button class="btn go" data-act="planImport" style="width:100%">③ 取り込む</button>`);
}

/* ---------- sheets ---------- */
function openSheet(html) {
  const w = $('#sheet');
  w.querySelector('.sheet').innerHTML = `<div class="grab"></div>${html}`;
  w.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open')));
}
function closeSheet() {
  const w = $('#sheet'); w.classList.remove('open');
  setTimeout(() => { if (!w.classList.contains('open')) w.hidden = true; }, 220);
}
const sheetOpen = () => $('#sheet').classList.contains('open');
const sheetTitle = t => `<h3>${t}<button class="x" data-act="close" aria-label="閉じる">✕</button></h3>`;

function subjectSheet(id) {
  const isNew = !id, s = isNew ? null : subj(id), sys = s && s.system;
  const used = new Set(userSubjects().map(x => x.color));
  const color = s ? s.color : (PALETTE.find(c => !used.has(c)) || PALETTE[0]);
  const pal = PALETTE.includes(color) ? PALETTE : [color, ...PALETTE.slice(0, 11)];
  const goal = s ? (s.goal || 0) : 0;
  openSheet(`${sheetTitle(isNew ? '科目を追加' : sys ? `${esc(s.name)}の色` : '科目を編集')}
    ${sys ? '' : `<label class="field"><span>名前</span><input class="input" id="sName" maxlength="20" placeholder="例：数学、英単語、読書" value="${s ? esc(s.name) : ''}"></label>
    <label class="field"><span>1日の目標時間（任意）</span><select class="input" id="sGoal">${GOALS.map(g => `<option value="${g}" ${g === goal ? 'selected' : ''}>${g ? dur(g * MIN) : 'なし'}</option>`).join('')}</select></label>`}
    <div class="field"><span>色</span><div class="swatches">${pal.map(c => `<label><input type="radio" name="sColor" value="${c}" ${c === color ? 'checked' : ''}><i style="--c:${c}"></i></label>`).join('')}</div></div>
    <div class="err" id="sErr"></div>
    <div class="row2">
      ${!isNew && !sys ? `<button class="btn ghost danger-t" data-act="delSubject" data-id="${id}">削除</button>` : ''}
      <button class="btn go" data-act="saveSubject" data-id="${id || ''}">${isNew ? '追加' : '保存'}</button>
    </div>`);
  if (isNew) setTimeout(() => $('#sName') && $('#sName').focus(), 250);
}
function saveSubject(id) {
  const nameEl = $('#sName'), color = (document.querySelector('input[name=sColor]:checked') || {}).value || PALETTE[0];
  if (isSys(id)) { subj(id).color = color; save(); closeSheet(); render(); return; }
  const name = nameEl.value.trim();
  const goal = +($('#sGoal') || {}).value || 0;
  if (!name) { $('#sErr').textContent = '名前を入力してください'; return; }
  // 休憩・睡眠と同じ名前もだめ（記録やAI用コピーで見分けがつかなくなる）
  if (S.subjects.some(s => !s.deleted && s.name === name && s.id !== id)) { $('#sErr').textContent = '同じ名前の科目があります'; return; }
  const dead = !id && S.subjects.find(s => s.deleted && !s.system && s.name === name);
  if (id) { const s = subj(id); s.name = name; s.color = color; s.goal = goal; }
  else if (dead) { delete dead.deleted; Object.assign(dead, { color, goal }); S.subjects.push(S.subjects.splice(S.subjects.indexOf(dead), 1)[0]); } // 消した科目を同じ名前で作り直したら、前の記録とつなげる
  else S.subjects.push({ id: uid(), name, color, goal });
  save(); closeSheet(); render(); toast(id ? '保存しました' : `「${name}」を追加しました`);
}

/* 記録の編集 / 追加。entry があれば編集、なければ a〜b で新規 */
function entrySheet(entry, a, b, focusNote) {
  const isNew = !entry;
  const live = entry && entry.end == null;
  const start = isNew ? a : entry.start;
  const end = isNew ? b : (entry.end ?? Date.now());
  const sel = isNew ? (S.lastSubject && !subj(S.lastSubject).deleted ? S.lastSubject : (userSubjects()[0] || {}).id) : entry.subjectId;
  const opts = [...userSubjects(), subj(BREAK_ID), subj(SLEEP_ID)];
  if (sel && !opts.some(o => o.id === sel)) opts.push(subj(sel));
  openSheet(`${sheetTitle(isNew ? '記録を追加' : live ? '記録中の項目' : '記録を編集')}
    <div class="field"><span>${dateLabel(dayStart(start))}</span>
      <div class="pick">${opts.map(o => `<label style="--c:${o.color}"><input type="radio" name="eSub" value="${o.id}" ${o.id === sel ? 'checked' : ''}><span class="opt"><span class="dot"></span>${esc(o.name)}</span></label>`).join('')}</div>
    </div>
    <div class="times">
      <label class="field"><span>開始</span><input class="input" type="time" id="eA" value="${hm(start)}"></label>
      <span class="sep">〜</span>
      <label class="field"><span>終了</span>${live ? `<input class="input" value="記録中" disabled>` : `<input class="input" type="time" id="eB" value="${hm(end)}">`}</label>
    </div>
    <label class="field"><span>メモ（任意・AI用コピーにも入ります）</span><input class="input" id="eNote" maxlength="100" placeholder="例：問題集 p.20-35、単語100個" value="${entry && entry.note ? esc(entry.note) : ''}"></label>
    <div class="err" id="eErr"></div>
    <div class="row2">
      ${isNew ? '' : `<button class="btn ghost danger-t" data-act="delEntry" data-id="${entry.id}">削除</button>`}
      <button class="btn go" data-act="saveEntry" data-id="${isNew ? '' : entry.id}" data-base="${dayStart(start)}">保存</button>
    </div>
    ${isNew ? '<p class="note">終了が開始より前の時刻なら、翌日にまたがる記録として保存します。</p>' : ''}`);
  if (focusNote) setTimeout(() => { const n = $('#eNote'); if (n) n.focus(); }, 250);
}
function saveEntry(id, base) {
  const err = m => { $('#eErr').textContent = m; };
  const sub = (document.querySelector('input[name=eSub]:checked') || {}).value;
  if (!sub) return err('科目を選んでください（なければ先に科目を追加）');
  const toT = v => { const [h, m] = v.split(':').map(Number); const d = new Date(base); d.setHours(h, m, 0, 0); return d.getTime(); };
  const av = $('#eA').value; if (!av) return err('開始時刻を入力してください');
  const note = $('#eNote').value.trim().slice(0, 100);
  const old = id ? S.entries.find(e => e.id === id) : null;
  const now = Date.now();
  const live = !$('#eB'); // 「記録中」として開いた画面か
  if (live && (!old || old.end != null)) return err('この記録はすでに終了しました。閉じて開き直してください');
  // 時刻を変えていなければ元の時刻（秒まで）をそのまま使う：隣の記録と数十秒重なる誤判定を防ぐ
  let a = old && av === hm(old.start) ? old.start : toT(av);
  // 日付をまたいだ記録で、翌日（前日）の時刻に直したときは日付も合わせる
  if (old && a !== old.start) {
    // 日付をまたぐ記録だけ、翌日の同じ時刻の方が近ければそちらにする（同じ日の中で動かすときは日付を変えない）
    if (dayStart((old.end ?? now) - 1) !== dayStart(old.start)) { const a2 = addDays(a, 1); if (Math.abs(a2 - old.start) < Math.abs(a - old.start)) a = a2; }
    // 記録中で 0:10 開始を前日 23:50 に直すようなとき
    if (live && a > now && addDays(a, -1) >= old.start - 12 * HOUR) a = addDays(a, -1);
  }
  let e;
  if (live) {
    if (a > now) return err('開始は現在より前にしてください');
    e = { ...old, subjectId: sub, start: a };
    if (e.plannedEnd && sub !== BREAK_ID) { delete e.plannedEnd; delete e.mins; }
    if (isSys(sub)) { delete e.pomoEnd; delete e.pomoN; } // 休憩・睡眠にポモドーロの切り替えを残さない
    if (sub !== BREAK_ID) delete e.pomoResume;
  } else {
    const bv = $('#eB').value; if (!bv) return err('終了時刻を入力してください');
    let b, rolled = false;
    if (old && old.end != null && bv === hm(old.end) && old.end > a) b = old.end; // 24時間以上の記録も縮めない
    else { b = toT(bv); if (b <= a) { b = addDays(b, 1); rolled = true; } }
    if (a >= now) return err('未来の時間は記録できません');
    // 翌日扱いにした終了が「明日」になるなら打ち間違い（今日の0時またぎで今より少し先なら、今まで）
    // 日付をまたいでいなかった記録を直して終了が開始より前になったときも、打ち間違いとみなす
    if (rolled && (dayStart(b) > today() || (old && old.end != null && dayStart(old.end - 1) === dayStart(old.start)))) return err('終了が開始より前になっています（日付をまたぐ記録は「記録を追加」から）');
    b = Math.min(b, now);
    if (b - a < MIN) return err('1分以上の記録にしてください');
    e = { ...(old || {}), id: id || uid(), subjectId: sub, start: a, end: b };
  }
  if (note) e.note = note; else delete e.note;
  // 打ち間違い（例：10:00 のつもりで 01:00）で他の記録を消さないよう、重なるときは確認する
  const eEnd = e.end ?? Infinity;
  const hit = S.entries.filter(o => o.id !== e.id && o.start < eEnd && (o.end ?? Infinity) > e.start);
  if (hit.length) {
    const list = hit.slice(0, 5).map(o => `・${subj(o.subjectId).name} ${hm(o.start)}〜${o.end == null ? '記録中' : hm(o.end)}`).join('\n');
    if (!confirm(`次の記録と時間が重なります。重なった部分は上書きされます。\n\n${list}${hit.length > 5 ? `\n…ほか${hit.length - 5}件` : ''}\n\nよろしいですか？`)) return;
    undoable('重なった記録を上書きしました', () => commit(e));
    closeSheet(); render(); return;
  }
  commit(e);
  closeSheet(); render(); toast('保存しました');
}

function copySheet(kind, v) {
  if (!kind) { kind = 'day'; v = new Date().getHours() < 12 ? addDays(today(), -1) : today(); } // 午前中は昨日をデフォルトに
  const y = addDays(today(), -1), tw = weekStart(today()), lw = addDays(tw, -7);
  const on = (k, x) => kind === k && v === x ? 'on' : '';
  const preset = (kind === 'day' && (v === y || v === today())) || (kind === 'week' && (v === tw || v === lw));
  const text = kind === 'week' ? buildWeekCopy(v) : buildCopy(v);
  openSheet(`${sheetTitle('AI用にコピー')}
    <div class="seg">
      <button class="${on('day', y)}" data-act="copyPick" data-k="day" data-v="${y}">昨日</button>
      <button class="${on('day', today())}" data-act="copyPick" data-k="day" data-v="${today()}">今日</button>
      <button class="${on('week', tw)}" data-act="copyPick" data-k="week" data-v="${tw}">今週</button>
      <button class="${on('week', lw)}" data-act="copyPick" data-k="week" data-v="${lw}">先週</button>
      ${preset ? '' : `<button class="on">${kind === 'week' ? md(v) + '〜' : md(v)}</button>`}
    </div>
    <pre class="copybox" id="cText">${esc(text)}</pre>
    <div class="row2" style="margin-top:12px"><button class="btn go" data-act="doCopy">コピーする</button></div>
    <div class="ai-row"><span>コピーして開く</span>${AIS.map(a => `<a class="aibtn" href="${a.url}" target="_blank" rel="noopener" data-act="copyOpen">${a.name}</a>`).join('')}</div>
    <p class="note">AIのアプリ（またはサイト）が開いたら、入力欄を長押しして「ペースト」してください。依頼文は「設定」で変更できます。</p>`);
}

function videoSheet() {
  openSheet(`${sheetTitle('休憩の動画')}
    <p class="note" style="margin-top:-6px">タイマー付き・リラックス音楽の YouTube 動画です。休憩ボタンを押すと選んだ動画が開きます。</p>
    ${[5, 10, 15].map(m => `<h2>${m}分</h2>
      ${VIDEOS[m].map((v, i) => `<button class="vid ${S.video[m] === i ? 'on' : ''}" data-act="pickVideo" data-m="${m}" data-i="${i}">
        <img loading="lazy" alt="" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg"><span class="tx"><b>${esc(v.t)}</b><small>${esc(v.ch)}</small></span></button>`).join('')}
      <button class="vid ${S.video[m] === -1 ? 'on' : ''}" data-act="pickVideo" data-m="${m}" data-i="-1"><span class="tx"><b>動画を開かない</b><small>記録だけする</small></span></button>`).join('')}`);
}

/* ---------- events ---------- */
const ACT = {
  tab: el => {
    view = el.dataset.v;
    if (view === 'line') { lineScrolled = false; if (el.dataset.today) { viewDay = today(); lineMode = 'day'; } }
    closeSheet(); window.scrollTo(0, 0); render();
  },
  mode: el => { lineMode = el.dataset.m; lineScrolled = false; window.scrollTo(0, 0); render(); },
  toggle: el => toggleSubject(el.dataset.id),
  stop: () => {
    const before = running(); settle();
    if (before && running() !== before) { save(); render(); return; } // ちょうど休憩が終わって切り替わった直後は止めない
    const f = stopRunning(); vibrate();
    // ポモドーロの休憩を早めに切り上げたら、そのまま作業に戻る
    if (f && f.subjectId === BREAK_ID && f.pomoResume && S.pomo.on && subjAlive(f.pomoResume)) {
      const now = Date.now();
      S.entries.push({ id: uid(), subjectId: f.pomoResume, start: now, end: null, pomoEnd: now + S.pomo.work * MIN, pomoN: (f.pomoN || 0) + 1 });
      unlockAudio(); save(); render(); toast(`🍅 ${subj(f.pomoResume).name} を再開`); return;
    }
    save(); render();
    if (!f) return;
    if (f.subjectId === SLEEP_ID) toast(`おはようございます ☀（睡眠 ${dur(f.end - f.start)}）`);
    else if (canMemo(f)) offerMemo(f, `${subj(f.subjectId).name} を停止（${dur(f.end - f.start)}）`);
    else toast('停止しました');
  },
  break: el => { unlockAudio(); startBreak(+el.dataset.m); },
  video: el => openVideo(+el.dataset.m),
  videos: () => videoSheet(),
  pickVideo: el => { S.video[el.dataset.m] = +el.dataset.i; save(); videoSheet(); render(); },
  addSubject: () => subjectSheet(null),
  editSubject: el => subjectSheet(el.dataset.id),
  saveSubject: el => saveSubject(el.dataset.id || null),
  delSubject: el => {
    const s = subj(el.dataset.id);
    undoable(`「${s.name}」を削除しました（記録は残ります）`, () => {
      const r = running(); if (r && r.subjectId === s.id) stopRunning();
      s.deleted = true; save();
    });
    closeSheet(); render();
  },
  edit: el => { const e = S.entries.find(x => x.id === el.dataset.id); if (e) entrySheet(e); },
  fill: el => entrySheet(null, Math.ceil(+el.dataset.a / MIN) * MIN, Math.floor(+el.dataset.b / MIN) * MIN),
  manual: () => {
    const isT = viewDay === today(), now = Date.now();
    const b = isT ? Math.floor(now / MIN) * MIN : viewDay + 10 * HOUR, a = Math.max(viewDay, b - 30 * MIN);
    entrySheet(null, a, b);
  },
  saveEntry: el => saveEntry(el.dataset.id || null, +el.dataset.base),
  delEntry: el => {
    undoable('記録を削除しました', () => { S.entries = S.entries.filter(e => e.id !== el.dataset.id); save(); });
    closeSheet(); render();
  },
  day: el => { const n = addDays(viewDay, +el.dataset.d); if (n > today()) return; viewDay = n; lineScrolled = false; render(); },
  week: el => { const n = addDays(weekStart(viewDay), 7 * +el.dataset.d); if (n > today()) return; viewDay = n === weekStart(today()) ? today() : n; render(); },
  openDay: el => { viewDay = +el.dataset.day; lineMode = 'day'; lineScrolled = false; window.scrollTo(0, 0); render(); },
  goToday: () => { viewDay = today(); lineScrolled = false; render(); },
  copy: el => el.dataset.k ? copySheet(el.dataset.k, +el.dataset.v) : copySheet(),
  copyPick: el => copySheet(el.dataset.k, +el.dataset.v),
  doCopy: async () => { const ok = await copyText($('#cText').textContent); toast(ok ? 'コピーしました。AI に貼り付けてください' : 'コピーできませんでした。長押しで選択してください'); if (ok) vibrate(); },
  // <a> のリンク移動はそのまま行わせ、その前にコピーだけ済ませる（ポップアップ扱いされないように同期で開始）
  copyOpen: el => {
    const text = el.dataset.src === 'plan' ? buildPlanPrompt() : $('#cText').textContent;
    const ok = copySync(text);
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => { });
    toast(ok ? 'コピーしました。AIに貼り付けてください' : 'コピーできていないかも。戻って「コピー」を押してください');
  },
  close: () => closeSheet(),
  resetPrompt: () => { S.prompt = DEFAULT_PROMPT; S.promptWeek = DEFAULT_PROMPT_WEEK; save(); render(); toast('初期の文に戻しました'); },
  fixLong: el => {
    // 止め忘れ：いったん今で止めてから編集画面を開く
    const r = running(); if (!r || r.id !== el.dataset.id) return;
    stopRunning(); save(); render();
    const e = S.entries.find(x => x.id === el.dataset.id); if (e) entrySheet(e);
  },
  snoozeBackup: () => { S.backupSnooze = Date.now() + 3 * DAYMS; save(); render(); toast('3日後にまたお知らせします'); },
  export: async () => {
    const name = `daylog-backup-${isoDate(today())}.json`;
    const json = JSON.stringify({ ...S, exportedAt: Date.now() }, null, 1);
    const done = () => { S.lastBackup = Date.now(); S.backupSnooze = 0; save(); render(); toast('書き出しました'); };
    // スマホ（特にiPhoneのホーム画面アプリ）はダウンロードが効かないことがあるので、共有シートを優先
    try {
      const file = new File([json], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); done(); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    done();
  },
  import: () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      let d;
      try {
        d = JSON.parse(await inp.files[0].text());
        if (!d || !Array.isArray(d.subjects) || !Array.isArray(d.entries)) throw 0;
      } catch (e) { toast('読み込めないファイルです'); return; }
      if (!confirm(`記録 ${d.entries.length} 件を読み込みます。今の記録は置き換えられます。よろしいですか？`)) return;
      // 書き出した時点で記録中だったものは、書き出した時刻で終わったことにする（読み込み後に何日分も伸びないように）
      d.entries.forEach(e => { if (e && e.end == null) e.end = Number.isFinite(d.exportedAt) && d.exportedAt > e.start ? d.exportedAt : e.start + MIN; });
      delete d.exportedAt;
      const next = Object.assign(sanitize(d), { lastBackup: Date.now(), backupSnooze: 0 }); // バックアップから戻した直後にお知らせを出さない
      // 容量オーバーで保存できないなら、画面だけ読み込んだように見せない
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { toast('容量が足りず読み込めませんでした'); return; }
      undoable('読み込みました', () => { S = next; save(); });
      render();
    };
    inp.click();
  },
  wipe: () => {
    if (!confirm('すべての記録と科目を消去します。よろしいですか？（直後なら「元に戻す」で戻せます）')) return;
    undoable('すべて消去しました', () => { S = fresh(); save(); });
    render();
  },
  goalTab: el => { view = 'goal'; goalLv = el.dataset.lv || 'd'; goalPs = pStart(goalLv, today()); closeSheet(); window.scrollTo(0, 0); render(); },
  goalLv: el => { goalLv = el.dataset.lv; goalPs = pStart(goalLv, today()); render(); },
  goalNav: el => { goalPs = pAdd(goalLv, goalPs, +el.dataset.d); render(); },
  goalNow: () => { goalPs = pStart(goalLv, today()); render(); },
  editFinal: () => finalSheet(),
  saveFinal: () => {
    S.goal.text = $('#fText').value.trim().slice(0, 100);
    const v = $('#fDate').value;
    // 空欄なら期限なし。年は2000〜2100年だけ受け付ける（0026年→1926年 のような変換を防ぐ）
    const [y, m, d] = v ? v.split('-').map(Number) : [];
    if (v && !(y >= 2000 && y <= 2100)) return toast('期限の年を確認してください');
    S.goal.deadline = v ? new Date(y, m - 1, d).getTime() : null;
    save(); closeSheet(); render(); toast('最終ゴールを保存しました');
  },
  clearDeadline: () => { S.goal.deadline = null; save(); closeSheet(); render(); },
  taskAdd: el => {
    const inp = $('#newTask'), text = inp.value.trim().slice(0, 100); if (!text) { inp.focus(); return; }
    const sid = $('#newTaskSub').value;
    if (plan(el.dataset.k).tasks.length >= 100) return toast('タスクは1つの期間に100件までです');
    plan(el.dataset.k, true).tasks.push({ id: uid(), text, done: false, ...(sid ? { subjectId: sid } : {}) });
    S.lastTaskSub = sid || null;
    save(); render();
    const n = $('#newTask'); if (n) n.focus(); // 続けて入力できるように
  },
  taskToggle: el => {
    const t = findTask(el.dataset.k, el.dataset.id); if (!t) return;
    t.done = !t.done; vibrate(); save(); render();
    if (t.done) toast('✓ 完了！');
  },
  taskEdit: el => taskSheet(el.dataset.k, el.dataset.id),
  taskSave: el => {
    const t = findTask(el.dataset.k, el.dataset.id); if (!t) return;
    const text = $('#tText').value.trim().slice(0, 100); if (!text) return;
    t.text = text; const sid = $('#tSub').value; if (sid) t.subjectId = sid; else delete t.subjectId;
    save(); closeSheet(); render();
  },
  taskDel: el => {
    undoable('タスクを削除しました', () => {
      const p = S.plans[el.dataset.k], t = findTask(el.dataset.k, el.dataset.id);
      // 繰り越したコピーを消したら、元のタスクの「繰り越し済み」を外して、また扱えるようにする
      const src = t && t.from && S.plans[t.from] && S.plans[t.from].tasks.find(x => x.carried && x.text === t.text);
      if (src) delete src.carried;
      if (p) p.tasks = p.tasks.filter(x => x.id !== el.dataset.id); save();
    });
    closeSheet(); render();
  },
  taskStart: el => {
    const t = findTask(el.dataset.k, el.dataset.id); if (!t || !t.subjectId) return;
    settle();
    const r = running();
    if (!(r && r.subjectId === t.subjectId && !r.plannedEnd)) toggleSubject(t.subjectId);
    const r2 = running(); if (r2 && r2.subjectId === t.subjectId && !r2.note) r2.note = t.text.slice(0, 100);
    save(); render();
    // 前の科目に「メモを書く」の案内が出ているときは消さない
    if (!$('#snack').classList.contains('show')) toast(`▶ ${subj(t.subjectId).name}：${t.text}`);
  },
  carry: el => {
    const lv = el.dataset.lv, ps = +el.dataset.ps, src = carrySource(lv, ps);
    if (!src) { render(); return; } // 日付が変わったあとの古いボタンなど
    const p = plan(pKey(lv, ps), true);
    let n = 0;
    undoable('繰り越しました', () => {
      src.tasks.forEach(t => {
        // 同じタスクがすでにあれば増やさない。100件を超える分は元の期間に残す
        if (p.tasks.some(x => x.text === t.text)) { t.carried = true; return; }
        if (p.tasks.length >= 100) return;
        p.tasks.push({ id: uid(), text: t.text, done: false, from: src.key, ...(t.subjectId ? { subjectId: t.subjectId } : {}) }); t.carried = true; n++;
      });
      S.carryDone[pKey(lv, ps)] = true; save();
    });
    $('#snack span').textContent = n ? `${n}件を繰り越しました` : 'すでに入っていたので、新しく増やしませんでした';
    render();
  },
  carrySkip: el => { S.carryDone[pKey(el.dataset.lv, +el.dataset.ps)] = true; save(); render(); },
  aiPlan: () => planSheet(),
  planCopy: async () => { const ok = await copyText(buildPlanPrompt()); toast(ok ? '依頼文をコピーしました。AIに貼り付けてください' : 'コピーできませんでした'); },
  planImport: () => {
    const err = m => { $('#planErr').textContent = m; };
    const parsed = parsePlan($('#planIn').value);
    if (!parsed.length) return err('読み取れませんでした。AIの答えを「#年」「#月」などの行も含めて、まるごと貼り付けてください。');
    const nT = parsed.reduce((a, p) => a + p.tasks.length, 0), nG = parsed.filter(p => p.goal).length;
    if (!confirm(`目標 ${nG}件・タスク ${nT}件を取り込みます。よろしいですか？`)) return;
    undoable('計画を取り込みました', () => {
      for (const p of parsed) {
        const pl = plan(p.key, true);
        if (p.goal) pl.goal = p.goal;
        for (const t of p.tasks) if (!pl.tasks.some(x => x.text === t.text) && pl.tasks.length < 100) pl.tasks.push({ id: uid(), text: t.text, done: false, ...(t.subjectId ? { subjectId: t.subjectId } : {}) });
      }
      save();
    });
    closeSheet(); view = 'goal'; goalLv = 'd'; goalPs = today(); render();
  },
  pomoToggle: () => {
    S.pomo.on = !S.pomo.on;
    const r = running(), now = Date.now();
    if (S.pomo.on) {
      unlockAudio();
      if (r && !isSys(r.subjectId)) { r.pomoEnd = now - r.start < S.pomo.work * MIN ? r.start + S.pomo.work * MIN : now + S.pomo.work * MIN; r.pomoN = 1; }
    } else if (r) { delete r.pomoEnd; delete r.pomoResume; }
    save(); render(); toast(S.pomo.on ? `🍅 ポモドーロ ON（${S.pomo.work}分集中）` : 'ポモドーロ OFF');
  },
  move: el => {
    const list = userSubjects(), i = list.findIndex(s => s.id === el.dataset.id), j = i + +el.dataset.d;
    if (i < 0 || j < 0 || j >= list.length) return;
    const a = S.subjects.indexOf(list[i]), b = S.subjects.indexOf(list[j]);
    [S.subjects[a], S.subjects[b]] = [S.subjects[b], S.subjects[a]];
    save(); render();
  },
  syncConnect: async () => {
    const token = ($('#ghToken').value || '').trim();
    const err = m => { syncErrMsg = m; const e = $('#syncErr'); if (e) e.textContent = m; };
    if (!/^(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})$/.test(token)) return err('トークンの形が正しくありません（ghp_ で始まる文字をそのまま貼り付けてください）');
    err('接続中…');
    try {
      setSync({ token });
      const list = await gh('/gists?per_page=100');
      const found = list.find(g => g.files && g.files[GIST_FILE]);
      if (found) {
        setSync({ token, gistId: found.id, auto: true, syncedAt: Date.parse(found.updated_at) });
        syncErrMsg = '';
        if (confirm('クラウドに記録が見つかりました。この端末に読み込みますか？\n（「キャンセル」なら、この端末の記録でクラウドを上書きします）')) await syncPull();
        else if (confirm('この端末の記録でクラウドを上書きします。よろしいですか？')) await syncPush(true);
        else { setSync({}); return err('接続を取りやめました'); }
      } else {
        const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'DayLog（1日の記録タイマー）のデータ', public: false, files: { [GIST_FILE]: { content: payload() } } }) });
        setSync({ token, gistId: g.id, auto: true, syncedAt: Date.parse(g.updated_at), lastPush: Date.now() });
        syncErrMsg = '';
      }
      render(); if (!$('#snack').classList.contains('show')) toast('同期をはじめました ☁'); // 読み込みの「元に戻す」を消さない
    } catch (e) {
      setSync({});
      err(e && e.status === 401 ? 'トークンが正しくありません' : e && e.status === 403 ? 'このトークンには gist の権限がありません' : '接続できませんでした（通信を確認してください）');
    }
  },
  syncNow: async () => { try { const r = await syncPush(); toast(r === 'conflict' ? 'ほかの端末の更新があります。上のお知らせから選んでください' : r === 'busy' ? '同期中です。少しあとで自動で保存します' : r === 'empty' ? '記録がないので保存しませんでした' : '保存しました ☁'); } catch (e) { syncFail(e); toast('保存できませんでした'); } },
  syncPull: async () => {
    if (!confirm('クラウドの記録をこの端末に読み込みます。この端末の記録は置き換えられます。よろしいですか？（直後なら元に戻せます）')) return;
    try { await syncPull(); } catch (e) { syncFail(e); toast('読み込めませんでした'); }
  },
  syncForce: async () => {
    if (!confirm('この端末の記録で、クラウドの記録を上書きします。ほかの端末で増えた記録は消えます。よろしいですか？')) return;
    try { await syncPush(true); render(); toast('上書きしました ☁'); } catch (e) { syncFail(e); toast('保存できませんでした'); }
  },
  syncOff: () => {
    if (!confirm('同期の接続を解除しますか？（この端末とクラウドの記録はどちらも残ります）')) return;
    setSync({}); syncConflict = false; syncErrMsg = ''; clearTimeout(syncT); render(); toast('接続を解除しました');
  },
  snackDo: () => { const f = snackFn; hideSnack(); if (f) f(); },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACT[el.dataset.act]; if (!f) return;
  if (el.tagName !== 'A') e.preventDefault(); // リンクはそのまま開かせる
  f(el);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

let toastT;
function toast(msg) {
  hideSnack();
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
let snackT, snackFn = null;
function snack(msg, label, fn, ms = 6000) {
  $('#toast').classList.remove('show');
  const s = $('#snack');
  s.innerHTML = `<span>${esc(msg)}</span>${label ? `<button data-act="snackDo">${esc(label)}</button>` : ''}`;
  snackFn = fn; s.classList.add('show');
  clearTimeout(snackT); snackT = setTimeout(hideSnack, ms);
}
function hideSnack() { const s = $('#snack'); if (s) s.classList.remove('show'); snackFn = null; }

/* iPhone は「タップの中で」音声を有効化しないと、あとから音が鳴らない。
 * 休憩ボタンを押したときに1回だけ作って使い回す（毎回作ると上限に達して鳴らなくなる）。 */
let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => { });
  } catch (e) { }
}
function chime() {
  try {
    unlockAudio(); const C = audioCtx; if (!C) return;
    [880, 1175].forEach((f, i) => {
      const o = C.createOscillator(), g = C.createGain(); o.frequency.value = f; o.connect(g); g.connect(C.destination);
      const t0 = C.currentTime + i * 0.25; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.start(t0); o.stop(t0 + 0.65);
    });
  } catch (e) { }
}

/* ---------- tick ---------- */
let lastDay = today(), lastMin = -1, pressing = false, pressT;
document.addEventListener('pointerdown', () => { pressing = true; clearTimeout(pressT); pressT = setTimeout(() => { pressing = false; }, 5000); }, true);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { clearTimeout(pressT); pressT = setTimeout(() => { pressing = false; }, 400); }, true));
setInterval(() => {
  if (settle()) {
    const ev = pomoEvent; bgRender();
    toast(ev === 'short' || ev === 'long' ? `🍅 おつかれさま！${S.pomo[ev]}分休憩` : ev === 'work' ? '🍅 休憩終了。作業を再開しました' : '休憩終了！');
    chime(); vibrate([200, 100, 200]); return;
  }
  if (today() !== lastDay) {
    if (viewDay === lastDay) viewDay = today();
    if (goalPs === pStart(goalLv, lastDay)) goalPs = pStart(goalLv, today()); // 目標タブも「今日／今週…」を追いかける
    lastDay = today(); bgRender(); return;
  }
  const r = running(), el = $('#tick');
  if (view === 'home' && el) {
    const end = r && (r.plannedEnd || r.pomoEnd);
    if (end) {
      el.textContent = mmss(end - Date.now());
      const bar = $('#tickbar'); if (bar) bar.style.width = Math.min(100, (Date.now() - r.start) / (end - r.start) * 100) + '%';
    } else if (r) el.textContent = clock(Date.now() - r.start);
    else { const last = S.entries.filter(e => e.end != null).sort((a, b) => b.end - a.end)[0]; if (last && last.end > today() - 12 * HOUR) el.textContent = clock(Date.now() - last.end); }
  }
  const m = new Date().getMinutes();
  if (m !== lastMin && !pressing) { // 指で押している最中に画面を作り直すとタップが効かなくなるので待つ
    lastMin = m;
    if (!sheetOpen() && (view === 'home' || (view === 'line' && viewDay === today()))) render(); // 合計・帯・止め忘れ表示を毎分更新
  }
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (settle() && pomoEvent) toast(pomoEvent === 'short' || pomoEvent === 'long' ? `🍅 ${S.pomo[pomoEvent]}分休憩に入りました` : pomoEvent === 'work' ? '🍅 作業を再開しました' : '休憩が終わりました');
    if (!sheetOpen()) bgRender(); syncCheck();
  }
  else if (syncT) { clearTimeout(syncT); syncT = null; syncPush().catch(() => { }); } // 閉じる前に保存しておく
});
window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); bgRender(); } });
// iPhoneは裏から戻ると音が止まっていることがあるので、タップのたびに音を起こし直す
document.addEventListener('touchend', () => { if (audioCtx && audioCtx.state !== 'running') audioCtx.resume().catch(() => { }); }, true);
document.addEventListener('click', () => { if (!audioCtx && running()) unlockAudio(); }, true);

settle();
render();
syncCheck();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
