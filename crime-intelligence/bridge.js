// Mundo isolado da extensão: lê os JSON empacotados e os entrega ao mundo da página (MAIN) por postMessage.
// Carga sob demanda: os dados só são lidos quando a camada Crime Intelligence é ligada.
(() => {
  const PERMITIDOS = new Set(['meta', 'municipios', 'distritos', 'grade', 'qualidade']);
  const api = typeof browser !== 'undefined' ? browser : chrome;
  window.addEventListener('message', async (ev) => {
    const d = ev.data;
    if (ev.source !== window || !d || d.tipo !== 'trilhos-crime-req') return;
    const resp = { tipo: 'trilhos-crime-res', id: d.id };
    if (!PERMITIDOS.has(d.nome)) resp.erro = 'recurso desconhecido';
    else {
      try { const r = await fetch(api.runtime.getURL(`crime-intelligence/data/${d.nome}.json`)); resp.dados = await r.json(); }
      catch (e) { resp.erro = String((e && e.message) || e); }
    }
    window.postMessage(resp, window.location.origin);
  });
})();
