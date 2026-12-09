// Controlador da camada Crime Intelligence: densidade de DANO por célula de ≈ 110 m (registros ponderados pela pena mínima), FIXO (todas as categorias, últimos 90 dias, sempre ligado), SÓ no mapa:
// sem painel, legenda nem clique (decisão do usuário, 2026-12-08). Fonte, metodologia e limitações: crime-intelligence/README.md e data/meta.json.
// Reutiliza o mapa já localizado pelo módulo de transporte (window.__TRILHOS__).
//
// Ciclo de vida: cada mapa recebido inicia uma "geração". Trabalho assíncrono de uma geração antiga é descartado
// (nunca altera o estado da mais recente); iniciar o mesmo mapa de novo não faz nada; falhas tentam de novo.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const M = T.metrics;
  const MAX_TENTATIVAS = 3;
  const PERIODO = '90d';

  let meta = null, ativo = null, mapaAlvo = null, gen = 0, seq = 0, tentativas = 0, tRetry = null;
  // ativo = { map, quadras, ouvintes: [] } — tudo que pertence ao mapa atual.
  // Todas as categorias que têm coordenada pública (crimes sexuais não têm: ficam de fora do mapa).
  const folhasEspaciais = () => meta.categorias.folhas.filter((f) => !f.semCoordenada && f.total > 0).map((f) => f.id);

  async function atualizar() {
    const a = ativo; if (!a) return;
    const meu = ++seq;
    const obsoleto = () => meu !== seq || a !== ativo;
    const P = M.PERIODOS.find((p) => p.id === PERIODO);
    const J = M.janela(meta.janela.meses.length, P.meses);
    try {
      const grade = await T.carregar('grade'); if (obsoleto()) return;
      const folhas = folhasEspaciais();
      const agg = M.agregarGrade(grade, folhas, J.ini, J.fim); // registros (consulta de célula)
      const dano = M.agregarGrade(grade, folhas, J.ini, J.fim, null, M.PESO_DANO); // dano ponderado: é o que se pinta
      const suave = M.suavizar(dano.porCelula, meta.grade.nx);
      a.quadras.mostrar({ grade: meta.grade, bruto: [...agg.porCelula].map(([cell, n]) => ({ cell, n })), celulas: [...suave].map(([cell, n]) => ({ cell, n })), cortes: M.cortesDensidade(suave) });
    } catch (e) { if (!obsoleto()) console.warn('[trilhos-crime] falha ao carregar dados', e); }
  }

  // Libera tudo que pertence ao mapa atual (overlay, listeners) e invalida o trabalho em andamento.
  function desmontar() {
    seq++;
    const a = ativo; ativo = null;
    if (!a) return;
    for (const l of a.ouvintes) { try { google.maps.event.removeListener(l); } catch (e) {} }
    try { a.quadras.esconder(); } catch (e) { console.warn('[trilhos-crime] limpeza', e); }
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
      const a = { map, quadras: T.criarQuadras(map), ouvintes: [] };
      ativo = a;
      try { performance.mark('trilhos:crime-camada'); } catch (e) {} // medição
      limparErro(); atualizar().then(() => { try { performance.mark('trilhos:primeiro-desenho'); } catch (e) {} });
    } catch (e) {
      if (minha !== gen) return;
      mapaAlvo = null; desmontar(); mostrarErro(e);
      if (++tentativas <= MAX_TENTATIVAS) tRetry = setTimeout(() => { if (minha === gen) { mapaAlvo = map; tentar(map, minha); } }, 2000 * tentativas);
    }
  }

  // Encerra a camada: invalida inicializações em curso e libera o mapa.
  function destruir() { gen++; mapaAlvo = null; clearTimeout(tRetry); desmontar(); }

  T.camada = { iniciar, destruir };
  const aguardar = setInterval(() => { if (window.__TRILHOS__) { clearInterval(aguardar); window.__TRILHOS__.aoMudarMapa(iniciar); } }, 500);
})(globalThis);
