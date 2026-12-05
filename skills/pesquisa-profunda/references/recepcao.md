# Fase 1: Recepção (uma mensagem, não uma bateria)

Objetivo: alinhar o pedido com **uma mensagem curta**, gravar o brief e preparar o estudo. Conclusão: modo, filtros e presença definidos, `brief.md` gravado, `AS_OF` fixado, estudo criado.

Regra: toda pesquisa passa por **filtro, intensidade e presença**. Eles viajam numa mensagem única, com ★ no padrão e "ok" aceitando tudo. Nada de busca ou agente antes da resposta.

## Índice
1. Detector (`intake`), com ou sem Jev
2. A mensagem única
3. Canal: `AskUserQuestion` com prazo, ou texto
4. Depois da resposta: modo e brief
5. Memória, orçamento, estudo
6. Relâmpago
7. Usuário ausente

## 1. Detector (`intake`)

Grave o pedido num arquivo temporário (nunca interpole o texto do pedido no comando) e rode:

`python scripts/jev_tools.py intake --pedido-file <arq> --sessao <sessão>`

`<sessão>` é o valor `Sessão:` do SKILL.md (ou o slug do estudo): letras, números, `_` e `-`. O `intake` **funciona sem Jev**: sem chave ou sem rede ele cai para regras locais. Ele classifica cada campo do brief como `dado`, `inferível` (há padrão seguro) ou `lacuna` e devolve: `perguntas` (0 a 3, só lacunas, cada opção com `recomendado` e a `0 = outro`), `cartao` (intensidade com agentes e tokens, presença, `linha` pronta), `fontes_inferidas`, `premissas`, `modo_sugerido`, `relampago` e `mensagem` (texto pronto, formato da seção 2). Pergunta `foco` ou `homonimos` vem com `gerar_opcoes`: escreva você 2 a 4 leituras. Pedido completo gera zero perguntas.

Sem Python ou sem o script, monte a mensagem à mão pelas regras da seção 2.

Pule uma pergunta quando: o pedido já traz a resposta; existe padrão seguro e reversível (vira premissa no brief); uma ferramenta ou a base responde; já foi perguntada nesta conversa.

## 2. A mensagem única

Em português, numerada, resposta por dígito. No máximo **3 perguntas de conteúdo** mais o cartão. Cada pergunta traz 3 ou 4 opções, a recomendada marcada com ★ (é o padrão do "ok") e sempre `0 = outro (escreva)`. Ordene por impacto na busca (foco, uso, recorte, exclusões), para o usuário poder parar na primeira.

Fixas (só entram se forem lacuna):
- **P1 Uso e prazo.** "Para que vai usar isso, e até quando?" 1 ★ Decidir algo · 2 Aprender · 3 Produzir algo · 4 Conferir se é verdade.
- **P2 Entrega.** 1 Resposta curta com fontes · 2 ★ Relatório com recomendação · 3 Lista de opções comparadas · 4 Base reutilizável. Padrão pelo uso: decidir leva a 2 ou 3; aprender, a 2; produzir, a 4; conferir, a 1.
- **P3 Já sabe ou não quer ver.** Aberta, uma linha, opcional (Enter = nada).

Adaptativas (só se houver a lacuna):

| Quando | Pergunta | Opções (★ = padrão) |
|---|---|---|
| Ambiguidade forte (2 ou mais leituras bem diferentes) | Foco, sempre a primeira | 2 a 4 leituras do pedido, escritas por você |
| Tema muda rápido ou pede "novidade" | Período | 1 ★ últimos 12 meses · 2 últimos 5 anos · 3 sem recorte |
| Cita lugar, mercado ou idioma sem dizer | Região e idioma | 1 ★ Brasil + global em inglês · 2 só Brasil · 3 só global |
| Objetivo é produzir | Público e nível | 1 ★ eu mesmo (leigo curioso) · 2 especialista · 3 público geral |
| Alto risco (saúde, dinheiro, lei, decisão cara) | Critério de sucesso | Aberta: "O que me faria dizer 'valeu'?" |
| Nome com homônimos | Qual deles | candidatos numerados |

