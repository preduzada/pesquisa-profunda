# Hierarquia de fontes: por onde ir primeiro, como julgar, como achar o escondido

## Índice
1. Roteamento: tipo de pergunta → ordem das camadas
2. Julgar fontes (tiers, independência, frescor, incentivo)
3. Escolher as melhores fontes e achar alternativas
4. Achar o escondido: 4a arquivo e não indexado, 4b escada do front ao dado, 4c dorks vivos e mortos
5. Achar o raro: busca invertida, small web, comunidades parcialmente indexadas, mídia, idioma local
6. Achar o novo demais
7. Mapa de comunidades e canais por domínio
8. Perguntas de ofício (checklist)
9. Plano para "todos os buscadores grátis caíram"
10. Ética e falhas esperadas

Se um subcomando do `free_sources.py` falhar, use a receita `curl` ao lado.

## 1. Roteamento

A pergunta decide a ordem. Comece pela camada onde a **verdade nasce**, não onde a busca é mais fácil.

| Tipo de pergunta | Comece por | Depois | Verifique em |
|---|---|---|---|
| "Como funciona X" / documentação | L1 oficial (docs, repo, paper) | DeepWiki, comunidades que usam | código/changelog real |
| "O que há de novo em X" / tendência | **L4 fronteira**: X, HN `date`, GitHub `pushed-after`, arXiv `date`, newsletters | L2 reação da comunidade | L1: anúncio oficial, commit, release |
| "As melhores ferramentas/skills/repos de X" | GitHub (`github-repos`, estrelas **e** `updated`), listas "awesome", DeepWiki | HN/Reddit (uso real, reclamações), YouTube (demos) | testar/ler o código; issues abertas; data do último commit |
| "O que as pessoas realmente acham/usam" | L2: Reddit, HN comentários, X, YouTube comentários, fóruns | cética: críticas, issues | amostra de fontes primárias (quem é e se usa de fato) |
| "Isso é verdade?" / checagem | fonte primária da afirmação (origem do número/citação) | checadores, arquivo histórico (versão original da página) | ≥2 origens independentes |
| "Isso sumiu / era assim / quem fez primeiro" | **L3 arquivo**: Wayback CDX, Common Crawl, sitemap, Wikipedia (histórico) | fóruns antigos, newsletters antigas | datas dos snapshots |
| Pesquisa acadêmica / científica | OpenAlex, arXiv, Crossref, Consensus | citações para frente/trás, replicações, retratações | o paper, não o resumo |
| Mercado, empresa, preço | registro oficial, site da empresa, filings, páginas de preço (Wayback para histórico) | imprensa especializada, comunidades de clientes | planilha de origens; datas |
| Local / Brasil / outro idioma | busca com `region`/idioma nativo, fóruns locais, YouTube local | imprensa regional, órgãos oficiais | tradução do trecho original |
| Produto/serviço/golpe | reclamações (Reclame Aqui, Reddit, fóruns), registro/regulador | YouTube/TikTok (reviews), X | domínio, histórico (Wayback), CNPJ/registro |
| "Tudo sobre X" (ostensivo) | L0 → L1 → L2 → L3 → L4, nessa ordem, em ondas | lacunas | auditoria completa |

**Regra do primeiro conector**: para descoberta, use a cadeia de busca gravada em `.pesquisa-profunda/config.json` (padrão: Brave → Exa → SearXNG → Tavily/Parallel → WebSearch nativo, só os instalados). Para cada rede, o conector próprio da rede vem primeiro (X → xearch, YouTube → MCP youtube).

**Reddit em 2026:** Reddit fechou a leitura sem login (`.json` 403 desde 30/05/2026, RSS encerrado em 13/11/2026, apps novos só com aprovação). Caminho que funciona: achar o fio com `site:reddit.com` (Brave, Exa ou SearXNG) e ler post e comentários com `free_sources.py reddit-thread URL` ou o MCP reddit, ambos pelo arquivo público Arctic Shift (atraso de horas a dias). Conte como T4 (pista), com a data do arquivo.

## 2. Julgar fontes

