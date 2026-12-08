// Testes do domínio. Fixtures SINTÉTICAS (não são registros oficiais).
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../domain/metrics.js');

const metaSint = { categorias: { grupos: [{ id: 'roubos', folhas: ['roubo_outros', 'roubo_carga'] }, { id: 'furtos', folhas: ['furto_outros'] }], folhas: [{ id: 'roubo_outros' }, { id: 'roubo_carga' }, { id: 'furto_outros' }, { id: 'morte_suspeita' }] }, grade: { passo: 0.005, lat0: -24.05, lon0: -47.1, nx: 260, ny: 190 } };

test('janela usa o último mês e limita ao histórico disponível', () => {
  assert.deepEqual(M.janela(10, 3), { ini: 7, fim: 9, meses: 3, completo: true });
  const j = M.janela(10, 36); assert.equal(j.ini, 0); assert.equal(j.completo, false); assert.equal(j.meses, 10);
});
test('janela anterior tem a mesma duração e é nula sem histórico', () => {
  assert.deepEqual(M.janelaAnterior(10, 3), { ini: 4, fim: 6, meses: 3, completo: true });
  assert.equal(M.janelaAnterior(10, 6), null);
  assert.equal(M.janelaAnterior(10, 12), null);
});
test('soma por faixa ignora ausentes', () => {
  assert.equal(M.somaFaixa([1, 2, 3, 4], 1, 2), 5); assert.equal(M.somaFaixa(undefined, 0, 3), 0); assert.equal(M.somaFaixa([1, 2], 0, 5), 3);
});
test('variação percentual: base zero ou ausente não gera número', () => {
  assert.equal(M.variacaoPercentual(110, 100), 10); assert.equal(M.variacaoPercentual(50, 100), -50);
  assert.equal(M.variacaoPercentual(5, 0), null); assert.equal(M.variacaoPercentual(5, null), null);
});
test('taxa por 100 mil exige denominador válido', () => {
  assert.equal(M.taxaPor100mil(500, 1000000), 50); assert.equal(M.taxaPor100mil(5, 0), null); assert.equal(M.taxaPor100mil(5, undefined), null);
});
test('população do período usa o ano final e é nula quando não há população oficial', () => {
  const pop = { 2026: 1000, 2025: 900 };
  assert.deepEqual(M.populacaoDoPeriodo(pop, 2026, 9), { valor: 1000, ano: '2026' });
  assert.equal(M.populacaoDoPeriodo(pop, 2026, 12), null); // dezembro/2026 + 1 mês => 2027, sem população
  assert.equal(M.populacaoDoPeriodo(null, 2026, 3), null);
});
test('folhasDe expande grupos, aceita folhas avulsas e ignora desconhecidos', () => {
  assert.deepEqual([...M.folhasDe(metaSint, ['roubos'])].sort(), ['roubo_carga', 'roubo_outros']);
  assert.deepEqual([...M.folhasDe(metaSint, ['morte_suspeita', 'xyz'])], ['morte_suspeita']);
});
test('agregação da grade respeita categoria, período e filtro espacial', () => {
  const grade = { roubo_outros: { cell: [10, 10, 20], mes: [0, 5, 5], n: [3, 4, 7] }, furto_outros: { cell: [10], mes: [5], n: [100] } };
  const a = M.agregarGrade(grade, ['roubo_outros'], 4, 9);
  assert.equal(a.total, 11); assert.equal(a.porCelula.get(10), 4); assert.equal(a.porCelula.get(20), 7); assert.equal(a.porFolha.roubo_outros, 11);
  const f = M.agregarGrade(grade, ['roubo_outros'], 0, 9, (c) => c === 20); assert.equal(f.total, 7);
  assert.equal(M.agregarGrade(grade, ['roubo_carga'], 0, 9).total, 0); // categoria sem grade
});
test('geometria da célula: índice -> centro e limites', () => {
  const g = M.celulaGeo(metaSint.grade, 2 * 260 + 3); // linha 2, coluna 3
  assert.ok(Math.abs(g.sul - (-24.05 + 2 * 0.005)) < 1e-9); assert.ok(Math.abs(g.oeste - (-47.1 + 3 * 0.005)) < 1e-9);
  assert.ok(Math.abs(g.lat - (g.sul + 0.0025)) < 1e-9);
});
test('quantis e classes', () => {
  const cortes = M.quebras([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5); assert.deepEqual(cortes, [3, 5, 7, 9]);
  assert.equal(M.classeDe(1, cortes), 0); assert.equal(M.classeDe(9, cortes), 4); assert.deepEqual(M.quebras([5, 5, 5], 5), [5]); assert.deepEqual(M.quebras([], 5), []); assert.deepEqual(M.quebras([null, NaN, 4], 3), [4]);
  assert.equal(M.percentil([], 0.95), 0); assert.equal(M.percentil([1, 2, 3, 4, 100], 0.8), 100);
});
test('total por feição soma só as folhas pedidas', () => {
  const f = { c: { roubo_outros: [1, 2, 3], furto_outros: [10, 10, 10] } };
  assert.equal(M.totalFeicao(f, ['roubo_outros'], 0, 2), 6); assert.equal(M.totalFeicao(f, ['roubo_outros', 'furto_outros', 'x'], 1, 2), 25);
});

test('índice por média: limites das classes, zero é diferente de ausência', () => {
  const { classeIndice, INDICE } = M;
  assert.deepEqual(INDICE.limites, [0.5, 1, 2, 4]); assert.equal(INDICE.cores.length, 5); assert.equal(INDICE.rotulos.length, 5);
  assert.equal(classeIndice(0, 2), 0, 'zero registros com média válida é classe 0, não "sem dado"');
  assert.equal(classeIndice(0.99, 2), 0); assert.equal(classeIndice(1, 2), 1, '0,5× entra na classe 1'); assert.equal(classeIndice(2, 2), 2, '1× entra na classe 2');
  assert.equal(classeIndice(4, 2), 3); assert.equal(classeIndice(8, 2), 4, '4× ou mais');
  for (const [v, m] of [[null, 2], [undefined, 2], [NaN, 2], [3, 0], [3, null], [3, -1], [Infinity, 2], [3, NaN]]) assert.equal(classeIndice(v, m), -1, `sem dado para ${v}/${m}`);
});
test('média das células conta só as que tiveram registro', () => {
  assert.equal(M.mediaCelulas(new Map([[1, 2], [2, 4], [3, 0]])), 3);
  assert.equal(M.mediaCelulas(new Map()), 0);
});
test('agruparGrade soma células vizinhas preservando o total e alinhando à origem', () => {
  const gm = { nx: 10, ny: 10, passo: 0.001, lat0: -24, lon0: -47 };
  const cel = (col, lin) => lin * 10 + col;
  const grade = { roubo: { cell: [cel(0, 0), cel(4, 4), cel(5, 0), cel(7, 6), cel(9, 9)], mes: [0, 0, 0, 1, 1], n: [1, 2, 4, 8, 16] } };
  const { grade: g, meta } = M.agruparGrade(grade, gm, 5);
  assert.equal(meta.nx, 2); assert.equal(meta.ny, 2); assert.ok(Math.abs(meta.passo - 0.005) < 1e-12); assert.equal(meta.lat0, -24);
  const mapa = Object.fromEntries(g.roubo.cell.map((c, i) => [`${c}:${g.roubo.mes[i]}`, g.roubo.n[i]]));
  assert.deepEqual(mapa, { '0:0': 3, '1:0': 4, '3:1': 24 }, 'células (0,0)+(4,4) => 0; (5,0) => 1; (7,6)+(9,9) => 3');
  assert.equal(g.roubo.n.reduce((a, b) => a + b, 0), 31, 'total preservado');
});
