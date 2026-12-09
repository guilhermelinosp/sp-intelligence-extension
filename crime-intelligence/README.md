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
  cobertura.mjs              máscara de cobertura da grade (células tocadas pelos municípios da RMSP)
  datas.mjs                  validação do serial de data do Excel
  merge.mjs                  gera os JSON e o base.js da extensão
crime-intelligence/
  domain/metrics.js          cálculos puros (janelas, variação, taxa, grade, quantis); roda no navegador e no Node
  data/*.json                saída do pipeline: meta, municipios, distritos, grade, qualidade (inspeção e testes)
  data/base.js               os mesmos dados como script estático (window.__CRIME_BASE__), que a extensão carrega
  data-loader.js             entrega os dados de base.js às camadas
  visualization/quadras.js   índice por célula de 110 m (OverlayView + canvas); o arquivo mantém o nome histórico
  visualization/layer.js     controlador fixo, só no mapa: índice por célula, todas as categorias, últimos 90 dias, sempre ligado (sem painel, legenda nem clique; a consulta de célula continua em `quadras.consultar`, coberta por teste)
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

Granularidade por categoria: crimes sexuais **só por município** (coordenada e endereço mascarados pela fonte). Demais: município, distrito (via coordenada) e grade de ~110 m (células regulares, **não são quarteirões cadastrais**), **somente os boletins com coordenada válida** (a cobertura por categoria está em `qualidade.json` e no painel).

## Indicadores

**Peso de dano (desde a 1.7.1):** cada registro vale a gravidade da sua categoria, medida pela pena mínima em abstrato do Código Penal relativa ao furto simples (método do Cambridge Crime Harm Index): furto 1, roubo 4 (art. 157), homicídio doloso 6, latrocínio 20, homicídio culposo 1, tentativa de homicídio 2, lesão corporal dolosa 0,25, lesão seguida de morte 4. Estupro e estupro de vulnerável não têm coordenada pública; morte suspeita e morte por intervenção policial ficam sem peso (sem tipo penal único). Efeito no último trimestre: roubo passa de 20% dos registros para 49,5% do dano e furto cai de 56% para 34%; 18% das células mudam de classe (0,1% em duas ou mais). Limites: a pena mínima não é dano social medido, não distingue qualificadoras (roubo com arma pesa como o simples) e a lesão dolosa tem só 53% dos registros com coordenada (contra cerca de 90% nas demais), então pesa menos do que deveria. Os valores do Código Penal foram transcritos por mim e não revisados por jurista. `PENA_MINIMA_DIAS` e `PESO_DANO` estão em `domain/metrics.js`.

**Densidade por célula** (desde a 1.7.0; antes era registros ÷ média): (1) cada célula é limitada ao percentil 99,9 das células com registro, para que um endereço que concentra boletins (delegacia, estação, shopping; a Estação da Luz sozinha tem mais de 500 registros numa célula) não vire sozinho uma "região"; (2) cada registro é espalhado nas células vizinhas com núcleo gaussiano de raio 3 células (≈ 330 m), o que dá a densidade ao redor e regiões contínuas em vez de ruído célula a célula; (3) escala **logarítmica**: abaixo da mediana da região fica sem cor, e entre a mediana e o máximo há 5 faixas de largura igual em log: amarelo claro, amarelo, laranja, vermelho e vinho. Com percentis (versão da 1.7.1 anterior) o centro inteiro caía no 1% do topo e ficava todo vinho; em log ele se espalha (no recorte de ≈ 5 km em torno da Sé/República, no último trimestre: 1% amarelo claro, 15% amarelo, 35% laranja, 35% vermelho, 15% vinho; na capital, 54% das células ficam sem cor). O desenho é um degradê (imagem de 1 pixel por célula ampliada com suavização bilinear e leve desfoque), sem quadrados. É posição **relativa à Grande SP** no período, não risco absoluto nem por habitante: o centro concentra muito mais registros porque recebe milhões de pessoas por dia (população flutuante), e um denominador residencial o distorceria ao contrário. Área sem cor significa pouca ou nenhuma concentração de registros com coordenada, não segurança. A consulta de célula (`quadras.consultar`, sem interface) distingue três situações: *com registro*, *dentro da cobertura mas sem registro com coordenada* e *fora da cobertura* (sem informação; não é zero). A cobertura é a máscara das células tocadas pelos polígonos dos 39 municípios (`meta.grade.cobertura`), fronteira inclusiva com precisão de cerca de uma célula.

**Sensibilidade dos parâmetros** (`node tools/crime/sensibilidade.mjs`, janela ago-out/2026): mudar o raio da suavização de 3 para 2 ou 4 células muda a classe de 16% a 21% das células, quase sempre só para a classe vizinha (menos de 0,6% mudam duas ou mais), e a sobreposição das áreas vermelho+vinho fica entre 0,70 e 0,79 (Jaccard). O teto por célula quase não importa para o conjunto (0,7% a 1,4% de células mudam entre p98 e p99,5), mas sem teto a sobreposição do vinho cai para 0,71: ele só evita que endereços repetidos dominem o topo. Isto mede estabilidade, não acerto: não há dado independente com que comparar.

**Atualização dos dados:** a janela vai até o último mês da planilha SSP (hoje 2026-10; arquivo de 26/11/2026). "Últimos 90 dias" são os 3 últimos meses com dado, não os 90 dias até hoje. Para atualizar, rodar o fluxo de "Regerar os dados" acima quando a SSP publicar um arquivo novo (em 09/12/2026 o servidor da SSP recusou a conexão automática, então não foi possível verificar).

Total, por categoria, por período (30 dias = último mês; 90 dias; 6 meses; 12 meses), variação contra o período anterior de mesma duração, taxa por 100 mil habitantes (municípios), densidade por km² (distritos), área visível do mapa. Períodos de 3 e 5 anos ficam desabilitados (histórico de 2026 apenas). Cada resultado carrega fonte, janela, metodologia e limitações (`meta.json`).

## Decisões

1. **Sem dados pessoais na saída**: o pipeline **lê** `NUM_BO`, `ANO_BO` e `NOME_DELEGACIA` em memória, só para a chave de deduplicação (conjunto por aba, descartado ao fim da aba, nunca gravado); `LATITUDE`/`LONGITUDE` são lidas e convertidas em índice de célula/distrito; logradouro e número não são lidos. A saída contém só contagens (município, distrito, célula, categoria, mês). `dados.test.mjs` verifica que nenhuma chave de dado pessoal chega aos arquivos gerados nem ao `part-*.json` local.
2. **Data de ocorrência, não de registro**, para as séries. Ocorrências antes de 2026 (registradas em 2026) ficam fora e são contadas no relatório de qualidade.
3. **Overlay próprio** em canvas (células): os portais não carregam a biblioteca `visualization` do Google (descontinuada). O heatmap e as regiões foram removidos na 1.7.0, a pedido (`heatmap.js` e `choropleth.js` estão no git em `6baa4e9`).
4. **Distritos pela coordenada** (ponto-em-polígono), nunca pelo nome do bairro nem pela delegacia. Áreas policiais não são mostradas como bairros.
5. **Sem taxa quando falta denominador**: distritos não têm população oficial compatível incorporada; taxa só em municípios.
6. **Dados como script estático** (`base.js`, 3,4 MB; ~0,66 MB comprimido) em vez de `fetch` por ponte entre mundos do navegador: menos partes móveis e sem dependência de permissões de recurso da extensão. Custo medido em Node: ~36 ms de leitura a frio, ~15 MB de heap; o script é lido em toda página dos portais. Ver `docs/ENGINEERING_AUDIT.md`.
7. **Terminologia**: a interface fala em *célula* (grade regular de ≈ 110 m), nunca em quarteirão, porque não há geometria cadastral de quadras nos dados.

## Testes

`node --test crime-intelligence/tests/` (o número de testes é o que o próprio comando imprime; `AGENTS.md` registra a contagem na data da última revisão). Cobre: classificação, geometria, leitor XLSX (fixtures sintéticas geradas no teste, incluindo entradas inválidas), validação de datas, cálculos do domínio, máscara de cobertura (geometria sintética e dados reais), consistência entre níveis dos dados gerados e privacidade, ciclo de vida da camada (`ciclo.test.js`), descoberta do mapa e transporte (`transporte.test.js`) e a pilha completa de visualização (`camada.test.js`). Os testes de DOM/Maps usam simulações (`tests/ambiente.js`).

Não automatizado: o desenho nos pixels do navegador. A validação visual foi feita à mão com navegador headless (ver `docs/CHANGELOG.md`).

## Limitações conhecidas

Ver `data/meta.json` (campo `limitacoes`), exibidas no painel. Resumo: subnotificação, últimos meses incompletos, ~um quarto dos registros sem coordenada, só 2026, sem celulares/residência/comércio/intervenção policial, SINESP não integrado, deduplicação só dentro de cada aba, poucas células com centenas de registros (compatível com grandes terminais; picos mensais irregulares em algumas podem ser coordenadas repetidas em lote; não verificado), e células regulares que não correspondem a quarteirões reais.

## Histórico

A história por versão está em `../docs/CHANGELOG.md` e as decisões em `../docs/DECISIONS.md`; este README descreve apenas o estado atual.
