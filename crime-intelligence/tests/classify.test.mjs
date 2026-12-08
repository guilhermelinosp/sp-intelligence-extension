import test from 'node:test'; import assert from 'node:assert/strict';
import { classificar, FOLHAS, GRUPOS, SEM_COORDENADA } from '../../tools/crime/classify.mjs';
test('naturezas da SSP-SP viram categorias internas (com e sem acento)', () => {
  assert.equal(classificar('ROUBO - OUTROS', 'Roubo (art. 157)'), 'roubo_outros');
  assert.equal(classificar('ROUBO DE VEÍCULO'), 'roubo_veiculo'); assert.equal(classificar('roubo de veiculo'), 'roubo_veiculo');
  assert.equal(classificar('FURTO DE VEÍCULO'), 'furto_veiculo'); assert.equal(classificar('FURTO - OUTROS'), 'furto_outros');
  assert.equal(classificar('HOMICÍDIO DOLOSO'), 'homicidio_doloso'); assert.equal(classificar('HOMICÍDIO CULPOSO POR ACIDENTE DE TRÂNSITO'), 'homicidio_culposo');
  assert.equal(classificar('LATROCÍNIO'), 'latrocinio'); assert.equal(classificar('LESÃO CORPORAL DOLOSA'), 'lesao_dolosa');
  assert.equal(classificar('ESTUPRO DE VULNERÁVEL'), 'estupro_vulneravel'); assert.equal(classificar('TENTATIVA DE HOMICÍDIO'), 'tentativa_homicidio');
});
test('natureza desconhecida ou fora do escopo não é classificada', () => {
  assert.equal(classificar('TRÁFICO DE ENTORPECENTES', 'tráfico drogas'), null); assert.equal(classificar(undefined, undefined), null); assert.equal(classificar('LESÃO CORPORAL CULPOSA POR ACIDENTE DE TRÂNSITO'), null);
});
test('morte suspeita vem da rubrica', () => assert.equal(classificar('OUTRA', 'Morte suspeita'), 'morte_suspeita'));
test('categorias derivadas de local NÃO existem (vocabulário inconsistente entre anos)', () => {
  assert.ok(!FOLHAS.some(([id]) => /residencia|comercio/.test(id)));
});
test('todo grupo aponta para folhas existentes e crimes sexuais não têm coordenada', () => {
  const ids = new Set(FOLHAS.map(([id]) => id));
  for (const [, , folhas] of GRUPOS) for (const f of folhas) assert.ok(ids.has(f), f);
  assert.ok(SEM_COORDENADA.has('estupro') && SEM_COORDENADA.has('estupro_vulneravel'));
});
