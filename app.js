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
2. 改善点（特に空白時間・休憩の取り方・睡眠・集中が続いた時間帯）
3. 今日の具体的な時間割の提案`;
const DEFAULT_PROMPT_WEEK =
`以下は私の1週間の時間の使い方の記録です。「空白」は何も記録していない時間です。「：」のあとは、そのとき何をしたかのメモです。
この記録をもとに、次の3点をフィードバックしてください。
1. この1週間の傾向（よくできた日とそうでない日の違い、睡眠との関係など）
2. 目標に対しての達成度と、足りなかった原因
3. 来週の具体的な改善プラン`;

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
function dur(ms) { const m = Math.round(ms / MIN), h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? `${h}時間${mm}分` : `${h}時間`) : `${mm}分`; }
function clock(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; }
function mmss(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }
function dateLabel(ds) { const d = new Date(ds); return `${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`; }
function md(ds) { const d = new Date(ds); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; }
function isoDate(ds) { const d = new Date(ds); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function today() { return dayStart(Date.now()); }
function vibrate(p = 12) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } }
const isSys = id => SYS.some(x => x.id === id);

/* ---------- state ---------- */
function fresh() {
  return {
    v: 2, subjects: SYS.map(x => ({ ...x })), entries: [], prompt: DEFAULT_PROMPT, promptWeek: DEFAULT_PROMPT_WEEK,
    video: { 5: 0, 10: 0, 15: 0 }, lastSubject: null, lastBackup: null, backupSnooze: 0,
    pomo: { on: false, work: 25, short: 5, long: 15, every: 4 },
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
  s.entries = d.entries.filter(e => e && okId(e.id) && okId(e.subjectId) && Number.isFinite(e.start) && (e.end == null || (Number.isFinite(e.end) && e.end > e.start)))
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
  run.slice(0, -1).forEach(e => { e.end = Math.min(Date.now(), e.start + MIN); delete e.plannedEnd; }); // 記録中は1つだけ
  if (typeof s.prompt !== 'string') s.prompt = DEFAULT_PROMPT;
  if (typeof s.promptWeek !== 'string') s.promptWeek = DEFAULT_PROMPT_WEEK;
  const v = s.video && typeof s.video === 'object' ? s.video : {};
  s.video = {};
  for (const m of [5, 10, 15]) s.video[m] = Number.isInteger(v[m]) && v[m] >= -1 && v[m] < VIDEOS[m].length ? v[m] : 0;
  if (!okId(s.lastSubject) || isSys(s.lastSubject)) s.lastSubject = null;
  if (!Number.isFinite(s.lastBackup)) s.lastBackup = null;
  if (!Number.isFinite(s.backupSnooze)) s.backupSnooze = 0;
  const p = s.pomo && typeof s.pomo === 'object' ? s.pomo : {};
  const pick = (k, d) => POMO_OPTS[k].includes(+p[k]) ? +p[k] : d;
  s.pomo = { on: p.on === true, work: pick('work', 25), short: pick('short', 5), long: pick('long', 15), every: pick('every', 4) };
  delete s.savedAt;
  return s;
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.subjects) && Array.isArray(s.entries)) return sanitize(s);
  } catch (e) { }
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
      if (r.pomoResume && S.pomo.on && !document.hidden && now - t < 90000 && subjAlive(r.pomoResume)) {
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
    for (let d = dayStart(e.start); d < end; d = addDays(d, 1)) days.add(d);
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
  settle();
  const r = running(), now = Date.now();
  if (r && r.subjectId === id && !r.plannedEnd) {
    const f = stopRunning(now);
    if (id === SLEEP_ID) toast('おはようございます ☀');
    else if (canMemo(f)) offerMemo(f, `${subj(id).name} を停止（${dur(f.end - f.start)}）`);
    else toast(`${subj(id).name} を停止`);
  } else {
    const prev = stopRunning(now);
    const e = { id: uid(), subjectId: id, start: now, end: null };
    if (!isSys(id) && S.pomo.on) { e.pomoEnd = now + S.pomo.work * MIN; e.pomoN = 1; unlockAudio(); }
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
function undoable(msg, fn) {
  const snap = JSON.stringify(S);
  fn();
  snack(msg, '元に戻す', () => { S = sanitize(JSON.parse(snap)); save(); closeSheet(); render(); toast('元に戻しました'); }, 8000);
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
  return g ? `（目標 ${dur(g)}・${Math.round(ms / g * 100)}%）` : '';
}
function buildCopy(ds) {
  const isToday = ds === today();
  const lines = dayLines(ds);
  const t = totals(ds);
  const sum = t.list.map(([id, ms]) => `${subj(id).name}：${dur(ms)}${goalText(id, ms)}`);
  sum.push(`空白：${dur(t.blank)}`);
  const head = `■ ${isoDate(ds)}(${WD[new Date(ds).getDay()]}) の記録${isToday ? `（${hm(Date.now())} 時点）` : ''}`;
  return `${S.prompt.trim()}\n\n${head}\n${lines.length ? lines.join('\n') : '（記録なし）'}\n\n■ 合計\n${sum.join('\n')}\n勉強など（休憩・睡眠以外）：${dur(studyTime(t.list))} ／ 空白：${dur(t.blank)}`;
}
function buildWeekCopy(ws) {
  const t = weekTotals(ws);
  const days = weekDays(ws).filter(d => d <= today());
  const body = days.map(d => { const l = dayLines(d); return `【${md(d)}】\n${l.length ? l.join('\n') : '（記録なし）'}`; }).join('\n\n');
  const sum = t.list.map(([id, ms]) => `${subj(id).name}：${dur(ms)}（1日平均 ${dur(ms / Math.max(1, t.n))}）${goalText(id, ms, t.n)}`);
  sum.push(`空白：${dur(t.blank)}`);
  return `${S.promptWeek.trim()}\n\n■ ${isoDate(ws)}〜${isoDate(addDays(ws, 6))} の記録（${t.n}日分）\n\n${body}\n\n■ 1週間の合計\n${sum.join('\n')}\n勉強など（休憩・睡眠以外）：${dur(studyTime(t.list))}`;
}
function copySync(text) {
  const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.fontSize = '16px';
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
  ta.remove(); return ok;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) { return copySync(text); }
}

/* ---------- render ---------- */
function render() {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + view));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.v === view));
  if (view === 'home') renderHome();
  if (view === 'line') lineMode === 'week' ? renderWeek() : renderLine();
  if (view === 'set') renderSet();
}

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
      <div class="row">${VIDEOS[r.mins] ? `<button class="btn" data-act="video" data-m="${r.mins}">▶ 動画を開く</button>` : ''}<button class="btn ${pomo ? 'go' : 'stop'}" data-act="stop">${pomo ? '作業に戻る' : '休憩を終える'}</button></div>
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
      <div class="meta">${dayStart(r.start) === today() ? '' : '昨日の '}${hm(r.start)} に就寝</div>
      <div class="row"><button class="btn go" data-act="stop">☀ おはよう（起床）</button></div>
    </div>`;
  }
  if (r) {
    const s = subj(r.subjectId), long = now - r.start > 3 * HOUR;
    return `<div class="now live" style="--c:${s.color}">
      <div class="lbl"><span class="dot"></span>記録中</div>
      <div class="name">${esc(s.name)}</div>
      <div class="big" id="tick">${clock(now - r.start)}</div>
      <div class="meta">${dayStart(r.start) === today() ? '' : '昨日の '}${hm(r.start)} から${r.note ? ` ・ ${esc(r.note)}` : ''}</div>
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
  clearTimeout(syncT); syncT = setTimeout(() => { syncT = null; syncPush().catch(syncFail); }, 15000);
}
async function syncPush(force) {
  const c = syncCfg(); if (!c.gistId || syncBusy) return;
  if (!force && !S.entries.length) return; // 空のデータでクラウドを上書きしない（全消去の事故防止）
  syncBusy = true;
  try {
    if (!force) {
      const g = await gh('/gists/' + c.gistId);
      if (c.syncedAt && Date.parse(g.updated_at) > c.syncedAt + 2000) { syncConflict = true; render(); return 'conflict'; }
    }
    const r = await gh('/gists/' + c.gistId, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content: payload() } } }) });
    setSync({ ...syncCfg(), syncedAt: Date.parse(r.updated_at), lastPush: Date.now() });
    syncConflict = false; syncErrMsg = '';
    if (view === 'set') render();
    return 'ok';
  } finally { syncBusy = false; }
}
async function syncPull() {
  const c = syncCfg(); if (!c.gistId) return;
  const g = await gh('/gists/' + c.gistId);
  const d = await readGist(g);
  undoable('クラウドの記録を読み込みました', () => { S = sanitize(d); localStorage.setItem(KEY, JSON.stringify(S)); });
  setSync({ ...syncCfg(), syncedAt: Date.parse(g.updated_at), lastPull: Date.now() });
  syncConflict = false; syncErrMsg = '';
  render();
}
async function syncCheck() {
  const c = syncCfg(); if (!c.gistId || syncBusy || navigator.onLine === false) return;
  try {
    const g = await gh('/gists/' + c.gistId);
    const newer = c.syncedAt && Date.parse(g.updated_at) > c.syncedAt + 2000;
    if (newer !== syncConflict) { syncConflict = newer; if (!sheetOpen()) render(); }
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
  if (userSubjects().some(s => s.name === name && s.id !== id)) { $('#sErr').textContent = '同じ名前の科目があります'; return; }
  if (id) { const s = subj(id); s.name = name; s.color = color; s.goal = goal; }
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
  let a = toT(av);
  let e;
  if (old && old.end == null) {
    if (a > now) return err('開始は現在より前にしてください');
    e = { ...old, subjectId: sub, start: a };
    if (e.plannedEnd && sub !== BREAK_ID) { delete e.plannedEnd; delete e.mins; }
  } else {
    const bv = $('#eB').value; if (!bv) return err('終了時刻を入力してください');
    let b = toT(bv);
    if (b <= a) b = addDays(b, 1);
    if (a >= now) return err('未来の時間は記録できません');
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
    settle(); const f = stopRunning(); vibrate();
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
  fill: el => entrySheet(null, Math.floor(+el.dataset.a / MIN) * MIN, Math.floor(+el.dataset.b / MIN) * MIN),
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
  week: el => { const n = addDays(weekStart(viewDay), 7 * +el.dataset.d); if (n > today()) return; viewDay = n; render(); },
  openDay: el => { viewDay = +el.dataset.day; lineMode = 'day'; lineScrolled = false; window.scrollTo(0, 0); render(); },
  goToday: () => { viewDay = today(); lineScrolled = false; render(); },
  copy: el => el.dataset.k ? copySheet(el.dataset.k, +el.dataset.v) : copySheet(),
  copyPick: el => copySheet(el.dataset.k, +el.dataset.v),
  doCopy: async () => { const ok = await copyText($('#cText').textContent); toast(ok ? 'コピーしました。AI に貼り付けてください' : 'コピーできませんでした。長押しで選択してください'); if (ok) vibrate(); },
  // <a> のリンク移動はそのまま行わせ、その前にコピーだけ済ませる（ポップアップ扱いされないように同期で開始）
  copyOpen: () => {
    const text = $('#cText').textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => copySync(text)); else copySync(text);
    toast('コピーしました。AI の入力欄に貼り付けてください');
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
    const json = JSON.stringify(S, null, 1);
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
      try {
        const d = JSON.parse(await inp.files[0].text());
        if (!Array.isArray(d.subjects) || !Array.isArray(d.entries)) throw 0;
        if (!confirm(`記録 ${d.entries.length} 件を読み込みます。今の記録は置き換えられます。よろしいですか？`)) return;
        undoable('読み込みました', () => { S = sanitize(d); save(); });
        render();
      } catch (e) { toast('読み込めないファイルです'); }
    };
    inp.click();
  },
  wipe: () => {
    if (!confirm('すべての記録と科目を消去します。よろしいですか？（直後なら「元に戻す」で戻せます）')) return;
    undoable('すべて消去しました', () => { S = fresh(); save(); });
    render();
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
      render(); toast('同期をはじめました ☁');
    } catch (e) {
      setSync({});
      err(e && e.status === 401 ? 'トークンが正しくありません' : e && e.status === 403 ? 'このトークンには gist の権限がありません' : '接続できませんでした（通信を確認してください）');
    }
  },
  syncNow: async () => { try { const r = await syncPush(); toast(r === 'conflict' ? 'ほかの端末の更新があります。上のお知らせから選んでください' : '保存しました ☁'); } catch (e) { syncFail(e); toast('保存できませんでした'); } },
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
    if (audioCtx.state === 'suspended') audioCtx.resume();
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
    const ev = pomoEvent; render();
    toast(ev === 'short' || ev === 'long' ? `🍅 おつかれさま！${S.pomo[ev]}分休憩` : ev === 'work' ? '🍅 休憩終了。作業を再開しました' : '休憩終了！');
    chime(); vibrate([200, 100, 200]); return;
  }
  if (today() !== lastDay) { if (viewDay === lastDay) viewDay = today(); lastDay = today(); render(); return; }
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
  if (!document.hidden) { settle(); if (!sheetOpen()) render(); syncCheck(); }
  else if (syncT) { clearTimeout(syncT); syncT = null; syncPush().catch(() => { }); } // 閉じる前に保存しておく
});
window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); render(); } });

settle();
render();
syncCheck();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
