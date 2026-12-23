# Base de conhecimento: formato, operações e exportação para qualquer IA

## Índice
1. Ideia (padrão "LLM wiki")
2. Onde fica e como é organizada
3. Fluxo de um estudo (comandos)
4. Esquema de registros
5. Páginas wiki (entidades, conceitos, fontes)
6. Operações: ingest, query, lint
7. Exportar para outra IA
8. Boas práticas

## 1. Ideia

Pesquisa que só vira resposta de chat se perde. O padrão adotado vem do "LLM wiki" (Karpathy): três camadas — **fontes cruas imutáveis**, **wiki compilada** mantida pela IA (resumos, entidades, conceitos, contradições, referências cruzadas) e **schema** (`SCHEMA.md`) que diz como tudo funciona. Cada pesquisa nova e cada boa resposta **voltam para a base**, que acumula. Diferente de RAG puro, o conhecimento é compilado uma vez e mantido atual, com contradições já marcadas.

## 2. Onde fica

Raiz: variável `PESQUISA_KB_ROOT`; ou "base" em `~/.claude/estudo.json` (o instalador escolhe o disco com mais espaço); sem os dois, `~/base-de-conhecimento`. Estrutura:

```
base-de-conhecimento/
  SCHEMA.md          regras da base (gerado por kb.py init)
  index.md           catálogo: leia primeiro
  log.md             histórico append-only: ## [AAAA-MM-DD] tipo | título
  kb.jsonl           export plano (kb.py export)
  studies/<slug>-<data>/
    brief.md  plan.md  report.md  gaps.md  manifest.json
    sources.jsonl  claims.jsonl
    raw/             cópias e extratos imutáveis (agente-*.md, pdfs, html salvos, texto baixado de cada fonte)
  wiki/
    entities/  concepts/  sources/  topics/
  inbox/             material solto a processar
```

## 3. Fluxo de um estudo

```
python scripts/kb.py init                                 # uma vez
python scripts/kb.py new "tema" --mode profunda           # imprime a pasta do estudo
python scripts/kb.py add-source <estudo> --url ... --title ... --tier T1 --type official --date 2026-10-01 --origin <origem> --via brave
python scripts/kb.py add-claim  <estudo> --text "..." --sources S001,S003 --status supported --grade B --tags ia,mcp
python scripts/kb.py set-claim  <estudo> C004 --status refuted --note "auditor: fonte não diz isso"
python scripts/kb.py verify <estudo>                      # código: URL abre, trecho literal na página, números e datas batem
python scripts/kb.py lint <estudo>
python scripts/kb.py index
python scripts/kb.py export [<estudo>] --out kb.jsonl
python scripts/kb.py log "mensagem"
```
`kb.py verify --estudo <estudo> [--claim C001] [--offline]` é: passo 1 da auditoria em cascata (`agents.md` §6). Casamento aproximado do trecho, falha vira "rechecar", texto baixado guardado em `raw/`. `kb.py new` com o mesmo tema no mesmo dia não pode sobrescrever `brief.md`, `plan.md`, `report.md`, `gaps.md` nem `manifest.json`.
`<estudo>` aceita prefixo único do nome da pasta. `--origin` agrupa fontes que vêm da mesma origem (independência). `--via` registra o conector que achou (rastreabilidade do método).

## 4. Esquema de registros

**Fonte** (`sources.jsonl`): `id` S###, `url`, `canonical_url` (sem utm/fbclid), `title`, `tier` T1–T5, `type` (official, academic, journalism, community, social, video, code, archive, other), `date` da publicação, `origin`, `found_via`, `accessed`, `note`.

**Afirmação** (`claims.jsonl`): `id` C###, `text` (atômica, uma ideia), `sources` [S###], `status` (`verified`, `supported`, `single-source`, `contested`, `refuted`, `unverified`), `grade` A–E, `tags`, `as_of`, `audit[]` (histórico: data, de, para, nota).

**Manifest**: tema, modo, `as_of`, status, conectores usados, agentes (papel/modelo/esforço), orçamento Brave/Firecrawl gasto, suposições.

**`plan.md`** (estado vivo): tabela por subpergunta com status (`aberta`/`respondida`/`lacuna`), claims esperadas, "o que derrubaria" e "que fonte prova"; releia após compactação ou timer. **`brief.md`**: modelo em `recepcao.md` §5. **`report.md`** termina com a seção **"Não resolvido"** (conflito entre fontes, dado ausente, o que impediu, onde procurar depois), e `gaps.md` a alimenta.

