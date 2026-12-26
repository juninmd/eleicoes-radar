# Dados: pipeline, download, cruzamento e fontes

Parte do runbook do Radar. Regras que valem sempre: [AGENTS.md](../../AGENTS.md).

## Ordem do pipeline (bun)

```sh
bun run radar:fetch       # Câmara (CSV/JSON abertos), idempotente
# TSE: ver "Download do TSE" abaixo (manual/curl)
bun run radar:polls       # pesquisas (Wikipédia)
bun run radar:hist 2014   # (uma vez; 2014, 2018 e 2022, ~3 min cada, stream de 3-4 GB de votos) -> data/hist/<ano>.json
bun run radar:model       # modelo de deputados (2018 e 2022, com a eleição anterior de cada uma)
bun run radar:mc-backtest # (análise) logística vs Monte Carlo, deixando uma eleição de fora
bun run radar:presidencial # (uma vez; 1989-2022, ~30 s) -> web/data/historico/presidente.json (aba Histórico). Baixar votacao_candidato_munzona_<ano>.zip (1994-2022) e votacao_candidato_uf_1989.zip; 1998 só tem _BRASIL, sem _BR
bun run radar:mun-hist 2022 # (uma vez por ano: 2002, 2006, 2010, 2014, 2018, 2022 e 2026; ~1 a 3,5 min cada) -> data/hist/mun-<ano>.json
bun run radar:mun-backtest # ajusta o modelo do 2º turno por município (segundos turnos 2002-2022) e grava data/municipal-modelo.json
bun run radar:municipal   # web/data/municipal/ (1º turno de 2026 por município das disputas que foram a 2º turno)
bun run radar:profiles    # Câmara/Senado/Wikidata/Wikipédia por candidato (cache em data/extra, data/wikidata)
bun run radar:suppliers   # CNPJ dos fornecedores na Receita (cache data/receita/cnpj.jsonl, retomável)
bun run radar:build       # gera web/data/ (4 a 9 min)
bun run radar:camara      # aba Câmara: web/data/camara/{painel,partidos,fotos}.json (~3 min, independe do build)
bun run radar:panorama    # web/data/panorama.json (agregados por partido/cargo; sempre depois do build)
bun test src/radar web
bun run radar:serve       # http://127.0.0.1:4173  (/health)
```

Para outra eleição: trocar o ano nos nomes de arquivo (`*_2026*` em `tse-cand.ts`, `candidates.ts`, `enrich/*.ts`, `model/train.ts` treina nas duas eleições mais recentes, `TRAIN_YEARS`, e grava `anterior` no modelo: é o ano de `data/hist/` que `expectativa.ts` junta aos candidatos), `codLegislatura`/`YEARS` em `mandate.ts` e `camara/ceap.ts`, vagas de Senador na cola (`seats` em `BALLOTS`, `web/app.ts`: 2 em 2026/2034, 1 em 2030), data do pleito em `web/dossier.ts` (`ELEICAO`) e `agenda.json` (votações escolhidas por tema; direção conferida com a orientação das bancadas).

## Download do TSE

Base: `https://cdn.tse.jus.br/estatistica/sead/odsele/<pasta>/<arquivo>.zip`. Os zips têm um CSV por UF **e** um `*_BRASIL.csv` (união; ler só o BRASIL, senão duplica). Encoding latin1, separador `;`.

