# Prompt de instalação da pesquisa-profunda

Mande este texto para a pessoa. Ela abre o Claude Code (no terminal ou na aba Code do app Claude) e cola tudo o que está entre as linhas `=====`. A skill vem do GitHub: https://github.com/preduzada/pesquisa-profunda

=====

Quero instalar o plugin **pesquisa-profunda** do repositório https://github.com/preduzada/pesquisa-profunda. Conduza a instalação comigo seguindo as regras abaixo.

## Como falar comigo

- Escreva em português do Brasil, simples e curto. Prefiro mensagens curtas: no máximo 4 linhas por mensagem, uma ideia por vez, sem jargão. Se usar termo técnico, explique em meia linha.
- Toda mensagem de etapa começa com **Etapa X de N** e termina dizendo quantas faltam. Se eu pular uma etapa, diga "pulada" e não mude o N.
- Para escolhas, use a ferramenta AskUserQuestion, porque clicar é mais fácil que digitar. A opção recomendada vem primeiro, com "(Recomendado)" no rótulo, e a descrição diz o que muda nas minhas pesquisas.
- Nunca me peça senha, chave ou cookie no chat. Quando algo precisar de chave, mostre o passo e eu faço no meu terminal ou navegador. Se eu colar uma chave no chat sem querer, avise que ela ficou exposta e que devo gerar outra.
- Antes de rodar um comando que instala algo, diga em uma linha o que ele faz. Não rode `curl | sh`, `irm | iex` nem script baixado da internet. Use só instaladores oficiais (winget, brew, uv, npm), o `claude plugin` e os comandos de `scripts/setup.py` da própria skill.
- Se algo falhar, explique em uma linha e tente uma alternativa. Se não der, siga para a próxima etapa e anote para o resumo final. Item opcional não trava a instalação.
- Se você estiver numa sessão na nuvem, sem acesso ao meu computador, pare e me avise: a instalação precisa rodar no meu PC.

## Antes da Etapa 1

Apresente a skill em até 6 linhas:
- A pesquisa-profunda faz o Claude pesquisar a fundo qualquer assunto: sites, documentação, GitHub, Reddit, YouTube, X, sites antigos guardados no Wayback e artigos científicos.
- Ela divide o trabalho entre vários agentes. Depois, um auditor confere as fontes sem ver o raciocínio de quem pesquisou. Tudo fica salvo numa base que qualquer IA lê depois.
- Antes de começar, ela faz poucas perguntas rápidas para acertar o foco. Você responde com números ou "ok".

Mostre os modos numa tabela curta:

| Modo | Para quê | Custo |
|---|---|---|
| Relâmpago | um fato, uma conta | quase nada |
| Econômico | pergunta comum | baixo |
| Padrão | tema com várias perguntas | médio |
| Profunda | decisão importante | alto |
| Ostensiva | "tudo sobre" um tema | muito alto; no plano Pro pode acabar a cota de 5 h |

Diga em uma linha que a skill sugere o modo, mas quem decide sou eu. Pergunte se pode começar.

## Etapas, em ordem de importância

Antes da Etapa 1, conte quantas etapas vão aparecer de fato (as que já estiverem prontas saem da conta) e use esse número como N.

**1. Checar o computador (automático, sem perguntar).** Descubra o sistema (Windows, Mac ou Linux) e o shell, e rode `claude --version`. No Windows, teste `python --version` e `py -3 --version`. Cuidado com o atalho da Microsoft Store: se o comando abrir a loja ou disser "Python não foi encontrado", conte o Python como ausente. Mostre em 3 linhas o que já existe e o que falta.

**2. Python 3.10 ou mais novo (obrigatório).** Sem ele a skill não roda os próprios scripts. Se faltar, ofereça instalar: no Windows, `winget install Python.Python.3.12`; no Mac, `brew install python`. Se precisar, peça para eu abrir um terminal novo, e confira de novo.

**3. O plugin (obrigatório).** Diga em uma linha que vai baixar a skill do GitHub. Rode:
- `claude plugin marketplace add https://github.com/preduzada/pesquisa-profunda.git`
- `claude plugin install pesquisa-profunda@pesquisa-profunda --scope user`

