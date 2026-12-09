// Coletor de anúncios com localização. Roda em document_start (MAIN) para ver as primeiras respostas do portal.
// Só LÊ o que o portal já baixou para a própria página (HTML embutido e respostas de fetch/XHR dele): não faz requisição
// nenhuma, não envia nada para fora e não guarda nada fora da memória da aba.
// window.__TRILHOS_IMOVEIS__ = { portal, lista(), aoMudar(cb), semLocalizacaoIndividual }
(function (raiz) {
  'use strict';
  if (raiz.__TRILHOS_IMOVEIS__) return;
  const F = raiz.TrilhosImoveis;
  const host = location.hostname.replace(/^www\./, '');
  const portal = /vivareal/.test(host) ? 'vivareal' : /zapimoveis/.test(host) ? 'zap' : /quintoandar/.test(host) ? 'quintoandar' : /imovelweb/.test(host) ? 'imovelweb' : /loft/.test(host) ? 'loft' : null;
  const anuncios = new Map(); // id -> anúncio normalizado (último visto)
  const rotulosQA = {}; // QuintoAndar: id -> { titulo, preco, negocio } da lista (sem coordenada)
  const ouvintes = [];
  let agendado = null, versao = 0;

  function notificar() {
    if (agendado) return;
    agendado = setTimeout(() => { agendado = null; versao++; for (const cb of ouvintes) { try { cb(); } catch (e) { console.warn('[trilhos-imoveis]', e); } } }, 250);
  }
  function incluir(lista) {
    let mudou = false;
    for (const a of lista) {
      if (portal === 'quintoandar' && rotulosQA[a.id]) Object.assign(a, rotulosQA[a.id]);
      const ant = anuncios.get(a.id);
      if (!ant || ant.lat !== a.lat || ant.lng !== a.lng || ant.aprox !== a.aprox) { anuncios.set(a.id, { ...(ant || {}), ...a }); mudou = true; }
    }
    if (mudou) notificar();
  }

  // Fontes por portal. Cada leitor trata o texto/JSON que o próprio portal recebeu.
  function lerTexto(texto, url) {
    try {
      if (portal === 'vivareal' || portal === 'zap') { if (texto.includes('coordinates')) incluir(F.extrairGrupoZap(texto, portal)); }
      else if (portal === 'quintoandar' && /search\/coordinates/.test(url || '')) incluir(F.extrairQuintoAndarCoordenadas(JSON.parse(texto)));
      else if (portal === 'loft' && /listing\/v\d+\/search/.test(url || '')) incluir(F.extrairLoft(JSON.parse(texto)));
    } catch (e) { /* resposta que não é do formato esperado: ignora */ }
  }
  function lerPagina() {
    try {
      if (portal === 'vivareal' || portal === 'zap') {
        const t = [...document.scripts].map((s) => s.textContent || '').filter((x) => x.includes('coordinates')).join('\n');
        if (t) incluir(F.extrairGrupoZap(t, portal));
      } else if (portal === 'loft' || portal === 'quintoandar') {
        const nd = document.getElementById('__NEXT_DATA__'); if (!nd) return;
        const j = JSON.parse(nd.textContent);
        if (portal === 'loft') incluir(F.extrairLoft(j));
        else {
          Object.assign(rotulosQA, F.extrairQuintoAndarCasas(j));
          let mudou = false; for (const a of anuncios.values()) if (rotulosQA[a.id] && !a.titulo) { Object.assign(a, rotulosQA[a.id]); mudou = true; }
          if (mudou) notificar();
        }
      }
    } catch (e) { /* página sem os dados esperados */ }
  }

  // fetch/XHR: repassa tudo sem alterar; a leitura é uma cópia assíncrona da resposta.
  const urlAlvo = (u) => /search\/coordinates|listing\/v\d+\/search|_rsc=|glue-api/.test(u || '');
  if (raiz.fetch) {
    const orig = raiz.fetch;
    raiz.fetch = function (...a) {
      const p = orig.apply(this, a);
      try {
        const u = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
        if (urlAlvo(u)) p.then((r) => { try { r.clone().text().then((t) => lerTexto(t, u)).catch(() => {}); } catch (e) {} }, () => {});
      } catch (e) {}
      return p;
    };
  }
  if (raiz.XMLHttpRequest) {
    const abrir = raiz.XMLHttpRequest.prototype.open;
    raiz.XMLHttpRequest.prototype.open = function (m, u, ...r) {
      try { if (urlAlvo(String(u))) this.addEventListener('load', () => { try { if (typeof this.responseText === 'string') lerTexto(this.responseText, String(u)); } catch (e) {} }); } catch (e) {}
      return abrir.call(this, m, u, ...r);
    };
  }

  raiz.__TRILHOS_IMOVEIS__ = {
    portal,
    // Imovelweb: nenhuma localização individual comprovada (ver docs/PRODUCT_DISCOVERY.md).
    semLocalizacaoIndividual: portal === 'imovelweb',
    // 'area': a fonte entrega os anúncios da ÁREA DO MAPA (QuintoAndar, até 10.000), não os resultados da busca; 'busca': os resultados.
    escopo: portal === 'quintoandar' ? 'area' : 'busca',
    lista: () => [...anuncios.values()],
    versao: () => versao,
    aoMudar: (cb) => { ouvintes.push(cb); },
    _incluir: incluir, _lerTexto: lerTexto, _lerPagina: lerPagina, // para testes
  };
  // Páginas: lê quando o DOM existe e relê enquanto a contagem de <script> mudar (navegação do portal).
  let n = -1;
  const varrer = () => { const c = document.scripts ? document.scripts.length : 0; if (c !== n) { n = c; lerPagina(); } };
  document.addEventListener('DOMContentLoaded', varrer);
  setInterval(varrer, 2000);
  varrer();
})(globalThis);
