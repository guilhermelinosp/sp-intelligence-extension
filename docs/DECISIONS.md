# DECISIONS — decisões e motivos (para agentes: não reverter sem ler o motivo)

| Id | Decisão | Motivo | Onde |
|---|---|---|---|
| D1 | Somente dados de 2026 | pedido do usuário ("quero dados de 2026 apenas") | `tools/crime/config.mjs`, `merge.mjs` |
| D2 | Dados como script estático (`base.js`) em vez de ponte isolated→MAIN | a ponte falhava em silêncio; menos partes móveis. Custo: ~5 MB por página | `data-loader.js`, `merge.mjs` |
| D3 | Sem demarcação de bairros/municípios | o Google Maps já mostra (pedido do usuário) | removido em 1.6 |
| D4 | Índice por quarteirão = razão à média das células com registro | pedido: "demarcado conforme a média dos crimes"; média é interpretável | `metrics.INDICE`, `quadras.js` |
| D5 | Grade fina 0,001° (~110 m); heatmap agrega em 0,005° | "ruas e esquinas": menor unidade possível sem expor endereço | `config.mjs`, `agruparGrade` |
| D6 | Sem logradouro/NUM_BO nas saídas | privacidade/LGPD; só contagens | `build-part.mjs`, `dados.test.mjs` |
| D7 | Fills translúcidos (45%) | cores opacas cobriam as ruas | `quadras.js`, `choropleth.js` |
| D8 | Camada nasce ligada | usuário não via o resultado com ela desligada | `layer.js` |
| D9 | Sem TypeScript/bundler | ~1,3 mil linhas, sem build; custo > ganho (reavaliar > 5 mil linhas) | `ENGINEERING_AUDIT.md` |
| D10 | Descarte de registros sempre contado | pipeline não pode perder dados em silêncio | `qualidade.json`, `datas.mjs` |
| D11 | Roubo a residência/comércio e celular não oferecidos | vocabulário de local inconsistente entre anos; celular não é natureza no arquivo | `classify.mjs`, `meta.limitacoes` |
| D12 | SINESP não integrado | sem arquivo público estável encontrado | `meta.limitacoes` |
