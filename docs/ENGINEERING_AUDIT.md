# Auditoria de engenharia — Trilhos SP (1.6.5)

Ver também: `AGENTS.md` (guia), `docs/CHANGELOG.md` (etapas), `docs/DECISIONS.md` (decisões).
Base: commit `9eb732e` (1.6.4) + working tree da 1.6.5 (não commitado). Cada afirmação abaixo foi conferida no código ou medida; o que não foi feito está em "Pendências".

## Achados e estado
| Id | Sev. | Onde | Causa raiz (evidência) | Estado |
|---|---|---|---|---|
| F1 | P1 | `content.js` ciclo | `if (mapaVivo && botão) return`: com o mapa antigo ainda conectado, nunca procurava outro; mapa trocado no mesmo elemento DOM não era detectado | **Corrigido**: a cada ciclo consulta as instâncias capturadas (barato); maior área vence, empate pela mais recente. Testes `transporte.test.js` 4, 6 |
| F2 | P1 | `content.js` `montar` | `montando` global descartava montagem de instância nova; `montar` lia `map` global (podia mudar durante o `await`) | **Corrigido**: instância com geração e flag `morto`; `descartar` limpa marcadores, linhas, círculo, listener. Testes 4, 5, 7, 10 |
| F3 | P1 | `content.js` `importLibrary` | rejeição não tratada impedia desenhar as estações | **Corrigido**: cai para marcadores legados; `.catch` na montagem. Teste 8 |
| F4 | P1 | `quadras.js` `consultar` | só testava o retângulo da grade; mar e outros municípios respondiam "sem registro" | **Corrigido**: máscara de cobertura + três estados. `cobertura.test.mjs`; validado por clique real no VivaReal |
| F5 | P1 | `merge.mjs` | `ocorrenciasPosterioresAoFim` somava o mesmo registro em município, distrito e grade (hoje 0: latente) | **Corrigido** |
| F6 | P1 | `build-part.mjs` (comentário) | dizia que `NUM_BO` "nunca é lido"; é lido para a chave de dedup | **Corrigido** o texto e as docs; comportamento inalterado |
| F7 | P1 | `dados.test.mjs` | a partição das linhas lidas não incluía `data_invalida` (quebraria com dado ruim) | **Corrigido** |
| F8 | P2 | interface/docs | "quarteirão" para uma grade regular | **Corrigido** (D13) |
| F9 | P2 | READMEs | demarcação removida ainda descrita; contagens de testes 34/38/64 | **Corrigido**; contagem só em `AGENTS.md` |
| F10 | P2 | dados | células com centenas de registros. Investigado: a maior (-23,5345; -46,6355, junto à Estação da Luz; inspeção visual no mapa) tem 1035 em 10 meses, 936 de "furto - outros", crescente e estável; as 12 maiores são quase só furto e ficam em polos (Luz, Barra Funda, Pinheiros etc., por coordenada, sem inspeção individual). Medição sobre `grade.json` (todas as categorias): de 163 células com ≥100 registros, 13 têm um único mês ≥50 registros e ≥5× a mediana mensal; a mais extrema (-23,5675/-46,6485, região da Av. Paulista) tem 247 em 10/2026 e ≤4 nos meses anteriores. Padrão de evento pontual ou lote de coordenadas; a causa não foi verificada contra os boletins. Como o último mês entra nas janelas de 30/90 dias, esses picos distorcem o índice local nessas janelas | **Documentado**: provavelmente real em terminais; picos irregulares possivelmente lotes; nada filtrado |
| F11 | P2 | pipeline | dedup só dentro de cada aba | **Documentado** |
| F12 | P3 | `tools/q.txt`, `q2.txt` | consultas Overpass sem referência em código; mantidas como procedência das estações | Mantidas |

Já corrigidos na rodada anterior (1.6.0): corrida de inicialização em `layer.js`; datas do Excel (`Int16Array(60000)`); leitor XLSX.

## Cobertura geográfica (Fase 3)
Máscara calculada em `tools/crime/cobertura.mjs` (varredura por linha em 3 cortes por célula, união por município, buracos por par-ímpar), 823 linhas, ~12 KB. Fronteira inclusiva (precisão ~1 célula). Consistência medida: 20 de 88.406 células com registro (21 registros) ficam fora da máscara, por serem coordenadas na borda ou fora dos polígonos simplificados (tolerância 0,0004°); o painel trata célula com registro como coberta.

## Contexto MAIN (Fase 5)
Decisão: manter. Motivos (análise, **não prototipado**): o `OverlayView` do heatmap/células é uma subclasse de classe da página, o que exige código no mundo da página; um content script isolado só alcançaria o mapa por `wrappedJSObject`/`exportFunction`, e os dados chegariam por mensagens, ou seja, a ponte que falhava em silêncio na 1.5.0. Exposição atual: `window.__TRILHOS__`, `window.__CRIME_BASE__`, `window.TrilhosCrime` (inclui `camada.destruir`): a página hospedeira (ou outro script dela) pode ler, alterar os dados ou desligar a camada. Impacto: integridade e disponibilidade da própria extensão; os dados são públicos e não há permissões nem credenciais. Mitigação possível e não aplicada: congelar objetos (a página ainda poderia substituir as propriedades de `window`). Código próprio sem `innerHTML`, `eval`, `new Function`, `postMessage`, `document.write` (grep) e sem `permissions` no manifest.

