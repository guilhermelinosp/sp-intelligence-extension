// Controlador da camada Crime Intelligence: junta dados, filtros, mapa (heatmap/regiões) e painel.
// Reutiliza o mapa já localizado pelo módulo de transporte (window.__TRILHOS__).
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const M = T.metrics;
  const CHAVE = 'trilhos-crime-config';
  const estado = { ligado: false, modo: 'heatmap', nivel: 'municipios', grupos: new Set(['roubos']), periodo: '90d', demarcacao: 'municipios' };
  try { const s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (s) { Object.assign(estado, { ligado: !!s.ligado, modo: s.modo || estado.modo, nivel: s.nivel || estado.nivel, periodo: s.periodo || estado.periodo, demarcacao: s.demarcacao || estado.demarcacao }); if (Array.isArray(s.grupos)) estado.grupos = new Set(s.grupos); } } catch (e) {}
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ ...estado, grupos: [...estado.grupos] })); } catch (e) {} };

  let meta = null, mapa = null, heat = null, coro = null, dem = null, demDesenhada = null, painel = null, iniciando = false, seq = 0, selecionadoCd = null, idleOk = null;
  const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
  const fmt1 = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const nomeFolha = (id) => (meta.categorias.folhas.find((f) => f.id === id) || { nome: id }).nome;
  const anoBase = () => +meta.janela.inicio.slice(0, 4);
  const rotuloMes = (i) => { const [a, m] = meta.janela.meses[i].split('-'); return `${m}/${a}`; };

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

  async function atualizar() {
    if (!painel) return;
    const meu = ++seq; salvar(); painel.sincronizar();
    if (!estado.ligado) { heat.esconder(); coro.limpar(); painel.setIndicadores(null); painel.setLegenda(null); return; }
    const P = M.PERIODOS.find((p) => p.id === estado.periodo) || M.PERIODOS[1];
    const total = meta.janela.meses.length;
    const J = M.janela(total, P.meses), JA = M.janelaAnterior(total, P.meses);
    const folhas = [...M.folhasDe(meta, estado.grupos)];
    if (!folhas.length) { heat.esconder(); coro.limpar(); painel.setIndicadores({ titulo: 'Nenhuma categoria selecionada', janelaTexto: '', total: 0, anterior: null, variacao: null, distribuicao: [], notas: [] }); painel.setLegenda(null); return; }
    const espaciais = folhas.filter((f) => !(meta.categorias.folhas.find((x) => x.id === f) || {}).semCoordenada);
    const semCoord = folhas.filter((f) => !espaciais.includes(f));
    try {
      if (estado.modo === 'heatmap') {
        coro.limpar();
        const grade = await T.carregar('grade'); if (meu !== seq) return;
        const agg = M.agregarGrade(grade, espaciais, J.ini, J.fim);
        const celulas = [...agg.porCelula].map(([c, n]) => { const g = M.celulaGeo(meta.grade, c); return { lat: g.lat, lng: g.lng, n }; });
        const ref = Math.max(1, M.percentil(celulas.map((c) => c.n), 0.95));
        heat.mostrar({ celulas, ref, passo: meta.grade.passo });
        painel.setLegenda({ titulo: 'Concentração de registros', cores: heat.cores, min: 'menos', max: `mais (≥ ${fmt(ref)} por célula)`, rodape: 'Célula de ≈ 550 m; intensidade relativa ao percentil 95 do período. Não é mapa de risco.' });
        ctxHeat = { grade, espaciais, semCoord, J, JA };
        atualizarVisivel();
      } else {
        heat.esconder();
        const fonte = await T.carregar(estado.nivel === 'municipios' ? 'municipios' : 'distritos'); if (meu !== seq) return;
        const feicoes = fonte.features, mun = estado.nivel === 'municipios';
        const valorDe = (f) => { const t = M.totalFeicao(f, folhas, J.ini, J.fim); if (mun) { const p = M.populacaoDoPeriodo(f.pop, anoBase(), J.fim); return M.taxaPor100mil(t, p && p.valor); } return f.areaKm2 ? t / f.areaKm2 : null; };
        const valores = feicoes.map(valorDe), cortes = M.quebras(valores, 5);
        coro.desenhar(feicoes, (f) => { const v = valorDe(f); return v == null ? -1 : M.classeDe(v, cortes); }, (f) => { selecionadoCd = f.cd; resumoRegioes(fonte, folhas, semCoord, J, JA); });
        const vs = valores.filter((v) => v != null);
        painel.setLegenda({ titulo: mun ? 'Registros por 100 mil habitantes' : 'Registros por km² (só boletins com coordenada)', cores: coro.cores.slice(0, cortes.length + 1), min: vs.length ? fmt1(Math.min(...vs)) : '-', max: vs.length ? fmt1(Math.max(...vs)) : '-', rodape: 'Classes por quantis. Clique numa região para ver os indicadores dela.' });
        if (!feicoes.some((f) => f.cd === selecionadoCd)) selecionadoCd = null;
        resumoRegioes(fonte, folhas, semCoord, J, JA);
      }
    } catch (e) { painel.setIndicadores({ titulo: 'Falha ao carregar dados', janelaTexto: String(e.message || e), total: 0, anterior: null, variacao: null, distribuicao: [], notas: [] }); }
  }

  // Demarcação de regiões (independente da camada de crime). Redesenha só quando o nível ou o mapa mudam.
  async function atualizarDemarcacao() {
    if (!dem) return;
    const chave = estado.demarcacao + '|' + (mapa && mapa.getDiv ? 'm' : '');
    if (demDesenhada === chave) return;
    demDesenhada = chave;
    if (estado.demarcacao === 'nenhuma') { dem.limpar(); return; }
    try { const fonte = await T.carregar(estado.demarcacao); if (demDesenhada !== chave) return; dem.mostrar(fonte.features, estado.demarcacao); } catch (e) { demDesenhada = null; console.warn('[trilhos-crime] demarcação', e); }
  }

  let ctxHeat = null, tIdle = null;
  function atualizarVisivel() {
    if (!ctxHeat || estado.modo !== 'heatmap' || !estado.ligado || !mapa) return;
    const b = mapa.getBounds(); if (!b) return;
    const sw = b.getSouthWest(), ne = b.getNorthEast();
    const filtro = (c) => { const g = M.celulaGeo(meta.grade, c); return g.lat >= sw.lat() && g.lat <= ne.lat() && g.lng >= sw.lng() && g.lng <= ne.lng(); };
    const { grade, espaciais, semCoord, J, JA } = ctxHeat;
    const cur = M.agregarGrade(grade, espaciais, J.ini, J.fim, filtro), prev = JA ? M.agregarGrade(grade, espaciais, JA.ini, JA.fim, filtro) : null;
    const folhasMeta = espaciais.map((id) => meta.categorias.folhas.find((f) => f.id === id));
    const tot = folhasMeta.reduce((s, f) => s + f.total, 0), nag = folhasMeta.reduce((s, f) => s + f.naGrade, 0);
    const notas = [...notasComuns(J), `Heatmap usa só boletins com coordenada válida (${tot ? fmt1((nag / tot) * 100) : '0'}% dos registros nas categorias selecionadas).`];
    if (semCoord.length) notas.push('Crimes sexuais não têm coordenada pública e não aparecem no heatmap. Use Regiões > Municípios.');
    painel.setIndicadores(montarInfo({ titulo: 'Área visível no mapa', J, cur, prev, taxa: null, taxaMotivo: 'Taxa por 100 mil não se aplica à área visível (sem população compatível). Veja em Regiões > Municípios.', notas }));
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
    if (!mun) notas.push('Distritos: contam só boletins com coordenada válida; a atribuição é feita pela coordenada (ponto-em-polígono), não pelo nome do bairro informado.');
    if (!mun && semCoord.length) notas.push('Crimes sexuais não têm coordenada pública e não entram nos distritos. Use Regiões > Municípios.');
    painel.setIndicadores(montarInfo({ titulo: sel ? sel.nome : mun ? 'Região Metropolitana de São Paulo (39 municípios)' : 'Cidade de São Paulo (96 distritos)', J, cur, prev, taxa, taxaMotivo, densidade, notas }));
  }

  async function iniciar(map) {
    if (mapa === map || iniciando) return;
    iniciando = true;
    try {
      if (!meta) meta = await T.carregar('meta');
      if (heat) heat.esconder(); if (coro) coro.limpar();
      if (dem) dem.limpar(); demDesenhada = null;
      mapa = map; heat = T.criarHeatmap(map); coro = T.criarCoropletico(map); dem = T.criarDemarcacao(map); ctxHeat = null;
      if (idleOk) google.maps.event.removeListener(idleOk);
      idleOk = map.addListener('idle', () => { clearTimeout(tIdle); tIdle = setTimeout(atualizarVisivel, 300); });
      if (!painel) {
        const total = meta.janela.meses.length;
        const p0 = M.PERIODOS.find((p) => p.id === estado.periodo); if (!p0 || !M.janela(total, p0.meses).completo) estado.periodo = '90d';
        painel = T.criarPainel({ meta, estado, totalMeses: total, grupos: gruposDaUi(), aoMudar: () => { atualizar(); atualizarDemarcacao(); } });
        document.body.appendChild(painel.host);
      }
      atualizar(); atualizarDemarcacao();
    } catch (e) { console.warn('[trilhos-crime]', e); } finally { iniciando = false; }
  }

  // Reanexa o painel se o portal (SPA) trocar o <body>.
  setInterval(() => { if (painel && document.body && !painel.host.isConnected) document.body.appendChild(painel.host); }, 3000);
  const aguardar = setInterval(() => { if (window.__TRILHOS__) { clearInterval(aguardar); window.__TRILHOS__.aoMudarMapa(iniciar); } }, 500);
})(globalThis);
