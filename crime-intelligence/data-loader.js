// Mundo da página (MAIN): pede os dados à ponte (bridge.js) e guarda em cache.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const cache = new Map(); let seq = 0;
  T.carregar = function carregar(nome) {
    if (cache.has(nome)) return cache.get(nome);
    const p = new Promise((resolve, reject) => {
      const id = ++seq;
      const fim = setTimeout(() => { window.removeEventListener('message', ouvir); reject(new Error('tempo esgotado ao carregar ' + nome)); }, 30000);
      function ouvir(ev) {
        const d = ev.data;
        if (ev.source !== window || !d || d.tipo !== 'trilhos-crime-res' || d.id !== id) return;
        clearTimeout(fim); window.removeEventListener('message', ouvir);
        d.erro ? reject(new Error(d.erro)) : resolve(d.dados);
      }
      window.addEventListener('message', ouvir);
      window.postMessage({ tipo: 'trilhos-crime-req', id, nome }, window.location.origin);
    });
    cache.set(nome, p);
    p.catch(() => cache.delete(nome));
    return p;
  };
})(globalThis);