| Dado | pasta/arquivo | Usado em |
|---|---|---|
| Cadastro | `consulta_cand/consulta_cand_<ano>.zip` | `tse-cand.ts` (nome, urna, nascimento, ocupação, instrução, estado civil, coligação, CPF só como chave) |
| Contas (receitas/despesas) | `prestacao_contas/prestacao_de_contas_eleitorais_candidatos_<ano>.zip` | `tse.ts`, `suppliers/collect.ts` |
| Vagas | `consulta_vagas/consulta_vagas_<ano>.zip` | expectativa (Senado, deputados) |
| Bens | `bem_candidato/bem_candidato_<ano>.zip` | `enrich/bens.ts` |
| Boletim de Urna | `https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes<ano>/buweb/bweb_<turno>t_<UF>_<data>.zip` (via CKAN `resultados-<ano>-boletim-de-urna`) | `src/radar/bu/collect.ts` (agrega por município; só Presidente/Governador/Senador) |
| Fundamentos de indeferimento | `motivo_cassacao/motivo_cassacao_<ano>.zip` | `enrich/cassacao.ts` |
| Coligações | `consulta_coligacao/consulta_coligacao_<ano>.zip` | (baixado; coligação por candidato vem do cadastro) |
| Fotos | `foto_cand/foto_cand<ano>_<UF>_div.zip` (+ `BR`) | `profiles/tse-photos.ts` |
| Propostas de governo (PDF) | `proposta_governo/proposta_governo_<ano>_<UF>.zip` (+ `BR` = Presidente) | `enrich/propostas.ts` |

- Propostas: 28 zips, ~314 MB, ~220 PDFs `<UF>/<ano><UF><SQ>_<versão>.pdf` (+ `leiame.pdf`, ignorado). Salvar como `data/tse/proposta_governo_2026_<UF>.zip` (a URL tem o mesmo nome). O `build` copia o PDF original, sem alterar, para `web/data/propostas/<SQ>.pdf` (maior versão) e o dossiê oferece o download (`download` no link: o CSP `default-src 'none'` atrapalha o visualizador de PDF). Só o tamanho entra no JSON. 5 SQ não estão no cadastro. O `proposta_governo_2026.zip` sem UF dá 404; o certo tem o sufixo da UF. Descoberta pela API CKAN `dadosabertos.tse.jus.br/api/3/action/package_search?q=...`, que lista as URLs reais.
- Salvar em `data/tse/`. O WAF do TSE devolveu 403 ao `fetch` do Bun, mas **`curl -s -A "Mozilla/5.0" -o arq.zip <url>`** funcionou (2026-09-29). Se falhar, baixar no navegador (`Start-Process <url>`).
- `consulta_cand_complementar` deu **404** em 2026; a API `divulgacandcontas.tse.jus.br` dá 403. Reavaliar a cada eleição (**`curl -I` mente: devolve 200 com 0 bytes**; testar com GET e `unzip -tq`).
- **Redes sociais do candidato:** `consulta_cand/rede_social_candidato_2026.zip` (404 no início da campanha; **existia em 2026-10-18**, 3 MB, ~63 mil linhas, `SQ_CANDIDATO;NR_ORDEM_REDE_SOCIAL;DS_URL`, arquivo `_BRASIL.csv`). A URL vem como o candidato digitou (maiúscula, sem esquema, site solto, WhatsApp). `enrich/redes.ts#canalDe` só aceita host de rede conhecido, força https, tira parâmetros de rastreio e descarta WhatsApp (telefone, convite de grupo) e site arbitrário; máx. 10 por candidatura. Sai em `canais` (`{r, u}`) no JSON da UF, junto com os links da Câmara.
- **Redes e dinheiro/voto (aba Redes):** o gasto em redes vem da despesa com `CD_ORIGEM_DESPESA = 20420000` ("Despesa com Impulsionamento de Conteúdos", R$ 376 mi de ~R$ 4,3 bi contratados em 2026-10-18; `tse.ts#impulsionamento`, `fin.impuls` por candidatura, `impuls`/`comImpuls` no panorama). O cruzamento com voto é feito **no navegador** (`pan-redes-voto.ts`): lê o arquivo do TSE do recorte aberto (`loadResultado`) e junta por `SQ_CANDIDATO` = `sqcand`. Só deputados com ≥100 casados viram tabela (mediana de votos por faixa de plataformas e, dentro de cada tercil de gasto total, com/sem impulsionamento; célula <20 não mostra mediana); majoritário vira lista na ordem do resultado. É associação, nunca causa: o texto diz isso e o tercil de gasto só reduz parte do viés (mandato e partido grande seguem confundindo). Sem série histórica de canais (o zip só existe para 2026), então não dá para medir efeito entre eleições.
- **Seguidores:** não existe fonte sem chave e oficial para Instagram, TikTok, Facebook ou X (raspagem viola termos e quebra); YouTube exige chave de API. Só o Wikidata (`P8687`, contagem **datada**) para Presidente, Governador e Senador: a plataforma vem só do qualificador com o id da conta (`P2397` YouTube, `P6552` X, `P12546` Instagram, `P11705` Facebook) e vale a contagem mais recente por plataforma (`wikidata.ts#seguidoresDe`). A tela mostra mês/ano e avisa que pode estar defasada; seguidor não entra na nota.
- Verificar cada zip com `unzip -tq` e `unzip -l` antes de usar.

