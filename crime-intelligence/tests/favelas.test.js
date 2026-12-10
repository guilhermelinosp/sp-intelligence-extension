// Camada de Favelas e Comunidades Urbanas (IBGE, Censo 2022): integridade dos dados, cobertura da Grande SP, geometria original x simplificada,
// pipeline (tools/favelas) e renderização (favelas/layer.js). Sem rede: usa os arquivos gerados e versionados.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const raiz = path.join(__dirname, '..', '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const original = JSON.parse(ler('favelas/data/fcu-original.geojson'));
const win = {}; new Function('window', ler('favelas/data/fcu.js'))(win);
const dados = win.__FCU__, simples = dados.geojson, meta = dados.meta;
const rmsp = JSON.parse(ler('tools/favelas/rmsp.json'));
const geo = () => import(pathToFileURL(path.join(raiz, 'tools/favelas/geo.mjs')));
const build = () => import(pathToFileURL(path.join(raiz, 'tools/favelas/build.mjs')));
const aneis = (f) => f.geometry.coordinates.flat();

test('fonte e metadados: IBGE Censo 2022 rastreável, iguais nos dois arquivos', () => {
  assert.equal(meta.anoReferencia, 2022);
  assert.match(meta.fonte.url, /^https:\/\/ftp\.ibge\.gov\.br\/Censos\/Censo_Demografico_2022\//);
  assert.match(meta.fonte.sha256, /^[0-9a-f]{64}$/); assert.match(meta.ingestaoEm, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(meta.totalBrasil, 12348, 'o IBGE publica 12.348 FCUs');
  assert.equal(meta.validacao.registros, 12348); assert.equal(meta.validacao.idsUnicos, 12348); assert.equal(meta.validacao.geometriasDuplicadas, 0);
  assert.equal(meta.validacao.aneisSemAreaNaGrandeSP, 0, 'anéis degenerados da fonte existem fora da Grande SP, não dentro');
  assert.deepEqual(original.metadata, meta, 'a geometria original e a simplificada vêm da mesma ingestão');
});

test('metadados da topologia e da simplificação coerentes com os dados', () => {
  assert.deepEqual(meta.topologia.original, { autoIntersecoes: [], sobreposicoes: [] });
  assert.deepEqual(meta.topologia.simplificada, { autoIntersecoes: [], sobreposicoes: [] });
  assert.ok(meta.simplificacao.verticesCompartilhados > 5000);
  assert.equal(meta.simplificacao.poligonosRevertidosAoOriginal, 0);
});

test('integridade: ids únicos de 11 dígitos, prefixados pelo município, propriedades completas', () => {
  const ids = new Set();
  for (const f of simples.features) {
    const p = f.properties; assert.deepEqual(Object.keys(p).sort(), ['cod_municipio', 'id', 'municipio', 'nome']);
    assert.match(p.id, /^\d{11}$/); assert.ok(p.id.startsWith(p.cod_municipio), p.id); assert.ok(p.nome && p.municipio, p.id);
    assert.ok(!ids.has(p.id), 'duplicado ' + p.id); ids.add(p.id);
  }
  assert.equal(ids.size, simples.features.length); assert.equal(meta.feicoes, ids.size);
  assert.equal(Object.values(meta.recorte.porMunicipio).reduce((a, b) => a + b, 0), ids.size);
});

test('cobertura: os 39 municípios da Grande SP, códigos oficiais válidos; os sem FCU no IBGE estão documentados', async () => {
  const { dvMunicipio } = await geo();
  assert.equal(rmsp.municipios.length, 39); assert.equal(new Set(rmsp.municipios.map((m) => m.codigo)).size, 39);
  for (const m of rmsp.municipios) assert.equal(dvMunicipio(m.codigo), +m.codigo[6], 'dígito verificador de ' + m.nome);
  const nomes = new Map(rmsp.municipios.map((m) => [m.codigo, m.nome])), cont = {};
  for (const f of simples.features) { assert.ok(nomes.has(f.properties.cod_municipio), 'fora da Grande SP: ' + f.properties.municipio); assert.equal(nomes.get(f.properties.cod_municipio), f.properties.municipio); cont[f.properties.cod_municipio] = (cont[f.properties.cod_municipio] || 0) + 1; }
  assert.deepEqual(cont, meta.recorte.porMunicipio);
  const sem = rmsp.municipios.filter((m) => !cont[m.codigo]);
  assert.deepEqual(meta.recorte.semFcu, sem); assert.equal(meta.recorte.comFcu + sem.length, 39);
  assert.ok(cont['3550308'] > 1000, 'São Paulo concentra a maior parte das FCUs');
  assert.deepEqual(sem.map((m) => m.nome).sort(), ['Guararema', 'Juquitiba', 'Salesópolis', 'Santa Isabel', 'São Caetano do Sul', 'São Lourenço da Serra', 'Vargem Grande Paulista']);
});

test('geometria válida nos dois arquivos: anéis fechados, finitos, na região, orientação RFC 7946', async () => {
  const { areaAssinada } = await geo();
  for (const arq of [original, simples]) for (const f of arq.features) {
    assert.equal(f.geometry.type, 'MultiPolygon');
    for (const poli of f.geometry.coordinates) poli.forEach((a, i) => {
      assert.ok(a.length >= 4, f.properties.id); assert.deepEqual(a[0], a[a.length - 1], 'anel aberto ' + f.properties.id);
      for (const [x, y] of a) assert.ok(Number.isFinite(x) && x > -47.6 && x < -45.4 && y > -24.2 && y < -23.0, `fora da Grande SP: ${f.properties.id} ${x},${y}`);
      const s = areaAssinada(a); assert.ok(i === 0 ? s > 0 : s < 0, `orientação ${f.properties.id} anel ${i}`);
    });
  }
});

test('original preservado, simplificado só para desenhar: mesmos ids e propriedades, vértices é subconjunto, área quase igual', async () => {
  const { areaAssinada } = await geo();
  assert.equal(original.features.length, simples.features.length);
  let vo = 0, vs = 0, ao = 0, dif = 0;
  original.features.forEach((fo, i) => {
    const fs_ = simples.features[i]; assert.deepEqual(fs_.properties, fo.properties);
    const po = fo.geometry.coordinates, ps = fs_.geometry.coordinates; assert.equal(ps.length, po.length, 'mesmo número de polígonos ' + fo.properties.id);
    po.forEach((poli, k) => poli.forEach((a, j) => {
      const b = ps[k][j]; vo += a.length; vs += b.length; assert.ok(b.length <= a.length);
      const conj = new Set(a.map((p) => p.join(','))); for (const p of b) assert.ok(conj.has(p.join(',')), 'vértice inventado em ' + fo.properties.id);
      const sa = Math.abs(areaAssinada(a)), sb = Math.abs(areaAssinada(b)); ao += sa; dif += Math.abs(sa - sb);
    }));
  });
  assert.equal(vo, meta.vertices.original); assert.equal(vs, meta.vertices.simplificado); assert.ok(vs < vo * 0.65, 'a simplificação reduz de verdade');
  assert.ok(dif / ao < 0.01, 'desvio de área ' + ((dif / ao) * 100).toFixed(3) + '% (limite 1%)');
});

test('consistência dos polígonos: áreas plausíveis (0,05 a 200 ha), nomes íntegros, ordenado por id', async () => {
  const { areaHectares } = await geo(); let soma = 0;
  original.features.forEach((f, i) => {
    let ha = 0; for (const poli of f.geometry.coordinates) { ha += areaHectares(poli[0]); for (const h of poli.slice(1)) ha -= areaHectares(h); }
    assert.ok(ha > 0.05 && ha < 200, f.properties.id + ' ' + f.properties.nome + ' ' + ha.toFixed(3) + ' ha'); soma += ha;
    assert.equal(f.properties.nome, f.properties.nome.trim()); assert.ok(!/\uFFFD/.test(f.properties.nome + f.properties.municipio));
    if (i) assert.ok(original.features[i - 1].properties.id < f.properties.id, 'ordem por id');
  });
  assert.ok(soma > 10000 && soma < 16000, 'soma ' + soma.toFixed(0) + ' ha (≈ 129 km² esperado)');
});

test('borda comum preservada: todo vértice compartilhado entre duas comunidades continua nas duas, na simplificada', () => {
  const dono = new Map(), chave = (v) => v[0] + ',' + v[1];
  original.features.forEach((f, i) => { for (const poli of f.geometry.coordinates) for (const a of poli) for (const v of a) { const k = chave(v), d = dono.get(k); if (d === undefined) dono.set(k, new Set([i])); else d.add(i); } });
  const compart = [...dono].filter(([, s]) => s.size > 1); assert.equal(compart.length, meta.simplificacao.verticesCompartilhados);
  const vivos = simples.features.map((f) => new Set(f.geometry.coordinates.flat(2).length ? f.geometry.coordinates.flatMap((p) => p.flatMap((a) => a.map(chave))) : []));
  for (const [k, s] of compart) for (const i of s) assert.ok(vivos[i].has(k), 'vértice compartilhado perdido: ' + k + ' em ' + simples.features[i].properties.id);
});

test('pipeline: validar rejeita contagem errada, id duplicado, anel aberto, coordenada inválida e id fora do município', async () => {
  const { validar } = await build();
  const quad = [[-46.6, -23.5], [-46.5, -23.5], [-46.5, -23.4], [-46.6, -23.5]];
  const ok = (id, mun = '3550308') => ({ cd_fcu: id, cd_mun: mun, nm_fcu: 'X' });
  const L = [ok('35503080001'), ok('35503080002')], F = [{ aneis: [quad] }, { aneis: [quad.map((p) => [p[0] + 0.1, p[1]])] }];
  assert.equal(validar(L, F, 2).idsUnicos, 2);
  assert.throws(() => validar(L, F, 3), /registros/);
  assert.throws(() => validar([ok('35503080001'), ok('35503080001')], F, 2), /duplicado/);
  assert.throws(() => validar(L, [{ aneis: [quad.slice(0, 3)] }, F[1]], 2), /aberto|menos de 4/);
  assert.throws(() => validar(L, [{ aneis: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }, F[1]], 2), /coordenada inválida/);
  assert.throws(() => validar([ok('35503080001', '3550309'), L[1]], F, 2), /não começa/);
  assert.throws(() => validar(L, [{ aneis: [] }, F[1]], 2), /sem geometria/);
  assert.throws(() => validar(L, F.slice(0, 1), 2), /contagens diferentes/);
  assert.equal(validar(L, [{ aneis: [[[-46, -23], [-46, -23], [-46, -23], [-46, -23]]] }, F[1]], 2).aneisSemArea.length, 1, 'anel degenerado é registrado, não corrigido');
});

test('geo: orientação, furos no exterior que os contém, DV do IBGE, formato inválido', async () => {
  const g = await geo();
  assert.equal(g.dvMunicipio('3550308'), 8); assert.equal(g.dvMunicipio('3547809'), 9);
  const ext = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]; // horário (shapefile)
  const furo = [[2, 2], [8, 2], [8, 8], [2, 8], [2, 2]]; // anti-horário (shapefile)
  const outro = [[20, 0], [20, 10], [30, 10], [30, 0], [20, 0]];
  const mp = g.aneisParaMultiPolygon([ext, outro, furo]);
  assert.equal(mp.length, 2); assert.equal(mp[0].length, 2, 'o furo foi para o exterior que o contém'); assert.equal(mp[1].length, 1);
  assert.ok(g.areaAssinada(mp[0][0]) > 0 && g.areaAssinada(mp[0][1]) < 0);
  const s = g.simplificar([[0, 0], [1, 0.000001], [2, 0], [2, 2], [0, 0]], 0.001); assert.deepEqual(s[0], [0, 0]); assert.deepEqual(s[s.length - 1], [0, 0]);
  assert.throws(() => g.lerShp(Buffer.alloc(120)), /shapefile/);
});

// ---- Renderização (favelas/layer.js) com stubs do Google Maps ----
const latlng = (lat, lng) => ({ lat: () => lat, lng: () => lng });
function carregarCamada({ comDados = true, quebra = false, base = dados } = {}) {
  const g = globalThis, antes = { google: g.google, __TRILHOS__: g.__TRILHOS__, __FCU__: g.__FCU__, si: g.setInterval, TF: g.TrilhosFavelas };
  const camadas = []; const cbs = [];
  // Data SEM addListener: se a camada voltar a depender de eventos do polígono (que o tornam clicável), o teste quebra.
  g.google = { maps: { Data: class { constructor(o) { if (quebra) throw new Error('sem Data'); this.opts = o; this.map = o.map; camadas.push(this); } addGeoJson(x) { this.geo = x; } setMap(m) { this.map = m; } } } };
  g.__TRILHOS__ = { aoMudarMapa: (cb) => cbs.push(cb) }; if (comDados) g.__FCU__ = base; else delete g.__FCU__;
  let tick; g.setInterval = (f) => { tick = f; return 1; };
  const arq = path.join(raiz, 'favelas', 'layer.js'); delete require.cache[require.resolve(arq)]; require(arq); g.setInterval = antes.si;
  const chamadas = [];
  const mapa = (n) => { const ouv = []; return { n, ouv, div: { title: 'titulo do site' }, getDiv() { return this.div; }, addListener(ev, fn) { const l = { ev, fn, removido: false, remove() { l.removido = true; } }; ouv.push(l); chamadas.push('addListener:' + ev); return l; },
    setZoom() { chamadas.push('setZoom'); }, setCenter() { chamadas.push('setCenter'); }, panTo() { chamadas.push('panTo'); }, fitBounds() { chamadas.push('fitBounds'); }, setOptions() { chamadas.push('setOptions'); }, mover(lat, lng) { ouv.find((l) => l.ev === 'mousemove' && !l.removido).fn({ latLng: latlng(lat, lng) }); }, sair() { ouv.find((l) => l.ev === 'mouseout').fn({}); } }; };
  return { camadas, cbs, tick, chamadas, mapa, L: g.TrilhosFavelas, restaurar() { g.google = antes.google; g.__TRILHOS__ = antes.__TRILHOS__; if (antes.__FCU__) g.__FCU__ = antes.__FCU__; else delete g.__FCU__; if (antes.TF) g.TrilhosFavelas = antes.TF; else delete g.TrilhosFavelas; } };
}
const feicao = (nome, municipio, coords) => ({ type: 'Feature', properties: { id: '1', nome, municipio, cod_municipio: '0' }, geometry: { type: 'MultiPolygon', coordinates: coords } });
const quad = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const inv = (a) => a.slice().reverse();
// Ponto estritamente dentro do exterior de uma feição real (varredura da caixa, ray casting independente da camada).
function pontoDentro(f) {
  const r = f.geometry.coordinates[0][0], xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  const dentro = (x, y) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
  for (let i = 1; i < 40; i++) for (let j = 1; j < 40; j++) { const x = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 40, y = Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 40; if (dentro(x, y)) return [x, y]; }
  throw new Error('sem ponto interno');
}

test('renderização: assina o mapa, desenha todas as feições em roxo semitransparente com contorno e polígonos NÃO clicáveis', () => {
  const c = carregarCamada(); try {
    c.tick(); assert.equal(c.cbs.length, 1); const m = c.mapa(1); c.cbs[0](m);
    assert.equal(c.camadas.length, 1); const d = c.camadas[0];
    assert.equal(d.map, m); assert.equal(d.geo.features.length, meta.feicoes);
    const e = d.opts.style; assert.ok(e.fillOpacity > 0 && e.fillOpacity < 0.6, 'semitransparente'); assert.equal(e.fillColor, '#6a1b9a'); assert.ok(e.strokeWeight > 0 && e.strokeColor);
    assert.equal(e.clickable, false, 'polígono clicável engole clique, arrasto e duplo clique do mapa do portal');
  } finally { c.restaurar(); }
});

test('tooltip: nome e município quando o mouse está dentro do polígono (feição real), título do site restaurado ao sair', () => {
  const c = carregarCamada(); try {
    const m = c.mapa(1); c.L.iniciar(m); const f = simples.features.find((x) => x.properties.nome === 'Paraisópolis'); const [x, y] = pontoDentro(f);
    m.mover(y, x); assert.equal(m.div.title, 'Paraisópolis (São Paulo)');
    m.mover(-23.5614, -46.6559); assert.equal(m.div.title, 'titulo do site', 'fora de qualquer polígono volta ao título original'); // Av. Paulista
    m.mover(y, x); m.sair(); assert.equal(m.div.title, 'titulo do site');
    m.ouv.find((l) => l.ev === 'mousemove').fn({}); assert.equal(m.div.title, 'titulo do site', 'evento sem latLng é ignorado');
  } finally { c.restaurar(); }
});

test('tooltip: furo não conta, sobreposição devolve a primeira feição, só escreve no DOM quando muda', () => {
  const base = { meta: {}, geojson: { type: 'FeatureCollection', features: [
    feicao('Com Furo', 'Cidade A', [[quad(0, 0, 10), inv(quad(3, 3, 4))]]),
    feicao('Sem Município', '', [[quad(20, 0, 5)]]),
  ] } };
  const c = carregarCamada({ base }); try {
    const m = c.mapa(1); c.L.iniciar(m);
    m.mover(1, 1); assert.equal(m.div.title, 'Com Furo (Cidade A)');
    m.mover(5, 5); assert.equal(m.div.title, 'titulo do site', 'ponto no furo está fora da comunidade');
    m.mover(2, 22); assert.equal(m.div.title, 'Sem Município');
    let escritas = 0; let t = m.div.title; Object.defineProperty(m.div, 'title', { get: () => t, set: (v) => { escritas++; t = v; } });
    m.mover(2, 22); m.mover(3, 23); m.mover(2.5, 24); assert.equal(escritas, 0, 'mesmo texto não reescreve o atributo a cada movimento');
  } finally { c.restaurar(); }
});

test('renderização: idempotente por mapa; mapa novo solta o anterior (polígonos, ouvintes e tooltip); desmontar é seguro', () => {
  const c = carregarCamada(); try {
    const a = c.mapa('a'), b = c.mapa('b');
    c.L.iniciar(a); c.L.iniciar(a); assert.equal(c.camadas.length, 1, 'mesmo mapa não recria'); assert.equal(a.ouv.length, 2);
    const f = simples.features[0], [x, y] = pontoDentro(f); a.mover(y, x); assert.notEqual(a.div.title, 'titulo do site');
    c.L.iniciar(b); assert.equal(c.camadas.length, 2); assert.equal(c.camadas[0].map, null); assert.ok(a.ouv.every((l) => l.removido)); assert.equal(a.div.title, 'titulo do site'); assert.equal(c.camadas[1].map, b);
    c.L.desmontar(); c.L.desmontar(); assert.equal(c.camadas[1].map, null); assert.ok(b.ouv.every((l) => l.removido)); c.L.iniciar(null); assert.equal(c.camadas.length, 2);
  } finally { c.restaurar(); }
});

test('renderização: só observa o mapa (mousemove/mouseout), não o move nem reconfigura; falhas viram aviso, nunca exceção', () => {
  const c = carregarCamada(); const aviso = console.warn; let avisos = 0; console.warn = () => { avisos++; };
  try {
    const m = c.mapa(1); const antes = Object.keys(globalThis).sort(); c.L.iniciar(m);
    assert.deepEqual(c.chamadas, ['addListener:mousemove', 'addListener:mouseout'], 'nenhum método que mova ou reconfigure o mapa'); assert.deepEqual(Object.keys(globalThis).sort(), antes, 'nenhum global novo');
  } finally { console.warn = aviso; c.restaurar(); }
  const sem = carregarCamada({ comDados: false }); console.warn = () => { avisos++; };
  try { sem.L.iniciar(sem.mapa(1)); assert.equal(sem.camadas.length, 0); assert.equal(avisos, 1, 'sem dados: avisa e segue'); } finally { console.warn = aviso; sem.restaurar(); }
  const q = carregarCamada({ quebra: true }); console.warn = () => { avisos++; };
  try { q.L.iniciar(q.mapa(1)); q.L.iniciar(q.mapa(1)); assert.equal(avisos, 3, 'não ficou marcado como ativo; tenta no próximo mapa'); } finally { console.warn = aviso; q.restaurar(); }
});

test('desempenho: a busca do tooltip em 5.000 pontos aleatórios da Grande SP leva poucos milissegundos', () => {
  const c = carregarCamada(); try {
    const m = c.mapa(1); c.L.iniciar(m); const t0 = process.hrtime.bigint();
    for (let i = 0; i < 5000; i++) m.mover(-24.0 + ((i * 7919) % 1000) / 1000 * 0.9, -47.0 + ((i * 104729) % 1000) / 1000 * 1.2);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6; assert.ok(ms < 500, ms.toFixed(1) + ' ms para 5.000 movimentos');
  } finally { c.restaurar(); }
});

test('compatibilidade: manifest carrega os dados antes da camada, depois do transporte e do crime, e sem rede', () => {
  const m = JSON.parse(ler('manifest.json')); const js = m.content_scripts[0].js;
  for (const f of ['favelas/data/fcu.js', 'favelas/layer.js']) assert.ok(fs.existsSync(path.join(raiz, f)), f);
  assert.ok(js.indexOf('favelas/data/fcu.js') < js.indexOf('favelas/layer.js'));
  assert.ok(js.indexOf('content.js') < js.indexOf('favelas/layer.js'), 'depende de window.__TRILHOS__ do transporte');
  assert.ok(!ler('favelas/layer.js').match(/\bfetch\(|XMLHttpRequest|sendBeacon/), 'a camada não faz requisição');
  assert.ok(!(m.permissions || []).length && !(m.host_permissions || []).length, 'sem permissões novas');
});
