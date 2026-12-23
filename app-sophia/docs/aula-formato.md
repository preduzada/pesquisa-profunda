---
tipo: referência de formato
leitor: IA (Claude que escreve aulas; agentes que mexem no palco ou no main)
formato: sophia-aula/1
atualizado: 2026-12-20
---

# Formato de aula da S✰phia (`sophia-aula/1`)

Uma aula é um JSON. O main gera o áudio de cada cena e os tempos de palavra; o palco (`ui-src/palco/`) desenha as cenas-modelo em cima desses tempos. Nenhum rebuild por aula: só JSON e, se precisar, imagens em `img/`.

Exemplo completo e válido: `aulas/exemplo-cache.json`. Copie a estrutura dele. Exemplo curto que usa a biblioteca pronta (fundos, ícones, foto real, transição, moldura e gestos): `aulas/primeira-aula/aula.json`.

## Passos para escrever uma aula

1. **Objetivo.** Uma frase que começa com "Ao final você..." e diz o que o aluno consegue fazer. Um conceito por aula.
2. **Molde** (didática). Duração alvo de 60 a 240 s:
   - `titulo`: gancho de 5 a 10 s (situação que o aluno reconhece) + objetivo falado e escrito.
   - Bloco 1 (45 a 75 s): uma ideia, em 1 a 3 cenas (`metafora`, `diagrama`, `numero`...). A analogia vem antes do termo.
   - `palavra`: define 1 a 3 termos logo depois da analogia que os explica. Se vier antes dela (pré-treino), só nomeia os termos, sem definir.
   - `pergunta` 1: recuperação ou previsão sobre o bloco 1.
   - Exemplo resolvido (`passos` ou `codigo`): correto, mas para antes do último passo e pergunta ("e na segunda visita?"); a fala seguinte mostra o passo.
   - Bloco 2 só em aula de 3 min ou mais; `pergunta` 2 mistura os blocos.
   - `recap`: 1 a 4 cartões + pedido "diga numa frase o que é X" + gabarito curto + revisão amanhã e em 1 semana.
   - Teto: 1 pergunta a cada 60 a 90 s; 0 a 1 em aula de 1 a 2 min; 2 em aula de 3 a 4 min.
3. **Roteiro** na voz da persona (`sophia/cerebro/persona.md`), com a skill `explicar-simples`: analogia do dia a dia primeiro, termo certo depois, frase de até 20 palavras (a maioria até 15), segunda pessoa.
4. **Sincronia.** Cada elemento entra na palavra que o nomeia: ponha `{mostra:<id>}` logo antes dessa palavra.
4b. **Analogia fixa e desenho coerente** (para quem tem TDAH a imagem fica mais que a fala):
   - Cada objeto da analogia tem um papel só na aula inteira. Se o mercado é o SSD, ele nunca vira "a internet". Ideia nova ganha objeto novo da mesma cena (ex.: "outra cidade" = internet) e a tela diz "mesma ideia, outra escala".
   - O desenho de um termo (`palavra`, cartão do `recap`) mostra o que o `feedback_certo` das perguntas ensina. Se a pergunta cobra "não achou no cache, vai na RAM", a FALTA é desenhada com a geladeira (RAM), nunca com o mercado (SSD), que é uma opção errada.
   - O validador (`lib/aula-formato.js`, `coerenciaDaAnalogia`) acusa os dois casos como aviso na entrega; corrija antes de mandar.
