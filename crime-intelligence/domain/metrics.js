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

  // Peso de DANO por categoria, no espírito do Cambridge Crime Harm Index (Sherman, Neyroud e Neyroud, 2016): cada registro vale a
  // gravidade da categoria, medida pela PENA MÍNIMA em abstrato do Código Penal (dado público, reproduzível). Furto simples = 1.
  // Aproximação por categoria SSP: não distingue qualificadoras/majorantes (um roubo com arma ou concurso de pessoas pesa o mesmo que
  // o simples) e pena mínima não é dano social medido: é uma convenção transparente, não validada com especialistas.
  //  furto (art. 155): 1 ano | roubo (art. 157): 4 anos | latrocínio (art. 157 §3º II): 20 anos | homicídio doloso (art. 121): 6 anos |
  //  homicídio culposo (art. 121 §3º): 1 ano | tentativa de homicídio (art. 14 p.u.: 6 anos reduzidos em 2/3): 2 anos |
  //  lesão corporal dolosa (art. 129): 3 meses | lesão seguida de morte (art. 129 §3º): 4 anos.
  // Sem peso (ficam fora do mapa): estupro e estupro de vulnerável (sem coordenada pública), morte suspeita e morte por intervenção
  // policial (sem tipo penal único).
  const PENA_MINIMA_DIAS = {
    furto_outros: 365, furto_carga: 365, furto_veiculo: 365,
    roubo_outros: 1460, roubo_carga: 1460, roubo_veiculo: 1460, latrocinio: 7300,
    homicidio_doloso: 2190, homicidio_culposo: 365, tentativa_homicidio: 730,
    lesao_dolosa: 90, lesao_seguida_morte: 1460,
  };
  const PESO_DANO = Object.fromEntries(Object.entries(PENA_MINIMA_DIAS).map(([f, d]) => [f, d / 365]));

  // Grade: soma por célula na faixa de meses. grade = {folha:{cell:[],mes:[],n:[]}}; filtro(celula)->bool opcional.
  // pesos (opcional) = {folha: peso}: cada registro vale o peso da sua folha e folha sem peso é ignorada; sem pesos, cada registro vale 1.
  function agregarGrade(grade, folhas, ini, fim, filtro, pesos) {
    const porCelula = new Map(); let total = 0; const porFolha = {};
    for (const f of folhas) {
      const g = grade[f]; if (!g) continue;
      const w = pesos ? pesos[f] : 1; if (!w) continue;
      let t = 0;
      for (let i = 0; i < g.cell.length; i++) {
        const m = g.mes[i]; if (m < ini || m > fim) continue;
        const c = g.cell[i]; if (filtro && !filtro(c)) continue;
        porCelula.set(c, (porCelula.get(c) || 0) + g.n[i] * w); t += g.n[i] * w;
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

  // Densidade suavizada e classes em escala log (substitui a razão registro/média, que enganava: 55% das células têm 1 só registro
  // e ficavam "verde, abaixo da média"; um ponto repetido, como uma estação, virava a célula mais quente).
  //  1. teto: cada célula é limitada ao percentil `teto` (0,999) das células com registro (com 0,99 o topo do centro ficava achatado): um endereço que concentra boletins
  //     (delegacia, estação, shopping) não vira, sozinho, uma "região";
  //  2. suavização: cada registro é espalhado nas células vizinhas (núcleo gaussiano, raio `raio` células, 0,001° ≈ 110 m): o valor
  //     da célula passa a ser a densidade ao redor (≈ 330 m), menos ruído de célula a célula e regiões contínuas;
  //  3. escala LOGARÍTMICA: abaixo da mediana (sem cor), depois 5 faixas de largura igual em log entre a mediana e o máximo da região.
  //     Por percentil (versão anterior) o centro inteiro caía no 1% do topo e ficava todo vinho, sem contraste interno; em escala log o
  //     centro se espalha entre laranja, vermelho e vinho (a densidade do centro é dezenas de vezes a mediana).
  // É posição RELATIVA à própria região (RMSP) no período, não risco absoluto nem por habitante: o centro concentra muito mais registros
  // porque recebe milhões de pessoas por dia. Sem registro por perto = sem cor (não é "seguro").
  const INDICE = {
    base: 0.5, faixas: 5, // piso = percentil 50 dos valores suavizados; teto = o máximo (já limitado pelo teto por célula e pela suavização)
    cores: [null, '#fff7a8', '#ffd633', '#fd8d3c', '#e31a1c', '#7f0000'], // mapa de temperatura: sem cor | amarelo claro | amarelo | laranja | vermelho | vinho (sem verde, que sugeriria "seguro")
    rotulos: ['sem cor (abaixo da mediana da região)', 'amarelo claro', 'amarelo', 'laranja', 'vermelho', 'vinho (faixa mais alta)'],
  };
  function suavizar(porCelula, nx, { raio = 3, teto = 0.999 } = {}) {
    const out = new Map(); if (!porCelula.size) return out;
    const limite = percentil(Array.from(porCelula.values()), teto);
    const pesos = [], sig = raio / 2;
    for (let dy = -raio; dy <= raio; dy++) for (let dx = -raio; dx <= raio; dx++) pesos.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig))]);
    for (const [c, n] of porCelula) {
      const col = c % nx, lin = (c - col) / nx, v = Math.min(n, limite);
      for (const [dx, dy, k] of pesos) {
        const cc = col + dx, ll = lin + dy; if (cc < 0 || cc >= nx || ll < 0) continue;
        const id = ll * nx + cc; out.set(id, (out.get(id) || 0) + v * k);
      }
    }
    return out;
  }
  // Cortes (valor mínimo das classes 1..5): INDICE.faixas faixas de largura igual em log entre o percentil INDICE.base e o máximo.
  // Sem faixa possível (vazio, piso 0 ou máximo igual ao piso) devolve cortes iguais ao piso: tudo acima vira a classe mais alta.
  function cortesDensidade(suave) {
    const v = Array.from(suave.values()); if (!v.length) return [];
    const lo = percentil(v, INDICE.base); let hi = 0; for (const x of v) if (x > hi) hi = x;
    if (!(lo > 0 && hi > lo)) return Array.from({ length: INDICE.faixas }, () => lo);
    return Array.from({ length: INDICE.faixas }, (_, k) => lo * Math.pow(hi / lo, k / INDICE.faixas));
  }
  // Classe 0..5 de uma densidade; -1 sem valor ou sem cortes (sem dado).
  function classeDensidade(valor, cortes) {
    if (valor == null || !isFinite(valor) || !cortes || !cortes.length) return -1;
    return classeDe(valor, cortes);
  }

  const api = { PENA_MINIMA_DIAS, PESO_DANO, celulaCoberta, agruparGrade, suavizar, cortesDensidade, classeDensidade, INDICE, PERIODOS, janela, janelaAnterior, somaFaixa, variacaoPercentual, taxaPor100mil, populacaoDoPeriodo, folhasDe, idxDoMes, totalFeicao, agregarGrade, celulaGeo, percentil, quebras, classeDe };
  raiz.TrilhosCrime = raiz.TrilhosCrime || {};
  raiz.TrilhosCrime.metrics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
