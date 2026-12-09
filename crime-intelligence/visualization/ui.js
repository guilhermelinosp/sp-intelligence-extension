// Painel "Crime Intelligence" (Shadow DOM: isolado do CSS dos portais). Só apresentação; a lógica fica em layer.js.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosCrime = raiz.TrilhosCrime || {});
  const M = () => T.metrics;

  const CSS = `
  :host{all:initial}
  .p{position:fixed;left:12px;bottom:56px;z-index:2147483646;width:324px;max-height:72vh;overflow:auto;background:#fff;color:#111;border:1px solid #999;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.35);font:12px/1.35 system-ui,sans-serif}
  .h{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd}
  .h b{font-size:13px}
  button{font:600 11px system-ui;border:1px solid #888;background:#fff;color:#111;border-radius:12px;padding:4px 9px;cursor:pointer}
  button.on{background:#111;color:#fff;border-color:#111}
  button[disabled]{opacity:.4;cursor:not-allowed}
  .s{padding:7px 10px;border-bottom:1px solid #eee}
  .s>.t{font-weight:700;margin-bottom:4px;color:#444}
  .r{display:flex;flex-wrap:wrap;gap:4px}
  .big{font-size:20px;font-weight:800}
  .up{color:#b30000}.down{color:#0a6b2d}.neutro{color:#555}
  .bar{display:flex;align-items:center;gap:6px;margin:2px 0}.bar span.n{width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar i{display:block;height:7px;background:#de2d26;border-radius:3px}.bar em{font-style:normal;color:#555}
  .lg{display:flex;gap:0;margin-top:3px}.lg i{flex:1;height:9px}.lgt{display:flex;justify-content:space-between;color:#555;font-size:10px}
  .it{display:flex;align-items:center;gap:6px;margin:1px 0}.it i{display:block;width:16px;height:10px;border-radius:2px;flex:none}
  .nota{color:#7a4b00;background:#fff6e0;border-radius:6px;padding:4px 6px;margin-top:4px}
  details{padding:7px 10px;border-bottom:1px solid #eee}summary{cursor:pointer;font-weight:700;color:#444}
  details ul{margin:4px 0 0 16px;padding:0}details li{margin:2px 0}
  .aviso{padding:6px 10px;color:#555;font-size:10.5px}
  .min{display:none}`;

  const el = (tag, props, ...filhos) => {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'title') e.title = v; else e[k] = v; }
    for (const f of filhos.flat()) if (f != null) e.append(f.nodeType ? f : document.createTextNode(String(f)));
    return e;
  };
  const fmt = (n) => (n == null ? '-' : Math.round(n).toLocaleString('pt-BR'));
  const fmt1 = (n) => (n == null ? '-' : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));

  // opcoes: { meta, estado, totalMeses, grupos:[{id,nome}], aoMudar() }
  T.criarPainel = function criarPainel(op) {
    const { meta, estado } = op;
    const host = el('div'); const sh = host.attachShadow({ mode: 'open' });
    sh.append(el('style', { textContent: CSS }));
    const caixa = el('div', { class: 'p' }); sh.append(caixa);
    const secoes = {};
    const chipsGrupo = {}, chipsPeriodo = {}, btnModo = {}, btnNivel = {};
    const mudou = () => { sincronizar(); op.aoMudar(); };

    const toggle = el('button', { on: { click: () => { estado.ligado = !estado.ligado; mudou(); } } });
    caixa.append(el('div', { class: 'h' }, el('b', null, 'Crime Intelligence'), toggle));

    const corpo = el('div'); caixa.append(corpo);

    // Visualização
    for (const [id, rot] of [['quadras', 'Índice por célula (110 m)'], ['heatmap', 'Heatmap'], ['regioes', 'Regiões']]) btnModo[id] = el('button', { on: { click: () => { estado.modo = id; mudou(); } } }, rot);
    corpo.append(el('div', { class: 's' }, el('div', { class: 't' }, 'Visualização'), el('div', { class: 'r' }, btnModo.quadras, btnModo.heatmap, btnModo.regioes)));
    for (const [id, rot] of [['municipios', 'Municípios'], ['distritos', 'Distritos (São Paulo)']]) btnNivel[id] = el('button', { on: { click: () => { estado.nivel = id; mudou(); } } }, rot);
    secoes.nivel = el('div', { class: 's' }, el('div', { class: 't' }, 'Regiões por'), el('div', { class: 'r' }, btnNivel.municipios, btnNivel.distritos));
    corpo.append(secoes.nivel);

    // Categorias
    const rc = el('div', { class: 'r' });
    for (const g of op.grupos) {
      chipsGrupo[g.id] = el('button', { title: g.dica || '', on: { click: () => { estado.grupos.has(g.id) ? estado.grupos.delete(g.id) : estado.grupos.add(g.id); mudou(); } } }, g.nome);
      rc.append(chipsGrupo[g.id]);
    }
    corpo.append(el('div', { class: 's' }, el('div', { class: 't' }, 'Categorias'), rc));

    // Período
    const rp = el('div', { class: 'r' });
    for (const p of M().PERIODOS) {
      const j = M().janela(op.totalMeses, p.meses);
      const dispo = j.completo;
      chipsPeriodo[p.id] = el('button', { disabled: !dispo, title: dispo ? '' : `Histórico insuficiente: só há ${op.totalMeses} meses de dados (2026)`, on: { click: () => { estado.periodo = p.id; mudou(); } } }, p.rotulo);
      rp.append(chipsPeriodo[p.id]);
    }
    corpo.append(el('div', { class: 's' }, el('div', { class: 't' }, 'Período (a partir do último mês disponível)'), rp));

    // Indicadores, legenda
    secoes.ind = el('div', { class: 's' }); secoes.leg = el('div', { class: 's' }); secoes.cel = el('div', { class: 'min' });
    corpo.append(secoes.ind, secoes.leg, secoes.cel);

    // Fonte e metodologia
    const f = meta.fontes.find((x) => x.id === 'ssp-sp');
    const lm = (f.arquivos.map((a) => a.lastModified).filter(Boolean).sort().pop()) || null;
    corpo.append(el('details', null,
      el('summary', null, 'Fonte, metodologia e limitações'),
      el('ul', null,
        el('li', null, 'Dados: ', el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'SSP-SP, Transparência SSP (boletins de ocorrência)' }), '; população e malhas: IBGE; distritos: GeoSampa (Prefeitura de SP).'),
        el('li', null, `Período dos dados: ${meta.janela.inicio} a ${meta.janela.fim}. Gerado em ${new Date(meta.geradoEm).toLocaleDateString('pt-BR')}${lm ? '; arquivo da SSP-SP atualizado em ' + new Date(lm).toLocaleDateString('pt-BR') : ''}.`),
        el('li', null, 'Escopo: ' + meta.escopo + '.')),
      el('div', { class: 't', style: 'margin-top:6px;font-weight:700;color:#444' }, 'Metodologia'), el('ul', null, meta.metodologia.map((m) => el('li', null, m))),
      el('div', { style: 'margin-top:6px;font-weight:700;color:#444' }, 'Limitações'), el('ul', null, meta.limitacoes.map((m) => el('li', null, m)))));
    corpo.append(el('div', { class: 'aviso' }, 'Registros de boletins de ocorrência. Não indicam risco individual nem a probabilidade de alguém ser vítima.'));

    function sincronizar() {
      toggle.textContent = estado.ligado ? 'Ligado' : 'Desligado'; toggle.className = estado.ligado ? 'on' : '';
      corpo.className = estado.ligado ? '' : 'min';
      for (const [id, b] of Object.entries(btnModo)) b.className = estado.modo === id ? 'on' : '';
      for (const [id, b] of Object.entries(btnNivel)) b.className = estado.nivel === id ? 'on' : '';
      secoes.nivel.className = estado.modo === 'regioes' ? 's' : 'min';
      for (const [id, b] of Object.entries(chipsGrupo)) b.className = estado.grupos.has(id) ? 'on' : '';
      for (const [id, b] of Object.entries(chipsPeriodo)) b.className = estado.periodo === id ? 'on' : '';
    }

    function setIndicadores(i) {
      const s = secoes.ind; s.replaceChildren(el('div', { class: 't' }, 'Indicadores'));
      if (!i) return;
      s.append(el('div', { style: 'font-weight:700' }, i.titulo), el('div', { style: 'color:#555' }, i.janelaTexto));
      s.append(el('div', { class: 'big' }, fmt(i.total), el('span', { style: 'font-size:11px;font-weight:600;color:#555' }, ' registros')));
      if (i.variacao != null) s.append(el('div', { class: i.variacao > 0 ? 'up' : i.variacao < 0 ? 'down' : 'neutro' }, `${i.variacao > 0 ? '+' : ''}${fmt1(i.variacao)}% vs. período anterior (${fmt(i.anterior)})`));
      else s.append(el('div', { class: 'neutro' }, i.anterior === 0 ? 'Variação indefinida: o período anterior teve 0 registros.' : 'Variação indisponível: sem período anterior de mesma duração nos dados de 2026.'));
      if (i.taxa) s.append(el('div', null, `Taxa: ${fmt1(i.taxa.valor)} por 100 mil hab. (população ${i.taxa.ano}: ${fmt(i.taxa.pop)})`));
      else if (i.taxaMotivo) s.append(el('div', { class: 'neutro' }, i.taxaMotivo));
      if (i.densidade != null) s.append(el('div', null, `Densidade: ${fmt1(i.densidade)} registros por km²`));
      if (i.distribuicao && i.distribuicao.length) {
        const max = Math.max(...i.distribuicao.map((d) => d.n), 1);
        s.append(el('div', { style: 'margin-top:5px;font-weight:700;color:#444' }, 'Distribuição por categoria'));
        for (const d of i.distribuicao) s.append(el('div', { class: 'bar' }, el('span', { class: 'n', title: d.nome }, d.nome), el('i', { style: `width:${Math.max(2, (d.n / max) * 110)}px` }), el('em', null, fmt(d.n))));
      }
      for (const n of i.notas || []) s.append(el('div', { class: 'nota' }, n));
    }
    function setLegenda(l) {
      const s = secoes.leg; s.replaceChildren();
      if (!l) return;
      s.append(el('div', { class: 't' }, l.titulo));
      if (l.itens) for (const it of l.itens) s.append(el('div', { class: 'it' }, el('i', { style: `background:${it.cor}` }), el('span', null, it.texto)));
      else s.append(el('div', { class: 'lg' }, l.cores.map((c) => el('i', { style: `background:${c}` }))), el('div', { class: 'lgt' }, el('span', null, l.min), el('span', null, l.max)));
      if (l.rodape) s.append(el('div', { style: 'color:#555;margin-top:3px' }, l.rodape));
    }
    function setCelula(texto) {
      const s = secoes.cel; s.replaceChildren();
      if (!texto) { s.className = 'min'; return; }
      s.className = 's'; s.append(el('div', { class: 't' }, 'Célula clicada'), el('div', null, texto));
    }
    sincronizar();
    return { host, setIndicadores, setLegenda, setCelula, sincronizar };
  };
})(globalThis);