`fontes` não se pergunta: infira do objetivo (decidir ou checar: oficiais e quem usa; novo demais: comunidades e repositórios) e mostre no brief. `escopo` não é uma pergunta única: período, região e caso são eixos separados, perguntados só se faltarem.

**Cartão** (parte da mensagem, não pergunta; carrega a intensidade e a presença):

```
Entendi: <1 linha do pedido em primeira pessoa>.
Antes de começar (responda só os números; ok = tudo ★):
1) Para que vai usar?    1★ Decidir  2 Aprender  3 Produzir  4 Conferir  0 outro
2) Como receber?         1 Curta  2★ Relatório  3 Lista  4 Base  0 outro
3) Já sabe/não quer ver? (Enter = nada)
Modo:      ★ Econômico (até 3 agentes, ~X tokens) | Padrão (~Y) | Profunda (~Z) | Ostensiva (~W)
Presença:  ★ Escolher por mim (sigo sozinho se você sumir 15 min) | Estou aqui | Vá sozinho até o fim
Exemplo de resposta: "1 2 - ok"
```

Regras do cartão:
- Mostre agentes e tokens de cada modo. Se o app mostrar o uso da janela de 5 h, use-o para avisar quando o modo não cabe.
- O ★ do modo é o recomendado do `intake`, mas a palavra do usuário no pedido ("profunda", "rápido", "tudo sobre") manda no ★. **Nunca escolha o modo sozinho**: o usuário escolhe no cartão ou, sem resposta, vale o ★. Se a sugestão parecer errada, diga qual você recomenda e por quê.
- Escolher Profunda ou Ostensiva no cartão já é o OK de custo; não peça de novo.
- Uma rodada só. Nova pergunta apenas se a resposta criar contradição ou nova ambiguidade.
- A resposta é uma linha: um número por pergunta na ordem (`-` = padrão), `ok` = tudo ★, mais `modo=<nome>` e `presenca=<escolhe|aqui|sozinha>`. Texto livre (opção 0) vai em linhas `chave: valor`.

## 3. Canal: `AskUserQuestion` com prazo, ou texto

O Claude Code tem a configuração `askUserQuestionTimeout` (`"60s"`, `"5m"`, `"10m"` ou `"never"`, padrão `never`; em `~/.claude/settings.json` ou em `/config`, linha "Question auto-continue timeout"). Ao vencer, o diálogo fecha, envia as opções já marcadas e avisa o Claude de que o usuário pode estar ausente. Não vale em sessão em segundo plano, com Remote Control ou leitor de tela (a pergunta espera para sempre). Doc oficial lida em 2026-12-05.

1. Leia `askUserQuestionTimeout` no `settings.json` do usuário (respeite `CLAUDE_CONFIG_DIR`).
2. Valor `60s`, `5m` ou `10m` e sessão em primeiro plano: use `AskUserQuestion`, uma chamada só (limite da ferramenta: 4 perguntas, 2 a 4 opções cada, "Outro" automático; confira o schema). Prioridade: foco, P1, modo, presença. O que não couber vira **premissa ★ no brief**, escrita à vista. A opção ★ vai primeiro, rotulada "(Recomendado)". Prazo vencido = presença "escolher por mim".
3. Valor `never`, ausente ou sessão sem suporte: use a mensagem de texto da seção 2 e o timer de `autonomia.py` (`autonomia.md`).
4. Não altere o `settings.json` do usuário. Se a configuração estiver ausente, avise uma vez que `/config` liga o prazo nativo (sugestão: `10m`).

O prazo nativo máximo é 10 minutos (o timer de texto usa 15) e vale para todas as perguntas da sessão. Não foi testado na prática: confirme na primeira vez.

## 4. Depois da resposta: modo e brief

