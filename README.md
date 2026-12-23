# /estudo e as aulas da S✰phia

**Só Windows por enquanto.** Quem usa Mac ou Linux: ainda não funciona.

Três coisas para o Claude Code, em português do Brasil:

- **`/estudo`**: você pede uma pesquisa e recebe a resposta conferida, com as fontes. Vários ajudantes procuram ao mesmo tempo, e outro confere tudo sem ver o trabalho deles.
- **`/aula`**: a S✰phia, uma professora animada que mora no seu PC, ensina qualquer assunto com voz e desenho. Você levanta a mão, pergunta (falando ou digitando) e ela responde na hora.
- **Videoaula** (opcional): quando o estudo termina, você decide se quer vê-lo em vídeo. A S✰phia apresenta, em mangá, com imagens reais e a fonte na tela. Escolha entre um vídeo rápido de 40 segundos, um maior ou uma série de capítulos para ir fundo. Ela só ensina o que o estudo confirmou.

[Veja o vídeo de 1 minuto](propaganda/sophia.mp4). Ele foi feito sob medida, com artes próprias, no mesmo estilo das videoaulas. A voz é a mesma, se a sua conta do Gemini tiver acesso a ela; se não, entra outra voz feminina. As suas usam a S✰phia que já vem pronta e imagens de licença livre.

A voz da S✰phia vem da conta grátis do Gemini, com cerca de 10 gravações por dia. Sem a conta, há uma voz reserva, que segue o mesmo jeito de conversar com emoção mais simples. Na primeira vez, ela baixa uns 2 GB de peças. Ainda não funciona em Windows ARM.

## Instalar (Windows)

1. Abra o Claude Code: a aba **Code** do aplicativo Claude, ou o terminal.
2. Cole o texto de [PROMPT-INSTALACAO.md](PROMPT-INSTALACAO.md).
3. Responda às caixas. O Claude instala, testa e abre a primeira aula.

Leva de 2 a 5 minutos. Não precisa de administrador nem de conta nova. Usa uns 0,8 GB com as aulas, ou 0,4 GB só com a pesquisa.

## O que melhora com uma conta extra

| Conta | Preço | Com ela | Sem ela |
|---|---|---|---|
| Gemini | grátis | a S✰phia fala com emoção, ouve sua pergunta no microfone e grava videoaulas | voz mais neutra; pergunta digitada; videoaula com voz reserva |
| Brave Search | cota grátis, pode pedir cartão | mais um buscador, menos chance de perder uma fonte | a pesquisa usa o Exa e a busca do Claude |
| Jev | pago por uso | poupa a cota do Claude em pesquisa grande | mesma resposta, gastando mais cota |
| Higgsfield | pago | imagem e vídeo novos para uma aula | biblioteca pronta: 29 cenários vivos, 145 ícones, 12 molduras, e fotos reais de licença livre |

## PC de empresa

O instalador fica todo na sua pasta, foi feito para usar o proxy e os certificados do Windows, e não pede administrador. Ainda não foi testado em todo tipo de rede de empresa. Se o PC não deixar rodar programas novos, entra o **modo leve**: a pesquisa usa só o Claude, e a aula abre numa página do navegador, sem videoaula. A videoaula baixa peças extras no primeiro uso, e a rede da empresa pode barrar. Ele não burla regra nenhuma da empresa. Não ponha nome, CPF nem documento de cliente na pesquisa ou na aula: o texto passa por serviços de fora.

## Privacidade

- Chaves entram numa página local do seu PC, nunca no chat, e ficam em `~/.claude/estudo-chaves.json`, que só o seu usuário lê.
- Quando a aula usa foto ou vídeo real, as palavras da busca vão para a Wikimedia Commons e a NASA.
- O texto das aulas vai para o serviço de voz: Google (com Gemini) ou Microsoft (sem). Sua pergunta vai para o Gemini ou para o seu Claude. No nível grátis, o Google pode usar o conteúdo para melhorar os produtos: não fale dado sensível.
- Se você ligar o Jev, trechos do pedido e das páginas vão para a TypeSafe, nos EUA.
- As buscas vão para os buscadores ligados (Exa, Brave, arquivo público do Reddit, YouTube, X). Redes sociais: só leitura.
- Não há servidor deste projeto, e nada é enviado ao autor.

## O que ele muda no seu Claude

A ferramenta fica em `~/.claude`: as pastas `estudo` e `sophia`, as skills `estudo`, `aula` e `videoaula-manga`, dois agentes, dois workflows e as ferramentas de busca do seu usuário. Em `settings.json` entra só `MCP_TIMEOUT`, se ainda não existir. O que já era seu fica como está; skill de mesmo nome é guardada, não apagada.

Fora de lá ficam só as suas pesquisas (`~/base-de-conhecimento`) e, depois da primeira videoaula, os vídeos com as peças (`~/videoaulas`) e o programa que transcreve a voz (`~/.cache/huggingface`). Remover a ferramenta não apaga essas pastas.

Peça ao Claude: "atualiza o /estudo", "conserta o /estudo", "liga outra conta no /estudo" ou "remove o /estudo".

## Licença

Código: MIT. Foto da primeira aula: CC BY-SA 4.0. Vídeo de apresentação: cada obra segue a licença listada em [propaganda/CREDITOS.md](propaganda/CREDITOS.md). Trilhas das videoaulas: CC BY 4.0, com crédito obrigatório a Kevin MacLeod; ele sai pronto no `CREDITOS.md` de cada vídeo. Artes feitas com IA (Higgsfield): pode usar, alterar e redistribuir, menos para treinar IA (regra da Higgsfield). O motor de vídeo é o [Remotion](https://www.remotion.dev/docs/license), grátis para pessoas e empresas de até 3 funcionários; empresa maior precisa da licença dele. Outros créditos em [CREDITOS.md](CREDITOS.md).
