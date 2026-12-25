// לוח שחמט: ציור, הזזה בגרירה או בשתי נגיעות, חצים והדגשות.
const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export class Board {
  constructor(el, { flip = false, onMove, legal }) {
    Object.assign(this, { el, flip, onMove, legal, pcs: new Map(), sel: null, on: false, marks: [], last: [] });
    el.classList.add('cg-wrap');
    el.innerHTML = '<svg id="arr" viewBox="0 0 8 8"></svg>';
    for (let i = 0; i < 8; i++) {
      this.coord(flip ? 'hgfedcba'[i] : 'abcdefgh'[i], `left:${i * 12.5 + 10.4}%;bottom:1%;color:${i % 2 ? 'var(--dk)' : 'var(--lt)'}`);
      this.coord(flip ? i + 1 : 8 - i, `left:.8%;top:${i * 12.5 + 1}%;color:${i % 2 ? 'var(--lt)' : 'var(--dk)'}`);
    }
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.moveP(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', () => { this.drag = null; this.place(); });
  }
  coord(t, s) { const d = document.createElement('div'); d.className = 'co'; d.textContent = t; d.style.cssText = s; this.el.append(d); }
  xy(s) { const f = s.charCodeAt(0) - 97, r = +s[1] - 1; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  at(e) {
    const b = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return this.flip ? 'hgfedcba'[x] + (y + 1) : 'abcdefgh'[x] + (8 - y);
  }
  // chess = מופע Chess, move = המהלך האחרון (לאנימציה)
  set(chess, move) {
    const want = new Map();
    for (const row of chess.board()) for (const p of row) if (p) want.set(p.square, p.color + p.type);
    const next = new Map(), free = [];
    for (const [s, o] of this.pcs) if (want.get(s) === o.k && !next.has(s)) next.set(s, o); else free.push([s, o]);
    for (const [s, k] of want) if (!next.has(s)) {
      const c = free.filter(([, o]) => o.k === k);
      let i = c.length ? free.indexOf((move && c.find(([f]) => f === move.from)) || c[0]) : -1;
      let o;
      if (i >= 0) o = free.splice(i, 1)[0][1];
      else { o = { k, d: document.createElement('piece') }; o.d.className = `pc ${ROLE[k[1]]} ${k[0] === 'w' ? 'white' : 'black'}`; this.el.append(o.d); }
      next.set(s, o);
    }
    free.forEach(([, o]) => o.d.remove());
    this.pcs = next; this.last = move ? [move.from, move.to] : []; this.sel = null; this.marks = []; this.arrow(); this.place(); this.draw();
  }
  place() { for (const [s, o] of this.pcs) { const [x, y] = this.xy(s); o.d.classList.remove('drag'); o.d.style.transform = `translate(${x * 100}%,${y * 100}%)`; } }
  draw() {
    this.el.querySelectorAll('.hl').forEach(n => n.remove());
    const add = (s, c) => { const [x, y] = this.xy(s), d = document.createElement('div'); d.className = 'hl ' + c; d.style.cssText = `left:${x * 12.5}%;top:${y * 12.5}%`; this.el.append(d); };
    this.last.forEach(s => add(s, 'last')); this.marks.forEach(([s, c]) => add(s, c));
    if (this.sel) { add(this.sel, 'sel'); this.legal(this.sel).forEach(m => add(m.to, 'to' + (this.pcs.has(m.to) ? ' cap' : ''))); }
  }
  mark(list) { this.marks = list; this.draw(); }
  arrow(from, to, color = '#1c6f52') {
    const a = this.el.querySelector('#arr'); if (!from) { a.innerHTML = ''; return; }
    const [x, y] = this.xy(from).map(v => v + .5), [u, v] = this.xy(to).map(v => v + .5), L = Math.hypot(u - x, v - y), dx = (u - x) / L, dy = (v - y) / L;
    const ex = u - dx * .42, ey = v - dy * .42, w = .23;
    a.innerHTML = `<g fill="${color}" stroke="${color}" opacity=".88"><line x1="${x + dx * .25}" y1="${y + dy * .25}" x2="${ex}" y2="${ey}" stroke-width=".17" stroke-linecap="round"/><path stroke="none" d="M${u - dx * .05} ${v - dy * .05}L${ex - dy * w} ${ey + dx * w}L${ex + dy * w} ${ey - dx * w}Z"/></g>`;
  }
  try(from, to) {
    const ms = this.legal(from).filter(m => m.to === to); if (!ms.length) return false;
    this.sel = null; this.draw();
    if (ms.length > 1) this.promo(ms); else this.onMove(ms[0]);
    return true;
  }
  promo(ms) {
    const d = document.createElement('div'); d.className = 'dlg cg-wrap'; d.innerHTML = '<div><h3>לאיזה כלי להכתיר?</h3><div class="promo"></div></div>';
    for (const t of 'qrbn') { const m = ms.find(m => m.promotion === t), b = document.createElement('button'); b.setAttribute('aria-label', ROLE[t]); b.innerHTML = `<piece class="pc ${ROLE[t]} ${m.color === 'w' ? 'white' : 'black'}"></piece>`; b.onclick = () => { d.remove(); this.onMove(m); }; d.querySelector('.promo').append(b); }
    d.onclick = e => { if (e.target === d) { d.remove(); this.place(); } }; document.body.append(d);
  }
  down(e) {
    if (!this.on) return; const s = this.at(e); if (!s) return;
    if (this.sel && this.sel !== s && this.try(this.sel, s)) return;
    if (this.legal(s).length) {
      const again = this.sel === s; this.sel = s; this.draw();
      this.drag = { s, o: this.pcs.get(s), x: e.clientX, y: e.clientY, moved: false, again }; this.el.setPointerCapture(e.pointerId);
    } else { this.sel = null; this.draw(); }
  }
  moveP(e) {
    const g = this.drag; if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return; g.moved = true; g.o.d.classList.add('drag');
    const w = this.el.clientWidth / 8, [x, y] = this.xy(g.s); g.o.d.style.transform = `translate(${x * w + dx}px,${y * w + dy}px) scale(1.25)`;
  }
  up(e) {
    const g = this.drag; if (!g) return; this.drag = null;
    if (g.moved) { const t = this.at(e); if (!t || t === g.s || !this.try(g.s, t)) this.place(); }
    else if (g.again) { this.sel = null; this.draw(); }
  }
}
