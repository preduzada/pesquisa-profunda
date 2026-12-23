# Fase 5: Auditoria cega em cascata

Sem ela nada sai (exceto Relâmpago). Independência vem de como o auditor é alimentado (só afirmação, trecho e URL, em ordem embaralhada), não de ser outro modelo.

1. **Código em 100%:** `python scripts/kb.py verify --estudo E`. Confere se a URL abre, se o trecho está na página bruta (≥0,9 das palavras) e se números e datas batem. Falha = `rechecar` (página mudou ou a ferramenta devolveu resumo), não refutada.
2. **Contradições:** o importador já junta paráfrases e separa as que mudam número ou negação (`raw/conflitos.json`, status `contested`). Par de fronteira: `jev_compare`.
3. **Fila cega:** `python scripts/importar.py fila --estudo E`. Entram centrais e zona cinza (código reprovou ou contestada); do Padrão em diante, mais 15% de amostra; Ostensiva: `--todas`. Já sai em lotes (`raw/fila-rN-K.json`, teto de lotes por modo). Imprime `rodada` e `n_lotes`.
3b. **Advogado e crítico só depois do esqueleto:** com `report.md` vazio eles não têm o que atacar. Sem esqueleto, rode a fila com `advogado:false, critico:false` e chame os dois numa rodada seguinte com `n_lotes: 0` depois da Fase 6.
3c. **Segunda família de modelo nas centrais** (revisor da mesma família vira carimbo): com o preflight dizendo Gemini ok, mande as 3–8 centrais mais importantes, uma por pergunta, a `ask_gemini_web` (ou `agy -p` headless do Antigravity, conferindo `denied_actions` e resposta vazia; o Gemini CLI não atende mais o plano Pro desde 18/06/2026). Outra família reduz, mas não zera, o erro em comum, com afirmação + URL + trecho e o pedido "confirme ou refute pela fonte". Discordância vira `contested` e vai ao auditor Opus.
4. **Workflow de auditoria:**

```
Workflow({ name: "estudo-auditoria",
  args: { estudo: "<E>", scripts: "<SKILL>/scripts", rodada: <rodada>, n_lotes: <n_lotes>,
          advogado: <true em Profunda+>, critico: <true em Profunda+>, agentes: <o "agentes=" da linha Ambiente> } })
```

   Não achou pelo nome: leia `<SKILL>/workflows/estudo-auditoria.js` e passe em `script`. Auditores Opus/high, um por lote; advogado do diabo Opus/high com busca nova e crítico de completude Sonnet/high correm junto com eles. Cada um grava seu arquivo em `raw/` com a rodada no nome.
5. `python scripts/importar.py vereditos --estudo E --rodada <rodada>`. Só vale veredito de item da fila; confirmar sem url e trecho vira `nao_verificada`; `verified` exige 2+ origens. Rodar duas vezes não aplica duas vezes. Item sem veredito continua `unverified` (falta de veredito não é refutação). O portão só aceita central com nota "auditoria cega:", que só este passo grava.
5b. `python scripts/kb.py verify --estudo E` de novo: o trecho que o auditor abriu virou citação e o texto corrigido precisa ser conferido. Página bloqueada fica `inacessivel` (não trava o portão se o auditor confirmou).
6. Leia `raw/advogado-r<rodada>.json` e `raw/critico-r<rodada>.json`: ataque com impacto `derruba` numa central, ou falta de gravidade alta, **volta à Fase 3/4** com consulta nova (máx. 2 voltas; a nova auditoria é a rodada seguinte). Registre com `gate.py decisao`.
7. **Independência e frescor:** cadeia (A cita B cita C) conta 1 origem; conclusão A/B exige ≥2 origens ou 1 T1 verificada. Rebaixe um grau o que estiver fora da meia-vida. `kb.py lint E` aponta.

Sem Workflow: os mesmos papéis com `Agent` em paralelo, briefings de `references/agents.md` §4 e §6.

**Pronto quando:** toda afirmação central tem veredito; contagem por veredito anotada; ataques lidos e tratados.
