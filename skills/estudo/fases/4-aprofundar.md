# Fase 4: Aprofundar (você)

1. **Abra o original** de toda afirmação que sustenta conclusão, de todo número, data e citação. Resumo de agente e snippet são pistas. Marque essas afirmações como centrais (as `central_sugerida` dos batedores são só pista; no Econômico, 3 a 8 centrais bastam): `kb.py set-claim E C### --central` (elas vão sempre ao auditor Opus). Fonte que você abriu e é primária de verdade (documentação oficial, código, changelog do autor): `python scripts/importar.py promover --estudo E --fontes S001,S004 --tier T1 --porque "..."`; batedor nunca dá T1.
2. Texto longo: baixe e rode `jev_tools.py trechos --file <txt> --pergunta "..."` antes de ler tudo. Fonte longa e crítica (>5 mil palavras): um `Agent` Sonnet/high lê e devolve extrato com citação literal.
3. **Bola de neve:** links que a fonte cita, quem a cita, autores, repositórios, issues, changelogs.
4. **Fontes em conflito:** `jev_compare` entre os dois trechos (`same_fact` / `contradicts` / `different_facts`); contradição real vira `contested`, nunca se apaga.
5. **Segundo salto:** monte o relatório-esqueleto em `report.md` com `[FALTA: ...]`. Se sobrar buraco central, rode o workflow de novo só com esses buracos (máx. 2 voltas no estudo todo).
6. Travou: sinônimo → jargão → idioma → nome antigo → `site:` → arquivo → comunidade; só então lacuna em `gaps.md`.

**Pronto quando:** toda conclusão central tem o original aberto e conferido, e o esqueleto está em `report.md`.
