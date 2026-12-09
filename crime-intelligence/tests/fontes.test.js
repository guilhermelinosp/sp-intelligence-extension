// Leitores de localização dos portais, com trechos REAIS capturados em 2026-12-08 (QuintoAndar: 3 primeiros resultados da API;
// VivaReal: um anúncio real do fluxo RSC). As variações (aproximado, sem coordenada, fora da região) foram DERIVADAS do real à mão.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
globalThis.window = globalThis;
const F = require('../../imoveis/fontes.js');
const lerFx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

test('VivaReal/ZAP: lê id, coordenada, aproximado, link, título e preço; ignora sem coordenada, fora da região e repetidos', () => {
  const r = F.extrairGrupoZap(lerFx('vivareal-rsc.txt'), 'vivareal');
  assert.deepEqual(r.map((x) => x.id), ['2811266824', '2864811449'], 'sem coordenada, fora da RMSP e duplicata ficam de fora');
  const [a, b] = r;
  assert.equal(a.lat, -23.565731); assert.equal(a.lng, -46.466798); assert.equal(a.aprox, false);
  assert.equal(a.preco, 369000); assert.equal(a.negocio, 'SALE'); assert.match(a.url, /^https:\/\/www\.vivareal\.com\.br\/imovel\/.*-id-2811266824\/$/);
  assert.match(a.titulo, /^Apartamento para comprar com 42 m²/); assert.equal(a.portal, 'vivareal');
  assert.equal(b.aprox, true); assert.equal(b.lat, -23.565);
});

test('VivaReal/ZAP: texto sem anúncios devolve lista vazia', () => {
  assert.deepEqual(F.extrairGrupoZap('nada aqui', 'zap'), []);
  assert.deepEqual(F.extrairGrupoZap('', 'zap'), []);
});

test('QuintoAndar: id e coordenada da API; precisão não informada (aprox = null); link pelo id', () => {
  const r = F.extrairQuintoAndarCoordenadas(JSON.parse(lerFx('quintoandar-coordinates.json')));
  assert.deepEqual(F.extrairQuintoAndarCoordenadas({}), []); assert.deepEqual(F.extrairQuintoAndarCoordenadas(null), []);
  assert.equal(r.length, 3); assert.ok(r.every((x) => x.aprox === null && x.portal === 'quintoandar'));
  assert.equal(r[0].id, '895924203'); assert.equal(r[0].lat, -23.537239227443933); assert.equal(r[0].lng, -46.548218317329884);
  assert.equal(r[0].url, 'https://www.quintoandar.com.br/imovel/895924203');
});

test('QuintoAndar: rótulos da lista (rua/bairro/preço) vêm do estado da página, sem coordenada', () => {
  const nd = { props: { pageProps: { initialState: { houses: { 893691203: { address: { address: 'Rua Amadis', city: 'São Paulo' }, neighbourhood: 'Vila X', forSale: true, salePrice: 500000 } } } } } };
  assert.deepEqual(F.extrairQuintoAndarCasas(nd), { 893691203: { titulo: 'Rua Amadis, Vila X', preco: 500000, negocio: 'SALE' } });
  assert.deepEqual(F.extrairQuintoAndarCasas({}), {});
});

test('Loft: id e coordenada (texto) em qualquer profundidade; sem coordenada é descartado', () => {
  const r = F.extrairLoft(JSON.parse(lerFx('loft-search.json')));
  assert.deepEqual(r.map((x) => x.id), ['1twhi2p', 'y5gvanil']);
  assert.equal(r[0].lat, -23.5455204); assert.equal(r[0].lng, -46.6922994); assert.equal(r[0].negocio, 'SALE'); assert.equal(r[0].preco, 470000);
  assert.equal(r[1].negocio, 'RENTAL'); assert.equal(r[0].aprox, null); assert.equal(r[0].url, null);
});

test('coordenadas inválidas nunca viram localização (nem o centro do mapa)', () => {
  assert.equal(F.ponto('x', 'y'), null); assert.equal(F.ponto(null, null), null); assert.equal(F.ponto(0, 0), null);
  assert.equal(F.ponto(-22.9, -43.2), null, 'Rio de Janeiro fica fora da região');
  assert.deepEqual(F.ponto('-23.55', '-46.63'), { lat: -23.55, lng: -46.63 });
  assert.deepEqual(F.extrairLoft({ listing: { id: 'a', address: { lat: 'abc', lng: '1' } } }), []);
});