1. `python scripts/jev_tools.py definir-modo --sessao <sessão> --modo <modo final>`: aplica o teto de agentes.
2. Registre a presença: `python scripts/autonomia.py respondida --sessao <sessão> --disp aqui|sozinha|escolhe`.
3. `python scripts/jev_tools.py brief --respostas-file <arq> --pedido-file <arq> --sessao <sessão> --out <estudo>/brief.md` (aceita JSON, linhas `chave: valor` ou o atalho numérico). Sem o script, escreva o brief à mão pelo modelo abaixo.
4. Passe o `brief.md` **literal** a todos os agentes. O relatório final repete as premissas no fim.

```
PEDIDO (primeira pessoa, 1 ou 2 frases, com as palavras do usuário)
USO/DECISÃO: ...   PRAZO: ...
ENTREGA: formato + profundidade + idioma
RECORTE: período | região | produto ou caso (cada eixo; "aberto" se não dito)
JÁ SEI / EXCLUIR: ...
CRITÉRIO DE SUCESSO: ... (só se perguntado; senão "aberto")
FONTES PRIORITÁRIAS: derivadas do objetivo
PREMISSAS (padrão ★, o usuário pode corrigir): ...
ABERTO (não especificado, tratar como flexível, não inventar): ...
MODO: ... | PRESENÇA: ... | AS_OF: ...
```

Regras: (a) inclua tudo que o usuário disse, nas palavras dele; (b) dimensão não informada fica **aberta**, nunca inventada; (c) premissas separadas das exigências, para o auditor saber o que foi decisão do usuário e o que foi padrão.

## 5. Memória, orçamento, estudo

1. **Memória primeiro**: `python scripts/consulta.py --texto "<termos>"`. Ficha antiga é pista: reabra a fonte e confira a data. Rode também `python scripts/memoria.py licoes --raiz base-pesquisa --tema "<tema>"`. Como um bom professor, meça primeiro o que já se sabe: o que a base responde não vira pergunta; pergunte o que o usuário já sabe ou já tentou só quando a base não disser.
2. **`AS_OF`**: data de hoje e horizonte de frescor por tipo de afirmação (preço e versão: dias; técnica: meses; história: sem prazo).
3. **Orçamento** (uma vez por pesquisa): `python scripts/budget.py status brave` e `firecrawl`, se estiverem na cadeia. Teto do dia baixo: planeje com os outros conectores. Se o usuário pedir "saldo", mostre mês, hoje e teto. Para ajustar a cota ao plano dele: `budget.py cota <serviço> <N>`.
4. **Estudo**: `python scripts/base.py novo "tema" --modo <modo>` e guarde o slug. Repetir o comando com o mesmo tema no mesmo dia reaproveita a pasta e não sobrescreve `brief.md`, `plan.md`, `report.md`, `gaps.md` nem `manifest.json`.
5. **Conectores disponíveis**: leia `.pesquisa-profunda/config.json` (cadeia). Procure por palavra-chave com ToolSearch os que a sessão tem (brave, exa, searxng, xearch, youtube, tiktok, reddit, deepwiki, firecrawl). Ausente ou desconectado não trava: use a reserva de `conectores.md`. Se o app tiver ferramentas para ligar e desligar conectores, só mexa no que o usuário pedir e religue ao fim o que você desligou.

## 6. Relâmpago

Fato simples: o `intake` devolve `relampago: true` e o cartão de uma linha ("Fato simples: vou responder direto ... Ok?"). Mande só essa linha e espere o "ok" pelo prazo da presença; "completo" leva ao pipeline (`intake --completo`). Sem conectores, sem estudo; auto-checagem em 1 fonte primária. Se o resultado servir, grave estudo e ficha na Fase 7.

## 7. Usuário ausente

Tarefa agendada, outro agente ou "sem perguntas" no pedido: assuma o `modo_sugerido`, presença = sozinha e **escreva as suposições** no brief. Responda direto se o pedido for um fato simples.
