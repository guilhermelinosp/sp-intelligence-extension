// Validação de datas (serial do Excel) do pipeline: nunca devolve índice inválido.
import test from 'node:test'; import assert from 'node:assert/strict';
import { serialParaMes, SERIAL_MIN, SERIAL_MAX } from '../../tools/crime/datas.mjs';

test('datas válidas viram o índice de mês desde o ano-base', () => {
  assert.deepEqual(serialParaMes(45658, 2025), { ok: true, mes: 0 }, '2025-01-01');
  assert.deepEqual(serialParaMes('45689', 2025), { ok: true, mes: 1 }, '2025-02-01, texto numérico');
  assert.deepEqual(serialParaMes(46023, 2026), { ok: true, mes: 0 }, '2026-01-01');
  assert.equal(serialParaMes(46387, 2026).mes, 11, '2026-12-31');
  assert.equal(serialParaMes(45658, 2026).mes, -12, 'antes da janela: índice negativo (quem chama descarta e conta)');
});
test('serial fracionário (com hora) usa só o dia', () => {
  assert.deepEqual(serialParaMes(46023.999, 2026), { ok: true, mes: 0 }); assert.deepEqual(serialParaMes('46023.5', 2026), { ok: true, mes: 0 });
});
test('valores ausentes', () => { for (const v of [null, undefined, '', 'NULL']) assert.deepEqual(serialParaMes(v, 2026), { ok: false, motivo: 'ausente' }); });
test('valores não numéricos', () => { for (const v of ['abc', 'NaN', NaN, Infinity, -Infinity, {}, '12/03/2026']) assert.deepEqual(serialParaMes(v, 2026), { ok: false, motivo: 'nao_numerico' }, String(v)); });
test('fora do intervalo plausível (negativo, zero, acima do limite)', () => {
  for (const v of [-1, 0, 1, SERIAL_MIN - 1, SERIAL_MAX + 1, 60000.5 + 1e6, 9999999]) assert.deepEqual(serialParaMes(v, 2026), { ok: false, motivo: 'fora_do_intervalo' }, String(v));
});
test('regressão: serial acima de 60000 (antes dava índice undefined e corrompia a contagem) agora é calculado ou rejeitado', () => {
  const r = serialParaMes(60001, 2026); assert.equal(r.ok, true); assert.ok(Number.isInteger(r.mes) && r.mes > 12, 'ano 2064, fora da janela mas índice válido');
  assert.equal(serialParaMes(SERIAL_MAX + 5, 2026).ok, false);
});