4c. **Ritmo e texto na tela** (retenção; ler uma coisa e ouvir outra ao mesmo tempo atrapalha). O validador (`ritmoDaAula` em `lib/aula-formato.js`) acusa cada regra como aviso:
   - **A tela mostra, a voz explica.** O texto escrito só rotula, com palavras que ela FALA naquela cena. Nada de frase escrita diferente da fala. Limites por item: rótulo, termo e nó 2 palavras; kicker, seta, cartão e `titulo` da abertura 3; `titulo` das outras cenas, passo, item e rótulo do número 4; texto do versus 5; `objetivo` 7; `definicao` 8. No máximo 14 palavras escritas por cena (a pergunta não conta). Base: princípios de redundância, coerência e sinalização de Mayer (a imagem com narração ensina mais que imagem, narração e texto juntos).
   - **A S✰phia conduz.** Ela abre e fecha a aula olhando para o aluno (`{olha:aluno}`), e em toda cena aponta, reage ou faz um gesto (`{aponta}`, `{surpresa}`, `{gesto:...}`). Um `{gesto:...}` ou `{sai}` pelo menos uma vez por minuto.
   - **Desenho no lugar de palavra.** Se dá para desenhar, desenhe (`desenho`, `icone`, `opcoes_desenho`, `pilhas`). O texto que sobra é o nome da coisa.
   - **Algo novo na tela a cada 4 a 7 s.** No máximo 18 palavras faladas (cerca de 7 s) sem um `{mostra}`, gesto, pose (`{aponta}`, `{mao}`, `{explica}`), `{estrelinhas}` ou `{chamada}`. A troca de cena conta. Expressão sozinha não conta: é sutil demais.
   - **Gancho nos primeiros 6 s.** A 1ª fala (sem contar a saudação "Oi!") traz uma pergunta ou surpresa que a aula só responde no fim (laço aberto). O recap fecha o laço ("Lembra do site que abria mais rápido?").
   - **Re-gancho (`{chamada}`) a cada 45 a 75 s.** Uma pergunta também conta. A primeira vai perto dos 30 s, onde os vídeos perdem mais gente. Junte a tag com uma frase de chamada curta que promete o próximo pedaço ("Agora vem o truque do site.", "Olha o tamanho da diferença.") e `{olha:aluno}`. No palco, `{chamada}` dá um zoom de 8%, um choque de 2 quadros e linhas de foco (0,6 s); com movimento reduzido, só as bordas escurecem. O avatar olha para o aluno.
   - **No máximo 1 `{chamada}` por cena e 30 s entre duas.** Chamada demais vira ruído e o cérebro se acostuma.
   - **Chamada por distração (automática, `ui-src/aula/sessao.js`).** Se a janela perde o foco com a aula andando, aos 20 s toca o som de aviso (funciona sem olhar a tela). Aos 60 s a aula pausa; ao voltar, o marcador "Paramos aqui" mostra o ponto e a barra mostra Continuar. Ouvir sem olhar por até 1 min continua valendo.
   - **Laço novo depois do pagamento.** Quando a aula responde o gancho, abra outro laço curto para o trecho seguinte ("E já já vem um hábito que deixa o PC mais lento...").
   - **Pedido de resposta espera.** Depois de "me diz numa frase", use `<long pause>` antes do gabarito.
   - **Curta.** De 2 a 4 min por aula (aviso acima de 240 s de fala); a atenção em vídeo cai depois de uns 6 min (Guo, Kim e Rubin, 2014, 6,9 milhões de sessões). Assunto maior vira duas aulas.
   - A legenda do palco já mostra de 2 a 4 palavras por vez, as mesmas que ela fala (estilo dos vídeos curtos).

5. **Conferir** (completo quando tudo passa):
   - O roteiro lido em voz alta soa como conversa: sem travessão, sem "não é X, é Y", sem lista de três adjetivos, sem palavra de propaganda. Siga também as regras de escrita da pessoa.
   - Cada `{mostra:x}` aponta para um elemento que existe na cena (tabela abaixo).
   - Zero aviso do validador: `sophia.py conferir <aula.json>` responde `ok`.
   - No máximo 2 tags `< >` por fala e 1 palavra em MAIÚSCULAS por frase.
   - Fato verificado. Número sem fonte vira "mais ou menos" ou sai.
6. **Entregar** com `sophia.py aula <aula.json>` (skill `aula`).

## Raiz

| Campo | Tipo | Regra |
|---|---|---|
| `formato` | string | sempre `"sophia-aula/1"` |
| `id` | string | kebab-case, só `a-z 0-9 -`; vira a pasta `~/.claude/sophia/aulas/<id>/` |
| `titulo` | string | curto; aparece na barra "<titulo>.bmp - Paint" |
| `objetivo` | string | uma frase "Ao final você..." |
| `duracao_alvo_s` | número | 60 a 240 |
| `cenas` | lista | em ordem; `id` único por cena |