### Tier (quem fala)
| Tier | Tipo | Exemplos | Uso |
|---|---|---|---|
| T1 | **Primária / oficial** | documentação, código, release notes, paper original, dado bruto, registro, filing, declaração do próprio autor, transcrição integral | pode sustentar conclusão sozinha (com data) |
| T2 | **Especialista / secundária de peso** | imprensa investigativa, análise de quem tem acesso e histórico, revisões sistemáticas, mantenedores falando fora do repo | sustenta junto de outra origem |
| T3 | **Secundária geral** | notícia que repete, blog técnico, preprint, tutorial, Wikipedia | contexto; achar a origem |
| T4 | **Comunidade** | Reddit, HN, fórum, comentário, review | **pista e sentimento**, não prova; a exceção é quando o próprio autor é primário |
| T5 | **Anônimo / agregador / SEO / IA-gerado** | listas "top 10", farm de conteúdo, resumo de IA sem fonte, repost | só para achar pistas; nunca sustenta afirmação |

Social e IA: tweet é T1 apenas para "o que a pessoa disse"; para o fato que ela comenta, é T4. Saída de IA (Gemini, Perplexity, resumo de busca) é **pista T5** até rastrear ao original.

### Cinco testes (aplique mentalmente a cada fonte relevante)
1. **Proximidade**: viu/fez/mediu, ou repetiu? Quanto mais perto do evento, melhor.
2. **Independência (origem)**: de onde isso veio? Dez sites que citam a mesma nota técnica = **uma** origem. Para contar corroboração, conte origens, não URLs. Cada fonte recebe `origem` no `base.py fonte`.
3. **Incentivo**: quem ganha se eu acreditar? Fornecedor falando do próprio produto, afiliado, assessoria, concorrente, ativista. Incentivo não anula, mas pede segunda origem.
4. **Frescor × meia-vida**: preço/versão/lei/benchmark envelhecem em dias a meses; história não envelhece. Fonte fora da meia-vida da afirmação é rebaixada um grau.
5. **Verificabilidade e histórico**: dá para reabrir o original? O autor acerta com frequência? A página mudou (compare Wayback)?

Sinais de alerta: sem data, sem autor, sem link para a origem, números redondos demais, texto idêntico em outros sites, URL com muito parâmetro de afiliado, "estudos mostram" sem estudo, citação que não existe ao reabrir (comum em saída de IA), imagem sem origem.

### Perfil de fonte (guarde na base)
Para fontes que você volta a usar, crie a ficha `base-pesquisa/fichas/fonte-<nome>.md`: o que cobre bem, viés/incentivo, histórico de acerto, como acessar (feed, API), tier típico. Isso é o que faz a skill "aprender a julgar fontes" com o tempo.

## 3. Escolher as melhores fontes e achar alternativas

- **Ranking de uso**: T1 → T2 → T4 (para sentimento e pistas) → T3 → T5. Mas dentro do tier, prefira: mais perto do evento, mais recente dentro da meia-vida, com histórico de acerto, e **menos lida** (a fonte que todo mundo cita já está na primeira página; o valor está logo abaixo).
- **Diversidade deliberada**: toda conclusão importante deve ter pelo menos uma fonte de cada perfil: oficial, prática (quem usa), crítica (cético), e outra região/idioma. Se faltar um, é lacuna a declarar.
- **Achar fontes alternativas**: (a) siga *quem cita e quem é citado* pela fonte principal; (b) veja *quem os especialistas seguem* (listas, blogrolls, "ferramentas que uso"); (c) busque o **mesmo fato em outro idioma** e na imprensa especializada de outro país; (d) busque a **comunidade** onde o assunto é discutido de dentro (fórum do produto, Discord público, mailing list, issues do repo); (e) Exa com a descrição da fonte ideal ("blog pessoal de engenheiro que relata X em produção"); (f) newsletters do nicho via `free_sources.py feeds`; (g) autores de papers e mantenedores de repos, que costumam ter blog e canal próprios.
- **Monte a lista "o que acompanhar"** no relatório: 5–15 canais/autores/feeds/repos que continuam entregando valor sobre o tema, com tier e frequência.

## 4. Achar o escondido (arquivado, não indexado, sem link)

### 4a. Arquivo e não indexado

A skill `ever-just/deep-research` recuperou 26 PDFs do índice do Wayback que o Google nunca devolveu. O que funciona:

