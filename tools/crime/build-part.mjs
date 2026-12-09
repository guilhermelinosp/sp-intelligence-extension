// Agrega UM arquivo anual da SSP-SP: node build-part.mjs <ano>  ->  data/part-<ano>.json
// Privacidade: a saída (part-<ano>.json) contém SOMENTE contagens (município, distrito, célula, categoria, mês).
// Campos pessoais/identificadores: NUM_BO, ANO_BO e NOME_DELEGACIA são LIDOS em memória apenas para a chave de deduplicação
// (Set por aba, descartado ao fim da aba; nunca gravado). LOGRADOURO e NÚMERO não são lidos. LATITUDE/LONGITUDE são lidas,
// convertidas em índice de célula/distrito e não gravadas. A deduplicação é por aba: um boletim repetido entre abas não é detectado.
import fs from 'node:fs';
import { carregarStrings, lerLinhas } from './xlsx.mjs';
import { classificar, SEM_COORDENADA } from './classify.mjs';
import { pontoNoPoligono, bbox } from './geo.mjs';
import { RMSP } from './rmsp.mjs';
import { serialParaMes } from './datas.mjs';

import { INI_ANO, NM, GRADE, nx } from './config.mjs';

const ano = process.argv[2];
const arq = new URL(`./data/SPDados_${ano}.xlsx`, import.meta.url).pathname;
const rmsp = new Set(RMSP);
const dist = JSON.parse(fs.readFileSync(new URL('./data/distritos.json', import.meta.url), 'utf8')).features.map((d) => ({ ...d, bb: bbox(d.brutos) }));

const cacheDist = new Map();
function distritoDe(lon, lat) {
  const k = lon.toFixed(5) + ',' + lat.toFixed(5);
  if (cacheDist.has(k)) return cacheDist.get(k);
  let r = -1;
  for (let i = 0; i < dist.length; i++) { const b = dist[i].bb; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue; if (dist[i].brutos.some((p) => pontoNoPoligono(lon, lat, p))) { r = i; break; } }
  cacheDist.set(k, r); return r;
}

const q = { lidas: 0, fora_rmsp: 0, fora_escopo: 0, duplicadas: 0, sem_data_ocorrencia: 0, data_invalida: 0, estat_invalida: 0, fora_janela: 0, aceitas: 0, coord_invalida: 0, coord_fora_rmsp: 0, sem_distrito: 0 };
const cob = {}; // por categoria: total, comCoordValida, naGrade
const muni = {}, distC = {}, grade = new Map();
let maxEstat = -1;
const S = await carregarStrings(arq);
const wb = (await import('node:child_process')).execFileSync('unzip', ['-p', arq, 'xl/workbook.xml'], { maxBuffer: 1e7 }).toString();
const abas = [...wb.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
const OBR = ['NUM_BO', 'ANO_BO', 'NOME_DELEGACIA', 'DATA_OCORRENCIA_BO', 'LATITUDE', 'LONGITUDE', 'RUBRICA', 'NATUREZA_APURADA', 'MES_ESTATISTICA', 'ANO_ESTATISTICA', 'CD_IBGE'];
const ALIAS = { CD_IBGE: ['COD IBGE', 'COD_IBGE'] }; // o formato da planilha muda entre anos
for (let a = 1; a < abas.length; a++) {
  const dup = new Set(); let H = null; let n = 0;
  await lerLinhas(arq, `sheet${a + 1}`, S, (r, rn) => {
    if (rn === 1) { H = Object.fromEntries(r.map((h, i) => [h, i])); for (const [k, al] of Object.entries(ALIAS)) if (!(k in H)) for (const x of al) if (x in H) H[k] = H[x]; for (const c of OBR) if (!(c in H)) throw new Error(`coluna ausente em ${abas[a]}: ${c}`); return; }
    q.lidas++;
    const cd = r[H.CD_IBGE];
    if (!rmsp.has(cd)) { q.fora_rmsp++; return; }
    const cat = classificar(r[H.NATUREZA_APURADA], r[H.RUBRICA]);
    if (!cat) { q.fora_escopo++; return; }
    const chave = [r[H.NUM_BO], r[H.ANO_BO], r[H.NOME_DELEGACIA], r[H.NATUREZA_APURADA], r[H.RUBRICA], r[H.DATA_OCORRENCIA_BO]].join('|');
    if (dup.has(chave)) { q.duplicadas++; return; } dup.add(chave);
    const es = (+r[H.ANO_ESTATISTICA]) * 12 + (+r[H.MES_ESTATISTICA]) - 1;
    if (Number.isFinite(es)) { if (es > maxEstat) maxEstat = es; } else q.estat_invalida++;
    const dt = serialParaMes(r[H.DATA_OCORRENCIA_BO], INI_ANO);
    if (!dt.ok) { q[dt.motivo === 'ausente' ? 'sem_data_ocorrencia' : 'data_invalida']++; return; }
    const mes = dt.mes;
    if (mes < 0 || mes >= NM) { q.fora_janela++; return; }
    q.aceitas++;
    ((muni[cd] ||= {})[cat] ||= new Array(NM).fill(0))[mes]++;
    const c = (cob[cat] ||= { total: 0, comCoordValida: 0, naGrade: 0 }); c.total++;
    if (SEM_COORDENADA.has(cat)) return;
    const la = +r[H.LATITUDE], lo = +r[H.LONGITUDE];
    if (!(la < -19 && la > -26 && lo < -44 && lo > -54) || r[H.LATITUDE] === 'NULL') { q.coord_invalida++; return; }
    c.comCoordValida++;
    if (la < GRADE.lat0 || la > GRADE.latMax || lo < GRADE.lon0 || lo > GRADE.lonMax) { q.coord_fora_rmsp++; return; }
    const cell = Math.floor((la - GRADE.lat0) / GRADE.passo) * nx() + Math.floor((lo - GRADE.lon0) / GRADE.passo);
    const gk = cat + '|' + cell + '|' + mes; grade.set(gk, (grade.get(gk) || 0) + 1); c.naGrade++;
    if (cd === '3550308') { const di = distritoDe(lo, la); if (di < 0) q.sem_distrito++; else ((distC[di] ||= {})[cat] ||= new Array(NM).fill(0))[mes]++; }
    if (++n % 200000 === 0) console.error(ano, abas[a], n);
  });
}
fs.writeFileSync(new URL(`./data/part-${ano}.json`, import.meta.url), JSON.stringify({ ano, abas, q, cob, muni, dist: distC, grade: [...grade], maxEstat }));
console.log(ano, JSON.stringify(q), 'maxEstat', Math.floor(maxEstat / 12) + '-' + ((maxEstat % 12) + 1));
