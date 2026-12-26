# AGENTS.md

Radar do Voto: painel técnico das candidaturas e da apuração de 2026, feito de dados abertos (TSE, Câmara, Senado,
Receita, Wikidata). Não recomenda voto; quem lê escolhe os pesos. A eleição de 2026 acabou (2º turno em 25/10): o
repositório é o arquivo dela e a base para refazer em 2028 e 2030.

Este arquivo tem só o que vale para toda tarefa. O detalhe de cada área está no [runbook](#runbook): leia a parte
que for mexer antes de editar.

## Invariantes (não quebrar)

- **Neutro:** sem fotos na nota, sem rótulo "fraude" ou "fantasma" em pessoa ou empresa. Sinal vira **"Para conferir"**, com o fato e o aviso de que não é irregularidade por si. Print, exemplo e texto não destacam uma candidatura.
- **Sem CPF no JSON público**, nem identidade de doador pessoa física. Fornecedor: só pessoa jurídica. `maskCpf` (`privacy.ts`) limpa CPF embutido em nome de fornecedor, inclusive o do MEI ("NOME" seguido de 11 dígitos soltos); há teste de regressão.
- **Presença e avisos:** código aleatório do navegador, sem IP guardado, sem nome, sem geo-IP.
- Indicador ausente vale 0,5 na nota. Se **nenhum** indicador escolhido tem dado, a nota é `null` ("–"), nunca um 50 inventado (`score.ts`).
- Patrimônio, fornecedores, registro e comissões **não entram na nota**; são contexto no dossiê.
- "Matematicamente eleito" é prova no pior caso, nunca projeção. O texto do TSE sempre vale mais.
- Link de rede social: só https de host conhecido (`safeLinks` em `profiles/extra.ts`).

## Comandos

```sh
bun install
bun run test          # testes de src/radar e web
bun run typecheck
bun run css           # depois de editar qualquer folha .css (um teste compara com web/app.css)
bun run radar:serve   # http://127.0.0.1:4173 (precisa de web/data)
```

`web/data/` não está no git: o pipeline o gera a partir dos arquivos do TSE, em ordem fixa ([dados.md](docs/runbook/dados.md)).
Sem ele, a tela abre com erro de carga; os testes não precisam dele.

## Onde fica cada coisa

| Caminho | O que é |
|---|---|
| `web/*.ts`, `web/index.html` | a página. TypeScript servido como `.js`, sem build; os `import` dizem `.js` |
| `web/*.css` | folhas escritas à mão. `web/app.css` é **gerado**: não edite |
| `src/radar/` | pipeline (coleta, cruzamento, nota, modelos) e `serve.ts` |
| `src/radar/aovivo/` | servidor da aba Ao vivo: presença, monitor do TSE, push |
| `src/*.ts`, `dashboard/` | primeira versão (ranking de deputados), fora da imagem publicada |
| `docs/forense/` | auditoria estatística dos boletins (Python) |

## Armadilhas que mordem sempre

- Nova origem externa no navegador exige ajustar a CSP em `serve.ts`.
- `import type` para o que só existe em tempo de tipo: o navegador recebe o módulo transpilado arquivo a arquivo.
- CSV do TSE é latin1, tem quebra de linha dentro de campo e número em formato brasileiro: só `parseCsv` e `parseNumber` (`csv.ts`).
- `SQ_CANDIDATO` tem 11 dígitos, muda a cada eleição e não é CPF.
- O WAF do TSE recusa o `fetch` do Bun e devolve 200 vazio a `curl -I`: use GET e confira com `unzip -tq`.

## CI

Os workflows chamam `juninmd/base-actions/...@main`, sempre pelo branch, nunca por SHA. A label `do-not-merge` impede o
merge automático de um PR.

## Runbook

| Vai mexer em | Leia |
|---|---|
| Coleta, cruzamento de fontes, nova eleição (checklist) | [docs/runbook/dados.md](docs/runbook/dados.md) |
| Servidor, CSP, CSS, carga da página, deploy | [docs/runbook/ambiente.md](docs/runbook/ambiente.md) |
| Aba Apuração, arquivos do TSE, boletim de urna, simulação | [docs/runbook/apuracao.md](docs/runbook/apuracao.md) |
| Expectativa, 2º turno por município, Previsão, backtests | [docs/runbook/modelos.md](docs/runbook/modelos.md) |
| Aba Ao vivo, presença, avisos push | [docs/runbook/ao-vivo.md](docs/runbook/ao-vivo.md) |
| Rede, Partidos, Dinheiro, Perfil, Câmara, Auditoria | [docs/runbook/telas.md](docs/runbook/telas.md) |

Método, dados e deploy para quem lê de fora: [docs/metodo.md](docs/metodo.md), [docs/dados.md](docs/dados.md),
[docs/apuracao.md](docs/apuracao.md), [docs/deploy.md](docs/deploy.md).
