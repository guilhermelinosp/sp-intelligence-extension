// Densidade por célula: cada célula da grade regular (0,001° ≈ 110 m; NÃO é quarteirão cadastral) é pintada conforme a densidade
// SUAVIZADA de registros ao redor (ver metrics.suavizar), em 5 faixas de escala logarítmica entre a mediana e o máximo da região. Overlay em canvas (milhares de células sem criar um polígono por célula).
// Mostra concentração de REGISTROS de boletins com coordenada; não é risco individual nem endereço.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const OPACIDADE = 0.2; // bem translúcido (pedido do usuário): ruas, demarcações e nomes do mapa continuam legíveis por baixo

  // dados: { grade: {nx, lat0, lon0, passo}, celulas: [{cell, n}] (densidade suavizada), cortes, bruto: [{cell, n}] (registros) }
  T.criarQuadras = function criarQuadras(map) {
    const M = T.metrics, CORES = M.INDICE.cores;
    const RGB = CORES.map((c) => (c ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : null));
    // Uma imagem nx × ny (1 pixel por célula, norte em cima) com a cor da classe; classe 0 fica transparente.
    function montarImagem(d) {
      const nx = d.grade.nx, ny = d.grade.ny, im = document.createElement('canvas'); im.width = nx; im.height = ny;
      const x = im.getContext('2d'), id = x.createImageData(nx, ny), p = id.data;
      for (let c = 1; c < CORES.length; c++) {
        const [r, g, b] = RGB[c];
        for (const cel of d.porClasse[c]) {
          const col = cel % nx, lin = (cel - col) / nx; if (lin >= ny) continue;
          const o = ((ny - 1 - lin) * nx + col) * 4; p[o] = r; p[o + 1] = g; p[o + 2] = b; p[o + 3] = 255;
        }
      }
      x.putImageData(id, 0, 0); return im;
    }
    class Overlay extends google.maps.OverlayView {
      constructor() { super(); this.dados = null; this.canvas = null; this.imagem = null; }
      onAdd() { this.canvas = document.createElement('canvas'); this.canvas.style.cssText = 'position:absolute;pointer-events:none;opacity:' + OPACIDADE + ';'; this.getPanes().overlayLayer.appendChild(this.canvas); }
      onRemove() { if (this.canvas) this.canvas.remove(); this.canvas = null; }
      draw() {
        const proj = this.getProjection(), b = map.getBounds(), d = this.dados;
        if (!proj || !b || !this.canvas) return;
        const sw0 = b.getSouthWest(), ne0 = b.getNorthEast();
        const dLat = (ne0.lat() - sw0.lat()) * 0.3, dLng = (ne0.lng() - sw0.lng()) * 0.3;
        const sul = sw0.lat() - dLat, norte = ne0.lat() + dLat, oeste = sw0.lng() - dLng, leste = ne0.lng() + dLng;
        const pSW = proj.fromLatLngToDivPixel(new google.maps.LatLng(sul, oeste)), pNE = proj.fromLatLngToDivPixel(new google.maps.LatLng(norte, leste));
        const w = Math.min(4000, Math.max(1, Math.round(pNE.x - pSW.x))), h = Math.min(4000, Math.max(1, Math.round(pSW.y - pNE.y)));
        const cv = this.canvas; cv.style.left = pSW.x + 'px'; cv.style.top = pNE.y + 'px'; cv.style.width = w + 'px'; cv.style.height = h + 'px';
        if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h;
        const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h);
        if (!d || !d.celulas.length) return;
        const g = d.grade, s = g.passo;
        // x é linear em longitude no Mercator; y varia, então projeta-se só a borda de cada linha visível.
        const kx = (pNE.x - pSW.x) / (leste - oeste);
        const colIni = Math.max(0, Math.floor((oeste - g.lon0) / s)), colFim = Math.floor((leste - g.lon0) / s);
        const linIni = Math.max(0, Math.floor((sul - g.lat0) / s)), linFim = Math.floor((norte - g.lat0) / s);
        const yLin = new Map();
        const yDe = (lin) => { let y = yLin.get(lin); if (y === undefined) { y = proj.fromLatLngToDivPixel(new google.maps.LatLng(g.lat0 + lin * s, g.lon0)).y - pNE.y; yLin.set(lin, y); } return y; };
        // Degradê: a grade inteira vira uma imagem de 1 pixel por célula (montada uma vez), ampliada com suavização bilinear (as
        // classes se misturam na passagem de uma para outra, sem degraus de quadrado) e um leve desfoque CSS. A transparência fica no canvas.
        const cI = Math.min(colIni, g.nx - 1), cF = Math.min(colFim, g.nx - 1), lI = Math.min(linIni, g.ny - 1), lF = Math.min(linFim, g.ny - 1);
        if (cF < colIni || lF < linIni) return;
        if (!this.imagem) this.imagem = montarImagem(d);
        const px = Math.max(0, Math.min(10, 0.45 * s * kx)); cv.style.filter = px > 0.5 ? 'blur(' + px.toFixed(1) + 'px)' : '';
        const dTopo = yDe(lF + 1);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.imagem, cI, g.ny - 1 - lF, cF - cI + 1, lF - lI + 1, (g.lon0 + cI * s - oeste) * kx, dTopo, (cF - cI + 1) * s * kx, yDe(lI) - dTopo);
      }
    }
    const ov = new Overlay();
    return {
      cores: CORES,
      mostrar(dados) {
        const porClasse = CORES.map(() => []); const porCelula = new Map(), porDensidade = new Map();
        for (const c of dados.celulas) { const k = M.classeDensidade(c.n, dados.cortes); if (k > 0) porClasse[k].push(c.cell); porDensidade.set(c.cell, c.n); } // classe 0 (abaixo da mediana) não é pintada
        for (const c of dados.bruto) porCelula.set(c.cell, c.n);
        ov.dados = { ...dados, porClasse, porCelula, porDensidade }; ov.imagem = null;
        if (!ov.getMap()) ov.setMap(map); else ov.draw();
      },
      esconder() { ov.setMap(null); },
      // Situação da célula que contém o ponto. cobertura: 'com_registro' | 'sem_registro' (dentro da área coberta, sem boletim
      // com coordenada) | 'fora' (fora da Região Metropolitana: sem informação) | 'desconhecida' (dados sem máscara). null sem dados.
      consultar(lat, lng) {
        const d = ov.dados; if (!d) return null;
        const g = d.grade, col = Math.floor((lng - g.lon0) / g.passo), lin = Math.floor((lat - g.lat0) / g.passo);
        const dentroDoRetangulo = col >= 0 && col < g.nx && lin >= 0 && lin < g.ny;
        const n = dentroDoRetangulo ? d.porCelula.get(lin * g.nx + col) || 0 : 0;
        const classe = dentroDoRetangulo ? M.classeDensidade(d.porDensidade.get(lin * g.nx + col) || 0, d.cortes) : -1;
        if (n > 0) return { cobertura: 'com_registro', n, classe };
        if (!g.cobertura) return { cobertura: 'desconhecida', n: 0, classe: -1 };
        return { cobertura: dentroDoRetangulo && M.celulaCoberta(g.cobertura, col, lin) ? 'sem_registro' : 'fora', n: 0, classe: dentroDoRetangulo ? classe : -1 };
      },
    };
  };
})(globalThis);
