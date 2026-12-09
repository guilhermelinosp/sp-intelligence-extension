// Contrato do manifest: onde e o que a extensão carrega. Um host faltando faz a extensão "não funcionar" sem nenhum erro visível.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..', '..');
const m = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8'));

test('manifest: todos os hosts dos portais, inclusive loft.com.br sem www (o host real da Loft)', () => {
  const esperados = ['https://www.vivareal.com.br/*', 'https://www.zapimoveis.com.br/*', 'https://www.quintoandar.com.br/*', 'https://www.imovelweb.com.br/*', 'https://loft.com.br/*', 'https://www.loft.com.br/*'];
  for (const cs of m.content_scripts) for (const h of esperados) assert.ok(cs.matches.includes(h), 'falta ' + h);
});
test('manifest: todo script listado existe, na ordem de dependência, em world MAIN', () => {
  for (const cs of m.content_scripts) {
    assert.equal(cs.world, 'MAIN');
    for (const f of cs.js) assert.ok(fs.existsSync(path.join(raiz, f)), 'não existe: ' + f);
    const ord = (a, b) => assert.ok(cs.js.indexOf(a) >= 0 && cs.js.indexOf(a) < cs.js.indexOf(b), `${a} antes de ${b}`);
    ord('stations.js', 'content.js'); ord('lines.js', 'content.js'); ord('crime-intelligence/domain/metrics.js', 'crime-intelligence/visualization/quadras.js');
    ord('crime-intelligence/data/base.js', 'crime-intelligence/data-loader.js'); ord('crime-intelligence/visualization/quadras.js', 'crime-intelligence/visualization/layer.js');
  }
});