1. **Wayback CDX por tipo de arquivo**: `free_sources.py wayback-cdx "dominio.com/*" --mime application/pdf --n 100` (também planilha `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `application/msword`, `text/csv`, `application/vnd.ms-powerpoint`). Pause ~1,5 s entre chamadas (a sonda recua só em 429/5xx). O CDX é intermitente (200 em 1 s e timeout na mesma hora): use `-m 60` e **repita uma vez com pausa** antes de descartar.
2. **Páginas que existiram**: `wayback-avail URL` para o snapshot mais próximo de uma data; compare versões (o que foi removido é informação).
3. **Common Crawl**: `cc-index "dominio.com/*" --n 50` lista URLs que o crawler achou, inclusive páginas sem link interno.
4. **Sitemap e robots**: `sitemap dominio.com` mostra páginas sem link no menu (`.xml.gz` e `lastmod` incluídos; procure `news-sitemap.xml`, últimas 48 h). `Disallow` não é autorização: listar `Sitemap:` é ok, raspagem pesada não.
5. **Caminhos prováveis (HEAD apenas)**: `/press`, `/media-kit.pdf`, `/annual-report.pdf`, `/investors`, `/changelog`, `/status`, `/security`, `/.well-known/`, `/blog/feed`, `/docs/llms.txt`, `/llms-full.txt`, `/api/`, `/sitemap.xml`. Poucas requisições, sem força bruta.
6. **Operadores**: veja §4c (quais ainda funcionam em 2026).
7. **Plataformas intermediárias**: eventos (Sched, Eventbrite, Meetup), slides (SlideShare, Speaker Deck), repositórios (GitHub, GitLab, Codeberg), preprints (arXiv, SSRN, OSF), datasets (Zenodo, Kaggle, HF), transcrições (YouTube), arquivos (archive.org, Internet Archive Scholar, Library of Congress, Biblioteca Nacional), diários oficiais.
8. **Wikipedia como mapa**: leia as *Referências* e os *Links externos*; a página de discussão e o histórico mostram disputas e fontes removidas.
9. **PDF e planilha**: extraia texto; busque números com regex; anote página.

### 4b. Escada do front ao dado

Do mais leve e legítimo ao mais pesado; **pare no primeiro degrau que entrega**. Só conteúdo público, UA identificado, poucas requisições. No PowerShell use `curl.exe`.

1. **Peça markdown.** `free_sources.py mdfetch URL` ou `curl -sL -H "Accept: text/markdown" -D - URL`; depois o sufixo `.md` e `/llms.txt` (uma tentativa e siga: só ~28% dos domínios publicam). Sites Cloudflare com "Markdown for Agents" (12/02/2026) respondem `text/markdown` com `x-markdown-tokens` e `Content-Signal`; respeite `ai-input=no`. Alguns sites anunciam `/.well-known/search?q=`.
2. **Dado estruturado na própria página.** `free_sources.py probe URL [--js N]` lista JSON-LD, Open Graph, `__NEXT_DATA__` (o JSON da rota sai em `/_next/data/<buildId>/<rota>.json`), `__NUXT__`, `<link rel=alternate>` (feeds, JSON, oEmbed), `api.w.org` e dicas de endpoint. Next app router (`self.__next_f.push`) não tem esse JSON: use markdown ou JSON-LD.
3. **API pública documentada.** WordPress: `free_sources.py wp SITE --kind posts` ou `curl -s "https://SITE/wp-json/wp/v2/posts?per_page=20&_fields=id,date,link,title"`. RSS/Atom, sitemap, OpenAPI (HEAD em `/openapi.json`, `/swagger.json`, `/v3/api-docs`). GraphQL aberto de propósito: **uma** consulta de introspecção por `curl`; erro "introspection disabled" = pare.
4. **Aba Network sem instalar nada.** Navegue a página pública no Claude in Chrome ou no Browser pane e use `read_network_requests` com `urlPattern` "api", "json" ou "graphql"; repita o GET achado por `curl`, **sem** cookies. Nunca copie `Authorization` ou cookies do usuário nem use `javascript_tool` com `fetch` autenticado.
5. **Arquivo em vez de bater no site.** Wayback CDX e Common Crawl (`free_sources.py cc-fetch URL` lê o índice e baixa só o registro WARC por `Range`; cai para os 3 crawls mais novos):
```
CDX="https://web.archive.org/cdx/search/cdx"
curl -s -m 60 "$CDX?url=SITE/preco&output=json&fl=timestamp,statuscode,digest&filter=statuscode:200&collapse=timestamp:6"  # 1 por mês
curl -s -m 60 "$CDX?url=SITE/preco&output=json&fl=timestamp,digest&collapse=digest"                                     # só quando mudou
curl -s -m 90 "$CDX?url=SITE&matchType=domain&fl=original&collapse=urlkey&limit=2000"                                   # URLs conhecidas
curl -sL -m 60 "https://web.archive.org/web/20240115id_/https://SITE/pagina"                                             # original sem toolbar
```
6. **Pistas externas.** GitHub: `gh search code '"api.EMPRESA.com" language:python' --limit 10` (com o `gh` instalado; uma chamada por vez; limite baixo). Subdomínios por certificado: `free_sources.py crtsh DOMINIO` (crt.sh leva até 90 s; só liste, não varra portas). Metadados de PDF (`pdftotext`, `pypdf`): ferramenta e data de criação, não nomes de autores.
7. **Último recurso.** Leitor externo `curl -s https://r.jina.ai/<URL>` (a URL passa por terceiro: só página pública; vem de cache, confira a data), navegador, Firecrawl/TinyFish/Apify pelas regras de orçamento.

**Parada:** 429, 403 por política (Reddit), tela de login, paywall, CAPTCHA ou "challenge" (Turnstile, archive.today) é o **fim**: registre lacuna. Fora do escopo: imitar impressão digital TLS de navegador, força bruta de caminhos, `.git` exposto, painéis `/admin`, fuzzing de schema.

### 4c. Dorks vivos e mortos em 2026

| Motor | Valem | Mortos ou instáveis |
|---|---|---|
| Google | `"frase"`, `-`, `OR`, `*`, `site:`, `filetype:`, `intitle:`/`allintitle:`, `inurl:`, `intext:`, `before:`/`after:`, `AROUND(N)`, `()` | `cache:` (parou em set/2024: use Wayback), `link:`, `info:`, `~`, `+`, `loc:`; `related:` instável |
| Brave (doc oficial, 05/12/2026) | `ext:`, `filetype:`, `inbody:`, `intitle:`, `inpage:`, `lang:`, `loc:`, `site:`, `+`, `-` | — |
| Bing (doc oficial) | `"frase"`, `()`, `AND`/`OR`/`NOT` em maiúsculas; só os 10 primeiros termos contam | `contains:`, `ip:`, `linkfromdomain:` e operadores do Yandex: não verificados |

Os números por operador do Google vêm de um teste de fornecedor (cloro.dev, ago/2026: `site:` e `intitle:` 100%, `inurl:` 74%, `related:` 44%; o próprio autor chama o teste de fraco): use como **teste de fornecedor**, não como fato. Quando o Google devolve lixo, repita no Brave com `inbody:`. Receitas: documento que o Google não mostra, `site:dominio.gov filetype:pdf "frase rara" after:2024-01-01`; no Brave, `inbody:"frase" ext:pdf`.

## 5. Achar o raro e fora do mainstream

- **Small web, estado real em 05/12/2026**: Wiby `wiby.me/json/?q=<q>` funciona; Mwmbl `mwmbl.org/api/v1/search/?s=<q>` funciona (a barra final é obrigatória); Kagi Small Web é **feed**, não busca (`kagi.com/smallweb/appreciated`, Atom); Marginalia `api2.marginalia-search.com/search?query=<q>` com cabeçalho `API-Key: public` dá 429 com frequência (intermitente: repita com pausa; a chave grátis é decisão do usuário); Mojeek (CAPTCHA) e Stract (devolve SPA) não servem a agente; Yep e Presearch não verificados. Um SearXNG próprio só tem os motores que o usuário ligou. Blogs pessoais: procure `/blog`, `/notes`, `/til`, `/now`.
- **Exa neural**: descreva a página; peça "parecidos com" uma boa fonte já achada.
- **Jargão de insider**: pesquise como quem faz diz (nome de função, flag, sigla, gíria do ofício), não como leigo.
- **Outros idiomas**: repita as consultas centrais em 2–4 idiomas relevantes (japonês e chinês para eletrônica/IA/hardware, alemão para engenharia, espanhol/português para mercado latino, russo para segurança), traduzindo com termos técnicos, não literal. Arquivos nacionais: Arquivo.pt `arquivo.pt/textsearch?q=<q>&maxItems=N` (web .pt/.br morta), `pt.wikipedia.org/w/api.php`. Naver, Baidu, Yandex e Seznam não foram testados.
- **Cauda longa de comunidades**: issues de repositório (`gh search issues "termo" --sort created`; Discussions por GraphQL `search(type: DISCUSSION)`), threads antigas, comentários do HN, "Ask HN"/"Show HN", Stack Exchange específicos (`stackexchange --site`).
- **Comunidades parcialmente indexadas**: Telegram `t.me/s/<canal>?q=<termo>` busca em canal público com pré-visualização (`free_sources.py telegram CANAL --q TERMO`); descoberta por Telegago, Lyzem, TGStat, Telemetr. Discord não tem busca global (Disboard só descobre servidor; é evidência fraca); Slack e Zulip não têm índice aberto (Zulip público dá 401). Listas de e-mail: `lore.kernel.org/all/?q=<public-inbox>&x=A` (Atom; filtros `s:` e `d:20261101..`), `mail-archive.com`, `site:groups.google.com`, Usenet no archive.org. Os feeds trazem e-mails de autores: não colete.
- **Newsletters**: Substack por publicação `https://<pub>/api/v1/archive?search=<q>&limit=N` (só esses dois parâmetros; `sort` e `offset` dão 400); busca de publicações `substack.com/api/v1/publication/search?query=<q>&page=0&limit=3&skipExplanation=true&sort=relevance`; feeds por `free_sources.py feeds`. Beehiiv e Buttondown não testados.
- **Podcasts**: iTunes Search `itunes.apple.com/search?term=<q>&media=podcast` devolve o `feedUrl` (`free_sources.py itunes-podcast`); leia `<podcast:transcript>` no RSS; Listen Notes e Podscan exigem chave; transcrição própria só com OK do usuário (custo).
- **YouTube em escala**: descubra com `yt-dlp "ytsearch5:<q>" --flat-playlist --print "%(id)s | %(title)s"` (sem data em modo flat); legendas por MCP `youtube` ou `--skip-download --write-auto-subs`; espace as chamadas (429).
- **Hugging Face sem chave**: `huggingface.co/api/models?search=<q>&sort=lastModified`, `/api/datasets?search=`, `/api/papers/search?q=` (`free_sources.py hf`). Modelos do mês com 0 curtidas são fluxo novo, de baixa qualidade.
- **Academia**: OpenAlex sem chave divide US$ 0,10/dia por IP (chave grátis dá US$ 1/dia: **peça ao usuário**, nunca crie; `OPENALEX_API_KEY`); Semantic Scholar dá 429; Crossref funciona; CORE v3 funciona (barra final e `-L`); Unpaywall exige e-mail real (não use o e-mail do usuário sem OK).
- **Redes abertas**: Mastodon `/api/v1/timelines/tag/<tag>` e Lemmy `/api/v3/search` funcionam; busca de status do Mastodon exige login; Bluesky público deu 403 nesta rede; GDELT: 1 requisição a cada 5 s.
- **Quem cita quem**: papers que citam o papel central (OpenAlex "cited by"), repositórios que listam o seu como dependência, `awesome-*` de nicho.
- **Busca invertida** (BrowseComp): a pergunta "impossível" tem poucos atributos verificáveis, difíceis de achar juntos. Extraia 3–5 atributos (data, local, número, nome parcial, relação), escolha o **mais raro**, monte a consulta com `intext:`/`inbody:` e uma frase que a resposta teria de conter (formato de número, jargão, nome de arquivo, extensão), rode em 2 idiomas, e só então confira os outros atributos. Travou após ~10 variações: mude de **camada** (arquivo, lista de e-mail, GitHub, transcrição), não de palavras. Persistência vale mais que genialidade.

## 6. Achar o novo demais

Conteúdo com horas ou dias normalmente **não está** em buscadores gerais. Use fontes de fluxo:
- X (xearch `freshness=day|week`, `sort=latest`), HN `--sort date --days 7`, GitHub `github-repos --sort updated --pushed-after <há 14 dias>` e `--sort stars` com `created:>` na query, arXiv `--sort date`, HF `hf://models/trending` e `hf://papers/trending`, feeds RSS de blogs oficiais, changelogs, `brave_news_search` e SearXNG `time_range=day|week`.
- Sinais de "ainda não consolidado": poucos links entrando, repositório com semanas, tweet de mantenedor, discussão em issue. Marque **grau C ou D** e escreva "emergente".
- **Triangule o novo com o antigo**: o que é realmente novo e o que é reembalagem de algo antigo? Compare com o que já está na base (L0) e no Wayback.
- Antes de afirmar que algo "não existe", procure no arquivo e em outros idiomas.

## 7. Mapa de comunidades e canais por domínio

Ponto de partida (valide a existência e a atividade antes de depender):

| Domínio | Comunidades e fluxos |
|---|---|
| IA, agentes, Claude, MCP, skills | HN, r/ClaudeCode, r/ClaudeAI, r/LocalLLaMA, r/MachineLearning, r/mcp, X (mantenedores e laboratórios), repositórios `awesome-*` e `VoltAgent/awesome-agent-skills`, Hugging Face (trending/papers), newsletters de IA, YouTube de dev, DeepWiki |
| Programação geral | HN, Lobsters, Stack Overflow/Exchange, r/programming e r/<linguagem>, GitHub issues/discussions, blogs de mantenedores |
| Ciência | arXiv, OpenAlex, PubMed, bioRxiv/medRxiv, Consensus, r/science (com cuidado), blogs de pesquisadores |
| Segurança | blogs de pesquisa, advisories (GitHub Advisory/OSV), r/netsec, X de pesquisadores |
| Hardware/eletrônica | fóruns especializados (EEVblog etc.), repos, YouTube técnico, fontes em chinês/japonês |
| Mercado/negócios | filings, notas de imprensa, r/Entrepreneur e subs de nicho, newsletters setoriais, páginas de preço no Wayback |
| Consumo/produto/golpe | Reclame Aqui, Reddit, YouTube reviews, TikTok, fóruns de produto |
| Brasil | fóruns e comunidades locais, imprensa regional, Diário Oficial, YouTube/TikTok em português, `region=br-pt` |
| Cultura/jogos/hobby | wikis de fandom, subreddits do nicho, Discord públicos indexados, fóruns antigos (Wayback) |

Crie uma ficha `fonte-<nome>.md` para cada comunidade ou canal que se mostrar bom.

## 8. Checklist de ofício (antes de fechar a Fase 2)

- [ ] Achei a **fonte primária**, não só quem fala dela?
- [ ] Tenho ao menos uma voz **crítica** e uma **prática**?
- [ ] Procurei **em outro idioma** e **no arquivo**?
- [ ] Olhei o que saiu **nos últimos 30 dias**?
- [ ] Contei **origens independentes**, não URLs?
- [ ] Tem algo **escasso/escondido** que o mainstream não mostrou? Se não, por que não (esforço insuficiente ou realmente não existe)?
- [ ] Cada número, data e citação principal foi reaberto no original?

## 9. Plano para "todos os buscadores grátis caíram"

Em 05/12/2026 caíram juntos o DuckDuckGo (CAPTCHA ou vazio) e vários motores de metabusca (suspensos por excesso de requisições ou devolvendo lixo). Ordem de recurso:
1. **`WebSearch` e `WebFetch` nativos do Claude Code** (modo `standard`; `extended` só se vier fraco). Não dependem de conector nem de MCP: é o piso do núcleo da skill.
2. **Fontes que não são buscador**: HN Algolia (`free_sources.py hn`), `gh search` e `gh api` (se o `gh` estiver instalado), OpenAlex e Crossref, `.md` e `llms.txt` de docs, fetch direto de fonte primária, sitemap.
3. **Brave** (se o teto do dia permitir), depois Exa, Parallel (402 = sem crédito) e Search1API.
4. Firecrawl só para página bloqueada; navegador.

Registre no `manifest.json` o que caiu e a data. Motor novo só vira elo da cadeia depois de acertar 5 consultas fixas.

## 10. Ética e falhas esperadas

- **Ética.** Pare em pessoa privada: sem recuperar conteúdo apagado de indivíduos, sem perfilar usuário, sem coletar e-mails de feeds de lista, sem pirataria (Anna's Archive, LibGen), sem vazamentos.
- **Falhas esperadas (2026-12-05):** DuckDuckGo em CAPTCHA, Semantic Scholar 429, Marginalia 429, Wayback CDX intermitente, Common Crawl 502 no crawl mais novo, Reddit `.json` e RSS bloqueados, archive.today com desafio. Regra: duas tentativas com recuo e troca de elo; sem loop.
