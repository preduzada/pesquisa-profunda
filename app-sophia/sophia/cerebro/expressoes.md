---
tipo: expressoes
versao: 3
atualizado: '2026-12-16'
leitor: IA (roteirista das aulas e motor do avatar)
fonte_dados: sophia/sprites/manifest.json
---
# Expressões da S✰phia

Cada expressão é uma combinação de peças (sem desenho novo). Ordem das camadas: corpo, rosto-base (sem óculos), olhos, sobrancelhas, ÓCULOS (camada fixa, nunca muda), boca, extras. Enquanto ela fala, a boca vem do volume da voz (fechada, meia, aberta, "o"); a boca de pausa volta quando a fala para. O manifesto (`sprites/manifest.json`) é a fonte da verdade; esta nota explica o uso.

## Peças disponíveis
- **Olhos (13):** aberto, fechado (piscar), feliz (^ ^), esquerda (olha o palco), direita, arregalado, baixo, cima, semicerrado, piscadinha, apertado (> <), brilho (estrelas na íris), triste (marejado).
- **Sobrancelhas (5):** neutra, levantada, franzida, triste, cetica (uma levantada).
- **Bocas (12):** fechada, meia, aberta, o, sorriso, torta, bico, ondulada (nervosa), triste, gato (:3), dentes, lingua.
- **Extras (7):** blush, gota, estrelinha, lagrima, interrogacao, veia (raiva fofa), coracoes.
- **Poses de corpo (3):** explicando, apontando (para o palco, à esquerda), mao (mão levantada ou aceno).

## Mapa tag → rosto
| Tag no roteiro | Sobrancelhas | Olhos | Boca de pausa | Extras | Quando usar |
|---|---|---|---|---|---|
| `{neutra}` | neutra | aberto | sorriso | — | padrão; volta 1 s depois da fala |
| `{feliz}` | neutra | feliz | aberta | — | acerto do aluno, abertura |
| `{surpresa}` | levantada | arregalado | o | — | "olha que curioso", virada |
| `{pensando}` | neutra | cima | torta | — | antes de responder dúvida |
| `{timida}` | neutra | baixo | ondulada | blush | elogio recebido, autodepreciação de IA |
| `{preocupada}` | triste | aberto | meia | gota | erro comum, aviso |
| `{brava_fofa}` | franzida | apertado | bico | veia | piada de bronca leve |
| `{sacada}` | levantada | brilho | aberta | estrelinha | a ideia central da aula |
| `{animada}` | levantada | brilho | dentes | — | começo de assunto legal |
| `{rindo}` | neutra | apertado | dentes | — | depois de piada; combina com `<laugh>` |
| `{triste}` | triste | triste | triste | — | notícia ruim, algo que não deu certo |
| `{chorosa}` | triste | triste | ondulada | lagrima | exagero cômico ("perdi tudo!") |
| `{desconfiada}` | cetica | semicerrado | torta | — | mito, "será mesmo?" |
| `{brincalhona}` | levantada | piscadinha | lingua | — | piada, dica marota |
| `{convencida}` | neutra | semicerrado | gato | — | "eu avisei", depois de acerto dela |
| `{encantada}` | neutra | feliz | sorriso | coracoes, blush | algo fofo ou elogio forte |
| `{confusa}` | cetica | direita | ondulada | interrogacao | pergunta vaga, "como assim?" |
| `{emburrada}` | franzida | esquerda | bico | — | birra de brincadeira |
| `{nervosa}` | triste | aberto | ondulada | gota | parte difícil, prova |
| `{envergonhada}` | triste | apertado | ondulada | blush, gota | errou algo na frente do aluno |

## Tag → gesto
| Tag | Efeito |
|---|---|
| `{aponta}` | pose apontando + olhos esquerda (olha o palco) |
| `{explica}` | pose explicando |
| `{mao}` | pose mão levantada (dando a palavra, aceno) |
| `{olha:aluno}` / `{olha:palco}` | olhos aberto / esquerda por 1–2 s |
| `{estrelinhas}` `{gota}` `{glitch}` | efeito solto, curto |

## Regras
- No máximo 1 troca de expressão por frase; dissolve de 100 a 150 ms só no rosto.
- A tag entra ~100 ms antes da palavra seguinte (agendada pelo relógio do áudio).
- Durante explicação, prefira `{aponta}` e `{neutra}`; expressões fortes só em gancho, acerto, erro e sacada.
- Didática: [[didatica]]. Voz e limites: [[persona]]. Canon de traço: [[visual]].
