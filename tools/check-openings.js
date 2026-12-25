const {Chess}=require('chess.js');const OPENINGS=new Function(require('fs').readFileSync(__dirname+'/../www/openings.js','utf8').replace(/^export .*/m,'')+';return OPENINGS')();const fs=require('fs');const {spawn}=require('child_process');
const epd=f=>f.split(' ').slice(0,4).join(' ');
const names={};for(const f of 'abcde')for(const l of fs.readFileSync(`lco/${f}.tsv`,'utf8').trim().split('\n').slice(1)){const[e,n,p]=l.split('\t');const c=new Chess();c.loadPgn(p);names[epd(c.fen())]=e+' '+n}
fs.writeFileSync('names.json',JSON.stringify(names));
const pos=new Map();const rows=[];
for(const o of OPENINGS.filter(o=>!process.argv[2]||process.argv[2].includes(o.id)))for(const l of o.lines){const c=new Chess();let last='';const seq=[];pos.set(c.fen(),0);
 for(const t of l.m.replace(/\{[^}]*\}/g,'').trim().split(/\s+/)){let m;try{m=c.move(t,{strict:true})}catch(e){console.log('ILLEGAL',o.id,l.name,t,c.fen());break}
  if(m.san!==t)console.log('SAN',o.id,l.name,t,m.san);
  pos.set(c.fen(),0);seq.push([t,c.fen()]);if(names[epd(c.fen())])last=names[epd(c.fen())]+' @'+seq.length}
 rows.push({o,l,seq,last});}
console.log('positions',pos.size);
const sf=spawn('node',['node_modules/stockfish/bin/stockfish-19-lite-single.js']);let buf='',cb;let sc,bm;
sf.stdout.on('data',d=>{buf+=d;let i;while((i=buf.indexOf('\n'))>=0){const s=buf.slice(0,i);buf=buf.slice(i+1);let m=s.match(/score (cp|mate) (-?\d+).* pv (\S+)/);if(m){sc=m[1]=='cp'?+m[2]:(m[2]>0?3000:-3000);bm=m[3]}if(s.startsWith('bestmove'))cb&&cb()}});
const go=f=>new Promise(r=>{cb=()=>r([f.split(' ')[1]=='w'?sc:-sc,bm]);sf.stdin.write(`position fen ${f}\ngo depth 17 movetime 1500\n`)});
(async()=>{sf.stdin.write('uci\n');const E={};for(const f of pos.keys())E[f]=await go(f);
 for(const r of rows){let pf=new Chess().fen();let bad=[];r.seq.forEach(([t,f],i)=>{const w=i%2==0;const loss=(E[pf][0]-E[f][0])*(w?1:-1);const mine=(w?'w':'b')==r.o.side;if(loss>(mine?35:60))bad.push(`${mine?'**':''}${Math.floor(i/2)+1}${w?'.':'...'}${t} -${loss} (best ${E[pf][1]})`);pf=f});
 console.log(r.o.id,'|',r.l.name,'|',r.last,'/',r.seq.length,'| end',E[pf][0],bad.length?'\n     '+bad.join('; '):'')}
 process.exit()})();
