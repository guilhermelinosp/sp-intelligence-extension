// Crime Intelligence, domínio: cálculos puros (sem DOM, sem Google Maps). Funciona na extensão e em Node (testes).
(function (raiz) {
  'use strict';
  try { raiz.performance.mark('trilhos:crime-inicio'); } catch (e) {} // medição: início da carga dos scripts de crime (antes de base.js)

  // meses = quantidade de meses da janela; "30 dias" = 1 mês (os dados são mensais).
  const PERIODOS = [
    { id: '30d', meses: 1, rotulo: '30 dias' },
    { id: '90d', meses: 3, rotulo: '90 dias' },
    { id: '6m', meses: 6, rotulo: '6 meses' },
    { id: '12m', meses: 12, rotulo: '12 meses' },
    { id: '3a', meses: 36, rotulo: '3 anos' },
    { id: '5a', meses: 60, rotulo: '5 anos' },
  ];

  // Janela efetiva: o último mês dos dados é o fim; o início é limitado ao primeiro mês disponível.
  // Retorna {ini, fim, meses, completo} (índices inclusivos). completo=false quando o histórico é menor que o pedido.
  function janela(totalMeses, meses) {
    const fim = totalMeses - 1;
    const ini = Math.max(0, fim - meses + 1);
    return { ini, fim, meses: fim - ini + 1, completo: fim - ini + 1 === meses };
  }
  // Período imediatamente anterior, de mesma duração. null se não houver histórico suficiente (para não comparar janelas desiguais).
  function janelaAnterior(totalMeses, meses) {
    const fim = totalMeses - 1 - meses;
    const ini = fim - meses + 1;
    return ini < 0 ? null : { ini, fim, meses, completo: true };
  }
  const somaFaixa = (arr, ini, fim) => { let s = 0; if (!arr) return 0; for (let i = ini; i <= fim; i++) s += arr[i] || 0; return s; };

  // Variação percentual. null quando a base é zero (não existe percentual definido) ou ausente.
  function variacaoPercentual(atual, anterior) {
    if (anterior == null || atual == null || anterior === 0) return null;
    return ((atual - anterior) / anterior) * 100;
  }
  // Taxa por 100 mil habitantes. null sem denominador válido.
  function taxaPor100mil(registros, populacao) {
    if (registros == null || !populacao || populacao <= 0) return null;
    return (registros / populacao) * 100000;
  }
  // População oficial do ano FINAL do período. Sem população oficial para o ano => null (a taxa não é calculada).
  function populacaoDoPeriodo(pop, anoBase, idxFim) {
    if (!pop) return null;
    const ano = String(anoBase + Math.floor(idxFim / 12));
    return pop[ano] != null ? { valor: pop[ano], ano } : null;
  }

  // Folhas selecionadas a partir de ids de grupos (ou de folhas avulsas).
  function folhasDe(meta, selecionados) {
    const out = new Set();
    for (const id of selecionados) {
      const g = meta.categorias.grupos.find((x) => x.id === id);
      if (g) g.folhas.forEach((f) => out.add(f));
      else if (meta.categorias.folhas.some((f) => f.id === id)) out.add(id);
    }
    return out;
  }
  const idxDoMes = (idx, anoBase) => ({ ano: anoBase + Math.floor(idx / 12), mes: (idx % 12) + 1 });

  // Soma mensal de uma feição (município/distrito) para as folhas dadas: retorna total na faixa.
  function totalFeicao(feicao, folhas, ini, fim) {
    let s = 0;
    for (const f of folhas) s += somaFaixa(feicao.c[f], ini, fim);
    return s;
  }

  // Grade: soma por célula na faixa de meses. grade = {folha:{cell:[],mes:[],n:[]}}; filtro(celula)->bool opcional.
  function agregarGrade(grade, folhas, ini, fim, filtro) {
    const porCelula = new Map(); let total = 0; const porFolha = {};
    for (const f of folhas) {
      const g = grade[f]; if (!g) continue;
      let t = 0;
      for (let i = 0; i < g.cell.length; i++) {
        const m = g.mes[i]; if (m < ini || m > fim) continue;
        const c = g.cell[i]; if (filtro && !filtro(c)) continue;
        porCelula.set(c, (porCelula.get(c) || 0) + g.n[i]); t += g.n[i];
      }
      porFolha[f] = t; total += t;
    }
    return { porCelula, total, porFolha };
  }
  // Centro [lat, lng] e limites de uma célula da grade.
  function celulaGeo(gradeMeta, cell) {
    const col = cell % gradeMeta.nx, lin = Math.floor(cell / gradeMeta.nx);
    const s = gradeMeta.passo;
    const lat0 = gradeMeta.lat0 + lin * s, lon0 = gradeMeta.lon0 + col * s;
    return { lat: lat0 + s / 2, lng: lon0 + s / 2, sul: lat0, oeste: lon0, norte: lat0 + s, leste: lon0 + s };
  }
  // Percentil (0..1) de valores numéricos; 0 se vazio.
  function percentil(valores, p) {
    if (!valores.length) return 0;
    const v = Array.from(valores).sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.floor(p * v.length))];
  }
  // Limites de classes por quantis (n classes); remove limites repetidos.
  function quebras(valores, n) {
    const v = valores.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return [];
    const out = [];
    for (let i = 1; i < n; i++) { const q = v[Math.min(v.length - 1, Math.floor((i / n) * v.length))]; if (!out.length || q > out[out.length - 1]) out.push(q); }
    return out;
  }
  const classeDe = (valor, cortes) => { let c = 0; while (c < cortes.length && valor >= cortes[c]) c++; return c; };

  // Agrupa a grade em células maiores (fator inteiro: 5 = 0,001° -> 0,005°). Mesmo formato de agregarGrade espera.
  // Retorna { grade, meta }, com meta no formato de meta.grade. As células ficam alinhadas à origem (lat0/lon0).
  function agruparGrade(grade, gradeMeta, fator) {
    const nx2 = Math.ceil(gradeMeta.nx / fator), ny2 = Math.ceil(gradeMeta.ny / fator);
    const out = {};
    for (const [folha, g] of Object.entries(grade)) {
      const acc = new Map();
      for (let i = 0; i < g.cell.length; i++) {
        const col = g.cell[i] % gradeMeta.nx, lin = Math.floor(g.cell[i] / gradeMeta.nx);
        const c = Math.floor(lin / fator) * nx2 + Math.floor(col / fator), k = c * 64 + g.mes[i];
        acc.set(k, (acc.get(k) || 0) + g.n[i]);
      }
      const chaves = [...acc.keys()].sort((a, b) => a - b);
      out[folha] = { cell: chaves.map((k) => Math.floor(k / 64)), mes: chaves.map((k) => k % 64), n: chaves.map((k) => acc.get(k)) };
    }
    return { grade: out, meta: { ...gradeMeta, passo: gradeMeta.passo * fator, nx: nx2, ny: ny2 } };
  }

  // A célula (col, lin) está dentro da cobertura geográfica (máscara de tools/crime/cobertura.mjs)? false sem máscara.
  function celulaCoberta(cob, col, lin) {
    if (!cob || !cob.linhas) return false;
    const r = cob.linhas[lin - cob.linIni]; if (!r) return false;
    for (let i = 0; i + 1 < r.length; i += 2) if (col >= r[i] && col <= r[i + 1]) return true;
    return false;
  }

  // Índice relativo à média: razão = valor / media. Classes: 0 < 0,5x | 1 0,5-1x | 2 1-2x | 3 2-4x | 4 >= 4x.
  // Sem média válida (>0) ou sem valor, devolve -1 (sem dado): zero registros NÃO é o mesmo que ausência de dado.
  const INDICE = {
    limites: [0.5, 1, 2, 4],
    cores: ['#1a9850', '#a6d96a', '#fee08b', '#f46d43', '#a50026'], // do abaixo da média (verde) ao muito acima (vinho)
    rotulos: ['abaixo de 0,5× a média', '0,5× a 1× a média', '1× a 2× a média', '2× a 4× a média', '4× a média ou mais'],
  };
  function classeIndice(valor, media) {
    if (valor == null || !isFinite(valor) || !media || !isFinite(media) || media <= 0) return -1;
    return classeDe(valor / media, INDICE.limites);
  }
  // Média das células com pelo menos um registro (0 se vazio).
  function mediaCelulas(porCelula) {
    let s = 0, n = 0;
    for (const v of porCelula.values()) { if (v > 0) { s += v; n++; } }
    return n ? s / n : 0;
  }

  const api = { celulaCoberta, agruparGrade, classeIndice, mediaCelulas, INDICE, PERIODOS, janela, janelaAnterior, somaFaixa, variacaoPercentual, taxaPor100mil, populacaoDoPeriodo, folhasDe, idxDoMes, totalFeicao, agregarGrade, celulaGeo, percentil, quebras, classeDe };
  raiz.TrilhosCrime = raiz.TrilhosCrime || {};
  raiz.TrilhosCrime.metrics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
