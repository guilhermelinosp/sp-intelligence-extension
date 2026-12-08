# Crime Intelligence (Trilhos SP)

Camada de mapa com indicadores de criminalidade a partir de dados públicos da SSP-SP, sobre os mapas do VivaReal, ZAP, QuintoAndar, Imovelweb e Loft. Reutiliza o localizador de mapa do módulo de transporte (`window.__TRILHOS__` em `../content.js`); não recria mapas nem transporte.

**Escopo temporal: apenas 2026** (decisão do produto). **Escopo geográfico: Região Metropolitana de São Paulo (39 municípios)**, com distritos para a capital.

## Arquitetura

```
tools/crime/                 pipeline offline (Node, sem dependências)
  xlsx.mjs                   leitor XLSX em streaming (as planilhas têm ~600 MB de XML)
  classify.mjs               NATUREZA_APURADA/RUBRICA -> categorias internas
  fetch-ibge.mjs             população (Censo 2022, estimativas) e malha municipal (IBGE)
  fetch-distritos.mjs        96 distritos de SP (GeoSampa)
  build-part.mjs <ano>       agrega UM arquivo anual (validação de colunas, dedup, qualidade)
  merge.mjs                  gera os JSON da extensão
crime-intelligence/
  domain/metrics.js          cálculos puros (janelas, variação, taxa, grade, quantis); roda no navegador e no Node
  data/*.json                saída do pipeline: meta, municipios, distritos, grade, qualidade (inspeção e testes)
  data/base.js               os mesmos dados como script estático (window.__CRIME_BASE__), que a extensão carrega
  data-loader.js             entrega os dados de base.js às camadas
  visualization/heatmap.js   mapa de calor próprio (OverlayView + canvas)
  visualization/choropleth.js  regiões coloridas por quantis
  visualization/ui.js        painel em Shadow DOM
  visualization/layer.js     controlador (estado, filtros, viewport, indicadores)
  tests/                     node --test crime-intelligence/tests/
```

Fluxo: `build-part` (por ano) -> `merge` -> `data/*.json` + `data/base.js` -> a extensão carrega `base.js` junto com os demais scripts.

Regerar os dados: baixar `SPDadosCriminais_2026.xlsx` para `tools/crime/data/`, depois `node tools/crime/fetch-ibge.mjs && node tools/crime/fetch-distritos.mjs && node tools/crime/build-part.mjs 2026 && node tools/crime/merge.mjs`.

## Fontes verificadas

| Fonte | URL | Formato | Granularidade | Situação |
|---|---|---|---|---|
| SSP-SP, Transparência SSP (RDO) | `https://www.ssp.sp.gov.br/assets/estatistica/transparencia/spDados/SPDadosCriminais_{ano}.xlsx` | XLSX, 1 aba por semestre, ~30 colunas | **ocorrência** (boletim), com data de ocorrência, município (CD_IBGE), delegacia e, quando público, latitude/longitude | **Integrada** (2026). Anos 2022 a 2025 existem, mas ficaram fora do escopo; 2021 e anteriores retornam 404 neste formato |
| IBGE (SIDRA 9514/6579; malhas v3) | `servicodados.ibge.gov.br` | JSON | município | **Integrada**: população 2026 (estimativa) e polígonos |
| GeoSampa (WFS `distrito_municipal`) | `wfs.geosampa.prefeitura.sp.gov.br` | GeoJSON | distrito (SP capital) | **Integrada** |
| SINESP (MJSP) | `gov.br/mj/.../ocorrencias-criminais-sinesp` | agregado por UF/município (segundo a própria página) | município | **Não integrada**: não achei link de arquivo estável na página; sem conector fictício |

Termos de uso: dados abertos do governo do Estado de SP; citar a fonte (o painel cita).

## Categorias (folhas e grupos exibidos)

