// קריינות בעברית דרך מנוע הדיבור של הטלפון. בלי מנוע עברי הסרטון רץ לפי זמן קריאה.
import { NIKUD } from './nikud.js';
const N = window.Native, P = { K: 'מלך', Q: 'מלכה', R: 'צריח', B: 'רץ', N: 'פרש' };
const F = { a: 'איי', b: 'בי', c: 'סי', d: 'די', e: 'אי', f: 'אֶף', g: 'גִ׳י', h: 'אייץ׳' };
const sq = s => F[s[0]] + ' ' + s[1];
// הסצנות המוכנות מנוקדות מראש. רק קווים שהמשתמש הוסיף עוברים המרה חופשית.
export const spoken = t => NIKUD[t] || t.replace(/<[^>]*>/g, ' ').replace(/[\u200e\u200f]/g, '')
  .replace(/O-O-O/g, 'הצרחה גדולה').replace(/O-O/g, 'הצרחה')
  .replace(/([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])([+#]?)/g, (_, p, __, x, s, c) => `${P[p]} ${x ? 'לוקח ' : ''}${sq(s)}${c === '#' ? ' מט' : c ? ' שח' : ''}`)
  .replace(/([a-h])x([a-h][1-8])/g, (_, a, s) => `${F[a]} לוקח ${sq(s)}`)
  .replace(/([א-ת])-([a-h][1-8])/g, (_, a, s) => `${a}${sq(s)}`).replace(/[a-h][1-8]/g, sq)
  .replace(/([א-ת])-([a-h])(?![a-z])/g, (_, a, f) => `${a}${F[f]}`).replace(/ ([a-h])(?=[\s,.:]|$)/g, (_, f) => ' ' + F[f]).replace(/[?!]{2,}|[()#+]/g, ' ');
let done = null, id = 0;
window.ttsDone = i => { if (+i === id && done) { const d = done; done = null; d(); } };
export const canSpeak = () => { try { return !!N?.ready(); } catch { return false; } };
export const hush = () => { done = null; id++; try { N?.stop(); } catch { } };
export function speak(text, rate, cb) { hush(); done = cb; try { N.speak(spoken(text), String(id), rate); } catch { done = null; cb(); } }
