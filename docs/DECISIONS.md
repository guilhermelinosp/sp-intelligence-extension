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
