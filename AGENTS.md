# AGENTS.md — Trilhos SP (guia para agentes de código)

Extensão Firefox MV3 (nome do produto: "Trilhos SP"; repo: sp-intelligence-extension). Enriquece mapas Google dos portais VivaReal, ZAP, QuintoAndar, Imovelweb e Loft com (1) linhas e estações de metrô/trem e (2) camada "Crime Intelligence" (índice de registros por célula de ≈ 110 m, dados públicos SSP-SP 2026, Grande SP).

## Fatos verificáveis (confira no código antes de confiar)
- Um `content_script` em `manifest.json`, `world: "MAIN"`, `run_at: document_idle`, ordem importa: `stations.js, lines.js, content.js, crime-intelligence/domain/metrics.js, .../data/base.js, .../data-loader.js, .../visualization/{quadras,layer}.js`. (Desde a 1.7.1 não há mais camada de imóveis: ver D32.)
- Sem `permissions`. Sem dependências de runtime. Sem build: os arquivos são carregados como estão.
- Contrato entre módulos: `content.js` expõe `window.__TRILHOS__ = { getMap(), aoMudarMapa(cb) }`; os módulos de crime vivem em `globalThis.TrilhosCrime` (`metrics`, `carregar`, `criarQuadras`, `camada`). Produto principal em `globalThis.TrilhosImoveis` (`distanciaM`, `agruparEstacoes`, `maisProximas`, `FAIXAS`, extratores de `fontes.js`, `camada`) e `window.__TRILHOS_IMOVEIS__` (`portal`, `lista()`, `escopo`, `semLocalizacaoIndividual`, `aoMudar`).
- Dados da camada: `crime-intelligence/data/base.js` define `window.__CRIME_BASE__ = {meta, municipios, distritos, grade, qualidade}` (gerado; 3,4 MB, medido em 2026-12-08). Os `*.json` ao lado são a mesma saída, usada pelos testes.
- Estado persistido em `localStorage`: `trilhos-sp-visivel` (transporte) e `trilhos-crime-config-v4` (camada; a chave ganha sufixo novo quando o padrão muda).

## Mapa de arquivos
| Caminho | Papel |
|---|---|
| `content.js` | descobre o mapa (hook em `Map.prototype` + varredura React), estado POR INSTÂNCIA (geração, descarte completo), desenha linhas/estações, expõe `__TRILHOS__` (`getMap`, `aoMudarMapa`, `fonte`) |
| `stations.js`, `lines.js` | dados gerados (OSM e GeoSampa); geradores em `tools/build*.mjs` |
| `crime-intelligence/domain/metrics.js` | funções puras (janelas, variação, taxa, grade, `INDICE`, `PESO_DANO`, `PENA_MINIMA_DIAS`, `suavizar`, `cortesDensidade`, `classeDensidade`, `agruparGrade`, `celulaCoberta`); UMD, roda em Node |
| `crime-intelligence/visualization/layer.js` | controlador FIXO, SÓ no mapa (índice por célula, todas as categorias, 90 dias, sempre ligado; sem painel, legenda nem clique): gerações, `desmontar`, retry; exporta `T.camada.{iniciar,destruir}` |
| `.../quadras.js` | overlay canvas: células da grade (0,001° ≈ 110 m, NÃO quarteirões) coloridas pela densidade suavizada em classes por percentil (degradê: `montarImagem` = 1 pixel por célula, ampliada com suavização bilinear + blur CSS proporcional ao zoom; transparência no canvas inteiro; sem fillRect por célula); `consultar` distingue com registro / sem registro / fora da cobertura |
| (removidos na 1.7.0, a pedido) | `ui.js` (painel de crime), `heatmap.js`, `choropleth.js`: estão no git em `6baa4e9`. NÃO recriar painel de crime sem o usuário pedir |
| `tools/crime/*.mjs` | pipeline Node sem dependências (`xlsx`, `datas`, `classify`, `build-part`, `cobertura`, `merge`); `sensibilidade.mjs` (somente leitura) mede o efeito de raio e teto |
| `crime-intelligence/tests/` | testes `node:test`; `ambiente.js` simula DOM e Google Maps |
| `docs/` | `CHANGELOG.md` (etapas), `DECISIONS.md` (decisões), `ENGINEERING_AUDIT.md` (achados e pendências) |

## Comandos
```
node --test crime-intelligence/tests/          # 92 testes em 2026-12-08 (confira o número impresso), ~3 s
node tools/crime/build-part.mjs 2026           # planilha SSP -> tools/crime/data/part-2026.json (~1 min; precisa de unzip)
node tools/crime/merge.mjs                     # part + ibge + distritos -> crime-intelligence/data/*.json e base.js
```
A planilha `tools/crime/data/SPDados_2026.xlsx` (e ibge.json, distritos.json, part-*.json) está no `.gitignore`: baixe de novo (SSP-SP, IBGE, GeoSampa; ver `tools/crime/fetch-*.mjs`).

