// Dados de transporte: estações e linhas coerentes entre si (stations.js / lines.js são scripts de página: window.__...__).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..', '..');
const ler = (f, k) => { const w = {}; new Function('window', fs.readFileSync(path.join(raiz, f), 'utf8'))(w); return w[k]; };
const estacoes = ler('stations.js', '__ESTACOES_SP__'), linhas = ler('lines.js', '__LINHAS_SP__');

test('toda estação está na região de São Paulo e cita linhas que existem (ou a Linha 6, ainda sem traçado)', () => {
  const conhecidas = new Set([...linhas.map((l) => l.l), '6']);
  for (const e of estacoes) {
    assert.ok(e.la < -23.1 && e.la > -24.1 && e.lo < -45.8 && e.lo > -47.1, `${e.n}: fora da grade`);
    for (const l of e.l.split(',').map((x) => x.trim())) assert.ok(conhecidas.has(l), `${e.n}: linha ${l} desconhecida`);
  }
});
test('Linha 13-Jade: 3 estações (Engenheiro Goulart compartilhada com a 12) e traçado presente', () => {
  const daJade = estacoes.filter((e) => e.l.split(',').map((x) => x.trim()).includes('13')).map((e) => e.n).sort();
  assert.deepEqual(daJade, ['Aeroporto-Guarulhos', 'Engenheiro Goulart', 'Guarulhos-Cecap']);
  assert.equal(estacoes.find((e) => e.n === 'Engenheiro Goulart').l, '12, 13');
  const jade = linhas.find((l) => l.l === '13'); assert.ok(jade && jade.p.length >= 1 && jade.n === 'Jade');
  for (const n of ['Guarulhos-Cecap', 'Aeroporto-Guarulhos']) { const e = estacoes.find((x) => x.n === n); assert.equal(e.m, 'T'); assert.equal(e.c, jade.c, 'cor da linha Jade'); }
});
test('sem estações duplicadas por nome+linha', () => {
  const vistos = new Set();
  for (const e of estacoes) { const k = e.n + '|' + e.l; assert.ok(!vistos.has(k), 'duplicada ' + k); vistos.add(k); }
});