## Adendo 1.7.0 — coletor de anúncios
`imoveis/coletor.js` envolve `window.fetch` e `XMLHttpRequest.prototype.open` (em `document_start`, MAIN) para ler cópias das respostas do próprio portal; repassa a chamada original sem alterar o resultado, só lê URLs de uma lista (`search/coordinates`, `listing/v*/search`, `_rsc=`, `glue-api`) e guarda tudo só em memória da aba. Risco: a página pode detectar ou substituir `fetch`; a leitura falha em silêncio (o painel mostra "Aguardando…"). Nenhuma requisição própria, nenhuma permissão nova. A superfície exposta na página cresce: `window.__TRILHOS_IMOVEIS__` e `window.TrilhosImoveis`.

## Medições (Fase 6) — Node 26, `crime-intelligence/data/base.js`
| Item | Valor |
|---|---|
| Tamanho | 3.373.125 bytes (0,66 MB gzip, só referência: o arquivo é local, sem transferência) |
| Leitura a frio (vm) | máx. ~36 ms (1ª execução); medianas das seguintes ~1 ms (cache do V8, não representa a 1ª página) |
| `JSON.parse` por parte | grade 5,3 ms; distritos 0,5 ms; municípios 0,2 ms |
| Heap após carregar | ~15 MB |
| `agregarGrade` (todas as categorias) | 3 meses 4,4 ms; 10 meses 8,7 ms |
| `agruparGrade` 5× (1ª vez do heatmap) | ~25 ms |
| Células com registro (3 meses) | 45.499 |
Limites: esta tabela é de Node; as medições no Firefox estão na seção seguinte.
Decisão: **manter o script estático**. Carregar sob demanda exigiria ponte entre mundos ou `web_accessible_resources` + URL de extensão acessível à página (expõe o id da extensão e reintroduz o risco da 1.5.0) para economizar ~36 ms e ~15 MB. Sem backend, CDN, dependências ou bundler. Reavaliar se o arquivo ultrapassar ~10 MB ou se houver queixa de lentidão medida no Firefox.

## Medições no Firefox (headless, VivaReal, extensão 1.6.6, marcas `performance.mark`)
| Item | Valor |
|---|---|
| Execução de `base.js` (marca `trilhos:crime-inicio` → `trilhos:crime-dados`) | ~5 ms |
| Painel disponível | ~2,7 s após o início da navegação, dos quais ~1,5 s eram espera do primeiro ciclo de descoberta (corrigido na 1.6.6 com ciclos antecipados em 0/300/700/1100 ms) |
| Painel → primeiro desenho | ~31 ms |
| Trocar período (agregação + canvas) | 20–70 ms |
| `setZoom`+`setCenter` até 2 quadros | 15–70 ms |
Só uma execução por item, rede e CPU do ambiente de teste; ordem de grandeza, não benchmark estatístico. O custo de ~36 ms do Node era de leitura a frio e não se repete no Firefox: a decisão de manter o `base.js` estático se reforça.

## Dados e privacidade (Fase 7)
- Lidos em memória: `NUM_BO`, `ANO_BO`, `NOME_DELEGACIA` (só dedup), `DATA_OCORRENCIA_BO`, `LATITUDE`, `LONGITUDE`, `RUBRICA`, `NATUREZA_APURADA`, `MES/ANO_ESTATISTICA`, `CD_IBGE`. Não lidos: logradouro e número.
- Persistido em `part-*.json` (local, git-ignorado) e entregue à extensão: só contagens. Teste verifica chaves e ausência de identificadores.
- Identidades verificadas nos dados reais (testes): linhas lidas = soma dos destinos; soma municipal + posteriores = aceitas; aceitos espaciais = coordenada inválida + válida; válidas = fora da grade + na grade; soma da grade por categoria = "na grade"; distritos ≤ município de SP; descartados (sem distrito 216, fora da grade 835, coordenada inválida 68.457) contabilizados.
- Ausência x zero: a grade só guarda células com registro; fora da cobertura é "sem informação"; categorias sem coordenada não têm série espacial.

## Validação em navegador (Fase 8)
Manual, via browser MCP em Firefox headless, extensão 1.6.5, 2026-12-08: VivaReal, ZAP (após "Abrir mapa"), QuintoAndar, Imovelweb e Loft: mapa encontrado (`fonte() === 'react'` em todos), painel criado, sem aviso de erro, botão de transporte presente. VivaReal, ZAP, QuintoAndar, Imovelweb e Loft inspecionados em captura de tela na 1.6.6 (painel, células/heatmap, linhas e estações visíveis; a Loft mostra células coloridas, QuintoAndar e Imovelweb têm células pequenas por causa do zoom). Cliques reais no VivaReal: centro de SP → "7 registros… 4,42× a média"; mar e interior fora da RMSP → "Fora da área coberta". Não validados: troca de instância em portal real e zoom/pan com gestos do usuário (só `setZoom`/`setCenter` programáticos). Não há teste de renderização automatizado (D17).

## Riscos e pendências
1. Quebra por atualização dos portais (descoberta do mapa): testes cobrem a lógica com simulação, não os portais reais.
2. Medições no Firefox são de uma execução em headless; não há medição em janela real nem em máquina lenta.
3. Troca de instância e dois mapas simultâneos testados só com simulação.
3b. Em Imovelweb o zoom inicial é regional e as células de 110 m ficam quase invisíveis; só o painel e as linhas aparecem até aproximar (comportamento esperado, não corrigido).
4. Células com centenas de registros: investigar a origem das coordenadas antes de filtrar.
5. Estrutura `src/` e TypeScript: não migrar (D9); reavaliar acima de ~5 mil linhas ou se houver build.
