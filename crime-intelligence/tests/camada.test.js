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
test('células: pinta células por classe e mostra média e legenda de índice', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar();
  await ligar(a);
  const txt = a.painel().shadow.textContent;
  assert.match(txt, /Índice por célula de ≈ 110 m/); assert.match(txt, /abaixo de 0,5× a média/); assert.match(txt, /4× a média ou mais/); assert.match(txt, /Média: [\d,]+ registros por célula/);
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
test('clicar numa célula: com registro, sem registro (dentro da cobertura), fora da cobertura (dentro do retângulo) e fora do retângulo', com({ auto: true }, async (a) => {
  a.intervalos.forEach((f) => f()); await esperar(); await ligar(a);
  const clique = a.listeners.find((h) => h.ev === 'click' && h.mapa === a.mapas[0]);
  const txt = () => a.painel().shadow.textContent;
  const clicar = (lat, lng) => clique.fn({ latLng: { lat: () => lat, lng: () => lng } });
  clicar(-23.5505, -46.6333); assert.match(txt(), /Célula clicada/); assert.match(txt(), /registro.*nesta célula de ≈ 110 m.*× a média/);
  clicar(-24.0, -46.0); assert.match(txt(), /Fora da área coberta pelos dados/); assert.match(txt(), /não significa zero/); // mar: dentro do retângulo da grade, fora da RMSP
  clicar(-23.2, -45.9); assert.match(txt(), /Fora da área coberta/); // interior fora da RMSP, ainda dentro do retângulo
  clicar(10, 10); assert.match(txt(), /Fora da área coberta/); // fora do retângulo
  const sem = a.T.metrics; // procura uma célula coberta sem registro perto do centro
  const g = window.__CRIME_BASE__.meta.grade; let achou = null;
  for (let d = 0; d < 400 && !achou; d++) { const lat = -23.55 + d * 0.0013, lng = -46.63; const col = Math.floor((lng - g.lon0) / g.passo), lin = Math.floor((lat - g.lat0) / g.passo); if (sem.celulaCoberta(g.cobertura, col, lin)) { clicar(lat, lng); if (/Área coberta, mas nenhum registro/.test(txt())) achou = true; } }
  assert.ok(achou, 'célula coberta e sem registro mostra mensagem própria');
}));
