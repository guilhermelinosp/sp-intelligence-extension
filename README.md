# SP Intelligence Extension

Extensão de navegador (Firefox, Manifest V3) para inteligência imobiliária em São Paulo. Enriquece o mapa dos portais **VivaReal, ZAP Imóveis, QuintoAndar, Imovelweb e Loft** (todos Google Maps) com:

- **Imóveis e estações** (produto principal, **só camadas no mapa, sem painel**): um ponto por anúncio cuja localização o portal informa, colorido pela faixa de distância até a estação mais próxima (até 500 m, 500 a 800 m, 800 a 1.200 m, acima disso); o tooltip do ponto diz estação, linhas e distância **em linha reta**; sem clique, sem ligações e sem rótulos. Localização aproximada fica fora das faixas; nunca há tempo de caminhada; o centro do mapa nunca é tratado como imóvel. Imovelweb não informa localização por anúncio. Ver [`docs/PRODUCT_DISCOVERY.md`](docs/PRODUCT_DISCOVERY.md), [`docs/PRODUCT_EXPERIENCE.md`](docs/PRODUCT_EXPERIENCE.md) e [`docs/PRODUCT_VALIDATION.md`](docs/PRODUCT_VALIDATION.md).
- **Transporte**: linhas de metrô, trem (CPTM) e monotrilho desenhadas, e 193 estações (clique na estação para o raio de 800 m). Traçado: GeoSampa (Prefeitura de SP); estações: OpenStreetMap.
- **Crime Intelligence**: (secundário) índice por célula de ≈ 110 m (registros ÷ média, em cores translúcidas) com boletins de ocorrência da SSP-SP (2026), fixo e só no mapa: todas as categorias, últimos 90 dias, sempre ligado, sem painel, legenda nem clique. Fonte, metodologia e limitações estão em `crime-intelligence/README.md`. Não há demarcação de bairros: o Google Maps já mostra. Detalhes em [`crime-intelligence/README.md`](crime-intelligence/README.md).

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
| `tools/` | geração dos dados de transporte (`build*.mjs`) e pipeline de criminalidade (`tools/crime/`) |
| `docs/`, `AGENTS.md` | auditoria, decisões, histórico por versão e guia para agentes |

## Testes

`node --test crime-intelligence/tests/` (domínio, classificação, geometria, leitor XLSX, validação de datas, cobertura geográfica, consistência dos dados, ciclo de vida da camada, descoberta do mapa). A contagem atual está em `AGENTS.md`.

## Limitações

A renderização foi validada à mão em navegador headless nos cinco portais (ver `docs/CHANGELOG.md`); não há teste automatizado de renderização real. As células são uma grade regular de ≈ 110 m, não os quarteirões cadastrais. Dados de crime: apenas 2026, Grande São Paulo. Ver `crime-intelligence/README.md`.

Os dados são públicos (SSP-SP, IBGE, GeoSampa, OpenStreetMap); cite as fontes ao reutilizar.
