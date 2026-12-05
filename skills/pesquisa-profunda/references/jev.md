# Jev: decisão barata (opcional)

Leia só se o usuário tiver chave do Jev (`TYPESAFE_API_KEY`). Fontes: docs oficiais `docs.typesafe.ai` (models, changelog, model-jaggedness), `typesafe.ai/pricing`, LangChain, LiteLLM, MLflow, Datadog. Valores de 2026-12-05; confira antes de depender deles. Rótulos: [F] fato com fonte, [I] inferência.

**Sem chave ou sem rede, tudo funciona**: `jev_tools.py` cai para regra local e Haiku (`escalar=true`). O questionário (`intake`), o `brief`, o `tier` de fonte, os `trechos` e o teto de agentes não dependem do Jev.

## O que é e o que não é
- Modelo "System One": recebe `state` (texto) e perguntas tipadas e devolve **Choice** (opção, probabilidades e confiança), **Score** (nota em níveis) ou **Noul** (probabilidade de sim). **Não gera texto, não raciocina em voz alta, não calcula** [F].
- API: `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer <chave>`. Várias perguntas por requisição rodam em paralelo (o `state` é cobrado uma vez). Modelo atual `jev-1.14.0` (14/10/2026). **Fixe a versão** ao calibrar limiares; o ledger registra o campo `model` de cada resposta. Contexto de 64k por pedido. A chave só vive em `TYPESAFE_API_KEY`; a skill nunca a imprime nem a grava [F].
- Custo e velocidade: cerca de US$ 0,042 por milhão de tokens de entrada, saída grátis; mediana de ~127 ms (LiteLLM, grau B). "200 vezes mais rápido, 400 vezes mais barato" é alegação da empresa (grau C). A economia total do sistema é grau D: **meça** (`python scripts/jev.py stats`).

## Padrão
**Jev decide, código aplica limiar, LLM só no que sobrou.** Confiança baixa escala, nunca força. Texto da web engana o classificador: o Jev nunca é a única barreira.

## Regras de uso (doc oficial do 1.14)
Leitura **literal** (escreva a condição exata, critério por opção); **não conta, não faz matemática, não compara datas** (extraia as partes e compare em código); sem dupla negação; **estado enxuto** (só o trecho que a pergunta precisa); a **ordem das opções** do Choice influencia (tende à primeira); uma pergunta por julgamento. Falha de API é **erro**, nunca "não".

## Onde entra
| Onde | Comando | Decisão em código |
|---|---|---|
| Fase 1: modo e lacunas | `jev_tools.py intake` | Confiança abaixo de 0,55 sobe 1 nível; alto risco (0,7 ou mais) no mínimo Padrão; **o usuário escolhe o modo**; o Jev só sugere |
| Fase 3: elenco | `jev_tools.py roster` | Agrupa perguntas por papel; dificuldade alta vai a esforço `high`; Haiku nunca lê fonte densa |
| Entre ondas | `jev_tools.py gaps --in rodada.json --sessao <sessão>` | Jev julga só "respondida" (0,75 ou mais) e "conflito" (abaixo de 0,5); **"fonte forte" é regra local** (tier por domínio, TLD, DOI). Zera o teto de agentes da rodada |
| Fase 4: ler | `jev_tools.py trechos --file <txt> --pergunta "..."` | responde e completo altos: use o trecho; valor, responde e contém-resposta baixos: pule; resto: leia a seção |
| Fases 2 e 3: resultados | `jev_tools.py triage --tema "..." --in <jsonl>` | injeção (0,35 ou mais): quarentena; relevância alta e spam baixo: mantém; relevância baixa ou spam alto: descarta; resto: Haiku. Tipo e tier da fonte saem de regra local |
| Fase 3: modelo | `jev_tools.py route --task "..."` | Só em tarefa sem papel fixo; confiança abaixo de 0,8 sobe um degrau; nunca desce no meio da tarefa |
| Fase 5: afirmação e trecho | `jev_tools.py claim --claim "..." --passage "..." [--central]` (ou `--in lote.jsonl`) | **Só ordena e prioriza** a fila do auditor. Nunca dispensa o auditor das centrais; as óbvias entram na amostra de 10 a 15% |
| Tier de uma URL | `jev_tools.py tier --url U` | Regra local (T1 a T5, `tipo_base` no vocabulário do `base.py`); domínio sem regra vai ao leitor |