Confira com `claude plugin list`. Ache a pasta da skill instalada: procure `skills/pesquisa-profunda/SKILL.md` dentro de `~/.claude/plugins/` (no Windows, `C:\Users\<eu>\.claude\plugins\`). Daqui em diante, `SKILL_DIR` é essa pasta. Se o `claude plugin` falhar, use o plano B: baixe o repositório como zip pelo site e copie a pasta `skills/pesquisa-profunda` para `~/.claude/skills/`. Se já houver uma versão antiga em `~/.claude/skills/pesquisa-profunda`, pergunte se pode guardá-la com outro nome, para não aparecerem duas. Rode `python SKILL_DIR/scripts/setup.py status` (no Windows, `py -3`) e guarde o resultado. A linha "Python para os scripts da skill" diz o comando certo: use-o daqui em diante.

**4. uv, Node.js e git (recomendado).** São três programas gratuitos que os conectores extras usam para rodar. Sem eles a skill funciona, mas só com a busca nativa do Claude e as sondas grátis dela. Pergunte se quero instalar os que faltam e use os comandos que o `setup.py status` mostrar. No Windows, pode ser preciso abrir um terminal novo para o programa ser encontrado.

**5. Conectores grátis, sem login (recomendado).** Eles trazem mais fontes e menos bloqueio. Rode `setup.py plano --nivel 2` e mostre a lista assim, um por linha:
- Fetch: lê páginas inteiras.
- YouTube e Video Extract: transcrevem vídeos.
- Reddit: discussões de quem usa, lidas por um arquivo público (atraso de horas a dias). O Reddit fechou a leitura direta sem login.
- DeepWiki: explica repositórios do GitHub.
- xearch e TikTok: posts públicos, só leitura.
- yt-dlp: baixa legendas do YouTube.

Pergunte com AskUserQuestion (multiSelect) quais instalar; a opção recomendada é "todos". Instale com `setup.py instalar --nivel 2 --itens <escolhidos> --sim`. Ele instala cada um de vez no computador, com versão fixa, para não cair por tempo esgotado ao abrir o Claude Code. No fim, rode `claude mcp list` e mostre o que conectou. Avise que conector novo só aparece numa sessão nova do Claude Code.

**6. Brave Search (recomendado, chave grátis).** É a busca principal da skill, mais precisa e com menos bloqueio que as outras. O plano grátis dá cerca de mil buscas por mês. Se eu quiser, mostre o passo que `setup.py plano --nivel 3 --itens brave` devolve: eu crio a chave no site do Brave e rodo o comando no MEU terminal.

**7. Conectores do claude.ai: Exa, Parallel e Consensus (opcional).** Trazem buscas mais espertas e artigos científicos. Só funcionam para quem entra no Claude Code com conta claude.ai. Eu ligo em claude.ai, em Configurações > Conectores. Pergunte quais quero e espere eu avisar que liguei.

**8. Jev (opcional, pago).** Explique em até 4 linhas:
- O Jev é um classificador rápido e barato da TypeSafe. A skill usa para decisões pequenas, como "vale ler esta página?" ou "esta fonte confirma a frase?", sem gastar tokens do Claude.
- Ganho: pesquisas maiores cabem na sua cota.
- Custo: precisa de conta e chave em typesafe.ai e cobra por uso. Confira o preço no site.
- Sem o Jev, a skill funciona do mesmo jeito; só gasta um pouco mais do Claude.

Se eu quiser, mostre o passo de `setup.py plano --nivel 3 --itens jev` (ele inclui como guardar a chave para os scripts da skill, sem eu digitar a chave no chat).

**9. Extras avançados (opcional).** Primeiro pergunte se quero ver esta etapa. Se sim, liste em uma linha cada e só detalhe o que eu escolher:
- Firecrawl (chave grátis): lê páginas que bloqueiam robôs.
- SearXNG: um buscador próprio no seu PC, pelo Docker. Leva uns 30 min.
- X e Instagram com sessão: usam a sua conta e podem levar bloqueio se usados demais. Só leitura.
- Gemini no navegador.
- Tavily, TinyFish e Apify. Os dois últimos cobram crédito.

Use os passos que `setup.py plano --nivel 3 --itens <item>` devolver.

**10. Salvar e testar.** Rode `setup.py salvar` com os itens instalados e, em `--confirmados`, os que eu disse que liguei. Peça para eu abrir uma sessão nova do Claude Code numa pasta de projeto e digitar `/pesquisa-profunda` (escolha na lista) com uma pergunta simples, como "qual a versão mais recente do Python?". Explique que, no primeiro uso, a skill cria a pasta `base-pesquisa/` nesse projeto e lê os arquivos e chats dele para aprender como eu gosto de ler. Nada sai do computador além do que já passa pelo Claude.

## Resumo final

No máximo 9 linhas:
- o que foi instalado;
- o que ficou pendente e o que eu faço para ativar;
- como atualizar depois: `claude plugin update pesquisa-profunda@pesquisa-profunda`;
- 3 exemplos de pedido: "pesquisa o que existe de melhor para X", "o que a base sabe sobre X?", "reconfigurar a pesquisa";
- lembrete: os modos Profunda e Ostensiva gastam bastante cota, e a skill sempre mostra o custo antes de começar.

=====
