// Camada de imóveis no mapa (SEM painel, lista nem HTML na tela: a extensão só adiciona camadas ao mapa).
// Para cada anúncio com localização que o PORTAL entregou: um ponto colorido pela faixa de distância à estação mais próxima
// (tooltip: estação, linhas e distância em linha reta). Só isso: sem clique, sem ligações, sem rótulos (decisão do usuário).
// Regras: localização aproximada não é desenhada; o centro do mapa nunca vira imóvel; distância sempre em linha reta; sem tempo de caminhada.
(function (raiz) {
  'use strict';
  const P = raiz.TrilhosImoveis;
  // Faixas: azul forte = mais perto. Cinza = acima de 1.200 m.
  const COR = { f500: '#0a5cd6', f800: '#4f9bff', f1200: '#9cc4ff', fmais: '#9a9a9a' };
  const MAX_PONTOS = 400;

  let grupos = null, mapa = null, pontos = [], ouvinteIdle = null, tIdle = null;
  const cache = new Map();
  const nome = (a) => a.titulo || 'Anúncio ' + a.id;
  const linhasTxt = (est) => est.linhas.map(P.rotuloLinha).join(', ');

  const proximas = (a) => {
    const c = cache.get(a.id);
    if (c && c.lat === a.lat && c.lng === a.lng) return c.prox;
    const prox = P.maisProximas(a, grupos, 3); cache.set(a.id, { lat: a.lat, lng: a.lng, prox }); return prox;
  };

  // Anúncios a desenhar: com localização exata ou de precisão não informada (aprox === true fica de fora).
  function dados() {
    const col = raiz.__TRILHOS_IMOVEIS__;
    if (!col || col.semLocalizacaoIndividual) return [];
    if (!grupos) grupos = P.agruparEstacoes(raiz.__ESTACOES_SP__ || [], raiz.__LINHAS_SP__ || []);
    let todos = col.lista().filter((a) => a.aprox !== true);
    // Fonte por área (QuintoAndar): só o que está no mapa visível; sem mapa, nada (nunca assume uma área).
    if (col.escopo === 'area') {
      const b = mapa && mapa.getBounds && mapa.getBounds();
      if (!b) return [];
      const sw = b.getSouthWest(), ne = b.getNorthEast();
      todos = todos.filter((a) => a.lat >= sw.lat() && a.lat <= ne.lat() && a.lng >= sw.lng() && a.lng <= ne.lng());
    }
    return todos.map((a) => ({ a, prox: proximas(a) })).filter((x) => x.prox.length).sort((x, y) => x.prox[0].distanciaM - y.prox[0].distanciaM).slice(0, MAX_PONTOS);
  }

  function limpar() {
    for (const p of pontos) { try { p.setMap(null); } catch (e) {} } pontos = [];
  }

  function desenhar() {
    limpar();
    if (!mapa || !raiz.google || !google.maps) return;
    for (const x of dados()) {
      const { a, prox } = x, p0 = prox[0];
      const m = new google.maps.Marker({
        position: { lat: a.lat, lng: a.lng }, map: mapa, zIndex: 60, clickable: false,
        title: `${nome(a)} · ${p0.estacao.nome} (${linhasTxt(p0.estacao)}) · ${P.fmtDist(p0.distanciaM)} em linha reta`,
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: COR[p0.faixa.id], fillOpacity: 0.95, strokeColor: '#fff', strokeWeight: 2 },
      });
      pontos.push(m);
    }
  }

  function iniciar() {
    const col = raiz.__TRILHOS_IMOVEIS__;
    if (!col || !raiz.__TRILHOS__ || iniciar.feito) return;
    iniciar.feito = true;
    col.aoMudar(desenhar);
    raiz.__TRILHOS__.aoMudarMapa((m) => {
      limpar();
      if (ouvinteIdle) { try { google.maps.event.removeListener(ouvinteIdle); } catch (e) {} ouvinteIdle = null; }
      mapa = m;
      // Em fontes por área, os pontos mudam quando o mapa para de mexer.
      if (col.escopo === 'area') ouvinteIdle = m.addListener('idle', () => { clearTimeout(tIdle); tIdle = setTimeout(desenhar, 400); });
      desenhar();
    });
  }

  raiz.TrilhosImoveis.camada = { iniciar, desenhar, _dados: dados };
  const espera = setInterval(() => { if (raiz.__TRILHOS_IMOVEIS__ && raiz.__TRILHOS__) { clearInterval(espera); iniciar(); } }, 500);
})(globalThis);
