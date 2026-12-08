// Demarcação com stubs mínimos do Google Maps (a renderização real não roda em Node).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
function preparar() {
  globalThis.window = globalThis; globalThis.TrilhosCrime = {};
  const poligonos = [], marcadores = [];
  globalThis.google = { maps: { SymbolPath: { CIRCLE: 0 }, Polygon: function (o) { poligonos.push(o); this.setMap = () => {}; }, Marker: function (o) { marcadores.push(o); this.setMap = () => {}; }, event: { removeListener() {} } } };
  delete require.cache[require.resolve('../visualization/choropleth.js')]; delete require.cache[require.resolve('../visualization/demarcacao.js')];
  require('../visualization/choropleth.js'); require('../visualization/demarcacao.js');
  return { poligonos, marcadores, T: globalThis.TrilhosCrime };
}
const municipios = JSON.parse(fs.readFileSync(require.resolve('../data/municipios.json'), 'utf8')).features;
test('demarca todos os municípios, sem preencher e sem capturar cliques', () => {
  const { poligonos, marcadores, T } = preparar();
  T.criarDemarcacao({ getZoom: () => 12, addListener: () => ({}) }).mostrar(municipios, 'municipios');
  assert.equal(marcadores.length, 39);
  assert.ok(poligonos.length >= 39); assert.ok(poligonos.every((p) => p.fillOpacity === 0 && p.clickable === false));
});
test('rótulo de São Paulo cai dentro do município (caixa envolvente)', () => {
  const { marcadores, T } = preparar();
  T.criarDemarcacao({ getZoom: () => 12, addListener: () => ({}) }).mostrar(municipios, 'municipios');
  const sp = municipios.find((m) => m.cd === '3550308'); const pts = sp.poligonos.flatMap((p) => p[0]);
  const lat = pts.map((p) => p[0]), lng = pts.map((p) => p[1]); const r = marcadores.find((m) => m.label.text === 'São Paulo').position;
  assert.ok(r.lat > Math.min(...lat) && r.lat < Math.max(...lat) && r.lng > Math.min(...lng) && r.lng < Math.max(...lng));
});
test('buracos dos polígonos ganham enrolamento oposto ao anel externo', () => {
  const { T } = preparar();
  const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][1] - r[i][1]) * (r[j][0] + r[i][0]); return s; };
  const ext = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]], bur = [[4, 4], [4, 6], [6, 6], [6, 4], [4, 4]];
  const a = T.orientarAnel(ext, true), b = T.orientarAnel(bur, false);
  assert.ok(area(a) > 0 && area(b) < 0);
});
