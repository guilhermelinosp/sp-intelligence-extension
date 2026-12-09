// Máscara de cobertura da grade: quais células são tocadas pelos polígonos dos municípios da RMSP.
// Calculada offline (varredura por linha), gravada em meta.grade.cobertura e consultada em tempo constante na extensão.
// Critério: a célula é "coberta" se algum de três cortes horizontais (borda sul, centro, borda norte) cruza um município
// dentro da faixa de longitude da célula. É inclusivo na fronteira e preciso até ~uma célula (≈ 110 m).

// feicoes: [{ poligonos: [[anelExterno, ...buracos]] }] com anéis [[lat, lng], ...]; grade: { passo, lat0, lon0, nx, ny }.
// Retorna { linIni, linhas }: linhas[lin - linIni] = [col0, col1, col0, col1, ...] (intervalos inclusivos, ordenados, sem sobreposição).
export function construirCobertura(feicoes, grade) {
  const { passo: s, lat0, lon0, nx, ny } = grade;
  const porLinha = new Map(); // lin -> [[c0, c1], ...]
  const add = (lin, c0, c1) => { c0 = Math.max(0, c0); c1 = Math.min(nx - 1, c1); if (c1 < c0) return; (porLinha.get(lin) || porLinha.set(lin, []).get(lin)).push([c0, c1]); };
  for (const f of feicoes) {
    for (const poly of f.poligonos) {
      let la0 = Infinity, la1 = -Infinity;
      for (const anel of poly) for (const [la] of anel) { if (la < la0) la0 = la; if (la > la1) la1 = la; }
      const linMin = Math.max(0, Math.floor((la0 - lat0) / s) - 1), linMax = Math.min(ny - 1, Math.floor((la1 - lat0) / s) + 1);
      for (let lin = linMin; lin <= linMax; lin++) {
        for (const y of [lat0 + lin * s, lat0 + (lin + 0.5) * s, lat0 + (lin + 1) * s]) {
          const xs = [];
          for (const anel of poly) {
            for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
              const [yi, xi] = anel[i], [yj, xj] = anel[j];
              if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
            }
          }
          xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) add(lin, Math.floor((xs[k] - lon0) / s), Math.floor((xs[k + 1] - lon0) / s));
        }
      }
    }
  }
  const lins = [...porLinha.keys()].sort((a, b) => a - b);
  if (!lins.length) return { linIni: 0, linhas: [] };
  const linIni = lins[0], linhas = new Array(lins[lins.length - 1] - linIni + 1).fill(null).map(() => []);
  for (const lin of lins) {
    const rs = porLinha.get(lin).sort((a, b) => a[0] - b[0]); const out = [];
    for (const [a, b] of rs) { const u = out[out.length - 1]; if (u && a <= u[1] + 1) u[1] = Math.max(u[1], b); else out.push([a, b]); }
    linhas[lin - linIni] = out.flat();
  }
  return { linIni, linhas };
}
