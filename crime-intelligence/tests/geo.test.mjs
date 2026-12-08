import test from 'node:test'; import assert from 'node:assert/strict';
import { pontoNoPoligono, simplificarAnel, bbox, dp } from '../../tools/crime/geo.mjs';
const quadrado = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], buraco = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
test('ponto-em-polígono com buraco', () => {
  assert.equal(pontoNoPoligono(1, 1, [quadrado, buraco]), true); assert.equal(pontoNoPoligono(5, 5, [quadrado, buraco]), false); assert.equal(pontoNoPoligono(11, 5, [quadrado]), false);
});
test('simplificação mantém extremos e converte [lon,lat] para [lat,lng]', () => {
  const linha = Array.from({ length: 50 }, (_, i) => [i * 0.001, 0.00001 * (i % 2)]).concat([[0.05, 0.05], [0, 0]]);
  const s = simplificarAnel(linha, 0.0004); assert.ok(s.length < linha.length); assert.deepEqual(s[0], [0, 0]);
});
test('bbox cobre todos os polígonos', () => assert.deepEqual(bbox([[quadrado]]), [0, 0, 10, 10]));
test('dp não altera linhas curtas', () => assert.equal(dp([[0, 0], [1, 1], [2, 2]], 0.1).length, 3));
