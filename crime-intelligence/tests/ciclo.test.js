// Ciclo de vida da camada: corridas entre inicializações, substituição do mapa, falhas, destruição e limpeza.
// Os timers e as promessas de carga são controlados à mão para reproduzir cada corrida de forma determinística.
const test = require('node:test'), assert = require('node:assert/strict');
const { esperar, com } = require('./ambiente.js');

// Faz T.carregar('meta') ficar pendente até liberar(i) / rejeitar; os demais nomes seguem o carregador real.
function portaoDeMeta(a) {
  const real = a.T.carregar; const pend = [];
  a.T.carregar = (nome) => (nome === 'meta' ? new Promise((res, rej) => pend.push({ res: () => res(real('meta')), rej })) : real(nome));
  return { pend, liberar: async (i) => { pend[i].res(); await esperar(); } };
}
const ligarCamada = (a) => { const b = a.botao('Desligado'); if (b) b.clique(); };

test('1. inicialização normal: painel e listeners do mapa', com({}, async (a) => {
  const m = a.criarMapa(); await a.T.camada.iniciar(m); await esperar();
  assert.ok(a.painel()); assert.equal(a.ouvintesVivos(m), 2, 'idle e click');
  assert.equal(a.formasVivas(), 0, 'sem contornos nem rótulos de bairro: o Google Maps já os mostra');
}));

test('2. iniciar a mesma instância de novo é idempotente', com({}, async (a) => {
  const m = a.criarMapa(); await a.T.camada.iniciar(m); await esperar();
  const ouv = a.listeners.length;
  await a.T.camada.iniciar(m); await a.T.camada.iniciar(m); await esperar();
  assert.equal(a.listeners.length, ouv, 'não duplica listeners');
  assert.equal(a.qtdPaineis(), 1, 'um único painel');
}));

test('3. substituir o mapa libera tudo do antigo e ativa o novo', com({}, async (a) => {
  const A = a.criarMapa('A'), B = a.criarMapa('B');
  await a.T.camada.iniciar(A); await esperar(); ligarCamada(a); await esperar();
  const oA = [...a.ativos][0]; assert.ok(oA, 'overlay do mapa A');
  await a.T.camada.iniciar(B); await esperar();
  assert.equal(a.ouvintesVivos(A), 0, 'listeners do mapa antigo removidos'); assert.equal(a.ouvintesVivos(B), 2);
  assert.equal(a.ativos.has(oA), false, 'overlay do mapa antigo removido'); assert.equal(a.ativos.size, 1, 'só o overlay do mapa novo');
}));

test('4. duas inicializações concorrentes: só a mais recente prevalece', com({}, async (a) => {
  const g = portaoDeMeta(a); const A = a.criarMapa('A'), B = a.criarMapa('B');
  const pA = a.T.camada.iniciar(A), pB = a.T.camada.iniciar(B);
  await g.liberar(1); await g.liberar(0); await Promise.all([pA, pB]); await esperar();
  assert.equal(a.ouvintesVivos(B), 2);
  assert.equal(a.listeners.filter((h) => h.mapa === A).length, 0, 'A (obsoleta) nunca chegou a criar listeners');
}));

test('5. falha durante a inicialização: aviso visível e nada vaza', com({}, async (a) => {
  const g = portaoDeMeta(a); const m = a.criarMapa();
  const p = a.T.camada.iniciar(m); g.pend[0].rej(new Error('meta quebrou')); await p; await esperar();
  assert.equal(a.painel(), undefined, 'sem painel'); assert.equal(a.formasVivas(), 0); assert.equal(a.ouvintesVivos(), 0);
  assert.match(document.getElementById('trilhos-crime-erro').textContent, /meta quebrou/);
}));

test('6. destruir durante a inicialização: a inicialização pendente é descartada', com({}, async (a) => {
  const g = portaoDeMeta(a); const m = a.criarMapa();
  const p = a.T.camada.iniciar(m); a.T.camada.destruir(); await g.liberar(0); await p; await esperar();
  assert.equal(a.painel(), undefined); assert.equal(a.formasVivas(), 0); assert.equal(a.listeners.length, 0);
}));

test('7 e 8. destruir limpa listeners e overlays do mapa ativo', com({}, async (a) => {
  const m = a.criarMapa(); await a.T.camada.iniciar(m); await esperar();
  ligarCamada(a); await esperar();
  assert.ok([...a.ativos].length > 0, 'overlay de quarteirões ligado');
  const painel = a.painel();
  a.T.camada.destruir(); await esperar();
  assert.equal(a.ouvintesVivos(), 0, 'listeners'); assert.equal([...a.ativos].length, 0, 'overlays'); assert.equal(a.formasVivas(), 0, 'polígonos e rótulos');
  assert.equal(painel.isConnected, false, 'painel removido');
}));

test('9. recuperação após erro: tenta de novo e termina ativa', com({}, async (a) => {
  const real = a.T.carregar; let falhas = 1;
  a.T.carregar = (n) => (n === 'meta' && falhas-- > 0 ? Promise.reject(new Error('transitório')) : real(n));
  const m = a.criarMapa(); await a.T.camada.iniciar(m); await esperar();
  assert.equal(a.painel(), undefined); const t = a.timers.find((x) => x.vivo); assert.ok(t && t.ms >= 2000, 'nova tentativa agendada');
  await a.disparar(); await esperar();
  assert.ok(a.painel()); assert.equal(a.ouvintesVivos(m), 2); assert.equal(document.getElementById('trilhos-crime-erro'), null, 'aviso removido após recuperar');
}));

test('9b. falha persistente para após o limite de tentativas', com({}, async (a) => {
  a.T.carregar = () => Promise.reject(new Error('sempre'));
  const m = a.criarMapa(); await a.T.camada.iniciar(m); await esperar();
  for (let i = 0; i < 6; i++) { await a.disparar(); await esperar(); }
  assert.equal(a.timers.filter((x) => x.vivo).length, 0, 'sem tentativas infinitas');
}));

test('10. a instância mais recente prevalece mesmo quando as respostas chegam fora de ordem', com({}, async (a) => {
  const g = portaoDeMeta(a); const [A, B, C] = ['A', 'B', 'C'].map((n) => a.criarMapa(n));
  const ps = [A, B, C].map((m) => a.T.camada.iniciar(m));
  await g.liberar(2); await g.liberar(0); await g.liberar(1); await Promise.all(ps); await esperar();
  assert.equal(a.ouvintesVivos(C), 2); assert.equal(a.listeners.filter((h) => h.mapa !== C).length, 0);
}));

test('atualização assíncrona (grade) iniciada no mapa antigo não desenha no novo', com({}, async (a) => {
  const A = a.criarMapa('A'), B = a.criarMapa('B');
  await a.T.camada.iniciar(A); await esperar();
  const real = a.T.carregar; const pend = [];
  a.T.carregar = (n) => (n === 'grade' ? new Promise((res) => pend.push(() => res(real('grade')))) : real(n));
  a.botao('30 dias').clique(); await esperar(); // novo período: pede a grade para o mapa A (fica pendente)
  assert.equal(pend.length, 1);
  await a.T.camada.iniciar(B); await esperar(); // B também pede a grade (pend[1])
  const quadras = () => [...a.ativos].filter((o) => o.dados && o.dados.celulas).length;
  pend[0](); await esperar();
  assert.equal(quadras(), 0, 'a resposta obsoleta (mapa A) não desenha nada');
  pend[1](); await esperar();
  assert.equal(quadras(), 1, 'só a resposta do mapa B desenha');
}));
