// Integração em Node: roda a pilha real (dados, domínio, heatmap, quarteirões, regiões, demarcação, painel, controlador)
// sobre DOM e Google Maps SIMULADOS. Pega erros de execução; não valida o desenho nos pixels do navegador.
const test = require('node:test'), assert = require('node:assert/strict');
const { esperar, com } = require('./ambiente.js');

// A camada já nasce ligada; só liga se estiver desligada.
const ligar = async (a) => { const b = a.botao('Desligado'); if (b) b.clique(); await esperar(); };

test('a camada inicia, cria o painel e não desenha contornos de bairro (o Google Maps já mostra)', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  assert.ok(a.painel(), 'painel não foi anexado ao body');
  assert.equal(a.poligonos.length, 0); assert.equal(a.marcadores.length, 0);
  assert.ok(!a.painel().shadow.textContent.includes('Demarcar'));
}));
test('quarteirões: pinta células por classe e mostra média e legenda de índice', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  await ligar(a);
  const txt = a.painel().shadow.textContent;
  assert.match(txt, /Índice por quarteirão/); assert.match(txt, /abaixo de 0,5× a média/); assert.match(txt, /4× a média ou mais/); assert.match(txt, /Média: [\d,]+ registros por quarteirão/);
  assert.match(txt, /Área visível no mapa/);
  assert.equal([...a.ativos].filter((o) => o.dados && o.dados.porClasse).length, 1, 'overlay de quarteirões ativo');
}));
test('heatmap: indicadores reais da área visível', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  await ligar(a); a.botao('Heatmap').clique(); await esperar();
  const txt = a.painel().shadow.textContent;
  assert.match(txt, /Concentração de registros/); assert.match(txt, /registros/);
  const n = +/(\d[\d.]*)\s*registros/.exec(txt)[1].replace(/\./g, ''); assert.ok(n > 1000, 'total esperado alto na Grande SP: ' + n);
}));
test('regiões: polígonos coloridos por razão à média e taxa por 100 mil na RMSP', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  await ligar(a); const antes = a.poligonos.length;
  a.botao('Regiões').clique(); await esperar();
  assert.ok(a.poligonos.length > antes, 'coroplético não desenhou');
  const txt = a.painel().shadow.textContent; assert.match(txt, /Região Metropolitana de São Paulo/); assert.match(txt, /por 100 mil hab\./); assert.match(txt, /Média da área/);
  const cheios = a.poligonos.filter((p) => p.o.fillOpacity === 0.45); assert.ok(cheios.length > 0, 'preenchimento translúcido (ruas visíveis)');
}));
test('crimes sexuais: sem grade (aviso) e com dados em Regiões por município', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  await ligar(a); a.botao('Roubos').clique(); a.botao('Crimes sexuais').clique(); await esperar();
  assert.match(a.painel().shadow.textContent, /não têm coordenada pública/);
  a.botao('Regiões').clique(); await esperar();
  assert.match(a.painel().shadow.textContent, /Estupro/);
}));
test('clicar num quarteirão mostra registros e razão à média; fora da grade avisa', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar(); await ligar(a);
  const mapa = a.mapas[0], clique = a.listeners.find((h) => h.ev === 'click' && h.mapa === mapa);
  clique.fn({ latLng: { lat: () => -23.5505, lng: () => -46.6333 } }); await esperar();
  assert.match(a.painel().shadow.textContent, /Quarteirão clicado/);
  clique.fn({ latLng: { lat: () => 10, lng: () => 10 } });
  assert.match(a.painel().shadow.textContent, /Fora da área de cobertura/);
}));
