// Ambiente de teste: DOM mínimo e Google Maps SIMULADOS, carregando os scripts reais da extensão na ordem do manifesto.
// Os timers (setTimeout/setInterval) são capturados e disparados à mão para tornar as corridas determinísticas.
const fs = require('node:fs'), path = require('node:path');

class No {
  constructor(tag) { this.tag = tag; this.filhos = []; this.nodeType = 1; this.ouvintes = {}; this.style = {}; this.className = ''; this._txt = ''; this.isConnected = true; this.id = ''; }
  get textContent() { return this._txt + this.filhos.map((f) => f.textContent).join(''); } set textContent(v) { this._txt = String(v); this.filhos = []; }
  append(...n) { for (const x of n) this.filhos.push(typeof x === 'string' ? Object.assign(new No('#t'), { _txt: x }) : x); }
  appendChild(n) { n.pai = this; this.filhos.push(n); return n; } replaceChildren(...n) { this.filhos = []; this.append(...n); }
  addEventListener(e, f) { (this.ouvintes[e] ||= []).push(f); } attachShadow() { return (this.shadow = new No('#shadow')); }
  clique() { (this.ouvintes.click || []).forEach((f) => f({})); }
  remove() { this.isConnected = false; if (this.pai) this.pai.filhos = this.pai.filhos.filter((f) => f !== this); }
  getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(16) }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(Math.min(w * h * 4, 1 << 20)) }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); }
  achar(fn, out = []) { if (fn(this)) out.push(this); this.filhos.forEach((f) => f.achar && f.achar(fn, out)); if (this.shadow) this.shadow.achar(fn, out); return out; }
}

const ORDEM = ['data/base.js', 'domain/metrics.js', 'data-loader.js', 'visualization/quadras.js', 'visualization/layer.js'];

