// Junta data/part-*.json e gera os dados da extensão em ../../crime-intelligence/data/.
import fs from 'node:fs';
import { FOLHAS, GRUPOS, SEM_COORDENADA } from './classify.mjs';
import { RMSP } from './rmsp.mjs';
import { INI_ANO, GRADE, nx, ny } from './config.mjs';
import { construirCobertura } from './cobertura.mjs';

const dir = new URL('./data/', import.meta.url), out = new URL('../../crime-intelligence/data/', import.meta.url);
const anos = [2026];
const parts = anos.map((a) => JSON.parse(fs.readFileSync(new URL(`part-${a}.json`, dir), 'utf8')));
const ibge = JSON.parse(fs.readFileSync(new URL('ibge.json', dir), 'utf8'));
const dist = JSON.parse(fs.readFileSync(new URL('distritos.json', dir), 'utf8'));

const fimIdx = Math.max(...parts.map((p) => p.maxEstat)) - INI_ANO * 12; // último mês estatístico presente nos dados
const NM = fimIdx + 1;
const rotulo = (i) => `${INI_ANO + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
const meses = Array.from({ length: NM }, (_, i) => rotulo(i));
const q = {}; let futuras = 0;
for (const p of parts) for (const [k, v] of Object.entries(p.q)) q[k] = (q[k] || 0) + v;
// futuras conta cada registro UMA vez (só nos municípios: todo registro aceito está em exatamente um); distritos e grade apenas descartam.
const soma = (acc, arr, contar = false) => { for (let i = 0; i < arr.length; i++) { if (i < NM) acc[i] += arr[i]; else if (contar) futuras += arr[i]; } };

// Municípios
const muniOut = [];
for (const cd of RMSP) {
  const c = {};
  for (const p of parts) for (const [cat, arr] of Object.entries(p.muni[cd] || {})) soma((c[cat] ||= new Array(NM).fill(0)), arr, true);
  muniOut.push({ cd, nome: ibge.municipios[cd].nome, pop: ibge.populacao[cd], poligonos: ibge.municipios[cd].poligonos, c });
}
// Distritos de São Paulo (somente registros com coordenada válida)
const distOut = dist.features.map((d, i) => {
  const c = {};
  for (const p of parts) for (const [cat, arr] of Object.entries(p.dist[i] || {})) soma((c[cat] ||= new Array(NM).fill(0)), arr);
  return { cd: d.cd, nome: d.nome, areaKm2: d.areaKm2, poligonos: d.poligonos, c };
});
// Grade (colunar por categoria)
const g = new Map();
for (const p of parts) for (const [k, n] of p.grade) g.set(k, (g.get(k) || 0) + n);
const porCat = {};
for (const [k, n] of g) { const [cat, cell, mes] = k.split('|'); if (+mes >= NM) continue; (porCat[cat] ||= []).push([+cell, +mes, n]); }
const grade = {};
for (const [cat, rows] of Object.entries(porCat)) { rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]); grade[cat] = { cell: rows.map((r) => r[0]), mes: rows.map((r) => r[1]), n: rows.map((r) => r[2]) }; }
// Cobertura de coordenadas por categoria
const cob = {};
for (const p of parts) for (const [cat, v] of Object.entries(p.cob)) { const c = (cob[cat] ||= { total: 0, comCoordValida: 0, naGrade: 0 }); for (const k of Object.keys(c)) c[k] += v[k]; }

// Última modificação declarada pelos servidores da SSP-SP
const arquivos = [];
for (const a of anos) {
  const url = `https://www.ssp.sp.gov.br/assets/estatistica/transparencia/spDados/SPDadosCriminais_${a}.xlsx`;
  let lm = null; try { const r = await fetch(url, { method: 'GET', headers: { range: 'bytes=0-0', 'user-agent': 'Mozilla/5.0' } }); lm = r.headers.get('last-modified'); } catch {}
  arquivos.push({ ano: a, url, lastModified: lm });
}
// Cobertura geográfica da grade (municípios da RMSP) e conferência: células com registro fora da máscara.
const gradeCfg = { ...GRADE, nx: nx(), ny: ny() };
const cobertura = construirCobertura(muniOut, gradeCfg);
const celulasComRegistro = new Set(); for (const g2 of Object.values(grade)) for (const c of g2.cell) celulasComRegistro.add(c);
const dentro = (c) => { const col = c % gradeCfg.nx, lin = Math.floor(c / gradeCfg.nx), r = cobertura.linhas[lin - cobertura.linIni]; if (!r) return false; for (let i = 0; i + 1 < r.length; i += 2) if (col >= r[i] && col <= r[i + 1]) return true; return false; };
let celulasForaDaMascara = 0, registrosForaDaMascara = 0;
for (const [cat, g2] of Object.entries(grade)) for (let i = 0; i < g2.cell.length; i++) if (!dentro(g2.cell[i])) registrosForaDaMascara += g2.n[i];
for (const c of celulasComRegistro) if (!dentro(c)) celulasForaDaMascara++;
const totalFolha = (cat) => muniOut.reduce((s, f) => s + (f.c[cat] || []).reduce((a, b) => a + b, 0), 0);
const meta = {
  geradoEm: new Date().toISOString(),
  janela: { inicio: rotulo(0), fim: rotulo(fimIdx), meses },
  fontes: [
    { id: 'ssp-sp', nome: 'SSP-SP, Transparência SSP (boletins de ocorrência, RDO)', url: 'https://www.ssp.sp.gov.br/transparenciassp/Apresentacao.aspx', arquivos },
    { id: 'ibge', nome: 'IBGE (população e malha municipal)', url: 'https://servicodados.ibge.gov.br', detalhes: ibge.fontes },
    { id: 'geosampa', nome: 'GeoSampa, Prefeitura de São Paulo (distritos municipais)', url: dist.fonte },
  ],
  categorias: { folhas: FOLHAS.map(([id, nome, grupo]) => ({ id, nome, grupo, semCoordenada: SEM_COORDENADA.has(id), total: totalFolha(id), naGrade: (cob[id] || {}).naGrade || 0 })), grupos: GRUPOS.map(([id, nome, folhas]) => ({ id, nome, folhas })) },
  grade: { ...gradeCfg, cobertura },
  populacaoAnos: ['2026'],
  escopo: 'Região Metropolitana de São Paulo (39 municípios)',
  metodologia: [
    'Contagem de boletins de ocorrência (registros), não de crimes reais nem de vítimas. Um boletim pode ter mais de uma natureza.',
    'Eixo de tempo: mês da DATA DE OCORRÊNCIA informada no boletim. A data de registro não é usada nas séries.',
    'Município: CD_IBGE do local da ocorrência. Distrito (somente cidade de São Paulo): ponto-em-polígono com as coordenadas do boletim sobre os distritos oficiais do GeoSampa; registros sem coordenada válida não entram nos distritos.',
    'Grade: células regulares de 0,001° (≈ 110 m), que NÃO são quarteirões cadastrais; cada célula soma boletins com coordenada válida. O mapa de calor agrega 5×5 células (≈ 550 m). Mostra concentração de registros, não risco individual nem probabilidade de vitimização.',
    'Índice por célula: registros da célula ÷ média das células que tiveram registro no período (toda a Grande SP). Classes: abaixo de 0,5×, 0,5× a 1×, 1× a 2×, 2× a 4×, 4× ou mais. Célula sem registro não é colorida; zero registros com coordenada não significa ausência de crime.',
    'Cobertura geográfica: máscara das células tocadas pelos polígonos municipais da RMSP (IBGE). Fora dela não há informação (diferente de zero registros). A fronteira é inclusiva, com precisão de cerca de uma célula.',
    'Taxas por 100 mil habitantes: usam a estimativa de população 2026 do IBGE (ano final do período). Se não houver população oficial para o ano, a taxa não é calculada. Taxas de períodos parciais de 2026 (ex.: 30 dias) são taxas do período, não anualizadas.',
    'Variação: compara o período com o período imediatamente anterior de mesma duração.',
    'Registros duplicados exatos (mesmo número, delegacia, natureza, rubrica e data) são removidos, dentro de cada aba da planilha. Esses campos são lidos só em memória para a deduplicação e não são gravados.',
  ],
  limitacoes: [
    'Subnotificação: só há o que foi registrado em boletim de ocorrência.',
    'Os últimos meses ficam incompletos por atraso de registro (boletins registrados depois da publicação).',
    'Crimes sexuais: a fonte oculta coordenada e endereço; aparecem apenas agregados por município.',
    'Cerca de um quarto dos registros não tem coordenada válida; mapa de calor, células e distritos cobrem só os que têm (ver cobertura por categoria).',
    'Poucas células concentram centenas de registros (a maior, junto à Estação da Luz, tem mais de mil em 10 meses, quase todos "furto - outros", estável mês a mês): compatível com grandes terminais e polos comerciais, não necessariamente erro. Algumas células têm picos mensais irregulares, o que pode indicar coordenadas repetidas em lote; não verificado, e nada é filtrado.',
    'Roubo/furto de celular não é uma natureza deste arquivo da SSP-SP e não é oferecido.',
    'Roubo a residência e a estabelecimento comercial não são oferecidos: não são naturezas oficiais e o campo de local muda de vocabulário entre os anos da fonte, o que tornaria a série inconsistente.',
    'Escopo temporal: apenas 2026 (decisão do produto). Períodos de 3 e 5 anos e comparações com anos anteriores não estão disponíveis; a variação compara apenas janelas dentro de 2026.',
    'Áreas policiais (delegacias/circunscrições) não são usadas como bairros e não são mostradas: não há geometria oficial verificável incorporada.',
    'SINESP (dados nacionais agregados) não integrado: não foi encontrado arquivo público estável; existe apenas a interface de fonte.',
  ],
};
const quali = { geradoEm: meta.geradoEm, totais: q, grade: { celulasComRegistro: celulasComRegistro.size, celulasComRegistroForaDaMascara: celulasForaDaMascara, registrosForaDaMascara }, ocorrenciasPosterioresAoFim: futuras, coberturaPorCategoria: cob, porArquivo: parts.map((p) => ({ ano: p.ano, abas: p.abas, ...p.q })) };
fs.mkdirSync(out, { recursive: true });
for (const [nome, obj] of [['meta', meta], ['municipios', { features: muniOut }], ['distritos', { features: distOut }], ['grade', grade], ['qualidade', quali]]) fs.writeFileSync(new URL(`${nome}.json`, out), JSON.stringify(obj));
// Script estático carregado pela extensão (window.__CRIME_BASE__): sem fetch nem mensagens entre mundos do navegador.
fs.writeFileSync(new URL('base.js', out), 'window.__CRIME_BASE__=' + JSON.stringify({ meta, municipios: { features: muniOut }, distritos: { features: distOut }, grade, qualidade: quali }) + ';\n');
for (const n of ['meta', 'municipios', 'distritos', 'grade', 'qualidade']) console.log(n, (fs.statSync(new URL(`${n}.json`, out)).size / 1e6).toFixed(2) + ' MB');
console.log('janela', meta.janela.inicio, meta.janela.fim, 'meses', NM, '| ocorrencias apos o fim:', futuras);
