# Som: voz, trilha e efeitos

`faz trilhas` lista as trilhas com clima e uso, e os nomes dos efeitos. Tudo é grátis: trilhas de Kevin MacLeod (CC BY 4.0), efeitos feitos em código (`ferramentas/sons.py`).

## Voz
- Voz padrão, a da S✰phia: `pt-br-concierge-6`, estilo "jovem carioca, descontraída e calorosa, com sorriso na voz e ritmo de conversa entre amigos". Troca, só a pedido da pessoa: `voz` e `voz_estilo` na aula. Chave sem acesso a ela usa a voz pronta `Leda` e avisa.
- `jeito` soma uma intenção à cena, em português. Jeitos que funcionaram:

| Momento | `jeito` |
|---|---|
| abrir com fato estranho | `encantada, achando fofo` ou `curiosa, fofocando` |
| contar a origem | `contando causo, animada no final` |
| explicar o mecanismo | `explicando com calma` |
| revelar a resposta | `animada, revelando a resposta` |
| bastidor, detalhe absurdo | `fofocando, rindo` |
| fechar com pergunta | `com carinho, depois curiosa` |
| tema com vítimas | `séria e respeitosa, sem sorriso` |

- Voz reserva (`faz voz <slug> reserva`): segue o mesmo `jeito` e as mesmas tags. Ela troca `<laugh>` por "Hahaha, ai ai", `<chuckle>` por "Haha" e `<sigh>` por "Ah...", falados; em cena séria ou com `silencio`, risos somem e o suspiro vira pausa. Por isso, ponha a tag onde a palavra também caberia: depois de uma frase completa, nunca no meio. O aviso `CONFIRA` com esses risos é esperado.
- Sons humanos vão dentro da `fala`: `<laugh>` `<chuckle>` `<sigh>` `<breath>` `<short pause>`. De 2 a 4 por aula de até 90 s, só onde uma pessoa reagiria de verdade. Nunca em tema com vítimas. Eles não entram na legenda.
- A voz é uma tomada só até 240 palavras; acima disso, blocos emendados entre cenas. O motor corta apenas onde há cena `pergunta` ou silêncio pedido; entre cenas com fala, a pausa é a da gravação. Não ponha `antes` e `depois` para "dar ritmo": reescreva o conectivo.

## Trilha
`"trilha": "<nome>"` na aula. Sem o campo, `samba-isobel`. `null` = sem música. O crédito obrigatório entra sozinho no `CREDITOS.md`; publique-o junto do vídeo.

| Nome | Clima | Use em |
|---|---|---|
| `samba-isobel` | solar, com ginga | padrão: curiosidade, arte, cultura |
| `swing-curioso` | urbano, swingado | ciência do dia a dia, invenções, comércio |
| `groove-atitude` | baixo marcante | tecnologia, esporte, química, desafio |
| `investigacao` | mistério leve | "como isso funciona", achar um erro |
| `travessa` | cômica, sorrateira | trapalhada, golpe, pegadinha |
| `elegante` | jazz relaxado | design, economia, conversa adulta |
| `digital` | sintetizador contínuo | programação, IA, espaço |
| `ensolarada` | coro e percussão | conquista, natureza |
| `festa-artesanal` | ukulele e clarinete | cotidiano, comida, bichos |
| `estudo-calmo` | lo-fi tranquilo | passo a passo, matemática, revisão |
| `koto-contemplativo` | koto melancólico | poesia, memória |
| `suspense` | tensão que cresce | enigma, crime, exploração |

- Na dúvida entre duas, a mais alegre. `koto-contemplativo` e `suspense` soam mórbidas em aula comum.
- A trilha para seca na cena `pergunta` e volta na resposta. `"silencio": true` apaga a música com calma: use em vítima, luto e desastre.
- Trilha própria: ponha o arquivo em `public/som/` e escreva o caminho (`"som/minha.mp3"`). Licença e crédito são seus.

## Efeitos
Transições, teclas e páginas já têm som automático. Para somar um: `"sons": [{"som": "carimbo", "em": 12, "db": -14}]` na cena; `em` aceita `marcas` com `"som": n`.

| Uso | Efeitos |
|---|---|
| resposta | `acerto`, `quase`, `ideia` |
| item, selo, rótulo | `estalo`, `carimbo`, `pingo`, `marcador`, `clique` |
| movimento | `passa`, `vira`, `arraste`, `tecido` |
| papel e desenho | `pagina0`–`pagina3`, `pincel`, `giz`, `rasga`, `foto` |
| peso e tensão | `taiko`, `taiko-tres`, `cresce`, `grave`, `coracao`, `relogio` |
| lugar | `chuva`, `vento`, `fogueira`, `borbulha`, `respingo` |
| instrumento | `koto`, `madeira` |

Até um efeito extra por cena, entre −24 e −12 dB. Ele precisa ter causa na imagem; som sem causa sai.
