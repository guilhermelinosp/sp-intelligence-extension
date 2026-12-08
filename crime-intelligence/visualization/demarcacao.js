// Demarcação de regiões: contorno e nome de municípios (IBGE) e distritos de São Paulo (GeoSampa).
// Independente da camada de crime: só desenha limites e rótulos, sem preencher (não bloqueia cliques do portal).
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const ESTILO = {
    municipios: { cor: '#1a3d8f', peso: 2.4, zoomRotulo: 10 },
    distritos: { cor: '#6a1b9a', peso: 1.6, zoomRotulo: 12 },
  };

  // Centroide (fórmula do polígono) do maior anel externo, em [lat,lng].
  function centroide(poligonos) {
    let melhor = null, areaMax = -1;
    for (const p of poligonos) {
      const r = p[0]; let a = 0, cx = 0, cy = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][1] * r[i][0] - r[i][1] * r[j][0]; a += f; cx += (r[j][1] + r[i][1]) * f; cy += (r[j][0] + r[i][0]) * f; }
      const area = Math.abs(a / 2); if (area > areaMax) { areaMax = area; melhor = a ? { lat: cy / (3 * a), lng: cx / (3 * a) } : { lat: r[0][0], lng: r[0][1] }; }
    }
    return melhor;
  }

  T.criarDemarcacao = function criarDemarcacao(map) {
    let formas = [], rotulos = [], ouvinte = null;
    function limpar() {
      for (const s of formas) s.setMap(null); for (const m of rotulos) m.setMap(null);
      formas = []; rotulos = [];
      if (ouvinte) { google.maps.event.removeListener(ouvinte); ouvinte = null; }
    }
    return {
      limpar,
      // feicoes: [{nome, poligonos}]; nivel: 'municipios' | 'distritos'
      mostrar(feicoes, nivel) {
        limpar();
        const e = ESTILO[nivel];
        for (const f of feicoes) {
          for (const poly of f.poligonos) {
            const paths = poly.map((anel, i) => T.orientarAnel(anel, i === 0).map(([lat, lng]) => ({ lat, lng })));
            formas.push(new google.maps.Polygon({ map, paths, clickable: false, zIndex: 4, strokeColor: e.cor, strokeOpacity: 0.9, strokeWeight: e.peso, fillOpacity: 0 }));
          }
          const c = centroide(f.poligonos);
          if (c) rotulos.push(new google.maps.Marker({ position: c, clickable: false, optimized: false, zIndex: 6, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 0 }, label: { text: f.nome, color: e.cor, fontSize: '11px', fontWeight: '700' } }));
        }
        const aplicar = () => { const v = map.getZoom() >= e.zoomRotulo; for (const m of rotulos) m.setMap(v ? map : null); };
        ouvinte = map.addListener('zoom_changed', aplicar); aplicar();
      },
    };
  };
})(globalThis);
