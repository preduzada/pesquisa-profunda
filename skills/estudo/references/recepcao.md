# Fase 0: Recepção

Objetivo: alinhar o pedido da pessoa com **uma mensagem curta**, gravar o brief e preparar o ambiente. Conclusão: modo definido, `brief.md` gravado, `AS_OF` fixado, estudo criado.

Regra da pessoa (sem exceção de modo): toda pesquisa passa por **filtro, intensidade e presença**. Eles viajam numa mensagem única, com ★ no padrão e "ok" aceitando tudo. Nada de busca ou agente antes da resposta.

## Índice
1. Primeiro uso
2. Detector (`intake`)
3. A mensagem única
4. Canal: caixas de pergunta
5. Depois da resposta: modo e brief
6. Conectores, Docker, censo, memória, orçamento
7. Relâmpago

## 1. Primeiro uso

Se `Ambiente:` (topo do SKILL.md) avisar que falta algo, rode o comando de conserto que a própria linha mostrar. Login e chave são da pessoa: passe o passo a passo, nunca digite senha nem peça que a colem no chat. Em uso normal, siga sem comentar.

## 2. Detector (`intake`)

Grave o pedido em arquivo temporário (nunca interpole o texto do pedido no comando) e rode:

`python scripts/jev_tools.py intake --pedido-file <arq> --sessao ${CLAUDE_SESSION_ID}`

O `intake` classifica cada campo do brief como `dado`, `inferível` (há padrão seguro) ou `lacuna`, e devolve: `perguntas` (0 a 3, só lacunas, cada opção com `recomendado` e a `0 = outro`), `cartao` (intensidade com agentes e tokens, presença, e `linha` pronta), `fontes_inferidas`, `premissas`, `modo_sugerido`, `relampago` e `mensagem` (texto pronto no formato da seção 3). Pergunta `foco` ou `homonimos` vem com `gerar_opcoes`: escreva você 2–4 leituras. A resposta da pessoa é uma linha: um número por pergunta na ordem (`-` = padrão), `ok` = tudo ★, mais `modo=<nome>` e `presenca=<escolhe|aqui|sozinha>`. Depois rode `jev_tools.py definir-modo --sessao ${CLAUDE_SESSION_ID} --modo <modo>` e `jev_tools.py brief --respostas-file <arq> --pedido-file <arq> --sessao ${CLAUDE_SESSION_ID} --out <estudo>/brief.md`. Sem chave do Jev ou sem rede, o detector cai para regra local. Ele não impõe mínimo de perguntas de filtro: pedido completo gera zero.

Pular uma pergunta quando: o pedido já traz a resposta; existe padrão seguro e reversível (vira premissa no brief); uma ferramenta ou a memória da pessoa responde; já foi perguntada nesta conversa.

## 3. A mensagem única

O conteúdo abaixo vai em caixas (seção 4); a forma numerada é só a reserva em texto. Cabe na memória de trabalho: no máximo **3 perguntas de conteúdo** mais o cartão. Cada pergunta traz 3–4 opções, a recomendada marcada com ★ (é o padrão do "ok") e sempre `0 = outro (escreva)`. Ordene por impacto na trajetória da busca (foco, uso, recorte, exclusões) para a pessoa poder parar na primeira.

Fixas (só entram se forem lacuna):
- **P1 Uso e prazo.** "Para que vai usar isso, e até quando?" 1 ★ Decidir algo · 2 Aprender · 3 Produzir algo · 4 Conferir se é verdade.
- **P2 Entrega.** 1 Resposta curta com fontes · 2 ★ Relatório com recomendação · 3 Lista de opções comparadas · 4 Base reutilizável. Padrão inferido do uso: decidir leva a 2 ou 3; aprender, a 2; produzir, a 4; conferir, a 1.
- **P3 Já sabe ou não quer ver.** Aberta, uma linha, opcional (Enter = nada).

Adaptativas (só se houver a lacuna):

| Quando | Pergunta | Opções (★ = padrão) |
|---|---|---|
| Ambiguidade forte (2+ leituras bem diferentes) | Foco, sempre a primeira | 2–4 leituras do pedido, escritas por você |
| Tema muda rápido ou pede "novidade" | Período | 1 ★ últimos 12 meses · 2 últimos 5 anos · 3 sem recorte |
| Cita lugar, mercado ou idioma sem dizer | Região e idioma | 1 ★ Brasil + global em inglês · 2 só Brasil · 3 só global |
| Objetivo é produzir | Público e nível | 1 ★ eu mesmo (leigo curioso) · 2 especialista · 3 público geral |
| Alto risco (saúde, dinheiro, lei, decisão cara) | Critério de sucesso | Aberta: "O que me faria dizer 'valeu'?" |
| Nome com homônimos | Qual deles | candidatos numerados |