## Cena

| Campo | Regra |
|---|---|
| `id` | único na aula (`c1`, `q1`...) |
| `tipo` | um dos 14 abaixo |
| `props` | depende do tipo (tabela) |
| `pose` | `explicando` \| `apontando` \| `mao` (pose base do avatar na cena) |
| `falas` | lista; o main faz UMA chamada de TTS por cena com todas as falas |
| `fundo` | **ponha em toda cena**: o lugar onde a fala acontece, um dos 29 de `sophia/presets/presets.json` (`sophia.py presets <assunto>` acha). Ele é vivo (chuva, vento, luz, profundidade) e sai de foco sozinho quando o primeiro elemento entra. Escolha pelo que está sendo dito, não pela beleza: dívida que cresce = `ondas-aero` (a onda), dinheiro guardado = `cofre-banco`. Troque de lugar quando o assunto troca; duas cenas seguidas no mesmo assunto ficam no mesmo lugar. Também aceita caminho de imagem da aula |

**Biblioteca pronta** (`sophia.py presets <assunto>` acha pelo tema; o validador avisa nome errado):
- `transicao: "tinta"` (campo da cena): uma pincelada cobre a tela no corte. Só em troca de bloco, 1 ou 2 por aula. Depois de `pergunta` ela é ignorada. Sem o campo, as cenas trocam num corte diagonal de quadro de mangá.
- `moldura` (em qualquer item com `desenho`, `icone` ou `imagem`): `monitor`, `moldura-celular`, `janela-antiga`, `polaroid`, `prancheta`, `post-it`, `cartao`, `pergaminho`, `balao-fala`, `placa-madeira`, `etiqueta`, `quadro-negro`. Uma por cena.
- Sons do palco (seguem o botão de sons): batida no `{impacto}` e brilho no acerto da `pergunta`. Som de vídeo real fica mudo.
- Efeitos na fala: `{impacto}` e `{fita}` (choque de 2 quadros e linhas, no número ou na palavra que vira o jogo), `{confete}` (papel picado; o acerto na `pergunta` já solta sozinho). No máximo 1 por cena e 3 por aula.

**Foto ou vídeo real** (`props.real`, em qualquer cena menos `pergunta`): entra na palavra, fica de 2 a 4 s e sai, como num documentário.
```json
"real": [{"id": "mata", "arquivo": "real/mata.jpg", "credito": "Fulana / Wikimedia Commons, CC BY 4.0", "etiqueta": "Uma mata inteira", "dur_s": 3, "foco": {"x": 0.6, "y": 0.5}}]
```
- Entra em `{mostra:mata}`, colado na palavra que nomeia o que aparece. Começa em duas cores, a cor abre a partir do `foco` (o assunto da foto, de 0 a 1) e a `etiqueta` (até 4 palavras faladas) é batida na tela. `jeito: "cheia"` ocupa a tela toda. Em vídeo, `inicio_s` escolhe o segundo em que o trecho começa (o som do vídeo fica mudo).
- Use quando ver a coisa de verdade prova ou surpreende: tamanho, lugar, época, estrago, máquina, bicho. Ideia abstrata continua desenhada. De 1 a 4 por aula, no máximo 3 por cena, nunca duas seguidas.
- Deixe fala depois da palavra para os segundos caberem: a cena que acaba leva a foto junto.
- Baixe com `midia.py` (veja a skill): ele só aceita licença livre e devolve `arquivo` e `credito` prontos. Olhe a prévia antes de escolher.

