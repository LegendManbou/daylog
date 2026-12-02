'use strict';
/* DayLog — 1日の記録タイマー
 * 開始・終了の「時刻」を保存するので、アプリを閉じても画面を消しても時間はズレない。 */

const KEY = 'daylog.v1';
const MIN = 60000, HOUR = 3600000;
const PXH = 64; // タイムライン 1時間あたりの高さ(px)
const PALETTE = ['#5B8CFF', '#FF6B6B', '#2EC4B6', '#FFB020', '#9B5DE5', '#00A6FB', '#F15BB5', '#7BC950', '#FF8C42', '#E07A5F', '#3D9970', '#C0A16B'];
const BREAK_ID = 'break';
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
`以下は私の1日（0:00〜24:00）の時間の使い方の記録です。「空白」は何も記録していない時間です。
この記録をもとに、次の3点をフィードバックしてください。
1. 良かった点
2. 改善点（特に空白時間・休憩の取り方・集中が続いた時間帯）
3. 今日の具体的な時間割の提案`;

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const WD = '日月火水木金土';
function dayStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
function addDays(ds, n) { const d = new Date(ds); d.setDate(d.getDate() + n); return d.getTime(); }
function hm(t, ds) { if (ds != null && t >= addDays(ds, 1)) return '24:00'; const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function dur(ms) { const m = Math.round(ms / MIN), h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? `${h}時間${mm}分` : `${h}時間`) : `${mm}分`; }
function clock(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; }
function mmss(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }
function dateLabel(ds) { const d = new Date(ds); return `${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]})`; }
function isoDate(ds) { const d = new Date(ds); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function today() { return dayStart(Date.now()); }
function vibrate(p = 12) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } }

/* ---------- state ---------- */
function fresh() {
  return { v: 1, subjects: [{ id: BREAK_ID, name: '休憩', color: '#94A3B8', system: true }], entries: [], prompt: DEFAULT_PROMPT, video: { 5: 0, 10: 0, 15: 0 }, lastSubject: null };
}
/* 壊れた／書き換えられたデータで画面が落ちないように整える */
function sanitize(d) {
  const okColor = c => typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c);
  const okId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v); // HTMLに埋め込むIDは英数字のみ許可
  const s = Object.assign(fresh(), d);
  s.subjects = d.subjects.filter(x => x && okId(x.id) && typeof x.name === 'string')
    .map(x => ({ ...x, name: x.name.slice(0, 40), color: okColor(x.color) ? x.color : '#64748B' }));
  if (!s.subjects.some(x => x.id === BREAK_ID)) s.subjects.unshift(fresh().subjects[0]);
  s.entries = d.entries.filter(e => e && okId(e.id) && okId(e.subjectId) && Number.isFinite(e.start) && (e.end == null || (Number.isFinite(e.end) && e.end > e.start)))
    .map(e => {
      const x = { ...e };
      if (x.end != null || !Number.isFinite(x.plannedEnd)) delete x.plannedEnd;
      if (x.mins != null) x.mins = [5, 10, 15].includes(+x.mins) ? +x.mins : undefined;
      return x;
    });
  const run = s.entries.filter(e => e.end == null);
  run.slice(0, -1).forEach(e => { e.end = Math.min(Date.now(), e.start + MIN); delete e.plannedEnd; }); // 記録中は1つだけ
  if (typeof s.prompt !== 'string') s.prompt = DEFAULT_PROMPT;
  const v = s.video && typeof s.video === 'object' ? s.video : {};
  s.video = {};
  for (const m of [5, 10, 15]) s.video[m] = Number.isInteger(v[m]) && v[m] >= -1 && v[m] < VIDEOS[m].length ? v[m] : 0;
  if (!okId(s.lastSubject)) s.lastSubject = null;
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
}
// ブラウザが容量不足のときに記録を勝手に消さないよう、永続保存をお願いしておく
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }

let view = 'home';
let viewDay = today();
let lineScrolled = false;

