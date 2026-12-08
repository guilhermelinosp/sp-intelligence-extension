// Baixa do IBGE: população oficial (Censo 2022 e estimativas) e malha municipal da RMSP. Cache em data/ibge.json.
import fs from 'node:fs';
import { RMSP } from './rmsp.mjs';
const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'trilhos-sp-pipeline' } }); if (!r.ok) throw new Error(u + ' -> ' + r.status); return r.json(); };

import { simplificarAnel } from './geo.mjs';

const out = { fetchedAt: new Date().toISOString(), municipios: {}, populacao: {}, fontes: {} };
const nomes = await get('https://servicodados.ibge.gov.br/api/v1/localidades/estados/35/municipios');
for (const cd of RMSP) { const m = nomes.find((x) => String(x.id) === cd); if (!m) throw new Error('municipio ausente no IBGE: ' + cd); out.municipios[cd] = { nome: m.nome }; }
const loc = `N6[${RMSP.join(',')}]`;
const censo = await get(`https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93?localidades=${loc}&classificacao=2[6794]|287[100362]|286[113635]`.replace(/\[/g, '%5B').replace(/\]/g, '%5D').replace(/\|/g, '%7C'));
for (const s of censo[0].resultados[0].series) (out.populacao[s.localidade.id] ||= {})['2022'] = +s.serie['2022'];
for (const ano of ['2024', '2025', '2026']) {
  const est = await get(`https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/${ano}/variaveis/9324?localidades=${loc}`.replace(/\[/g, '%5B').replace(/\]/g, '%5D'));
  for (const s of est[0].resultados[0].series) (out.populacao[s.localidade.id] ||= {})[ano] = +s.serie[ano];
}
out.fontes = { censo2022: 'https://sidra.ibge.gov.br/tabela/9514 (variável 93, total)', estimativas: 'https://sidra.ibge.gov.br/tabela/6579 (variável 9324, anos 2024, 2025, 2026)', malha: 'https://servicodados.ibge.gov.br/api/v3/malhas/municipios/{codigo}' };
for (const cd of RMSP) {
  const g = await get(`https://servicodados.ibge.gov.br/api/v3/malhas/municipios/${cd}?formato=application/vnd.geo%2Bjson&qualidade=intermediaria`);
  const geom = g.features[0].geometry; const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  out.municipios[cd].poligonos = polys.map((p) => p.map((ring) => simplificarAnel(ring)).filter(Boolean)).filter((p) => p.length);
}
fs.mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('./data/ibge.json', import.meta.url), JSON.stringify(out));
const faltando = RMSP.filter((cd) => !out.populacao[cd] || Object.keys(out.populacao[cd]).length < 4);
console.log('municipios', Object.keys(out.municipios).length, 'sem populacao completa:', faltando.length ? faltando.join(',') : 'nenhum', '| pontos de malha:', Object.values(out.municipios).reduce((s, m) => s + m.poligonos.reduce((a, p) => a + p.reduce((b, r) => b + r.length, 0), 0), 0));
