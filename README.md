# Pesquisa Profunda

Plugin do Claude Code que pesquisa a fundo qualquer assunto e confere as fontes antes de entregar. Escrito em português do Brasil.

- Procura em sites, documentação, GitHub, Reddit, YouTube, X, TikTok, arquivos antigos (Wayback, Common Crawl) e artigos científicos.
- Divide o trabalho entre vários agentes. Depois, um auditor confere cada fonte sem ver o raciocínio de quem pesquisou.
- Guarda tudo em `base-pesquisa/`, dentro do seu projeto, num formato que qualquer IA lê depois.
- Antes de começar, faz poucas perguntas rápidas. Você responde com números ou "ok".

## Modos

| Modo | Para quê | Custo |
|---|---|---|
| Relâmpago | um fato, uma conta | quase nada |
| Econômico | pergunta comum | baixo |
| Padrão | tema com várias perguntas | médio |
| Profunda | decisão importante | alto |
| Ostensiva | "tudo sobre" um tema | muito alto; no plano Pro pode acabar a cota de 5 h |

A skill sugere o modo e você decide.

## Instalar

O jeito mais fácil: abra o Claude Code e cole o texto de [PROMPT-INSTALACAO.md](PROMPT-INSTALACAO.md). Ele instala passo a passo e pergunta antes de cada item.

Se preferir fazer na mão, rode no terminal:

```
claude plugin marketplace add https://github.com/preduzada/pesquisa-profunda.git
claude plugin install pesquisa-profunda@pesquisa-profunda --scope user
```

Abra uma sessão nova do Claude Code e digite `/pesquisa-profunda`. No primeiro uso, a skill mostra os conectores extras que você pode ligar e quanto cada um ajuda.

Precisa de Python 3.10 ou mais novo. Os conectores extras usam também uv, Node.js e git, e a skill mostra o comando quando faltar algum.

## Conectores

Nenhum é obrigatório. Sem eles, a skill usa a busca e a leitura do próprio Claude Code e as sondas grátis que ela traz (Hacker News, Reddit pelo arquivo Arctic Shift, Wayback, Common Crawl, OpenAlex, arXiv, GitHub e outras).

Os extras são instalados de vez no seu computador (`npm i -g` ou `uv tool install`), com versão fixa. Assim eles não baixam de novo a cada sessão, que era o que fazia a conexão cair por tempo esgotado.

| Conector | O que traz | Precisa de |
|---|---|---|
| Brave Search | busca principal | chave grátis |
| Exa | busca por significado, conteúdo de nicho | conta claude.ai |
| SearXNG | buscador próprio no seu PC | Docker |
| Reddit | posts e comentários pelo arquivo Arctic Shift | nada |
| YouTube e Video Extract | transcrição de vídeos | nada |
| xearch e TikTok | posts públicos, só leitura | nada |
| DeepWiki | explica repositórios do GitHub | nada |
| Jev | decisões pequenas e baratas, sem gastar o Claude | conta paga na TypeSafe |

## O que ficou de fora, e por quê

- **DuckDuckGo:** a busca dele cai em CAPTCHA quase sempre. Saiu em dezembro de 2026.
- **Reddit sem login direto:** desde maio de 2026 o Reddit bloqueia a leitura sem login, e o RSS acabou em novembro. A skill lê pelo arquivo público Arctic Shift, com atraso de horas a dias.
- **Mojeek e Startpage no SearXNG:** passaram a pedir prova contra robô. A skill não contorna esse tipo de barreira.

## Privacidade

- A skill nunca pede senha, chave ou cookie no chat. Quando algo precisa de chave, ela mostra o comando e você roda no seu terminal.
- No primeiro uso, ela pede seu OK antes de ler os arquivos e chats do projeto para aprender como você gosta de ler.
- Nada sai do computador além do que já passa pelo Claude e pelas buscas.

## Atualizar

```
claude plugin marketplace update pesquisa-profunda
claude plugin update pesquisa-profunda@pesquisa-profunda
```

## Licença

MIT. Partes de escrita vêm do humanizer-pt-br e do unslop; os créditos estão em `skills/pesquisa-profunda/CREDITOS.md`.