**Direção de arte** (o palco já faz a parte dele; estas são as suas):
1. Cada desenho é a coisa que a fala nomeia naquele instante. Se tirar a voz e o desenho não disser nada, troque o desenho.
2. Todo item leva `icone` (ou `desenho`). Antes da palavra ele aparece em silhueta e cria a pergunta; na palavra, abre em cor. Por isso `{mostra}` vem colado na palavra certa.
3. Repita o objeto quando a ideia é quantidade: `vezes: 3` em qualquer item. Mude o tamanho quando a ideia é crescer: `escala` de 0.5 a 1.3 em `lista` e `passos` (semente 0.6, árvore 1.2).
4. Um objeto, um papel: a árvore que foi "juro" não vira "banco" na cena seguinte.
5. Um movimento forte por vez: chamada, impacto, tinta e foto real não caem na mesma frase.

Campos opcionais em `props` de qualquer cena:
- `kicker`: linha pequena em caixa alta acima da manchete.
- `cor`: cor da palavra da manchete (`giz`, `impacto`, `alerta`, `certo` ou hex).

## Fala

| Campo | Regra |
|---|---|
| `texto` | o que ela diz, com tags; até 45 s por cena somando as falas (curto é melhor para TDAH) |
| `conceitos` | palavras-chave da fala; a legenda mostra essas maiores |
| `parada` | `true` (padrão) = ponto seguro para a mão levantada parar no fim da fala |

Tags dentro de `texto`:
- `<laugh> <chuckle> <sigh> <breath> <short pause> <long pause>`: vão para o TTS. Máximo 2 por fala.
- `{...}`: saem antes do TTS e viram eventos com tempo. Avatar: `{feliz} {surpresa} {pensando} {timida} {preocupada} {brava_fofa} {sacada} {animada} {rindo} {triste} {chorosa} {desconfiada} {brincalhona} {convencida} {encantada} {confusa} {emburrada} {nervosa} {envergonhada} {neutra} {aponta} {mao} {explica} {olha:aluno} {olha:palco} {estrelinhas} {gota} {glitch}`. Palco: `{mostra:<id>}`.
- Palco: `{chamada}` (re-gancho, regra 4c), `{impacto}`, `{fita}`, `{confete}` (efeitos, seção Biblioteca pronta).
- Saída da caixinha e clipes do avatar: `{sai}` (um passo para o palco), `{volta}`, `{comemora}`, `{aceno}`, `{da_a_palavra}` e `{gesto:<nome>}` com nome em `comemora aceno pensando surpresa aponta da_a_palavra giro explica_com_as_maos concorda discorda risada ideia escreve_no_ar`. Durante o clipe (3 s) a boca não acompanha o áudio: ponha a tag numa pausa ou numa palavra curta. Roupa sem clipe usa um substituto parado.
- `{olha:aluno}` só em saudação, pergunta e confirmação; no resto, `{olha:palco}` ou `{aponta}`.
- Ao perguntar, `{olha:aluno}` vai com `{neutra}` ou `{feliz}`. `{pensando}` olhando pro aluno parece que ela é que não sabe.

## Como um elemento decide quando entrar

Ordem de prioridade, por elemento:
1. `{mostra:<id>}` na fala: entra na palavra seguinte à tag.
2. `gatilho` nas props: entra na primeira vez que a palavra (ou frase) é dita depois do elemento anterior. Sem `gatilho`, o padrão é o rótulo/texto do item (indicado na tabela).
3. Nenhum dos dois: entra em ordem, espaçado de forma uniforme entre os vizinhos.

Tudo entra 3 quadros antes da palavra (30 fps). `ordem: [ids]` nas props muda a sequência de entrada. Elementos marcados "fixo" entram no quadro 0.

## Tipos de cena e props

Rótulos curtos, com palavras que ela fala (limites na regra 4c). `icone` é um dos 145 desenhos de `sophia/presets/icones` (`sophia.py presets <palavra>`); `desenho` faz o mesmo e ainda aceita nomes antigos (`cpu`, `ram`, `check`, `boneco-feliz`...). `imagem` é caminho relativo à pasta da aula (`img/x.png`); use só quando nenhum desenho serve.

