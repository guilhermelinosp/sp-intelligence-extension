// Núcleo imóvel -> estação (puro) com os dados reais de estações e linhas.
const test = require('node:test'), assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../../stations.js'); require('../../lines.js');
const P = require('../../imoveis/proximidade.js');
const grupos = P.agruparEstacoes(window.__ESTACOES_SP__, window.__LINHAS_SP__);

test('distância em linha reta confere com cálculo independente', () => {
  // 0,01° de latitude no raio médio da Terra (6371008,8 m) = 1111,95 m (cálculo à parte: R·Δφ).
  const d = P.distanciaM({ la: -23.5, lo: -46.6 }, { la: -23.51, lo: -46.6 });
  assert.ok(Math.abs(d - 1111.95) < 0.5, String(d));
  assert.equal(P.distanciaM({ la: -23.5, lo: -46.6 }, { la: -23.5, lo: -46.6 }), 0);
  // simetria
  const a = { la: -23.55, lo: -46.63 }, b = { la: -23.6, lo: -46.7 };
  assert.equal(P.distanciaM(a, b), P.distanciaM(b, a));
});

test('faixas: limites inclusivos no teto e ordem fixa', () => {
  assert.equal(P.faixa(0).id, 'f500'); assert.equal(P.faixa(500).id, 'f500'); assert.equal(P.faixa(500.1).id, 'f800');
  assert.equal(P.faixa(800).id, 'f800'); assert.equal(P.faixa(1200).id, 'f1200'); assert.equal(P.faixa(1200.1).id, 'fmais'); assert.equal(P.faixa(99999).id, 'fmais');
  assert.equal(P.FAIXA_REFERENCIA_M, 800);
});

test('agrupamento: estação de conexão aparece uma vez com todas as linhas e tipos', () => {
  const luz = grupos.filter((g) => g.nome === 'Luz'); assert.equal(luz.length, 1);
  assert.deepEqual(luz[0].linhas.map((l) => l.num).sort(), ['1', '10', '11', '4']);
  assert.deepEqual(luz[0].tipos.sort(), ['Metrô', 'Trem']);
  assert.ok(grupos.length < window.__ESTACOES_SP__.length);
  // nomes com grafia diferente (hífen/espaço) da mesma estação são unidos
  assert.equal(P.chaveNome('Palmeiras - Barra Funda'), P.chaveNome('Palmeiras-Barra Funda'));
  assert.equal(grupos.filter((g) => P.chaveNome(g.nome) === 'palmeiras-barra funda').length, 1);
});

test('tipos: linhas 15 e 17 são monotrilho; linha 5 é metrô; linha 9 é trem', () => {
  const tipo = (num) => { for (const g of grupos) { const l = g.linhas.find((x) => x.num === num); if (l) return l.tipo; } };
  assert.equal(tipo('15'), 'Monotrilho'); assert.equal(tipo('17'), 'Monotrilho'); assert.equal(tipo('5'), 'Metrô'); assert.equal(tipo('9'), 'Trem');
  assert.equal(P.rotuloLinha({ num: '5', nome: 'Lilás' }), 'Linha 5-Lilás');
});

test('linha 6 (estações nos dados, sem geometria) recebe o nome Laranja', () => {
  const g6 = grupos.find((g) => g.linhas.some((l) => l.num === '6')); assert.ok(g6);
  assert.equal(P.rotuloLinha(g6.linhas.find((l) => l.num === '6')), 'Linha 6-Laranja');
});

test('estações mais próximas: ordenadas, distintas e com a distância da coordenada usada', () => {
  const luz = grupos.find((g) => g.nome === 'Luz');
  const r = P.maisProximas({ lat: luz.membros[0].la, lng: luz.membros[0].lo }, grupos, 3);
  assert.equal(r.length, 3); assert.equal(r[0].estacao.nome, 'Luz'); assert.ok(r[0].distanciaM < 1);
  assert.equal(new Set(r.map((x) => x.estacao.nome)).size, 3);
  assert.ok(r[0].distanciaM <= r[1].distanciaM && r[1].distanciaM <= r[2].distanciaM);
  // a distância reportada é exatamente a da coordenada da estação (recalculo independente)
  const pt = { lat: -23.5345, lng: -46.6355 }; const r2 = P.maisProximas(pt, grupos, 3);
  for (const x of r2) { const dm = Math.min(...x.estacao.membros.map((m) => P.distanciaM({ la: pt.lat, lo: pt.lng }, m))); assert.equal(x.distanciaM, dm); }
  assert.equal(r2[0].faixa.id, P.faixa(r2[0].distanciaM).id);
});

test('entrada inválida não produz resultado inventado', () => {
  assert.deepEqual(P.maisProximas({ lat: NaN, lng: -46.6 }, grupos), []);
  assert.deepEqual(P.maisProximas({ lat: undefined, lng: undefined }, grupos), []);
  assert.deepEqual(P.maisProximas({ lat: -23.5, lng: -46.6 }, []), []);
});

test('formato da distância: arredonda a 10 m e usa km acima de 1 km; nunca fala em tempo', () => {
  assert.equal(P.fmtDist(423), '420 m'); assert.equal(P.fmtDist(1234), '1,2 km'); assert.equal(P.fmtDist(0), '0 m');
  assert.ok(!Object.keys(P).some((k) => /tempo|minuto|caminh/i.test(k)));
});
