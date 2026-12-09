# Trilhos SP — Product Discovery (2026-12-08)


> **Atualização (1.7.1, 2026-12-09):** a camada de imóveis (pontos azuis e cinzas, coletor e cálculo de proximidade) foi **removida a pedido do usuário**: os próprios sites já marcam os imóveis no mapa. Este documento descreve uma direção de produto (imóvel → estação → distância) que **não está mais implementada**; o código está no git em `219f3c5` (`imoveis/`).

Base: commit `6baa4e9` (1.6.6). Tudo abaixo vem de leitura do repositório ou de inspeção em Firefox headless nos cinco portais em 2026-12-08, sem alterar código. O que não foi verificado está marcado como **não verificado**.

## 1. Visão do produto
Ajudar quem procura apartamento ou casa em São Paulo e Região Metropolitana a descobrir e comparar imóveis pelo acesso ao metrô e ao trem: **imóvel → estação → linha → distância → comparação**.

## 2. Problema do usuário
Quem depende de metrô/trem para trabalhar ou estudar precisa, para cada anúncio, saber qual estação é a mais próxima, que linha a atende, a que distância fica e se há alternativas. Hoje isso exige abrir outro mapa, copiar o endereço e medir à mão, anúncio por anúncio.

## 3. Público-alvo
1. Quem busca apartamento para comprar. 2. Quem busca imóvel para alugar. 3. Quem depende de metrô/trem. Secundário: corretores e imobiliárias.

## 4. Proposta de valor
Dentro do portal que a pessoa já usa, mostrar para cada anúncio com localização conhecida a estação mais próxima, a linha e a distância em linha reta, permitir filtrar por faixa de distância e comparar dois imóveis, sem inventar tempos nem precisão.

## 5. Jornada atual (1.6.6)
1. A pessoa busca no portal. 2. A extensão desenha **todas** as linhas e **todas** as 193 entradas de estação (99 metrô, 94 trem) sobre o mapa, com botão "Linhas e estações: ligado/desligado". 3. Clicar numa estação desenha um círculo de 800 m. 4. Um painel "Crime Intelligence" (ligado por padrão, canto inferior esquerdo, 324 px) cobre parte da tela.
**A extensão não sabe onde está nenhum imóvel.** Nenhum código lê a posição de anúncios; a relação imóvel–estação é feita pelos olhos da pessoa.

## 6. Principais dificuldades (respostas às perguntas do prompt)
| Pergunta | Resposta verificada |
|---|---|
| Principal tarefa do usuário | Decidir se um imóvel tem bom acesso ferroviário para o seu deslocamento. |
| Quando a extensão entrega mais valor | Ao comparar vários anúncios na fase de triagem; hoje entrega só contexto de mapa. |
| Identifica rápido imóveis próximos de estações? | Não. Só visualmente, e o mapa fica poluído com 193 pontos + 14 linhas. |
| O mapa mostra quais estações atendem cada imóvel? | Não. |
| Diferença entre portais | Grande (tabela abaixo). |
| Falta para virar ferramenta de descoberta | Posição do anúncio, estação mais próxima, distância, faixas de proximidade, comparação. |
| Funcionalidades que não ajudam o posicionamento | Camadas de crime (heatmap, regiões) e o painel de crime aberto por padrão competem pela atenção. |

### Dados de localização de anúncios por portal (inspeção de 2026-12-08)
| Portal | Fonte real | Campos | Aproximado sinalizado? | Observações |
|---|---|---|---|---|
| VivaReal | JSON da página (fluxo RSC embutido em `<script>`), sem XHR de listagem | `listings[].id`, `href`, `title`, `prices`, `address.coordinates{latitude,longitude}`, `address.isApproximateLocation` | **Sim** | 43 coordenadas na 1ª página, 30 distintas (a mesma coordenada se repete, p. ex. anúncios do mesmo prédio; a contagem de anúncios será confirmada na implementação). Páginas seguintes e mudança de filtro **não verificadas**. |
| ZAP Imóveis | Mesma estrutura do VivaReal (mesmo grupo) | idem | **Sim** (38 exatos, 5 aproximados na página testada) | Coordenadas com 3 casas decimais aparecem nos aproximados. |
| QuintoAndar | Lista (`__NEXT_DATA__`) só traz rua e bairro, **sem coordenada**. A API `house-listing-search/v2/search/coordinates` (GET, mesma página) devolve até 10.000 `{id, location{lat,lon}}` para a área visível | `id` (igual ao `/imovel/<id>` da URL), `location` | **Não** | A coordenada pode não ser o endereço exato (o portal esconde o número); precisão **não informada**. Só chega com o mapa aberto. |
| Loft | `__NEXT_DATA__` e API `landscape/listing/v4/search` | `listing.id`, `listing.address.lat/lng` (texto), link `/imovel/<slug>/<id>`; também `subwayShortestDistance` (m) | **Não** | Coordenadas parecem do prédio (`complexName`). `subwayShortestDistance` é um número do portal, sem método declarado: **não será usado** como fato. |
| Imovelweb | Cartões da lista só têm `data-id`; **nenhuma coordenada** encontrada em HTML, scripts ou XHRs da lista | `data-id` | — | A visão de mapa (com preços nos pinos) **não pôde ser inspecionada**: o Cloudflare devolveu desafio ("Just a moment...") à sessão headless. Não contornei. Não há localização individual comprovada. |

## 7. Oportunidades
- Quatro dos cinco portais já entregam coordenada por anúncio ao navegador; a extensão pode ler **o que o portal já baixou**, sem fonte externa nem backend.
- Dados de estação/linha já existem (193 entradas, 14 linhas, geometrias) e bastam para distância em linha reta.
- O campo `isApproximateLocation` permite tratar localização aproximada com honestidade.

## 8. Funcionalidades prioritárias
1. Estações mais próximas de cada anúncio (3, com linha, tipo e distância em linha reta).
2. Faixas de proximidade (até 500 m, 500–800, 800–1.200, acima de 1.200).
3. Lista de anúncios da busca ordenada pela proximidade, com filtro por faixa.
4. Comparação de dois imóveis.
5. Estados honestos: localização aproximada, sem localização individual, sem dados.

## 9. Funcionalidades secundárias
- Crime Intelligence (preservado, recolhido por padrão, sem novos indicadores).
- Detalhe da estação (linhas, anúncios próximos).
- Círculo de 800 m por estação (já existe).

## 10. Não desenvolver agora
Tempo de caminhada ou de viagem (não há fonte de rota); score de "bom/mau" local; backend, conta de usuário, favoritos; novas fontes de dados; novos indicadores de crime; ônibus; suporte a outros portais; suporte a outras cidades; telemetria de uso (exigiria política de privacidade e destino de dados).

## 11. Métricas de sucesso (planejadas; hoje **nada é medido**)
- % de anúncios da busca com localização identificável, por portal (calculável localmente).
- % desses com estação a até 800 m.
- Interações: abrir detalhe, usar filtro de faixa, comparar.
- Retorno de usuários e uso por portal exigem telemetria, que não existe e **não será criada** sem decisão de privacidade; até lá, só contagens locais mostradas no painel.

## 12. Recomendações estratégicas
1. Construir sobre dados que o portal já entrega (leitura passiva); não adicionar fontes.
2. Tratar cada portal com seu adaptador; reportar honestamente quando não houver localização individual (Imovelweb).
3. Nunca usar o centro do mapa como posição de imóvel; nunca converter distância em tempo.
4. Manter Crime Intelligence funcional mas recolhido; sem novo investimento nesta fase.
5. Validar com usuários reais antes de afirmar que a experiência ajuda; este documento descreve hipóteses.