const subj = id => S.subjects.find(s => s.id === id) || { id, name: '（削除した科目）', color: '#64748B' };
const userSubjects = () => S.subjects.filter(s => !s.system && !s.deleted);
const running = () => S.entries.find(e => e.end == null);

/* 休憩が予定時刻を過ぎていたら、その時刻で終了扱いにする */
function settle() {
  const r = running();
  if (r && r.plannedEnd && Date.now() >= r.plannedEnd) {
    r.end = r.plannedEnd; delete r.plannedEnd; save(); return true;
  }
  return false;
}
function stopRunning(t = Date.now()) {
  const r = running(); if (!r) return null;
  r.end = t; delete r.plannedEnd;
  if (r.end - r.start < 10000) S.entries = S.entries.filter(e => e !== r); // 誤タップ(10秒未満)は記録しない
  return r;
}
function toggleSubject(id) {
  settle();
  const r = running(), now = Date.now();
  if (r && r.subjectId === id && !r.plannedEnd) { stopRunning(now); toast(`${subj(id).name} を停止`); }
  else {
    stopRunning(now);
    S.entries.push({ id: uid(), subjectId: id, start: now, end: null });
    S.lastSubject = id;
    toast(`${subj(id).name} を開始`);
  }
  vibrate(); save(); render();
}
function startBreak(min) {
  settle();
  const now = Date.now();
  stopRunning(now);
  S.entries.push({ id: uid(), subjectId: BREAK_ID, start: now, end: null, plannedEnd: now + min * MIN, mins: min });
  vibrate(); save(); render();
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

/* ---------- AI 用コピー文 ---------- */
function buildCopy(ds) {
  const { segs, gaps } = daySegments(ds);
  const isToday = ds === today();
  const items = [
    ...segs.map(s => ({ a: s.a, b: s.b, name: subj(s.e.subjectId).name, live: s.e.end == null && isToday })),
    ...gaps.map(g => ({ a: g.a, b: g.b, name: '空白' })),
  ].filter(i => i.b - i.a >= MIN).sort((x, y) => x.a - y.a);
  const lines = items.map(i => `${hm(i.a, ds)}-${i.live ? '現在' : hm(i.b, ds)}　${i.name}（${dur(i.b - i.a)}）`);
  const t = totals(ds);
  const sum = t.list.map(([id, ms]) => `${subj(id).name}：${dur(ms)}`);
  sum.push(`空白：${dur(t.blank)}`);
  const head = `■ ${isoDate(ds)}(${WD[new Date(ds).getDay()]}) の記録${isToday ? `（${hm(Date.now())} 時点）` : ''}`;
  return `${S.prompt.trim()}\n\n${head}\n${lines.length ? lines.join('\n') : '（記録なし）'}\n\n■ 合計\n${sum.join('\n')}\n記録あり：${dur(t.rec)} ／ 空白：${dur(t.blank)}`;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { }
    ta.remove(); return ok;
  }
}

/* ---------- render ---------- */
function render() {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + view));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.v === view));
  if (view === 'home') renderHome();
  if (view === 'line') renderLine();
  if (view === 'set') renderSet();
}

