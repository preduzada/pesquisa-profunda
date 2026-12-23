---
name: aula
description: Aula curta da S✰phia numa página do navegador, com voz, desenho e perguntas (versão leve, sem programa instalado). Use quando pedirem aula, "me ensina", digitarem /aula <tema> ou aceitarem uma aula oferecida. Pode oferecer em uma linha quando a pessoa travar num conceito; nunca crie sem o sim.
argument-hint: <tema da aula>
---

# Aula da S✰phia (versão leve)

Siga primeiro as regras de escrita da pessoa (CLAUDE.md, skills de escrita).

1. Fato que muda, número, saúde, dinheiro ou lei: confira numa fonte antes.
2. Copie `modelo.html` (nesta pasta) para `aulas-sophia/<id>.html` na pasta de trabalho e troque só o bloco `AULA`:
   - `titulo`, `cenas`: de 6 a 10. Cada cena tem `fala` (até 2 frases curtas, como conversa), `rotulo` (1 a 3 palavras que estão na fala) e `desenho` (um SVG simples `viewBox="0 0 400 260"`, traço `#0c1626`, cores `#ffd23f #4aa3ff #7bd88f #ff7b7b #f4f7fb`; é o desenho que explica, com pouco ou nenhum texto).
   - `pergunta` em 1 ou 2 cenas: `{"texto": "...", "opcoes": ["...","...","..."], "certa": 1, "porque": "..."}`.
3. Molde: gancho em forma de pergunta → analogia do dia a dia (cada objeto com um papel só) → o termo certo → exemplo → pergunta → resumo que responde ao gancho. De 1 a 3 minutos.
4. Escape: o bloco é JSON dentro de `<script type="application/json">`; não escreva `</script` nele.
5. Abra o arquivo no navegador (`start` no terminal) e diga: título, duração e "se tiver dúvida, me pergunta aqui".
