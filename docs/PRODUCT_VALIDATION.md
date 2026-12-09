# Trilhos SP — Validação do produto (1.7.0, 2026-12-08)


> **Atualização (1.7.1, 2026-12-09):** a camada de imóveis (pontos azuis e cinzas, coletor e cálculo de proximidade) foi **removida a pedido do usuário**: os próprios sites já marcam os imóveis no mapa. Este documento descreve uma direção de produto (imóvel → estação → distância) que **não está mais implementada**; o código está no git em `219f3c5` (`imoveis/`).

> **Atualização de 2026-12-08 (1.7.0):** por pedido do usuário, a extensão **não mostra painéis, listas nem HTML**; sua única função é adicionar camadas ao mapa. As partes deste documento que descrevem painel, lista, chips de filtro, comparação de dois anúncios e detalhe de estação **foram abandonadas**; o que existe é: ponto por anúncio colorido pela faixa, tooltip, e ligações com rótulo de distância às 3 estações ao clicar no ponto. Filtro por faixa e comparação não existem.

Três níveis, sempre separados: **A** = teste automatizado (Node, Google Maps e DOM simulados); **M** = validação manual em Firefox headless pelo agente, em portal real; **U** = pesquisa com usuários reais. **Não houve nenhum U.** Quando uma linha diz "compreendido" ou "fácil", é julgamento do agente sobre a tela, não evidência de usuário.

## 1. Cenários executados
| # | Cenário | A | M | Resultado |
|---|---|---|---|---|
| 1 | Imóvel perto de estação de metrô | Sim (fluxo do painel, distância recalculada de forma independente) | **Loft**: anúncio "Rua Apinajés, Perdizes" → Perdizes (Metrô, Linha 6-Laranja) 220 m; SESC-Pompeia 950 m; Palmeiras-Barra Funda 1,3 km. Linhas de ligação desenhadas no mapa | OK |
| 2 | Imóvel perto de estação da CPTM | Sim (estação de trem na lista de 3; tipos Metrô/Trem) | Parcial: Palmeiras-Barra Funda (metrô + trem, 5 linhas) apareceu como 3ª estação. Nenhum anúncio cuja estação mais próxima fosse só de trem foi clicado | Parcial |
| 3 | Comparar duas localizações | Sim (tabela com os 4 campos) | **Não executado** em portal real | Só A |
| 4 | Região com mais de uma linha | Sim | Loft: estação com 5 linhas listadas por nome | OK |
| 5 | Anúncio com localização aproximada | Sim (fixture derivada de anúncio real do VivaReal com `isApproximateLocation` alterado à mão) | **Não executado**: VivaReal/ZAP bloqueados (item 2) | Só A |
| 6 | Navegar sem selecionar | Sim (nenhum anúncio criado a partir do centro do mapa) | QuintoAndar: `setZoom`/`setCenter` mudou a área e a contagem (10.000 → 1.594) sem atribuir nada ao centro | OK |
| 7 | Consultar estação e ver linhas | Sim (detalhe: tipo, linhas, anúncios a até 800 m, distância do anúncio escolhido) | **Não executado** o clique real em estação | Só A |

## 2. Resultados por portal
| Portal | Localização por anúncio | O que foi visto | Estado |
|---|---|---|---|
| Loft | Sim (`address.lat/lng`) | **M**: 66 anúncios lidos; faixas 27/17/11/11 (até 500 m, 500-800, 800-1.200, acima). Painel, lista, detalhe e ligações no mapa funcionando | Validado (M + A) |
| QuintoAndar | Sim, via `search/coordinates`, mas da **área** do mapa, não da busca | **M**: 10.000 anúncios na área inicial (a metrópole), 1.594 após aproximar na Paulista (598/744/246/6). Só 17 tinham rótulo; o resto aparece como "Anúncio <id>" | Validado (M + A), com a limitação do rótulo |
| VivaReal | Sim (RSC embutido, `isApproximateLocation`) | Estrutura confirmada **na descoberta**, antes do bloqueio; a extensão 1.7.0 **não foi vista rodando** neste portal | A apenas (+ parser sobre trecho real) |
| ZAP | Sim, mesma estrutura | A extensão 1.7.0 **não foi vista rodando** | A apenas |
| Imovelweb | **Não comprovada** | A visão de mapa não pôde ser inspecionada; o painel mostra "este portal não informa a localização de cada anúncio" | A apenas; **risco aberto** |
Bloqueio: depois de várias navegações automatizadas, o Cloudflare passou a devolver "Attention Required" (VivaReal, ZAP) e "Just a moment..." (Imovelweb) à sessão headless. Não foi contornado.

