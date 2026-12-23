# aula.json

```json
{"titulo":"...","fontes":["Autor, título: endereço"],"trilha":"samba-isobel","voz_estilo":"(opcional, em português)","cenas":[ ... ]}
```
Trilhas, efeitos e jeitos de voz: `som.md`. `"trilha": null` deixa sem música. `fontes` prova os fatos e vai para o `CREDITOS.md`.

## Campos comuns
| Campo | Uso |
|---|---|
| `tipo` | `imagem`, `percurso`, `narradora`, `documento`, `paginas`, `traco`, `dado`, `pergunta` |
| `fala` | texto exato da narração; o tempo da cena vem dela |
| `jeito` | intenção da voz, em português; ver `som.md` |
| `min` | duração mínima em quadros (30 = 1 s); obrigatório em cena sem `fala` |
| `entrada`, `origem` | transição ao entrar; `origem` = `[x,y]` de 0 a 1 |
| `rotulo`, `sub`, `rotuloX`, `rotuloY`, `rotuloLado`, `rotuloCor` | rótulo curto; `rotuloCor: "escuro"` sobre papel |
| `rotuloEm`, `rotuloAte` | quadro local em que o rótulo entra e sai (padrão: 8 até o fim); sincronize `rotuloEm` por `marcas` |
| `antes`, `depois` | silêncio extra em quadros (padrão 0 entre cenas com fala; 8 e 12 junto de cena muda) |
| `sons` | `[{"som":"carimbo","em":12,"db":-14}]`: efeitos extras |
| `credito`, `creditoLado` | obrigatório em mídia real |
| `silencio` | tira a trilha na cena |
| `marcas` | `[{"campo":"palavraEm","palavra":"sangue","soma":0}]`: grava no campo o quadro em que a palavra é dita. Para gravar dentro de um item, acrescente `"bloco": n`, `"plano": n`, `"ponto": n` ou `"som": n` (começa em 0) |

Imagens: caminho a partir de `public/`. As da aula ficam em `aulas/<slug>/`. A proporção é lida sozinha. Escala 1 cobre o quadro inteiro: foto em pé perde mais de 60% da altura em 16:9, e foto deitada perde as laterais em 9:16. O mesmo foco vale para todos os formatos; ponha o assunto perto dele.

## Tipos
- **imagem** — `img`, `camera: [[x,y,escala],...]` (2 a 3 paradas, percorridas sem frear), `filtro` (CSS), `duotone`, `camadas: [{img,prof,vida}]`, mais:
  - `planos: [{img,camera,credito,em}]` troca de imagem dentro da mesma fala. Use sempre que a fala citar uma segunda coisa.
  - `tinge: {em,origem,dura}` começa sem cor e a cor se espalha de `origem`. Avise "cor animada" no crédito.
  - `personagem: {clipe,n,modo,tam,x,y,entra,sai,espelha}`: `modo` = `lado`, `sobe` ou `luz`; `tam` = altura sobre o menor lado (padrão .9); `x`,`y` = base da figura, de 0 a 1; `entra`,`sai` em quadros. Sem `sai`, ela fica até o corte. O clipe `olha` fala com a voz.
- **percurso** — a causa andando: `pontos: [{texto,img,foco:[x,y],zoom,em}]` (2 a 4), `cor` (`"perigo"` ou hex). Cada ponto é uma janela de tinta com foto real, ligada por traço que se desenha. Sem `img`, o ponto vira mancha de cor. Use para processo, rota, ciclo ou transformação.
- **narradora** — close com a boca guiada pela voz: `fundo`, `palavra`, `palavraEm`, `sub`, `cor: "perigo"`, `objeto: {img}` (webp com alfa).
- **documento** — folha com `blocos`: `{"tipo":"foto","img","credito"}`, `{"tipo":"titulo","texto","sub"}`, `{"tipo":"citacao","texto","grifo","fonte"}`. `em` e `grifoEm` aceitam marcas. Citação traduzida leva "tradução nossa".
- **paginas** — `paginas: [img,...]` (3 a 5 páginas do mesmo livro).
- **traco** — a imagem se desenha e depois ganha cor. Serve para gravura, mapa e desenho com linha escura.
- **dado** — `total`, `parte`, `parteEm`, `totalTexto`, `parteTexto`, `legenda`. Cada ponto vale uma unidade; até 400.
- **pergunta** — `texto`: congela a cena anterior e digita a pergunta. Reserve 3 s de silêncio depois do texto pronto: `min` = 16 + 1,4 × letras + 90. `digitaEm` atrasa a digitação.

## Clipes da S✰phia (`personagem.clipe`)
| Clipe | `n` | Ação |
|---|---|---|
| `olha` | 72 | busto, vira e olha para a lente |
| `tacho` | 48 | debruçada, olha para baixo |
| `sobe` | 48 | sobe e senta numa borda |
| `senta` | 72 | sentada, balança o pé |

## Exemplo mínimo
```json
{"titulo":"Plutão","cenas":[
 {"tipo":"imagem","img":"aulas/plutao/plutao.jpg","camera":[[0.4,0.6,2.2],[0.5,0.5,1]],"fala":"Esse coração tem mil quilômetros.","credito":"NASA/JHUAPL/SwRI, 2015 · domínio público"},
 {"tipo":"pergunta","texto":"então por que não é planeta?","min":95}
]}
```
