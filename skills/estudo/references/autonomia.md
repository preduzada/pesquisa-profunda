# Autonomia: disponibilidade da pessoa, perguntas com prazo, modo sozinha, cota

Use quando a pessoa pode sumir no meio da pesquisa. Script: `scripts/autonomia.py` (`--help`). Conclusão de cada uso: a pesquisa continua sozinha dentro das regras, ou pausa com o progresso salvo.

## 1. Presença (parte do cartão da Fase 0)

Opções, com `get_usage` já lido para mostrar a janela de 5 h:
- **1 Estou aqui, pode me perguntar.** Sem prazo e sem timer: espere a resposta e use `PushNotification` uma vez.
- **2 Vá sozinha até o fim.**
- **3 Escolha por mim (★ recomendado).** Pergunte, mas siga sozinha se a pessoa sumir por 15 min ou se a janela de 5 h estiver a até 30 min de renovar.

Sem resposta vale 3. Tarefa agendada é 2, sem perguntar.

## 2. Pergunta com prazo

Caixa sempre que a ferramenta existir (`recepcao.md` §4); a rota de texto é reserva.

**Nativa** (`askUserQuestionTimeout` = `60s`, `5m` ou `10m` no `settings.json` da pessoa, sessão em primeiro plano): `AskUserQuestion` fecha sozinho ao vencer, envia o que já estava marcado e avisa que a pessoa pode estar ausente. Trate como presença 3: siga os ★ e escreva as suposições no brief. O prazo máximo é 10 min. Não use `autonomia.py timer` junto.

**Texto + timer** (sem a configuração, sessão em segundo plano, Remote Control ou leitor de tela):
1. `python scripts/autonomia.py pergunta --sessao ${CLAUDE_SESSION_ID}` e guarde o id.
2. Mande a pergunta em texto, com a opção recomendada marcada.
3. Rode `python scripts/autonomia.py timer --min 15` em segundo plano e **encerre o turno**.
4. A pessoa respondeu: `autonomia.py respondida --sessao ${CLAUDE_SESSION_ID} --disp aqui|sozinha|escolhe`.
5. Timer terminou: `autonomia.py venceu --sessao ${CLAUDE_SESSION_ID} --id <id>`. `venceu` false: ignore o timer. `venceu` true: use as opções recomendadas e escreva as suposições no brief.

A pergunta de religar conectores na Fase 7 segue a mesma regra de canal (sozinha: só texto no fim do relatório, sem timer).

## 3. Ao entrar em sozinha

Com a pessoa presente, peça `set_session_permission_mode` em `auto` (**nunca** `bypassPermissions`); o card precisa dela, então não peça depois de o prazo vencer. Peça também `request_keep_awake`, porque o PC dormindo para tudo.

**Modo em sozinha:** o escolhido pela pessoa no cartão ou, sem resposta, o `modo_sugerido` do Jev. Sem OK extra.

**Sozinha nunca:** gastar crédito pago de terceiro (Apify, TinyFish, Parallel Task, geradores; o Jev pode), fazer login, publicar ou escrever fora do estudo. Trave só o ponto afetado, registre em `gaps.md` e siga. No fim, `PushNotification` com a conclusão.

## 4. Checar a cota a cada fase (presença 2 e 3)

Leia `get_usage` e rode:

`python scripts/autonomia.py checar --sessao ${CLAUDE_SESSION_ID} --p5h <n> --psem <n> --reseta-min <n>`

- `sozinha` true na presença 3: vale como entrar em sozinha; avise em uma linha.
- `armar_timer` true: rode `autonomia.py timer --ate <resetsAt>` em segundo plano, uma só vez. Se a cota acabar no meio, ele retoma depois da renovação.
- `acao` `pausar` (só na presença 3): salve o progresso no estudo (tabela de status do `plan.md`) e encerre o turno. Na presença 2 a janela de 5 h pode esgotar. `concluir`: limite semanal perto; sintetize o que tem e registre as lacunas.

Depois de pausa ou compactação, releia `plan.md` antes de seguir.
