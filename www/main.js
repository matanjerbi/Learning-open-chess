import { Chess } from './lib/chess.js';
import { OPENINGS } from './openings.js';
import { FILMS } from './films.js';
import { Board, PIC } from './board.js';
import { think, LEVELS } from './engine.js';
import { speak, hush, canSpeak } from './voice.js';

const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const DAY = 864e5, WAIT = [0, 1, 3, 7, 16, 35];
const epd = f => f.split(' ').slice(0, 4).join(' ');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidi = s => esc(s).replace(/\u200f/g, '').replace(/[A-Za-z0-9][\w+#=!?–/-]*(?: [A-Za-z0-9][\w+#=!?–/-]*)*/g, m => `<bdi dir="ltr">${m}</bdi>`);
const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`, mv = s => `<span class="m">${ltr(s)}</span>`;
const rnd = a => a[Math.floor(Math.random() * a.length)], shuffle = a => [...a].sort(() => Math.random() - .5);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const short = o => bidi(o.name.split(' – ')[0]);

/* ---------- שמירה ---------- */
let S = { v: 2, st: {}, extra: {}, custom: [], level: 2, sound: true, voice: true, fast: false, star: {}, film: {}, days: [], side: 'w', last: {} };
try { S = { ...S, ...JSON.parse(localStorage.getItem('bythebook') || '{}') }; } catch { }
const save = () => { try { localStorage.setItem('bythebook', JSON.stringify(S)); } catch { } };
const today = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function mark() { const t = today(); if (S.days.at(-1) !== t) { S.days.push(t); S.days = S.days.slice(-400); } save(); }
function streak() { let n = 0; const d = new Date(), h = new Set(S.days); if (!h.has(today(d))) d.setDate(d.getDate() - 1); while (h.has(today(d))) { n++; d.setDate(d.getDate() - 1); } return n; }

/* ---------- צבעים: כל פתיחה צובעת את המסך ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const OWN = [['#a8447e', '#64204a', '#f7cbe2'], ['#7a5a3a', '#46301b', '#efdcc4'], ['#c2476b', '#74203b', '#fbd0dc'], ['#3f6f8f', '#1d3e55', '#d3e8f3']];
const PLAIN = { c: '#4a4660', d: '#2b2839', l: '#e6e2f2' };
const pal = o => ({ c: o.c, d: o.d, l: o.l, k: mix(o.d, '#000000', .42), sd: mix(o.c, '#ffffff', .3), sl: mix(o.l, '#ffffff', .5) });
function theme(o) { const v = pal(o); for (const n in v) document.documentElement.style.setProperty('--' + n, v[n]); }
const vars = o => { const v = pal(o); return `--cc:${v.c};--cd:${v.d};--cl:${v.l};--ck:${v.k};--sd:${v.sd};--sl:${v.sl}`; };

/* ---------- ספר ---------- */
let BOOK = [];
function parseLine(l) {
  const c = new Chess(), out = [], re = /([^\s{}]+)|\{([^}]*)\}/g; let m;
  while ((m = re.exec(l.m))) {
    if (m[2] !== undefined) { if (out.length) out.at(-1).note = m[2]; continue; }
    const before = c.fen(), x = c.move(m[1]);
    out.push({ san: x.san, from: x.from, to: x.to, lan: x.lan, piece: x.piece, color: x.color, cap: x.captured, before, after: c.fen(), k: epd(before) });
  }
  return out;
}
function build() {
  const all = [
    ...OPENINGS.map(o => ({ ...o, ...FILMS[o.id], lines: o.lines.map((l, i) => ({ ...l, film: FILMS[o.id].lines[i] })), art: `art/${o.id}.webp` })),
    ...S.custom.map((o, i) => { const [c, d, l] = OWN[i % OWN.length]; return { ...o, c, d, l, hook: 'הפתיחה שלך' }; })
  ];
  BOOK = all.map(o => {
    const op = { ...o, notes: {}, edges: {} };
    op.lines = [...o.lines, ...(S.extra[o.id] || []).map(l => ({ ...l, mine: true }))].map(l => ({ ...l, id: o.id + '|' + l.name, seq: parseLine(l), op }));
    for (const l of op.lines) for (const s of l.seq) if (s.note) op.notes[s.k + s.san] ??= s.note;
    for (const l of op.lines) for (const s of l.seq) { s.note = op.notes[s.k + s.san]; (op.edges[s.k] ??= new Map()).set(s.san, s); }
    // כמה מהלכים בתחילת הקו כבר נלמדו בקווים שלפניו
    const seen = new Set();
    for (const l of op.lines) { l.known = Math.max(0, l.seq.findIndex(s => !seen.has(s.k + s.san))); for (const s of l.seq) seen.add(s.k + s.san); }
    return op;
  });
}
const get = id => BOOK.find(o => o.id === id), mine = (l, s) => s.color === l.op.side;
const PN = { p: 'חייל', n: 'פרש', b: 'רץ', r: 'צריח', q: 'מלכה', k: 'מלך' };
function describe(l, s) { // הסבר למהלך שאין לו הערה כתובה
  const me = mine(l, s), who = me ? 'אתה' : s.color === 'w' ? 'לבן' : 'שחור', chk = s.san.includes('+') ? ' עם שח' : '';
  if (s.san.startsWith('O-O')) return me ? 'מצריחים. המלך בטוח והצריח נכנס למשחק.' : `${who} מצריח.`;
  if (s.cap) return `${who} לוקח ${PN[s.cap]} ב-${s.to}${chk}.`;
  if (s.piece === 'p') return `${who} מקדם חייל ל-${s.to}.`;
  return `${who} ${/[18]/.test(s.from[1]) && 'nb'.includes(s.piece) ? 'מפתח' : 'מעביר'} ${PN[s.piece]} ל-${s.to}${chk}.`;
}
const why = (l, s) => bidi(s.note || describe(l, s));

/* ---------- זיכרון לטווח ארוך ---------- */
const stat = (o, k) => S.st[o.id + '|' + k];
const isDue = l => S.star[l.id] && l.seq.some(s => mine(l, s) && (stat(l.op, s.k)?.due ?? 1 / 0) <= Date.now());
function record(o, k, good) {
  const id = o.id + '|' + k, x = S.st[id] || { b: 0, due: 0, ok: 0, bad: 0 }, now = Date.now();
  if (good) { x.ok++; if (now >= x.due) { x.b = Math.min(5, x.b + 1); x.due = now + WAIT[x.b] * DAY - DAY / 4; } }
  else { x.bad++; x.b = 0; x.due = now; }
  S.st[id] = x;
}

/* ---------- תחנות המסלול ---------- */
function stations(o) {
  const st = (t, id, name, sub, x = {}) => ({ t, id, name, sub, star: S.star[id] || 0, done: !!S.star[id], ...x }), out = [];
  if (o.intro) out.push(st('film', o.id + '#film', 'הסיפור של הפתיחה', 'סרטון קצר: מה הרעיון ולמה משחקים ככה', { done: !!S.film[o.id] }));
  for (const l of o.lines) out.push(st('line', l.id, l.name, l.film?.[0] || 'קו שהוספת', { l }));
  if (o.lines.length) out.push(st('exam', o.id + '#exam', 'מבחן מסכם', 'הווריאציות מעורבבות, בלי עזרה'), st('dev', o.id + '#dev', 'היריב מפתיע', 'הוא יוצא מהספר, ואתה מוצא תשובה לבד'));
  return out;
}
const nextOf = o => stations(o).find(s => !s.done);
function openStation(o, s) {
  S.last[o.side] = o.id; save(); const exit = () => course(o.id);
  if (s.t === 'film') introFilm(o, exit);
  else if (s.t === 'line') lesson(s.l, exit);
  else if (s.t === 'exam') quiz({ queue: shuffle(o.lines).slice(0, 5), title: 'מבחן מסכם', exit, starId: s.id });
  else surprise(o, exit);
}

/* ---------- תשתית מסכים ---------- */
let back = null, run = 0, board;
window.appBack = () => { const d = $('.dlg'); if (d) { d.remove(); return true; } if (back) { back(); return true; } return false; };
window.appPause = () => { hush(); window.dispatchEvent(new Event('app-pause')); };
function screen(html, b, o) { run++; hush(); back = b; if (o) theme(o); app.innerHTML = html; scrollTo(0, 0); }
const I = {
  back: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  book: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"/>',
  reps: '<path d="M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5"/>',
  pawn: '<circle cx="12" cy="7" r="4"/><path d="M8 12h8M10 12c0 4-3 5-3 9h10c0-4-3-5-3-9"/>',
  fire: '<path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 2-10z"/>',
  snd: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.5l4 5M21 9.5l-4 5"/>',
  left: '<path d="M17 5L7 12l10 7zM5 5v14"/>', right: '<path d="M7 5l10 7-10 7zM19 5v14"/>',
  bolt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>', cup: '<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5M12 14v4M8 21h8"/>',
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path stroke-width="4" d="M8.5 6v12M15.5 6v12"/>',
  star: '<path d="M12 2l3 6.7 7.2.8-5.4 4.9 1.5 7.2L12 18l-6.3 3.6 1.5-7.2L1.8 9.5 9 8.700z"/>'
};
const ico = (n, f) => `<svg class="i ${f ? 'f' : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const stars = (n, c = 'stars') => `<div class="${c}" role="img" aria-label="${n} מתוך 3 כוכבים">${[1, 2, 3].map(i => `<svg class="${i <= n ? 'on' : ''}" viewBox="0 0 24 24">${I.star}</svg>`).join('')}</div>`;
const on = (s, f) => app.querySelectorAll(s).forEach(e => { e.onclick = ev => { ev.stopPropagation(); f(e, ev); }; });
function mini(fen, flip) {
  let h = ''; fen.split(' ')[0].split('/').forEach((r, y) => { let x = 0; for (const c of r) { if (+c) { x += +c; continue; }
    h += `<i style="left:${(flip ? 7 - x : x) * 12.5}%;top:${(flip ? 7 - y : y) * 12.5}%;background-image:url(${PIC((c < 'a' ? 'w' : 'b') + c.toLowerCase())})"></i>`; x++; } });
  return `<div class="mini">${h}</div>`;
}
const art = o => o.art ? `<img class="art" src="${o.art}" alt="" draggable="false">` : `<div class="tilt">${o.lines[0] ? mini(o.lines[0].seq.at(-1).after, o.side === 'b') : ''}</div>`;
let ac; function click(f = 320, d = .05) {
  if (!S.sound) return; try { ac ??= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.16, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch { }
}
const buzz = () => { try { navigator.vibrate?.(60); } catch { } click(130, .16); };
function nav(t) {
  const n = BOOK.flatMap(o => o.lines.filter(isDue)).length;
  return `<nav>${[['learn', 'book', 'ללמוד'], ['practice', 'reps', 'לתרגל'], ['game', 'pawn', 'לשחק']].map(([k, i, l]) => `<button data-n="${k}" class="${k === t ? 'on' : ''}">${ico(i)}${l}${k === 'practice' && n ? `<b>${n}</b>` : ''}</button>`).join('')}</nav>`;
}
const bindNav = () => on('[data-n]', e => ({ learn: home, practice, game: gameTab })[e.dataset.n]());

/* ---------- לשונית לימוד ---------- */
function home() {
  build(); const list = BOOK.filter(o => o.side === S.side), start = Math.max(0, list.findIndex(o => o.id === S.last[S.side])), tot = Object.values(S.star).reduce((a, b) => a + b, 0), str = streak();
  const card = o => { const st = stations(o), n = st.find(s => !s.done), any = st.some(s => s.done);
    return `<div class="card" data-o="${esc(o.id)}" style="${vars(o)}">${art(o)}<div class="tx"><h2>${short(o)}</h2><p>${bidi(o.hook)}</p><div class="pips">${st.map(s => `<i class="${s.done ? 'on' : ''}"></i>`).join('')}</div>
    <button class="btn pri" data-go="${esc(o.id)}">${n?.t === 'film' ? ico('play', 1) + 'צפה בסרטון הפתיחה' : !n ? 'למסלול' : any ? `<span>המשך: ${bidi(n.name)}</span>` : 'התחל ללמוד'}</button></div></div>`; };
  screen(`<div class="home"><div class="top"><div class="side"><button data-s="w" class="${S.side === 'w' ? 'on' : ''}">לבן</button><button data-s="b" class="${S.side === 'b' ? 'on' : ''}">שחור</button></div><button class="ic" id="all" aria-label="כל הפתיחות">${ico('grid')}</button>
  <div class="stat">${str ? `<span aria-label="רצף ימים">${ico('fire', 1)}${str}</span>` : ''}${tot ? `<span aria-label="כוכבים">${ico('star', 1)}${tot}</span>` : ''}</div></div>
  <div class="reel">${list.map(card).join('')}<div class="card" style="${vars(PLAIN)}"><div class="tx"><h2>פתיחה משלך</h2><p>שחק אותה על הלוח או הדבק PGN, ותקבל לה מסלול וסרטונים.</p><button class="btn pri" id="add">${ico('plus')}הוסף פתיחה</button></div></div></div>
  <div class="dots">${'<i></i>'.repeat(list.length + 1)}</div></div>${nav('learn')}`, null);
  const reel = $('.reel'), cards = [...reel.children], dots = [...$('.dots').children]; let cur = -1;
  const look = () => {
    const m = reel.getBoundingClientRect(), x = m.left + m.width / 2; let b = 0, d = 1e9;
    cards.forEach((c, i) => { const r = c.getBoundingClientRect(), v = Math.abs(r.left + r.width / 2 - x); if (v < d) { d = v; b = i; } });
    if (b !== cur) { cur = b; dots.forEach((e, i) => e.classList.toggle('on', i === b)); theme(list[b] || PLAIN); if (list[b]) S.last[S.side] = list[b].id; }
  };
  if (start) cards[start].scrollIntoView({ inline: 'center', block: 'nearest' }); look(); reel.onscroll = look;
  on('#all', () => {
    const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = `<div class="allop"><h3>כל הפתיחות</h3>${['w', 'b'].map(x => `<p>${x === 'w' ? 'בלבן' : 'בשחור'}</p><div class="grid">${BOOK.filter(o => o.side === x).map(pk).join('')}</div>`).join('')}</div>`;
    document.body.append(d); d.onclick = e => { const b = e.target.closest('[data-p]'); if (b) { const o = get(b.dataset.p); S.side = o.side; S.last[o.side] = o.id; save(); d.remove(); course(o.id); } else if (e.target === d) d.remove(); };
  });
  on('.card[data-o]', e => course(e.dataset.o)); on('[data-go]', e => { const o = get(e.dataset.go), n = nextOf(o); n ? openStation(o, n) : course(o.id); });
  on('[data-s]', e => { S.side = e.dataset.s; save(); home(); }); on('#add', () => addScreen()); bindNav();
}

/* ---------- מסלול של פתיחה ---------- */
function course(id) {
  build(); const o = get(id); if (!o) return home(); const st = stations(o), n = st.find(s => !s.done);
  const row = (s, i) => { const nx = s === n, T = nx ? 'div' : 'button';
    return `<${T} class="stn ${nx ? 'next' : ''}" data-i="${i}"><span class="bx">${s.t === 'line' ? mini(s.l.seq.at(-1).after, o.side === 'b') : ico({ film: 'play', exam: 'cup', dev: 'bolt' }[s.t], s.t === 'film')}</span><span class="tt"><b>${bidi(s.name)}</b><small>${bidi(s.sub)}</small>${s.t === 'film' ? '' : stars(s.star)}</span>${nx ? `<button class="btn pri" data-i="${i}">${s.t === 'film' ? 'צפה' : s.t === 'line' ? 'למד את הווריאציה' : 'התחל'}</button>` : ''}</${T}>`; };
  screen(`<div class="hero">${art(o)}<button class="ic" id="bk" aria-label="חזרה">${ico('back')}</button><h1>${short(o)}</h1></div>
  <div class="pad"><p style="font-size:18px">${bidi(o.blurb || 'המסלול שבנית.')}</p><div class="path">${st.map(row).join('')}</div>
  <div class="row" style="margin-top:26px"><button class="btn sm" id="addl">${ico('plus')}הוסף וריאציה</button>${o.mine || S.extra[o.id]?.length ? `<button class="btn sm" id="ed">${ico('bin')}מחיקה</button>` : ''}</div></div>`, home, o);
  on('#bk', home); on('[data-i]', e => openStation(o, st[e.dataset.i])); on('#addl', () => addScreen(o)); on('#ed', () => remover(o));
}
function remover(o) {
  const ls = o.mine ? o.lines : o.lines.filter(l => l.mine), d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = `<div><h3>מה למחוק?</h3><div class="col">${ls.map((l, i) => `<button class="btn sm" data-x="${i}">${bidi(l.name)}</button>`).join('')}${o.mine ? '<button class="btn sm" data-x="all">את כל הפתיחה</button>' : ''}<button class="btn pri sm" data-x="no">ביטול</button></div></div>`;
  document.body.append(d); d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelectorAll('[data-x]').forEach(b => { b.onclick = () => {
    const x = b.dataset.x; if (x === 'no') return d.remove();
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'בטוח? לחץ שוב למחיקה'; return; }
    d.remove(); if (x === 'all') { S.custom = S.custom.filter(c => c.id !== o.id); delete S.extra[o.id]; save(); return home(); }
    const l = ls[x]; delete S.star[l.id];
    if (l.mine) S.extra[o.id] = S.extra[o.id].filter(z => z.name !== l.name); else { const c = S.custom.find(z => z.id === o.id); c.lines = c.lines.filter(z => z.name !== l.name); }
    save(); course(o.id);
  }; });
}

/* ---------- מסך לוח ---------- */
function stage({ o, top, exit, onMove, chess }) {
  screen(`<div class="lesson"><div class="ltop"><button class="ic" id="bk" aria-label="סגירה">${ico('x')}</button>${top}</div><div id="bd"></div><div class="say" id="say" aria-live="polite"></div><div id="ctl"></div></div>`, exit, o); on('#bk', exit);
  board = new Board($('#bd'), { flip: o.side === 'b', onMove, legal: s => chess().get(s) && chess().turn() === chess().get(s).color ? chess().moves({ square: s, verbose: true }) : [] });
}
const steps = n => `<div class="steps">${['צופים', 'ביחד', 'לבד'].map((t, i) => `<span class="${i === n ? 'on' : i < n ? 'dn' : ''}">${t}</span>`).join('')}</div><span style="width:12px"></span>`;
const tl = t => `<div class="tl">${bidi(t)}</div>`;
const say = (h, p = '', c = '') => { const e = $('#say'); if (e) { e.className = 'say ' + c; e.innerHTML = (h ? `<h3>${h}</h3>` : '') + (p ? `<p>${p}</p>` : ''); e.scrollTop = 0; } };
function ctl(list) {
  const c = $('#ctl'); if (!c) return; c.innerHTML = '';
  for (const r of list) { const d = document.createElement('div'); d.className = 'row'; for (const [t, f, p] of r) { const b = document.createElement('button'); b.className = 'btn' + (p ? ' pri' : ''); b.innerHTML = t; b.onclick = f; d.append(b); } c.append(d); }
}

/* ---------- סרטון ----------
   סצנה: { fens:[{fen, move}], text, html?, head?, marks?, fast? } */
function film({ o, scenes, top, exit, title, endLabel, onEnd }) {
  let i = 0, playing = true, token = 0, over = false; const c = new Chess();
  stage({ o, top, exit, onMove: () => { }, chess: () => c }); const me = run;
  $('#ctl').innerHTML = `<div class="scrub">${scenes.map((_, k) => `<button data-k="${k}" aria-label="סצנה ${k + 1}"><i></i></button>`).join('')}</div>
  <div class="plr"><button class="ic" id="vo" aria-label="קריינות"></button><button class="ic" id="pv" aria-label="הקודם">${ico('right', 1)}</button><button class="ic pp" id="pp"></button><button class="ic" id="nx" aria-label="הבא">${ico('left', 1)}</button><button class="ic sp" id="sp" aria-label="מהירות"></button></div>`;
  const ui = () => {
    if (me !== run) return; $('#pp').innerHTML = playing ? ico('pause') : ico('play', 1); $('#pp').setAttribute('aria-label', playing ? 'עצור' : 'נגן'); $('#sp').innerHTML = ltr(S.fast ? '1.5×' : '1×');
    const v = canSpeak(); $('#vo').innerHTML = v ? ico(S.voice ? 'snd' : 'mute') : ''; $('#vo').style.visibility = v ? '' : 'hidden';
    app.querySelectorAll('.scrub button').forEach((b, k) => b.classList.toggle('dn', k <= i));
  };
  const row = (s, n) => { const m = s.fens.filter(f => f.move); $('#tick')?.remove(); if (s.fens.length < 2 || !m.length) return; const d = document.createElement('div'); d.id = 'tick'; d.dir = 'ltr'; d.innerHTML = m.map((f, j) => `<span class="${f.move.color} ${j < n ? 'on' : ''}">${esc(f.move.san)}</span>`).join(''); $('#say').prepend(d); };
  const put = f => { c.load(f.fen); board.set(c, f.move); };
  async function go(k, still) {
    if (k >= scenes.length) return end(); k = Math.max(0, k);
    const t = ++token, live = () => t === token && me === run, s = scenes[k], sp = S.fast ? 1.5 : 1; hush(); over = false; i = k; $('#done')?.remove(); ui();
    say(s.head ? bidi(s.head) : '', s.html || bidi(s.text));
    if (still) { put(s.fens.at(-1)); board.show(s.marks); row(s, 99); return; }
    put(k ? scenes[k - 1].fens.at(-1) : { fen: new Chess().fen() });
    const voice = S.voice && canSpeak() && !s.fast;
    const spoke = voice ? Promise.race([new Promise(r => speak((s.head ? s.head + '. ' : '') + s.text, sp, r)), sleep(6000 + s.text.length * 170)]) : sleep(s.fast ? 0 : (900 + s.text.length * 62) / sp);
    await sleep((s.fast ? 120 : 420) / sp); if (!live()) return;
    let n = 0; row(s, 0);
    for (const f of s.fens) if (f.fen !== c.fen()) { put(f); if (f.move) row(s, ++n); click(f.move?.captured ? 220 : 300); await sleep((s.fast ? 430 : 1000) / sp); if (!live()) return; }
    board.show(s.marks); await spoke; if (!live()) return; await sleep((s.fast ? 150 : 550) / sp); if (live() && playing) go(k + 1);
  }
  function end() {
    over = true; playing = false; i = scenes.length - 1; ui(); if ($('#done')) return;
    const b = document.createElement('button'); b.className = 'btn pri'; b.id = 'done'; b.innerHTML = endLabel; b.onclick = onEnd; $('#ctl').prepend(b);
  }
  const stop = () => { if (me !== run) return window.removeEventListener('app-pause', stop); if (over || !playing) return; playing = false; token++; ui(); go(i, true); };
  window.addEventListener('app-pause', stop);
  const toggle = () => { if (over) { playing = true; go(0); } else if (playing) stop(); else { playing = true; go(i); } };
  on('#pp', toggle); $('#bd').onclick = toggle; on('#nx', () => go(i + 1)); on('#pv', () => go(over ? i : i - 1, !playing)); on('.scrub [data-k]', e => go(+e.dataset.k, !playing));
  on('#sp', () => { S.fast = !S.fast; save(); ui(); }); on('#vo', () => { S.voice = !S.voice; save(); go(i, !playing); });
  ui(); setTimeout(ui, 900); // מנוע הדיבור נטען ברקע
  if (!title) return go(0);
  const d = document.createElement('div'); d.className = 'title'; d.innerHTML = `${art(o)}<h1>${short(o)}</h1><p>${bidi(o.hook)}</p>`; app.append(d); board.set(c);
  let gone = false; const off = () => { if (gone) return; gone = true; d.remove(); if (me === run) go(0); }; d.onclick = off; setTimeout(off, 3000);
}
function introFilm(o, exit) {
  let c = new Chess(), prev = { fen: c.fen() };
  const scenes = o.intro.map(([m, text, marks]) => {
    const fens = []; if (m[0] === '!') { c = new Chess(); fens.push({ fen: c.fen() }); m = m.slice(1); }
    for (const s of m.split(' ').filter(Boolean)) { const x = c.move(s); fens.push({ fen: c.fen(), move: x }); }
    if (!fens.length) fens.push(prev); prev = fens.at(-1); return { fens, text, marks };
  });
  film({ o, scenes, top: tl('הסיפור של הפתיחה'), exit, title: true, endLabel: 'לווריאציה הראשונה', onEnd: () => { S.film[o.id] = 1; mark(); lesson(o.lines[0], exit); } });
}
function lineScenes(l) {
  const at = i => i < 0 ? { fen: new Chess().fen() } : { fen: l.seq[i].after, move: { from: l.seq[i].from, to: l.seq[i].to, captured: l.seq[i].cap, san: l.seq[i].san, color: l.seq[i].color } }, out = [];
  let i = l.known > 3 ? l.known : 0; // מה שכבר נלמד רץ מהר, והסרטון מאט כשמגיעים למשהו חדש
  if (l.film) out.push({ fens: [at(-1)], text: l.film[0], head: l.name });
  if (i) out.push({ fens: l.seq.slice(0, i).map((_, k) => at(k)), text: 'עד כאן אתה כבר מכיר.', fast: true });
  while (i < l.seq.length) {
    const a = l.seq[i], fens = [at(i)], parts = [[a, a.note || describe(l, a)]];
    // מהלך יריב בלי הערה מתחבר לתשובה שלך, כדי שהסרטון יזרום
    if (!mine(l, a) && !a.note && l.seq[i + 1]) { const b = l.seq[++i]; fens.push(at(i)); parts.push([b, b.note || describe(l, b)]); }
    const [last, note] = parts.at(-1), sq = [...new Set(note.match(/[a-h][1-8]/g) || [])].filter(x => x !== last.to && x !== last.from).slice(0, 2);
    out.push({ fens, text: parts.map(p => p[1]).join(' '), html: parts.map(([s, t]) => `${mv(s.san)} ${bidi(t)}`).join('<br>'), marks: sq.join(' ') }); i++;
  }
  out.push({ fens: [at(l.seq.length - 1)], text: l.film?.[1] || 'זה הקו כולו. עכשיו נשחק אותו ביחד.', marks: l.film?.[2], head: 'לאן ממשיכים' }); return out;
}

/* ---------- שיעור: צופים, ביחד, לבד ---------- */
function lesson(l, exit) { film({ o: l.op, scenes: lineScenes(l), top: steps(0), exit, endLabel: 'עכשיו ביחד', onEnd: () => guided(l, exit) }); }
function guided(l, exit) {
  const c = new Chess(), skip = l.known > 3 ? l.known : 0; let i = 0; stage({ o: l.op, top: steps(1), exit, onMove, chess: () => c }); const me = run;
  board.set(c); go();
  function step(quiet) { const s = l.seq[i++], m = c.move(s.san); click(); board.set(c, m); if (!quiet) go(s); }
  async function go(prev) {
    board.on = false;
    if (!i && skip) { say('מתחילים', 'מריצים את מה שכבר למדת.'); ctl([]); await sleep(500); while (i < skip) { if (me !== run) return; step(true); await sleep(330); } if (me !== run) return; prev = l.seq[i - 1]; }
    if (i >= l.seq.length) { say('יפה מאוד', 'עכשיו אותו קו בלי חצים.', 'good'); ctl([[['עוד פעם', () => guided(l, exit)], ['לבד', () => solo(l, exit), 1]]]); return; }
    const s = l.seq[i]; if (!mine(l, s)) { await sleep(i ? 750 : 500); if (me === run) step(); return; }
    board.on = true; board.arrow(s.from, s.to); ctl([]);
    say(ltr(s.san), why(l, s) + (prev && !mine(l, prev) && prev.note ? `<br><span style="opacity:.8">${mv(prev.san)} ${bidi(prev.note)}</span>` : ''));
  }
  function onMove(m) { const s = l.seq[i]; if (m.san === s.san) return step(); board.place(); buzz(); board.mark([[m.from, 'err']]); say('עקוב אחרי החץ', `${mv(s.san)} ${why(l, s)}`, 'err'); }
}
const solo = (l, exit) => quiz({ queue: [l], exit, top: steps(2), starId: l.id, after: true });

/* ---------- מבחן מהזיכרון ---------- */
function quiz({ queue, title, exit, top, starId, after }) {
  let q = 0, l, i, c, fixing; const R = { ok: 0, all: 0, miss: [] }, strict = queue.length === 1; start();
  function start() {
    l = queue[q]; i = 0; c = new Chess(); fixing = false;
    stage({ o: l.op, top: top || tl(queue.length > 1 ? `${title} ${q + 1}/${queue.length}` : title), exit, onMove, chess: () => c }); board.set(c); turn();
  }
  async function turn() {
    const me = run; board.on = false;
    if (i >= l.seq.length) { await sleep(700); if (me !== run) return; if (q + 1 < queue.length) { q++; return start(); } return finish(); }
    const s = l.seq[i], p = l.seq[i - 1];
    if (mine(l, s)) {
      board.on = true; fixing = false; ctl([[['לא זוכר', () => miss(s)]]]);
      say('תורך', !p ? (strict ? bidi(l.name) + '. שחק מהזיכרון.' : 'שחק את הפתיחה כמו שלמדת.') : `${s.color === 'w' ? 'שחור' : 'לבן'} שיחק ${mv(p.san)}`);
    } else {
      ctl([]); if (p) say('נכון', p.note ? bidi(p.note) : '', 'good'); else say('', strict ? bidi(l.name) : 'לבן פותח');
      await sleep(p?.note ? 1100 : 600); if (me !== run) return; const m = c.move(s.san); i++; click(280); board.set(c, m); turn();
    }
  }
  function good(s) { if (!fixing) { R.all++; R.ok++; record(l.op, s.k, true); } const m = c.move(s.san); i++; click(); board.set(c, m); board.mark([[m.to, 'good']]); turn(); }
  function onMove(m) {
    const s = l.seq[i]; if (m.san === s.san) return good(s); const alt = !fixing && l.op.edges[s.k]?.get(m.san);
    if (alt) {
      if (strict) { board.place(); return say('גם זה לפי הספר', 'אבל זו וריאציה אחרת. בקו הזה משחקים משהו אחר.'); }
      const same = x => x.k === s.k && x.san === m.san; l = l.op.lines.find(z => z.seq.some(same)); i = l.seq.findIndex(same); return good(l.seq[i]);
    }
    board.place(); buzz(); if (fixing) board.mark([[m.from, 'err']]); else miss(s, m);
  }
  function miss(s, m) {
    if (fixing) return; fixing = true; R.all++; R.miss.push({ l, s, m }); record(l.op, s.k, false);
    board.mark(m ? [[m.from, 'err'], [m.to, 'err']] : []); board.arrow(s.from, s.to); board.on = true; say(ltr(s.san), why(l, s), 'err'); ctl([]);
    if (m) judge(s, m, run, i).catch(() => { });
  }
  async function judge(s, m, me, at) {
    const t = new Chess(s.before), text = why(l, s); t.move(m.san); const a = await think(s.after), b = await think(t.fen());
    if (me !== run || at !== i || !a.lines[0] || !b.lines[0]) return; const d = b.lines[0].cp - a.lines[0].cp;
    say(ltr(s.san), `${text}<br>${ltr(m.san)} ${d < 35 ? 'דווקא מהלך סביר, אבל לא זה שלמדת.' : d < 120 ? 'קצת פחות טוב.' : 'הוא טעות של ממש.'}`, 'err');
  }
  function finish() {
    const n = R.miss.length, st = n === 0 ? 3 : n <= Math.max(1, queue.length - 1) ? 2 : 1; if (starId) S.star[starId] = Math.max(S.star[starId] || 0, st); mark(); build();
    const o = get(l.op.id), nx = after && st > 1 && nextOf(o), bad = [...new Set(R.miss.map(x => x.l))];
    screen(`<div class="fin">${stars(st, 'big')}<h1>${n === 0 ? 'מושלם' : st === 2 ? 'כמעט שם' : 'עוד סיבוב'}</h1><p>${n === 0 ? 'שיחקת הכול לפי הספר.' : `${R.ok} מתוך ${R.all} מהלכים לפי הספר. כאן נתקעת:`}</p>
    ${R.miss.slice(0, 4).map(x => `<div class="miss">${mini(x.s.before, x.l.op.side === 'b')}<span><b>${ltr(x.s.san)}</b>${x.m ? ` במקום ${ltr(x.m.san)}` : ''}<br>${why(x.l, x.s)}</span></div>`).join('')}
    <div class="col" style="margin-top:14px">${nx ? `<button class="btn pri" id="nx"><span>הבא: ${bidi(nx.name)}</span></button>` : ''}${n ? `<button class="btn ${nx ? '' : 'pri'}" id="re">נסה שוב</button>` : ''}${after ? '<button class="btn" id="pl">שחק מכאן מול המחשב</button>' : ''}<button class="btn" id="ex">${after ? 'חזרה למסלול' : 'סיום'}</button></div></div>`, exit, o);
    click(520, .2); on('#ex', exit); on('#nx', () => openStation(o, nx)); on('#re', () => after ? solo(l, exit) : quiz({ queue: bad, title: 'תיקון', exit })); on('#pl', () => play({ o, exit, c, plain: true }));
  }
}

/* ---------- היריב מפתיע ---------- */
async function surprise(o, exit) {
  const l = rnd(o.lines), opp = l.seq.map((_, k) => k).filter(k => !mine(l, l.seq[k])), late = opp.filter(k => k >= 5), at = late.length ? rnd(late) : opp.at(-1); if (at === undefined) return exit();
  const c = new Chess(), GOAL = 5, bad = []; let n = 0, ok = 0; stage({ o, top: tl('היריב מפתיע'), exit, onMove: judge, chess: () => c }); const me = run; board.set(c);
  say('מגיעים לעמדה', 'ואז היריב ישחק משהו שלא למדת.');
  for (let k = 0; k < at; k++) { await sleep(330); if (me !== run) return; const m = c.move(l.seq[k].san); click(280); board.set(c, m); } await sleep(500);
  try {
    const r = await think(c.fen(), { pv: 8, go: 'depth 11 movetime 1500' }); if (me !== run) return; const t0 = r.lines[0].cp, book = o.edges[epd(c.fen())], legal = c.moves({ verbose: true });
    const cand = r.lines.filter(x => t0 - x.cp < 160).map(x => legal.find(m => m.lan === x.move)).filter(m => m && !book?.has(m.san)), m = c.move((cand.length ? rnd(cand) : legal.find(z => z.lan === r.best)).san);
    click(200, .12); board.set(c, m); ask(`הפתעה: ${ltr(m.san)}`, 'זה לא בקווים שלמדת. חשוב מה הרעיון של הפתיחה, ומצא תשובה טובה.');
  } catch { fail(me, exit); }
  function ask(h, p) {
    if (ended(c, o.side, exit)) return; board.on = true; say(h, p);
    ctl([[['רמז', async () => { ctl([]); const f = c.fen(); try { const t = await think(f); if (me === run && c.fen() === f) board.mark([[t.best.slice(0, 2), 'glow']]); } catch { fail(me, exit); } }]]]);
  }
  async function judge(x) {
    board.on = false; const before = c.fen(), z = c.move(x.san); click(); board.set(c, z); say('', 'בודק את המהלך…'); ctl([]); if (ended(c, o.side, exit)) return;
    try {
      const a = await think(before), b = await think(c.fen()); if (me !== run) return;
      const loss = a.best === x.lan ? 0 : Math.max(0, a.lines[0].cp + b.lines[0].cp), bm = new Chess(before).moves({ verbose: true }).find(v => v.lan === a.best); n++; if (loss < 50) ok++; else bad.push([x.san, bm?.san || '']);
      say(loss < 50 ? 'מצוין' : loss < 130 ? 'לא מדויק' : 'טעות', loss < 50 ? 'תשובה טובה.' : `עדיף היה ${mv(bm?.san || '')}`, loss < 50 ? 'good' : 'err'); await sleep(loss < 50 ? 1000 : 2400); if (me !== run) return;
      if (n >= GOAL) return done(); const y = c.move({ from: b.best.slice(0, 2), to: b.best.slice(2, 4), promotion: b.best[4] }); click(280); board.set(c, y); ask(ltr(y.san), `מה עכשיו? ${GOAL - n === 1 ? 'נשאר מהלך אחד' : `נשארו ${GOAL - n} מהלכים`}.`);
    } catch { fail(me, exit); }
  }
  function done() {
    const st = ok >= 5 ? 3 : ok >= 3 ? 2 : 1, id = o.id + '#dev'; S.star[id] = Math.max(S.star[id] || 0, st); mark();
    screen(`<div class="fin">${stars(st, 'big')}<h1>${ok} מתוך ${GOAL}</h1><p>${ok >= 4 ? 'אתה מבין את הפתיחה, לא רק זוכר אותה.' : 'תשובות טובות מול מהלכים שלא למדת.'}</p>${bad.map(([u, v]) => `<p>${mv(v)} היה עדיף על ${ltr(u)}</p>`).join('')}<div class="col" style="margin-top:14px"><button class="btn pri" id="ag">הפתעה נוספת</button><button class="btn" id="pl">המשך את המשחק</button><button class="btn" id="ex">סיום</button></div></div>`, exit, o);
    on('#ag', () => surprise(o, exit)); on('#ex', exit); on('#pl', () => play({ o, exit, c, plain: true }));
  }
}
function fail(me, exit) { if (me !== run) return; say('המחשב לא נטען', 'אפשר להמשיך ללמוד ולצפות בסרטונים. אם זה חוזר, עדכן את Android System WebView בחנות.', 'err'); ctl([[['חזרה', exit, 1]]]); }
function ended(c, side, exit) {
  if (!c.isGameOver()) return false; board.on = false; const w = c.isCheckmate() && c.turn() !== side;
  say(c.isCheckmate() ? (w ? 'מט! ניצחת' : 'מט. הפסדת') : 'תיקו', '', w ? 'good' : ''); mark(); ctl([[['סיום', exit, 1]]]); return true;
}

/* ---------- משחק מלא ---------- */
function play({ o, exit, c = new Chess(), plain }) {
  const side = o.side, base = c.history().length; let inBook = !plain; stage({ o, top: `<div class="tl">${short(o)}</div>`, exit, onMove, chess: () => c }); const me = run, last = () => c.history({ verbose: true }).at(-1);
  board.set(c, last()); if (c.turn() === side) wait(); else reply();
  function onMove(m) {
    const e = inBook && o.edges[epd(c.fen())], miss = e && !e.has(m.san) && [...e.keys()][0]; c.move(m.san); click(); board.set(c, m); if (miss) inBook = false;
    reply(miss ? `יצאת מהספר. שם משחקים ${mv(miss)}` : '');
  }
  function wait(h = 'תורך', p) {
    if (ended(c, side, exit)) return; board.on = true; const z = last(); say(h, p || (z ? `היריב שיחק ${mv(z.san)}` : 'שחק את הפתיחה שלך.'));
    ctl([[['רמז', hint], ['קח חזרה', undo], ['מי מוביל?', evalPos]]]);
  }
  async function reply(note = '') {
    board.on = false; if (ended(c, side, exit)) return; ctl([]); say('', note || 'היריב חושב…'); const f = c.fen(), e = inBook && o.edges[epd(f)]; let y;
    try {
      if (e) { await sleep(650); if (me !== run) return; y = c.move(rnd([...e.keys()])); }
      else {
        if (inBook && c.history().length > 4) note = 'הספר נגמר. מכאן זה המשחק שלך.'; inBook = false;
        const [r] = await Promise.all([think(f, LEVELS[S.level][1]), sleep(note ? 1600 : 450)]); if (me !== run || c.fen() !== f) return; y = c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
      }
      click(280); board.set(c, y); wait('תורך', `היריב שיחק ${mv(y.san)}${note ? `<br>${note}` : ''}`);
    } catch { fail(me, exit); }
  }
  async function hint() {
    const f = c.fen(), e = inBook && o.edges[epd(f)]; if (e) { const s = [...e.values()][0]; return board.arrow(s.from, s.to); }
    try { const r = await think(f); if (me === run && c.fen() === f) board.arrow(r.best.slice(0, 2), r.best.slice(2, 4)); } catch { fail(me, exit); }
  }
  async function evalPos() {
    const f = c.fen(); try {
      const r = await think(f); if (me !== run || c.fen() !== f) return; const v = r.lines[0].cp, a = Math.abs(v);
      say(a > 9000 ? (v > 0 ? 'יש לך מט' : 'יש ליריב מט') : a < 60 ? 'שווה' : v > 0 ? (v > 250 ? 'אתה מוביל' : 'אתה קצת יותר טוב') : v < -250 ? 'היריב מוביל' : 'היריב קצת יותר טוב', a > 9000 ? '' : `הפרש של ${ltr((a / 100).toFixed(1))} לפי Stockfish`);
    } catch { fail(me, exit); }
  }
  function undo() { if (c.history().length - base < 2) return; c.undo(); c.undo(); inBook = !plain && !!o.edges[epd(c.fen())]; board.set(c, last()); wait('תורך', 'לקחת מהלך חזרה.'); }
}

/* ---------- לשונית תרגול ---------- */
const pk = o => `<button class="pk" data-p="${esc(o.id)}" style="${vars(o)}">${art(o)}<h3>${short(o)}</h3></button>`;
function practice() {
  build(); const learned = BOOK.flatMap(o => o.lines.filter(l => S.star[l.id])), due = learned.filter(isDue), weak = [], seen = new Set(), ops = BOOK.filter(o => o.lines.some(l => S.star[l.id]));
  for (const l of learned) for (const s of l.seq) { const x = stat(l.op, s.k), id = l.op.id + s.k; if (mine(l, s) && x?.b === 0 && x.bad && !seen.has(id)) { seen.add(id); weak.push({ l, s, x }); } }
  weak.sort((a, b) => b.x.bad - a.x.bad);
  const [h, p, b] = due.length ? [due.length === 1 ? 'וריאציה אחת לחזרה' : `${due.length} וריאציות לחזרה`, 'עכשיו הזמן לרענן, לפני שזה נשכח.', 'התחל חזרה'] : learned.length ? ['הכול טרי בזיכרון', 'אין חזרות להיום. אפשר לערבב את מה שלמדת.', 'ערבב לי'] : ['עוד אין מה לתרגל', 'למד וריאציה אחת, והיא תחזור לכאן בזמן הנכון.', 'ללמוד וריאציה'];
  screen(`<div class="pad nav"><h1 class="ttl">לתרגל</h1><div class="pan"><h2>${h}</h2><p>${p}</p><button class="btn pri" id="go">${b}</button></div>
  ${weak.length ? `<h2 class="sub">מהלכים שנופלים לך</h2>${weak.slice(0, 5).map((w, i) => `<button class="miss" data-w="${i}">${mini(w.s.before, w.l.op.side === 'b')}<span><b>${ltr(w.s.san)}</b><br>${short(w.l.op)}, ${bidi(w.l.name)}</span></button>`).join('')}` : ''}
  ${ops.length ? `<h2 class="sub">היריב מפתיע</h2><p style="margin-bottom:10px">בחר פתיחה, והוא יצא מהספר באמצע.</p><div class="pick">${ops.map(pk).join('')}</div>` : ''}</div>${nav('practice')}`, home, get(S.last[S.side]) || BOOK[0]);
  bindNav(); on('#go', () => { const z = due.length ? due : learned; if (z.length) quiz({ queue: shuffle(z).slice(0, due.length ? 10 : 4), title: 'חזרה', exit: practice }); else home(); });
  on('[data-w]', e => solo(weak[e.dataset.w].l, practice)); on('[data-p]', e => surprise(get(e.dataset.p), practice));
}

/* ---------- לשונית משחק ---------- */
function gameTab() {
  build(); let o = get(S.last[S.side]) || BOOK[0]; const list = BOOK.filter(x => x.lines.length);
  screen(`<div class="pad nav"><h1 class="ttl">לשחק</h1><p style="font-size:18px">היריב פותח לפי הספר, ואחר כך המשחק פתוח.</p>${['w', 'b'].map(s => `<h2 class="sub">${s === 'w' ? 'בלבן' : 'בשחור'}</h2><div class="pick">${list.filter(x => x.side === s).map(pk).join('')}</div>`).join('')}
  <h2 class="sub">רמת היריב</h2><div class="lv">${LEVELS.map(([n], i) => `<button class="btn sm ${i === S.level ? 'on' : ''}" data-l="${i}">${n}</button>`).join('')}</div><button class="btn pri" id="go" style="margin-top:22px"></button></div>${nav('game')}`, home, o);
  const up = () => { theme(o); app.querySelectorAll('.pk').forEach(e => e.classList.toggle('on', e.dataset.p === o.id)); $('#go').innerHTML = `התחל: ${short(o)}`; }; up(); $('.pk.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); scrollTo(0, 0);
  bindNav(); on('[data-p]', e => { o = get(e.dataset.p); S.side = o.side; S.last[o.side] = o.id; save(); up(); });
  on('[data-l]', e => { S.level = +e.dataset.l; save(); app.querySelectorAll('[data-l]').forEach(b => b.classList.toggle('on', b === e)); }); on('#go', () => play({ o, exit: gameTab }));
}

/* ---------- הוספה ---------- */
function pgnLines(txt) { // PGN עם וריאציות בסוגריים -> רשימת קווים
  const t = txt.replace(/^\s*\[[^\]]*\]\s*$/gm, '').replace(/;[^\n]*/g, '').match(/\{[^}]*\}|\(|\)|[^\s(){}]+/g) || [], lines = []; let p = 0;
  (function rec(pre) {
    let cur = [...pre]; const c = new Chess(); cur.forEach(x => c.move(x.san));
    while (p < t.length) {
      const k = t[p++]; if (k === ')') break;
      if (k === '(') { if (cur.length <= pre.length) throw new Error('וריאציה בלי מהלך לפניה'); rec(cur.slice(0, -1)); continue; }
      if (k[0] === '{') { if (cur.length) cur.at(-1).note ??= k.slice(1, -1).replace(/\[%[^\]]*\]/g, '').trim(); continue; }
      const s = k.replace(/^\d+\.*/, '').replace(/[!?]+$/, ''); if (!s || /^\$\d+$/.test(s) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(k)) continue;
      let m; try { m = c.move(s.replace(/0-0-0/, 'O-O-O').replace(/0-0/, 'O-O')); } catch { throw new Error(`המהלך ${s} לא חוקי אחרי ${cur.map(x => x.san).slice(-3).join(' ') || 'ההתחלה'}`); }
      cur = [...cur, { san: m.san }];
    }
    if (cur.length) lines.push(cur);
  })([]);
  return lines.sort((a, b) => b.length - a.length).filter((a, i, all) => !all.slice(0, i).some(l => a.every((x, j) => x.san === l[j].san)));
}
function addScreen(target) {
  let side = target?.side || S.side; const c = new Chess(), exit = () => target ? course(target.id) : home();
  screen(`<div class="ltop"><button class="ic" id="bk" aria-label="חזרה">${ico('back')}</button></div><div class="pad" style="padding-top:0"><h1 style="font-size:58px">${target ? 'וריאציה חדשה' : 'פתיחה חדשה'}</h1><label for="n">איך לקרוא לה?</label><input id="n" maxlength="40" autocomplete="off">
  ${target ? '' : '<label>באיזה צבע אתה?</label><div class="side" style="width:max-content"><button data-s="w">לבן</button><button data-s="b">שחור</button></div>'}<label>שחק את המהלכים של שני הצדדים</label><div id="bd" style="width:100%"></div><p id="mv" dir="ltr" style="min-height:28px;margin:8px 0;text-align:left"></p><button class="btn sm" id="un">בטל מהלך</button>
  <label for="pg">או הדבק PGN</label><textarea id="pg" placeholder="1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. Bc4"></textarea><p id="er" role="alert" style="color:var(--err);min-height:28px;margin:8px 0"></p><button class="btn pri" id="sv">שמור ובנה מסלול</button></div>`, exit, target || PLAIN);
  const upd = () => { board.set(c, c.history({ verbose: true }).at(-1)); board.on = true; $('#mv').textContent = c.history().map((s, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + s).join(' '); };
  const mk = () => { board = new Board($('#bd'), { flip: side === 'b', legal: s => c.get(s) && c.turn() === c.get(s).color ? c.moves({ square: s, verbose: true }) : [], onMove: m => { c.move(m.san); click(); upd(); } }); app.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === side)); upd(); };
  mk(); on('#bk', exit); on('#un', () => { c.undo(); upd(); }); on('[data-s]', e => { side = e.dataset.s; $('#bd').replaceWith($('#bd').cloneNode(false)); mk(); });
  on('#sv', () => {
    const name = $('#n').value.trim().replace(/\|/g, ' '), pg = $('#pg').value.trim(), err = t => { $('#er').innerHTML = bidi(t); }; if (!name) return err('צריך שם.');
    let ls; try { ls = pg ? pgnLines(pg) : [c.history().map(san => ({ san }))]; } catch (e) { return err(e.message); }
    ls = ls.filter(l => l.length >= 2); if (!ls.length) return err('צריך לפחות שני מהלכים, על הלוח או ב-PGN.');
    const used = new Set((target?.lines || []).map(l => l.name)), many = ls.length > 1;
    const lines = ls.map((l, i) => {
      const b = target ? (many ? `${name} ${i + 1}` : name) : many ? `וריאציה ${i + 1}` : 'הקו הראשי'; let n = b, k = 2; while (used.has(n)) n = `${b} (${k++})`; used.add(n);
      return { name: n, kind: 'main', m: l.map(x => x.san + (x.note ? `{${x.note}}` : '')).join(' ') };
    });
    if (target) { S.extra[target.id] = [...(S.extra[target.id] || []), ...lines]; save(); return course(target.id); }
    const id = 'c' + Date.now(); S.custom.push({ id, name, side, mine: true, lines }); S.side = side; S.last[side] = id; save(); course(id);
  });
}
build(); home(); window.__t = { S, get BOOK() { return BOOK; }, lineScenes, course };
