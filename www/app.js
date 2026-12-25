import { Chess } from './lib/chess.js';
import { OPENINGS } from './openings.js';
import { Board } from './board.js';
import { think, LEVELS } from './engine.js';

const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const START = new Chess().fen(), DAY = 864e5, WAIT = [0, 1, 3, 7, 16, 35];
const epd = f => f.split(' ').slice(0, 4).join(' ');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bidi = s => esc(s).replace(/\u200f/g, '').replace(/[A-Za-z0-9][\w+#=!?–/-]*(?: [A-Za-z0-9][\w+#=!?–/-]*)*/g, m => `<bdi dir="ltr">${m}</bdi>`);
const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
const rnd = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let NAMES = {}; fetch('names.json').then(r => r.json()).then(j => { NAMES = j; }).catch(() => {});
const nameOf = f => (NAMES[epd(f)] || '').replace(/^\S+ /, '');

/* ---------- שמירה ---------- */
let S = { v: 1, st: {}, off: {}, extra: {}, custom: [], level: 2, sound: true };
try { S = { ...S, ...JSON.parse(localStorage.getItem('bythebook') || '{}') }; } catch { }
const save = () => { try { localStorage.setItem('bythebook', JSON.stringify(S)); } catch { } };

/* ---------- בניית הפתיחות ---------- */
let BOOK = [];
function parseLine(l) {
  const c = new Chess(), out = [], re = /([^\s{}]+)|\{([^}]*)\}/g; let m;
  while ((m = re.exec(l.m))) {
    if (m[2] !== undefined) { if (out.length) out[out.length - 1].note = m[2]; continue; }
    const before = c.fen(), mv = c.move(m[1]);
    out.push({ san: mv.san, from: mv.from, to: mv.to, lan: mv.lan, before, after: c.fen(), k: epd(before), k2: epd(c.fen()) });
  }
  return out;
}
function build() {
  BOOK = [...OPENINGS, ...S.custom].map(o => {
    const src = [...o.lines, ...(S.extra[o.id] || []).map(l => ({ ...l, mine: true }))];
    const op = { ...o, notes: {}, edges: {} };
    op.lines = src.map(l => ({ ...l, id: o.id + '|' + l.name, seq: parseLine(l), off: !!S.off[o.id + '|' + l.name], op }));
    for (const l of op.lines) for (const s of l.seq) if (s.note) op.notes[s.k + s.san] ??= s.note;
    for (const l of op.lines) for (const s of l.seq) s.note = op.notes[s.k + s.san];
    op.on = op.lines.filter(l => !l.off);
    for (const l of op.on) for (const s of l.seq) (op.edges[s.k] ??= new Map()).set(s.san, s);
    return op;
  });
}
const mine = (l, s) => s.k.split(' ')[1] === l.op.side;
const stat = (op, k) => S.st[op.id + '|' + k];
const grade = x => !x ? 'none' : x.b === 0 ? 'bad' : x.b === 1 ? 'mid' : 'ok';
function lineGrade(l) {
  const g = l.seq.filter(s => mine(l, s)).map(s => grade(stat(l.op, s.k)));
  if (g.includes('bad')) return 'bad'; const seen = g.filter(x => x !== 'none').length;
  // מהלכים ראשונים משותפים לכל הקווים, לכן "לא נבדק" נקבע לפי סוף הקו
  if (!seen || g[g.length - 1] === 'none') return 'none';
  return g.every(x => x === 'ok') ? 'ok' : 'mid';
}
const isDue = l => lineGrade(l) !== 'none' && l.seq.some(s => mine(l, s) && (stat(l.op, s.k)?.due ?? 1 / 0) <= Date.now());
function record(op, k, good) {
  const id = op.id + '|' + k, x = S.st[id] || { b: 0, due: 0, ok: 0, bad: 0 }, now = Date.now();
  if (good) { x.ok++; if (now >= x.due) { x.b = Math.min(5, x.b + 1); x.due = now + WAIT[x.b] * DAY - DAY / 4; } }
  else { x.bad++; x.b = 0; x.due = now; }
  S.st[id] = x; save();
}

/* ---------- ניווט וקול ---------- */
let back = null, run = 0, board;
window.appBack = () => { const d = $('.dlg'); if (d) { d.remove(); return true; } if (back) { back(); return true; } return false; };
function screen(html, b) { run++; back = b; app.innerHTML = html; scrollTo(0, 0); }
const ICO = { back: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', snd: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/>' };
const ico = (n, id, label) => `<button class="ic" id="${id}" aria-label="${label}"><svg viewBox="0 0 24 24">${ICO[n]}</svg></button>`;
const bar = t => `<div class="bar">${ico('back', 'bk', 'חזרה')}<h2>${bidi(t)}</h2></div>`;
const on = (s, f) => app.querySelectorAll(s).forEach(e => { e.onclick = ev => f(e, ev); });
let ac; function click(f = 320, d = .05) {
  if (!S.sound) return; try { ac ??= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.16, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch { }
}
const buzz = () => { try { navigator.vibrate?.(60); } catch { } click(130, .16); };

/* ---------- מסך הבית ---------- */
const LEG = '<div class="legend"><span><i class="dot ok"></i>יושב טוב</span><span><i class="dot mid"></i>בתהליך</span><span><i class="dot bad"></i>נופל</span><span><i class="dot none"></i>לא נבדק</span></div>';
function home() {
  build(); const due = BOOK.flatMap(o => o.on.filter(isDue));
  const list = side => BOOK.filter(o => o.side === side).map(o => {
    const g = o.on.map(lineGrade), ok = g.filter(x => x === 'ok').length;
    return `<button class="op" data-o="${esc(o.id)}"><div class="t"><h3>${bidi(o.name)}</h3><span>${ok}/${g.length} קווים</span></div>${o.vs ? `<p class="mut sm">נגד ${bidi(o.vs)}</p>` : ''}<div class="segs">${g.map(x => `<i class="${x}"></i>`).join('')}</div></button>`;
  }).join('') || '<p class="mut" style="padding:12px 0">אין עדיין פתיחות בצבע הזה.</p>';
  screen(`<div class="bar" style="margin:0"><h1 style="flex:1">לפי הספר</h1>${ico(S.sound ? 'snd' : 'mute', 'snd', 'צלילים')}${ico('plus', 'add', 'הוספת פתיחה')}</div>
  <button class="due ${due.length ? '' : 'calm'}" id="due">${due.length ? `<b>${due.length}</b><span><strong>${due.length === 1 ? 'קו אחד לחזרה' : 'קווים לחזרה'}</strong>מה שטעית בו או שהגיע זמנו</span>` : '<span><strong>מבחן מעורב</strong>אין חזרות להיום. חמישה קווים אקראיים מכל הפתיחות</span>'}</button>
  <div class="sec"><i class="w"></i><h2>בלבן</h2></div>${list('w')}<div class="sec"><i></i><h2>בשחור</h2></div>${list('b')}${LEG}`, null);
  on('.op', e => opening(e.dataset.o)); on('#add', addScreen);
  on('#snd', () => { S.sound = !S.sound; save(); home(); });
  on('#due', () => {
    const pool = due.length ? due : BOOK.flatMap(o => o.on);
    if (pool.length) drill({ queue: [...pool].sort(() => Math.random() - .5).slice(0, due.length ? 10 : 5), strict: true, title: due.length ? 'חזרה יומית' : 'מבחן מעורב', exit: home });
  });
}

/* ---------- מסך פתיחה ---------- */
const KIND = { trap: 'מלכודת', side: 'צדדי', main: '' };
function opening(id, openLine) {
  build(); const o = BOOK.find(x => x.id === id); if (!o) return home();
  const again = l => opening(id, l);
  screen(`${bar(o.name)}<p>${bidi(o.blurb || '')}</p><ul class="plans">${(o.plans || []).map(p => `<li>${bidi(p)}</li>`).join('')}</ul>
  <div class="col"><button class="btn pri" id="test">מבחן בלי רמזים</button><div class="row"><button class="btn" id="dev">מבחן סטיות</button><button class="btn" id="play">משחק מהפתיחה</button></div></div>
  <div class="sec"><h2>מפת שליטה</h2></div>${LEG}
  ${o.lines.map((l, i) => {
    const g = lineGrade(l), show = l.name === openLine;
    return `<div class="ln ${l.off ? 'off' : ''}"><button class="hd" data-t="${i}"><i class="dot ${g}"></i><span>${bidi(l.name)}</span><em class="tag ${l.kind}" style="font-style:normal">${l.off ? 'כבוי' : l.mine ? 'שלי' : KIND[l.kind] || ''}</em></button>
    <div class="chips">${l.seq.map((s, j) => { const me = mine(l, s); return `<span class="chip ${me ? grade(stat(o, s.k)) : 'opp'}">${j % 2 ? '' : j / 2 + 1 + '. '}${esc(s.san)}</span>`; }).join('')}</div>
    <div class="acts" ${show ? '' : 'hidden'}><button class="btn pri" data-learn="${i}">לימוד</button><button class="btn" data-one="${i}">מבחן</button><button class="btn" data-off="${i}">${l.off ? 'הפעל' : 'כבה'}</button>${l.mine || o.mine ? `<button class="btn" data-del="${i}">מחק</button>` : ''}</div></div>`;
  }).join('')}
  <div class="row" style="margin-top:18px"><button class="btn" id="addl">הוסף וריאציה</button>${o.mine ? '<button class="btn" id="delo">מחק פתיחה</button>' : ''}</div>`, home);
  on('#bk', home);
  if (!o.on.length) app.querySelectorAll('#test,#dev,#play').forEach(b => { b.disabled = true; });
  const exit = () => again();
  on('#test', () => drill({ queue: weak(o, 5), title: 'מבחן: ' + o.name, exit }));
  on('#dev', () => drill({ queue: weak(o, 1), dev: true, title: 'סטיות: ' + o.name, exit }));
  on('#play', () => drill({ queue: weak(o, 1), thenPlay: true, title: o.name, exit }));
  on('[data-t]', e => { const a = e.parentNode.querySelector('.acts'); a.hidden = !a.hidden; });
  on('[data-learn]', e => { const l = o.lines[e.dataset.learn]; learn(l, () => again(l.name)); });
  on('[data-one]', e => { const l = o.lines[e.dataset.one]; drill({ queue: [l], strict: true, title: l.name, exit: () => again(l.name) }); });
  on('[data-off]', e => { const l = o.lines[e.dataset.off]; if (l.off) delete S.off[l.id]; else S.off[l.id] = 1; save(); again(l.name); });
  on('[data-del]', e => { const l = o.lines[e.dataset.del]; confirmDlg(`למחוק את הקו "${l.name}"?`, () => {
    if (l.mine) S.extra[o.id] = S.extra[o.id].filter(x => x.name !== l.name); else { const c = S.custom.find(x => x.id === o.id); c.lines = c.lines.filter(x => x.name !== l.name); }
    save(); again(); }); });
  on('#addl', () => addScreen(null, null, o)); on('#delo', () => confirmDlg(`למחוק את "${o.name}" ואת כל הקווים שלה?`, () => { S.custom = S.custom.filter(x => x.id !== o.id); delete S.extra[o.id]; save(); home(); }));
}
function confirmDlg(t, yes) {
  const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = `<div><h3>${bidi(t)}</h3><div class="row" style="margin-top:18px"><button class="btn pri">מחק</button><button class="btn">ביטול</button></div></div>`;
  const [y, n] = d.querySelectorAll('button'); y.onclick = () => { d.remove(); yes(); }; n.onclick = () => d.remove(); document.body.append(d);
}
// בוחר קווים לפי צורך: מה שנופל קודם, אחר כך מה שעוד לא נבדק
function weak(o, n) {
  const W = { bad: 6, none: 4, mid: 2, ok: 1 }, pool = [...o.on], out = [];
  while (pool.length && out.length < n) { const w = pool.map(l => W[lineGrade(l)]); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while ((r -= w[i]) > 0 && i < w.length - 1) i++; out.push(pool.splice(i, 1)[0]); }
  return out;
}

/* ---------- מסך לוח משותף ---------- */
function stage(title, side, exit, handler, chess) {
  screen(`${bar(title)}<div class="prog"><i style="width:0"></i></div><div id="bd"></div><div class="info"><span id="ply"></span><bdi id="nm" dir="ltr"></bdi></div><div class="say" id="say" aria-live="polite"></div><div class="col" id="ctl"></div>`, exit);
  on('#bk', exit);
  board = new Board($('#bd'), { flip: side === 'b', onMove: handler, legal: s => chess().turn() === chess().get(s)?.color ? chess().moves({ square: s, verbose: true }) : [] });
}
const say = (h, p = '', c = '') => { const e = $('#say'); if (e) { e.className = 'say ' + c; e.innerHTML = (h ? `<h3>${h}</h3>` : '') + (p ? `<p>${p}</p>` : ''); } };
const ctl = list => { const c = $('#ctl'); if (!c) return; c.innerHTML = '';
  for (const r of list) { const d = document.createElement('div'); d.className = 'row'; for (const [t, f, p] of r) { const b = document.createElement('button'); b.className = 'btn' + (p ? ' pri' : ''); b.innerHTML = t; b.onclick = f; d.append(b); } c.append(d); } };
let lastName = '';
function show(chess, mv) {
  board.set(chess, mv); const n = nameOf(chess.fen()); if (n) lastName = n; if (chess.fen() === START) lastName = '';
  const e = $('#nm'); if (e) e.textContent = lastName; const p = $('#ply'); if (p) p.textContent = 'מהלך ' + chess.moveNumber();
}
const prog = x => { const e = $('.prog i'); if (e) e.style.width = x * 100 + '%'; };
const mv = s => `<span class="move">${ltr(s)}</span>`;

/* ---------- לימוד ---------- */
function learn(l, exit) {
  let c = new Chess(), i = 0; lastName = '';
  stage(l.name, l.op.side, exit, onMove, () => c); const me = run;
  function onMove(m) {
    const s = l.seq[i]; if (m.san !== s.san) { board.place(); buzz(); say('זה לא המהלך של הקו', `המהלך כאן הוא ${mv(s.san)}. ${bidi(s.note || '')}`, 'err'); return; }
    step();
  }
  function step() { const s = l.seq[i++]; const m = c.move(s.san); click(); show(c, m); prog(i / l.seq.length); next(s); }
  async function next(prev) {
    board.on = false;
    if (i >= l.seq.length) {
      const n = prev?.note ? `${mv(prev.san)} – ${bidi(prev.note)}<br>` : '';
      say('הקו הושלם', n + 'עכשיו נסה אותו לבד, בלי חצים.', 'good');
      ctl([[['מבחן על הקו', () => drill({ queue: [l], strict: true, title: l.name, exit }), 1], ['שוב', () => learn(l, exit)]]]); return;
    }
    const s = l.seq[i];
    if (mine(l, s)) {
      board.on = true; board.arrow(s.from, s.to);
      const p = prev && !mine(l, prev) && prev.note ? `${mv(prev.san)} – ${bidi(prev.note)}<br>` : '';
      say(`שחק ${mv(s.san)}`, p + bidi(s.note || 'מהלך פיתוח טבעי שממשיך את התוכנית.'));
      ctl([[['אחורה', undo], ['המשך', () => board.on && step(), 1]]]);
    } else { await sleep(i ? 650 : 400); if (me === run) step(); }
  }
  function undo() { if (!i) return; do { c.undo(); i--; } while (i > 0 && !mine(l, l.seq[i])); if (!mine(l, l.seq[i])) { show(c); next(); return; } show(c); prog(i / l.seq.length); next(l.seq[i - 1]); }
  show(c); next();
}

/* ---------- מבחן ---------- */
function drill({ queue, title, exit, strict, dev, thenPlay }) {
  let q = 0, line, i, c, tries, results = { ok: 0, all: 0, miss: [] }, devAt = -1, lock = false, fixing = false;
  startLine();
  function startLine() {
    line = queue[q]; i = 0; c = new Chess(); tries = 0; fixing = false; lastName = '';
    const opp = line.seq.map((s, k) => k).filter(k => !mine(line, line.seq[k]) && k >= 3);
    devAt = dev && opp.length ? rnd(opp) : -1;
    stage(queue.length > 1 ? `${title} (${q + 1}/${queue.length})` : title, line.op.side, exit, onMove, () => c);
    show(c); turn();
  }
  async function turn() {
    const me = run; board.on = false; prog(i / line.seq.length);
    if (i >= line.seq.length) return thenPlay ? play({ c, side: line.op.side, exit, title: 'משחק: ' + line.op.name, from: 'הספר נגמר. מכאן זה המשחק שלך.' }) : done();
    const s = line.seq[i];
    if (mine(line, s)) {
      board.on = true; fixing = false; if (!i) say('תורך', 'שחק את הפתיחה כמו שאתה זוכר אותה.');
      else say('תורך', thenPlay || strict ? '' : `השחקן מולך שיחק ${mv(line.seq[i - 1].san)}`);
      ctl([[['אני לא זוכר', reveal]]]);
    } else {
      say(i ? 'נכון' : 'היריב פותח', i && line.seq[i - 1].note ? bidi(line.seq[i - 1].note) : '', i ? 'good' : ''); ctl([]);
      await sleep(i ? (line.seq[i - 1].note ? 1250 : 600) : 500); if (me !== run) return;
      if (i === devAt) return deviate(line, c, exit);
      const m = c.move(s.san); i++; click(280); show(c, m); turn();
    }
  }
  function good(s) { if (!fixing) { results.all++; results.ok++; record(line.op, s.k, true); } const m = c.move(s.san); i++; click(); show(c, m); board.mark([[m.to, 'good']]); turn(); }
  function onMove(m) {
    const s = line.seq[i]; if (m.san === s.san) return good(s);
    const alt = line.op.edges[s.k]?.get(m.san); // מהלך ספר אחר באותה עמדה
    if (alt && !fixing) {
      if (strict) { board.place(); say('גם זה לפי הספר', `אבל בקו הזה משחקים מהלך אחר. נסה שוב.`); return; }
      const l2 = line.op.on.find(l => l.seq.some(x => x.k === s.k && x.san === m.san));
      line = l2; i = l2.seq.findIndex(x => x.k === s.k && x.san === m.san); return good(l2.seq[i]);
    }
    board.place(); buzz(); if (fixing) { board.mark([[m.from, 'err']]); return; }
    miss(s, m);
  }
  const reveal = () => miss(line.seq[i], null);
  function miss(s, m) {
    if (fixing) return; fixing = true; results.all++; results.miss.push({ line, s, m }); record(line.op, s.k, false);
    board.arrow(s.from, s.to); if (m) board.mark([[m.from, 'err'], [m.to, 'err']]); board.on = true;
    const t = new Chess(s.before); let other = ''; if (m) { t.move(m.san); const n = nameOf(t.fen()); if (n) other = ` המהלך שלך הוא פתיחה אחרת: ${ltr(n)}.`; }
    const base = `${m ? `שיחקת ${mv(m.san)}. ` : ''}${bidi(s.note || 'זה המהלך של הקו הזה.')}${other}`;
    say(`לפי הספר: ${ltr(s.san)}`, base + '<br><span class="mut">שחק את המהלך הנכון כדי להמשיך.</span>', 'err'); ctl([]);
    if (m) { const me = run, at = i; compare(s, t.fen()).then(x => { if (x && me === run && at === i) say(`לפי הספר: ${ltr(s.san)}`, `${base} ${x}<br><span class="mut">שחק את המהלך הנכון כדי להמשיך.</span>`, 'err'); }).catch(() => { }); }
  }
  async function compare(s, fen) {
    const a = await think(s.after), b = await think(fen); if (!a.lines[0] || !b.lines[0]) return '';
    const d = b.lines[0].cp - a.lines[0].cp;
    return d < 35 ? 'המנוע אומר שהמהלך שלך דווקא סביר, פשוט לא הקו שלמדת.' : d < 120 ? 'לפי המנוע המהלך שלך קצת פחות טוב.' : 'לפי המנוע המהלך שלך טעות של ממש.';
  }
  function done() {
    prog(1); const more = q + 1 < queue.length, l = line, last = l.seq[l.seq.length - 1], missHere = results.miss.filter(x => x.line === l).length;
    const n = last.note ? `${mv(last.san)} – ${bidi(last.note)}<br>` : '';
    say(missHere ? `סיימת עם ${missHere === 1 ? 'טעות אחת' : missHere + ' טעויות'}` : 'קו נקי, בלי טעויות', `${n}<span class="mut">${bidi(l.name)}</span>`, missHere ? '' : 'good');
    const cont = ['המשך מול המנוע', () => play({ c, side: l.op.side, exit, title: 'משחק: ' + l.op.name, from: 'התאוריה נגמרה. ממשיכים מאותה עמדה.' })];
    ctl(more ? [[['הווריאציה הבאה', () => { q++; startLine(); }, 1]], [cont, ['סיכום', summary]]] : [[['סיכום', summary, 1], cont]]);
  }
  function summary() {
    const pc = results.all ? Math.round(results.ok / results.all * 100) : 0;
    screen(`${bar('סיכום')}<div class="score">${pc}%</div><p style="margin:6px 0 18px">${results.ok} מתוך ${results.all} מהלכים לפי הספר</p>
    ${results.miss.length ? '<h3>איפה נפלת</h3>' + results.miss.map(x => `<div class="err-row"><span><b>${mv(x.s.san)}</b> ${x.m ? `<span class="mut">במקום ${ltr(x.m.san)}</span>` : '<span class="mut">לא זכרת</span>'}<br><span class="mut sm">${bidi(x.line.name)}, מהלך ${x.s.before.split(' ')[5]}</span></span></div>`).join('') : '<p>לא טעית באף מהלך. נסה עכשיו את מבחן הסטיות.</p>'}
    <div class="col" style="margin-top:20px">${results.miss.length ? '<button class="btn pri" id="re">תרגל שוב את הקווים שנפלו</button>' : ''}<button class="btn" id="ex">סיום</button></div>`, exit);
    on('#bk', exit); on('#ex', exit); on('#re', () => drill({ queue: [...new Set(results.miss.map(x => x.line))], title: 'תיקון טעויות', strict: true, exit }));
  }
}

/* ---------- סטיות: היריב יוצא מהספר ---------- */
async function deviate(line, c, exit) {
  const me = run, op = line.op, side = op.side; board.on = false; say('היריב חושב…'); ctl([]);
  try {
    const r = await think(c.fen(), { pv: 8, go: 'depth 11 movetime 1500' }); if (me !== run) return;
    const top = r.lines[0].cp, book = op.edges[epd(c.fen())];
    const cand = r.lines.filter(x => top - x.cp < 160).map(x => c.moves({ verbose: true }).find(m => m.lan === x.move)).filter(m => m && !book?.has(m.san));
    const pick = cand.length ? rnd(cand) : null;
    const m = c.move(pick ? pick.san : r.best); click(200, .12); show(c, m);
    let n = 0, clean = 0; const GOAL = 5, notes = []; board.onMove = judge; ask(`היריב סטה: ${ltr(m.san)}`, 'המהלך הזה לא בקווים שלמדת. חשוב על הרעיון של הפתיחה ומצא תשובה טובה.');
    function ask(h, p, k) { if (over(c, side, exit)) return; board.on = true; prog(n / GOAL); say(h, p, k); ctl([[['רמז', hint]]]); }
    async function hint() { ctl([]); const f = c.fen(), t = await think(f); if (me !== run || c.fen() !== f) return; board.mark([[t.best.slice(0, 2), 'good']]); }
    async function judge(x) {
      board.on = false; const before = c.fen(), mvd = c.move(x.san); click(); show(c, mvd); say('בודק את המהלך…'); ctl([]);
      if (over(c, side, exit)) return;
      const a = await think(before), b = await think(c.fen()); if (me !== run) return;
      const loss = a.best === x.lan ? 0 : Math.max(0, a.lines[0].cp + b.lines[0].cp); n++;
      const bm = new Chess(before).moves({ verbose: true }).find(z => z.lan === a.best);
      if (loss < 50) clean++; else notes.push([x.san, bm?.san]);
      const h = loss < 50 ? 'מהלך טוב' : loss < 130 ? 'לא מדויק' : 'טעות', p = loss < 50 ? 'שמרת על העמדה.' : `עדיף היה ${mv(bm?.san || a.best)}.`, k = loss < 50 ? 'good' : 'err';
      const nf = c.fen(), rep = b.best;
      if (n >= GOAL) {
        prog(1); say(`${clean} מתוך ${GOAL} תשובות טובות`, (loss < 50 ? '' : p + '<br>') + (notes.length ? 'עדיף היה: ' + notes.map(([u, v]) => `${mv(v || '')} במקום ${ltr(u)}`).join(', ') : 'הבנת את הפתיחה, לא רק שיננת אותה.'), clean >= 4 ? 'good' : '');
        ctl([[['סטייה נוספת', () => drill({ queue: weak(op, 1), dev: true, title: 'סטיות: ' + op.name, exit }), 1]], [['המשך את המשחק', () => play({ c, side, exit, title: 'משחק: ' + op.name, from: 'ממשיכים מכאן.' })], ['סיום', exit]]]); return;
      }
      say(h, p, k); await sleep(loss < 50 ? 900 : 2300); if (me !== run || c.fen() !== nf) return;
      const y = c.move({ from: rep.slice(0, 2), to: rep.slice(2, 4), promotion: rep[4] }); click(280); show(c, y); ask(`היריב שיחק ${ltr(y.san)}`, 'מה עכשיו?');
    }
  } catch (e) { engineFail(me, exit); }
}
function engineFail(me, exit) { if (me !== run) return; say('המנוע לא נטען', 'אפשר להמשיך לתרגל קווים מהספר. אם זה חוזר, עדכן את Android System WebView בחנות.', 'err'); ctl([[['חזרה', exit, 1]]]); }
function over(c, side, exit) {
  if (!c.isGameOver()) return false; board.on = false;
  const t = c.isCheckmate() ? (c.turn() === side ? 'מט. הפסדת' : 'מט! ניצחת') : 'תיקו';
  say(t, c.isStalemate() ? 'פט: אין מהלך חוקי.' : c.isThreefoldRepetition() ? 'אותה עמדה חזרה שלוש פעמים.' : '', c.isCheckmate() && c.turn() !== side ? 'good' : ''); ctl([[['סיום', exit, 1]]]); return true;
}

/* ---------- משחק מול Stockfish ---------- */
function play({ c, side, exit, title, from }) {
  const base = c.history().length; stage(title, side, exit, async m => { c.move(m.san); click(); show(c, m); reply(); }, () => c); let me = run;
  pickLevel();
  function pickLevel() {
    show(c, c.history({ verbose: true }).at(-1)); board.on = false; say('באיזו רמה לשחק?', from);
    $('#ctl').innerHTML = `<div class="pick">${LEVELS.map(([n], i) => `<button class="btn ${i === S.level ? 'on' : ''}" data-l="${i}">${n}</button>`).join('')}</div>`;
    on('[data-l]', e => { S.level = +e.dataset.l; save(); c.turn() === side ? wait() : reply(); });
  }
  function wait(h = 'תורך', p = '') {
    if (over(c, side, exit)) return; board.on = true; const last = c.history().at(-1);
    say(h, p || (last ? `היריב שיחק ${mv(last)}` : '')); ctl([[['רמז', hint], ['קח חזרה', takeback], ['הערכה', evalPos]], [['סיים משחק', exit]]]);
  }
  async function reply() {
    board.on = false; if (over(c, side, exit)) return; say('היריב חושב…'); ctl([[['סיים משחק', exit]]]); const f = c.fen();
    try { const [r] = await Promise.all([think(f, LEVELS[S.level][1]), sleep(450)]); if (me !== run || c.fen() !== f) return; const y = c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); click(280); show(c, y); wait(); } catch { engineFail(me, exit); }
  }
  async function hint() { const f = c.fen(); try { const r = await think(f); if (me === run && c.fen() === f) board.arrow(r.best.slice(0, 2), r.best.slice(2, 4)); } catch { engineFail(me, exit); } }
  async function evalPos() {
    const f = c.fen(); say('בודק…'); try { const r = await think(f); if (me !== run || c.fen() !== f) return; const v = r.lines[0].cp;
      const t = Math.abs(v) > 9000 ? (v > 0 ? 'יש לך מט' : 'יש ליריב מט') : Math.abs(v) < 50 ? 'המשחק שווה' : `${v > 0 ? 'יתרון לך' : 'יתרון ליריב'}: ${ltr((Math.abs(v) / 100).toFixed(1))}`; wait(t); } catch { engineFail(me, exit); }
  }
  function takeback() { if (c.history().length - base < 2) return say('אין מה לקחת חזרה', 'זו תחילת המשחק מול המנוע.'); c.undo(); c.undo(); show(c, c.history({ verbose: true }).at(-1)); wait('תורך', 'לקחת חזרה מהלך.'); }
}

/* ---------- הוספת פתיחה / קו ---------- */
// PGN עם וריאציות בסוגריים -> רשימת קווים
function pgnLines(txt) {
  const t = txt.replace(/^\s*\[[^\]]*\]\s*$/gm, '').replace(/;[^\n]*/g, '').match(/\{[^}]*\}|\(|\)|[^\s(){}]+/g) || [];
  const lines = []; let p = 0;
  const flush = a => { if (a.length && !lines.some(l => l.length >= a.length && a.every((x, i) => x.san === l[i].san))) lines.push(a); };
  (function rec(pre) {
    let cur = [...pre]; const c = new Chess(); cur.forEach(x => c.move(x.san)); const base = pre.length;
    while (p < t.length) {
      const k = t[p++];
      if (k === ')') break;
      if (k === '(') { if (cur.length <= base) throw new Error('וריאציה בלי מהלך לפניה'); rec(cur.slice(0, -1)); continue; }
      if (k[0] === '{') { if (cur.length) cur[cur.length - 1].note ??= k.slice(1, -1).replace(/\[%[^\]]*\]/g, '').replace(/[{}]/g, '').trim(); continue; }
      const s = k.replace(/^\d+\.*/, '').replace(/[!?]+$/, ''); if (!s || /^\$\d+$/.test(s) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(k) || /^(-0|-1|\/2-1\/2)$/.test(s)) continue;
      let m; try { m = c.move(s.replace(/0-0-0/, 'O-O-O').replace(/0-0/, 'O-O')); } catch { throw new Error(`המהלך "${s}" לא חוקי אחרי ${cur.map(x => x.san).slice(-3).join(' ') || 'ההתחלה'}`); }
      cur = [...cur, { san: m.san }];
    }
    flush(cur);
  })([]);
  return lines.sort((a, b) => b.length - a.length).filter((a, i, all) => !all.slice(0, i).some(l => a.every((x, j) => x.san === l[j].san)));
}
function addScreen(_, __, target) {
  let side = target?.side || 'w', c = new Chess(); lastName = ''; const exit = () => target ? opening(target.id) : home();
  screen(`${bar(target ? 'וריאציה חדשה' : 'פתיחה חדשה')}<label for="n">${target ? 'שם הווריאציה' : 'שם הפתיחה'}</label><input id="n" maxlength="50" autocomplete="off">
  ${target ? '' : '<label>באיזה צבע אתה משחק?</label><div class="row"><button class="btn on" data-s="w">לבן</button><button class="btn" data-s="b">שחור</button></div>'}
  <label>שחק את המהלכים של שני הצדדים</label><div id="bd"></div><div class="info"><bdi id="nm" dir="ltr"></bdi></div><div class="moves" id="mv"></div><div class="row" style="margin-top:8px"><button class="btn" id="un">בטל מהלך</button></div>
  <label for="pg">או הדבק PGN</label><textarea id="pg" placeholder="1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. Bc4"></textarea><p class="mut sm" style="margin-top:4px">וריאציות בסוגריים יהפכו לקווים נפרדים.</p>
  <p id="er" style="color:var(--bad);min-height:26px;margin-top:8px"></p><button class="btn pri" id="sv" style="width:100%">שמור</button>`, exit);
  on('#bk', exit);
  const mk = () => { board = new Board($('#bd'), { flip: side === 'b', legal: s => c.turn() === c.get(s)?.color ? c.moves({ square: s, verbose: true }) : [], onMove: m => { c.move(m.san); click(); upd(m); } }); upd(c.history({ verbose: true }).at(-1)); };
  const upd = m => { show(c, m); board.on = true; $('#mv').textContent = c.history().map((s, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + s).join(' '); };
  mk(); on('#un', () => { c.undo(); upd(c.history({ verbose: true }).at(-1)); });
  on('[data-s]', e => { side = e.dataset.s; app.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b === e)); mk(); });
  on('#sv', () => {
    const name = $('#n').value.trim().replace(/\|/g, ' '), pg = $('#pg').value.trim(), err = t => { $('#er').textContent = t; };
    if (!name) return err('חסר שם.');
    let ls; try { ls = pg ? pgnLines(pg) : c.history().length ? [c.history().map(san => ({ san }))] : []; } catch (e) { return err(e.message); }
    ls = ls.filter(l => l.length >= (side === 'w' ? 1 : 2)); if (!ls.length) return err('אין מהלכים. שחק על הלוח או הדבק PGN.');
    const used = new Set((target?.lines || []).map(l => l.name));
    const lines = ls.map((l, i) => { const b = !target && ls.length === 1 ? 'הקו הראשי' : target ? (ls.length > 1 ? `${name} ${i + 1}` : name) : `קו ${i + 1}`; let n = b, k = 2; while (used.has(n)) n = `${b} (${k++})`; used.add(n); return { name: n, kind: 'main', m: l.map(x => x.san + (x.note ? `{${x.note}}` : '')).join(' ') }; });
    if (target) S.extra[target.id] = [...(S.extra[target.id] || []), ...lines];
    else { target = { id: 'c' + Date.now() }; S.custom.push({ id: target.id, name, side, mine: true, vs: '', blurb: '', plans: [], lines }); }
    save(); opening(target.id);
  });
}
build(); home();
window.__t = { S, pgnLines, get BOOK() { return BOOK; } };
