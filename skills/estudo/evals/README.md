# Evals de regressão do /estudo

Cada caso é uma pergunta já estudada, com gabarito conferido à mão. Depois de mudar a skill, rode o caso no modo indicado e compare:

1. `gate.py conferir` tem de dar APROVADO.
2. Cada item de `deve_conter` tem de aparecer na "Resposta em 60 segundos" ou em "Achados" (mesma ideia, não mesmas palavras).
3. Nenhum item de `nao_pode_afirmar` pode aparecer como achado (só em Divergências, se for o caso).
4. Anote custo (tokens dos subagentes) e tempo; compare com `referencia`.

Os casos ficam em `casos.jsonl`, um por linha.
