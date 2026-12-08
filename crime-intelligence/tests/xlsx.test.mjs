// Fixture SINTÉTICA: planilha mínima criada em tempo de teste (não contém dados oficiais).
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { carregarStrings, lerLinhas } from '../../tools/crime/xlsx.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-sint-'));
fs.mkdirSync(path.join(dir, 'xl/worksheets'), { recursive: true });
fs.writeFileSync(path.join(dir, 'xl/sharedStrings.xml'), '<?xml version="1.0"?><sst><si><t>NATUREZA</t></si><si><t>A &amp; B</t></si><si><r><t>Furto </t></r><r><t>X</t></r></si></sst>');
fs.writeFileSync(path.join(dir, 'xl/worksheets/sheet2.xml'), '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>45658</v></c><c r="D2" t="inlineStr"><is><t>texto</t></is></c></row></sheetData></worksheet>');
execFileSync('zip', ['-qr', path.join(dir, 'a.xlsx'), 'xl'], { cwd: dir });
const arq = path.join(dir, 'a.xlsx');
test('lê strings compartilhadas, decodifica entidades e junta trechos formatados', async () => assert.deepEqual(await carregarStrings(arq), ['NATUREZA', 'A & B', 'Furto X']));
test('lê linhas preservando a posição das colunas (células vazias ficam undefined)', async () => {
  const S = await carregarStrings(arq), linhas = [];
  await lerLinhas(arq, 'sheet2', S, (r, n) => linhas.push([n, r]));
  assert.equal(linhas.length, 2); assert.equal(linhas[0][1][0], 'NATUREZA'); assert.equal(linhas[0][1][2], 'A & B'); assert.equal(linhas[0][1][1], undefined);
  assert.equal(linhas[1][1][0], 'Furto X'); assert.equal(linhas[1][1][1], '45658'); assert.equal(linhas[1][1][3], 'texto');
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

// ---- entradas inválidas: erros claros em vez de resultado silencioso
const novo = (nome, arquivos) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-inv-'));
  for (const [rel, txt] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), txt); }
  const f = path.join(d, nome); execFileSync('zip', ['-qr', f, 'xl'], { cwd: d }); return { d, f };
};
test('arquivo que não é um zip: erro compreensível', async () => {
  const f = path.join(dir, 'falso.xlsx'); fs.writeFileSync(f, 'isto não é um xlsx');
  await assert.rejects(() => carregarStrings(f), /unzip falhou/);
});
test('arquivo inexistente: erro compreensível', async () => { await assert.rejects(() => carregarStrings(path.join(dir, 'nao-existe.xlsx')), /unzip falhou/); });
test('aba inexistente: erro compreensível', async () => { await assert.rejects(() => lerLinhas(arq, 'sheet99', [], () => {}), /unzip falhou/); });
test('XML truncado (linha sem fechamento) não é aceito em silêncio', async () => {
  const { d, f } = novo('trunc.xlsx', { 'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c>' });
  await assert.rejects(() => lerLinhas(f, 'sheet2', [], () => {}), /truncado ou malformado/); fs.rmSync(d, { recursive: true, force: true });
});
test('linha sem atributo r (opcional na especificação) é numerada em sequência, não descartada', async () => {
  const { d, f } = novo('semr.xlsx', { 'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row><c r="A1"><v>1</v></c></row><row><c r="A2"><v>2</v></c></row><row r="7"><c r="A7"><v>7</v></c></row><row><c r="A8"><v>8</v></c></row></sheetData></worksheet>' });
  const linhas = []; await lerLinhas(f, 'sheet2', [], (r, n) => linhas.push([n, r[0]])); assert.deepEqual(linhas, [[1, '1'], [2, '2'], [7, '7'], [8, '8']]); fs.rmSync(d, { recursive: true, force: true });
});
test('entidades numéricas (decimal e hexadecimal) são decodificadas', async () => {
  const { d, f } = novo('ent.xlsx', { 'xl/sharedStrings.xml': '<sst><si><t>S&#227;o &#x50;aulo &lt;SP&gt;</t></si></sst>' });
  assert.deepEqual(await carregarStrings(f), ['São Paulo <SP>']); fs.rmSync(d, { recursive: true, force: true });
});
test('célula com valor ausente é ignorada; células vazias não deslocam colunas', async () => {
  const { d, f } = novo('vazia.xlsx', { 'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1"/><c r="B1"><v>7</v></c><c r="C1"><f>1+1</f></c></row></sheetData></worksheet>' });
  const linhas = []; await lerLinhas(f, 'sheet2', [], (r) => linhas.push(r)); assert.equal(linhas[0][1], '7'); assert.equal(linhas[0][0], undefined); assert.equal(linhas[0][2], undefined);
  fs.rmSync(d, { recursive: true, force: true });
});
