// Transporte (linhas e estações) e descoberta do mapa Google dos portais.
// Estado por INSTÂNCIA de mapa: cada mapa novo cria uma instância nova (geração); a anterior é descartada por inteiro
// (marcadores, linhas, círculo, listener). Trabalho assíncrono de uma instância morta nunca toca a nova.
(() => {
  const ESTACOES = window.__ESTACOES_SP__ || [];
  const LINHAS = window.__LINHAS_SP__ || [];
  const RAIO_M = 800; // ~10 min a pé
  const KEY = 'trilhos-sp-visivel';
  const AREA_MIN = 40000;
  let visivel = localStorage.getItem(KEY) !== '0';
  let atual = null, gen = 0, uso = 0, advLibP = null;
  const capturados = new Map(); // instância do Google Maps -> ordem do último uso (a mais recente vence empates)
  // Ponte para outros módulos (ex.: Crime Intelligence) reutilizarem o mapa já localizado, sem recriar a descoberta.
  const ouvintes = [];
  const avisar = (m) => { for (const cb of ouvintes) { try { cb(m); } catch (e) { console.warn('[trilhos-sp]', e); } } };
  window.__TRILHOS__ = {
    getMap: () => (atual ? atual.map : null),
    aoMudarMapa(cb) { ouvintes.push(cb); if (atual) { try { cb(atual.map); } catch (e) { console.warn('[trilhos-sp]', e); } } },
    fonte: () => (atual ? atual.fonte : null), // 'hook' | 'react': por onde o mapa foi achado (diagnóstico)
  };

  // Captura instâncias do Google Maps quando o site chama métodos comuns. Só registra e repassa a chamada.
  function ganchar() {
    if (ganchar.ok || !window.google || !google.maps || !google.maps.Map) return;
    ganchar.ok = true;
    for (const nome of ['getBounds', 'getZoom', 'getCenter', 'setOptions', 'panTo', 'fitBounds']) {
      const orig = google.maps.Map.prototype[nome];
      if (typeof orig !== 'function') continue;
      google.maps.Map.prototype[nome] = function (...a) { capturados.set(this, ++uso); return orig.apply(this, a); };
    }
  }

  function areaDiv(m) {
    try { const r = m.getDiv().getBoundingClientRect(); return r.width * r.height; } catch (e) { return 0; }
  }
  const conectado = (m) => { try { return !!(m && m.getDiv && m.getDiv().isConnected); } catch (e) { return false; } };

  // Melhor instância capturada: a de maior área; em empate (mesmo elemento DOM reaproveitado), a usada mais recentemente.
  function melhorCapturado() {
    let melhor = null, area = 0, ordem = -1;
    for (const [m, o] of capturados) {
      if (!conectado(m)) { capturados.delete(m); continue; }
      const a = areaDiv(m);
      if (a > area || (a === area && o > ordem)) { melhor = m; area = a; ordem = o; }
    }
    return melhor && area > AREA_MIN ? melhor : null;
  }

  // Fallback: procura a instância na árvore React (props, state, stateNode, ref) a partir do elemento .gm-style.
  function varrerReact(gm) {
    let found = null;
    const seen = new Set();
    const scan = (v, d) => {
      if (!v || typeof v !== 'object' || seen.has(v) || d > 6 || found) return;
      seen.add(v);
      if (v instanceof google.maps.Map) { found = v; return; }
      if (v instanceof Node || v instanceof Window) return;
      for (const k of Object.keys(v).slice(0, 60)) { try { scan(v[k], d + 1); } catch (e) {} }
    };
    let el = gm, depth = 0;
    while (el && !found && depth < 20) {
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber'));
      if (fk) {
        let f = el[fk], h = 0;
        while (f && !found && h < 120) { scan(f.stateNode, 0); scan(f.memoizedProps, 0); scan(f.memoizedState, 0); scan(f.ref, 0); f = f.return; h++; }
      }
      el = el.parentElement; depth++;
    }
    return found;
  }
  function acharPorReact() {
    const gms = [...document.querySelectorAll('.gm-style')].map((g) => { const r = g.getBoundingClientRect(); return { g, a: r.width * r.height }; }).filter((x) => x.a > AREA_MIN).sort((x, y) => y.a - x.a);
    for (const { g } of gms) { try { const m = varrerReact(g); if (m) return m; } catch (e) { console.warn('[trilhos-sp] react', e); } }
    return null;
  }

  const titulo = (e) => `${e.n} (${e.m === 'M' ? 'Metrô' : 'CPTM'} ${e.l})`;

  function marcadorAvancado(e, inst) {
    const el = document.createElement('div');
    el.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;pointer-events:auto;';
    const dot = document.createElement('div');
    dot.textContent = e.m;
    dot.style.cssText = `width:18px;height:18px;border-radius:50%;background:${e.c};color:${e.c === '#FFD400' ? '#111' : '#fff'};font:700 10px/16px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.6);`;
    const label = document.createElement('div');
    label.textContent = e.n;
    label.style.cssText = 'font:600 11px system-ui;color:#111;white-space:nowrap;margin-top:1px;text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff;';
    el.append(dot, label);
    const mk = new inst.adv.AdvancedMarkerElement({ position: { lat: e.la, lng: e.lo }, content: el, zIndex: 50, title: titulo(e) });
    return {
      show: (on) => { mk.map = on ? inst.map : null; },
      rotulo: (on) => { label.style.display = on ? '' : 'none'; },
      click: (fn) => mk.addListener('click', fn),
    };
  }

  function marcadorLegado(e, inst) {
    const mk = new google.maps.Marker({
      position: { lat: e.la, lng: e.lo }, title: titulo(e), zIndex: 50, optimized: false,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: e.c, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5, labelOrigin: new google.maps.Point(0, 2.6) },
    });
    const lbl = { text: e.n, color: '#111', fontSize: '11px', fontWeight: '600' };
    return {
      show: (on) => mk.setMap(on ? inst.map : null),
      rotulo: (on) => mk.setLabel(on ? lbl : null),
      click: (fn) => mk.addListener('click', fn),
    };
  }

  // Remove TUDO que pertence à instância e a marca como morta (montagens pendentes dela se encerram sozinhas).
  function descartar(inst) {
    inst.morto = true;
    if (inst.ouvinteZoom) { try { google.maps.event.removeListener(inst.ouvinteZoom); } catch (e) {} inst.ouvinteZoom = null; }
    for (const m of inst.markers) { try { m.show(false); } catch (e) {} }
    inst.markers = [];
    for (const t of inst.tracos) { try { t.setMap(null); } catch (e) {} }
    inst.tracos = [];
    if (inst.circle) { try { inst.circle.setMap(null); } catch (e) {} inst.circle = null; }
    inst.ativo = null;
  }

  async function montar(inst) {
    let avancado = !!inst.map.get('mapId');
    if (avancado) {
      // Falha ao importar a biblioteca: cai para marcadores legados em vez de ficar sem estações.
      try { advLibP = advLibP || google.maps.importLibrary('marker'); inst.adv = await advLibP; }
      catch (e) { advLibP = null; avancado = false; console.warn('[trilhos-sp] importLibrary(marker) falhou; usando marcadores legados', e); }
    }
    if (inst.morto) return;
    for (const ln of LINHAS) {
      for (const path of ln.p) {
        const opt = { path: path.map(([la, lo]) => ({ lat: la, lng: lo })), clickable: false, map: visivel ? inst.map : null };
        inst.tracos.push(new google.maps.Polyline({ ...opt, strokeColor: '#ffffff', strokeOpacity: 0.9, strokeWeight: 8, zIndex: 10 }));
        inst.tracos.push(new google.maps.Polyline({ ...opt, strokeColor: ln.c, strokeOpacity: 1, strokeWeight: 4.5, zIndex: 11 }));
      }
    }
    for (const e of ESTACOES) {
      const mk = avancado ? marcadorAvancado(e, inst) : marcadorLegado(e, inst);
      mk.click(() => {
        if (inst.morto) return;
        if (inst.circle) inst.circle.setMap(null);
        if (inst.ativo === e) { inst.circle = null; inst.ativo = null; return; }
        inst.ativo = e;
        inst.circle = new google.maps.Circle({ map: inst.map, center: { lat: e.la, lng: e.lo }, radius: RAIO_M, strokeColor: e.c, strokeWeight: 2, fillColor: e.c, fillOpacity: 0.12, clickable: false });
      });
      mk.show(visivel);
      inst.markers.push(mk);
    }
    inst.ouvinteZoom = inst.map.addListener('zoom_changed', () => rotulos(inst));
    rotulos(inst);
  }

  function rotulos(inst) {
    if (inst.morto) return;
    const on = inst.map.getZoom() >= 14;
    for (const m of inst.markers) m.rotulo(on);
  }

  // Troca a instância atual: descarta a anterior, cria a nova (nova geração), monta e avisa os outros módulos.
  function trocar(map, fonte) {
    if (atual) descartar(atual);
    const inst = { map, fonte, gen: ++gen, morto: false, markers: [], tracos: [], circle: null, ativo: null, ouvinteZoom: null, adv: null };
    atual = inst;
    montar(inst).catch((e) => console.warn('[trilhos-sp] montar', e));
    avisar(map);
  }

  function botao() {
    if (document.getElementById('trilhos-sp-btn') || !document.body) return;
    const b = document.createElement('button');
    b.id = 'trilhos-sp-btn';
    const txt = () => (b.textContent = visivel ? 'Linhas e estações: ligado' : 'Linhas e estações: desligado');
    txt();
    b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:8px 12px;border-radius:18px;border:1px solid #888;background:#fff;color:#111;font:600 12px system-ui;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.4);';
    b.onclick = () => {
      visivel = !visivel;
      localStorage.setItem(KEY, visivel ? '1' : '0');
      if (atual) {
        for (const m of atual.markers) m.show(visivel);
        for (const t of atual.tracos) t.setMap(visivel ? atual.map : null);
        if (!visivel && atual.circle) { atual.circle.setMap(null); atual.circle = null; atual.ativo = null; }
      }
      txt();
    };
    document.body.appendChild(b);
  }

  // Um passo da descoberta. Barato: só consulta as instâncias já capturadas; a varredura React (cara) só roda sem mapa vivo.
  function ciclo() {
    try {
      botao();
      if (!window.google || !google.maps || !google.maps.Map) return;
      ganchar();
      const cand = melhorCapturado();
      if (cand && (!atual || cand !== atual.map)) { trocar(cand, 'hook'); return; }
      if (atual && conectado(atual.map)) return;
      if (atual) { descartar(atual); atual = null; }
      const m = acharPorReact();
      if (m) trocar(m, 'react');
    } catch (e) { console.warn('[trilhos-sp]', e); }
  }

  setInterval(ciclo, 1500);
  // Primeiros ciclos antecipados: sem eles o painel só aparecia ~1,5 s após o mapa estar pronto (medido no Firefox).
  for (const ms of [0, 300, 700, 1100]) setTimeout(ciclo, ms);
})();
