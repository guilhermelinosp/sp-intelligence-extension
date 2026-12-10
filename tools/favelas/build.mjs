// Favelas e Comunidades Urbanas (IBGE, Censo 2022): baixa o shapefile oficial, valida, recorta nos 39 municípios da Grande SP
// e gera os dados da camada. Sem dependências (usa o `unzip` do sistema). Uso: node tools/favelas/build.mjs [--refazer-download]
//
// Saídas (idempotentes: refazer não duplica nada, o conteúdo só muda se a fonte ou os parâmetros mudarem):
//   favelas/data/fcu-original.geojson  geometria ORIGINAL do IBGE (6 casas decimais ≈ 0,1 m); rastreabilidade, a extensão não carrega
//   favelas/data/fcu.js                geometria SIMPLIFICADA, só para desenhar (window.__FCU__ = { meta, geojson })
// Cache (fora do Git): tools/favelas/data/ guarda o .zip original e os arquivos extraídos.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lerDbf, lerShp, areaAssinada, aneisParaMultiPolygon, arredondar, simplificarProtegido, dvMunicipio } from './geo.mjs';
import { temAutoIntersecao, sobreposicoes } from './topologia.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.join(aqui, '..', '..');
const CACHE = path.join(aqui, 'data');
export const FONTE = {
  nome: 'IBGE, Censo Demográfico 2022: Favelas e Comunidades Urbanas (polígonos)',
  pagina: 'https://www.ibge.gov.br/geociencias/organizacao-do-territorio/tipologias-do-territorio/15788',
  url: 'https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Favelas_e_comunidades_urbanas_Resultados_do_universo/arquivos_vetoriais/poligonos_FCUs_shp.zip',
  arquivo: 'poligonos_FCUs_shp.zip',
  base: 'qg_2022_670_fcu_agreg',
};
export const TOTAL_BRASIL = 12348; // número oficial de FCUs do Censo 2022 (IBGE)
export const TOLERANCIA = 0.00002; // graus (≈ 2 m): só afeta o desenho
export const CASAS = 6; // ≈ 0,11 m

async function baixar() {
  fs.mkdirSync(CACHE, { recursive: true });
  const zip = path.join(CACHE, FONTE.arquivo);
  if (!fs.existsSync(zip) || process.argv.includes('--refazer-download')) {
    console.log('baixando', FONTE.url);
    const r = await fetch(FONTE.url); if (!r.ok) throw new Error('download falhou: HTTP ' + r.status);
    fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    fs.writeFileSync(zip + '.cabecalhos.json', JSON.stringify({ lastModified: r.headers.get('last-modified'), baixadoEm: new Date().toISOString() }));
  }
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
  const dir = path.join(CACHE, 'shp'); fs.mkdirSync(dir, { recursive: true });
  execFileSync('unzip', ['-oq', zip, '-d', dir]);
  let lastModified = null; try { lastModified = JSON.parse(fs.readFileSync(zip + '.cabecalhos.json', 'utf8')).lastModified; } catch (e) {}
  return { dir, sha256, bytes: fs.statSync(zip).size, lastModified };
}

// Validação de integridade da base inteira (Brasil). Qualquer falha interrompe: nada é gerado a partir de dado inconsistente.
export function validar(linhas, formas, total = TOTAL_BRASIL) {
  const erro = (m) => { throw new Error('integridade: ' + m); };
  if (linhas.length !== formas.length) erro(`DBF (${linhas.length}) e SHP (${formas.length}) com contagens diferentes`);
  if (linhas.length !== total) erro(`${linhas.length} registros; o IBGE publica ${total}`);
  const ids = new Set(), hashes = new Set(); let geomDuplicadas = 0; const aneisSemArea = []; // artefatos da fonte: registrados, nunca corrigidos em silêncio
  linhas.forEach((p, i) => {
    if (!/^\d{11}$/.test(p.cd_fcu)) erro('cd_fcu inválido: ' + p.cd_fcu);
    if (!p.cd_fcu.startsWith(p.cd_mun)) erro(`cd_fcu ${p.cd_fcu} não começa pelo município ${p.cd_mun}`);
    if (ids.has(p.cd_fcu)) erro('cd_fcu duplicado: ' + p.cd_fcu); ids.add(p.cd_fcu);
    if (!p.nm_fcu) erro('sem nome: ' + p.cd_fcu);
    const aneis = formas[i].aneis; if (!aneis.length) erro('sem geometria: ' + p.cd_fcu);
    for (const a of aneis) {
      if (a.length < 4) erro('anel com menos de 4 pontos: ' + p.cd_fcu);
      const [x0, y0] = a[0], [x1, y1] = a[a.length - 1]; if (x0 !== x1 || y0 !== y1) erro('anel aberto: ' + p.cd_fcu);
      for (const [x, y] of a) if (!Number.isFinite(x) || !Number.isFinite(y) || x < -75 || x > -33 || y < -34 || y > 6) erro('coordenada inválida: ' + p.cd_fcu);
      if (areaAssinada(a) === 0) aneisSemArea.push({ id: p.cd_fcu, municipio: p.cd_mun });
    }
    const h = crypto.createHash('md5').update(JSON.stringify(aneis)).digest('hex'); if (hashes.has(h)) geomDuplicadas++; hashes.add(h);
  });
  return { registros: linhas.length, idsUnicos: ids.size, geometriasDuplicadas: geomDuplicadas, aneisSemArea };
}

