// Mapa de calor próprio (OverlayView + canvas). Não depende da biblioteca "visualization" do Google, que os portais não carregam.
// Mostra concentração de REGISTROS por célula da grade; não é risco individual nem probabilidade de vitimização.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  let paleta = null;

  function criarPaleta() {
    const c = document.createElement('canvas'); c.width = 1; c.height = 256;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
    [[0, 'rgba(255,255,178,0)'], [0.15, '#ffffb2'], [0.4, '#fecc5c'], [0.6, '#fd8d3c'], [0.8, '#f03b20'], [1, '#bd0026']].forEach(([p, cor]) => g.addColorStop(p, cor));
    x.fillStyle = g; x.fillRect(0, 0, 1, 256);
    return x.getImageData(0, 0, 1, 256).data;
  }

  // dados: { celulas: [{lat, lng, n}], ref: número que equivale à intensidade máxima, passo: grau da célula }
  T.criarHeatmap = function criarHeatmap(map) {
    paleta = paleta || criarPaleta();
    class Overlay extends google.maps.OverlayView {
      constructor() { super(); this.dados = null; this.canvas = null; }
      onAdd() {
        this.canvas = document.createElement('canvas');
        this.canvas.style.cssText = 'position:absolute;pointer-events:none;';
        this.getPanes().overlayLayer.appendChild(this.canvas);
      }
      onRemove() { if (this.canvas) this.canvas.remove(); this.canvas = null; }
      draw() {
        const proj = this.getProjection(), b = map.getBounds();
        if (!proj || !b || !this.canvas) return;
        // área maior que a tela (40% de margem) para não aparecer vazio ao arrastar
        const sw0 = b.getSouthWest(), ne0 = b.getNorthEast();
        const dLat = (ne0.lat() - sw0.lat()) * 0.4, dLng = (ne0.lng() - sw0.lng()) * 0.4;
        const sw = proj.fromLatLngToDivPixel(new google.maps.LatLng(sw0.lat() - dLat, sw0.lng() - dLng));
        const ne = proj.fromLatLngToDivPixel(new google.maps.LatLng(ne0.lat() + dLat, ne0.lng() + dLng));
        const w = Math.min(4000, Math.max(1, Math.round(ne.x - sw.x))), h = Math.min(4000, Math.max(1, Math.round(sw.y - ne.y)));
        const cv = this.canvas; cv.style.left = sw.x + 'px'; cv.style.top = ne.y + 'px'; cv.style.width = w + 'px'; cv.style.height = h + 'px';
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.clearRect(0, 0, w, h);
        const d = this.dados; if (!d || !d.celulas.length) return;
        const p1 = proj.fromLatLngToDivPixel(new google.maps.LatLng(d.celulas[0].lat, d.celulas[0].lng));
        const p2 = proj.fromLatLngToDivPixel(new google.maps.LatLng(d.celulas[0].lat + d.passo, d.celulas[0].lng));
        const raio = Math.max(9, Math.min(70, Math.abs(p1.y - p2.y) * 1.4));
        const norte = ne0.lat() + dLat, sul = sw0.lat() - dLat, leste = ne0.lng() + dLng, oeste = sw0.lng() - dLng;
        for (const c of d.celulas) {
          if (c.lat > norte || c.lat < sul || c.lng > leste || c.lng < oeste) continue;
          const p = proj.fromLatLngToDivPixel(new google.maps.LatLng(c.lat, c.lng));
          const x = p.x - sw.x, y = p.y - ne.y;
          const a = Math.min(1, 0.04 + (c.n / d.ref) * 0.24); // baixo: as manchas se somam onde há muitas células vizinhas
          const g = ctx.createRadialGradient(x, y, 0, x, y, raio);
          g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.fillRect(x - raio, y - raio, raio * 2, raio * 2);
        }
        const img = ctx.getImageData(0, 0, w, h), px = img.data;
        for (let i = 3; i < px.length; i += 4) {
          const al = px[i]; if (!al) continue;
          const j = al * 4; px[i - 3] = paleta[j]; px[i - 2] = paleta[j + 1]; px[i - 1] = paleta[j + 2]; px[i] = Math.min(215, paleta[j + 3] * 0.7 + 10);
        }
        ctx.putImageData(img, 0, 0);
      }
    }
    const ov = new Overlay();
    return {
      mostrar(dados) { ov.dados = dados; if (!ov.getMap()) ov.setMap(map); else ov.draw(); },
      esconder() { ov.setMap(null); },
      redesenhar() { if (ov.getMap()) ov.draw(); },
      // cores da legenda (do mais fraco ao mais forte), alinhadas à paleta
      cores: ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'],
    };
  };
})(globalThis);
