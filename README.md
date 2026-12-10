# SP Intelligence Extension

Extensão de navegador (Firefox, Manifest V3) que acrescenta camadas ao mapa dos portais imobiliários (só camadas: sem painéis, botões nem marcadores próprios dos imóveis, que ficam por conta de cada site). Funciona sobre o mapa dos portais **VivaReal, ZAP Imóveis, QuintoAndar, Imovelweb e Loft** (todos Google Maps) com:

- **Transporte**: linhas de metrô, trem (CPTM) e monotrilho desenhadas, e 195 estações (inclui a Linha 13-Jade) (clique na estação para o raio de 800 m). Traçado: GeoSampa (Prefeitura de SP); estações: OpenStreetMap.
- **Favelas e Comunidades Urbanas**: polígonos oficiais do IBGE (Censo 2022) dos 39 municípios da Grande SP, em roxo semitransparente, com tooltip nativo (nome e município) e sem painel. É delimitação territorial, não indicador de risco. Fonte, metodologia e limites em [`favelas/README.md`](favelas/README.md).
- **Crime Intelligence**: (secundário) densidade suavizada de registros por célula de ≈ 110 m (escala logarítmica entre a mediana e o máximo da região, em cores translúcidas) com boletins de ocorrência da SSP-SP (2026), fixo e só no mapa: todas as categorias, últimos 90 dias, sempre ligado, sem painel, legenda nem clique. Fonte, metodologia e limitações estão em `crime-intelligence/README.md`. Não há demarcação de bairros: o Google Maps já mostra. Detalhes em [`crime-intelligence/README.md`](crime-intelligence/README.md).

## Instalar (Firefox)

1. Abra `about:debugging#/runtime/this-firefox`.
2. "Carregar extensão temporária..." e escolha `manifest.json`.
3. Abra um dos portais. Painel no canto inferior esquerdo; o botão "Linhas e estações" liga/desliga o transporte.

A extensão não é assinada, então a instalação temporária some ao fechar o Firefox.

## Estrutura

| Caminho | O que é |
|---|---|
| `manifest.json`, `content.js` | extensão; transporte e descoberta do mapa (instância por mapa, reutilizada pelos módulos) |
| `stations.js`, `lines.js` | dados de transporte (gerados por `tools/`) |
| `crime-intelligence/` | módulo de criminalidade, dados e testes |
| `favelas/` | camada de Favelas e Comunidades Urbanas (IBGE): dados, camada e README |
| `tools/favelas/` | pipeline de ingestão e validação dos dados do IBGE |
| `tools/` | geração dos dados de transporte (`build*.mjs`) e pipeline de criminalidade (`tools/crime/`) |
| `docs/`, `AGENTS.md` | auditoria, decisões, histórico por versão e guia para agentes |

## Testes

`node --test crime-intelligence/tests/` (domínio, classificação, geometria, leitor XLSX, validação de datas, cobertura geográfica, consistência dos dados, ciclo de vida da camada, descoberta do mapa). A contagem atual está em `AGENTS.md`.

## Limitações

A renderização foi validada à mão em navegador headless nos cinco portais (ver `docs/CHANGELOG.md`); não há teste automatizado de renderização real. As células são uma grade regular de ≈ 110 m, não os quarteirões cadastrais. Dados de crime: apenas 2026, Grande São Paulo. Ver `crime-intelligence/README.md`.

Os dados são públicos (SSP-SP, IBGE, GeoSampa, OpenStreetMap); cite as fontes ao reutilizar.
