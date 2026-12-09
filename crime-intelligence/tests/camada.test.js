// Integração em Node: camada de crime (dados, domínio, células, controlador) sobre DOM e Google Maps SIMULADOS.
// Não valida o desenho nos pixels do navegador. A camada não tem painel, legenda nem clique (decisão do usuário).
const test = require('node:test'), assert = require('node:assert/strict');
const { esperar, com } = require('./ambiente.js');

const celulas = (a) => [...a.ativos].filter((o) => o.dados && o.dados.celulas);

test('a camada inicia sozinha, sem nenhum painel, sem contornos de bairro e sem ouvintes de clique', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  assert.equal(a.qtdPaineis(), 0, 'nenhum painel de crime');
  assert.equal(celulas(a).length, 1, 'overlay de células ativo');
  assert.equal(a.poligonos.length, 0); assert.equal(a.marcadores.length, 0);
  assert.equal(a.ouvintesVivos(), 0, 'sem listeners no mapa');
}));

test('a camada usa todas as categorias com coordenada e a janela dos 3 últimos meses', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  const meta = window.__CRIME_BASE__.meta, M = a.T.metrics, grade = window.__CRIME_BASE__.grade;
  const J = M.janela(meta.janela.meses.length, 3), todas = meta.categorias.folhas.filter((f) => !f.semCoordenada && f.total > 0).map((f) => f.id);
  const esperado = M.agregarGrade(grade, todas, J.ini, J.fim).porCelula.size;
  assert.equal(celulas(a)[0].dados.bruto.length, esperado, 'registros por célula'); assert.ok(celulas(a)[0].dados.celulas.length > esperado, 'a densidade suavizada se espalha pelas vizinhas');
  const so = M.agregarGrade(grade, ['roubo_outros'], J.ini, J.fim).porCelula.size; assert.ok(esperado > so, 'mais células que só roubos');
}));

test('consulta de célula (quadras.consultar): com registro, sem registro (coberta), fora da cobertura dentro do retângulo e fora do retângulo', com({ auto: true }, async (a) => {
  const M = a.T.metrics, meta = window.__CRIME_BASE__.meta, g = meta.grade;
  const J = M.janela(meta.janela.meses.length, 3), todas = meta.categorias.folhas.filter((f) => !f.semCoordenada && f.total > 0).map((f) => f.id);
  const agg = M.agregarGrade(window.__CRIME_BASE__.grade, todas, J.ini, J.fim);
  const q = a.T.criarQuadras(a.criarMapa()); const suave = M.suavizar(agg.porCelula, g.nx); q.mostrar({ grade: g, bruto: [...agg.porCelula].map(([cell, n]) => ({ cell, n })), celulas: [...suave].map(([cell, n]) => ({ cell, n })), cortes: M.cortesDensidade(suave) });
  const r1 = q.consultar(-23.5505, -46.6333); assert.equal(r1.cobertura, 'com_registro'); assert.ok(r1.n > 0 && r1.classe >= 0 && r1.classe <= 5);
  assert.equal(q.consultar(-24.0, -46.0).cobertura, 'fora', 'mar: dentro do retângulo da grade, fora da RMSP');
  assert.equal(q.consultar(-23.2, -45.9).cobertura, 'fora', 'interior fora da RMSP');
  assert.equal(q.consultar(10, 10).cobertura, 'fora', 'fora do retângulo');
  let achou = false;
  for (let d = 0; d < 400 && !achou; d++) { const lat = -23.55 + d * 0.0013, lng = -46.63; if (q.consultar(lat, lng).cobertura === 'sem_registro') achou = true; }
  assert.ok(achou, 'existe célula coberta e sem registro');
}));