## 3. Problemas observados (e o que foi feito)
- QuintoAndar devolve a área inteira, não a busca: o painel dizia "10000 anúncios com localização". **Corrigido**: só a área visível, com texto que explica.
- Linha 6 tinha estações mas nenhum nome (`Linha 6`). **Corrigido** (nome Laranja por tabela local). A linha abriu em jul/2026 com 6 estações em operação assistida e horário reduzido (notícias de 07/2026); os dados não distinguem isso.
- Linha 13-Jade não tem nenhuma estação em `stations.js` (as linhas têm geometria, mas os imóveis perto dela ficam sem a estação correta). **Não corrigido**, aberto.
- Rótulos do QuintoAndar: sem endereço na lista de coordenadas. Aberto.
- Pontos azuis do painel convivem com os preços do portal e as células de crime; não medido o quanto atrapalha.

## 4. Funcionalidades compreendidas (julgamento do agente, sem usuários)
O título do painel e a frase "Distância em linha reta…" explicam o conceito; as faixas aparecem como botões com contagem; o detalhe mostra três estações com linhas coloridas. Não foi medido se a pessoa entende que o ponto azul é o imóvel nem se o painel cobre conteúdo do portal (cobre parte da lista à esquerda; é recolhível).

## 5. Pontos de atrito conhecidos
1. O painel cobre parte da lista de anúncios; só existe "Recolher".
2. QuintoAndar com rótulo "Anúncio <id>" não ajuda a identificar o imóvel (é preciso "Abrir anúncio").
3. O mapa tem três camadas de informação (preços do portal, células de crime, linhas/estações) além dos nossos pontos.
4. Sem tempo de caminhada, de propósito; pessoas podem esperar essa informação (não validado).

## 6. Métricas disponíveis
Nenhuma é coletada. Só há contagens locais visíveis no painel (anúncios com localização, por faixa, aproximados). Não existe telemetria, e criá-la exige decisão de privacidade. Mensurável hoje, sem telemetria: % de anúncios com localização por portal (ex.: Loft 66 lidos; QuintoAndar 10.000 na área, 1.594 na visão da Paulista) e distribuição por faixa.

## 7. Hipóteses ainda não validadas
- Que a estação mais próxima em linha reta ajude na decisão (U).
- Que as faixas 500/800/1.200 m sejam as certas para o público (U).
- Que a coordenada do QuintoAndar e da Loft seja o endereço exato (não informado pelos portais; Loft parece ser do prédio).
- Que o VivaReal e o ZAP funcionem fim a fim com a extensão (M pendente).
- Que a Imovelweb entregue localização por anúncio em outra fonte (inspeção pendente).
- Desempenho com 10.000 anúncios (QuintoAndar): a distância foi calculada a 10.000 × 182 estações sem travar visivelmente; não medido.

## 8. Próximas prioridades
1. Repetir M em VivaReal e ZAP quando o bloqueio permitir (ou em janela real do usuário) e inspecionar o mapa do Imovelweb.
2. Pesquisa com poucos usuários (U) sobre compreensão e utilidade das faixas e da comparação.
3. Adicionar as estações da Linha 13-Jade e distinguir linhas em operação assistida (fonte: operadora).
4. Rótulo melhor para QuintoAndar sem baixar dados novos (ex.: ler o cartão na página).
5. Só então pensar em métricas de uso, com política de privacidade.
