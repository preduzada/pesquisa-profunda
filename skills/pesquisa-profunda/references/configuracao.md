# Configuração no primeiro uso

Leia este arquivo inteiro no primeiro uso, ou quando o usuário pedir para reconfigurar ou ligar um conector.

## 1. Censo

Rode `python scripts/setup.py status` (aqui e abaixo, `scripts/` é a pasta `scripts` da skill, com caminho absoluto, e `python` é o Python real: no Windows `py -3` ou `python`, no Mac e Linux `python3`; o `status` imprime qual usar). Ele lista o que já existe: Python, uv, Node, git, yt-dlp, Docker e os MCPs cadastrados no Claude Code. No Windows, `python3` costuma ser o atalho da Microsoft Store: se o comando abrir a loja ou disser "Python não foi encontrado", conte o Python como ausente. Use o resultado para marcar, em cada nível, o que já está pronto e para recalcular o tempo.

## 2. Menu de níveis (mostre sempre, com os quatro níveis)

Mostre a tabela abaixo ao usuário. Os tempos são de uma máquina sem nada instalado; diga que o tempo real cai com o que o censo achou e que `setup.py plano` dá o número exato. Depois pergunte qual nível ele quer. Marque o nível 2 como recomendado, salvo se o usuário já disse que quer o máximo.

As notas vão de 0 a 10:
- **Poder**: quantas camadas da internet a pesquisa alcança (web, redes, vídeo, código, arquivo, acadêmico, notícia do dia).
- **Velocidade**: quão rápido a pesquisa chega a uma resposta boa.
- **Economia**: quanto texto inútil deixa de entrar no contexto (transcrição pronta, trecho em vez de página inteira, RSS). Nota alta = menos tokens por pesquisa.
- **Média**: média simples das três.

| Nível | O que entra | Poder | Velocidade | Economia | Média | Configuração completa | Segue sozinho? |
|---|---|---|---|---|---|---|---|
| **1. Só o que já tenho** | Busca e leitura nativas do Claude + sondas grátis da skill (HN, arquivo, sitemap, arXiv, GitHub, small web) | 4 | 5 | 3 | **4,0** | 0 a 2 min | Sim, não chama você |
| **2. Sem login (recomendado)** | Nível 1 + leitura de página, YouTube, vídeo, X (índice), TikTok, Reddit, DeepWiki, yt-dlp | 7 | 7 | 7 | **7,0** | 15 min; até 30 min se faltar uv, Node ou git | Quase: pede 1 OK e segue. Chama você de 1 a 3 vezes a mais só se faltar uv, Node ou git |
| **3. Tudo** | Nível 2 + Brave, Firecrawl, Tavily, Exa, Parallel, TinyFish (cobra crédito), Apify (cobra crédito), Consensus, SearXNG próprio, X e Instagram com sessão, Gemini, Jev | 10 | 9 | 9 | **9,3** | 2h30 a 3h; pode ser feito em partes | Não: chama você 13 vezes (16 se faltar uv, Node ou git): contas, chaves, Docker, login no navegador, autorizar conectores |
| **4. Específicos** | Só os itens que o usuário escolher na lista da seção 4 | 4 a 10 | 5 a 9 | 3 a 9 | **4,0 a 9,3** | soma do tempo de cada item | Depende: itens sem login seguem sozinhos; cada item com login chama você 1 vez |

Frase de cada nível (mostre junto da tabela):
1. "Funciona agora. Acha o principal da web aberta, mas lê páginas inteiras, gasta mais tokens e quase não enxerga redes sociais."
2. "Melhor custo-benefício. Abre vídeo, redes, código e arquivo sem criar conta nenhuma."
3. "Alcance máximo. Buscadores com cota própria, leitura de página bloqueada e redes com sessão. Leva tempo, pede várias ações suas e dois conectores cobram crédito."
4. "Você monta o kit. Bom para quem já sabe o que quer ou só quer adicionar um item."

No nível 4, mostre a lista da seção 4 em tabela e peça os ids. Depois rode `setup.py plano --itens <ids>`: ele imprime a nota e o tempo exatos da escolha. Mostre esses números antes do OK.

## 3. Executar o plano