| Tipo | Quando | Props | Ids de elemento (gatilho padrão) |
|---|---|---|---|
| `titulo` | abertura | `titulo`, `objetivo`, `termos?: [{id?, texto}]`, `desenho?` ou `imagem?` (herói à direita) | `titulo` (fixo), `objetivo`, `termo-<i>` (texto) |
| `palavra` | definir termo, pré-treino | `palavras: [{id?, texto, destaque?, cor?}]` (1 a 3), `definicao?` | `palavra-<i>` (texto), `definicao` |
| `metafora` | conceito abstrato = coisa do dia a dia | `titulo_esquerda?`, `titulo_direita?`, `pares: [{id?, coisa: {rotulo, desenho\|imagem}, conceito: {rotulo, desenho?}}]` (até 3) | `<id>` (coisa.rotulo), `<id>.conceito` (conceito.rotulo) |
| `diagrama` | partes e relações | `titulo?`, `nos: [{id, rotulo, x, y, desenho?, cor?}]` (x,y de 0 a 1), `setas: [{id?, de, para, rotulo?, curva?}]` | `<id>` (rotulo), `seta-<i>` (rotulo) |
| `numero` | quantidade, porcentagem | `valor`, `prefixo?`, `sufixo?`, `casas?`, `rotulo`, `fonte?`, `titulo?`, `objeto?` (`contador` padrão \| `pilhas` \| `medidor` \| `calendario`); com `pilhas`: `base: {rotulo, valor, icone}` e `rotulo_valor` (o objeto da base se repete até dar o valor; bom de 2 a 10 vezes); com `medidor`: porcentagem em 20 figuras, `icone_valor` diz qual | `valor` (a contagem TERMINA nessa palavra), `rotulo` |
| `versus` | mito x fato, A x B | `titulo?`, `esquerda: {titulo, texto, desenho?, cor?}`, `direita: {titulo, texto, destaque?, desenho?}` (os desenhos ficam grandes; o X do `risco` cai sobre o desenho do mito e o texto do mito ganha um risco), `riscar?: true`, `destacar?: false` | `esquerda`, `risco` (se riscar), `direita`, `destaque` |
| `passos` | procedimento, exemplo resolvido | `titulo?`, `passos: [{id?, texto, desenho?}]` (até 5) | `passo-<i>` (sem padrão: use `{mostra}` em "primeiro/depois/por fim") |
| `lista` | 3 a 5 itens falados em sequência | `titulo?`, `itens: [{id?, texto, desenho?}]` | `item-<i>` (texto) |
| `linha_tempo` | sequência no tempo | `titulo?`, `eventos: [{id?, quando, rotulo, desenho?}]` | `evento-<i>` (quando) |
| `mapa_mental` | panorama de um tema | `centro: {rotulo}`, `ramos: [{id?, rotulo, folhas?: [texto]}]` (até 6) | `centro` (fixo), `ramo-<i>` (rotulo) |
| `codigo` | comando, sintaxe | `titulo?`, `arquivo?`, `linhas: [texto]` (até 12), `destaques: [{id?, linha, nota?}]` | `janela` (fixo), `linha-<n>` |
| `zoom` | apontar detalhe | `blocos: [{id, rotulo, x, y, w, h, cor?, desenho?}]` e/ou `imagem`, `focos: [{id?, alvo: <id do bloco> \| {x,y}, escala?, rotulo}]`, `voltar_no_fim?` | `base` (fixo), `foco-<i>` (rotulo) |
| `pergunta` | checar, recuperar | `pergunta`, `opcoes` (2 a 4), `certa` (índice), `feedback_certo`, `feedback_errado`, `feedback_pulou?`, `texto_pular?` | `pergunta` (fixo), `opcoes` (70% da fala) |
| `recap` | fechamento | `titulo?`, `cartoes: [{id?, titulo, texto, desenho?}]` (1 a 4) | `cartao-<i>` (titulo) |

