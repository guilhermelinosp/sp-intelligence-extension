// Crime Intelligence, domínio: cálculos puros (sem DOM, sem Google Maps). Funciona na extensão e em Node (testes).
(function (raiz) {
  'use strict';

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

  const api = { PERIODOS, janela, janelaAnterior, somaFaixa, variacaoPercentual, taxaPor100mil, populacaoDoPeriodo, folhasDe, idxDoMes, totalFeicao, agregarGrade, celulaGeo, percentil, quebras, classeDe };
  raiz.TrilhosCrime = raiz.TrilhosCrime || {};
  raiz.TrilhosCrime.metrics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
