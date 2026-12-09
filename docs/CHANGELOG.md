# CHANGELOG — etapas do projeto (formato para agentes: versão, mudança, motivo, evidência)

## 1.7.0 — (working tree; não commitado) — imóveis próximos de estações
- Ligações às 3 estações (ao clicar no ponto) também removidas a pedido: a camada de imóveis é só ponto colorido + tooltip, sem clique.
- Rótulos de metragem entre anúncio e estações removidos a pedido (poluíam o mapa): ao clicar no ponto só as ligações são desenhadas; a distância fica no tooltip.
- Botão "Linhas e estações: ligado/desligado" removido a pedido: linhas e estações sempre ligadas; a extensão não cria mais nenhum elemento de DOM.
- Novo produto principal, SÓ camadas no mapa (sem painel, por pedido): ponto por anúncio colorido pela faixa 500/800/1.200 m da estação mais próxima, tooltip com estação/linhas/distância em linha reta e, ao clicar, ligações com rótulo de distância às 3 estações. Arquivos: `imoveis/{proximidade,fontes,coletor,camada}.js`. O painel (lista, filtros, comparação, detalhe de estação) chegou a existir nesta versão e foi removido; `__TRILHOS__.aoClicarEstacao` também.
- Fontes de localização por portal investigadas e documentadas (`docs/PRODUCT_DISCOVERY.md`): VivaReal/ZAP (RSC embutido), QuintoAndar (`search/coordinates`), Loft (`__NEXT_DATA__`/API); Imovelweb sem localização individual comprovada.
- Crime Intelligence simplificado a pedido: sem controles, todas as categorias, 90 dias, sempre ligado; depois, sem painel nenhum (legenda, clique e fonte saíram da tela); heatmap, regiões e `ui.js` removidos. A marca de desempenho `trilhos:painel` virou `trilhos:crime-camada`.
- `content.js`: `__TRILHOS__.aoClicarEstacao`. Manifest: 2º `content_scripts` em `document_start`.
- Testes: 97 → 112 (proximidade, fontes, fluxo do painel/coletor). Validação manual real só em Loft e QuintoAndar; VivaReal/ZAP/Imovelweb bloqueados por Cloudflare na sessão (ver `docs/PRODUCT_VALIDATION.md`).

## 1.6.6 — (working tree; não commitado)
- Marcas `performance.mark` (`trilhos:crime-inicio`, `crime-dados`, `painel`, `primeiro-desenho`) para medir no navegador.
- `content.js`: ciclos de descoberta antecipados (0/300/700/1100 ms) além do intervalo de 1,5 s: o painel esperava o primeiro ciclo.
- Medido no Firefox: `base.js` ~5 ms; trocar período 20–70 ms; zoom/pan 15–70 ms.
- Investigação das células mais concentradas (ver `ENGINEERING_AUDIT.md` F10): 13 de 163 células com ≥100 registros têm pico de um único mês; limitação reescrita.

## 1.6.5 — (working tree; não commitado) — revisão de engenharia
- `content.js`: estado POR INSTÂNCIA (geração); `descartar` remove marcadores, linhas, círculo e listener; montagem pendente de instância morta não desenha; instância mais recente vence mesmo no mesmo elemento DOM (antes `if (mapaVivo && botão) return` impedia achar o novo); falha de `importLibrary` cai para marcadores legados; `.catch` em toda montagem; erro em ouvinte é isolado; `__TRILHOS__.fonte()`.
- `quadras.consultar` distingue com registro / sem registro / fora da cobertura. Cobertura = máscara de células tocadas pelos municípios (`tools/crime/cobertura.mjs`, em `meta.grade.cobertura`, ~12 KB). Antes: só o retângulo da grade; área fora da RMSP respondia como "sem registro".
- Terminologia: "quarteirão" → "célula de ≈ 110 m" na interface, legendas, mensagens e documentação.
- Pipeline: `ocorrenciasPosterioresAoFim` contava o mesmo registro em município, distrito e grade (hoje 0, latente); `qualidade.grade` registra células/registros fora da máscara (20 células, 21 registros); comentário de privacidade de `build-part.mjs` corrigido (NUM_BO/NOME_DELEGACIA SÃO lidos, só para dedup); metodologia/limitações regeneradas.
- Testes: 64 → 92 (transporte 12, cobertura 8, consistência dos dados 8; `dados.test.mjs` passou a exigir `data_invalida` na partição das linhas lidas).
- Medições (Node): `base.js` 3,37 MB (0,66 MB gzip), leitura a frio ~36 ms, heap ~15 MB, agregação 3 meses ~4,4 ms, `agruparGrade` ~25 ms. Validação visual manual nos 5 portais (headless).
- Docs: READMEs sem demarcação nem contagens de testes defasadas; auditoria reescrita. Correção: `base.js` tem 3,4 MB (textos anteriores diziam ~5 MB).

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
