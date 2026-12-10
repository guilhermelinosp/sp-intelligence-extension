# Favelas e Comunidades Urbanas (camada do mapa)

Camada de polígonos sobre o Google Maps dos portais (VivaReal, ZAP, QuintoAndar, Imovelweb, Loft): roxo semitransparente com contorno, sempre ligada, **sem painel, legenda nem botão**. Ao passar o mouse sobre um polígono, o navegador mostra um tooltip nativo (`title` do contêiner do mapa) com `nome (município)`. Os polígonos **não são clicáveis**: clique, arrasto e duplo clique passam direto para o mapa do portal. Sem rede: os dados vão empacotados na extensão.

> **Aviso de leitura.** A camada mostra a *delimitação territorial* publicada pelo IBGE. Ela **não** é indicador de risco, criminalidade ou qualidade de vida e não deve ser lida como mapa de perigo. A cor roxa foi escolhida de propósito diferente da escala amarelo-vinho do Crime Intelligence. Cruzamentos com outras camadas só devem ser feitos com metodologia própria e documentada.

## Fonte
- **IBGE, Censo Demográfico 2022, Favelas e Comunidades Urbanas (polígonos)**, `poligonos_FCUs_shp.zip` (arquivo interno `qg_2022_670_fcu_agreg`), publicado em 06/11/2024.
  - Página: <https://www.ibge.gov.br/geociencias/organizacao-do-territorio/tipologias-do-territorio/15788>
  - Arquivo: `https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Favelas_e_comunidades_urbanas_Resultados_do_universo/arquivos_vetoriais/poligonos_FCUs_shp.zip` (o site do IBGE tem Cloudflare e não é contornado; o FTP oficial responde)
- 12.348 FCUs no Brasil (número oficial). CRS: SIRGAS 2000 (EPSG:4674), usado como WGS84 (diferença < 1 m na região).
- Municípios: lista oficial da Região Metropolitana de São Paulo na API de Localidades do IBGE (`tools/favelas/rmsp.json`, 39 municípios, dígito verificador de cada código conferido).
- **Licença:** não verifiquei o texto de licença do IBGE para este arquivo. Os dados são de órgão público e a fonte é citada; confirme antes de redistribuir fora deste projeto.
- Não foram usados GeoSampa/SEHAB nem bases de terceiros (licença da camada municipal de favelas não confirmada).

## Dados gerados (`favelas/data/`)
| Arquivo | Conteúdo | Carregado pela extensão |
|---|---|---|
| `fcu-original.geojson` | geometria **original** do IBGE (6 casas decimais ≈ 0,1 m), com os metadados da ingestão | não (rastreabilidade e testes) |
| `fcu.js` | geometria **simplificada só para desenhar** (`window.__FCU__ = { meta, geojson }`) | sim |

Propriedades de cada feição: `id` (cd_fcu do IBGE, 11 dígitos, os 7 primeiros são o município), `nome`, `municipio`, `cod_municipio`. O `meta` registra fonte, SHA-256 do zip, data de publicação, ano de referência (2022), data de ingestão, cobertura e parâmetros da simplificação.

## Interação (por que os polígonos não são clicáveis)
Polígono clicável do Google Maps engole o clique, o arrasto e o duplo clique do mapa do portal. Medido na Loft com clique real dentro de uma comunidade: com uma camada `clickable: true` chegam **0** cliques ao mapa; sem ela, **1**; com a camada atual (`clickable: false`), **1**. Por isso o tooltip não usa eventos do polígono: o `mousemove` do próprio mapa dispara um teste de ponto em polígono (caixa envolvente primeiro, depois ray casting, respeitando furos) e escreve `nome (município)` no `title` do contêiner do mapa só quando o texto muda; ao sair do polígono ou do mapa, o título original do site é restaurado. Custo medido: ≈ 12 µs por movimento do mouse. Tooltip nativo do navegador aparece após o atraso padrão do navegador, com o mouse parado.

