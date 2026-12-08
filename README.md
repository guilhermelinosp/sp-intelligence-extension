# SP Intelligence Extension

Extensão de navegador (Firefox, Manifest V3) para inteligência imobiliária em São Paulo. Enriquece o mapa dos portais **VivaReal, ZAP Imóveis, QuintoAndar, Imovelweb e Loft** (todos Google Maps) com:

- **Transporte**: linhas de metrô, trem (CPTM) e monotrilho desenhadas, e 193 estações (clique na estação para o raio de 800 m). Traçado: GeoSampa (Prefeitura de SP); estações: OpenStreetMap.
- **Demarcação de regiões**: contorno e nome de municípios (IBGE) e distritos de São Paulo (GeoSampa).
- **Crime Intelligence**: heatmap e regiões coloridas com registros de boletins de ocorrência da SSP-SP (2026), filtros por categoria e período, indicadores, fonte e metodologia. Detalhes em [`crime-intelligence/README.md`](crime-intelligence/README.md).

## Instalar (Firefox)

1. Abra `about:debugging#/runtime/this-firefox`.
2. "Carregar extensão temporária..." e escolha `manifest.json`.
3. Abra um dos portais. Painel no canto inferior esquerdo; o botão "Linhas e estações" liga/desliga o transporte.

A extensão não é assinada, então a instalação temporária some ao fechar o Firefox.

## Estrutura

| Caminho | O que é |
|---|---|
| `manifest.json`, `content.js` | extensão e localizador do mapa (reutilizado pelos módulos) |
| `stations.js`, `lines.js` | dados de transporte (gerados por `tools/`) |
| `crime-intelligence/` | módulo de criminalidade, dados e testes |
| `tools/` | geração dos dados de transporte (`build*.mjs`) e pipeline de criminalidade (`tools/crime/`) |

## Testes

`node --test crime-intelligence/tests/` (34 testes: domínio, classificação, geometria, leitor XLSX, integridade dos dados, demarcação).

## Limitações

A renderização nos portais foi validada por injeção em navegador headless para o transporte; a camada Crime Intelligence e a demarcação ainda precisam de validação visual em navegador. Dados de crime: apenas 2026, Grande São Paulo. Ver `crime-intelligence/README.md`.

Os dados são públicos (SSP-SP, IBGE, GeoSampa, OpenStreetMap); cite as fontes ao reutilizar.
