# DECISIONS — decisões e motivos (para agentes: não reverter sem ler o motivo)

| Id | Decisão | Motivo | Onde |
|---|---|---|---|
| D1 | Somente dados de 2026 | pedido do usuário ("quero dados de 2026 apenas") | `tools/crime/config.mjs`, `merge.mjs` |
| D2 | Dados como script estático (`base.js`) em vez de ponte isolated→MAIN | a ponte falhava em silêncio; menos partes móveis. Custo: 3,4 MB por página | `data-loader.js`, `merge.mjs` |
| D3 | Sem demarcação de bairros/municípios | o Google Maps já mostra (pedido do usuário) | removido em 1.6 |
| D4 | Índice por célula = razão à média das células com registro | pedido: "demarcado conforme a média dos crimes"; média é interpretável | `metrics.INDICE`, `quadras.js` |
| D5 | Grade fina 0,001° (~110 m); heatmap agrega em 0,005° | "ruas e esquinas": menor unidade possível sem expor endereço | `config.mjs`, `agruparGrade` |
| D6 | Sem logradouro/NUM_BO nas saídas | privacidade/LGPD; só contagens | `build-part.mjs`, `dados.test.mjs` |
| D7 | Fills translúcidos (45%) | cores opacas cobriam as ruas | `quadras.js`, `choropleth.js` |
| D8 | Camada nasce ligada | usuário não via o resultado com ela desligada | `layer.js` |
| D9 | Sem TypeScript/bundler | ~1,3 mil linhas, sem build; custo > ganho (reavaliar > 5 mil linhas) | `ENGINEERING_AUDIT.md` |
| D10 | Descarte de registros sempre contado | pipeline não pode perder dados em silêncio | `qualidade.json`, `datas.mjs` |
| D11 | Roubo a residência/comércio e celular não oferecidos | vocabulário de local inconsistente entre anos; celular não é natureza no arquivo | `classify.mjs`, `meta.limitacoes` |
| D12 | SINESP não integrado | sem arquivo público estável encontrado | `meta.limitacoes` |
| D13 | "Célula de ≈ 110 m" em vez de "quarteirão" na interface | a grade é regular, não cadastral; o nome enganava | `ui.js`, `layer.js`, READMEs |
| D14 | Cobertura = máscara dos municípios da RMSP, calculada offline em `meta.grade.cobertura` | o retângulo da grade inclui mar e outros municípios; clique fora da RMSP dizia "sem registro". Consulta sem geometria em tempo de clique | `tools/crime/cobertura.mjs`, `metrics.celulaCoberta` |
| D15 | Manter MAIN world e `base.js` estático | o mapa e as classes do Google (`OverlayView`) vivem na página; mundo isolado exigiria ponte (falhou na 1.5.0). Custo medido ~36 ms e ~15 MB. Risco: a página pode ler/alterar `__TRILHOS__`, `__CRIME_BASE__`, `TrilhosCrime` (integridade/disponibilidade; dados públicos). Análise, não prototipado | `manifest.json`, `ENGINEERING_AUDIT.md` |
| D16 | Manter hook em `Map.prototype` E varredura React | nos 5 portais a primeira descoberta foi pelo React; o hook captura depois e resolve substituições no mesmo DOM | `content.js` |
| D17 | Sem teste de renderização automatizado por ora | nenhuma ferramenta de navegador no repo; validação manual via browser MCP headless; não adicionar Playwright sem necessidade | `ENGINEERING_AUDIT.md` |
| D18 | Produto principal passa a ser imóvel → estação → linha → distância | pedido de direcionamento; antes a extensão não sabia onde estava nenhum imóvel | `imoveis/*`, `PRODUCT_*.md` |
| D19 | Ler só o que o portal JÁ baixou (HTML embutido e respostas de fetch/XHR dele), sem fonte nova nem requisição própria | menos privacidade em risco, sem backend/CDN; 4 de 5 portais já entregam coordenada por anúncio | `coletor.js`, `fontes.js` |
| D20 | Coletor em `document_start` com `fetch`/`XHR` envolvidos (repassam tudo sem alterar) | a API de coordenadas do QuintoAndar é chamada antes do `document_idle`; risco: o portal pode detectar/adulterar `fetch` (nenhum efeito observado) | `coletor.js` |
| D21 | Localização aproximada (`isApproximateLocation`) fica FORA das faixas; precisão não informada entra com nota | não apresentar precisão que o dado não tem | `painel.js` |
| D22 | Estações únicas = mesmo nome normalizado a até 400 m; distância usa a coordenada de entrada mais próxima | conexões metrô/trem têm várias entradas; 193 entradas → 182 estações | `proximidade.js` |
| D23 | Linhas 15 e 17 rotuladas Monotrilho; linha 6 nomeada Laranja por tabela local | os dados só têm M/T; linha 6 tem estações mas não geometria em `lines.js` | `proximidade.js` |
| D24 | Não usar `subwayShortestDistance` da Loft | número do portal sem método declarado; o produto calcula a própria distância | `PRODUCT_DISCOVERY.md` |
| D25 | Crime Intelligence fixo e SEM painel: todas as categorias, 90 dias, sempre ligado, só células no mapa; heatmap, regiões e `ui.js` removidos | pedidos do usuário ("remova essa parte e deixe sempre tudo ativo e 90 dias"; depois "não quero que apareça isso", sobre o painel/legenda) e posicionamento. Consequência: sem legenda no mapa, quem vê as cores não tem a explicação na tela; fonte e limitações só no README | `layer.js` |
| D26 | QuintoAndar: painel só lista anúncios da área visível do mapa | a API devolve a área inteira (até 10.000), não a busca | `painel.js` |
| D27 | Nenhuma UI em HTML: imóveis só como camada de mapa (pontos por faixa, tooltip, ligações e rótulos de distância no clique); painel, lista, filtro por faixa, comparação e detalhe de estação removidos | pedido do usuário: "a sua única função é adicionar camadas no mapa". Custo: filtro e comparação pedidos no BIGPROMPT 03 deixam de existir; faixas só como cor | `imoveis/camada.js` |
| D28 | Linhas e estações sempre ligadas, sem botão | pedido do usuário; coerente com "só camadas no mapa". Não há mais como desligar a camada de transporte | `content.js` |
| D29 | Sem rótulos de metragem no mapa; distância só no tooltip do ponto | pedido do usuário (poluição visual). Quem clica no ponto vê as ligações mas precisa do tooltip para o valor | `imoveis/camada.js` |
| D30 | Camada de imóveis só com pontos: sem clique, sem ligações, sem rótulos | pedido do usuário. Consequência: as 3 estações mais próximas deixam de ser exibidas; o tooltip mostra só a mais próxima (com suas linhas e a distância em linha reta). O cálculo das 3 continua em `proximidade.js` mas nada o exibe | `imoveis/camada.js` |
