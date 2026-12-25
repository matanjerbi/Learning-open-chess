// עטיפה ל-Stockfish שרץ בטלפון עצמו, בלי אינטרנט. בקשות מתבצעות אחת אחרי השנייה.
let w, handler, chain = Promise.resolve(), opts = '';
function boot() {
  if (w) return; w = new Worker('engine/stockfish-19-lite-single.js');
  w.onmessage = e => handler && handler(String(e.data)); w.postMessage('uci');
}
const kill = () => { w?.terminate(); w = null; opts = ''; };
export const LEVELS = [
  ['מתחיל', { skill: 0, go: 'depth 1' }], ['קל', { skill: 3, go: 'depth 4' }], ['בינוני', { elo: 1500, go: 'movetime 400' }],
  ['חזק', { elo: 1900, go: 'movetime 600' }], ['מומחה', { elo: 2300, go: 'movetime 800' }], ['מלא', { go: 'movetime 1200' }]
];
export function think(fen, { go = 'depth 13 movetime 1500', pv = 1, skill = 20, elo = 0 } = {}) {
  const job = () => new Promise((res, rej) => {
    boot(); const out = {}; const t = setTimeout(() => { handler = null; kill(); rej(new Error('engine timeout')); }, 20000);
    w.onerror = () => { clearTimeout(t); handler = null; kill(); rej(new Error('engine error')); };
    handler = s => {
      const m = s.match(/^info .*? score (cp|mate) (-?\d+).*? pv (\S+)/);
      if (m) { const k = +(s.match(/multipv (\d+)/)?.[1] || 1); out[k] = { move: m[3], cp: m[1] === 'cp' ? +m[2] : (m[2] > 0 ? 10000 - m[2] * 10 : -10000 - m[2] * 10) }; }
      if (s.startsWith('bestmove')) { clearTimeout(t); handler = null; res({ best: s.split(' ')[1], lines: Object.values(out) }); }
    };
    const o = [`setoption name MultiPV value ${pv}`, `setoption name Skill Level value ${skill}`, `setoption name UCI_LimitStrength value ${!!elo}`, ...(elo ? [`setoption name UCI_Elo value ${elo}`] : [])];
    if (o.join() !== opts) { o.forEach(c => w.postMessage(c)); opts = o.join(); }
    w.postMessage('position fen ' + fen); w.postMessage('go ' + go);
  });
  const p = chain.then(job, job); chain = p.catch(() => {}); return p;
}
