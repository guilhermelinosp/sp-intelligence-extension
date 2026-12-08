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