Disponíveis: roubo (exceto veículo/carga), roubo de carga, roubo de veículo, furto, furto de carga, furto de veículo, homicídio doloso, homicídio culposo, tentativa de homicídio, latrocínio, lesão corporal dolosa, lesão corporal seguida de morte, estupro, estupro de vulnerável, morte suspeita (1 registro).

Não disponíveis neste arquivo: roubo/furto de celular, roubo a residência e a estabelecimento comercial (o campo de local muda de vocabulário entre anos, então derivar daria série inconsistente), morte decorrente de intervenção policial (0 registros).

Granularidade por categoria: crimes sexuais **só por município** (coordenada e endereço mascarados pela fonte). Demais: município, distrito (via coordenada) e grade de ~550 m, **somente os boletins com coordenada válida** (a cobertura por categoria está em `qualidade.json` e no painel).

## Indicadores

Total, por categoria, por período (30 dias = último mês; 90 dias; 6 meses; 12 meses), variação contra o período anterior de mesma duração, taxa por 100 mil habitantes (municípios), densidade por km² (distritos), área visível do mapa. Períodos de 3 e 5 anos ficam desabilitados (histórico de 2026 apenas). Cada resultado carrega fonte, janela, metodologia e limitações (`meta.json`).

## Decisões

1. **Sem dados pessoais**: o pipeline não lê endereço nem número do boletim para a saída; só contagens (município, distrito, célula de grade). O teste `dados.test.mjs` verifica que nenhuma chave de dado pessoal chega aos arquivos.
2. **Data de ocorrência, não de registro**, para as séries. Ocorrências antes de 2026 (registradas em 2026) ficam fora e são contadas no relatório de qualidade.
3. **Heatmap próprio** em canvas: os portais não carregam a biblioteca `visualization` do Google (descontinuada).
4. **Distritos pela coordenada** (ponto-em-polígono), nunca pelo nome do bairro nem pela delegacia. Áreas policiais não são mostradas como bairros.
5. **Sem taxa quando falta denominador**: distritos não têm população oficial compatível incorporada; taxa só em municípios.
6. **Dados como script estático** (`base.js`, ~1,7 MB) em vez de `fetch` por ponte entre mundos do navegador: menos partes móveis e sem dependência de permissões de recurso da extensão. Custo: o script é lido em toda página dos portais.

## Testes

`node --test crime-intelligence/tests/` (38 testes): classificação, geometria, leitor XLSX (fixture sintética gerada no teste), cálculos do domínio (janelas, variação, taxa, grade, quantis), integridade dos dados gerados (escopo 2026, 39 municípios, 96 distritos, privacidade, coerência do relatório de qualidade) e `camada.test.js`, que executa a pilha completa (dados, painel, demarcação, heatmap, regiões) sobre um DOM e um Google Maps simulados.

Não automatizado: o desenho nos pixels do navegador (canvas do heatmap, polígonos e rótulos reais do Google Maps) nos portais.

## Limitações conhecidas

Ver `data/meta.json` (campo `limitacoes`), exibidas no painel. Resumo: subnotificação, últimos meses incompletos, ~um quarto dos registros sem coordenada, só 2026, sem celulares/residência/comércio/intervenção policial, SINESP não integrado, renderização não validada em navegador nesta rodada.

## Alterações da v1.6 (2026-12-08)
- Modo principal **Quarteirões (índice)**: grade de 0,001° (≈ 110 m), cor sólida pela razão registros ÷ média das células com registro (5 classes). Clique no mapa mostra o quarteirão. O heatmap agrega a mesma grade em 0,005°.
- Regiões (municípios/distritos) usam a mesma escala: razão à média da área (taxa agregada ou densidade agregada).
- Removida a demarcação de bairros/municípios (o Google Maps já mostra).
- Pipeline: datas validadas em `tools/crime/datas.mjs`; descartes contados em `qualidade.json`.
- Auditoria técnica: `docs/ENGINEERING_AUDIT.md`.
