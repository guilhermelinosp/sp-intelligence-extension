# Auditoria de engenharia — Trilhos SP (v1.6.4)

Ver também: `AGENTS.md` (guia), `docs/CHANGELOG.md` (etapas), `docs/DECISIONS.md` (decisões).

Base: código no working tree em 2026-12-08 (alterações ainda não commitadas). Tudo abaixo foi conferido no código; o que não foi feito está em "Pendências".

## Arquitetura atual
- `content.js` (mundo MAIN): descobre a instância do Google Maps (hook de `Map.prototype` + varredura da árvore React a partir de `.gm-style`), desenha linhas/estações e expõe `window.__TRILHOS__.{getMap, aoMudarMapa}`.
- `crime-intelligence/`: `domain/metrics.js` (puro, testável em Node), `data/base.js` (dados estáticos, `window.__CRIME_BASE__`), `data-loader.js`, `visualization/{quadras,heatmap,choropleth,ui,layer}.js`.
- `tools/crime/`: pipeline Node sem dependências (XLSX por `unzip -p` → agregação → `merge.mjs` → JSON + `base.js`). Planilhas brutas ficam em `tools/crime/data/` (git-ignorado).
- Um único `content_scripts` para os 5 portais; não há adaptadores por portal.
- Mudança de produto nesta rodada: sem demarcação de bairros/municípios (o Google Maps já mostra); modo principal = índice por quarteirão (célula 0,001° ≈ 110 m) colorido pela razão à média.

## Achados
| Id | Sev. | Onde | Evidência | Estado |
|---|---|---|---|---|
| A1 | P0 | `layer.js` `iniciar` | `if (mapa === map \|\| iniciando) return;` descartava o mapa novo durante uma inicialização em curso; sem limpeza de listeners | **Corrigido**: geração (`gen`), `desmontar()`, idempotência, retry limitado, `destruir()`. 11 testes em `tests/ciclo.test.js` |
| A2 | P0 | `build-part.mjs` | `serialMes = Int16Array(60000)`: serial ≥ 60000 ou fracionário dava `undefined`; `undefined < 0` e `>= NM` são falsos ⇒ registro aceito com índice inválido (contagem corrompida) | **Corrigido**: `tools/crime/datas.mjs` valida e devolve `{ok,motivo}`; motivos contados em `qualidade.json` (`sem_data_ocorrencia`, `data_invalida`, `fora_janela`). `tests/datas.test.mjs` |
| A3 | P1 | `xlsx.mjs` | exit code do `unzip` ignorado; `<row>` sem `r` era descartada em silêncio; XML truncado aceito; entidade hex não decodificada | **Corrigido** + 7 testes |
| A4 | P1 | `metrics.test.js` | `assert.deepEqual(M.quebras([5,5,5],5), [5].slice(0,0).concat(M.quebras(...)))` comparava a função com ela mesma | **Corrigido** (esperado explícito `[5]`) |
| A5 | P1 | `content.js` | `montar()` sem `.catch`; listener `zoom_changed` nunca removido | **Corrigido** |
| A6 | P1 | `content.js` | descoberta depende de hook em `Map.prototype` e de campos internos do React | **Não alterado** (ver riscos) |
| A7 | P2 | indicadores | distritos (ponto-em-polígono, só com coordenada) ≠ município (CD_IBGE) | Documentado na UI/README; não forçar igualdade |
| A8 | P2 | dados | coordenadas aproximadas (ex.: delegacia) concentram até ~500 registros numa célula de 110 m | Nota na UI; investigar filtro por coordenada repetida |
| A9 | P3 | heatmap | recálculo de canvas completo por `draw()` | Não medido no navegador; agregação medida em Node: ~6 ms (3 meses, 285 mil entradas) — não é gargalo |

Fase 4 (ponte `postMessage`): obsoleta. `bridge.js` foi removido na v1.5.1; os dados são script estático, sem mensagens entre mundos.
Fase 8 (rótulos por centroide): obsoleta; `demarcacao.js` foi removido a pedido.

## Segurança (revisão estática)
- `grep` por `innerHTML`, `eval`, `new Function`, `postMessage` no código próprio: nenhuma ocorrência. Painel monta DOM com `createElement`/`textContent` em Shadow DOM.
- Permissões do manifest: apenas `content_scripts` nos 5 domínios; sem `permissions`/`host_permissions`.
- Superfície nova: `window.__TRILHOS__` e `window.__CRIME_BASE__` (mundo MAIN, legíveis pela página). Dados são públicos; risco é de integridade (a página pode sobrescrevê-los). Mitigação não aplicada.
- Privacidade: só contagens; sem `NUM_BO`/logradouro nas saídas (teste em `dados.test.mjs`). Célula de 110 m não é endereço, mas pode ficar próxima de um local identificável em categorias raras (ex.: homicídio): risco residual aceito por serem dados já públicos na SSP-SP.

## Riscos técnicos
1. Quebra por atualização dos portais (descoberta do mapa). Mitigação parcial: tratamento de erro e retry na camada; descoberta em si não foi isolada nem testada.
2. `base.js` ≈ 5 MB carregado em toda página dos portais.
3. Último mês dos dados incompleto (atraso de registro).

## TypeScript
Não recomendado agora: ~1,3 mil linhas, sem build. Migrar exigiria bundler e alteraria a distribuição por pouco ganho; JSDoc + testes cobrem o essencial. Reavaliar se o código passar de ~5 mil linhas ou ganhar build.

## Pendências
- Isolar/testar a descoberta do mapa (`content.js`) e adaptadores por portal (Fase 2).
- Medir `draw()` do heatmap/quarteirões no navegador antes de otimizar (Fase 3).
- Validar `quadras` nos outros 4 portais.
- Estrutura `src/` proposta: migração incremental não iniciada.
