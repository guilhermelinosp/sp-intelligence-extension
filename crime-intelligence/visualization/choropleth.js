// Mapa por regiões (coroplético) com polígonos oficiais (IBGE: municípios; GeoSampa: distritos de São Paulo).
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});

  // Google exige buracos com enrolamento oposto ao anel externo.
  const areaAssinada = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][1] - r[i][1]) * (r[j][0] + r[i][0]); return s; };
  const orientar = (ring, positivo) => { const a = areaAssinada(ring) > 0; return a === positivo ? ring : ring.slice().reverse(); };
  T.orientarAnel = orientar;

  T.criarCoropletico = function criarCoropletico(map) {
    const CORES = T.metrics.INDICE.cores; // mesma escala do índice por quarteirão (razão à média)
    let poligonos = []; // {cd, nome, shape}
    let aoSelecionar = null, selecionado = null;
    function limpar() { for (const p of poligonos) p.shape.setMap(null); poligonos = []; selecionado = null; }
    return {
      cores: CORES,
      // feicoes: [{cd, nome, poligonos}], corDe(feicao) -> classe 0..4 do índice ou -1 (sem dado)
      desenhar(feicoes, corDe, selecionar) {
        limpar(); aoSelecionar = selecionar;
        for (const f of feicoes) {
          const cls = corDe(f);
          for (const poly of f.poligonos) {
            const paths = poly.map((anel, i) => orientar(anel, i === 0).map(([lat, lng]) => ({ lat, lng })));
            const shape = new google.maps.Polygon({
              map, paths, clickable: true, zIndex: 5,
              strokeColor: '#444', strokeOpacity: 0.8, strokeWeight: 1,
              fillColor: cls < 0 ? '#bbb' : CORES[cls], fillOpacity: cls < 0 ? 0.15 : 0.8,
            });
            shape.addListener('click', () => { selecionado = f.cd; poligonos.forEach((p) => p.shape.setOptions({ strokeWeight: p.cd === selecionado ? 3 : 1 })); if (aoSelecionar) aoSelecionar(f); });
            poligonos.push({ cd: f.cd, nome: f.nome, shape });
          }
        }
      },
      limpar,
    };
  };
})(globalThis);
