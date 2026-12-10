// Topologia das FCUs: o validador (casos sintéticos conhecidos) e os dados reais (original e simplificado) sem auto-interseção nem sobreposição.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const raiz = path.join(__dirname, '..', '..');
const topo = () => import(pathToFileURL(path.join(raiz, 'tools/favelas/topologia.mjs')));
const geo = () => import(pathToFileURL(path.join(raiz, 'tools/favelas/geo.mjs')));
const original = JSON.parse(fs.readFileSync(path.join(raiz, 'favelas/data/fcu-original.geojson'), 'utf8'));
const win = {}; new Function('window', fs.readFileSync(path.join(raiz, 'favelas/data/fcu.js'), 'utf8'))(win);
const simples = win.__FCU__.geojson;
const q = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const feicoes = (arq) => arq.features.map((f) => ({ id: f.properties.id, coords: f.geometry.coordinates }));

test('validador: detecta gravata (auto-interseção), aceita quadrado e polígono com furo', async () => {
  const t = await topo();
  assert.equal(t.temAutoIntersecao([[[0, 0], [10, 10], [10, 0], [0, 10], [0, 0]]]), true);
  assert.equal(t.temAutoIntersecao([q(0, 0, 10)]), false);
  assert.equal(t.temAutoIntersecao([q(0, 0, 10), q(3, 3, 4).reverse()]), false, 'furo interno é válido');
  assert.equal(t.temAutoIntersecao([q(0, 0, 10), [[8, 8], [14, 8], [14, 14], [8, 14], [8, 8]]]), true, 'furo que atravessa o exterior é inválido');
});

test('validador: sobreposição por cruzamento e por contenção; vizinhas com borda comum e que só se tocam NÃO contam', async () => {
  const t = await topo();
  const A = [[q(0, 0, 10)]], par = (a, b) => t.sobreposicoes([{ id: 'a', coords: a }, { id: 'b', coords: b }]).length;
  assert.equal(par(A, [[q(5, 5, 10)]]), 1, 'bordas se cruzam');
  assert.equal(par(A, [[q(2, 2, 3)]]), 1, 'um dentro do outro');
  assert.equal(par(A, [[q(10, 0, 10)]]), 0, 'borda comum');
  assert.equal(par(A, [[q(10, 10, 5)]]), 0, 'só um vértice em comum');
  assert.equal(par(A, [[q(30, 30, 5)]]), 0, 'distantes');
});

test('dados reais: o original do IBGE e a versão simplificada não têm auto-interseções nem sobreposições, e batem com o metadado', async () => {
  const t = await topo();
  for (const [nome, arq] of [['original', original], ['simplificada', simples]]) {
    const auto = arq.features.filter((f) => f.geometry.coordinates.some(t.temAutoIntersecao)).map((f) => f.properties.id);
    const par = t.sobreposicoes(feicoes(arq));
    assert.deepEqual(auto, original.metadata.topologia[nome].autoIntersecoes, nome + ': auto-interseções');
    assert.deepEqual(par, original.metadata.topologia[nome].sobreposicoes, nome + ': sobreposições');
    assert.equal(auto.length + par.length, 0, nome + ' deveria estar limpa');
  }
});

test('simplificação com vértices protegidos: o vértice protegido sobrevive e os extremos se mantêm', async () => {
  const g = await geo(); const ruido = []; for (let i = 0; i <= 20; i++) ruido.push([i, i % 2 ? 0.00001 : 0]); const anel = ruido.concat([[20, 5], [0, 5], [0, 0]]);
  const sem = g.simplificarProtegido(anel, 0.001, () => false), com = g.simplificarProtegido(anel, 0.001, (v) => v[0] === 7 && v[1] > 0);
  assert.ok(!sem.some((v) => v[0] === 7), 'sem proteção o ruído some'); assert.ok(com.some((v) => v[0] === 7), 'com proteção o vértice fica');
  assert.deepEqual(com[0], anel[0]); assert.deepEqual(com[com.length - 1], anel[anel.length - 1]);
});