## Invariantes (não quebrar)
1. Escopo de dados: **somente 2026**. Períodos 12m/3a/5a ficam desabilitados por falta de histórico.
2. Privacidade: a SAÍDA tem só contagens. O pipeline LÊ `NUM_BO`, `ANO_BO`, `NOME_DELEGACIA` em memória só para deduplicar (nunca gravados) e lê lat/lng para indexar células/distritos; logradouro e número não são lidos (`dados.test.mjs` verifica a saída).
3. Terminologia: na interface e nos textos, "célula" (grade regular de ≈ 110 m); nunca "quarteirão" (não há geometria cadastral de quadras). `quadras.js` e o id de modo `quadras` são nomes históricos internos.
3b. Densidade = registros limitados ao p99, suavizados (gaussiana, raio 3 células) e classificados em escala LOG (5 faixas iguais em log entre a mediana e o máximo da região) em 6 níveis (sem cor, amarelo claro, amarelo, laranja, vermelho, vinho); teto por célula = p99,9; classe 0 não é pintada; sem registro por perto ≠ "seguro"; `classeDensidade` devolve -1 sem dado. A razão registro/média foi descartada (55% das células têm 1 registro e saíam "verde, abaixo da média").
3c. Favelas e Comunidades Urbanas (`favelas/`, D38): polígonos oficiais do IBGE (Censo 2022) dos 39 municípios da Grande SP, roxo semitransparente, tooltip nativo (`title`), sem painel. Polígonos NÃO clicáveis (clicável engole o clique do portal: medido); o tooltip vem do `mousemove` do mapa com teste de ponto em polígono. `favelas/data/fcu.js` é simplificado só para desenhar, protegendo vértices compartilhados (senão nascem sobreposições) e validado em topologia (`tools/favelas/topologia.mjs`); o original fica em `fcu-original.geojson`. Regenerar: `node tools/favelas/build.mjs`. Não é indicador de risco; não cruzar com o crime sem metodologia. Ver `favelas/README.md`.
4a. Ao consultar uma célula há três situações distintas: com registro; dentro da cobertura (máscara dos municípios) mas sem registro com coordenada; fora da cobertura (sem informação, não é zero). Nunca responder "0 registros" para área fora da cobertura.
4. Crimes sexuais não têm coordenada pública: não aparecem no mapa de células (a visão por município foi removida na 1.7.0).
5. Não desenhar contorno/nome de bairro ou município (decisão do usuário: o Google Maps já mostra).
6. Preenchimento das cores é translúcido de propósito (constante `OPACIDADE` em `quadras.js`) para as ruas ficarem visíveis.
0. REGRA DO USUÁRIO (2026-12-08): a extensão NÃO mostra painéis, listas nem HTML na tela; sua única função é adicionar camadas ao mapa. Não recriar painel (de imóveis ou de crime). A extensão não cria NENHUM elemento de DOM: o botão "Linhas e estações" também foi removido (linhas e estações sempre ligadas, decisão do usuário 2026-12-08). Também NÃO desenhar marcadores de anúncios/imóveis: quem marca os imóveis no mapa é o próprio site (pedido de 2026-12-09).
7. Trabalho assíncrono de um mapa antigo nunca altera o estado do novo: use a geração (`gen`) e `a !== ativo` como em `layer.js`.
8. Datas do Excel passam por `tools/crime/datas.mjs`; todo descarte é contado em `qualidade.json`, nunca silencioso.
9. Não inventar métricas nem números em documentação: confira em `meta.json`/`qualidade.json`.

## Armadilhas conhecidas
- Dados da SSP: o esquema muda entre anos (`COD IBGE` em 2026); ver `ALIAS` em `build-part.mjs`.
- Picos: a maior célula (junto à Estação da Luz) tem >1000 registros em 10 meses, quase todos "furto - outros", estáveis por mês: compatível com terminal movimentado. 13 de 163 células com ≥100 registros têm um único mês ≥5× a mediana (ex.: -23,5675/-46,6485 com 247 em 10/2026): evento pontual ou lote de coordenadas, não verificado, não filtrado; afeta o índice local nas janelas curtas.
- Descoberta do mapa: nos 5 portais a primeira descoberta (headless, 2026-12-08) veio pela varredura React (`__TRILHOS__.fonte() === 'react'`); o hook em `Map.prototype` fica instalado e captura depois. Não remover nenhum dos dois sem repetir essa medição.
- A deduplicação do pipeline é por aba da planilha.
- O último mês fica incompleto (atraso de registro).
- Testes de camada usam timers capturados à mão (`ambiente.js`); use `com({auto:true}, ...)` para simular o módulo de transporte entregando o mapa; `a.carregarTransporte(estacoes, linhas)` carrega `content.js` e devolve o passo de descoberta (`tick`). O hook só captura depois de instalado: chame `tick()` antes de o "portal" usar o mapa.
- `about:debugging` exige "Recarregar" a cada mudança em extensão temporária.
- Validação visual: browser MCP headless + `install_extension` (não usar o perfil `default-release`; não criar perfis temporários sem autorização).

## Git
Commits na `main`, autor `guilhermelinosp <guilhermelinosp@users.noreply.github.com>`, nomeando os arquivos no `git add` (nunca `-A`). Não reescrever histórico.