// opcoes.auto: se true, aoMudarMapa entrega o mapa na hora (como o módulo de transporte faz).
function ambiente(opcoes = {}) {
  const g = globalThis, antes = { setTimeout: g.setTimeout, clearTimeout: g.clearTimeout, setInterval: g.setInterval, clearInterval: g.clearInterval };
  g.window = g; g.TrilhosCrime = {}; delete g.__CRIME_BASE__;
  const corpo = new No('body'), porId = {};
  g.document = { body: corpo, createElement: (t) => new No(t), createTextNode: (t) => Object.assign(new No('#t'), { _txt: String(t) }), getElementById: (id) => corpo.achar((n) => n.id === id)[0] || porId[id] || null };
  const mem = {}; g.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const rec = { poligonos: [], marcadores: [], ativos: new Set(), listeners: [], timers: [], intervalos: [], mapas: [] };
  g.setTimeout = (fn, ms) => { const t = { fn, ms, vivo: true }; rec.timers.push(t); return t; };
  g.clearTimeout = (t) => { if (t) t.vivo = false; };
  g.setInterval = (fn) => { rec.intervalos.push(fn); return rec.intervalos.length; }; g.clearInterval = () => {};
  rec.disparar = async () => { const t = rec.timers.filter((x) => x.vivo); rec.timers = []; for (const x of t) { x.vivo = false; await x.fn(); } };
  class OverlayView {
    setMap(m) { if (m && !this._m) { this._m = m; rec.ativos.add(this); this.onAdd && this.onAdd(); this.draw && this.draw(); } else if (!m && this._m) { this._m = null; rec.ativos.delete(this); this.onRemove && this.onRemove(); } }
    getMap() { return this._m || null; } getPanes() { return { overlayLayer: new No('div') }; }
    getProjection() { return { fromLatLngToDivPixel: (l) => ({ x: l.lng() * 1000, y: -l.lat() * 1000 }) }; }
  }
  const forma = (lista) => class { constructor(o) { this.o = o; this.map = o.map || null; lista.push(this); } setMap(m) { this.map = m; } setOptions(o) { Object.assign(this.o, o); } setLabel(l) { this.rotulo = l; } addListener(ev, fn) { (this.ouv ||= {})[ev] = fn; return {}; } clicar() { this.ouv && this.ouv.click && this.ouv.click({}); } };
  // --- Google Maps simulado: Map (com os métodos que a extensão intercepta), Polyline, Circle, Point, importLibrary
  rec.linhas = []; rec.circulos = []; rec.avancados = []; rec.mapasGoogle = [];
  rec.importLibrary = () => Promise.resolve({ AdvancedMarkerElement: class { constructor(o) { this.o = o; this.map = null; rec.avancados.push(this); } addListener() { return {}; } } });
  class MapaGoogle { constructor(div, o) { this.div = div; this.o = o || {}; this.ouv = []; rec.mapasGoogle.push(this); } getDiv() { return this.div; } get(k) { return this.o[k]; } getZoom() { return 15; } getBounds() { return { getSouthWest: () => ({ lat: () => -23.7, lng: () => -46.8 }), getNorthEast: () => ({ lat: () => -23.4, lng: () => -46.4 }) }; } getCenter() {} setOptions() {} panTo() {} fitBounds() {} addListener(ev, fn) { const h = { ev, fn, removido: false, mapa: this }; rec.listeners.push(h); return h; } }
  g.Node = No; g.Window = class Window {};
  rec.gms = []; g.document.querySelectorAll = (sel) => (sel === '.gm-style' ? rec.gms : []);
  g.google = { maps: { Map: MapaGoogle, Polyline: forma(rec.linhas), Circle: forma(rec.circulos), Point: class { constructor(x, y) { this.x = x; this.y = y; } }, importLibrary: (n) => rec.importLibrary(n), OverlayView, LatLng: class { constructor(a, b) { this.a = a; this.b = b; } lat() { return this.a; } lng() { return this.b; } }, SymbolPath: { CIRCLE: 0 }, Polygon: forma(rec.poligonos), Marker: forma(rec.marcadores),
    event: { removeListener: (h) => { if (h) h.removido = true; } } } };
  const limites = { getSouthWest: () => ({ lat: () => -23.7, lng: () => -46.8 }), getNorthEast: () => ({ lat: () => -23.4, lng: () => -46.4 }) };
  const criarMapa = (nome = 'mapa') => { const m = { nome, getZoom: () => 13, getBounds: () => limites, getDiv: () => ({ isConnected: true }), get: () => 'mapid', addListener(ev, fn) { const h = { ev, fn, removido: false, mapa: m }; rec.listeners.push(h); return h; } }; rec.mapas.push(m); return m; };
  const cbs = []; g.__TRILHOS__ = { getMap: () => null, aoMudarMapa: (cb) => { cbs.push(cb); if (opcoes.auto) cb(criarMapa()); } };
  rec.criarMapa = criarMapa; rec.cbs = cbs;
  rec.ouvintesVivos = (m) => rec.listeners.filter((h) => !h.removido && (!m || h.mapa === m)).length;
  rec.formasVivas = () => rec.poligonos.filter((p) => p.map).length + rec.marcadores.filter((p) => p.map).length;
  rec.qtdPaineis = () => corpo.filhos.filter((n) => n.shadow).length;
  rec.painel = () => corpo.filhos.find((n) => n.shadow);
  rec.botao = (rotulo) => { const p = rec.painel(); return p && p.shadow.achar((n) => n.tag === 'button' && n.textContent === rotulo)[0]; };
  rec.carregarTransporte = (estacoes, linhas) => { g.__ESTACOES_SP__ = estacoes; g.__LINHAS_SP__ = linhas; const p = path.join(__dirname, '..', '..', 'content.js'); delete require.cache[require.resolve(p)]; const n = rec.intervalos.length; require(p); return rec.intervalos[n]; };
  const carregar = () => { for (const f of ORDEM) { const p = path.join(__dirname, '..', f); if (f.endsWith('base.js')) (0, eval)(fs.readFileSync(p, 'utf8')); else { delete require.cache[require.resolve(p)]; require(p); } } };
  carregar();
  rec.restaurar = () => Object.assign(g, antes);
  rec.T = g.TrilhosCrime;
  return rec;
}
// Deixa as promessas pendentes resolverem (sem depender de timers reais).
const esperar = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
// Execução com restauração dos timers mesmo se o teste falhar.
const com = (opcoes, fn) => async () => { const a = ambiente(opcoes); try { await fn(a); } finally { a.restaurar(); } };
module.exports = { ambiente, esperar, com, No };
