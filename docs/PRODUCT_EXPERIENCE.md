# Trilhos SP — Experiência de produto (desenho conceitual)


> **Atualização (1.7.1, 2026-12-09):** a camada de imóveis (pontos azuis e cinzas, coletor e cálculo de proximidade) foi **removida a pedido do usuário**: os próprios sites já marcam os imóveis no mapa. Este documento descreve uma direção de produto (imóvel → estação → distância) que **não está mais implementada**; o código está no git em `219f3c5` (`imoveis/`).

> **Atualização de 2026-12-08 (1.7.0):** por pedido do usuário, a extensão **não mostra painéis, listas nem HTML**; sua única função é adicionar camadas ao mapa. As partes deste documento que descrevem painel, lista, chips de filtro, comparação de dois anúncios e detalhe de estação **foram abandonadas**; o que existe é: ponto por anúncio colorido pela faixa, tooltip, e ligações com rótulo de distância às 3 estações ao clicar no ponto. Filtro por faixa e comparação não existem.

Depende de `PRODUCT_DISCOVERY.md`. Foco: imóvel → estação → linha → distância → comparação. Distância é **sempre em linha reta** entre duas coordenadas; nunca há tempo de caminhada.

## 1. Jornada do usuário
1. Busca no portal como sempre. 2. O painel **Imóveis e estações** (canto esquerdo) lista os anúncios cuja localização o portal entregou, do mais perto ao mais longe de uma estação. 3. Escolhe uma faixa de distância. 4. Clica num anúncio: o mapa mostra o imóvel e liga às 3 estações mais próximas; o painel detalha estação, linha e distância. 5. Marca dois anúncios e compara.

## 2. Fluxos principais
- **Descobrir:** abrir o painel → ver "N anúncios com localização" → filtrar "até 800 m".
- **Avaliar:** clicar num anúncio → 3 estações (nome, tipo, linhas, distância) + ligações no mapa.
- **Comparar:** "Comparar" em dois anúncios → tabela lado a lado.
- **Consultar estação:** clicar numa estação no mapa → nome, tipo, linhas, quantos anúncios da busca estão a até 800 m e (se há imóvel escolhido) a distância dele.
- **Navegar sem escolher:** o mapa continua como o portal; nada é atribuído ao centro do mapa.

## 3. Estrutura das informações (painel)
Cabeçalho (título, recolher) → resumo ("12 de 38 anúncios a até 800 m", "5 com localização aproximada", "3 sem localização") → faixas (chips) → lista (ordenada pela distância) → detalhe do anúncio escolhido → comparação. Crime Intelligence fica em painel próprio, **recolhido por padrão**.

## 4. Comportamento dos componentes
- **Faixas:** até 500 m · 500–800 m · 800–1.200 m · acima de 1.200 m (constantes em um só lugar). Rótulo explícito: "distância em linha reta". 800 m é a referência inicial, não promessa de tempo.
- **Linha da lista:** título ou código do anúncio, preço (se o portal informou), "Estação X · Linha 5-Lilás · 420 m". Clique seleciona e centraliza.
- **Detalhe:** até 3 estações distintas, cada uma com tipo (Metrô/Trem/Monotrilho), linhas e distância. Uma estação com várias linhas aparece uma vez.
- **Mapa:** pontos de anúncio coloridos pela faixa; anúncio escolhido com ligações às 3 estações. Sem círculos extras além do de 800 m já existente.
- **Comparação:** até 2 anúncios; mesma tabela do prompt (estação mais próxima, linha, distância, outras estações). Campo sem dado mostra "—" e nunca é preenchido.

## 5. Estados vazios
- Nenhum anúncio lido ainda: "Aguardando os anúncios do portal…".
- Filtro sem resultado: "Nenhum anúncio nesta faixa. Veja 'Todos'."

## 6. Estados de localização aproximada
O portal marca (`isApproximateLocation`) ou o tipo de endereço é só bairro/rua. Esses anúncios **não entram nas faixas nem no filtro**; ficam em grupo "Localização aproximada" com a nota "o portal não informa o endereço exato; a distância seria enganosa". Quando o portal **não informa** a precisão (QuintoAndar, Loft), o anúncio entra nas faixas com a nota "precisão da localização não informada pelo portal".

## 7. Estados sem dados
- **Portal sem localização individual (Imovelweb):** "Este portal não informa a localização de cada anúncio. Mostramos apenas linhas e estações." Sem lista, sem faixas, sem comparação. Nunca usa o centro do mapa.
- **Anúncio longe de qualquer estação:** as 3 mais próximas aparecem mesmo assim, com a faixa "acima de 1.200 m"; não há texto de "sem estação" (não é o produto que julga a localização).
- **Fonte por área (QuintoAndar):** o portal entrega os anúncios da área do mapa (até 10.000); o painel mostra só os do mapa visível e diz isso.

## 8. Proposta de comparação
| Informação | Imóvel A | Imóvel B |
|---|---|---|
| Estação mais próxima | nome | nome |
| Linha | rótulos | rótulos |
| Distância (linha reta) | m | m |
| Outras estações próximas | até 2 | até 2 |
Só entram anúncios com localização individual comprovada e não aproximada (ou com precisão não informada, com a nota). Sem totais, sem "melhor".

## 9. Critérios de usabilidade
Entender sem explicação: título do painel diz o que é; texto "distância em linha reta" visível; no máximo 4 chips e 1 lista; nenhum jargão (GIS, geocodificação). Não esconder o mapa do portal; painel recolhível. Hipóteses de usabilidade **não validadas com usuários reais** (ver `PRODUCT_VALIDATION.md`).

## 10. Critérios de aceitação
1. Para anúncio com coordenada, aparecem até 3 estações com linha, tipo e distância.
2. A distância exibida corresponde à coordenada usada (teste com cálculo independente).
3. Imóvel, localização aproximada e centro do mapa são tratados de modo distinto; centro do mapa nunca vira imóvel.
4. Nenhum tempo de caminhada aparece em lugar algum.
5. Funciona (ou informa a limitação) nos cinco portais.
6. Crime Intelligence continua funcionando e não aparece expandido por padrão.
7. Linhas/estações existentes continuam funcionando.
