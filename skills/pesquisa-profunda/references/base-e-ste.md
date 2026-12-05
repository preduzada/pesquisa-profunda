# Base de pesquisa: formato, ASD-STE100 e comandos

## 1. Onde fica

Raiz: `<projeto>/base-pesquisa/`. O comando `base.py init` cria a raiz vazia, com as regras (`LEIA-ME.md`) e o índice. Todas as pesquisas seguintes gravam no mesmo lugar, no mesmo formato.

```
base-pesquisa/
  INDEX.md                 catálogo gerado: leia primeiro
  LEIA-ME.md               regras da base (para qualquer IA)
  fichas/<slug>.md         resumo em ASD-STE100, fonte ao lado de cada linha
  dados/afirmacoes.jsonl   uma afirmação atômica por linha, com fontes embutidas
  dados/fontes.jsonl       uma fonte por linha
  estudos/<slug>-<data>/   brief.md, plan.md, report.md, gaps.md, manifest.json, raw/
  log.md                   histórico: ## [AAAA-MM-DD] tipo | título
```

## 2. Comandos

```
python scripts/base.py init --projeto <pasta>                     # uma vez; cria a base vazia
python scripts/base.py novo "tema" --modo padrao                  # cria estudos/<slug>-<data>/ e imprime o slug
python scripts/base.py fonte <slug> --url U --titulo T --tier T1 --tipo oficial [--data D] [--origem O] [--via conector] [--interesse]
python scripts/base.py afirmacao <slug> --texto "..." --fontes S001,S002 --grau B --status supported --tags a,b [--central] [--trecho "S001|trecho literal"]
python scripts/base.py verificar <slug> [--afirmacao C001] [--offline] [--refresh]   # código: URL abre, trecho literal na página, números e datas batem
python scripts/base.py auditar <slug> C004 --status refuted --nota "auditor: fonte não diz isso" [--trecho "S004|trecho"]
python scripts/base.py lint <slug>                                # afirmação sem fonte, verified com 1 origem, grau A, central falhando no código, datas
python scripts/ste_check.py base-pesquisa/fichas/<slug>.md        # confere a ficha
python scripts/base.py fechar <slug>                              # marca o estudo como concluído e refaz o índice
python scripts/base.py indice                                     # reconstrói INDEX.md
python scripts/base.py log "mensagem"
python scripts/consulta.py --texto "energia solar" [--tag energia] [--grau-min B] [--desde 2026-01-01] [--estudo slug] [--tipo fichas|afirmacoes|fontes]
python scripts/consulta.py --estudo <slug> --completo          # tudo do estudo, para o auditor
```

`--raiz` muda a base, antes ou depois do subcomando (padrão: `./base-pesquisa`, ou a variável `PESQUISA_BASE`). Os comandos usam trava de arquivo e gravação atômica: podem rodar em paralelo sem duplicar ids nem perder linha. `novo` é idempotente: o mesmo tema no mesmo dia reaproveita a pasta e não sobrescreve `brief.md`, `plan.md`, `report.md`, `gaps.md` nem `manifest.json`; tema diferente com o mesmo slug ganha um sufixo. `fonte` reconhece duplicata (sem `www.`, sem caixa, sem barra final, sem fragmento, sem `utm_*`). Linha JSONL quebrada vira aviso e cópia em `<arquivo>.ilegiveis`, sem derrubar a base.

`verificar` é o passo 1 da auditoria em cascata (`agentes.md` §6): baixa a página de cada afirmação com trecho (só http e https públicos), guarda o texto em `estudos/<slug>/raw/cache/`, acha o trecho com casamento aproximado (0,9 ou mais) e confere que os números e datas da afirmação aparecem no trecho (1.299,90 é igual a 1,299.90; "5 de dezembro" é igual a 2026-12-05). Grava `verificado_codigo` (true ou false). Falha é "rechecar", não prova de que a fonte não diz isso. Sem rede ou com `--offline`, usa só o cache e pula o resto com aviso. PDF exige `pdftotext`. Não entende paráfrase nem número por extenso: isso é do auditor.

## 3. Registros

**Fonte** (`fontes.jsonl`): `id` `<slug>:S###`, `estudo`, `titulo`, `url`, `data`, `tier` T1–T5, `tipo` (oficial, academica, imprensa, comunidade, social, video, codigo, arquivo, outro), `origem` (quem originou a informação), `origem_explicita` (true quando veio de `--origem`; sem ela a origem é o domínio e não conta para A/B), `via`, `acesso`.

Tiers T1 a T5: use só a tabela de `fontes-e-camadas.md`. `interesse` (de `--interesse`): a fonte ganha algo com o que afirma; T1 com interesse não dá A pela rota do auditor.

