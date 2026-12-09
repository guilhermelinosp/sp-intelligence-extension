// Controlador da camada Crime Intelligence: junta dados, filtros, mapa (células, heatmap, regiões) e painel.
// Reutiliza o mapa já localizado pelo módulo de transporte (window.__TRILHOS__).
//
// Ciclo de vida: cada mapa recebido inicia uma "geração". Trabalho assíncrono de uma geração antiga é descartado
// (nunca altera o estado da mais recente); iniciar o mesmo mapa de novo não faz nada; falhas tentam de novo.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const M = T.metrics;
  const CHAVE = 'trilhos-crime-config-v4';
  const MAX_TENTATIVAS = 3;
  const estado = { ligado: true, modo: 'quadras', nivel: 'municipios', grupos: new Set(['roubos']), periodo: '90d' };
  try { const s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (s) { Object.assign(estado, { ligado: s.ligado !== false, modo: s.modo || estado.modo, nivel: s.nivel || estado.nivel, periodo: s.periodo || estado.periodo }); if (Array.isArray(s.grupos)) estado.grupos = new Set(s.grupos); } } catch (e) {}
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ ...estado, grupos: [...estado.grupos] })); } catch (e) {} };

  let meta = null, painel = null, ativo = null, mapaAlvo = null, gen = 0, seq = 0, tentativas = 0, tRetry = null, selecionadoCd = null, ctxGrade = null, grossa = null, ultimaChaveVisivel = null, tIdle = null;
  // ativo = { map, heat, quadras, coro, ouvintes: [] } — tudo que pertence ao mapa atual.
  const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
  const fmt1 = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const fmt2 = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const nomeFolha = (id) => (meta.categorias.folhas.find((f) => f.id === id) || { nome: id }).nome;
  const anoBase = () => +meta.janela.inicio.slice(0, 4);
  const rotuloMes = (i) => { const [a, m] = meta.janela.meses[i].split('-'); return `${m}/${a}`; };
  const itensIndice = () => M.INDICE.cores.map((cor, i) => ({ cor, texto: M.INDICE.rotulos[i] }));

  function gruposDaUi() {
    const g = meta.categorias.grupos.map((x) => ({ id: x.id, nome: x.nome, dica: x.id === 'sexuais' ? 'Sem coordenadas públicas: disponível só em Regiões, por município.' : '' }));
    const emGrupo = new Set(meta.categorias.grupos.flatMap((x) => x.folhas));
    for (const f of meta.categorias.folhas) if (!emGrupo.has(f.id) && f.total > 0) g.push({ id: f.id, nome: f.nome, dica: f.semCoordenada ? 'Sem coordenadas públicas.' : '' });
    return g;
  }

  // Indicadores de um conjunto: cur/prev = {total, porFolha}
  function montarInfo({ titulo, J, cur, prev, taxa, taxaMotivo, densidade, notas }) {
    const dist = Object.entries(cur.porFolha).filter(([, n]) => n > 0).map(([id, n]) => ({ nome: nomeFolha(id), n })).sort((a, b) => b.n - a.n);
    return { titulo, janelaTexto: `${rotuloMes(J.ini)} a ${rotuloMes(J.fim)}`, total: cur.total, anterior: prev ? prev.total : null, variacao: prev ? M.variacaoPercentual(cur.total, prev.total) : null, distribuicao: dist, taxa, taxaMotivo, densidade, notas };
  }
  const notasComuns = (J) => (J.fim === meta.janela.meses.length - 1 ? ['O último mês disponível (' + rotuloMes(J.fim) + ') pode estar incompleto por atraso de registro dos boletins.'] : []);
  const vazio = (titulo) => ({ titulo, janelaTexto: '', total: 0, anterior: null, variacao: null, distribuicao: [], notas: [] });

  function escondeTudo(a) { a.heat.esconder(); a.quadras.esconder(); a.coro.limpar(); }

  async function atualizar() {
    const a = ativo; if (!painel || !a) return;
    const meu = ++seq; salvar(); painel.sincronizar();
    const obsoleto = () => meu !== seq || a !== ativo;
    ultimaChaveVisivel = null; ctxGrade = null; painel.setCelula(null);
    if (!estado.ligado) { escondeTudo(a); painel.setIndicadores(null); painel.setLegenda(null); return; }
    const P = M.PERIODOS.find((p) => p.id === estado.periodo) || M.PERIODOS[1];
    const total = meta.janela.meses.length;
    const J = M.janela(total, P.meses), JA = M.janelaAnterior(total, P.meses);
    const folhas = [...M.folhasDe(meta, estado.grupos)];
    if (!folhas.length) { escondeTudo(a); painel.setIndicadores(vazio('Nenhuma categoria selecionada')); painel.setLegenda(null); return; }
    const espaciais = folhas.filter((f) => !(meta.categorias.folhas.find((x) => x.id === f) || {}).semCoordenada);
    const semCoord = folhas.filter((f) => !espaciais.includes(f));
    try {
      if (estado.modo === 'quadras' || estado.modo === 'heatmap') {
        a.coro.limpar();
        const grade = await T.carregar('grade'); if (obsoleto()) return;
        if (estado.modo === 'quadras') {
          a.heat.esconder();
          const agg = M.agregarGrade(grade, espaciais, J.ini, J.fim);
          const media = M.mediaCelulas(agg.porCelula);
          a.quadras.mostrar({ grade: meta.grade, celulas: [...agg.porCelula].map(([cell, n]) => ({ cell, n })), media });
          painel.setLegenda({ titulo: 'Índice por célula de ≈ 110 m (registros ÷ média)', itens: itensIndice(), rodape: media ? `Média: ${fmt1(media)} registros por célula que teve registro no período, em toda a Grande SP. As células são uma grade regular de ≈ 110 m, não os quarteirões reais. Sem cor = nenhum registro com coordenada. Clique no mapa para ver uma célula.` : 'Sem registros com coordenada neste período.' });
        } else {
          a.quadras.esconder();
          grossa = grossa || M.agruparGrade(grade, meta.grade, 5);
          const agg = M.agregarGrade(grossa.grade, espaciais, J.ini, J.fim);
          const celulas = [...agg.porCelula].map(([c, n]) => { const g = M.celulaGeo(grossa.meta, c); return { lat: g.lat, lng: g.lng, n }; });
          const ref = Math.max(1, M.percentil(celulas.map((c) => c.n), 0.95));
          a.heat.mostrar({ celulas, ref, passo: grossa.meta.passo });
          painel.setLegenda({ titulo: 'Concentração de registros', cores: a.heat.cores, min: 'menos', max: `mais (≥ ${fmt(ref)} por célula)`, rodape: 'Célula de ≈ 550 m; intensidade relativa ao percentil 95 do período. Não é mapa de risco.' });
        }
        ctxGrade = { grade, espaciais, semCoord, J, JA };
        atualizarVisivel();
      } else {
        a.heat.esconder(); a.quadras.esconder();
        const fonte = await T.carregar(estado.nivel === 'municipios' ? 'municipios' : 'distritos'); if (obsoleto()) return;
        const feicoes = fonte.features, mun = estado.nivel === 'municipios';
        const totalDe = (f) => M.totalFeicao(f, folhas, J.ini, J.fim);
        const valorDe = (f) => { const t = totalDe(f); if (mun) { const p = M.populacaoDoPeriodo(f.pop, anoBase(), J.fim); return M.taxaPor100mil(t, p && p.valor); } return f.areaKm2 ? t / f.areaKm2 : null; };
        // Referência = média da própria área (taxa agregada dos municípios; densidade agregada dos distritos).
        let somaT = 0, somaD = 0;
        for (const f of feicoes) { const p = mun ? M.populacaoDoPeriodo(f.pop, anoBase(), J.fim) : null; if (mun ? p : f.areaKm2) { somaT += totalDe(f); somaD += mun ? p.valor : f.areaKm2; } }
        const ref = mun ? M.taxaPor100mil(somaT, somaD) : somaD ? somaT / somaD : null;
        a.coro.desenhar(feicoes, (f) => M.classeIndice(valorDe(f), ref), (f) => { selecionadoCd = f.cd; resumoRegioes(fonte, folhas, semCoord, J, JA); });
        painel.setLegenda({ titulo: (mun ? 'Registros por 100 mil hab.' : 'Registros por km²') + ' ÷ média', itens: itensIndice(), rodape: (ref != null ? `Média da área: ${fmt1(ref)} ${mun ? 'por 100 mil hab.' : 'por km² (só boletins com coordenada)'}. ` : '') + 'Cinza = sem dado comparável. Clique numa região para ver os indicadores dela.' });
        if (!feicoes.some((f) => f.cd === selecionadoCd)) selecionadoCd = null;
        resumoRegioes(fonte, folhas, semCoord, J, JA);
      }
    } catch (e) { if (!obsoleto()) painel.setIndicadores({ ...vazio('Falha ao carregar dados'), janelaTexto: String(e.message || e) }); }
  }

  // Indicadores da área visível (grade). Só recalcula se a área ou os filtros mudaram.
  function atualizarVisivel() {
    const a = ativo;
    if (!a || !ctxGrade || estado.modo === 'regioes' || !estado.ligado) return;
    const b = a.map.getBounds(); if (!b) return;
    const sw = b.getSouthWest(), ne = b.getNorthEast();
    const chave = [sw.lat(), sw.lng(), ne.lat(), ne.lng()].map((x) => x.toFixed(4)).join(',');
    if (chave === ultimaChaveVisivel) return;
    ultimaChaveVisivel = chave;
    const filtro = (c) => { const g = M.celulaGeo(meta.grade, c); return g.lat >= sw.lat() && g.lat <= ne.lat() && g.lng >= sw.lng() && g.lng <= ne.lng(); };
    const { grade, espaciais, semCoord, J, JA } = ctxGrade;
    const cur = M.agregarGrade(grade, espaciais, J.ini, J.fim, filtro), prev = JA ? M.agregarGrade(grade, espaciais, JA.ini, JA.fim, filtro) : null;
    const folhasMeta = espaciais.map((id) => meta.categorias.folhas.find((f) => f.id === id));
    const tot = folhasMeta.reduce((s, f) => s + f.total, 0), nag = folhasMeta.reduce((s, f) => s + f.naGrade, 0);
    const notas = [...notasComuns(J), `Usa só boletins com coordenada válida (${tot ? fmt1((nag / tot) * 100) : '0'}% dos registros nas categorias selecionadas). Coordenadas de alguns boletins são aproximadas (ex.: endereço da delegacia), o que concentra registros em poucas células.`];
    if (semCoord.length) notas.push('Crimes sexuais não têm coordenada pública e não aparecem aqui. Use Regiões > Municípios.');
    painel.setIndicadores(montarInfo({ titulo: 'Área visível no mapa', J, cur, prev, taxa: null, taxaMotivo: 'Taxa por 100 mil não se aplica à área visível (sem população compatível). Veja em Regiões > Municípios.', notas }));
  }

  function aoClicarNoMapa(ev) {
    const a = ativo;
    if (!a || !estado.ligado || estado.modo !== 'quadras' || !ev || !ev.latLng || !painel) return;
    const r = a.quadras.consultar(ev.latLng.lat(), ev.latLng.lng());
    if (!r) return;
    if (r.cobertura === 'fora') { painel.setCelula('Fora da área coberta pelos dados (Região Metropolitana de São Paulo): sem informação, não significa zero registros.'); return; }
    if (r.cobertura === 'desconhecida') { painel.setCelula('Cobertura geográfica indisponível nestes dados: não dá para afirmar se a área é coberta.'); return; }
    if (r.cobertura === 'sem_registro') { painel.setCelula('Área coberta, mas nenhum registro com coordenada nesta célula no período. Não garante ausência de crime: boletins sem coordenada e crimes não registrados não aparecem.'); return; }
    painel.setCelula(`${fmt(r.n)} ${r.n === 1 ? 'registro' : 'registros'} nesta célula de ≈ 110 m (${fmt2(r.razao)}× a média): ${M.INDICE.rotulos[r.classe]}.`);
  }

  function resumoRegioes(fonte, folhas, semCoord, J, JA) {
    const mun = estado.nivel === 'municipios';
    const sel = fonte.features.find((f) => f.cd === selecionadoCd);
    const alvo = sel ? [sel] : fonte.features;
    const soma = (ini, fim) => { const porFolha = {}; let total = 0; for (const f of alvo) for (const id of folhas) { const n = M.somaFaixa(f.c[id], ini, fim); porFolha[id] = (porFolha[id] || 0) + n; total += n; } return { total, porFolha }; };
    const cur = soma(J.ini, J.fim), prev = JA ? soma(JA.ini, JA.fim) : null;
    let taxa = null, taxaMotivo = null, densidade = null;
    if (mun) {
      let pop = 0, ok = true, ano = null;
      for (const f of alvo) { const p = M.populacaoDoPeriodo(f.pop, anoBase(), J.fim); if (!p) ok = false; else { pop += p.valor; ano = p.ano; } }
      const t = ok ? M.taxaPor100mil(cur.total, pop) : null;
      if (t != null) taxa = { valor: t, pop, ano }; else taxaMotivo = 'Taxa indisponível: sem população oficial compatível com o ano do período.';
    } else { const km = alvo.reduce((s, f) => s + (f.areaKm2 || 0), 0); densidade = km ? cur.total / km : null; taxaMotivo = 'Taxa por 100 mil não calculada em distritos: sem população oficial de distrito compatível incorporada.'; }
    const notas = [...notasComuns(J)];
    if (!mun) notas.push('Distritos: contam só boletins com coordenada válida; a atribuição é feita pela coordenada (ponto-em-polígono), não pelo nome do bairro informado. Por isso o total dos distritos não é diretamente comparável ao do município de São Paulo.');
    if (!mun && semCoord.length) notas.push('Crimes sexuais não têm coordenada pública e não entram nos distritos. Use Regiões > Municípios.');
    painel.setIndicadores(montarInfo({ titulo: sel ? sel.nome : mun ? 'Região Metropolitana de São Paulo (39 municípios)' : 'Cidade de São Paulo (96 distritos)', J, cur, prev, taxa, taxaMotivo, densidade, notas }));
  }

  // Libera tudo que pertence ao mapa atual (overlays, polígonos, rótulos, listeners) e invalida o trabalho em andamento.
  function desmontar() {
    seq++; clearTimeout(tIdle);
    const a = ativo; ativo = null; ctxGrade = null; ultimaChaveVisivel = null;
    if (!a) return;
    for (const l of a.ouvintes) { try { google.maps.event.removeListener(l); } catch (e) {} }
    for (const f of [() => a.heat.esconder(), () => a.quadras.esconder(), () => a.coro.limpar()]) { try { f(); } catch (e) { console.warn('[trilhos-crime] limpeza', e); } }
  }

  function mostrarErro(e) {
    console.error('[trilhos-crime] falha ao iniciar', e);
    if (!document.body || document.getElementById('trilhos-crime-erro')) return;
    const d = document.createElement('div'); d.id = 'trilhos-crime-erro';
    d.textContent = 'Crime Intelligence: erro ao iniciar (' + (e && e.message ? e.message : e) + ')';
    d.style.cssText = 'position:fixed;left:12px;bottom:56px;z-index:2147483646;background:#fff3cd;color:#5c3b00;border:1px solid #c90;border-radius:8px;padding:6px 10px;font:12px system-ui;max-width:320px';
    document.body.appendChild(d);
  }
  const limparErro = () => { const d = document.getElementById && document.getElementById('trilhos-crime-erro'); if (d && d.remove) d.remove(); };

  // Idempotente: o mesmo mapa (já ativo ou em ativação) não reinicia. Um mapa novo vence qualquer inicialização em curso.
  async function iniciar(map) {
    if (!map || map === mapaAlvo) return;
    mapaAlvo = map; const minha = ++gen; tentativas = 0; clearTimeout(tRetry);
    return tentar(map, minha);
  }
  async function tentar(map, minha) {
    try {
      if (!meta) { const m = await T.carregar('meta'); if (!meta) meta = m; }
      if (minha !== gen) return;
      desmontar();
      const a = { map, heat: T.criarHeatmap(map), quadras: T.criarQuadras(map), coro: T.criarCoropletico(map), ouvintes: [] };
      ativo = a;
      a.ouvintes.push(map.addListener('idle', () => { clearTimeout(tIdle); tIdle = setTimeout(atualizarVisivel, 300); }));
      a.ouvintes.push(map.addListener('click', aoClicarNoMapa));
      if (!painel) {
        const total = meta.janela.meses.length;
        const p0 = M.PERIODOS.find((p) => p.id === estado.periodo); if (!p0 || !M.janela(total, p0.meses).completo) estado.periodo = '90d';
        painel = T.criarPainel({ meta, estado, totalMeses: total, grupos: gruposDaUi(), aoMudar: atualizar });
        document.body.appendChild(painel.host);
      }
      try { performance.mark('trilhos:painel'); } catch (e) {} // medição
      limparErro(); atualizar().then(() => { try { performance.mark('trilhos:primeiro-desenho'); } catch (e) {} });
    } catch (e) {
      if (minha !== gen) return;
      mapaAlvo = null; desmontar(); mostrarErro(e);
      if (++tentativas <= MAX_TENTATIVAS) tRetry = setTimeout(() => { if (minha === gen) { mapaAlvo = map; tentar(map, minha); } }, 2000 * tentativas);
    }
  }

  // Encerra a camada: invalida inicializações em curso, libera o mapa e remove o painel.
  function destruir() {
    gen++; mapaAlvo = null; clearTimeout(tRetry); desmontar();
    if (painel) { try { painel.host.remove(); } catch (e) {} painel = null; }
  }

  T.camada = { iniciar, destruir };
  // Reanexa o painel se o portal (SPA) trocar o <body>.
  setInterval(() => { if (painel && document.body && !painel.host.isConnected) document.body.appendChild(painel.host); }, 3000);
  const aguardar = setInterval(() => { if (window.__TRILHOS__) { clearInterval(aguardar); window.__TRILHOS__.aoMudarMapa(iniciar); } }, 500);
})(globalThis);
