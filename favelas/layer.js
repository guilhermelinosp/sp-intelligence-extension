// Camada "Favelas e Comunidades Urbanas" (IBGE, Censo 2022): polígonos roxos semitransparentes sobre o mapa do portal.
// Só camada no mapa (sem painel, legenda nem botão), sempre ligada, como o transporte e o crime. Dados estáticos: favelas/data/fcu.js
// (window.__FCU__, geometria SIMPLIFICADA só para o desenho; a original fica em fcu-original.geojson). Sem rede.
// A delimitação é territorial e NÃO indica risco: não deve ser lida como mapa de perigo (ver favelas/README.md).
//
// Interação: os polígonos NÃO são clicáveis. Polígono clicável do Google Maps engole o clique, o arrastar e o duplo clique do mapa do portal
// (medido na Loft: 0 cliques chegavam ao mapa dentro de um polígono). O tooltip vem, então, do `mousemove` do próprio mapa: um teste de ponto
// em polígono (bbox primeiro) decide o nome e o município, escritos no atributo `title` do contêiner do mapa (tooltip nativo do navegador).
(function (raiz) {
  'use strict';
  const ESTILO = { fillColor: '#6a1b9a', fillOpacity: 0.32, strokeColor: '#4a148c', strokeOpacity: 0.9, strokeWeight: 1.1, clickable: false };
  let ativo = null; // { map, dados, ouvintes, div, tituloOriginal, indice, atual }

  // Índice de busca: um item por feição, com caixa envolvente. Montado uma vez por mapa.
  function montarIndice(features) {
    const out = [];
    for (const f of features) {
      const polis = f.geometry && f.geometry.coordinates; if (!polis) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const poli of polis) for (const [x, y] of poli[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      out.push({ x0, x1, y0, y1, polis, nome: f.properties.nome, municipio: f.properties.municipio });
    }
    return out;
  }
  function noAnel(x, y, a) { // ray casting
    let d = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const xi = a[i][0], yi = a[i][1], xj = a[j][0], yj = a[j][1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d; }
    return d;
  }
  // Primeira feição que contém o ponto: dentro do exterior e fora de todos os furos do mesmo polígono.
  function achar(indice, x, y) {
    for (const it of indice) {
      if (x < it.x0 || x > it.x1 || y < it.y0 || y > it.y1) continue;
      for (const poli of it.polis) if (noAnel(x, y, poli[0]) && !poli.slice(1).some((f) => noAnel(x, y, f))) return it;
    }
    return null;
  }

  function desmontar() {
    const a = ativo; ativo = null;
    if (!a) return;
    for (const l of a.ouvintes) { try { l.remove(); } catch (e) {} }
    try { a.dados.setMap(null); } catch (e) {}
    try { if (a.div) a.div.title = a.tituloOriginal; } catch (e) {}
  }

  // O mesmo mapa não recria a camada; um mapa novo substitui a anterior. Falha da camada nunca derruba as outras.
  function iniciar(map) {
    if (!map || (ativo && ativo.map === map)) return;
    desmontar();
    try {
      const base = raiz.__FCU__;
      if (!base || !base.geojson || !Array.isArray(base.geojson.features) || !base.geojson.features.length) { console.warn('[trilhos-favelas] dados não encontrados (favelas/data/fcu.js não carregou)'); return; }
      const dados = new google.maps.Data({ map, style: ESTILO });
      dados.addGeoJson(base.geojson);
      const div = map.getDiv && map.getDiv();
      const a = { map, dados, ouvintes: [], div, tituloOriginal: div ? div.title : '', indice: montarIndice(base.geojson.features), atual: null };
      const mostrar = (texto) => { if (!div || a.atual === texto) return; a.atual = texto; div.title = texto === null ? a.tituloOriginal : texto; };
      a.ouvintes.push(map.addListener('mousemove', (e) => {
        const p = e && e.latLng; if (!p) return;
        const it = achar(a.indice, p.lng(), p.lat());
        mostrar(it ? (it.municipio ? it.nome + ' (' + it.municipio + ')' : String(it.nome)) : null);
      }));
      a.ouvintes.push(map.addListener('mouseout', () => mostrar(null)));
      ativo = a;
    } catch (e) { desmontar(); console.warn('[trilhos-favelas] falha ao iniciar', e); }
  }

  raiz.TrilhosFavelas = { iniciar, desmontar };
  const aguardar = setInterval(() => { if (raiz.__TRILHOS__) { clearInterval(aguardar); raiz.__TRILHOS__.aoMudarMapa(iniciar); } }, 500);
})(globalThis);
