// Máscara de cobertura: geometria sintética (valores calculados à mão) e dados reais gerados.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createRequire } from 'node:module';
import { construirCobertura } from '../../tools/crime/cobertura.mjs';
const M = createRequire(import.meta.url)('../domain/metrics.js');
const grade = { passo: 1, lat0: 0, lon0: 0, nx: 10, ny: 10 };
const quadrado = (la0, lo0, la1, lo1) => [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0], [la0, lo0]]; // anel [lat,lng]
const cob = (poligonos) => construirCobertura([{ poligonos }], grade);
const todas = (c) => { const o = []; for (let l = 0; l < 10; l++) for (let k = 0; k < 10; k++) if (M.celulaCoberta(c, k, l)) o.push([k, l]); return o; };

test('quadrado 2x2 alinhado: toca as células vizinhas da borda (critério inclusivo)', () => {
  const c = cob([[quadrado(3, 3, 5, 5)]]);
  const cel = todas(c); assert.ok(cel.some(([k, l]) => k === 3 && l === 3) && cel.some(([k, l]) => k === 4 && l === 4), 'interior');
  assert.ok(!cel.some(([k, l]) => k === 0 || l === 0 || k === 9 || l === 9), 'longe da borda não é coberto');
});
test('quadrado deslocado: células claramente dentro cobertas, claramente fora não', () => {
  const c = cob([[quadrado(2.5, 2.5, 6.5, 6.5)]]);
  for (const [k, l] of [[3, 3], [4, 4], [5, 5]]) assert.equal(M.celulaCoberta(c, k, l), true, k + ',' + l);
  for (const [k, l] of [[0, 0], [1, 5], [8, 8], [9, 2]]) assert.equal(M.celulaCoberta(c, k, l), false, k + ',' + l);
});
test('buraco (enclave) não é coberto; o anel ao redor é', () => {
  const c = cob([[quadrado(0.5, 0.5, 9.5, 9.5), quadrado(3.5, 3.5, 6.5, 6.5)]]);
  assert.equal(M.celulaCoberta(c, 1, 1), true); assert.equal(M.celulaCoberta(c, 5, 5), false, 'centro do buraco'); assert.equal(M.celulaCoberta(c, 8, 8), true);
});
test('dois polígonos disjuntos e polígonos sobrepostos (união, sem buracos falsos)', () => {
  const c = cob([[quadrado(1, 1, 3, 3)], [quadrado(6, 6, 8, 8)]]); assert.equal(M.celulaCoberta(c, 2, 2), true); assert.equal(M.celulaCoberta(c, 7, 7), true); assert.equal(M.celulaCoberta(c, 4, 4), false);
  const s = construirCobertura([{ poligonos: [[quadrado(1, 1, 6, 6)]] }, { poligonos: [[quadrado(3, 3, 8, 8)]] }], grade); assert.equal(M.celulaCoberta(s, 4, 4), true, 'sobreposição continua coberta');
});
test('sem máscara, fora dos limites ou linha vazia: não coberto', () => {
  assert.equal(M.celulaCoberta(null, 1, 1), false); assert.equal(M.celulaCoberta({ linIni: 0, linhas: [] }, 1, 1), false);
  const c = cob([[quadrado(3, 3, 5, 5)]]); assert.equal(M.celulaCoberta(c, -1, 3), false); assert.equal(M.celulaCoberta(c, 3, 99), false); assert.equal(M.celulaCoberta(c, 3, -5), false);
});
test('intervalos de cada linha são ordenados, sem sobreposição e dentro da grade', () => {
  const c = cob([[quadrado(0.5, 0.5, 9.5, 9.5), quadrado(3.5, 3.5, 6.5, 6.5)]]);
  for (const r of c.linhas) { assert.equal(r.length % 2, 0); for (let i = 0; i < r.length; i += 2) { assert.ok(r[i] <= r[i + 1] && r[i] >= 0 && r[i + 1] <= 9); if (i) assert.ok(r[i] > r[i - 1] + 1, 'sem adjacência: já deveriam ter sido unidos'); } }
});

// ---- dados reais gerados pelo pipeline
const ler = (n) => JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url), 'utf8'));
const meta = ler('meta'), grd = ler('grade'), qual = ler('qualidade'), g = meta.grade;
const pt = (lat, lng) => ({ col: Math.floor((lng - g.lon0) / g.passo), lin: Math.floor((lat - g.lat0) / g.passo) });
const dentro = (lat, lng) => { const { col, lin } = pt(lat, lng); return M.celulaCoberta(g.cobertura, col, lin); };
test('dados reais: centro de SP e Guarulhos cobertos; mar e interior fora da RMSP não, mesmo dentro do retângulo da grade', () => {
  assert.equal(dentro(-23.5505, -46.6333), true); assert.equal(dentro(-23.45, -46.5), true);
  for (const [lat, lng] of [[-24.0, -46.0], [-23.2, -45.9], [-23.15, -45.85]]) { const { col, lin } = pt(lat, lng); assert.ok(col >= 0 && col < g.nx && lin >= 0 && lin < g.ny, 'dentro do retângulo'); assert.equal(dentro(lat, lng), false, lat + ',' + lng); }
});
test('dados reais: quase toda célula com registro está dentro da máscara e o resto é contabilizado', () => {
  let fora = 0, total = new Set(); let regFora = 0;
  for (const gc of Object.values(grd)) for (let i = 0; i < gc.cell.length; i++) { const c = gc.cell[i]; total.add(c); if (!M.celulaCoberta(g.cobertura, c % g.nx, Math.floor(c / g.nx))) regFora += gc.n[i]; }
  for (const c of total) if (!M.celulaCoberta(g.cobertura, c % g.nx, Math.floor(c / g.nx))) fora++;
  assert.equal(qual.grade.celulasComRegistro, total.size); assert.equal(qual.grade.celulasComRegistroForaDaMascara, fora); assert.equal(qual.grade.registrosForaDaMascara, regFora);
  assert.ok(fora / total.size < 0.01, 'menos de 1% das células com registro fora da máscara: ' + fora + '/' + total.size);
});
