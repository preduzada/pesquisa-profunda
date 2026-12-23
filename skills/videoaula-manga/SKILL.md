---
name: videoaula-manga
description: Cria videoaula narrada em Remotion com direção de arte de mangá e documentário - imagens reais com fonte na tela, recortes, personagem S✰phia que entra e sai, citações, transições com causa e voz sincronizada. Use quando pedirem videoaula, vídeo explicativo, aula em vídeo, mini-documentário ou vídeo didático animado sobre um tema. Não use para aula interativa com perguntas (skill aula) nem para vídeo de pessoa real falando.
---

# Videoaula em mangá

Entrega: `<motor>/aulas/<slug>/` com `aula.json`, `voz.wav`, `legenda.srt`, `CREDITOS.md` e o MP4. Duração padrão: 60 a 90 s por aula. Tema grande vira várias aulas.

`faz` = `python "<motor>/ferramentas/faz.py"`. `<motor>` = pasta de trabalho criada por `python "<skill>/motor/ferramentas/faz.py" preparar` (padrão `~/videoaulas`). Rode `preparar` no começo de cada aula: na primeira vez baixa uns 2 GB e leva alguns minutos (avise antes); depois é rápido e traz as melhorias da skill. O que falta (Node, ffmpeg) ele acha ou baixa sozinho.

## Passos

1. **Fatos.** Pesquise antes de escrever. Cada frase falada e cada texto de tela tem fonte aberta por você. Sem prova, corte a frase. Se o usuário já trouxe um estudo, use as afirmações confirmadas dele.
2. **Ideia única.** Escreva em uma linha a coisa que a aula ENCENA (ex.: "a tinta que vira mar, remédio e cursor"). Se a linha servir para qualquer tema, ainda não é a ideia. Leia `references/roteiro.md`.
3. **Mídia real.** `faz buscar "termo em inglês"` lista mídia do Wikimedia Commons; `faz baixar <slug> "File:Nome" nome.jpg 2400` baixa só licença livre e grava o crédito. Olhe cada imagem baixada antes de usar. Mínimo: metade das cenas com imagem real.
4. **Roteiro.** Escreva `aulas/<slug>/aula.json` conforme `references/cenas.md`. Leia `references/movimento.md` antes de definir câmera e transições e `references/som.md` antes de escolher trilha, efeitos e jeito da voz.
5. **Voz.** `faz voz <slug>` grava tudo num pedido só, para o timbre não mudar. Precisa da conta grátis do Gemini; código 2 = sem chave: `python "{{INSTALADOR}}" contas gemini` abre a página para a pessoa colar (nunca no chat), ou ofereça a skill `aula`, que fala sem conta. Cota do modelo principal acabou: o comando grava tudo no segundo modelo, com a mesma voz. Código 3 = os dois acabaram; avise e espere. Também aceita gravação pronta em `aulas/<slug>/voz.wav`.
6. **Montar.** `faz montar <slug>` transcreve, confere a fala com o roteiro, mantém a fala contínua entre cenas, sincroniza as `marcas`, mistura efeitos e trilha. `CONFIRA de ouvido` lista cada palavra que divergiu: ouça o trecho e regrave se a voz errou. `PARE` obriga a regravar. Nunca publique fala diferente do texto.
7. **Provas.** `faz provas <slug>` gera folhas em 16:9, 1:1 e 9:16. Abra as três e confira a lista abaixo. Corrija e repita.
8. **Auditoria.** Peça a um agente novo, sem o seu contexto, que veja as folhas e a legenda e aponte defeitos de fato, leitura e acabamento. Sem agente disponível, audite você mesmo, cena a cena, e diga isso ao usuário. Corrija todo defeito alto.
9. **Render.** `faz render <slug>` gera o MP4 em 1080p e escreve `CREDITOS.md` a partir das imagens usadas e de `fontes`. Abra `out/<slug>-filme.jpg` (um quadro por segundo do vídeo pronto) e confira transições e final.

## Lista de provas (cada item é sim ou não)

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

- Só volume e silêncio na voz. Nada de esticar, acelerar ou mudar tom.
- A S✰phia é adulta, com boné, óculos e casaco. Não gere outra versão dela.
- Imagem gerada por IA leva "ilustração" no crédito e nunca passa por documento ou foto.
- Tema com vítimas: sem piada, sem suspense, sem música animada (`"silencio": true` na cena).
- Geração paga (imagem, vídeo, voz) só com custo mostrado e aceite do usuário.
- Técnica dos animes e canais de referência, sim; personagem, quadro ou trilha deles, não.
