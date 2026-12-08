// Integração: consistência dos dados GERADOS pelo pipeline a partir da fonte oficial (SSP-SP/IBGE/GeoSampa).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const ler = (n) => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const meta = ler('meta'), mun = ler('municipios'), dis = ler('distritos'), grade = ler('grade'), qual = ler('qualidade');
const NM = meta.janela.meses.length;
test('escopo é somente 2026 e a janela é coerente', () => {
  assert.ok(meta.janela.meses.every((m) => m.startsWith('2026-'))); assert.equal(meta.janela.inicio, '2026-01'); assert.equal(NM, +meta.janela.fim.slice(5));
});
test('toda série mensal tem exatamente um valor por mês e nenhum negativo', () => {
  for (const f of [...mun.features, ...dis.features]) for (const arr of Object.values(f.c)) { assert.equal(arr.length, NM); assert.ok(arr.every((n) => Number.isInteger(n) && n >= 0)); }
});
test('39 municípios da RMSP, com população 2026 e polígonos', () => {
  assert.equal(mun.features.length, 39);
  for (const f of mun.features) { assert.ok(f.pop && f.pop['2026'] > 0, f.nome); assert.ok(f.poligonos.length > 0, f.nome); }
});
test('96 distritos de São Paulo com área oficial', () => { assert.equal(dis.features.length, 96); assert.ok(dis.features.every((d) => d.areaKm2 > 0 && d.poligonos.length)); });
test('grade: colunas paralelas, células e meses válidos, e crimes sexuais NUNCA entram', () => {
  assert.ok(!('estupro' in grade) && !('estupro_vulneravel' in grade));
  const max = meta.grade.nx * meta.grade.ny;
  for (const [cat, g] of Object.entries(grade)) { assert.equal(g.cell.length, g.mes.length); assert.equal(g.cell.length, g.n.length); assert.ok(g.cell.every((c) => c >= 0 && c < max), cat); assert.ok(g.mes.every((m) => m >= 0 && m < NM), cat); assert.ok(g.n.every((n) => n > 0), cat); }
});
test('a grade nunca soma mais que o total municipal da categoria (só registros com coordenada)', () => {
  const tot = {}; for (const f of mun.features) for (const [c, a] of Object.entries(f.c)) tot[c] = (tot[c] || 0) + a.reduce((x, y) => x + y, 0);
  for (const [cat, g] of Object.entries(grade)) assert.ok(g.n.reduce((x, y) => x + y, 0) <= tot[cat], cat);
});
test('privacidade: nenhuma chave ou texto de dado pessoal nos arquivos gerados', () => {
  const proibidos = /logradouro|numero_logradouro|num_bo|nome_vitima|\bcpf\b|\brg\b|telefone|narrativa|latitude|longitude/i;
  for (const n of ['meta', 'municipios', 'distritos', 'grade', 'qualidade']) assert.ok(!proibidos.test(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8')), n);
});
test('metadados completos: fonte, URL, metodologia e limitações', () => {
  const ssp = meta.fontes.find((f) => f.id === 'ssp-sp'); assert.match(ssp.url, /^https:\/\/www\.ssp\.sp\.gov\.br\//); assert.ok(ssp.arquivos.every((a) => a.url.endsWith('.xlsx')));
  assert.ok(meta.metodologia.length >= 5 && meta.limitacoes.length >= 5); assert.ok(!Number.isNaN(Date.parse(meta.geradoEm)));
  assert.ok(meta.limitacoes.some((l) => /sexuais/i.test(l)) && meta.limitacoes.some((l) => /SINESP/.test(l)));
});
test('relatório de qualidade bate com os totais lidos', () => {
  const t = qual.totais; assert.ok(t.lidas > 0 && t.aceitas > 0); assert.equal(t.lidas, t.fora_rmsp + t.fora_escopo + t.duplicadas + t.sem_data_ocorrencia + t.fora_janela + t.aceitas);
});