`fontes` não se pergunta: infira do objetivo (decidir ou checar: oficiais e quem usa; novo demais: comunidades e repositórios) e mostre no brief. `escopo` não é uma pergunta única: período, região e caso são eixos separados, perguntados só se faltarem.

**Cartão** (conta como parte da mensagem, não como pergunta; dentro dele fica a regra da pessoa de intensidade e presença):

```
Entendi: <1 linha do pedido em primeira pessoa>.
Antes de começar (responda só os números; ok = tudo ★):
1) Para que vai usar?    1★ Decidir  2 Aprender  3 Produzir  4 Conferir  0 outro
2) Como receber?         1 Curta  2★ Relatório  3 Lista  4 Base  0 outro
3) Já sabe/não quer ver? (Enter = nada)
Modo:      ★ Econômico (≤3 agentes, ~X tokens) | Padrão (~Y) | Profunda (~Z) | Ostensiva (~W)
Presença:  ★ Escolher por mim (sigo sozinha se você sumir 15 min ou a janela de 5 h renovar em ≤30 min) | Estou aqui | Vá sozinha até o fim
Exemplo de resposta: "1 2 - ok"
```

Regras do cartão:
- Mostre agentes e tokens de cada modo (use `get_usage` já lido para a janela de 5 h).
- O ★ do modo é o **recomendado** do `intake`, mas a palavra da pessoa no pedido ("profunda", "rápido", "tudo sobre") manda no ★. Se a sugestão do Jev parecer errada, diga qual você recomenda e por quê. **Nunca escolha o modo sozinha**: a pessoa escolhe no cartão ou, sem resposta, vale o ★.
- Escolher Profunda ou Ostensiva no cartão já é o OK de custo. Ignore `pedir_aprovacao_do_dono`; não peça de novo.
- Uma rodada só. Nova pergunta apenas se a resposta criar contradição ou nova ambiguidade.
- Sem a pessoa presente (tarefa agendada, outro agente) ou com "sem perguntas" no pedido: assuma o `modo_sugerido`, presença = sozinha e **escreva as suposições** no brief.

## 4. Canal: caixas de pergunta (`AskUserQuestion`)

Caixa é o padrão, sempre. Texto numerado só se a ferramenta não existir na sessão.

- **Uma rodada, no começo.** Até 4 perguntas por chamada, 2 a 4 opções cada; "Outro" já vem e serve também de comentário (diga isso na 1ª pergunta). Precisa de mais de 4? Duas chamadas seguidas, nunca pingadas no meio do estudo.
- **Ordem:** foco (se ambíguo) → uso → modo → **"Quer mandar mais algo?"** (última, sempre: "Não, pode começar" e "Já sei de coisas / tenho arquivos", com Outro para escrever). Entrega e presença entram quando sobra lugar; o que não couber vira premissa no brief, escrita à vista.
- **Cada opção diz a consequência** em palavras de leigo: "Mais rápido e gasta menos; pode deixar passar detalhe". Modo mostra agentes e tokens aproximados.
- Recomendada primeiro, com "(Recomendado)". Termo técnico na caixa leva explicação de até 12 palavras.
- **Prazo:** se `askUserQuestionTimeout` estiver ligado no `settings.json` (`60s`, `5m`, `10m`), a caixa vence sozinha: trate como "escolha por mim", siga as recomendadas e escreva as suposições. Sem ele a caixa espera. Não altere essa configuração sem a pessoa pedir.

## 5. Depois da resposta: modo e brief

1. `python scripts/jev_tools.py definir-modo --sessao ${CLAUDE_SESSION_ID} --modo <modo final>`: aplica o teto e alimenta a validação do seletor.
2. Registre a presença (`autonomia.py respondida --disp aqui|sozinha|escolhe`).
3. Grave `brief.md` no estudo (5–8 linhas) e passe-o **literal** a todos os agentes. O relatório final repete as premissas no fim para a pessoa corrigir. Modelo:

