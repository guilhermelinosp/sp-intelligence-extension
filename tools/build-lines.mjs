import fs from 'node:fs';
const COR = {1:'#0455A1',2:'#007E5E',3:'#EE372F',4:'#FFD400',5:'#9B3894',7:'#CA016B',8:'#97A098',9:'#01A9A7',10:'#008B99',11:'#F04E23',12:'#083E89',13:'#00B352',15:'#A5A8AA',17:'#D6A21E'};
const NOME = {1:'Azul',2:'Verde',3:'Vermelha',4:'Amarela',5:'Lilás',7:'Rubi',8:'Diamante',9:'Esmeralda',10:'Turquesa',11:'Coral',12:'Safira',13:'Jade',15:'Prata',17:'Ouro'};
const TOL = 0.00003; // ~3 m
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length-1] = 1;
  const st = [[0, pts.length-1]];
  while (st.length) {
    const [a,b] = st.pop(); let max = 0, idx = -1;
    const [ax,ay] = pts[a], [bx,by] = pts[b]; const dx = bx-ax, dy = by-ay, len = dx*dx+dy*dy;
    for (let i=a+1;i<b;i++) {
      const [px,py] = pts[i]; let t = len ? ((px-ax)*dx+(py-ay)*dy)/len : 0; t = Math.max(0,Math.min(1,t));
      const d = Math.hypot(px-(ax+t*dx), py-(ay+t*dy)); if (d>max){max=d;idx=i;}
    }
    if (max>tol && idx>0) { keep[idx]=1; st.push([a,idx],[idx,b]); }
  }
  return pts.filter((_,i)=>keep[i]);
}
const byLine = {};
for (const f of ['linha_metro','linha_trem']) {
  const g = JSON.parse(fs.readFileSync(`tools/${f}.json`,'utf8'));
  for (const x of g.features) {
    const n = x.properties.cd_identificador_linha; if (!COR[n]) continue;
    const pts = dp(x.geometry.coordinates.map(([lo,la])=>[+la.toFixed(5), +lo.toFixed(5)]), TOL);
    (byLine[n] ||= {l:String(n), n:NOME[n], c:COR[n], p:[]}).p.push(pts);
  }
}
const arr = Object.values(byLine);
fs.writeFileSync('lines.js', 'window.__LINHAS_SP__='+JSON.stringify(arr)+';\n');
console.log(arr.map(a=>`${a.l}:${a.p.length}p/${a.p.reduce((s,p)=>s+p.length,0)}pt`).join(' '), fs.statSync('lines.js').size,'bytes');
// recolor stations by first line
const s = JSON.parse(fs.readFileSync('stations.js','utf8').replace(/^window.__ESTACOES_SP__=|;\s*$/g,''));
for (const e of s) { const first = e.l.split(',')[0].trim(); if (COR[first]) e.c = COR[first]; }
fs.writeFileSync('stations.js','window.__ESTACOES_SP__='+JSON.stringify(s)+';\n');
console.log('stations recolored', s.length);
