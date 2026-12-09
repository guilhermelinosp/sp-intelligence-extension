// Sensibilidade dos parâmetros da camada de crime (somente leitura): muda raio da suavização e teto de cada célula e mede o
// quanto o mapa muda em relação ao padrão (raio 3, teto 0,999). Uso: node tools/crime/sensibilidade.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const M = require('../../crime-intelligence/domain/metrics.js');
const dir = new URL('../../crime-intelligence/data/', import.meta.url);
const grade = JSON.parse(fs.readFileSync(new URL('grade.json', dir), 'utf8')), meta = JSON.parse(fs.readFileSync(new URL('meta.json', dir), 'utf8'));
const n = meta.janela.meses.length, J = M.janela(n, 3);
const folhas = Object.keys(grade).filter((f) => grade[f] && grade[f].cell);
const contagem = M.agregarGrade(grade, folhas, J.ini, J.fim).porCelula; // 1 registro = 1
const bruto = M.agregarGrade(grade, folhas, J.ini, J.fim, null, M.PESO_DANO).porCelula, nx = meta.grade.nx; // dano ponderado (o que a camada pinta)

function classes(raio, teto, fonte = bruto) {
  const s = M.suavizar(fonte, nx, { raio, teto }), co = M.cortesDensidade(s), out = new Map();
  for (const [c, v] of s) out.set(c, M.classeDensidade(v, co));
  return out;
}
const base = classes(3, 0.999);
const topo = (m, k) => new Set([...m].filter(([, c]) => c >= k).map(([c]) => c));
const jacc = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };
console.log('janela:', meta.janela.meses.slice(J.ini, J.fim + 1).join(', '), '| células com registro:', bruto.size, '| células pintáveis (padrão):', base.size);
console.log('raio teto  | mudou de classe | mudou >=2 classes | sobreposição vermelho+vinho (Jaccard) | sobreposição vinho');
for (const [raio, teto] of [[2, 0.999], [4, 0.999], [3, 0.99], [3, 0.995], [3, 0.9999], [3, 1], [2, 0.99], [4, 0.995]]) {
  const t = classes(raio, teto); let mud = 0, mud2 = 0, tot = 0;
  for (const [c, k] of base) { const k2 = t.get(c) ?? 0; tot++; if (k2 !== k) mud++; if (Math.abs(k2 - k) >= 2) mud2++; }
  console.log(`${raio}    ${String(teto).padEnd(5)} | ${(100 * mud / tot).toFixed(1).padStart(5)}% | ${(100 * mud2 / tot).toFixed(1).padStart(5)}% | ${jacc(topo(base, 4), topo(t, 4)).toFixed(2)} | ${jacc(topo(base, 5), topo(t, 5)).toFixed(2)}`);
}

// Efeito do peso de dano: contagem simples x dano ponderado (mesmos raio e teto).
const simples = classes(3, 0.999, contagem), ponderado = base;
let mud = 0, mud2 = 0, tot = 0; for (const [c, k] of ponderado) { const k2 = simples.get(c) ?? 0; tot++; if (k2 !== k) mud++; if (Math.abs(k2 - k) >= 2) mud2++; }
console.log(`\npeso de dano x contagem simples: ${(100 * mud / tot).toFixed(1)}% das células mudam de classe (${(100 * mud2 / tot).toFixed(1)}% em 2 ou mais); sobreposição vermelho+vinho ${jacc(topo(ponderado, 4), topo(simples, 4)).toFixed(2)}, vinho ${jacc(topo(ponderado, 5), topo(simples, 5)).toFixed(2)}`);
// Que categorias formam o dano total e o das células vinho (1% mais concentrado)?
const vinho = topo(ponderado, 5), tot$ = {}, vin$ = {}; let T = 0, V = 0;
for (const f of folhas) { const w = M.PESO_DANO[f]; if (!w) continue; const g = grade[f];
  for (let i = 0; i < g.cell.length; i++) { if (g.mes[i] < J.ini || g.mes[i] > J.fim) continue; const d = g.n[i] * w; tot$[f] = (tot$[f] || 0) + d; T += d; if (vinho.has(g.cell[i])) { vin$[f] = (vin$[f] || 0) + d; V += d; } } }
console.log('categoria                  | % dos registros | % do dano total | % do dano nas células vinho');
const reg = {}; let R = 0; for (const f of folhas) { if (!M.PESO_DANO[f]) continue; const g = grade[f]; for (let i = 0; i < g.cell.length; i++) if (g.mes[i] >= J.ini && g.mes[i] <= J.fim) { reg[f] = (reg[f] || 0) + g.n[i]; R += g.n[i]; } }
for (const f of Object.keys(M.PESO_DANO).sort((a, b) => (tot$[b] || 0) - (tot$[a] || 0))) console.log(`${f.padEnd(26)} | ${(100 * (reg[f] || 0) / R).toFixed(1).padStart(8)}% | ${(100 * (tot$[f] || 0) / T).toFixed(1).padStart(8)}% | ${(100 * (vin$[f] || 0) / V).toFixed(1).padStart(8)}%`);
