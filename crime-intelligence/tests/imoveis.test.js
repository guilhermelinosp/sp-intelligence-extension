// Fluxo imóvel -> estação: coletor passivo + camada no mapa (simulado), com estações e linhas reais da extensão.
// A extensão não desenha HTML na tela: tudo o que o usuário vê são camadas do mapa (pontos, ligações, rótulos).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { esperar, com } = require('./ambiente.js');
const raiz = path.join(__dirname, '..', '..');
const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');

// Carrega os scripts de imóveis como o navegador (coletor em document_start, camada depois), com o portal escolhido.
function carregar(a, hostname, { scripts = [] } = {}) {
  const g = globalThis;
  g.location = { hostname }; g.document.scripts = scripts; g.document.addEventListener = () => {};
  g.document.querySelector = () => null; g.open = (...x) => { (g.__abertos ||= []).push(x); };
  delete g.__TRILHOS_IMOVEIS__; delete g.TrilhosImoveis; g.__abertos = [];
  g.__fetchOrig = g.fetch; const resp = {}; g.fetch = (u) => Promise.resolve({ clone: () => ({ text: () => Promise.resolve(resp[u] || '') }) }); g.__resp = resp;
  const n = a.intervalos.length;
  for (const f of ['imoveis/proximidade.js', 'imoveis/fontes.js', 'imoveis/coletor.js', 'imoveis/camada.js']) { const p = path.join(raiz, f); delete require.cache[require.resolve(p)]; require(p); }
  return { tick: () => a.intervalos.slice(n).forEach((f) => f()) };
}

function preparar(a, host) {
  const ctx = {}; ctx.window = ctx;
  require('node:vm').runInNewContext(fs.readFileSync(path.join(raiz, 'stations.js'), 'utf8') + ';' + fs.readFileSync(path.join(raiz, 'lines.js'), 'utf8'), ctx);
  globalThis.__ESTACOES_SP__ = ctx.__ESTACOES_SP__; globalThis.__LINHAS_SP__ = ctx.__LINHAS_SP__;
  return carregar(a, host);
}

const pontos = (a) => a.marcadores.filter((m) => m.map && m.o.title);
const rotulos = (a) => a.marcadores.filter((m) => m.map && m.o.label);
const sincronizar = async (a, c) => { a.timers.forEach((t) => t.fn()); a.timers = []; c.tick(); await esperar(); };
const semHtml = (a) => { assert.equal(a.qtdPaineis(), 0, 'nenhum painel'); assert.equal(globalThis.document.body.filhos.length, 0, 'nada no body'); };

test('VivaReal: anúncio exato vira ponto no mapa com tooltip da estação e distância; aproximado não é desenhado; sem HTML', com({ auto: true }, async (a) => {
  const c = preparar(a, 'www.vivareal.com.br'); a.intervalos.forEach((f) => f());
  const col = __TRILHOS_IMOVEIS__; assert.equal(col.portal, 'vivareal');
  col._lerTexto(fx('vivareal-rsc.txt'), 'https://x/?_rsc=1');
  assert.deepEqual(col.lista().map((x) => x.id).sort(), ['2811266824', '2864811449']);
  await sincronizar(a, c);
  const p = pontos(a); assert.equal(p.length, 1, 'só o exato (o aproximado fica fora)');
  assert.deepEqual(p[0].o.position, { lat: -23.565731, lng: -46.466798 });
  const P = TrilhosImoveis, g = P.agruparEstacoes(__ESTACOES_SP__, __LINHAS_SP__), x = P.maisProximas({ lat: -23.565731, lng: -46.466798 }, g, 1)[0];
  assert.ok(p[0].o.title.includes(x.estacao.nome) && p[0].o.title.includes(P.fmtDist(x.distanciaM)) && p[0].o.title.includes('em linha reta'), p[0].o.title);
  assert.ok(!/minutos?|caminhad/i.test(p[0].o.title)); assert.equal(p[0].o.icon.fillColor, { f500: '#0a5cd6', f800: '#4f9bff', f1200: '#9cc4ff', fmais: '#9a9a9a' }[x.faixa.id]);
  semHtml(a);
}));

test('só pontos: sem ligações, sem rótulos e sem clique; a distância está no tooltip', com({ auto: true }, async (a) => {
  const c = preparar(a, 'www.zapimoveis.com.br'); a.intervalos.forEach((f) => f());
  __TRILHOS_IMOVEIS__._incluir([{ id: 'A', portal: 'zap', lat: -23.5345, lng: -46.6355, aprox: false, titulo: 'Perto da Luz' }]);
  await sincronizar(a, c);
  assert.equal(pontos(a).length, 1); assert.match(pontos(a)[0].o.title, /Luz.*70 m em linha reta/);
  assert.equal(pontos(a)[0].o.clickable, false, 'ponto não responde a clique');
  assert.equal(a.linhas.filter((l) => l.map).length, 0, 'nenhuma ligação'); assert.equal(rotulos(a).length, 0, 'nenhum rótulo');
  assert.equal(a.marcadores.filter((m) => m.map).length, 1, 'só o ponto do anúncio'); semHtml(a);
}));