## Chaves de cruzamento e armadilhas

- **CPF mascarado:** contas 2026 trazem `NR_CPF_CANDIDATO = "-4"`; o cadastro tem CPF real. Cruzar Câmara ↔ TSE por CPF do cadastro ↔ `cpf` da CEAP (538 deputados vs 339 só por nome); reserva: nome civil normalizado + UF.
- **Entre eleições (patrimônio):** o cadastro de 2022 tem CPF mascarado na maioria. Chave de pessoa = CPF se visível, senão `nome civil + data de nascimento` (`enrich/bens.ts#personKey`). 4.194 de 13.913 vincularam. O arquivo de cadastro também traz eleições suplementares do ano seguinte: filtrar `ANO_ELEICAO`.
- `SQ_CANDIDATO` é a chave em todos os arquivos do TSE do mesmo ano. **Muda a cada eleição.**
- `data/cnpj_candidatos_2026.txt` (largura fixa, versionado) **não tem CPF**: conferido em 2026-12-24, o campo de 11 dígitos traz o mesmo valor em todas as linhas e não passa no dígito verificador de CPF; o de 12 é uma data com sufixo. O que identifica a campanha é o CNPJ, que é público.
- `DS_SITUACAO_CANDIDATURA` vem `#NE` para todos (não usar); situação vem de `motivo_cassacao` (fundamento, **não é decisão final**, pode haver recurso).
- Despesas de campanha: `NR_CPF_CNPJ_FORNECEDOR` (CNPJ de 14 dígitos = PJ). Excluir "Encargos financeiros" (todo mundo paga banco) e linhas com `SQ_CANDIDATO_FORNECEDOR` preenchido (repasse entre campanhas). Município/UF do fornecedor no TSE quase sempre nulo: endereço vem da Receita.
- Valores no formato BR (`"1.234,50"`): usar `parseNumber` de `csv.ts`. CSV do TSE tem quebras de linha dentro de campos: só o parser de `csv.ts`.
- Zips grandes (contas 2022 = 367 MB): stream com `zip-csv.ts#forEachZipRow`, não `unzipSync`.
- Prestação parcial: o "retrato" do TSE é de `dataRetrato`; mostrar a data na interface.

## Câmara / Senado (sem chave)

- Câmara: arquivos abertos anuais (proposições, votações, votos, orientações, CEAP `Ano-<y>.csv.zip`) + `dadosabertos.camara.leg.br/api/v2`. Por deputado: `/deputados/{id}` (redes, escolaridade), `/orgaos?dataInicio=` (comissões), `/frentes`, `/discursos?itens=1` (total no header `x-total-count`), `/historico` (exercício e licenças).
- **Presença:** usar intervalos de exercício de `/historico`; janela primeiro..último voto pune licenciado. Líderes orientam e votam menos (limitação documentada).
- Senado: `legis.senado.leg.br/dadosabertos/senador/lista/atual.json`, `/senador/{cod}`, `/mandatos`, `/comissoes`. `/autorias` está **descontinuado** (2026-02) e `/profissao` retorna 503. Sempre `Accept: application/json`.
- Reeleição/estreia só verificável para mandatos federais; governador, presidente e deputado estadual ficam "não verificado".
- CEAP: `txtCNPJCPF` formatado ("085.324.290/0013-1"); só 14 dígitos vira fornecedor. `txtFornecedor` de pessoa física pode embutir CPF (mascarar).