Props extras, todas opcionais (o `validarAula` aceita sem aviso; os ids de `data-alvo` não mudam):
- Qualquer visual com `desenho`: pode trocar por `icone` (nome de arquivo de `sophia/presets/icones`, sem extensão).
- `titulo`: `gancho: {lento, rapido, gatilho, lento_fim?, rapido_fim?}`: duas janelas do mesmo site, a 1ª carrega devagar e a 2ª abre de uma vez na palavra `gatilho`; `lento_fim` e `rapido_fim` são as placas depois do gatilho.
- `metafora`: `layout: 'distancia'` (perto para longe sobre um fundo), `fundo` (nome de fundo dos presets), `coisa.ancora: {x, y, w, h}` de 0 a 1 (a coisa já está desenhada no fundo; a câmera vai até ela) e `coisa.lugar: 'fora'` (aparece num quadro que se abre na parede e mostra a rua). Nos conceitos, cada coisa recebe a placa `COISA = CONCEITO` no próprio lugar.
- `palavra`: cada item aceita `desenho`, `icone`, `imagem` e `selo` (nome de ícone); vira um quadro de mangá com a silhueta, que abre na palavra dita. A `definicao` se parte em uma frase por carta.
- `pergunta`: `opcoes_desenho: [nomes]`, uma figura por opção, mostradas enquanto ela pergunta e depois dentro dos botões.
- `numero` com `pilhas` e mais de 10 vezes: `icone_valor` é a figura grande do valor, com a área na proporção (`cilindros` é o nome antigo de `pilhas`).

`cor` aceita nome da paleta (`ceuClaro`, `ambar`, `ambarClaro`, `grama`, `gramaLuz`, `agua`, `face`, `azul`, `perigo`) ou hex. Nada de roxo.

`feedback_errado` é honesto e específico: diz que não e mostra o certo em 1 frase ("Não, o cache é a bancada: pequena, mas pertinho de quem cozinha."). Nada de "Quase!" quando não foi quase.

Comportamento da `pergunta`: o palco pausa no fim da cena até o aluno clicar, a tela chamar `ref.responder(i)` (resposta por voz) ou ele pular (`-1`). O retorno de 1 frase aparece na tela e a aula segue 2,5 s depois.

## O que o palco devolve para a tela (Interface 4, extras)

Contrato: `Palco({ preparada, cenaIdx, onPronto, reduzMovimento })` e ref `play(evento?) pause() seekCena(cena, fala=0) frame() segundos() addEventListener(...)`. `export const FPS = 30`.

Extras opcionais, sem quebrar o contrato:
- Props: `onTag(tag, {cena, fala, frame})` dispara cada `{tag}` ~100 ms antes da palavra, pelo relógio do Player; `onPosicao({cena, fala})`; `onPergunta({...})` quando pausa numa pergunta; `onResposta({cena, escolha, certa, pulou})`; `crt` (overlay CRT, desligado com movimento reduzido); `moldura` (barra de título do Paint); `retomarAposRespostaMs` (`null` = não retoma sozinho).
- Ref: `pausarNaParada({antecipar})` (mão levantada: para no fim da FRASE, regras abaixo, e resolve `{cena, fala, frame, plano}`; `{cancelada: true}` se ele desistiu), `anteciparMao()` (segundo clique), `cancelarMao()`, `sinalMao(ligado, texto?)` (aviso "Já vi, só termino a frase." com o botão "Deixa, pode seguir"), `marcar(marca | [marcas])`, `limparMarcas()`, `marcas()`, `retanguloDoAlvo(id)` (caixa justa do alvo visível em px da janela, para a S✰phia sair da caixinha e apontar ou olhar para a marca; `null` se não está na tela), `mostrarCenaCompleta(cena, texto?)` (voltar de cena: abre parada no quadro em que tudo já entrou, com a etiqueta "Revendo: ..."), `fimRevendo()`, `responder(i)`, `posicao()`, `tocando()`, `seekQuadro(q)`, `linhaDoTempo()`, `audio()` (o `<audio>` tocando, para o AnalyserNode da boca).
- Eventos próprios em `ref.addEventListener`: `cancelar_mao` (botão "Deixa, pode seguir" ou Esc com a mão esperando), `limpar_marcas` (Esc com marca na tela), `marca_falhou` `{marca, motivo}` (o alvo não tem `data-alvo` visível).