1. Rode `python scripts/setup.py plano --nivel <1|2|3> [--itens a,b,c]`. Ele imprime cada passo marcado como `auto` (você faz) ou `voce` (o usuário faz), com o tempo.
2. Mostre o plano em até 8 linhas e peça um OK único para os passos `auto`.
3. Com o OK, rode `python scripts/setup.py instalar --nivel <n> [--itens ...] --sim`. Ele roda `claude mcp add` só dos itens sem login e pula os já cadastrados.
4. Se o plano pediu um pré-requisito (uv, Node, git), o usuário instala, fecha e abre o Claude Code, e você roda `instalar` de novo na sessão nova. Sem reiniciar, o PATH antigo faz o `instalar` pular tudo.
5. Passos `voce`: entregue um de cada vez, em passos numerados curtos, e espere "feito" ou "depois". O usuário digita chave, senha e código no terminal dele ou no navegador. Você nunca pede que ele cole chave ou senha no chat.
6. MCP novo só aparece numa sessão nova do Claude Code. Diga isso uma vez no fim e siga: a pesquisa usa o que já está ativo e o resto entra na próxima sessão.
7. Grave a escolha: `python scripts/setup.py salvar --nivel <n> [--itens ...] --confirmados <ids que o usuário disse "feito">`. Isto cria `.pesquisa-profunda/config.json` com o nível, os itens, a cadeia de busca e os pendentes. Conectores do claude.ai (Exa, Parallel e outros) só entram na cadeia por `--confirmados`.
8. Quando o usuário disser que fez um pendente, rode `salvar` de novo com o mesmo nível e o id em `--confirmados`. A cadeia é recalculada.

**Pronto quando:** `config.json` existe e cada passo `voce` está feito ou listado em `pendentes`.

## 4. Catálogo de itens

Tempo = configuração completa, com os pré-requisitos já instalados. "Você" = o que só o usuário pode fazer.

### Pré-requisitos

| id | Item | Para quê | Tempo | Você |
|---|---|---|---|---|
| `uv` | uv (traz `uvx`) | MCPs em Python | 3 min | `winget install astral-sh.uv` (Windows) ou `curl -LsSf https://astral.sh/uv/install.sh \| sh` (Mac/Linux) |
| `node` | Node.js 18+ (traz `npx`) | MCPs em JavaScript | 5 min | `winget install OpenJS.NodeJS.LTS`, `brew install node` (Mac) ou o instalador de nodejs.org |
| `git` | git | MCPs instalados do GitHub | 3 min | `winget install Git.Git` ou `xcode-select --install` (Mac) |

Depois de instalar qualquer pré-requisito, feche e abra o Claude Code.

Os comandos exatos, com versão fixa, ficam só em `scripts/setup.py` (tabela `CAT`). O `plano` imprime o comando de cada passo. Se `claude` não estiver no PATH, mostre esses comandos para o usuário rodar.

### Sem login (o agente instala sozinho depois do OK)

| id | Item | Ganho | Tempo |
|---|---|---|---|
| `sondas` | Sondas grátis da skill | HN, Wayback, Common Crawl, sitemap, probe e mdfetch (do front ao dado), OpenAlex, arXiv, GitHub, Hugging Face, Stack Exchange, Wikipedia, feeds, small web, podcasts | 0 min |
| `fetch` | Fetch | leitura de página em partes (menos tokens) | 1 min |
| `youtube` | Transcrição do YouTube | lê vídeo como texto | 2 min |
| `video-extract` | Video Extract | transcrição e quadros de vídeo de várias plataformas | 3 min |
| `xearch` | xearch | busca de posts do X por índice web | 2 min |
| `tiktok` | TikTok | busca, perfis, comentários, transcrição | 2 min |
| `reddit` | Reddit (arquivo Arctic Shift, sem chave) | posts, fios e comentários com atraso de horas a dias; a busca exige subreddit | 1 min |
| `deepwiki` | DeepWiki | perguntas sobre qualquer repositório público | 1 min |
| `ytdlp` | yt-dlp | busca e legenda de vídeo pela linha de comando; `vtt_to_text.py` limpa a legenda | 2 min |

### Com login ou chave (o usuário faz a parte da conta, 1 chamada por item)