**Afirmação** (`afirmacoes.jsonl`): `id` `<slug>:C###`, `estudo`, `tema`, `texto` (atômico), `grau` A–E, `status` (verified, supported, single-source, contested, refuted, unverified), `tags`, `as_of`, `central` (sustenta uma conclusão), `trechos` [{fonte, texto}] (trecho literal de cada fonte), `fontes` [{id, titulo, url, data}], `verificado_codigo` e `verificacao_codigo` (de `verificar`), `auditoria` [].

Regras: afirmação sem fonte não entra. `verified` exige 2 origens independentes (com `--origem`) ou 1 fonte T1. Contradição vira `contested`, nunca é apagada. Afirmação velha para o tipo dela volta a `unverified` quando reaberta.

**Veredito do auditor, status e grau (vocabulário único):**

| Veredito | Status (`auditar --status`) | Grau |
|---|---|---|
| confirmada, 2 origens ou 1 T1 | `verified` | A ou B |
| confirmada, 1 fonte boa | `supported` | C |
| confirmada, 1 fonte só ou dependentes | `single-source` | C ou D |
| corrigida | `supported`, com o texto corrigido e `--nota` | pelo caso |
| rebaixada | `single-source` | D |
| refutada | `refuted` | E |
| fontes em conflito | `contested` | pelo caso |
| não consegui verificar | `unverified` | D ou E |

**Graus (definição única; `base.py lint` confere):**
- **A**: 3 origens independentes (com `--origem`), ao menos 1 T1 ou T2; ou 1 T1 sobre o que a própria fonte fez ou disse, sem `--interesse`, confirmada pelo auditor (`auditar --status verified`).
- **B**: 2 origens independentes (com `--origem`) ou 1 T1.
- **C**: 1 fonte boa, ou várias que dependem da mesma origem.
- **D**: fonte fraca, plausível.
- **E**: rumor.
- `contested` ou `refuted` não podem ter grau A ou B.

## 4. Ficha em ASD-STE100 (adaptado ao português)

A ficha é o resumo durável de um estudo. Ela é escrita para qualquer leitor, humano ou IA, sem o perfil do usuário.

Frontmatter obrigatório:
```
---
tema: frase que diz o assunto
as_of: AAAA-MM-DD
grau_geral: A|B|C|D|E
tags: [a, b, c]
---
```

Regras de escrita (do ASD-STE100, adaptadas):
1. Uma ideia por frase. Uma frase por item de lista.
2. Frase descritiva: até 25 palavras. Instrução: até 20 palavras.
3. Instrução no imperativo, no começo da frase ("Use", "Rode", "Confira").
4. Voz ativa. Sujeito claro.
5. Um termo para cada coisa. Mantenha o mesmo termo no texto inteiro.
6. Números com unidade e data quando o valor muda com o tempo.
7. Sem expressão idiomática, metáfora, ironia ou conectivo vazio.
8. Parágrafo com até 6 frases. Prefira lista.
9. Cada item termina com o grau entre colchetes e a fonte entre parênteses: `- Frase. [A] (C004; dominio.com/caminho)`. O id `C###` liga a linha à afirmação da base; o grau da linha é o grau dela. Use `[S]` para regra de uma skill ou criador e `[O]` para opinião ou heurística sem fonte (esses dois dispensam fonte).
10. Seções sugeridas: Resumo ou Decisão rápida, seções por assunto, Lacunas, Fontes para aprofundar.

`ste_check.py` confere as regras 1, 2, 9 e o frontmatter. As outras você confere na releitura.

## 5. Ao fim de toda pesquisa (Padrão ou maior; Relâmpago e Econômico com ficha curta)

Em Relâmpago, crie o estudo agora (`base.py novo`) se o resultado for útil.

1. Registre fontes e afirmações com `base.py` durante a pesquisa, não no fim. Afirmação central leva `--central` e o trecho literal.
2. Rode `base.py verificar <slug>` e depois `base.py lint <slug>`; corrija os erros. Avisos (fonte sem data ou sem origem, fonte só de contexto) não bloqueiam.
3. Escreva `fichas/<slug>.md` em STE. Se o tema já tem ficha, atualize a ficha existente e mude `as_of`.
4. Rode `ste_check.py` na ficha até sair `OK`.
5. Rode `base.py fechar <slug>` e `base.py log`.
6. Salve `report.md` no estudo (versão com o perfil do usuário), com a seção "Não resolvido" no fim, e preencha `gaps.md`.

**Pronto quando:** `ste_check.py` sai `OK`, `base.py lint` sai sem erro e o INDEX.md lista a ficha nova.

## 6. Consultar antes de pesquisar

Antes de qualquer busca, rode `consulta.py` com 2 ou 3 termos do pedido. Ficha ou afirmação antiga é pista, não verdade: confira o `as_of`, reabra a fonte quando o tipo de dado envelhece rápido (preço, versão, lei) e diga ao usuário o que veio da base.
