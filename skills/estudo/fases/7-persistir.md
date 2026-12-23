# Fase 7: Persistir e fechar

O estudo deixa a base mais rica (padrão Karpathy LLM Wiki: Markdown é a verdade, compatível com Obsidian; `references/knowledge-base.md`).

1. `report.md`, fontes, afirmações e `gaps.md` preenchidos. `kb.py lint E`; corrija.
2. Padrão+: promova o durável para `wiki/` (páginas com `[[wikilinks]]` e frontmatter, para o grafo do Obsidian), `kb.py index`, `kb.py log "..."`. `kb.py export` se a pessoa quiser entregar a outra IA.
2b. **Cofre que se liga sozinho:** `memoria.py ligar --raiz <KB> --estudo <pasta> --jev` (cada afirmação nova ganha ligação às parecidas de outros estudos; "Ver também" nos dois sentidos em `relacionados.md`) e `memoria.py mapa --raiz <KB>`. Cada `possivel_conflito` de `raw/conflitos-entre-estudos.json`: `jev_compare` entre os dois trechos; contradição real → `memoria.py substituir --antiga X#C --nova Y#C --porque "..."` (a antiga fica, com validade encerrada; nunca apague).
3. **Lições (refletir e curar):** 3 a 6 lições curtas e concretas (conector que achou o que os outros não acharam, consulta que rendeu, fonte boa para o tema, falha com data, passo que economizou ou desperdiçou): `memoria.py licao --raiz <KB> --tema "<tema>" --tipo conector|consulta|fonte|tecnica|falha|processo --texto "..." --estudo <pasta do estudo>`. Depois `memoria.py playbook --raiz <KB>`.
4. `manifest.json`: conectores, agentes, orçamento, `"status": "concluido"`.
5. **Religar conectores** (também em pesquisa interrompida): `conectores.py pendente --sessao <SESSAO>`. Havendo `desligados`, pergunte com os nomes; sim: `set_session_connector_enabled` e `conectores.py religados`.
6. **Fechar Docker** só se `docker_aberto_pela_skill` for true.
7. **Portão:** `python scripts/gate.py conferir --estudo E`. `REPROVADO`: resolva cada pendência e rode de novo. Só com `APROVADO` diga que o estudo terminou. Se algo não puder ser resolvido, diga à pessoa exatamente o quê, em vez de declarar pronto.

**Pronto quando:** `gate.py` diz `APROVADO`. Entregue o relatório; só então ofereça a videoaula (regra 13).