## Wikidata / Wikipédia

- Só para Presidente, Governador, Senador (`WIKI_RACES`). `findPerson` exige nome que concorde e humano brasileiro; homônimo ambíguo = sem vínculo.
- Resumo: via sitelink `ptwiki` do QID já validado + REST `page/summary`; conferir `wikibase_item === qid`.
- Rajada gera **429**: `profiles/extra.ts` faz backoff; rodar de novo completa o cache (`data/extra/`). O passo inteiro leva ~10 a 40 min.

## Fornecedores e CNPJ (Receita)

- Fonte sem chave: `brasilapi.com.br/api/cnpj/v1/{cnpj}` e `minhareceita.org/{cnpj}` (mesmo esquema). Um espelho sozinho fica em ~2 req/s; **alternando os dois por worker chegou a ~27 req/s** (24 mil CNPJs em ~15 min). 404/400 = CNPJ não encontrado (cacheado); 429/5xx = tenta o outro espelho, não cacheia falha.
- Priorização: CNPJs no top 5 de fornecedores de cada candidatura, titulares primeiro. Cache JSONL `data/receita/cnpj.jsonl`, linha truncada é ignorada e refeita.
- Sinais "para conferir" (`suppliers/flags.ts`): dígito verificador inválido, CNPJ não localizado, situação ≠ ATIVA, aberta ≤180 dias antes do 1º pagamento (ou depois dele), capital social < 1/50 do recebido (total ≥ R$100 mil), endereço compartilhado por ≥4 fornecedores. Cerca de 20% dos fornecedores acendem algum: por isso o texto insiste que não é irregularidade.
- Data de criação = `data_inicio_atividade` (campo `abertura` no cache; presente em 100% dos 24.111 CNPJs achados). "Empresa nova" = aberta <365 dias antes do 1º pagamento (`flags.ts#ageAtFirstPayment`); a aba Rede lista as 25 novas que mais receberam (mín. R$ 50 mil, CNPJ válido). ~2.050 dos consultados abriram nos últimos 12 meses.
- Não puxamos quadro societário (QSA) de propósito: escopo e privacidade. Se for cruzar sócios com políticos, decidir isso antes e com revisão de SecOps.
- Alternativa offline se as APIs caírem: dump da Receita (`arquivos.receitafederal.gov.br`, dezenas de GB); não foi necessário.

## Checklist de nova eleição

1. `curl -I` em todas as URLs da tabela do TSE com o novo ano; anotar o que 404.
2. Atualizar anos (ver "Ordem do pipeline"), `agenda.json`, data do pleito.
3. Baixar zips, `unzip -tq`, rodar `fetch` → `polls` → `hist <ano anterior>` (e dos dois anteriores, para treinar) → `model` → `profiles` → `suppliers` → `build`.
4. `bun test src/radar web`; conferir `web/data/*.json`, `web/data/uf/*.json` e `web/data/uf/*-forn.json` (o teste de `suppliers/sidecar.test.ts` já faz isso quando `web/data/uf` existe) sem CPF formatado (`\d{3}\.\d{3}\.\d{3}-\d{2}`) **nem 11 dígitos soltos dentro de texto** (`(?<!\d)\d{11}(?!\d)` em string maior que 11; o `id` de candidatura/SQ também tem 11 dígitos e é esperado).
5. 2º turno: `radar:mun-hist` (ano novo) → `radar:mun-backtest` → `radar:municipal`; abrir a vista Cidades do Presidente e de um governador em 1280 e 390 px (contexto novo).
6. Abrir as visões Corrida e Noite no mapa (e "Ver simulação") em 1280 e 390 px com a apuração aberta; e a Previsão do Radar no Ao vivo (1º e 2º turno, escopo Brasil).
7. Screenshot de um dossiê de deputado, governador e um com "Situação do registro" (contexto novo do navegador).
