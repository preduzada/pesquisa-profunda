# Autonomia: usuário ausente, perguntas com prazo, modo sozinho, cota

Use quando o usuário pode sumir no meio da pesquisa. Script: `scripts/autonomia.py` (`--help`, `--selftest`). Conclusão de cada uso: a pesquisa continua sozinha dentro das regras, ou pausa com o progresso salvo.

## 1. Presença (parte do cartão da Fase 1)

- **1 Estou aqui, pode me perguntar.** Sem prazo e sem timer: espere a resposta. Se o app tiver notificação (`PushNotification`), use uma vez.
- **2 Vá sozinho até o fim.**
- **3 Escolha por mim (★ recomendado).** Pergunte, mas siga sozinho se o usuário sumir por 15 min, ou se a janela de 5 h do plano estiver a até 30 min de renovar.

Sem resposta vale 3. Tarefa agendada é 2, sem perguntar.

## 2. Pergunta com prazo

Duas rotas; a Fase 1 (`recepcao.md` §3) escolhe qual.

**Nativa** (`askUserQuestionTimeout` = `60s`, `5m` ou `10m` no `settings.json`, sessão em primeiro plano): `AskUserQuestion` fecha sozinho ao vencer, envia o que já estava marcado e avisa que o usuário pode estar ausente. Trate como presença 3: siga os ★ e escreva as suposições no brief. Não use `autonomia.py timer` junto.

**Texto + timer** (sem a configuração, sessão em segundo plano, Remote Control ou leitor de tela):
1. `python scripts/autonomia.py pergunta --sessao <sessão>` e guarde o id.
2. Mande a pergunta em texto, com a opção recomendada marcada.
3. Rode `python scripts/autonomia.py timer --min 15` **em segundo plano** (o Claude Code avisa quando termina) e encerre o turno.
4. Usuário respondeu: `autonomia.py respondida --sessao <sessão> --disp aqui|sozinha|escolhe`.
5. Timer terminou: `autonomia.py venceu --sessao <sessão> --id <id>`. `venceu` false: ignore o timer. `venceu` true: use as opções recomendadas e escreva as suposições no brief.

## 3. Ao entrar em sozinho

Com o usuário presente, se o app permitir, peça o modo de permissão `auto` (**nunca** `bypassPermissions`); o aviso de permissão precisa dele, então não peça depois de o prazo vencer. Se houver a ferramenta, peça também que o computador não durma. **Modo em sozinho:** o escolhido no cartão ou, sem resposta, o `modo_sugerido`; sem OK extra.

**Sozinho, nunca:** gastar crédito pago de terceiro (Apify, TinyFish, Parallel Task, geradores de mídia), fazer login, publicar ou escrever fora do estudo. Trave só o ponto afetado, registre em `gaps.md` e siga. No fim, avise a conclusão (notificação, se houver).

## 4. Checar a cota a cada fase (presença 2 e 3)

Se o app mostrar o uso do plano, leia-o e rode:

`python scripts/autonomia.py checar --sessao <sessão> --p5h <n> --psem <n> --reseta-min <n>`

- `sozinha` true na presença 3: vale como entrar em sozinho; avise em uma linha.
- `armar_timer` true: rode `autonomia.py timer --ate <hora de renovação>` em segundo plano, uma só vez. Se a cota acabar no meio, ele retoma depois da renovação.
- `acao` `pausar` (só na presença 3): salve o progresso na tabela de status do `plan.md` e encerre o turno. Na presença 2 a janela pode esgotar. `concluir`: limite semanal perto; sintetize o que tem e registre as lacunas.

Sem leitura de uso disponível, pule esta seção. Depois de pausa ou compactação, releia `plan.md` antes de seguir.
