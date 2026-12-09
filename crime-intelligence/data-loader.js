// Dados empacotados como script estático (data/base.js define window.__CRIME_BASE__): sem ponte nem fetch,
// então não dependem de permissões da extensão nem de mensagens entre mundos do navegador.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  try { raiz.performance.mark('trilhos:crime-dados'); } catch (e) {} // medição: base.js já executou
  T.carregar = function carregar(nome) {
    const base = raiz.__CRIME_BASE__;
    return base && base[nome] ? Promise.resolve(base[nome]) : Promise.reject(new Error('dados "' + nome + '" não encontrados (data/base.js não carregou)'));
  };
})(globalThis);