## Mão levantada: onde ela para

Código: `planoDaMao` em `ui-src/palco/sincronia.js`.
- O sinal "vi sua mão" aparece na hora (aviso no palco + ela olha para ele). A palavra só vem no **primeiro fim de frase** (`.` `?` `!` `…`, ou o fim de uma fala com `parada` diferente de `false`), mais 250 ms de respiro.
- Mão no silêncio entre duas frases: para ali mesmo.
- Frase que ainda leva mais de 8 s: para no último fim de oração dentro dos 8 s (vírgula, `;` ou `:` com pausa real de 250 ms ou mais no áudio, 4 palavras ou mais antes na frase, sem deixar "porque", "que", "se", "quando", artigo ou preposição pendurados). Ao voltar, repete a frase do começo.
- Sem oração boa: termina a frase até 12 s. Acima disso, para na maior pausa antes dos 12 s, ela diz que a frase ficou comprida e o log marca defeito do roteiro (`aula_registro` com `motivo: comprida`).
- Ao retomar no mesmo ponto, a aula volta do início da próxima frase não dita, não do começo da fala.
- Para nunca esperar: frase falada de até 18 palavras (o `validarAula` avisa).

## Marcas da S✰phia sobre o palco (`data-alvo`)

Depois que o aluno pergunta, ela pode marcar a tela: `apontar`, `isolar` (escurece o resto com recorte), `circular`, `sublinhar`, `marca_texto`, `seta` (de `alvo` para `para`), `escrever` (até 4 palavras, letra manuscrita), `numerar` e `zoom` (1,5 a 2x). O traço se desenha em 300 a 600 ms com um lápis na ponta; com movimento reduzido aparece direto. Quem decide é o modelo (função `destacar` no Live, campo `marcas` na rota de texto), seguindo a seção "Marcar a tela" de `sophia/cerebro/didatica.md`; os limites (2 por resposta, 3 numeradas, 1 texto, 1 volta de cena) são aplicados pelo app em `lib/marcas.js` no main e de novo em `ui-src/aula/maquina.js`. Ao retomar a aula, todas as marcas somem antes de tocar.

Como cada marca aparece (`ui-src/aula/marcas-tela.js` + `ui-src/palco/anotacoes.jsx`):
- A caixa medida é a **caixa justa** do alvo: o texto e o desenho que de fato aparecem dentro do nó com `data-alvo`, não o bloco inteiro.
- `circular`: elipse à mão em volta da caixa justa: o eixo curto cresce até 1,5x e o longo só o preciso para passar pelos cantos (caixa a 97%); perto da borda o lado de lá para na borda e o centro anda para dentro.
- `isolar`: véu quase preto (`#02060C` a 78%) sobre o resto, recorte justo com 10 px de folga e borda de giz. O véu não apaga quando outra marca entra; o alvo da marca mais nova também ganha recorte.
- `zoom` (e o zoom que acompanha o `isolar`): `translate + scale` com origem 0 0; o alvo ampliado ocupa no máximo 62% da tela (sobra lugar para o círculo) e a imagem não descola da borda. Com isolar + marca noutro alvo, o enquadramento junta os dois. Alvo grande demais (cabe só abaixo de 1,15x) fica sem zoom.
- A anterior fica a 30%; o véu do `isolar` e a sequência numerada não.
- O aviso "Já vi, só termino a frase" fica na faixa da legenda, abaixo da tela de desenho: nunca cobre a manchete nem o número.

## Conversa por texto: tempo da 1ª resposta

Medido em 12 perguntas: o `gemini-3.8-flash` não respondeu nenhuma vez em 20 s (prazo ou 503); o `gemini-3.5-flash-lite` respondeu todas em 1,1 a 5,5 s; a voz da resposta leva mais 8 a 15 s. A 1ª resposta escrita chegava com 25 a 45 s. Agora (`lib/conversa.js`):
- **Corrida:** o 1º modelo da ordem sai na hora; sem resposta em 2,5 s (ou se ele falhar), o 2º sai junto. Vale a primeira resposta boa; a outra é cancelada. Prazo de 12 s por chamada.
- **Saúde:** modelo que falhou (prazo, 5xx, 429, 404) ou perdeu a corrida vai para o fim da ordem por 10 min.
- **Texto antes da voz:** com a resposta validada, o main manda `conversa:previa` {pedido, fala} e a tela já mostra o balão. A voz vem em pedaços (`conversa:voz`, `conversa:voz_fim`) e começa a tocar no primeiro.

