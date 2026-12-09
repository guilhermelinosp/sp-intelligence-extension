// Descoberta do mapa e ciclo de vida do módulo de transporte (content.js), com Google Maps simulado.
const test = require('node:test'), assert = require('node:assert/strict');
const { esperar, com } = require('./ambiente.js');

const ESTACOES = [{ n: 'Sé', m: 'M', l: 'Linha 1', c: '#0455A1', la: -23.55, lo: -46.63 }, { n: 'Luz', m: 'T', l: 'Linha 7', c: '#9E0039', la: -23.53, lo: -46.63 }];
const LINHAS = [{ c: '#0455A1', p: [[[-23.55, -46.63], [-23.56, -46.64]], [[-23.5, -46.6], [-23.51, -46.61]]] }];
const grande = () => ({ isConnected: true, getBoundingClientRect: () => ({ width: 900, height: 700 }) });
const pequeno = () => ({ isConnected: true, getBoundingClientRect: () => ({ width: 100, height: 100 }) });
// O portal "usa" o mapa chamando um método comum: é assim que a extensão o captura.
const usar = (m) => m.getZoom();
const vivos = (a) => ({ linhas: a.linhas.filter((p) => p.map).length, marcadores: a.marcadores.filter((p) => p.map).length, avancados: a.avancados.filter((p) => p.map).length, circulos: a.circulos.filter((p) => p.map).length });
const montar = (a) => { const tick = a.carregarTransporte(ESTACOES, LINHAS); const aviso = []; window.__TRILHOS__.aoMudarMapa((m) => aviso.push(m)); tick(); /* instala o hook antes de o portal criar/usar o mapa */ return { tick, aviso }; };

test('1. descoberta normal pelo hook: desenha linhas e estações e avisa os outros módulos uma vez', com({}, async (a) => {
  const { tick, aviso } = montar(a); assert.equal(window.__TRILHOS__.getMap(), null, 'ainda sem mapa');
  const m = new google.maps.Map(grande()); usar(m); tick(); await esperar();
  assert.equal(window.__TRILHOS__.getMap(), m); assert.equal(window.__TRILHOS__.fonte(), 'hook'); assert.deepEqual(aviso, [m]);
  assert.deepEqual(vivos(a), { linhas: 4, marcadores: 2, avancados: 0, circulos: 0 });
}));

test('2. repetição de ciclos e de eventos não remonta nem notifica de novo', com({}, async (a) => {
  const { tick, aviso } = montar(a); const m = new google.maps.Map(grande()); usar(m);
  for (let i = 0; i < 5; i++) { tick(); usar(m); await esperar(); }
  assert.equal(aviso.length, 1); assert.equal(a.linhas.length, 4); assert.equal(a.marcadores.length, 2);
}));

test('3. mapa carregado tardiamente: google ainda não existe nos primeiros ciclos', com({}, async (a) => {
  const g = globalThis.google; delete globalThis.google; const { tick } = montar(a);
  tick(); tick(); assert.equal(window.__TRILHOS__.getMap(), null);
  globalThis.google = g; tick(); const m = new google.maps.Map(grande()); usar(m); tick(); await esperar();
  assert.equal(window.__TRILHOS__.getMap(), m);
}));

test('4. mapa substituído no MESMO elemento DOM: a instância mais recente vence e a anterior é limpa', com({}, async (a) => {
  const { tick, aviso } = montar(a); const div = grande();
  const A = new google.maps.Map(div); usar(A); tick(); await esperar();
  const B = new google.maps.Map(div); usar(B); tick(); await esperar(); // o portal passa a usar só B; A continua "conectada"
  assert.equal(window.__TRILHOS__.getMap(), B); assert.deepEqual(aviso, [A, B]);
  assert.ok(a.linhas.slice(0, 4).every((p) => !p.map), 'linhas de A removidas'); assert.ok(a.marcadores.slice(0, 2).every((p) => !p.map), 'estações de A removidas');
  assert.equal(a.listeners.filter((h) => h.mapa === A && !h.removido).length, 0, 'listener de zoom de A removido');
  assert.deepEqual(vivos(a), { linhas: 4, marcadores: 2, avancados: 0, circulos: 0 });
}));

test('5. mapa removido do DOM: libera tudo e deixa de reportar mapa', com({}, async (a) => {
  const { tick } = montar(a); const div = grande(); const m = new google.maps.Map(div); usar(m); tick(); await esperar();
  div.isConnected = false; tick(); await esperar();
  assert.equal(window.__TRILHOS__.getMap(), null); assert.deepEqual(vivos(a), { linhas: 0, marcadores: 0, avancados: 0, circulos: 0 });
  assert.equal(a.listeners.filter((h) => !h.removido && h.ev === 'zoom_changed').length, 0);
}));

test('6. dois mapas simultâneos: o maior vence e não há alternância', com({}, async (a) => {
  const { tick, aviso } = montar(a); const P = new google.maps.Map(pequeno()), G = new google.maps.Map(grande());
  usar(P); usar(G); usar(P); tick(); tick(); usar(P); tick(); await esperar();
  assert.equal(window.__TRILHOS__.getMap(), G); assert.equal(aviso.length, 1);
}));

