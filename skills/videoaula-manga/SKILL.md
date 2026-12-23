---
name: videoaula-manga
description: Cria videoaula narrada em Remotion com direção de arte de mangá e documentário - imagens reais com fonte na tela, recortes, personagem S✰phia que entra e sai, citações, transições com causa e voz sincronizada. Use quando pedirem videoaula, vídeo explicativo, aula em vídeo, mini-documentário ou vídeo didático animado sobre um tema. Não use para aula interativa com perguntas (skill aula) nem para vídeo de pessoa real falando.
---

# Videoaula em mangá

A videoaula é o complemento opcional de um estudo. O estudo vem primeiro e vale sozinho; o vídeo só ensina o que ele confirmou.

**Quem apresenta é a S✰phia**, sempre: a mesma voz, o mesmo jeito e o mesmo desenho do vídeo de apresentação. Já vem assim (voz `pt-br-concierge-6`, treinada para soar humana); não mexa na voz nem no `voz_estilo` por conta própria. Leia "A S✰phia" em `references/roteiro.md` antes de escrever. Sai do padrão só em dois casos: a pessoa pediu (outra voz em `"voz"`, sem personagem com `"apresentadora": "nenhuma"`) ou falta a ferramenta (passo 6).

Entrega: `<motor>/aulas/<slug>/` com `aula.json`, `voz.wav`, `legenda.srt`, `CREDITOS.md` e o MP4. Tamanho e número de vídeos: a pessoa escolhe (passo 2).

`faz` = `python "<motor>/ferramentas/faz.py"`. `<motor>` = pasta de trabalho criada por `python "<skill>/motor/ferramentas/faz.py" preparar` (padrão `~/videoaulas`). Rode `preparar` depois que a pessoa escolher o tamanho: na primeira vez baixa uns 2 GB e leva alguns minutos (avise antes); depois é rápido e traz as melhorias da skill. O que falta (Node, ffmpeg) ele acha ou baixa sozinho.

## Passos

1. **Estudo.** Ache o estudo concluído do tema na base (pasta com `manifest.json`, `claims.jsonl`, `report.md`) com o portão `APROVADO` (`gate.py conferir --estudo E`, da skill `estudo`), e leia o `report.md` inteiro. Não há? Diga em uma linha que a aula nasce de um estudo e rode a skill `estudo` antes, no modo que a pessoa escolher. Exceção: material que a própria pessoa trouxe (`"sem_estudo": "motivo"`; aí liste `fontes` à mão).
2. **Tamanho.** `python "<skill>/motor/ferramentas/faz.py" opcoes <pasta do estudo>` roda sem baixar nada (só rode `preparar` depois do sim) e mostra o que cabe no que foi confirmado, com pedidos de voz, tempo de máquina e espaço. Pergunte em **uma** caixa, só com as opções que ele listou, dizendo a consequência de cada uma, e pule o que a pessoa já disse:
   - **Rápida**, 1 vídeo de uns 40 s: só a ideia central.
   - **Padrão**, 1 vídeo de uns 90 s: a ideia, o porquê e um exemplo.
   - **Longa**, 1 vídeo de 2 a 3 min: o assunto inteiro, sem dividir.
   - **Em capítulos**, de 2 a 6 vídeos que se completam: para ir fundo. Mostre a lista de capítulos (título e pergunta de cada um) e deixe a pessoa cortar, juntar ou trocar a ordem e o tamanho.
   Pediu mais do que cabe? Diga o limite, o motivo e o caminho: aprofundar o estudo ou dividir em outra série. Nunca encha com frase sem prova.
   Série: siga "Capítulos" em `references/roteiro.md`. Faça o capítulo 1 até o fim, mostre e só siga com o sim da pessoa. Os passos 3 a 10 valem para cada capítulo.