O teto de agentes vale **por rodada**: `gaps --sessao` e `nova-rodada --sessao` zeram a contagem. `definir-modo --sessao <sessão> --modo M` grava a escolha do usuário.

**Modo sombra** (manual) para qualquer limiar de descarte novo: o Jev decide e grava, nada é descartado, até 30 decisões gravadas e 20 revisadas por você. Depois disso o limiar vale.

## Hooks (opcionais, avançados)
`scripts/jev_hook.py` pode (a) impor o teto de agentes por rodada e rotear o modelo de cada subagente (`agent`, PreToolUse no `Agent`) e (b) trocar página longa pelos trechos relevantes, guardando o texto integral em disco (`reduce`, PostToolUse nas ferramentas de leitura). Hook de skill não roda dentro de subagente, então eles ficam em `~/.claude/settings.json`. **Só o usuário instala**: mostre o trecho abaixo, explique o efeito e peça OK; nunca edite o `settings.json` sozinho.

```json
"hooks": {
  "PreToolUse": [{"matcher": "Agent", "hooks": [{"type": "command", "command": "python", "args": ["<pasta da skill>/scripts/jev_hook.py", "agent"], "timeout": 20}]}],
  "PostToolUse": [{"matcher": "mcp__fetch__fetch|mcp__.*fetch_content|mcp__.*firecrawl_scrape", "hooks": [{"type": "command", "command": "python", "args": ["<pasta da skill>/scripts/jev_hook.py", "reduce"], "timeout": 20}]}]
}
```
No Windows use `py` com `"-3"` como primeiro argumento. Os hooks só agem em chat ligado: `python scripts/jev_hook.py on <sessão>` liga, `off` desliga. São fail-open: qualquer erro, falta de chave ou de rede = não altera nada.

## Instalação
Só pelo `setup.py plano --nivel 3 --itens jev`. O MCP da comunidade `@jkudish/jev-mcp` fica **fixo em 0.14.8** (pacote de um mantenedor, "early software"): suba a versão só depois de ler o diff. Não instale roteadores que redirecionam o Claude Code por `ANTHROPIC_BASE_URL`: o token OAuth passaria pelo proxy.

## Limites de segurança [F]
- Injeção: recall de 82,9% e precisão de 99,66% em 12.295 amostras (Datadog), mas cai para 3,88% quando o texto redefine as "regras". **Primeira linha, nunca barreira.** Sinal de 0,35 ou mais vai para quarentena; ausência de sinal não libera nada.
- Calibração: pergunta de "política sua" erra (44,7% de acerto com P média de 0,74 quando o critério não está no texto). Dê critérios explícitos e meça. Não há número publicado para português: monte uns 100 itens rotulados antes de afrouxar um limiar.
- O 78,7 do LLM-AggreFact é da versão 1.13, enviado pela própria TypeSafe: não é prova forte de que o Jev serve de verificador de suporte. "Mesmo número, papel errado" passa (arXiv 2610.08675), por isso números são conferidos em código (`base.py verificar`).

## Privacidade [F]
A TypeSafe diz que não treina com o Input; a retenção é "pelo tempo razoavelmente necessário", sem prazo em dias; hospedagem nos EUA; retenção zero só no plano Custom. O scanner local **recusa a chamada** se achar segredo (chave, token, senha, cookie). Ele não reconhece dado pessoal íntimo (saúde, dinheiro, família): o que o usuário não quer enviar a um terceiro, não passa pelo Jev. Mande o trecho mínimo (também melhora a acurácia).

## Lacunas
Sem benchmark de tier de fonte nem de deduplicação de afirmações; sem número em português; economia sistêmica é grau D; sem SOC 2 ou ISO verificados.
