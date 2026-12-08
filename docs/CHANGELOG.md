# CHANGELOG — etapas do projeto (formato para agentes: versão, mudança, motivo, evidência)

## 1.6.4 — f18d5f9 — preenchimento translúcido
- Mudança: `OPACIDADE` 0,45 em `quadras.js`; `fillOpacity` 0,45 em `choropleth.js` (sem dado: 0,1); borda cinza (rgba 60,60,60,.55).
- Motivo: o usuário não queria que as cores cobrissem as ruas. Evidência: captura no VivaReal com nomes de ruas visíveis por baixo; 64 testes.

## 1.6.3 — b959f99 — cores opacas (superado pela 1.6.4)
- Mudança: opacidade 1. Motivo: pedido "preciso que seja opaco". Resultado: cobria as ruas, revertido em 1.6.4.

## 1.6.2 — b33df82 — camada ligada por padrão e bordas
- Mudança: `estado.ligado = true` por padrão (chave `trilhos-crime-config-v4`); borda de 1 px em cada quarteirão quando a célula tem ≥ 7 px.
- Motivo: usuário não via os quarteirões (camada nascia desligada). Evidência: captura em zoom 16 no VivaReal.

## 1.6.1 / 1.6.0 — 1f9c039 — índice por quarteirão, ciclo de vida, validação de datas
- Novo modo "Quarteirões (índice)": grade 0,001° (≈110 m), 5 classes por razão à média das células com registro (limites 0,5/1/2/4; cores verde→vinho em `metrics.INDICE`). Clique no mapa mostra o quarteirão.
- Regiões (municípios/distritos) usam a mesma escala (média agregada da área). Heatmap passa a agregar a grade fina em 0,005° (`agruparGrade`).
- Removida a demarcação de bairros/municípios (`demarcacao.js` e seu teste) a pedido do usuário (o Google Maps já mostra).
- `layer.js` reescrito com geração de inicialização, `desmontar`, idempotência, retry (3 tentativas), `destruir`. 11 testes de corrida em `ciclo.test.js`; `ambiente.js` simula DOM/Maps.
- Pipeline: `datas.mjs` valida o serial de data (bug antigo: `Int16Array(60000)` devolvia `undefined` para serial ≥ 60000/fracionário e corrompia a contagem); `xlsx.mjs` falha com erro claro (exit code do unzip, XML truncado), aceita `<row>` sem `r`, decodifica entidades hex.
- `content.js`: `.catch` em `montar()` e remoção do listener de zoom.
- Teste tautológico de `quebras` corrigido. `docs/ENGINEERING_AUDIT.md` criado.
- Dados: `base.js` ≈ 5 MB (grade fina, ~285 mil entradas).

## 1.5.2 — distritos por padrão
- Mudança: padrão de demarcação = Distritos (SP) + opção "Ambos"; heatmap menos saturado. Motivo: "não está demarcando" (a divisa de município ficava fora da tela dentro de SP). Validado no VivaReal.

## 1.5.1 — dados estáticos
- Mudança: `data/base.js` substitui a ponte `bridge.js` (fetch/postMessage entre mundos); falha de inicialização mostra aviso amarelo (`#trilhos-crime-erro`) e `console.error`. Motivo: ponte podia falhar sem aviso.

## 1.5.0 — 913af58 — commit inicial no GitHub
- Transporte + demarcação de regiões + módulo Crime Intelligence (SSP-SP 2026, Grande SP), repo privado `sp-intelligence-extension`.

## 1.4.x — módulo Crime Intelligence
- Pipeline SSP-SP (XLSX → agregação → JSON), classificação de naturezas (`classify.mjs`), população IBGE, distritos GeoSampa (ponto-em-polígono), heatmap próprio em canvas, coroplético, painel em Shadow DOM, testes. Escopo reduzido a 2026 por decisão do usuário. (Versões intermediárias não foram registradas uma a uma.)

## 1.3.0 — renomeado para "Trilhos SP"
- Ids renomeados (`trilhos-sp-btn`, `trilhos-sp-visivel`); suporte aos 5 portais.

## 1.0–1.2 — transporte
- Extensão inicial: estações (OSM, 193) e linhas (GeoSampa, 14 linhas) desenhadas no Google Maps; teste em VivaReal, ZAP, QuintoAndar, Imovelweb e Loft.