Regras: afirmação sem fonte não entra; `verified` exige ≥2 origens independentes ou 1 T1; afirmação envelhecida volta a `unverified`; contradição não se apaga, vira `contested` com links.

### Vocabulário único (tabelas de equivalência)

Veredito do auditor → status do `kb.py` → grau:

| Veredito | Status (`set-claim --status`) | Grau |
|---|---|---|
| confirmada, ≥2 origens ou 1 T1 | `verified` | A ou B |
| confirmada, 1 fonte boa | `supported` | C |
| confirmada, 1 fonte só ou dependentes | `single-source` | C ou D |
| corrigida | `supported` (com o texto corrigido e `--note`) | pelo caso |
| rebaixada | `single-source` | D |
| refutada | `refuted` | E |
| fontes em conflito | `contested` | pelo caso |
| não consegui verificar | `unverified` | D ou E |

Graus: **A** fonte primária ou ≥3 origens independentes concordando; **B** 2 origens independentes ou 1 primária de peso; **C** 1 fonte boa ou várias dependentes; **D** fraca ou anônima, plausível; **E** rumor sem verificação. O `kb.py lint` confere status e origens, não o grau: o grau é decisão sua pela regra acima.

Tipo de fonte (`--type`, único vocabulário): `official`, `academic`, `journalism`, `community`, `social`, `video`, `code`, `archive`, `other`. Equivalências do `triage` do Jev: oficial → `official`; academico → `academic`; jornalismo → `journalism`; video_social → `video` ou `social`; agregador_seo e desconhecido → `other` (tier T5 até rastrear). Os briefings usam os mesmos tokens em inglês.

## 5. Páginas wiki

Promova o que é durável e reaproveitável. Todas começam com frontmatter YAML:

```markdown
---
type: entity | concept | source-profile | topic
title: Nome canônico
aliases: [nome alternativo, sigla]
tags: [ia, mcp]
confidence: B
last_verified: 2026-10-31
sources: [studies/<estudo>#S001, studies/<estudo>#S003]
related: [wiki/concepts/outro.md]
---
# Nome canônico
Resumo de 2–3 linhas.
## O que se sabe (cada afirmação com [S###])
## Divergências e incertezas
## Mudou desde? (histórico)
## Ver também
```
**Perfil de fonte/comunidade** (`wiki/sources/`): cobertura, viés/incentivo, tier típico, histórico de acerto, como acessar (feed/API), última checagem. Ele é o que faz a skill evoluir na hora de escolher fontes.

## 6. Operações

- **Ingest** (cada estudo): relatório + fontes + afirmações; criar/atualizar 5–15 páginas wiki que o estudo tocou; atualizar `index.md`; registrar no `log.md`.
- **Query** (pesquisa futura): leia `index.md` → páginas relevantes → abra as fontes citadas para checar frescor. Boa resposta nova volta como página (`wiki/topics/`).
- **Lint** (periódico ou `kb.py lint`): contradições entre páginas, afirmações velhas, fontes órfãs, conceitos citados sem página, links quebrados, lacunas que valem busca. Proponha novas perguntas.

## 7. Exportar para outra IA

- `kb.py export --out kb.jsonl` gera uma linha por registro: `source`, `claim` (com fontes embutidas: url, título, tier, data), `report_chunk` e `wiki_chunk`; o campo `type` da linha identifica o registro (o tipo da fonte vai em outro campo). É texto plano pronto para embeddings, RAG, ou colar como contexto.
- Para dar contexto curto a outra IA: entregue `index.md` + as páginas wiki do tema + o `report.md`; para dados, o `kb.jsonl`.
- Compatibilidade: tudo é Markdown + JSONL (sem formato proprietário); funciona em Obsidian (abrir a raiz como vault), em qualquer editor e em qualquer pipeline.
- Segredos: nunca gravar chave, cookie ou token; nada de dados pessoais privados.

## 8. Boas práticas

- Afirmações **atômicas** (uma ideia, um fato), fáceis de verificar e de reaproveitar.
- Datas sempre; "as of" sempre.
- `raw/` nunca é editado; cópias de páginas importantes entram aqui (podem sumir).
- Prefira muitos arquivos pequenos e linkados a um arquivo gigante.
- Uma pergunta de decisão por estudo; estudos relacionados se ligam pela wiki.
