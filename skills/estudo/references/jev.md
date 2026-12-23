# Jev como camada de decisão barata (AS_OF 2026-12-05)

Fontes: docs oficiais `docs.typesafe.ai` (models, changelog, model-jaggedness, cookbooks), `typesafe.ai/pricing`, exa.ai/blog/exa-decisions, LangChain, LiteLLM, MLflow, Datadog. Rótulos: [F] fato com fonte, [I] inferência, grau A–E.

Jev é **opcional**: sem `TYPESAFE_API_KEY` ou sem rede, tudo degrada para regra local e Haiku (`escalar=true`) e o fluxo segue.

## O que é e o que não é
- Modelo "System One": recebe `state` (texto) + perguntas tipadas e devolve **Choice** (opção + probabilidades + confiança), **Score** (nota em níveis ordenados) ou **Noul** (probabilidade de sim). **Não gera texto, não raciocina em voz alta, não calcula** [F, A].
- API: `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer <chave>`, JSON `{model, state, questions}`. Várias perguntas por requisição rodam em paralelo (o state é cobrado uma vez) [F, A]. Modelo atual **`jev-1.14.0`** (14/10/2026; `jev-latest` e `jev-preview` apontam para ele): melhor multilíngue, tipo Box e imagens no state. **Fixe a versão** ao calibrar limiares e registre o campo `model` de cada resposta no ledger. Contexto 64k por pedido e 32k por pergunta (262k com o header `TypeSafe-Danger-Zone-Long-Context: true`, mais lento e menos preciso: não use em página inteira). US$ 0,042 por Mtok de entrada, saída grátis; 429/529 pedem recuo [F, A]. Chave só em `TYPESAFE_API_KEY`.
- Velocidade e custo: mediana ~127 ms e ~US$ 0,000032 por classificação (LiteLLM, grau B); latência declarada de 150–500 ms (jev-mcp). "200x mais rápido, 400x mais barato" é alegação da empresa (grau C). Economia total do sistema: grau D; **meça**.

## Padrão de ponta
**Jev decide, código aplica limiar, LLM só no que sobrou.** Variantes validadas:
1. **Roteador de modelo**: tier certo em 95% vs 73,75% do Haiku, 80 casos com rótulos do próprio autor (grau B). O ganho vem da estrutura grossa: mantenha o Jev só nas tarefas **sem papel fixo** (papel da tabela de `agents.md` já define o modelo). → `jev_tools.py route`.
2. **Juiz barato com faixa incerta escalada** (MLflow): faixa 0,2–0,8 vai a um segundo juiz (grau B/C). → `jev_tools.py claim`, que **só prioriza** a fila do auditor.
3. **Cascata e classificação de passagens**: relevância <0,45 exclui, >0,55 inclui, injeção ou contradição >0,70 isola. → `jev_tools.py triage`.
4. **Fan-out especulativo**: todas as perguntas num pedido só; o código ignora o irrelevante. **Gate de confiança por risco**: ação barata aceita 0,6; cara exige 0,85+. A Exa sugere o mesmo: agir acima de 0,8, descartar abaixo de 0,2, o meio vai a humano ou a outro laço.

## Regras de uso (jaggedness do 1.14, doc oficial)
Leitura **literal** (escreva a condição exata; critérios por opção); **não conta, não faz matemática, não compara datas** (extraia partes, compare em código); sem indireção nem dupla negação; **estado enxuto** (só o trecho que a pergunta precisa); a **ordem das opções** do Choice influencia (tende à primeira); texto adversarial move a resposta; uma pergunta por julgamento, sem "ou"; nomes de opção descritivos. Falha de API é **erro**, nunca "não".

## Integração aqui
- Instalado: SDK oficial `typesafe-sdk` 0.7.5 (HTTP puro como reserva); hooks `jev_hook.py` (`agent`, `reduce`); MCP da comunidade `jev` (`@jkudish/jev-mcp`) **fixo em 0.14.7**; skill oficial `typesafe@typesafe-ai`. O 0.15.0 existe (20/11/2026): só suba depois de ler o diff (sem `child_process`, só hosts TypeSafe). Pacote de um mantenedor, "early software".
- **Os hooks só agem em chat com a skill invocada ou com `/jev`** (flag `~/.claude/jev-sessao/<sessão>.ativo`); `/jev-off` desliga. Hook de skill não roda em subagente. São fail-open.
- **Não instalado de propósito:** `jev-router` (redireciona o Claude Code por `ANTHROPIC_BASE_URL`, o vetor do ataque de 2026-10-22; token OAuth passaria pelo proxy). Plugins globais de compactação também não.
- Medir: `jev.py stats` e `~/.claude/jev-decisoes.jsonl`.

