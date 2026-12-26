// לוח שחמט: ציור, הזזה בגרירה או בשתי נגיעות, חצים והדגשות.
const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const PIC = k => `pieces/${k[0]}${k[1].toUpperCase()}.svg`;
export class Board {
  constructor(el, { flip = false, onMove, legal }) {
    Object.assign(this, { el, flip, onMove, legal, pcs: new Map(), sel: null, on: false, marks: [], last: [] });
        el.innerHTML = '<svg id="arr" viewBox="0 0 8 8"></svg>';
    for (let i = 0; i < 8; i++) {
      this.coord(flip ? 'hgfedcba'[i] : 'abcdefgh'[i], `left:${i * 12.5 + 10.4}%;bottom:1%;color:${i % 2 ? 'var(--sd)' : 'var(--sl)'}`);
      this.coord(flip ? i + 1 : 8 - i, `left:.8%;top:${i * 12.5 + 1}%;color:${i % 2 ? 'var(--sl)' : 'var(--sd)'}`);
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
      else { o = { k, d: document.createElement('div') }; o.d.className = 'pc'; o.d.style.backgroundImage = `url(${PIC(k)})`; this.el.append(o.d); }
      next.set(s, o);
    }
    free.forEach(([, o]) => o.d.remove());
    this.pcs = next; for (const [s, o] of next) o.d.classList.toggle('mv', s === move?.to); this.last = move ? [move.from, move.to] : []; this.sel = null; this.marks = []; this.arrow(); this.place(); this.draw();
  }
  place() { for (const [s, o] of this.pcs) { const [x, y] = this.xy(s); o.d.classList.remove('drag'); o.d.style.transform = `translate(${x * 100}%,${y * 100}%)`; } }
  draw() {
    this.el.querySelectorAll('.hl').forEach(n => n.remove());
    const add = (s, c) => { const [x, y] = this.xy(s), d = document.createElement('div'); d.className = 'hl ' + c; d.style.cssText = `left:${x * 12.5}%;top:${y * 12.5}%`; this.el.append(d); };
    this.last.forEach(s => add(s, 'last')); this.marks.forEach(([s, c]) => add(s, c));
    if (this.sel) { add(this.sel, 'sel'); this.legal(this.sel).forEach(m => add(m.to, 'to' + (this.pcs.has(m.to) ? ' cap' : ''))); }
  }
  mark(list) { this.marks = list; this.draw(); }
  arrow(from, to) { this.arrows(from ? [[from, to]] : []); }
  arrows(list, color = '#ffd23f') {
    this.el.querySelector('#arr').innerHTML = list.map(([from, to], i) => {
      const [x, y] = this.xy(from).map(v => v + .5), [u, v] = this.xy(to).map(v => v + .5), L = Math.hypot(u - x, v - y), dx = (u - x) / L, dy = (v - y) / L;
      const ex = u - dx * .45, ey = v - dy * .45, w = .25;
      const A = `x1="${x + dx * .28}" y1="${y + dy * .28}" x2="${ex}" y2="${ey}" stroke-linecap="round"`, H = `M${u - dx * .06} ${v - dy * .06}L${ex - dy * w} ${ey + dx * w}L${ex + dy * w} ${ey - dx * w}Z`;
      return `<g opacity=".95" style="animation-delay:${i * .35}s"><g stroke="#23180a" fill="#23180a" stroke-linejoin="round"><line ${A} stroke-width=".25"/><path stroke-width=".08" d="${H}"/></g><line ${A} stroke="${color}" stroke-width=".16"/><path fill="${color}" d="${H}"/></g>`;
    }).join('');
  }
  // סימונים מתסריט: "f3e5" חץ, "e5" משבצת
  show(marks) { const m = (marks || '').split(' ').filter(Boolean); this.mark(m.filter(x => x.length === 2).map(x => [x, 'glow'])); this.arrows(m.filter(x => x.length === 4).map(x => [x.slice(0, 2), x.slice(2)])); }
  try(from, to) {
    const ms = this.legal(from).filter(m => m.to === to); if (!ms.length) return false;
    this.sel = null; this.draw();
    if (ms.length > 1) this.promo(ms); else this.onMove(ms[0]);
    return true;
  }
  promo(ms) {
    const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = '<div><h3>לאיזה כלי להכתיר?</h3><div class="promo"></div></div>';
    for (const t of 'qrbn') { const m = ms.find(m => m.promotion === t), b = document.createElement('button'); b.setAttribute('aria-label', ROLE[t]); b.style.backgroundImage = `url(${PIC(m.color + t)})`; b.onclick = () => { d.remove(); this.onMove(m); }; d.querySelector('.promo').append(b); }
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
