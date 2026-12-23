# Fase 2: Varredura L0–L1 (você)

Você cobre o que só você pode: memória e as buscas com cota (Brave serial, Firecrawl). O resto vai aos batedores na Fase 3, em paralelo. Comece largo e curto, depois estreite. Ordem pela pergunta: `source-hierarchy.md` §1.

| Camada | O que é | Conectores, em ordem |
|---|---|---|
| L0 Memória | base e estudos anteriores | `memoria.py busca`, `kb.py`, grep no KB |
| L1 Primária | docs, repo, paper, registro, dado bruto | Brave → Exa → SearXNG → Search1API/Parallel; leitura por `fetch`/`web_url_read`; Firecrawl só se bloqueada |
| L2 Social | gente real usando | X: xearch → twitter-yoppa → twikit · Reddit: MCP reddit / `free_sources.py reddit-thread` · HN: `free_sources.py hn` · YouTube: MCP youtube → video-extract |
| L3 Escondido | arquivado, sem link | Wayback, Common Crawl, sitemap, escada do front ao dado, GitHub issues/changelogs |
| L4 Fronteira | últimos dias | X recente, `hn --sort date`, `github-repos --pushed-after`, feeds |

1. Faça 3–8 buscas suas em L0–L1 para ancorar o mapa (nomes certos, fontes oficiais, termos). Cada busca Brave: `budget.py use brave` antes, uma por vez.
2. Registre cada fonte útil na hora: `kb.py add-source E --url ... --title ... --tier T1..T5 --type ... --date ... --origin ... --via brave`, e as afirmações com `kb.py add-claim E --text ... --sources S001 --status unverified --quote "S001|trecho literal" [--central]`. Guarde o texto bruto da página em `raw/` quando for central.
3. Atualize o `plan.md`: termos e fontes oficiais achados viram "já coberto" e consultas melhores para os batedores.

**Pronto quando:** L0–L1 ancoradas; cada subpergunta tem fonte ou vai para os batedores com consultas melhores; checklist de `source-hierarchy.md` §8 conferido para as camadas que são suas.