const contar = (polis) => polis.reduce((s, p) => s + p.reduce((t, a) => t + a.length, 0), 0);

export async function main() {
  const rmsp = JSON.parse(fs.readFileSync(path.join(aqui, 'rmsp.json'), 'utf8'));
  for (const m of rmsp.municipios) if (dvMunicipio(m.codigo) !== +m.codigo[6]) throw new Error('código de município com dígito verificador inválido: ' + m.codigo);
  if (rmsp.municipios.length !== 39) throw new Error('a Grande SP deve ter 39 municípios, há ' + rmsp.municipios.length);
  const src = await baixar();
  if (!/SIRGAS_2000/.test(fs.readFileSync(path.join(src.dir, FONTE.base + '.prj'), 'latin1'))) throw new Error('CRS inesperado (esperado SIRGAS 2000)');
  const { linhas } = lerDbf(fs.readFileSync(path.join(src.dir, FONTE.base + '.dbf')));
  const formas = lerShp(fs.readFileSync(path.join(src.dir, FONTE.base + '.shp')));
  const validacao = validar(linhas, formas);
  const codigos = new Map(rmsp.municipios.map((m) => [m.codigo, m.nome]));
  const noRecorte = validacao.aneisSemArea.filter((a) => codigos.has(a.municipio));
  if (noRecorte.length) throw new Error('integridade: anéis sem área dentro da Grande SP: ' + noRecorte.map((a) => a.id).join(','));
  validacao.aneisSemAreaTotal = validacao.aneisSemArea.length; validacao.aneisSemAreaNaGrandeSP = 0;
  validacao.comunidadesComAneisSemAreaForaDoRecorte = [...new Set(validacao.aneisSemArea.map((a) => a.id))].length; delete validacao.aneisSemArea;

  const original = [], simples = []; const porMun = {};
  const recorte = [];
  linhas.forEach((p, i) => {
    if (!codigos.has(p.cd_mun)) return;
    if (codigos.get(p.cd_mun) !== p.nm_mun) throw new Error(`nome de município diverge do IBGE: ${p.cd_mun} ${p.nm_mun} != ${codigos.get(p.cd_mun)}`);
    recorte.push({ props: { id: p.cd_fcu, nome: p.nm_fcu, municipio: p.nm_mun, cod_municipio: p.cd_mun }, polis: aneisParaMultiPolygon(formas[i].aneis).map((poli) => poli.map((a) => arredondar(a, CASAS))) });
    porMun[p.cd_mun] = (porMun[p.cd_mun] || 0) + 1;
  });
  recorte.sort((a, b) => (a.props.id < b.props.id ? -1 : 1));

  // Topologia do ORIGINAL (a fonte): defeitos existentes são registrados, nunca corrigidos em silêncio.
  const feicoes = (arr) => arr.map((f) => ({ id: f.props.id, coords: f.polis }));
  const autoOrig = recorte.filter((f) => f.polis.some(temAutoIntersecao)).map((f) => f.props.id);
  const parOrig = sobreposicoes(feicoes(recorte));
  // Vértices compartilhados entre comunidades diferentes: protegidos na simplificação (borda comum idêntica dos dois lados).
  const dono = new Map(); recorte.forEach((f, i) => { for (const poli of f.polis) for (const a of poli) for (const v of a) { const k = v[0] + ',' + v[1], d = dono.get(k); if (d === undefined) dono.set(k, i); else if (d !== i) dono.set(k, -1); } });
  const protegido = (v) => dono.get(v[0] + ',' + v[1]) === -1; const compartilhados = [...dono.values()].filter((d) => d === -1).length;
  // Por polígono: tolerância cheia; se a simplificação criar auto-interseção que o original não tinha, reduz a tolerância (÷2, ÷4) e, por fim, mantém o original.
  let reduzidos = 0, revertidos = 0;
  const simplificaPoli = (poli, orig) => {
    if (orig) return poli;
    for (const tol of [TOLERANCIA, TOLERANCIA / 2, TOLERANCIA / 4]) { const s = poli.map((a) => simplificarProtegido(a, tol, protegido)); if (!temAutoIntersecao(s)) { if (tol !== TOLERANCIA) reduzidos++; return s; } }
    revertidos++; return poli;
  };
  let simp = recorte.map((f) => f.polis.map((poli) => simplificaPoli(poli, f.polis.length && autoOrig.includes(f.props.id))));
  // Sobreposições novas (ausentes no original) nascidas da simplificação: reverte as comunidades envolvidas ao original e confere de novo.
  const conj = new Set(parOrig.map((p) => p.join('~'))); let rodadas = 0, novas;
  for (;;) {
    novas = sobreposicoes(recorte.map((f, i) => ({ id: f.props.id, coords: simp[i] }))).filter((p) => !conj.has(p.join('~')));
    if (!novas.length) break; if (++rodadas > 3) throw new Error('integridade: a simplificação criou sobreposições novas: ' + novas.length);
    const ids = new Set(novas.flat()); recorte.forEach((f, i) => { if (ids.has(f.props.id)) { simp[i] = f.polis; revertidos++; } });
  }
  const autoSimp = recorte.filter((f, i) => simp[i].some(temAutoIntersecao)).map((f) => f.props.id).filter((id) => !autoOrig.includes(id));
  if (autoSimp.length) throw new Error('integridade: a simplificação criou auto-interseções: ' + autoSimp.join(','));
  const parSimp = sobreposicoes(recorte.map((f, i) => ({ id: f.props.id, coords: simp[i] })));
  let vo = 0, vs = 0;
  recorte.forEach((f, i) => {
    vo += contar(f.polis); vs += contar(simp[i]);
    original.push({ type: 'Feature', properties: f.props, geometry: { type: 'MultiPolygon', coordinates: f.polis } });
    simples.push({ type: 'Feature', properties: f.props, geometry: { type: 'MultiPolygon', coordinates: simp[i] } });
  });
  const semFcu = rmsp.municipios.filter((m) => !porMun[m.codigo]);

  const meta = {
    fonte: { nome: FONTE.nome, pagina: FONTE.pagina, url: FONTE.url, arquivo: FONTE.arquivo, sha256: src.sha256, bytes: src.bytes, publicadoEm: src.lastModified },
    anoReferencia: 2022,
    ingestaoEm: new Date().toISOString().slice(0, 10),
    crs: 'SIRGAS 2000 (EPSG:4674), usado como WGS84 (diferença < 1 m na região)',
    recorte: { criterio: 'municípios da Região Metropolitana de São Paulo (IBGE, API de Localidades)', municipios: rmsp.municipios.length, comFcu: rmsp.municipios.length - semFcu.length, semFcu, porMunicipio: porMun },
    totalBrasil: validacao.registros, validacao,
    feicoes: original.length,
    vertices: { original: vo, simplificado: vs },
    simplificacao: { algoritmo: 'Douglas-Peucker por trechos entre vértices compartilhados', toleranciaGraus: TOLERANCIA, casasDecimais: CASAS, verticesCompartilhados: compartilhados, poligonosComToleranciaReduzida: reduzidos, poligonosRevertidosAoOriginal: revertidos, uso: 'somente renderização; a geometria original fica em fcu-original.geojson' },
    topologia: { criterio: 'cruzamento próprio de segmentos e vértice estritamente interno; encosto e borda comum não contam (aritmética inteira exata)', original: { autoIntersecoes: autoOrig, sobreposicoes: parOrig }, simplificada: { autoIntersecoes: autoOrig.filter((id) => simp[recorte.findIndex((f) => f.props.id === id)].some(temAutoIntersecao)), sobreposicoes: parSimp } },
  };
  const saida = path.join(raiz, 'favelas', 'data'); fs.mkdirSync(saida, { recursive: true });
  fs.writeFileSync(path.join(saida, 'fcu-original.geojson'), JSON.stringify({ type: 'FeatureCollection', metadata: meta, features: original }) + '\n');
  fs.writeFileSync(path.join(saida, 'fcu.js'), 'window.__FCU__=' + JSON.stringify({ meta, geojson: { type: 'FeatureCollection', features: simples } }) + ';\n');
  console.log(JSON.stringify({ feicoes: meta.feicoes, municipiosComFcu: meta.recorte.comFcu, semFcu: semFcu.map((m) => m.nome), vertices: meta.vertices, validacao, simplificacao: meta.simplificacao, topologia: { originalAuto: autoOrig.length, originalSobrep: parOrig.length, simplificadaAuto: meta.topologia.simplificada.autoIntersecoes.length, simplificadaSobrep: parSimp.length } }, null, 1));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
