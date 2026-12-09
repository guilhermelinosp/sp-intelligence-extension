// Índice por célula: cada célula da grade regular (0,001° ≈ 110 m; NÃO é quarteirão cadastral) é pintada conforme a razão
// entre seus registros e a MÉDIA das células com registro. Overlay em canvas (milhares de células sem criar um polígono por célula).
// Mostra concentração de REGISTROS de boletins com coordenada; não é risco individual nem endereço.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const OPACIDADE = 0.45; // translúcido: as ruas do mapa continuam visíveis por baixo; a borda da célula fica nítida

  // dados: { grade: {nx, lat0, lon0, passo}, celulas: [{cell, n}], media }
  T.criarQuadras = function criarQuadras(map) {
    const M = T.metrics, CORES = M.INDICE.cores;
    class Overlay extends google.maps.OverlayView {
      constructor() { super(); this.dados = null; this.canvas = null; }
      onAdd() { this.canvas = document.createElement('canvas'); this.canvas.style.cssText = 'position:absolute;pointer-events:none;'; this.getPanes().overlayLayer.appendChild(this.canvas); }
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
        // Com zoom suficiente, cada célula ganha uma borda fina; longe, só a cor.
        const borda = (g.passo * kx) >= 7;
        ctx.strokeStyle = 'rgba(60,60,60,0.55)'; ctx.lineWidth = 1;
        ctx.globalAlpha = OPACIDADE;
        for (let c = 0; c < CORES.length; c++) {
          ctx.fillStyle = CORES[c];
          for (const cel of d.porClasse[c]) {
            const col = cel % g.nx, lin = (cel - col) / g.nx;
            if (col < colIni || col > colFim || lin < linIni || lin > linFim) continue;
            const xa = (g.lon0 + col * s - oeste) * kx, xb = (g.lon0 + (col + 1) * s - oeste) * kx;
            const yb = yDe(lin), ya = yDe(lin + 1); // ya < yb (norte é menor y)
            const rx = Math.floor(xa), ry = Math.floor(ya), rw = Math.max(1, Math.ceil(xb - xa)), rh = Math.max(1, Math.ceil(yb - ya));
            ctx.fillRect(rx, ry, rw, rh);
            if (borda) ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
          }
        }
        ctx.globalAlpha = 1;
      }
    }
    const ov = new Overlay();
    return {
      cores: CORES,
      mostrar(dados) {
        const porClasse = [[], [], [], [], []]; const porCelula = new Map();
        for (const c of dados.celulas) { const k = M.classeIndice(c.n, dados.media); if (k >= 0) porClasse[k].push(c.cell); porCelula.set(c.cell, c.n); }
        ov.dados = { ...dados, porClasse, porCelula };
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
        if (n > 0) return { cobertura: 'com_registro', n, razao: d.media > 0 ? n / d.media : null, classe: M.classeIndice(n, d.media) };
        if (!g.cobertura) return { cobertura: 'desconhecida', n: 0, razao: null, classe: -1 };
        return { cobertura: dentroDoRetangulo && M.celulaCoberta(g.cobertura, col, lin) ? 'sem_registro' : 'fora', n: 0, razao: null, classe: -1 };
      },
    };
  };
})(globalThis);
