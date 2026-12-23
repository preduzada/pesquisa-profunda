# Fase 3: Batedores (workflow `estudo-varredura`)

O workflow segura o laço, as ondas e a deduplicação em código; o seu contexto recebe só a contagem final. Isso evita preguiça agêntica (parar no item 35 de 50), viés de autopreferência e deriva de objetivo.

00. **Preflight antes de CADA rodada** (inclusive retomada e rodada complementar): `preflight.py --modo M --consertar`. O SearXNG pode ter sido fechado no fim do estudo anterior (Docker que a skill abriu). Bloqueou e não deu para consertar: não despache.
0. **Menos e melhores:** com modelo forte, agente único bem briefado empata com multiagente a até 1/3 do custo; multiagente piora tarefa sequencial, mas ganha em amplitude independente (aí, paralelo). Junte subperguntas parecidas num batedor (o `roster` já faz) e não paralelize o que depende de outro resultado (perfil em camadas).
1. Monte as subperguntas que ainda precisam de varredura (as `aberta` do `plan.md`), cada uma com `id`, `texto`, `lentes`, `camadas` e, se houver, `consultas`. Perfil em camadas: mande só o nível 1 agora.
2. Chame o workflow salvo (invocar esta skill é o opt-in da pessoa para workflows; o `setup.py` instala os scripts em `~/.claude/workflows/`):

```
Workflow({ name: "estudo-varredura",
  args: { estudo: "<E>", scripts: "<SKILL>/scripts", modo: "<economico|padrao|profunda|ostensiva>",
          as_of: "AAAA-MM-DD", frescor: "...", perguntas: [{id:"P1", texto:"...", lentes:"...", camadas:"..."}],
          rodada: <1 na primeira vez; +1 a cada nova chamada no mesmo estudo>, agentes: <o "agentes=" da linha Ambiente>,
          ja_coberto: ["fontes e consultas da Fase 2"], indisponivel: ["conector fora do ar agora"] } })
```

   `Workflow "estudo-varredura" not found` (instalado nesta sessão; só carrega em sessão nova): leia `<SKILL>/workflows/estudo-varredura.js` e passe o conteúdo inteiro em `script`, com os mesmos `args`. `scriptPath` fora da pasta do projeto é recusado.
   Modelos já fixos no script: batedores Sonnet/medium, cobertura Haiku/low, caçador Sonnet/high. Brave e Firecrawl são proibidos dentro dele. Com `agentes: true`, todos rodam no tipo `estudo-batedor`, que não tem Bash nem Edit (quarentena na ferramenta). Econômico: busca 8 e Exa 4 por batedor; a onda 2 só reabre `unmet`, com no máximo 2 batedores.
   **Guarde o `runId` e o "Script file" que a ferramenta devolve:** é com eles que se retoma.
3. Enquanto roda, não fique vigiando: siga a Fase 4 nas fontes que você já tem, ou espere a notificação.
4. Ao terminar: `python scripts/importar.py achados --estudo E`. O importador recusa achado com número fora do trecho, junta paráfrases (mesma subpergunta) e para no teto por subpergunta (8 no Econômico); tudo que recusou fica em `raw/recusados.json`. Reimportar é seguro (arquivo já importado é pulado). Leia o JSON de saída do workflow: `cobertura`, `lacunas`, `lente_sem_fonte`, `batedores_perdidos`, `alertas_injecao`. Perfil em camadas: rode de novo com o nível 2, já afiado pelo que o nível 1 achou.
5. Atualize a tabela do `plan.md` (`respondida` / `lacuna` com o que foi tentado). Padrão+: `gate.py decisao --fase 3 --decisao "parou: <motivo>" --evidencia <arquivos>`.

**Sem Workflow** (plano sem dynamic workflows, permissão negada, sessão na nuvem sem a ferramenta): faça o mesmo com `Agent` em paralelo na mesma mensagem, `subagent_type: "estudo-batedor"` (se instalado), briefing de `references/agents.md` §4, `model` e `effort` explícitos, e cada batedor gravando `raw/agente-<nome>.json` no formato do importador (`importar.py --help`).

**Pronto quando:** todo batedor entregou, falhou ou foi registrado como perdido; achados importados; `plan.md` atualizado.