test('cor do ponto segue a faixa da estação mais próxima e a camada não duplica ao redesenhar', com({ auto: true }, async (a) => {
  const c = preparar(a, 'loft.com.br'); a.intervalos.forEach((f) => f());
  __TRILHOS_IMOVEIS__._incluir([{ id: 'perto', portal: 'loft', lat: -23.5345, lng: -46.6355, aprox: null, titulo: 'perto' }, { id: 'longe', portal: 'loft', lat: -23.46, lng: -46.9, aprox: null, titulo: 'longe' }]);
  await sincronizar(a, c);
  const cor = (t) => pontos(a).find((m) => m.o.title.startsWith(t)).o.icon.fillColor;
  assert.equal(cor('perto'), '#0a5cd6'); assert.equal(cor('longe'), '#9a9a9a');
  for (let i = 0; i < 3; i++) { TrilhosImoveis.camada.desenhar(); } assert.equal(pontos(a).length, 2);
  semHtml(a);
}));

test('Imovelweb: sem localização individual: nada é desenhado (nunca usa o centro do mapa)', com({ auto: true }, async (a) => {
  const c = preparar(a, 'www.imovelweb.com.br'); a.intervalos.forEach((f) => f()); await sincronizar(a, c);
  assert.equal(__TRILHOS_IMOVEIS__.semLocalizacaoIndividual, true); assert.equal(pontos(a).length, 0); semHtml(a);
}));

test('sem anúncios lidos: nada no mapa', com({ auto: true }, async (a) => {
  const c = preparar(a, 'www.quintoandar.com.br'); a.intervalos.forEach((f) => f()); await sincronizar(a, c);
  assert.equal(pontos(a).length, 0); semHtml(a);
}));

test('coletor: lê respostas de fetch do QuintoAndar e do Loft; ignora URLs e formatos desconhecidos; repassa a resposta intacta', com({ auto: true }, async (a) => {
  preparar(a, 'www.quintoandar.com.br'); const col = __TRILHOS_IMOVEIS__;
  const url = 'https://apigw/house-listing-search/v2/search/coordinates?x=1';
  __resp[url] = fx('quintoandar-coordinates.json'); __resp['https://x/outra'] = fx('quintoandar-coordinates.json');
  const r = await fetch(url); assert.equal(typeof r.clone, 'function'); await esperar(); await esperar();
  assert.equal(col.lista().length, 3); assert.equal(col.lista()[0].aprox, null);
  await fetch('https://x/outra'); await esperar(); assert.equal(col.lista().length, 3, 'URL fora da lista não é lida');
  __resp[url] = 'não é json'; await fetch(url); await esperar(); assert.equal(col.lista().length, 3);
  preparar(a, 'loft.com.br'); const L = __TRILHOS_IMOVEIS__; const u2 = 'https://loft.com.br/api/landscape/listing/v4/search?cities=1';
  __resp[u2] = fx('loft-search.json'); await fetch(u2); await esperar(); await esperar(); assert.deepEqual(L.lista().map((x) => x.id), ['1twhi2p', 'y5gvanil']);
}));

test('coletor: lê o __NEXT_DATA__ da Loft e os scripts do VivaReal já presentes na página', com({ auto: true }, async (a) => {
  const nd = { id: '__NEXT_DATA__', textContent: JSON.stringify({ props: { listings: JSON.parse(fx('loft-search.json')).listings } }) };
  globalThis.document.getElementById = (id) => (id === '__NEXT_DATA__' ? nd : null);
  preparar(a, 'loft.com.br'); assert.equal(__TRILHOS_IMOVEIS__.lista().length, 2);
  preparar(a, 'www.vivareal.com.br'); globalThis.document.scripts = [{ textContent: fx('vivareal-rsc.txt') }]; __TRILHOS_IMOVEIS__._lerPagina();
  assert.equal(__TRILHOS_IMOVEIS__.lista().length, 2);
}));

test('QuintoAndar: fonte por área: só anúncios dentro do mapa visível são desenhados', com({ auto: true }, async (a) => {
  const c = preparar(a, 'www.quintoandar.com.br'); a.intervalos.forEach((f) => f());
  __TRILHOS_IMOVEIS__._incluir([{ id: 'dentro', portal: 'quintoandar', lat: -23.55, lng: -46.63, aprox: null }, { id: 'fora', portal: 'quintoandar', lat: -23.9, lng: -46.2, aprox: null }]); // mapa simulado: lat -23.7..-23.4, lng -46.8..-46.4
  await sincronizar(a, c);
  assert.equal(pontos(a).length, 1); assert.match(pontos(a)[0].o.title, /^Anúncio dentro/);
  assert.equal(__TRILHOS_IMOVEIS__.lista().length, 2, 'o coletor guarda os dois; a camada filtra pela área'); semHtml(a);
}));