| id | Item | Ganho | Tempo | O que o usuário faz |
|---|---|---|---|---|
| `brave` | Brave Search | busca de qualidade, notícias, vídeos | 10 min | Cria conta e chave em brave.com/search/api |
| `firecrawl` | Firecrawl | lê página bloqueada ou com muito JavaScript | 10 min | Cria conta e chave em firecrawl.dev |
| `tavily` | Tavily | busca e extração com trechos prontos | 5 min | Cadastra; na sessão seguinte autoriza em `/mcp` |
| `exa` | Exa | busca neural: conteúdo fora do mainstream, "páginas parecidas" | 5 min | Liga o conector no claude.ai (Configurações > Conectores) |
| `parallel` | Parallel | pesquisa profunda terceirizada e enriquecimento em lote | 5 min | Liga o conector no claude.ai |
| `tinyfish` | TinyFish | automação de navegador e extração em página difícil | 5 min | Liga o conector no claude.ai. Cobra crédito |
| `apify` | Apify | raspadores prontos de redes e mapas | 5 min | Liga o conector no claude.ai. Cobra crédito |
| `consensus` | Consensus | papers revisados por pares | 5 min | Liga o conector no claude.ai |
| `searxng` | SearXNG próprio | metabusca ilimitada com motores alternativos | 20 a 40 min | Instala e abre o Docker Desktop (pode pedir reinício) |
| `x-sessao` | X com sessão (twikit) | X ao vivo, threads, perfis | 15 min | Exporta os cookies da própria conta. Risco de bloqueio da conta em excesso |
| `instagram` | Instagram com sessão | perfis e posts públicos | 20 min | Escolhe um MCP de comunidade e faz login. Risco de bloqueio da conta |
| `gemini` | Gemini no navegador | segunda opinião para cruzar conclusões | 10 min | Instala a extensão e deixa uma aba logada no Gemini |
| `jev` | Jev (TypeSafe) | decisor barato para triagem e rerank; economiza tokens | 10 min | Cria a chave em typesafe.ai |

Conectores do claude.ai só existem para quem entra no Claude Code com conta claude.ai. Com chave de API da Anthropic, pule esses itens.

## 5. Segurança da configuração

- `-s user` liga o MCP em todos os projetos do usuário. Diga isso antes do OK.
- Leia o README de qualquer MCP de comunidade antes de cadastrar. Use a versão fixa do `CAT`; ao atualizar, troque a versão lá e confira o changelog.
- MCPs de rede social: só ferramentas de leitura (`get_*`, `search_*`). Depois de cadastrar X ou Instagram, peça ao usuário para abrir `/mcp`, ver a lista real de ferramentas do servidor e pôr em `permissions.deny` de `~/.claude/settings.json` o nome exato de **toda ferramenta que não começa com `get_` ou `search_`** (ex.: `mcp__twitter__send_tweet`, `retweet`, `like_tweet`, `unfavorite_tweet`, `follow_user`, `unfollow_user`, `block_user`, `mute_user`, `bookmark_tweet`, `delete_tweet`, `create_poll`, `vote`, `send_dm`, `add_list_member`, `edit_list`, `join_community`). Use nomes exatos, sem curinga. Faça o mesmo no MCP de Instagram. Uma página com injeção não consegue usar ferramenta bloqueada.
- Chave e cookie: o `plano` já imprime o passo no formato do sistema. O usuário digita a chave num prompt sem eco e o comando a usa pela variável. Windows (PowerShell, não o cmd): `Read-Host -AsSecureString`, depois `-e "NOME=$env:NOME"`. Mac e Linux (bash e zsh): `printf "NOME: "; read -rs NOME; echo; export NOME`, depois `-e NOME="$NOME"` (não use `read -p`: no zsh, o shell padrão do Mac, `-p` é outra coisa e o passo falha). Assim o segredo não fica no histórico do terminal. Ele fica gravado no `~/.claude.json`, como em qualquer MCP: diga isso ao usuário. Nunca no chat, nunca na base de pesquisa. Os scripts do Jev leem `TYPESAFE_API_KEY` do ambiente: no Windows o `plano` mostra o comando `[Environment]::SetEnvironmentVariable(...)` para persisti-la; no Mac e Linux o usuário digita a linha `export` no `~/.zshrc` ou `~/.bashrc` ele mesmo.
- No Windows, os comandos com `npx` levam `cmd /c npx`; o `plano` e o `instalar` já fazem isso. Nenhum `npx -y` roda sem versão fixa (`pacote@x.y.z`), e os MCPs de GitHub levam o commit. O `yt-dlp` é a exceção, sem versão fixa de propósito: o YouTube muda toda semana e a versão velha quebra (`uv tool upgrade yt-dlp`).
- SearXNG fica preso a `127.0.0.1`, sem acesso da rede local.
