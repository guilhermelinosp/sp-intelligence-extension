(() => {
  const ESTACOES = window.__ESTACOES_SP__ || [];
  const LINHAS = window.__LINHAS_SP__ || [];
  const RAIO_M = 800; // ~10 min a pé
  const KEY = 'trilhos-sp-visivel';
  let visivel = localStorage.getItem(KEY) !== '0';
  let map = null, markers = [], tracos = [], circle = null, ativo = null, advLib = null, montando = false, ouvinteZoom = null;
  const capturados = new Set();
  // Ponte para outros módulos (ex.: Crime Intelligence) reutilizarem o mapa já localizado, sem recriar a descoberta.
  const ouvintes = [];
  window.__TRILHOS__ = { getMap: () => map, aoMudarMapa(cb) { ouvintes.push(cb); if (map) cb(map); } };

  // Fallback: captura instâncias do Google Maps quando o site chama métodos comuns.
  function ganchar() {
    if (ganchar.ok || !window.google || !google.maps || !google.maps.Map) return;
    ganchar.ok = true;
    for (const nome of ['getBounds', 'getZoom', 'getCenter', 'setOptions', 'panTo', 'fitBounds']) {
      const orig = google.maps.Map.prototype[nome];
      if (typeof orig !== 'function') continue;
      google.maps.Map.prototype[nome] = function (...a) { capturados.add(this); return orig.apply(this, a); };
    }
  }

  function areaDiv(m) {
    try { const r = m.getDiv().getBoundingClientRect(); return r.width * r.height; } catch (e) { return 0; }
  }

  // Procura a instância na árvore React (props, state, stateNode, ref) a partir do elemento .gm-style.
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

  function acharMapa() {
    if (!window.google || !google.maps || !google.maps.Map) return null;
    ganchar();
    let melhor = null, area = 0;
    for (const m of capturados) { if (!m.getDiv || !m.getDiv().isConnected) { capturados.delete(m); continue; } const a = areaDiv(m); if (a > area) { melhor = m; area = a; } }
    if (melhor && area > 40000) return melhor;
    const gms = [...document.querySelectorAll('.gm-style')].map((g) => ({ g, a: g.getBoundingClientRect().width * g.getBoundingClientRect().height })).filter((x) => x.a > 40000).sort((x, y) => y.a - x.a);
    for (const { g } of gms) { const m = varrerReact(g); if (m) return m; }
    return null;
  }

  function rotuloVisivel() { return map && map.getZoom() >= 14; }
  const titulo = (e) => `${e.n} (${e.m === 'M' ? 'Metrô' : 'CPTM'} ${e.l})`;

  function marcadorAvancado(e) {
    const el = document.createElement('div');
    el.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;pointer-events:auto;';
    const dot = document.createElement('div');
    dot.textContent = e.m;
    dot.style.cssText = `width:18px;height:18px;border-radius:50%;background:${e.c};color:${e.c === '#FFD400' ? '#111' : '#fff'};font:700 10px/16px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.6);`;
    const label = document.createElement('div');
    label.textContent = e.n;
    label.style.cssText = 'font:600 11px system-ui;color:#111;white-space:nowrap;margin-top:1px;text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff;';
    el.append(dot, label);
    const mk = new advLib.AdvancedMarkerElement({ position: { lat: e.la, lng: e.lo }, content: el, zIndex: 50, title: titulo(e) });
    return {
      show: (on) => { mk.map = on ? map : null; },
      rotulo: (on) => { label.style.display = on ? '' : 'none'; },
      click: (fn) => mk.addListener('click', fn),
    };
  }

  function marcadorLegado(e) {
    const mk = new google.maps.Marker({
      position: { lat: e.la, lng: e.lo }, title: titulo(e), zIndex: 50, optimized: false,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: e.c, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5, labelOrigin: new google.maps.Point(0, 2.6) },
    });
    const lbl = { text: e.n, color: '#111', fontSize: '11px', fontWeight: '600' };
    return {
      show: (on) => mk.setMap(on ? map : null),
      rotulo: (on) => mk.setLabel(on ? lbl : null),
      click: (fn) => mk.addListener('click', fn),
    };
  }

  function limpar() {
    if (ouvinteZoom) { try { google.maps.event.removeListener(ouvinteZoom); } catch (e) {} ouvinteZoom = null; }
    for (const m of markers) m.show(false);
    markers = [];
    for (const t of tracos) t.setMap(null);
    tracos = [];
    if (circle) { circle.setMap(null); circle = null; }
    ativo = null;
  }

  async function montar() {
    if (montando) return;
    montando = true;
    try {
      const avancado = !!map.get('mapId');
      if (avancado && !advLib) advLib = await google.maps.importLibrary('marker');
      limpar();
      for (const ln of LINHAS) {
        for (const path of ln.p) {
          const opt = { path: path.map(([la, lo]) => ({ lat: la, lng: lo })), clickable: false, map: visivel ? map : null };
          tracos.push(new google.maps.Polyline({ ...opt, strokeColor: '#ffffff', strokeOpacity: 0.9, strokeWeight: 8, zIndex: 10 }));
          tracos.push(new google.maps.Polyline({ ...opt, strokeColor: ln.c, strokeOpacity: 1, strokeWeight: 4.5, zIndex: 11 }));
        }
      }
      for (const e of ESTACOES) {
        const mk = avancado ? marcadorAvancado(e) : marcadorLegado(e);
        mk.click(() => {
          if (circle) circle.setMap(null);
          if (ativo === e) { circle = null; ativo = null; return; }
          ativo = e;
          circle = new google.maps.Circle({ map, center: { lat: e.la, lng: e.lo }, radius: RAIO_M, strokeColor: e.c, strokeWeight: 2, fillColor: e.c, fillOpacity: 0.12, clickable: false });
        });
        mk.show(visivel);
        markers.push(mk);
      }
      ouvinteZoom = map.addListener('zoom_changed', atualizarRotulos);
      atualizarRotulos();
    } finally { montando = false; }
  }

  function atualizarRotulos() {
    const on = rotuloVisivel();
    for (const m of markers) m.rotulo(on);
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
      for (const m of markers) m.show(visivel);
      for (const t of tracos) t.setMap(visivel ? map : null);
      if (!visivel && circle) { circle.setMap(null); circle = null; ativo = null; }
      txt();
    };
    document.body.appendChild(b);
  }

  setInterval(() => {
    try {
      const mapaVivo = map && map.getDiv && map.getDiv().isConnected;
      if (mapaVivo && document.getElementById('trilhos-sp-btn')) return;
      botao();
      if (mapaVivo) return;
      if (map) { limpar(); map = null; }
      const m = acharMapa();
      if (m) { map = m; montar().catch((e) => console.warn('[trilhos-sp] montar', e)); ouvintes.forEach((cb) => { try { cb(map); } catch (e) { console.warn('[trilhos-sp]', e); } }); }
    } catch (e) { console.warn('[trilhos-sp]', e); }
  }, 1500);
})();