## Limites de segurança [F]
- Injeção: recall 82,9% e precisão 99,66% em 12.295 amostras (Datadog), mas cai para 3,88% quando o texto redefine as "regras". **Primeira linha, nunca barreira.** Sinal ≥0,35 vai para quarentena; ausência de sinal não libera nada. O trecho vem da web, que o atacante controla.
- Calibração: pergunta de "política sua" erra (44,7% de acerto com P média 0,74 quando o critério não está no texto). Dê critérios explícitos e meça. Sem número publicado para português: monte ~100 itens rotulados em português antes de afrouxar qualquer limiar.
- **O 78,7 do LLM-AggreFact é da versão 1.13, enviado pela própria TypeSafe**; o 1.14 não tem entrada. Não cite como prova forte de que o Jev serve de verificador de suporte. Estresse independente (arXiv 2610.08675): "mesmo número, papel errado" passa; por isso números são conferidos em código.

## Privacidade (TypeSafe) [F]
Não treina com o Input; retenção "pelo tempo razoavelmente necessário", sem prazo em dias; hospedagem nos EUA; retenção zero só no plano Custom. **Dado de saúde, diário, finanças ou de terceiros não vai ao Jev**, salvo se a pessoa autorizar nesta conversa. Segredos (chaves, tokens, senhas, cookies) nunca vão: um scanner local barra. Mande o trecho mínimo (também melhora a acurácia).

## Como usar nesta skill
| Onde | Ferramenta | Decisão em código |
|---|---|---|
| Fase 0: modo e lacunas | `jev_tools.py intake` | Confiança <0,55 sobe 1 nível; alto risco ≥0,7 no mínimo Padrão; contestado ≥0,7 sobe 1; **a pessoa escolhe o modo**; sugestão de confiança baixa nunca decide. Medir a concordância Jev × regra local; ≥90% igual, a regra local basta |
| Fase 3: elenco | `jev_tools.py roster` | Agrupa perguntas por papel; dificuldade ≥1,4 vai a esforço `high`; Haiku nunca lê fonte densa |
| Entre ondas | `jev_tools.py gaps` | Jev responde só "respondida ≥0,75" e "conflito <0,5"; **"fonte forte" é regra local** (tier por domínio, TLD, DOI), não Choice do Jev |
| Fase 4: ler | `jev_tools.py trechos` | responde ≥0,75 e completo ≥0,7: use o trecho; valor <0,6 e responde <0,3: pule; resto: leia a seção. `pular` também exige `contem_resposta` baixo (Noul já embutido) |
| Fases 2–3: resultados | `jev_tools.py triage --tema --in` | injeção ≥0,35: quarentena; relevância ≥0,8 e spam <0,4: mantém; ≤0,2 ou spam ≥0,9: descarta; resto: Haiku. Descarte só vale após o modo sombra; antes disso é "rebaixar" e guardar o item |
| Fase 3: modelo | `jev_tools.py route --task` | só em tarefa sem papel fixo; confiança <0,8 sobe um degrau; nunca desce no meio da tarefa |
| Fase 5: afirmação × trecho | `jev_tools.py claim` | **só ordena e prioriza**; nunca dispensa o auditor. Centrais passam sempre pelo Opus cego; as óbvias entram na amostra de 10–15% |
| Fronteira de decisão | segunda rodada com **opções em ordem invertida** (manual: o script ainda não faz) | divergência vai ao Haiku ou à pessoa; custo marginal |

**Saíram do Jev (agora regra local):** dispensar auditor por `claim`; Choice de tier de fonte; "fonte forte" dentro de `gaps`. Tier de fonte por domínio/TLD/DOI primeiro; `desconhecida` vai ao leitor. Deduplicar afirmações: similaridade lexical e números por regex; `jev_compare` só no par de fronteira (contradição vira `disputado`); sem benchmark, grau E até medir.

**Modo sombra** (manual; o script ainda não automatiza) para qualquer limiar de descarte novo: o Jev decide e grava, nada é descartado, até ≥30 decisões gravadas e 20 revisadas uma vez por você (critério de volume, não de tempo: a pessoa pesquisa de forma esporádica). Depois disso o limiar vale.

## Medir a economia [I]
Custo Jev por 1.000 decisões = `tokens_in × 0,000042` US$ (`jev.py stats`). Antes de confiar: 100–200 itens rotulados **por você**, `jev-1.14.0` fixo, comparados com (a) regra local, (b) Haiku, (c) fluxo atual. A métrica é **custo por decisão correta**, não preço por token; teste também ~20 frases adversariais.

## Lacunas
Sem benchmark de dedup de afirmações nem de tier de fonte; sem número em português; economia sistêmica grau D; sem SOC 2/ISO nem lista de subprocessadores verificados.
