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

test('peso de dano: pena mínima do CP relativa ao furto simples; categorias sem tipo penal único ou sem coordenada ficam sem peso', () => {
  const P = M.PESO_DANO;
  assert.equal(P.furto_outros, 1); assert.equal(P.roubo_outros, 4); assert.equal(P.latrocinio, 20); assert.equal(P.homicidio_doloso, 6);
  assert.equal(P.homicidio_culposo, 1); assert.equal(P.tentativa_homicidio, 2); assert.equal(P.lesao_seguida_morte, 4); assert.ok(Math.abs(P.lesao_dolosa - 90 / 365) < 1e-9);
  for (const f of ['estupro', 'estupro_vulneravel', 'morte_suspeita', 'morte_intervencao_policial']) assert.equal(P[f], undefined, f + ' sem peso');
  assert.ok(P.roubo_veiculo > P.furto_veiculo && P.latrocinio > P.roubo_outros && P.roubo_outros > P.lesao_dolosa, 'ordem de gravidade');
  const meta = require('../data/meta.json');
  for (const f of meta.categorias.folhas) if (!f.semCoordenada && f.total > 0 && !P[f.id]) assert.ok(['morte_suspeita', 'morte_intervencao_policial'].includes(f.id), 'categoria com coordenada sem peso: ' + f.id);
});
test('agregarGrade ponderada: cada registro vale o peso da folha; folha sem peso é ignorada; sem pesos tudo vale 1', () => {
  const grade = { roubo_outros: { cell: [5, 5, 6], mes: [0, 1, 0], n: [2, 1, 1] }, furto_outros: { cell: [5], mes: [0], n: [10] }, estupro: { cell: [5], mes: [0], n: [99] } };
  const pesos = { roubo_outros: 4, furto_outros: 1 };
  const a = M.agregarGrade(grade, ['roubo_outros', 'furto_outros', 'estupro'], 0, 1, null, pesos);
  assert.equal(a.porCelula.get(5), 3 * 4 + 10); assert.equal(a.porCelula.get(6), 4); assert.equal(a.total, 26); assert.equal(a.porCelula.has(7), false);
  const s = M.agregarGrade(grade, ['roubo_outros', 'furto_outros', 'estupro'], 0, 1); assert.equal(s.porCelula.get(5), 3 + 10 + 99, 'sem pesos: tudo vale 1');
});
test('classes em escala log: cortes em progressão geométrica entre a mediana e o máximo, bordas e sem dado', () => {
  const { classeDensidade, cortesDensidade, INDICE } = M;
  assert.equal(INDICE.faixas, 5); assert.equal(INDICE.cores.length, 6); assert.equal(INDICE.rotulos.length, 6);
  assert.equal(INDICE.cores[0], null, 'classe 0 = sem cor'); assert.ok(INDICE.cores.slice(1).every((c) => /^#[0-9a-f]{6}$/.test(c)), '5 cores: amarelo claro, amarelo, laranja, vermelho, vinho');
  const suave = new Map(Array.from({ length: 100 }, (_, i) => [i, 2 * (i + 1)])); // 2..200: mediana (p50) = 102, máximo 200
  const c = cortesDensidade(suave); assert.equal(c.length, 5); assert.equal(c[0], 102);
  const r = c[1] / c[0]; for (let k = 1; k < 5; k++) assert.ok(Math.abs(c[k] / c[k - 1] - r) < 1e-9, 'razão constante entre cortes');
  assert.ok(Math.abs(c[4] * r - 200) < 1e-6, 'a faixa mais alta termina no máximo');
  assert.equal(classeDensidade(101.9, c), 0); assert.equal(classeDensidade(c[0], c), 1, 'o corte entra na classe de cima');
  assert.equal(classeDensidade(c[2], c), 3); assert.equal(classeDensidade(c[4], c), 5); assert.equal(classeDensidade(200, c), 5); assert.equal(classeDensidade(1e9, c), 5);
  for (const v of [null, undefined, NaN, Infinity]) assert.equal(classeDensidade(v, c), -1, 'sem dado para ' + v);
  assert.equal(classeDensidade(5, []), -1); assert.equal(classeDensidade(5, null), -1);
  assert.deepEqual(cortesDensidade(new Map()), []); const igual = cortesDensidade(new Map([[1, 7], [2, 7]])); assert.deepEqual(igual, [7, 7, 7, 7, 7], 'sem amplitude: cortes no piso');
  assert.deepEqual(cortesDensidade(new Map([[1, 0], [2, 0]])), [0, 0, 0, 0, 0]);
});
test('o centro denso não satura: um bloco 100x mais denso que o resto se espalha por várias classes, não só pela última', () => {
  const nx = 400, c = (col, lin) => lin * nx + col, bruto = new Map();
  for (let i = 0; i < 3000; i++) bruto.set(c(200 + (i % 60) * 2, 20 + Math.floor(i / 60) * 2), 2); // periferia esparsa
  for (let lin = 100; lin < 140; lin++) for (let col = 100; col < 140; col++) bruto.set(c(col, lin), Math.round(Math.pow(1.1, col - 100))); // núcleo com gradiente interno geométrico (1 a ~45), como a densidade real
  const suave = M.suavizar(bruto, nx), cortes = M.cortesDensidade(suave), cont = [0, 0, 0, 0, 0, 0];
  for (let lin = 100; lin < 140; lin++) for (let col = 100; col < 140; col++) cont[M.classeDensidade(suave.get(c(col, lin)), cortes)]++;
  assert.ok(cont.filter((x) => x > 0).length >= 4, 'o núcleo ocupa 4 ou mais classes: ' + cont);
  assert.ok(cont[5] < 1600 * 0.4, 'menos de 40% do núcleo na classe mais alta: ' + cont);
});
test('suavizar: espalha nos vizinhos, conserva a massa, limita picos e respeita as bordas', () => {
  const nx = 100, c = (col, lin) => lin * nx + col;
  const um = M.suavizar(new Map([[c(50, 50), 1]]), nx);
  assert.equal(um.size, 49, 'raio 3 = janela 7x7'); assert.ok(um.get(c(50, 50)) > um.get(c(51, 50)) && um.get(c(51, 50)) > um.get(c(53, 53)), 'cai com a distância');
  assert.equal(um.get(c(49, 50)), um.get(c(51, 50)), 'simétrico');
  // um endereço com milhares de boletins não vira região: é limitado ao percentil 99 das células com registro
  const bruto = new Map(Array.from({ length: 200 }, (_, i) => [c(i % 100, Math.floor(i / 100) + 10), 1])); bruto.set(c(50, 50), 5000);
  const sem = M.suavizar(new Map([[c(50, 50), 5000]]), nx), com = M.suavizar(bruto, nx, { teto: 0.99 });
  assert.equal(M.suavizar(bruto, nx).get(c(50, 50)), M.suavizar(bruto, nx, { teto: 0.999 }).get(c(50, 50)), 'o teto padrão é o percentil 99,9');
  assert.ok(com.get(c(50, 50)) < sem.get(c(50, 50)) / 100, 'pico limitado');
  // borda: não cria célula fora da grade (coluna negativa vazaria para a linha anterior)
  const borda = M.suavizar(new Map([[c(0, 5), 1]]), nx); assert.ok([...borda.keys()].every((k) => k % nx <= 3), 'sem vazar pela coluna 0'); 
  assert.equal(M.suavizar(new Map(), nx).size, 0);
});
test('uma célula isolada com 1 registro fica abaixo da mediana, sem cor; núcleo denso vira classe alta', () => {
  const nx = 200, c = (col, lin) => lin * nx + col, bruto = new Map();
  for (let i = 0; i < 400; i++) bruto.set(c(10 + (i % 20), 10 + Math.floor(i / 20)), 8); // bloco denso 20x20
  for (let i = 0; i < 60; i++) bruto.set(c(100 + i * 2, 150), 1); // registros isolados espalhados
  const suave = M.suavizar(bruto, nx), cortes = M.cortesDensidade(suave);
  assert.equal(M.classeDensidade(suave.get(c(100, 150)), cortes), 0, 'isolado: sem cor');
  assert.ok(M.classeDensidade(suave.get(c(20, 20)), cortes) >= 4, 'núcleo denso: alto');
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