## Metodologia (`tools/favelas/build.mjs`)
1. Baixa o `.zip` (cache em `tools/favelas/data/`, fora do Git; o original nunca é descartado) e registra o SHA-256.
2. Lê SHP/DBF sem dependências (`geo.mjs`) e **valida a base inteira do Brasil**: 12.348 registros (DBF = SHP), ids únicos de 11 dígitos prefixados pelo município, sem geometria nula, anéis fechados com ≥ 4 pontos, coordenadas finitas dentro do Brasil, geometrias duplicadas. Qualquer falha interrompe o build.
3. Recorta pelos 39 códigos oficiais (e confere o nome do município contra o IBGE).
4. Preserva a geometria original (só reorienta os anéis para o padrão RFC 7946 e agrupa furos no polígono que os contém; nenhum vértice é alterado ou criado).
5. Valida a **topologia do original** (`topologia.mjs`, aritmética inteira exata): auto-interseção (cruzamento próprio de segmentos não adjacentes do mesmo polígono) e sobreposição entre comunidades (bordas que se cruzam ou vértice estritamente interno ao vizinho; encosto e borda comum não contam). Resultado no recorte: **0 auto-interseções e 0 sobreposições**.
6. Gera a versão simplificada (Douglas-Peucker, tolerância 0,00002° ≈ 2 m, anéis nunca ficam abaixo de 4 pontos) **protegendo os vértices compartilhados entre comunidades** (10.034): o anel é cortado neles e cada trecho é simplificado separadamente, então a borda comum fica idêntica dos dois lados. Se a simplificação criar uma auto-interseção, a tolerância cai (÷2, ÷4) e, por fim, o polígono volta ao original; sobreposições novas revertem as comunidades envolvidas. O build **falha** se a versão simplificada tiver qualquer defeito que o original não tenha. Os vértices simplificados são **subconjunto** dos originais. Resultado: 135.076 → 76.484 vértices, desvio de área < 1%, 1 polígono com tolerância reduzida, 0 revertidos.
7. É idempotente: refazer o build gera arquivos idênticos (verificado por hash).

Atualizar: `node tools/favelas/build.mjs` (use `--refazer-download` para baixar de novo) e `node --test crime-intelligence/tests/`.

## Auditoria (2026-12-09)
- **Achado corrigido:** a primeira simplificação (cada polígono isolado) criou **1 auto-interseção e 467 pares sobrepostos** que o original não tinha, porque as bordas compartilhadas divergiam entre vizinhas; reduzir a tolerância não resolvia (ainda 197 pares a 0,1 m). A proteção dos vértices compartilhados levou isso a zero.
- **Achado corrigido:** polígonos clicáveis bloqueavam o clique do portal (ver Interação).
- **Consistência dos 2.473 polígonos:** áreas de 0,1 a 134 ha (mediana 2,4 ha; soma ≈ 129 km²), nenhuma área nula, ids únicos e ordenados, nomes sem espaços nas pontas nem caracteres corrompidos; 2 nomes repetidos dentro do mesmo município (ids distintos, permitido).
- **Peso:** `fcu.js` 2,28 MB (0,54 MB comprimido, 28 ms para interpretar); `fcu-original.geojson` 3,7 MB (0,88 MB comprimido; não carregado). A extensão passa a carregar 5,8 MB por página (3,5 MB sem esta camada).
- **Desempenho na Loft:** `addGeoJson` dos 2.473 polígonos 41 ms; primeiro quadro após ligar 83 ms; ≈ 12 µs por movimento do mouse.
- **Zoom:** testado em 14, 17, 18 e 19 (a Loft não deixa o zoom abaixo de 14); polígonos e contorno acompanham os quarteirões e a camada de crime e o transporte continuam visíveis.

## Cobertura
2.473 FCUs em 32 dos 39 municípios. **Sem nenhuma FCU na base do IBGE:** Guararema, Juquitiba, Salesópolis, Santa Isabel, São Caetano do Sul, São Lourenço da Serra e Vargem Grande Paulista. São Paulo tem 1.359; Guarulhos 170; Diadema 109; São Bernardo do Campo 94; Osasco 84; Santo André 76.

## Limitações
- Anéis de área zero (artefatos da fonte): 20, em 9 comunidades do Amazonas e do Pará, fora do recorte; ficam registrados em `meta.validacao`. Na Grande SP não há nenhum.
- A topologia só conta **cruzamento próprio** e **vértice estritamente interno**: não detecta segmentos colineares sobrepostos nem encosto indevido de vértice; o original tem 0 ocorrências pelos critérios acima, mas isso não prova ausência de todo tipo de defeito.
- O IBGE agrega o que o Censo identificou em 2022; limites reais mudam e não há distrito nem área no arquivo. Não há indicadores populacionais (sem metodologia compatível documentada).
- O tooltip usa o `title` do contêiner do mapa: aparece após o atraso padrão do navegador e só com o mouse parado; não funciona em tela de toque. Verificado na Loft com mouse real ("Paraisópolis (São Paulo)"); VivaReal, ZAP, QuintoAndar e Imovelweb não foram validados ao vivo. Nos pontos onde um pin ou elemento do portal está por cima do mapa, o `mousemove` não chega ao mapa e não há tooltip.
- Não há painel, API, PostGIS nem filtros (decisão do produto: só camadas no mapa).