test('7. importação da biblioteca pendente + substituição: a montagem antiga não desenha nada', com({}, async (a) => {
  const pend = []; a.importLibrary = () => new Promise((res) => pend.push(res));
  const { tick, aviso } = montar(a); const div = grande();
  const A = new google.maps.Map(div, { mapId: 'x' }); usar(A); tick(); await esperar();
  const B = new google.maps.Map(div, { mapId: 'x' }); usar(B); tick(); await esperar();
  assert.deepEqual(aviso, [A, B]);
  const Lib = { AdvancedMarkerElement: class { constructor(o) { this.o = o; this.map = null; a.avancados.push(this); } addListener() { return {}; } } };
  pend.forEach((r) => r(Lib)); await esperar();
  assert.equal(a.avancados.length, 2, 'só a instância B criou estações (2), a A morta não criou'); assert.equal(a.linhas.length, 4);
  assert.deepEqual(vivos(a), { linhas: 4, marcadores: 0, avancados: 2, circulos: 0 });
}));

test('8. falha na importação: usa marcadores legados e não gera rejeição não tratada', com({}, async (a) => {
  a.importLibrary = () => Promise.reject(new Error('sem rede')); const rej = []; const h = (e) => rej.push(e); process.on('unhandledRejection', h);
  try { const { tick } = montar(a); const m = new google.maps.Map(grande(), { mapId: 'x' }); usar(m); tick(); await esperar(); await new Promise((r) => setImmediate(r));
    assert.equal(a.avancados.length, 0); assert.equal(vivos(a).marcadores, 2); assert.equal(rej.length, 0);
  } finally { process.off('unhandledRejection', h); }
}));

test('9. fallback React: sem chamadas ao hook, acha a instância pela árvore de fibras', com({}, async (a) => {
  const { tick } = montar(a); const m = new google.maps.Map(grande());
  a.gms.push({ getBoundingClientRect: () => ({ width: 900, height: 700 }), parentElement: null, __reactFiber$x: { stateNode: null, memoizedProps: { dentro: { mapa: m } }, memoizedState: null, ref: null, return: null } });
  tick(); await esperar(); assert.equal(window.__TRILHOS__.getMap(), m); assert.equal(window.__TRILHOS__.fonte(), 'react');
}));

test('10. clique na estação cria o círculo de 800 m; clicar de novo remove; substituir o mapa limpa o círculo', com({}, async (a) => {
  const { tick } = montar(a); const div = grande(); const A = new google.maps.Map(div); usar(A); tick(); await esperar();
  const cliques = []; const ml = google.maps.Marker; // os marcadores legados guardam o handler em addListener
  a.marcadores.forEach((mk) => { mk.addListener = (ev, fn) => { cliques.push(fn); return {}; }; });
  // monta uma segunda vez com o addListener espionado: substitui para capturar os handlers
  const B = new google.maps.Map(div); const espiao = []; const orig = ml.prototype.addListener; ml.prototype.addListener = function (ev, fn) { espiao.push(fn); return {}; };
  usar(B); tick(); await esperar(); ml.prototype.addListener = orig;
  assert.equal(espiao.length, 2); espiao[0](); assert.equal(vivos(a).circulos, 1, 'círculo criado');
  assert.equal(a.circulos[0].o.radius, 800); espiao[0](); assert.equal(vivos(a).circulos, 0, 'segundo clique remove');
  espiao[0](); assert.equal(vivos(a).circulos, 1); const C = new google.maps.Map(div); usar(C); tick(); await esperar();
  assert.equal(vivos(a).circulos, 0, 'substituir o mapa remove o círculo'); espiao[1](); assert.equal(vivos(a).circulos, 0, 'handler de instância morta não cria círculo');
}));

test('11. falha na integração não derruba o ciclo: erro dentro de um ouvinte é isolado', com({}, async (a) => {
  const tick = a.carregarTransporte(ESTACOES, LINHAS); window.__TRILHOS__.aoMudarMapa(() => { throw new Error('ouvinte ruim'); });
  const bons = []; window.__TRILHOS__.aoMudarMapa((m) => bons.push(m)); tick();
  const m = new google.maps.Map(grande()); usar(m); assert.doesNotThrow(() => tick()); await esperar();
  assert.deepEqual(bons, [m]); assert.equal(vivos(a).linhas, 4);
}));

test('12. integração com a camada de crime: ao substituir o mapa, a camada segue o novo e solta o antigo', com({}, async (a) => {
  const tick = a.carregarTransporte(ESTACOES, LINHAS); a.intervalos.forEach((f) => f()); // layer.js registra o ouvinte
  const div = grande(); const A = new google.maps.Map(div); usar(A); tick(); await esperar();
  assert.ok(a.painel(), 'painel criado para A');
  const B = new google.maps.Map(div); usar(B); tick(); await esperar();
  const mapaA = a.listeners.filter((h) => h.mapa === A && !h.removido && (h.ev === 'idle' || h.ev === 'click')).length;
  const mapaB = a.listeners.filter((h) => h.mapa === B && !h.removido && (h.ev === 'idle' || h.ev === 'click')).length;
  assert.equal(mapaA, 0, 'camada soltou o mapa A'); assert.equal(mapaB, 2, 'camada ativa no mapa B');
}));