function nowCardHTML() {
  const r = running(), now = Date.now();
  if (r && r.plannedEnd) {
    const total = r.plannedEnd - r.start, left = r.plannedEnd - now;
    return `<div class="now live" style="--c:${subj(BREAK_ID).color}">
      <div class="lbl"><span class="dot"></span>休憩中（${r.mins || Math.round(total / MIN)}分）</div>
      <div class="big" id="tick">${mmss(left)}</div>
      <div class="meta">${hm(r.start)} から ・ ${hm(r.plannedEnd)} に自動で終了</div>
      <div class="prog"><i id="tickbar" style="width:${Math.min(100, (now - r.start) / total * 100)}%"></i></div>
      <div class="row"><button class="btn" data-act="video" data-m="${r.mins || 5}">▶ 動画を開く</button><button class="btn stop" data-act="stop">休憩を終える</button></div>
    </div>`;
  }
  if (r) {
    const s = subj(r.subjectId);
    return `<div class="now live" style="--c:${s.color}">
      <div class="lbl"><span class="dot"></span>記録中</div>
      <div class="name">${esc(s.name)}</div>
      <div class="big" id="tick">${clock(now - r.start)}</div>
      <div class="meta">${dayStart(r.start) === today() ? '' : '昨日の '}${hm(r.start)} から</div>
      ${now - r.start > 3 * HOUR ? `<div class="warn">3時間以上つづいています。止め忘れていたら「時間を直す」で終了時刻を直せます。</div>` : ''}
      <div class="row">${now - r.start > 3 * HOUR ? `<button class="btn" data-act="fixLong" data-id="${r.id}">時間を直す</button>` : ''}<button class="btn stop" data-act="stop">■ 停止</button></div>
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

function stripHTML(ds) {
  const { segs } = daySegments(ds), W = 24 * HOUR, isT = ds === today();
  const bars = segs.map(s => `<i style="left:${(s.a - ds) / W * 100}%;width:${(s.b - s.a) / W * 100}%;--c:${subj(s.e.subjectId).color}"></i>`).join('');
  const nowM = isT ? `<b style="left:calc(${(Date.now() - ds) / W * 100}% - 1px)"></b>` : '';
  return `<button class="strip" data-act="tab" data-v="line" data-today="1"><div class="bar">${bars}${nowM}</div><div class="ticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></button>`;
}

function totalsHTML(ds) {
  const t = totals(ds);
  if (!t.list.length) return `<div class="tot"><div class="note">まだ記録がありません</div></div>`;
  const max = Math.max(t.blank, ...t.list.map(x => x[1]));
  const row = (name, color, ms, cls = '') => `<div class="r ${cls}"><span class="nm"><span class="dot" style="--c:${color}"></span>${esc(name)}</span><span class="bar"><i style="width:${ms / max * 100}%;--c:${color}"></i></span><span class="v">${dur(ms)}</span></div>`;
  return `<div class="tot">${t.list.map(([id, ms]) => row(subj(id).name, subj(id).color, ms)).join('')}${row('空白', 'var(--faint)', t.blank, 'blank')}</div>`;
}

function renderHome() {
  const r = running(), t = today();
  const tot = totals(t);
  const byId = Object.fromEntries(tot.list);
  const subs = userSubjects();
  $('#v-home').innerHTML = `
    <header class="top">
      <div><div class="date">${dateLabel(t)}</div><h1>今日</h1></div>
      <button class="pill" data-act="copy"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>AI用にコピー</button>
    </header>
    ${nowCardHTML()}
    ${stripHTML(t)}
    <h2>科目 <small>タップで開始 / もう一度で停止</small></h2>
    <div class="grid">
      ${subs.map(s => `<button class="sbj ${r && r.subjectId === s.id ? 'on live' : ''}" style="--c:${s.color}" data-act="toggle" data-id="${s.id}" aria-pressed="${!!(r && r.subjectId === s.id)}">
        <span class="n"><span class="dot"></span>${esc(s.name)}</span>
        <span class="t">${r && r.subjectId === s.id ? '記録中' : '今日 ' + dur(byId[s.id] || 0)}</span></button>`).join('')}
      ${subs.length ? '' : '<div class="empty-hint">まずは「科目を追加」から、数学・英語などを登録しましょう。</div>'}
      <button class="sbj add" data-act="addSubject"><span>＋</span>科目を追加</button>
    </div>
    <h2>休憩 <small>押すと動画が開き、時間になったら自動で終了</small></h2>
    <div class="breaks">
      ${[5, 10, 15].map(m => `<button class="brk" data-act="break" data-m="${m}">${m}分<small>${S.video[m] >= 0 ? '動画あり' : '動画なし'}</small></button>`).join('')}
    </div>
    <button class="linkbtn" data-act="videos">♪ 休憩の動画を選ぶ</button>
    <h2>今日の合計</h2>
    ${totalsHTML(t)}
  `;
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
      <b>${esc(sb.name)}</b><span>${hm(s.a, ds)} – ${live ? '記録中' : hm(s.b, ds)} ・ ${dur(s.b - s.a)}</span></button>`;
  }).join('');
  const gapH = gaps.filter(g => g.b - g.a >= 5 * MIN).map(g => {
    const top = y(g.a), h = y(g.b) - top;
    return `<button class="gap" style="top:${top + 1}px;height:${h - 2}px" data-act="fill" data-a="${g.a}" data-b="${g.b}">${h >= 26 ? `空白 ${dur(g.b - g.a)}　<em>＋記録する</em>` : ''}</button>`;
  }).join('');
  const nowY = isT ? y(Date.now()) : null;
  $('#v-line').innerHTML = `
    <div class="tl-head">
    <div class="daynav">
      <button class="arrow" data-act="day" data-d="-1" aria-label="前の日">‹</button>
      <div class="d"><b>${dateLabel(ds)}</b><small>${isT ? '今日' : ds === addDays(today(), -1) ? '昨日' : `<button data-act="goToday" class="linkbtn" style="padding:0">今日に戻る</button>`}</small></div>
      <button class="arrow" data-act="day" data-d="1" ${isT ? 'disabled' : ''} aria-label="次の日">›</button>
    </div>
    <div class="tl-actions">
      <button class="pill" data-act="manual">＋ 手入力で記録</button>
      <button class="pill primary" data-act="copy" data-day="${ds}">AI用にコピー</button>
    </div>
    </div>
    <div class="chips"><span class="chip">記録 <b>${dur(t.rec)}</b></span><span class="chip">空白 <b>${dur(t.blank)}</b></span>${t.list.slice(0, 3).map(([id, ms]) => `<span class="chip" style="--c:${subj(id).color}"><span class="dot"></span> ${esc(subj(id).name)} <b>${dur(ms)}</b></span>`).join('')}</div>
    <div class="tl" id="tl" style="height:${24 * PXH}px">
      ${hours}
      ${isT ? `<div class="future" style="top:${nowY}px"></div>` : ''}
      ${gapH}${blocks}
      ${isT ? `<div class="nowline" style="top:${nowY}px"></div>` : ''}
    </div>
    <p class="note">ブロックをタップで編集・削除、点線の「空白」をタップでその時間に記録を追加できます。0時をまたいだ記録は自動で2日に分けて表示されます。</p>
  `;
  if (!lineScrolled) {
    lineScrolled = true;
    const target = isT ? nowY : (segs[0] ? y(segs[0].a) : 7 * PXH);
    const tl = $('#tl');
    requestAnimationFrame(() => window.scrollTo({ top: Math.max(0, tl.offsetTop + target - innerHeight * 0.4) }));
  }
}

function renderSet() {
  const subs = userSubjects();
  $('#v-set').innerHTML = `
    <header class="top"><div><h1>設定</h1></div></header>
    <h2>科目</h2>
    <div class="list">
      ${subs.map(s => `<button class="it" data-act="editSubject" data-id="${s.id}"><span class="dot" style="--c:${s.color}"></span><span class="grow">${esc(s.name)}</span><span class="chev">›</span></button>`).join('')}
      <button class="it" data-act="editSubject" data-id="${BREAK_ID}"><span class="dot" style="--c:${subj(BREAK_ID).color}"></span><span class="grow">休憩 <small style="color:var(--sub);font-weight:500">（色のみ変更可）</small></span><span class="chev">›</span></button>
      <button class="it add" data-act="addSubject">＋ 科目を追加</button>
    </div>
    <h2>AIへの依頼文 <small>コピー時に先頭に付きます</small></h2>
    <textarea class="prompt" id="prompt">${esc(S.prompt)}</textarea>
    <div class="row2"><button class="linkbtn" data-act="resetPrompt">初期の文に戻す</button></div>
    <h2>休憩の動画</h2>
    <div class="list"><button class="it" data-act="videos"><span class="grow">5分・10分・15分の動画を選ぶ</span><span class="chev">›</span></button></div>
    <h2>バックアップ</h2>
    <div class="row2">
      <button class="btn" data-act="export">書き出す</button>
      <button class="btn" data-act="import">読み込む</button>
    </div>
    <p class="note">記録はこのスマホのブラウザ内だけに保存されます。機種変更やブラウザのデータ削除の前に「書き出す」でファイルを保存してください。</p>
    <h2>使い方のコツ</h2>
    <p class="note">・ホーム画面に追加すると、アプリのように全画面で使えます（iPhone：共有 → ホーム画面に追加 ／ Android：メニュー → ホーム画面に追加）。<br>
    ・記録は「開始時刻」で保存されるので、アプリを閉じても画面を消しても計測は続きます。<br>
    ・押し忘れたときは、タイムラインの空白をタップして後から記録できます。<br>
    ・朝、タイムラインで昨日を開いて「AI用にコピー」→ AI に貼り付け。</p>
    <h2>危険な操作</h2>
    <button class="btn ghost danger-t" data-act="wipe" style="width:100%">すべての記録を消去</button>
    <p class="note" style="text-align:center;margin-top:16px">DayLog</p>
  `;
  $('#prompt').addEventListener('input', e => { S.prompt = e.target.value; save(); });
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
const sheetTitle = t => `<h3>${t}<button class="x" data-act="close" aria-label="閉じる">✕</button></h3>`;

function subjectSheet(id) {
  const isNew = !id, s = isNew ? null : subj(id), sys = s && s.system;
  const used = new Set(userSubjects().map(x => x.color));
  const color = s ? s.color : (PALETTE.find(c => !used.has(c)) || PALETTE[0]);
  const pal = PALETTE.includes(color) ? PALETTE : [color, ...PALETTE.slice(0, 11)];
  openSheet(`${sheetTitle(isNew ? '科目を追加' : sys ? '休憩の色' : '科目を編集')}
    ${sys ? '' : `<label class="field"><span>名前</span><input class="input" id="sName" maxlength="20" placeholder="例：数学、英単語、読書" value="${s ? esc(s.name) : ''}"></label>`}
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
  if (id === BREAK_ID) { subj(BREAK_ID).color = color; save(); closeSheet(); render(); return; }
  const name = nameEl.value.trim();
  if (!name) { $('#sErr').textContent = '名前を入力してください'; return; }
  if (userSubjects().some(s => s.name === name && s.id !== id)) { $('#sErr').textContent = '同じ名前の科目があります'; return; }
  if (id) { const s = subj(id); s.name = name; s.color = color; }
  else S.subjects.push({ id: uid(), name, color });
  save(); closeSheet(); render(); toast(id ? '保存しました' : `「${name}」を追加しました`);
}

/* 記録の編集 / 追加。entry があれば編集、なければ a〜b で新規 */
function entrySheet(entry, a, b) {
  const isNew = !entry;
  const live = entry && entry.end == null;
  const start = isNew ? a : entry.start;
  const end = isNew ? b : (entry.end ?? Date.now());
  const sel = isNew ? (S.lastSubject && !subj(S.lastSubject).deleted ? S.lastSubject : (userSubjects()[0] || {}).id) : entry.subjectId;
  const opts = [...userSubjects(), subj(BREAK_ID)];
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
    <div class="err" id="eErr"></div>
    <div class="row2">
      ${isNew ? '' : `<button class="btn ghost danger-t" data-act="delEntry" data-id="${entry.id}">削除</button>`}
      <button class="btn go" data-act="saveEntry" data-id="${isNew ? '' : entry.id}" data-base="${dayStart(start)}">保存</button>
    </div>
    ${isNew ? '<p class="note">終了が開始より前の時刻なら、翌日にまたがる記録として保存します。重なった既存の記録は自動で切り詰めます。</p>' : ''}`);
}
function saveEntry(id, base) {
  const err = m => { $('#eErr').textContent = m; };
  const sub = (document.querySelector('input[name=eSub]:checked') || {}).value;
  if (!sub) return err('科目を選んでください（なければ先に科目を追加）');
  const toT = v => { const [h, m] = v.split(':').map(Number); const d = new Date(base); d.setHours(h, m, 0, 0); return d.getTime(); };
  const av = $('#eA').value; if (!av) return err('開始時刻を入力してください');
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
    e = { id: id || uid(), subjectId: sub, start: a, end: b };
  }
  // 打ち間違い（例：10:00 のつもりで 01:00）で他の記録を消さないよう、重なるときは確認する
  const eEnd = e.end ?? Infinity;
  const hit = S.entries.filter(o => o.id !== e.id && o.start < eEnd && (o.end ?? Infinity) > e.start);
  if (hit.length) {
    const list = hit.slice(0, 5).map(o => `・${subj(o.subjectId).name} ${hm(o.start)}〜${o.end == null ? '記録中' : hm(o.end)}`).join('\n');
    if (!confirm(`次の記録と時間が重なります。重なった部分は上書きされます。\n\n${list}${hit.length > 5 ? `\n…ほか${hit.length - 5}件` : ''}\n\nよろしいですか？`)) return;
  }
  commit(e);
  closeSheet(); render(); toast('保存しました');
}

function copySheet(ds) {
  if (ds == null) ds = new Date().getHours() < 12 ? addDays(today(), -1) : today(); // 午前中は昨日をデフォルトに
  const y = addDays(today(), -1);
  const isPreset = ds === today() || ds === y;
  openSheet(`${sheetTitle('AI用にコピー')}
    <div class="seg">
      <button class="${ds === y ? 'on' : ''}" data-act="copyDay" data-day="${y}">昨日</button>
      <button class="${ds === today() ? 'on' : ''}" data-act="copyDay" data-day="${today()}">今日</button>
      ${isPreset ? '' : `<button class="on">${dateLabel(ds)}</button>`}
    </div>
    <pre class="copybox" id="cText">${esc(buildCopy(ds))}</pre>
    <div class="row2" style="margin-top:12px"><button class="btn go" data-act="doCopy">コピーする</button></div>
    <p class="note">依頼文は「設定 → AIへの依頼文」で変更できます。</p>`);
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
  tab: el => { view = el.dataset.v; if (view === 'line') { lineScrolled = false; if (el.dataset.today) viewDay = today(); } closeSheet(); window.scrollTo(0, 0); render(); },
  toggle: el => toggleSubject(el.dataset.id),
  stop: () => { settle(); const r = running(); stopRunning(); vibrate(); save(); render(); if (r) toast('停止しました'); },
  break: el => { unlockAudio(); startBreak(+el.dataset.m); },
  video: el => openVideo(+el.dataset.m),
  videos: () => videoSheet(),
  pickVideo: el => { S.video[el.dataset.m] = +el.dataset.i; save(); videoSheet(); render(); },
  addSubject: () => subjectSheet(null),
  editSubject: el => subjectSheet(el.dataset.id),
  saveSubject: el => saveSubject(el.dataset.id || null),
  delSubject: el => {
    const s = subj(el.dataset.id);
    if (!confirm(`「${s.name}」を削除しますか？\n（これまでの記録は残ります）`)) return;
    const r = running(); if (r && r.subjectId === s.id) stopRunning();
    s.deleted = true; save(); closeSheet(); render();
  },
  edit: el => { const e = S.entries.find(x => x.id === el.dataset.id); if (e) entrySheet(e); },
  fill: el => entrySheet(null, Math.floor(+el.dataset.a / MIN) * MIN, Math.floor(+el.dataset.b / MIN) * MIN),
  manual: () => {
    const isT = viewDay === today(), now = Date.now();
    const b = isT ? Math.floor(now / MIN) * MIN : viewDay + 10 * HOUR, a = Math.max(viewDay, b - 30 * MIN);
    entrySheet(null, a, b);
  },
  saveEntry: el => saveEntry(el.dataset.id || null, +el.dataset.base),
  delEntry: el => { if (!confirm('この記録を削除しますか？')) return; S.entries = S.entries.filter(e => e.id !== el.dataset.id); save(); closeSheet(); render(); toast('削除しました'); },
  day: el => { const n = addDays(viewDay, +el.dataset.d); if (n > today()) return; viewDay = n; lineScrolled = false; render(); },
  goToday: () => { viewDay = today(); lineScrolled = false; render(); },
  copy: el => copySheet(el.dataset.day ? +el.dataset.day : null),
  copyDay: el => copySheet(+el.dataset.day),
  doCopy: async () => { const ok = await copyText($('#cText').textContent); toast(ok ? 'コピーしました。AI に貼り付けてください' : 'コピーできませんでした。長押しで選択してください'); if (ok) { vibrate(); closeSheet(); } },
  close: () => closeSheet(),
  resetPrompt: () => { S.prompt = DEFAULT_PROMPT; save(); render(); toast('初期の文に戻しました'); },
  fixLong: el => {
    // 止め忘れ：いったん今で止めてから編集画面を開く
    const r = running(); if (!r || r.id !== el.dataset.id) return;
    stopRunning(); save(); render();
    const e = S.entries.find(x => x.id === el.dataset.id); if (e) entrySheet(e);
  },
  export: async () => {
    const name = `daylog-backup-${isoDate(today())}.json`;
    const json = JSON.stringify(S, null, 1);
    // スマホ（特にiPhoneのホーム画面アプリ）はダウンロードが効かないことがあるので、共有シートを優先
    try {
      const file = new File([json], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import: () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      try {
        const d = JSON.parse(await inp.files[0].text());
        if (!Array.isArray(d.subjects) || !Array.isArray(d.entries)) throw 0;
        if (!confirm(`記録 ${d.entries.length} 件を読み込みます。今の記録は置き換えられます。よろしいですか？`)) return;
        S = sanitize(d); save(); render(); toast('読み込みました');
      } catch (e) { toast('読み込めないファイルです'); }
    };
    inp.click();
  },
  wipe: () => {
    if (!confirm('すべての記録と科目を消去します。元に戻せません。よろしいですか？')) return;
    S = fresh(); save(); render(); toast('消去しました');
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACT[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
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
  if (settle()) { render(); toast('休憩終了！'); chime(); vibrate([200, 100, 200]); return; }
  if (today() !== lastDay) { if (viewDay === lastDay) viewDay = today(); lastDay = today(); render(); return; }
  const r = running(), el = $('#tick');
  if (view === 'home' && el) {
    if (r && r.plannedEnd) {
      el.textContent = mmss(r.plannedEnd - Date.now());
      const bar = $('#tickbar'); if (bar) bar.style.width = Math.min(100, (Date.now() - r.start) / (r.plannedEnd - r.start) * 100) + '%';
    } else if (r) el.textContent = clock(Date.now() - r.start);
    else { const last = S.entries.filter(e => e.end != null).sort((a, b) => b.end - a.end)[0]; if (last && last.end > today() - 12 * HOUR) el.textContent = clock(Date.now() - last.end); }
  }
  const m = new Date().getMinutes();
  if (m !== lastMin && !pressing) { // 指で押している最中に画面を作り直すとタップが効かなくなるので待つ
    lastMin = m;
    if (!$('#sheet').classList.contains('open') && (view === 'home' || (view === 'line' && viewDay === today()))) render(); // 合計・帯・止め忘れ表示を毎分更新
  }
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { settle(); if (!$('#sheet').classList.contains('open')) render(); } });
window.addEventListener('storage', e => { if (e.key === KEY) { S = load(); render(); } });

settle();
render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