**Convenção para quem escreve cena:** todo elemento que dá para mirar leva o atributo `data-alvo="<id>"` com o id exato da tabela. A caixa desse nó (`getBoundingClientRect`) é o que a marca cerca: deixe-a justa no desenho e no rótulo do elemento, sem margem grande. Um id por cena (a cena pré-montada da próxima pode repetir ids: a camada só usa o nó visível). Elemento que ainda não entrou fica com opacidade 0, e a marca espera. Ids só com letras, números, `.`, `_` e `-`. A lista é a de `alvosDaCena` em `lib/aula-formato.js`; o teste `alvos das marcas = elementos que o palco põe na tela` em `lib/teste/lib.test.js` confere que os ids batem com `ui-src/palco/elementos.js`.

| Tipo | `data-alvo` (`<id>` = id do item; sem id, o padrão indicado) |
|---|---|
| todos | `titulo`, se a cena tem `props.titulo` |
| `titulo` | `titulo`, `objetivo` (se houver), cada termo: `<id>` ou `termo-<i>` |
| `palavra` | cada palavra: `<id>` ou `palavra-<i>`; `definicao` (se houver) |
| `metafora` | cada par (até 3): a coisa em `<id>` ou `par-<i>`, o conceito em `<id>.conceito` |
| `diagrama` | cada nó: `<id>` ou `no-<i>`; cada seta cujas pontas existem: `<id>` ou `seta-<i>` (a caixa é a da linha da seta) |
| `numero` | `valor` (o número com prefixo e sufixo), `rotulo` (se houver) |
| `versus` | `esquerda`, `direita` (os dois painéis), `destaque` (se `direita.destaque` e `destacar` não for `false`). O `risco` é animação, não alvo. |
| `passos` | cada passo (até 5): `<id>` ou `passo-<i>` |
| `lista` | cada item: `<id>` ou `item-<i>` |
| `linha_tempo` | cada evento: `<id>` ou `evento-<i>` |
| `mapa_mental` | `centro`, cada ramo (até 6): `<id>` ou `ramo-<i>` |
| `codigo` | `janela`, cada linha (até 12): `linha-<n>` (n começa em 1), cada destaque: `<id>` ou `linha-<linha>` |
| `zoom` | cada bloco com id: `<id>`; cada foco cujo alvo é um bloco: `<id>` ou `foco-<i>`; `base` (o desenho inteiro) |
| `pergunta` | `pergunta`, cada opção (até 4): `opcao-<i>` (i começa em 0), `opcoes` (o grupo das opções) |
| `recap` | cada cartão (até 4): `<id>` ou `cartao-<i>` |

`<i>` começa em 0, igual ao `idItem` do palco. Voltar de cena (`voltar_cena`) só vai para cena já vista; ela abre parada no quadro final e a marca mira a cena que está na tela.
- Sem áudio (prévia): `prepararSemAudio(aula)` estima 2,6 palavras/s.

## Licença do Remotion Player

Conferido em 2026-12-16 em https://www.remotion.dev/docs/license/pricing: "Remotion is completely free to use for any individual or small company"; Free License "for individuals and companies of up to 3 people", com uso comercial ilimitado. O plano pago "Remotion for Automators" cita "embedding the Remotion Player", mas a página diz que a Company License só é exigida "if you do not qualify for the Free License". O painel é uso pessoal do aluno (1 pessoa): cabe na Free License. O palco passa `acknowledgeRemotionLicense` ao `<Player>` para calar o aviso. Reavalie se o app for distribuído por empresa com mais de 3 pessoas (quiz: https://www.remotion.dev/license/quiz).