```
PEDIDO (primeira pessoa, 1–2 frases, com as palavras da pessoa)
USO/DECISÃO: ...   PRAZO: ...
ENTREGA: formato + profundidade + idioma
RECORTE: período | região | produto ou caso (cada eixo; "aberto" se não dito)
JÁ SEI / EXCLUIR: ...
CRITÉRIO DE SUCESSO: ... (só se perguntado; senão "aberto")
FONTES PRIORITÁRIAS: derivadas do objetivo
PREMISSAS (padrão ★, a pessoa pode corrigir): ...
ABERTO (não especificado, tratar como flexível, não inventar): ...
MODO: ... | PRESENÇA: ...
```

Regras de montagem: (a) inclua tudo que a pessoa disse, nas palavras dela; (b) dimensão não informada fica **aberta**, nunca inventada; (c) premissas separadas das exigências, para o auditor saber o que foi decisão da pessoa e o que foi padrão; (d) `brief.md` vai literal aos agentes.

## 6. Conectores, Docker, censo, memória, orçamento

Ordem (Relâmpago pula conectores e estudo):

1. **Conectores.** Pule se estiver sozinha com modo de permissão `default` (a aprovação ficaria esperando). Carregue as ferramentas `ccd_connectors` com ToolSearch; se não existirem, siga. Grave a saída de `session_connectors_status` em arquivo e rode `python scripts/conectores.py plano --status-file <arq>` (`--financas` se o tema for financeiro; `--demanda exa,parallel,...` só se a pergunta precisar desses pesados). Aplique `ligar` e `desligar` com `set_session_connector_enabled` e `reconectar` com `reconnect_session_connector`, sem trocar nada fora da lista. Depois: `conectores.py registrar --sessao ${CLAUDE_SESSION_ID} --ligados a,b --desligados c,d`. Conector pesado (Exa, X) só liga sob demanda: se `ligar` trouxer Exa, TinyFish, Apify ou Parallel, ignore esses itens. Com `pausa` true o app só aplica ao fim do turno: diga em duas linhas o que mudou, rode `autonomia.py timer --seg 5` em segundo plano e **encerre o turno**; o timer retoma. Avise `dono` (login em `/mcp`; SearXNG: `docker start searxng`) e `fora_do_alcance` (plugins) uma só vez, sem bloquear.
2. **Docker e SearXNG** (só se `searxng` estiver em `Ambiente:`). Rode `docker info`. Já aberto: use e **nunca feche**. Fechado: abra (`Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"`), rode `docker start searxng` e grave `docker_aberto_pela_skill: true` no `manifest.json`. A Fase 7 fecha só nesse caso.
3. **Censo.** ToolSearch por nome: brave, exa, searxng, search1api, parallel, tinyfish, apify, firecrawl, xearch, twitter, instagram, tiktok, youtube, reddit, deepwiki, consensus, huggingface, gemini. Ausente ou desconectado não trava: use a reserva de `connectors.md`.
4. **`AS_OF`.** Fixe a data de hoje e o horizonte de frescor por tipo de afirmação (preço e versão: dias; técnica: meses; história: sem prazo).
5. **Memória primeiro.** Busque na base (`PESQUISA_KB_ROOT`, ou "base" em `~/.claude/estudo.json`) estudos e páginas sobre o tema (`index.md`, grep). Estudo antigo é pista: reabra a fonte e confira a data. Use `memoria.py busca --raiz <KB> "termos"` (afirmações, fontes, relatórios e wiki de todos os estudos, com marca `VELHO`) e `memoria.py licoes --raiz <KB> --tema "tema"`. O que a base já responde não vira pergunta à pessoa: como um bom professor, meça primeiro o que já se sabe e siga dali. Pergunte o que a pessoa já sabe ou já tentou só quando a base não disser.
6. **Orçamento** (única vez por pesquisa; o primeiro uso do dia recalcula o teto): `python scripts/budget.py status brave` e `... firecrawl`. Teto do dia baixo: planeje com os outros conectores. Se a pessoa pedir "saldo", mostre mês, hoje e teto.
7. **Estudo.** `python scripts/kb.py new "tema" --mode <modo>` guarda o caminho; confira que `brief.md` e `plan.md` anteriores do mesmo tema não foram sobrescritos.

## 7. Relâmpago

Fato simples: o `intake` devolve `relampago: true` e o cartão de uma linha ("Fato simples: vou responder direto ... Ok?"). Mande só essa linha (regra da pessoa: toda pesquisa passa pela confirmação de filtro, intensidade e presença, sem exceção de modo) e espere o "ok" pelo prazo da presença; "completo" leva ao pipeline (`intake --completo`). Sem a pessoa presente (tarefa agendada, outro agente), responda direto e escreva a suposição. Sem conectores, sem estudo; auto-checagem em 1 fonte primária.