3. **Ideia única.** Escreva em uma linha a coisa que a aula ENCENA (ex.: "a tinta que vira mar, remédio e cursor"). Se a linha servir para qualquer tema, ainda não é a ideia. Leia `references/roteiro.md`.
4. **Mídia real.** `faz buscar "termo em inglês"` lista mídia do Wikimedia Commons; `faz baixar <slug> "File:Nome" nome.jpg 2400` baixa só licença livre e grava o crédito. Olhe cada imagem baixada antes de usar. Mínimo: metade das cenas com imagem real.
5. **Roteiro.** Escreva `aulas/<slug>/aula.json` conforme `references/cenas.md`, com `estudo`, `tamanho` e, em cada cena, `prova` (os ids `C###` do estudo). `faz conferir <slug>` mostra cada fala ao lado da afirmação que a sustenta e recusa fala sem prova. O que o estudo deixou em disputa ou sem resposta entra em `aberto`, dito como dúvida: leia os pares e corrija o que exagera. Leia `references/movimento.md` antes de definir câmera e transições e `references/som.md` antes de escolher trilha, efeitos e jeito da voz.
6. **Voz.** `faz voz <slug>` grava num pedido só até 240 palavras, para o timbre não mudar; acima disso, em blocos cortados entre cenas: ouça as emendas. Precisa da conta grátis do Gemini; código 2 = sem chave: `python "{{INSTALADOR}}" contas gemini` abre a página para a pessoa colar (nunca no chat). Cota do modelo principal acabou: o comando grava tudo no segundo modelo, com a mesma voz. Código 3 = os dois acabaram até o dia seguinte. Nos códigos 2 e 3, pergunte em uma caixa: ligar o Gemini ou esperar a cota (Recomendado: é a voz da S✰phia), ou `faz voz <slug> reserva` agora, outra voz, com o mesmo jeito de conversar (ritmo por cena, risos, suspiros e pausas), só que com emoção mais simples. O roteiro é o mesmo: não o reescreva para ela. Nunca use a reserva sem o sim. Numa série, a voz é a mesma em todos. Também aceita gravação pronta em `aulas/<slug>/voz.wav`.
7. **Montar.** `faz montar <slug>` transcreve, confere a fala com o roteiro, mantém a fala contínua entre cenas, sincroniza as `marcas`, mistura efeitos e trilha. `CONFIRA de ouvido` lista cada palavra que divergiu: ouça o trecho e regrave se a voz errou. `PARE` obriga a regravar. Nunca publique fala diferente do texto.
8. **Provas.** `faz provas <slug>` gera folhas em 16:9, 1:1 e 9:16. Abra as três e confira a lista abaixo. Corrija e repita.
9. **Auditoria.** Peça a um agente novo, sem o seu contexto, que veja as folhas e a legenda e aponte defeitos de fato, leitura e acabamento. Sem agente disponível, audite você mesmo, cena a cena, e diga isso ao usuário. Corrija todo defeito alto.
10. **Render.** `faz render <slug>` gera o MP4 em 1080p e escreve `CREDITOS.md` a partir das imagens usadas e de `fontes`. Abra `out/<slug>-filme.jpg` (um quadro por segundo do vídeo pronto) e confira transições e final.
11. **Só em série:** `faz juntar <serie>` une os capítulos em um vídeo, com a lista de capítulos no player, a legenda e os créditos juntos. Entregue os separados e o completo.

## Lista de provas (cada item é sim ou não)

- `faz conferir` deu ok, e nenhuma fala diz mais do que o estudo. Fonte única é dita como tal; o que o estudo deixou em aberto não vira certeza.
- O primeiro segundo já mostra o assunto, sem cartela de abertura.
- Toda mídia real tem autor, ano e licença legíveis na tela.
- Nenhum texto encosta em outro, em rosto ou na borda, nas três proporções.
- O texto de tela é rótulo ou citação, nunca a fala repetida.
- A S✰phia aparece por uma ação da cena e em no máximo metade das cenas.
- Há troca de plano, câmera ou estado a cada 2 a 4 s, e cada troca tem causa. Fala de 5 a 8 s: use `planos`, sem criar cena nova.
- O mecanismo central é encenado (`percurso`, `tinge`, `traco` ou `dado`), não só falado sobre foto.
- A mesma transição não aparece mais de duas vezes.
- O mangá aparece: pelo menos um terço das cenas usa `traco`, `paginas`, `narradora`, `duotone` ou `personagem`, e a primeira aparição vem no primeiro terço. Só foto com zoom vira documentário comum.
- Lida sem as imagens, a narração é uma conversa contínua, com conectivos, e nenhuma cena começa do nada.
- A trilha combina com o tema e o crédito dela está no `CREDITOS.md`.
- Há uma pergunta antes da resposta e uma pausa ativa (cena `pergunta`).

## Limites

- Só volume e silêncio na voz. Nada de esticar, acelerar ou mudar tom de uma gravação pronta (a voz reserva já nasce com o ritmo de cada cena).
- A S✰phia é adulta, com boné, óculos e casaco. Não gere outra versão dela.
- Imagem gerada por IA leva "ilustração" no crédito e nunca passa por documento ou foto.
- Tema com vítimas: sem piada, sem suspense, sem música animada (`"silencio": true` na cena).
- Geração paga (imagem, vídeo, voz) só com custo mostrado e aceite do usuário.
- Técnica dos animes e canais de referência, sim; personagem, quadro ou trilha deles, não.
