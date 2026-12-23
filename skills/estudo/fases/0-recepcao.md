# Fase 0: Recepção (uma mensagem, não uma bateria)

Detalhes em `references/recepcao.md` (cartão, canal, brief) e `references/autonomia.md` (presença).

0. **Preflight (regra 9):** `session_connectors_status` → arquivo → `preflight.py --status-file <arq> --modo <★ provável> --consertar`. MCP da pessoa que só ele religa: peça `/mcp` → Reconectar **na mesma mensagem do cartão**, e não busque nada até o preflight dar `ok`. Não deu: cancele e avise.
1. Aja no aviso de `Ambiente:` (o conserto é o comando que a própria linha mostrar, com OK). Login e chave são da pessoa: passo a passo; nunca digite nem peça senha.
2. Grave o pedido em arquivo (nunca interpole no comando) e rode `jev_tools.py intake --pedido-file <arq> --sessao <SESSAO>`. Leve as perguntas que ele devolve para **caixas** (`AskUserQuestion`, regras em `recepcao.md` §4): só as lacunas (0–3), o modo com a consequência de cada um e, por último, "Quer mandar mais algo?". Relâmpago: uma caixa só ("Fato simples: respondo direto?").
3. Com a resposta: `jev_tools.py definir-modo --sessao <SESSAO> --modo M` e `jev_tools.py brief ... --out <estudo>/brief.md` (repassado literal aos agentes). Todo `gaps` leva `--sessao <SESSAO>`.
4. Relâmpago para aqui: busque (Brave serial com `budget.py use brave`), abra 1 fonte primária, responda com fonte e data, e ofereça subir o modo.
5. `kb.py new "<tema>" --mode M --as-of AAAA-MM-DD` (imprime a pasta do estudo, `E` daqui em diante), conectores, Docker, `budget.py status brave|firecrawl`.
5b. **Perguntas que valem a pena** (EVPI: menos e melhores, com parada). Pergunte só o que mudaria a busca, nesta ordem: escopo → termos/jargão → preferência de fonte. Clarificação ruim piora o resultado em 1 de cada 5 tarefas: na dúvida, vire premissa escrita no brief, não pergunta. Nunca invente o que a pessoa não disse; marque como flexível.
6. **Memória antes de buscar**: `memoria.py busca --raiz <KB> "<termos>"` e `memoria.py licoes --raiz <KB> --tema "<tema>"`. Afirmação já verificada e não `VELHO` entra no brief como "já coberto" (cite o estudo). Lições vão para o `plan.md`. Pergunte à pessoa só o que a base não responde.
7. Padrão+: `gate.py decisao --estudo E --fase 0 --decisao "modo M" --porque "<palavra da pessoa ou ★>"`.

**Pronto quando:** modo definido, `brief.md` gravado, `AS_OF` fixado, estudo criado, memória consultada.
