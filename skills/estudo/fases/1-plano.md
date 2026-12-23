# Fase 1: Plano (`plan.md`)

1. **Arquivos da pessoa primeiro.** Se o pedido indicar arquivos ou pastas, cubra o conteúdo inteiro, item por item, antes das lacunas. O objetivo escrito pela pessoa define a prioridade. Tema excluído por ela fica fora. No relatório, mostre a cobertura.
2. **Perfil da pergunta** (decide como quebrar; errar aqui é falha silenciosa):

| Perfil | Sinal | Decomposição |
|---|---|---|
| Factual | "qual, quando, quanto" | subperguntas planas e independentes |
| Em camadas | "X dado Y", depende de um fato antes | nível 1 primeiro; o que ele achar afia as consultas do nível 2 (marque `nivel: 2` e mande na onda 2) |
| Comparativa | "A vs B", "melhor" | matriz de eixos comuns; uma consulta de oposição por candidato ("problemas com A") |
| Panorama | "o que existe", "estado da arte" | por categoria + fronteira + periferia; mais batedores, menos profundidade |
| Verificação | "é verdade que" | afirmação atômica → origem → contra-evidência |

   Em dúvida entre dois perfis, `jev_decide` com os dois como candidatos.
3. Preencha a tabela de status do `plan.md`. Ela é o estado para retomar:

| id | subpergunta | status | claims esperadas | o que a derrubaria | que fonte prova | lentes | camadas |
|---|---|---|---|---|---|---|---|
| P1 | ... | aberta | ... | ... | ... | praticante, cético | L1, L2 |

   Status só `aberta`, `respondida` ou `lacuna`. **Lentes** são etiqueta (praticante, acadêmico, cético, mercado, historiador; Profunda+: fronteira, periferia, primária), nunca um agente por lente. Camada de partida: `source-hierarchy.md` §1.
4. **Parada por cobertura:** cada claim esperada com fonte e trecho, ou lacuna declarada com o que foi tentado. Secundário: duas ondas seguidas com ≤2 fontes novas. Antes de `respondida`: 1 fonte primária (ou lacuna declarada) e "o que derrubaria" respondido.
4a. **Estilingue (o que já se sabe):** `memoria.py busca` + `memoria.py ligar` nos estudos parecidos (inclui estudos antigos sem claims, pelas tabelas de raw/). Grave `E/ja-sabido.md` com: já sabido, repetido e perguntas abertas antigas. Subpergunta só sobre o que é novo ou ficou aberto; o briefing dos batedores leva a lista e o aviso "só repetir o já sabido não conta como fonte nova".
4b. **Alinhamento pelo Jev (obrigatório antes de batedor):** `jev_tools.py alinhamento --pedido-file <pedido> --plan E/plan.md`. Confere nos dois sentidos: cada parte do pedido tem subpergunta, e cada subpergunta serve ao pedido. `ok=false`: corrija o plano ou pergunte à pessoa. Sem Jev: a pessoa vê o plano.
5. **Portão do plano:** mande à pessoa 1–2 linhas sobre o que entra e o que fica fora. Profunda+: 5–8 linhas com perfil, subperguntas e camadas, **editável** (a pessoa pode cortar, trocar ou acrescentar; é o antídoto para "perguntou e a pessoa parou de revisar"); espere o ok se ele estiver presente (presença 1), senão siga. Corrigir o plano antes de executar é a alavanca mais barata de qualidade.
6. Padrão+: `gate.py decisao --fase 1 --decisao "perfil X, N subperguntas" --porque "..." --evidencia plan.md`.

**Pronto quando:** `plan.md` com a tabela e o perfil; pessoa avisada.
