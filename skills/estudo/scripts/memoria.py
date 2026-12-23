#!/usr/bin/env python3
"""Memória entre pesquisas: lições (o que funcionou e o que falhou), busca no que a base já sabe e registro de consultas.

Só biblioteca padrão. Serve às duas versões da skill: lê os dois formatos de base
(studies/<slug>/claims.jsonl + report.md, ou dados/afirmacoes.jsonl + estudos/<slug>/).

  memoria.py licao  --raiz R --tema T --tipo TIPO --texto "..." [--prejudicial] [--estudo SLUG]
        grava uma lição. Lição parecida já existente (mesmas palavras) ganha +1 em vez de duplicar (padrão ACE:
        atualização por item com contadores, sem reescrever o playbook inteiro, o que apaga detalhe).
        TIPO: conector consulta fonte tecnica falha processo
  memoria.py licoes --raiz R [--tema T] [--n 12] [--json]
        as lições mais úteis para o tema (contador útil - prejudicial, parecença com o tema, idade)
  memoria.py playbook --raiz R           reescreve playbook.md a partir de licoes.jsonl (só leitura humana; a fonte é o JSONL)
  memoria.py busca  --raiz R "termos" [--n 15] [--dias-velho 180] [--json]
        procura nas afirmações, fontes, relatórios e páginas wiki de todos os estudos; marca o que está velho
  memoria.py consulta --raiz R --estudo SLUG --conector C --q "consulta" [--achou N]
        registra uma busca feita (consultas.jsonl). Repetir a mesma consulta no mesmo conector em < 7 dias avisa
        e mostra quando foi e o que achou: reaproveite em vez de gastar cota
  memoria.py ligar --raiz R --estudo SLUG [--k 3]
        cofre que se liga sozinho: cada afirmação nova ganha ligação às k mais parecidas de outros estudos
        (grafo/ligacoes.jsonl), "Ver também" nos dois sentidos (studies/*/relacionados.md) e lista de possíveis
        conflitos (raw/conflitos-entre-estudos.json) para o jev_compare
  memoria.py substituir --raiz R --antiga EST#C001 --nova EST2#C010 --porque "..."
        contradição confirmada: a antiga NÃO é apagada, ganha superseded_by e valid_to (validade temporal)
  memoria.py mapa --raiz R               grafo/mapa-temas.md: etiquetas por estudo e temas que ligam estudos
  memoria.py --selftest
"""
import argparse, json, math, os, re, sys, unicodedata
from datetime import date, datetime
from pathlib import Path

HOJE = date.today()
TIPOS = ("conector", "consulta", "fonte", "tecnica", "falha", "processo")
PARADA = set("a o e de da do das dos em no na nos nas um uma uns umas para por com sem que se ao aos the of and to in for on is are".split())


def dobra(t):
    t = unicodedata.normalize("NFKD", (t or "").lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def palavras(t):
    return [w for w in re.findall(r"[a-z0-9][a-z0-9._+-]*", dobra(t)) if w not in PARADA and len(w) > 1]


def jaccard(a, b):
    a, b = set(palavras(a)), set(palavras(b))
    return len(a & b) / len(a | b) if a and b else 0.0


def ler_jsonl(p):
    out = []
    try:
        for l in Path(p).read_text(encoding="utf-8-sig", errors="replace").splitlines():
            if l.strip():
                try:
                    out.append(json.loads(l))
                except ValueError:
                    pass
    except OSError:
        pass
    return out


def gravar_jsonl(p, rows):
    p = Path(p)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    os.replace(tmp, p)


def idade(d):
    try:
        return (HOJE - datetime.strptime(str(d)[:10], "%Y-%m-%d").date()).days
    except ValueError:
        return None


# ---------- lições ----------
def cmd_licao(a):
    R = Path(a.raiz)
    R.mkdir(parents=True, exist_ok=True)
    p = R / "licoes.jsonl"
    rows = ler_jsonl(p)
    melhor = max(rows, key=lambda r: jaccard(r.get("texto", ""), a.texto), default=None)
    if melhor is not None and melhor.get("tipo") == a.tipo and jaccard(melhor.get("texto", ""), a.texto) >= 0.6:
        melhor["prejudicial" if a.prejudicial else "util"] = melhor.get("prejudicial" if a.prejudicial else "util", 0) + 1
        melhor["visto"] = HOJE.isoformat()
        temas = set(melhor.get("temas", [])) | {a.tema}
        melhor["temas"] = sorted(temas)[:12]
        if a.estudo:
            melhor["estudos"] = ([e for e in melhor.get("estudos", []) if e != a.estudo] + [a.estudo])[-12:]  # ordem de inserção: o atual fica
        acao = f"reforçada {melhor['id']}"
    else:
        nid = "L%03d" % (1 + max([int(r["id"][1:]) for r in rows if str(r.get("id", "")).startswith("L") and r["id"][1:].isdigit()] or [0]))
        rows.append({"id": nid, "tipo": a.tipo, "texto": a.texto.strip(), "temas": [a.tema], "util": 0 if a.prejudicial else 1,
                     "prejudicial": 1 if a.prejudicial else 0, "criado": HOJE.isoformat(), "visto": HOJE.isoformat(),
                     "estudos": [a.estudo] if a.estudo else []})
        acao = f"nova {nid}"
    gravar_jsonl(p, rows)
    print(acao)


def pontuar_licao(r, tema):
    saldo = r.get("util", 0) - 2 * r.get("prejudicial", 0)
    parec = max([jaccard(t, tema) for t in r.get("temas", [])] + [jaccard(r.get("texto", ""), tema)]) if tema else 0
    dias = idade(r.get("visto", "")) or 0
    return saldo + 4 * parec - dias / 180 + (1 if r.get("tipo") == "falha" else 0) * 0.5


def cmd_licoes(a):
    rows = [r for r in ler_jsonl(Path(a.raiz) / "licoes.jsonl") if r.get("util", 0) - 2 * r.get("prejudicial", 0) > -2]
    rows.sort(key=lambda r: -pontuar_licao(r, a.tema or ""))
    for r in rows[: a.n]:
        if a.json:
            print(json.dumps(r, ensure_ascii=False))
        else:
            print(f"- [{r['id']} {r['tipo']} +{r.get('util', 0)}/-{r.get('prejudicial', 0)}] {r['texto']}")
    if not rows and not a.json:
        print("(nenhuma lição ainda)")


def cmd_playbook(a):
    R = Path(a.raiz)
    rows = ler_jsonl(R / "licoes.jsonl")
    linhas = ["# Playbook de pesquisa", "", f"Gerado de licoes.jsonl em {HOJE.isoformat()}. Edite o JSONL (memoria.py licao), não este arquivo.", ""]
    for t in TIPOS:
        g = sorted([r for r in rows if r.get("tipo") == t], key=lambda r: -(r.get("util", 0) - 2 * r.get("prejudicial", 0)))
        if g:
            linhas += [f"## {t}", ""] + [f"- {r['texto']} (+{r.get('util', 0)}/-{r.get('prejudicial', 0)}; temas: {', '.join(r.get('temas', [])[:4])})" for r in g] + [""]
    (R / "playbook.md").write_text("\n".join(linhas), encoding="utf-8")
    print(R / "playbook.md")


# ---------- busca no que já se sabe ----------
def legado(d):
    """Estudo antigo sem claims.jsonl: tira afirmações das tabelas '| afirmação | fonte | ...' dos raw/*.md.
    Sem isto o cofre fica cego para estudos antigos (aconteceu com lapidar-skill-pesquisa-profunda-20261205)."""
    out, vistos = [], set()
    for f in sorted((Path(d) / "raw").glob("*.md")) if (Path(d) / "raw").is_dir() else []:
        for l in f.read_text(encoding="utf-8", errors="replace").splitlines():
            if not l.startswith("|") or set(l) <= set("|-: "):
                continue
            c = [x.strip() for x in l.strip().strip("|").split("|")]
            t = c[0] if c else ""
            if len(t) < 35 or t.lower().startswith(("afirma", "claim", "item")) or t in vistos:
                continue
            vistos.add(t)
            out.append({"id": f"L{len(out) + 1:03d}", "text": t[:500], "status": "legado", "grade": None,
                        "fonte": c[1][:200] if len(c) > 1 else "", "arquivo": f.name})
    return out


def documentos(R):
    """Rende (estudo, tipo, texto, data, caminho) dos dois formatos de base."""
    R = Path(R)
    for d in sorted((R / "studies").glob("*")) if (R / "studies").is_dir() else []:
        cs = ler_jsonl(d / "claims.jsonl")
        for c in cs or legado(d):
            yield d.name, f"afirmação {c.get('id', '')} [{c.get('status', '')}/{c.get('grade') or '-'}]", c.get("text", ""), c.get("as_of", ""), d / ("claims.jsonl" if cs else "raw")
        for s in ler_jsonl(d / "sources.jsonl"):
            yield d.name, f"fonte {s.get('id', '')} {s.get('tier', '')}", f"{s.get('title', '')} {s.get('url', '')} {s.get('note', '')}", s.get("date", ""), d / "sources.jsonl"
        for nome in ("report.md", "decisoes.md", "gaps.md"):
            yield from _md(d.name, d / nome)
    dados = R / "dados"
    for c in ler_jsonl(dados / "afirmacoes.jsonl"):
        yield c.get("estudo", "?"), f"afirmação {c.get('id', '')} [{c.get('status', '')}/{c.get('grau') or '-'}]", c.get("texto", ""), c.get("as_of", ""), dados / "afirmacoes.jsonl"
    for s in ler_jsonl(dados / "fontes.jsonl"):
        yield s.get("estudo", "?"), f"fonte {s.get('id', '')} {s.get('tier', '')}", f"{s.get('titulo', '')} {s.get('url', '')}", s.get("data", ""), dados / "fontes.jsonl"
    for d in sorted((R / "estudos").glob("*")) if (R / "estudos").is_dir() else []:
        for f in d.glob("*.md"):
            yield from _md(d.name, f)
    for pasta in ("wiki", "paginas"):
        for f in sorted((R / pasta).rglob("*.md")) if (R / pasta).is_dir() else []:
            yield from _md(pasta, f)


def _md(estudo, f):
    try:
        t = f.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return
    m = re.search(r"(20\d\d-\d\d-\d\d)", t[:600])
    for bloco in re.split(r"\n\s*\n", t):
        if len(bloco.strip()) > 30:
            yield estudo, f"trecho de {f.name}", bloco.strip()[:700], m.group(1) if m else "", f


def cmd_busca(a):
    termos = palavras(a.termos)
    if not termos:
        sys.exit("dê termos de busca")
    docs = list(documentos(a.raiz))
    n = len(docs) or 1
    df = {t: sum(1 for d in docs if t in set(palavras(d[2]))) for t in termos}
    res = []
    for est, tipo, txt, data, cam in docs:
        ws = palavras(txt)
        if not ws:
            continue
        s = sum((ws.count(t) / (ws.count(t) + 1.2)) * math.log(1 + n / (1 + df[t])) for t in termos if t in ws)
        cobertos = sum(1 for t in termos if t in ws)
        if cobertos:
            s *= 0.5 + cobertos / len(termos)
            if tipo.startswith("afirmação"):
                s *= 1.3
            res.append((s, est, tipo, txt, data, cam))
    res.sort(key=lambda x: -x[0])
    for s, est, tipo, txt, data, cam in res[: a.n]:
        dias = idade(data)
        velho = f" VELHO ({dias} dias: reabra a fonte)" if dias is not None and dias > a.dias_velho else ""
        if a.json:
            print(json.dumps({"estudo": est, "tipo": tipo, "texto": txt[:400], "data": data, "velho": bool(velho), "arquivo": str(cam), "nota": round(s, 2)}, ensure_ascii=False))
        else:
            print(f"- {est} · {tipo} · {data or 'sem data'}{velho}\n  {re.sub(r'\s+', ' ', txt)[:260]}")
    if not res and not a.json:
        print("(nada na base sobre isso)")


# ---------- cofre que se liga sozinho ----------
NUM = re.compile(r"\d+(?:[.,]\d+)?")


def _claims_por_estudo(R):
    R = Path(R)
    out = {}
    for d in sorted((R / "studies").glob("*")) if (R / "studies").is_dir() else []:
        cs = [c for c in ler_jsonl(d / "claims.jsonl") if c.get("text")] or legado(d)
        if cs:
            out[d.name] = cs
    return out


def relacao(a, b):
    """Classifica o par em código (o Jev ou o auditor confirmam depois): mesma, conflito ou relacionada."""
    j = jaccard(a, b)
    na, nb = set(NUM.findall(a)), set(NUM.findall(b))
    if j >= 0.45 and na and nb and na != nb and not (na & nb):
        return "possivel_conflito", j
    if j >= 0.6:
        return "mesma", j
    return "relacionada", j


def ligar(R, slug, k=3, minimo=0.35):
    """Liga cada afirmação do estudo novo às k mais parecidas dos outros estudos (BM25 + Jaccard)."""
    todos = _claims_por_estudo(R)
    novos = todos.pop(slug, [])
    docs = [(est, c) for est, cs in todos.items() for c in cs if not c.get("superseded_by")]
    if not novos or not docs:
        return []
    toks = [set(palavras(c["text"])) for _, c in docs]
    n = len(docs)
    df = {}
    for ts in toks:
        for t in ts:
            df[t] = df.get(t, 0) + 1
    hoje = HOJE.isoformat()
    out = []
    for c in novos:
        q = set(palavras(c["text"]))
        if len(q) < 3:
            continue
        cand = []
        for i, ts in enumerate(toks):
            inter = q & ts
            if len(inter) < 3:
                continue
            s = sum(math.log(1 + n / (1 + df[t])) for t in inter)
            norm = s / (sum(math.log(1 + n / (1 + df.get(t, 0))) for t in q) or 1)
            if norm >= minimo:
                cand.append((norm, i))
        cand.sort(reverse=True)
        for norm, i in cand[:k]:
            est, o = docs[i]
            rel, j = relacao(c["text"], o["text"])
            out.append({"de": f"{slug}#{c['id']}", "para": f"{est}#{o.get('id')}", "rel": rel,
                        "nota": round(norm, 3), "jaccard": round(j, 3), "data": hoje,
                        "de_texto": c["text"][:160], "para_texto": o["text"][:160],
                        "para_status": o.get("status", ""), "para_as_of": o.get("as_of", "")})
    return out


def confirmar_com_jev(lig, workers=8):
    """Jev decide a relação de cada par candidato; o código só aplica o limiar. Sem Jev, devolve None."""
    try:
        sys.path.insert(0, str(Path(__file__).parent))
        import jev as J
    except Exception:
        return None
    j = J.Jev(purpose="estudo.ligar", raise_on_block=False)
    if not j.available:
        return None
    crit = {"mesmo_fato": "as duas afirmações dizem a mesma coisa sobre o mesmo objeto",
            "contradiz": "falam do mesmo objeto e uma desmente ou atualiza um número, data ou fato da outra",
            "mesmo_tema": "citam o MESMO produto, ferramenta, técnica ou conceito específico pelo nome, mas afirmam fatos diferentes sobre ele",
            "sem_relacao": "o objeto principal de cada uma é diferente (mesmo que ambas falem de IA, Google, tokens ou agentes em geral)"}

    def um(x):
        r = j.ask({"afirmacao_a": x["de_texto"], "afirmacao_b": x["para_texto"]},
                  {"rel": J.choice("Qual a relação entre `afirmacao_a` e `afirmacao_b`?", crit)}, purpose="estudo.ligar")
        if not r:
            return x, None, 0.0
        return x, r["rel"].get("choice"), J.conf(r["rel"])

    from concurrent.futures import ThreadPoolExecutor
    out = []
    with ThreadPoolExecutor(workers) as ex:
        for x, rel, c in ex.map(um, lig):
            if rel is None or rel == "sem_relacao":
                continue
            if c < (0.75 if rel == "mesmo_tema" else 0.6) or (rel == "mesmo_tema" and x["nota"] < 0.22):
                continue
            x = dict(x, rel={"mesmo_fato": "mesma", "contradiz": "possivel_conflito"}.get(rel, "relacionada"),
                     jev_conf=round(c, 2), por="jev")
            out.append(x)
    return out


def cmd_ligar(a):
    R = Path(a.raiz)
    if a.estudo:  # aceita caminho da pasta ou só o nome; estudo inexistente é erro, nunca zero em silêncio
        a.estudo = Path(a.estudo.rstrip("/\\")).name
        if not (R / "studies" / a.estudo / "claims.jsonl").exists():
            sys.exit(f"estudo não encontrado em {R / 'studies'}: {a.estudo}")
    if a.jev:
        lig = confirmar_com_jev(ligar(R, a.estudo, max(a.k, 5), min(a.minimo, 0.18)))
        if lig is None:
            print("aviso: Jev indisponível; ligação só por código (limiar mais alto)", file=sys.stderr)
            lig = ligar(R, a.estudo, a.k, max(a.minimo, 0.35))
        else:
            visto = {}
            for x in sorted(lig, key=lambda x: -x["nota"]):
                visto.setdefault(x["de"], []).append(x)
            lig = [y for v in visto.values() for y in v[: a.k]]
    else:
        lig = ligar(R, a.estudo, a.k, a.minimo)
    g = R / "grafo"
    g.mkdir(exist_ok=True)
    antigas = [x for x in ler_jsonl(g / "ligacoes.jsonl") if not x.get("de", "").startswith(a.estudo + "#")]
    gravar_jsonl(g / "ligacoes.jsonl", antigas + lig)
    # estudos ligados (com peso) -> "Ver também" nos DOIS sentidos (a página antiga também é atualizada)
    peso = {}
    for x in lig:
        e = x["para"].split("#")[0]
        peso[e] = peso.get(e, 0) + 1
    fortes = sorted([(v, e) for e, v in peso.items() if v >= a.min_ligacoes], reverse=True)
    for v, e in fortes:
        for origem, destino in ((a.estudo, e), (e, a.estudo)):
            f = R / "studies" / origem / "relacionados.md"
            linhas = f.read_text(encoding="utf-8").splitlines() if f.exists() else ["# Estudos relacionados (gerado por memoria.py ligar)", ""]
            linhas = [l for l in linhas if f"[[{destino}]]" not in l]
            linhas.append(f"- [[{destino}]] · {v} afirmações ligadas · {HOJE.isoformat()}")
            f.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    conf = [x for x in lig if x["rel"] == "possivel_conflito"]
    (R / "studies" / a.estudo / "raw").mkdir(parents=True, exist_ok=True)
    (R / "studies" / a.estudo / "raw" / "conflitos-entre-estudos.json").write_text(
        json.dumps(conf, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({"ligacoes": len(lig), "estudos_ligados": len(fortes), "possiveis_conflitos": len(conf),
                      "mesmas": sum(1 for x in lig if x["rel"] == "mesma"),
                      "proximo": "confira cada possivel_conflito com jev_compare; contradição real: memoria.py substituir"},
                     ensure_ascii=False))


def cmd_substituir(a):
    """A antiga não é apagada: ganha superseded_by e valid_to (validade temporal, estilo Graphiti)."""
    R = Path(a.raiz)
    est, cid = a.antiga.split("#")
    f = R / "studies" / est / "claims.jsonl"
    rows = ler_jsonl(f)
    achou = False
    for c in rows:
        if c.get("id") == cid:
            c["superseded_by"] = a.nova
            c["valid_to"] = HOJE.isoformat()
            c.setdefault("notes", [])
            if isinstance(c["notes"], list):
                c["notes"].append(f"substituída por {a.nova} em {HOJE.isoformat()}: {a.porque}")
            achou = True
    if not achou:
        sys.exit(f"{a.antiga} não encontrada")
    gravar_jsonl(f, rows)
    with (R / "grafo" / "substituicoes.jsonl").open("a", encoding="utf-8") as h:
        h.write(json.dumps({"antiga": a.antiga, "nova": a.nova, "porque": a.porque, "data": HOJE.isoformat()}, ensure_ascii=False) + "\n")
    print(f"ok: {a.antiga} → {a.nova}")


def cmd_mapa(a):
    """Índice de temas da base inteira: palavras-chave distintivas por estudo e quais estudos as compartilham."""
    R = Path(a.raiz)
    todos = _claims_por_estudo(R)
    n = len(todos) or 1
    tf = {e: {} for e in todos}
    df = {}
    for e, cs in todos.items():
        vistos = set()
        for c in cs:
            for w in palavras(c["text"]):
                if len(w) < 4 or w.isdigit():
                    continue
                tf[e][w] = tf[e].get(w, 0) + 1
                vistos.add(w)
        for w in vistos:
            df[w] = df.get(w, 0) + 1
    tags = {}
    for e in todos:
        sc = sorted(((v * math.log(1 + n / df[w]), w) for w, v in tf[e].items() if df[w] < n * 0.5), reverse=True)
        tags[e] = [w for _, w in sc[: a.tags]]
    por_tag = {}
    for e, ws in tags.items():
        for w in ws:
            por_tag.setdefault(w, []).append(e)
    g = R / "grafo"
    g.mkdir(exist_ok=True)
    L = [f"# Mapa de temas da base ({HOJE.isoformat()}, gerado por memoria.py mapa)", "",
         "## Temas que ligam estudos", ""]
    for w, es in sorted(por_tag.items(), key=lambda x: (-len(x[1]), x[0])):
        if len(es) > 1:
            L.append(f"- **{w}**: " + ", ".join(f"[[{e}]]" for e in sorted(es)))
    L += ["", "## Etiquetas por estudo", ""] + [f"- [[{e}]]: {', '.join(ws)}" for e, ws in sorted(tags.items())]
    (g / "mapa-temas.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(json.dumps({"estudos": len(todos), "temas_compartilhados": sum(1 for es in por_tag.values() if len(es) > 1),
                      "arquivo": str(g / "mapa-temas.md")}, ensure_ascii=False))


# ---------- consultas já feitas ----------
def cmd_consulta(a):
    R = Path(a.raiz)
    R.mkdir(parents=True, exist_ok=True)
    p = R / "consultas.jsonl"
    rows = ler_jsonl(p)
    chave = " ".join(sorted(palavras(a.q)))
    for r in reversed(rows):
        if r.get("conector") == a.conector and r.get("chave") == chave and (99 if idade(r.get("data", "")) is None else idade(r.get("data", ""))) < 7:
            print(f"REPETIDA: mesma consulta no {a.conector} em {r['data']} (estudo {r.get('estudo')}, achou {r.get('achou', '?')}). "
                  f"Reaproveite o resultado salvo ou mude a consulta.")
            return
    rows.append({"data": HOJE.isoformat(), "estudo": a.estudo, "conector": a.conector, "q": a.q, "chave": chave, "achou": a.achou})
    gravar_jsonl(p, rows[-5000:])
    print("ok")


def selftest():
    import tempfile
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    with tempfile.TemporaryDirectory() as t:
        R = Path(t)
        run = lambda argv: build().parse_args(argv).fn(build().parse_args(argv))
        _q = lambda argv: _silencio(run, argv)
        _q(["licao", "--raiz", t, "--tema", "reddit", "--tipo", "conector", "--texto", "Reddit: ler fio pelo Arctic Shift com reddit-thread"])
        _q(["licao", "--raiz", t, "--tema", "reddit api", "--tipo", "conector", "--texto", "Reddit: ler o fio pelo Arctic Shift usando reddit-thread"])
        _q(["licao", "--raiz", t, "--tema", "busca", "--tipo", "falha", "--texto", "DuckDuckGo cai em CAPTCHA", "--prejudicial"])
        L = ler_jsonl(R / "licoes.jsonl")
        ok(len(L) == 2 and L[0]["util"] == 2, "lição parecida reforça em vez de duplicar")
        saida = _silencio(run, ["licoes", "--raiz", t, "--tema", "reddit"])
        ok(saida.splitlines()[0].startswith("- [L001"), "licoes ordena pela utilidade e pelo tema")
        (R / "studies" / "x-1").mkdir(parents=True)
        gravar_jsonl(R / "studies" / "x-1" / "claims.jsonl", [{"id": "C001", "text": "O Reddit bloqueou o .json sem login em maio de 2026", "status": "verified", "grade": "A", "as_of": "2025-01-01"}])
        (R / "dados").mkdir()
        gravar_jsonl(R / "dados" / "afirmacoes.jsonl", [{"id": "y:C001", "estudo": "y", "texto": "Arctic Shift lê comentários do Reddit", "as_of": HOJE.isoformat()}])
        b = _silencio(run, ["busca", "--raiz", t, "reddit login"])
        ok("x-1" in b and "VELHO" in b, "busca acha afirmação no formato local e marca velha")
        b2 = _silencio(run, ["busca", "--raiz", t, "arctic comentarios"])
        ok("y ·" in b2, "busca acha afirmação no formato público (acento dobrado)")
        _q(["consulta", "--raiz", t, "--estudo", "e", "--conector", "brave", "--q", "reddit mcp 2026", "--achou", "8"])
        r = _silencio(run, ["consulta", "--raiz", t, "--estudo", "e", "--conector", "brave", "--q", "2026 MCP reddit"])
        ok(r.startswith("REPETIDA"), "consulta repetida (outra ordem, outra caixa) avisa")
        r = _silencio(run, ["consulta", "--raiz", t, "--estudo", "e", "--conector", "exa", "--q", "reddit mcp 2026"])
        ok(r.strip() == "ok", "mesma consulta em outro conector passa")
        _q(["playbook", "--raiz", t])
        ok("## conector" in (R / "playbook.md").read_text(encoding="utf-8"), "playbook gerado por tipo")
    ok(relacao("Gemini CLI permite 1500 requisicoes por dia no plano Pro", "Gemini CLI permite 1000 requisicoes por dia no plano Pro")[0] == "possivel_conflito", "número diferente em frase igual vira possível conflito")
    ok(relacao("Graphiti marca fatos superados como invalidos", "Graphiti marca fatos superados como invalidos sem apagar")[0] == "mesma", "paráfrase vira mesma")
    import tempfile
    with tempfile.TemporaryDirectory() as td:
        R = Path(td)
        for slug, txt in (("a-1", "Gemini CLI com login Pro permite 1500 requisicoes de modelo por dia"),
                          ("b-2", "Gemini CLI com login Pro permite 1000 requisicoes de modelo por dia segundo a doc"),
                          ("c-3", "receita de bolo de cenoura com cobertura de chocolate")):
            (R / "studies" / slug).mkdir(parents=True)
            gravar_jsonl(R / "studies" / slug / "claims.jsonl", [{"id": "C001", "text": txt, "as_of": "2026-12-01"}])
        lig = ligar(R, "a-1", 3, 0.3)
        ok([x["para"] for x in lig] == ["b-2#C001"] and lig[0]["rel"] == "possivel_conflito", "ligar acha só o estudo parecido e marca conflito")
        A = argparse.Namespace
        _silencio(cmd_ligar, A(raiz=str(R), estudo="a-1", k=3, minimo=0.3, min_ligacoes=1, jev=False))
        ok("[[a-1]]" in (R / "studies" / "b-2" / "relacionados.md").read_text(encoding="utf-8"), "ver também gravado também no estudo antigo")
        _silencio(cmd_substituir, A(raiz=str(R), antiga="b-2#C001", nova="a-1#C001", porque="teste"))
        ok(ler_jsonl(R / "studies" / "b-2" / "claims.jsonl")[0].get("superseded_by") == "a-1#C001", "substituir marca a antiga sem apagar")
        ok(ligar(R, "a-1", 3, 0.3) == [], "afirmação substituída sai das ligações")
        _silencio(cmd_mapa, A(raiz=str(R), tags=5))
        ok((R / "grafo" / "mapa-temas.md").exists(), "mapa de temas gerado")
    print("selftest memoria:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def _silencio(fn, argv):
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        fn(argv)
    return buf.getvalue()


def build():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("licao"); p.add_argument("--raiz", required=True); p.add_argument("--tema", required=True)
    p.add_argument("--tipo", required=True, choices=TIPOS); p.add_argument("--texto", required=True)
    p.add_argument("--prejudicial", action="store_true"); p.add_argument("--estudo", default=""); p.set_defaults(fn=cmd_licao)
    p = sp.add_parser("licoes"); p.add_argument("--raiz", required=True); p.add_argument("--tema", default="")
    p.add_argument("--n", type=int, default=12); p.add_argument("--json", action="store_true"); p.set_defaults(fn=cmd_licoes)
    p = sp.add_parser("playbook"); p.add_argument("--raiz", required=True); p.set_defaults(fn=cmd_playbook)
    p = sp.add_parser("busca"); p.add_argument("--raiz", required=True); p.add_argument("termos")
    p.add_argument("--n", type=int, default=15); p.add_argument("--dias-velho", type=int, default=180); p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_busca)
    p = sp.add_parser("consulta"); p.add_argument("--raiz", required=True); p.add_argument("--estudo", default="")
    p.add_argument("--conector", required=True); p.add_argument("--q", required=True); p.add_argument("--achou", default="")
    p.set_defaults(fn=cmd_consulta)
    p = sp.add_parser("ligar"); p.add_argument("--raiz", required=True); p.add_argument("--estudo", required=True)
    p.add_argument("--k", type=int, default=3); p.add_argument("--minimo", type=float, default=0.35)
    p.add_argument("--min-ligacoes", type=int, default=2)
    p.add_argument("--jev", action="store_true", help="candidatos largos e o Jev confirma a relação (recomendado)")
    p.set_defaults(fn=cmd_ligar)
    p = sp.add_parser("substituir"); p.add_argument("--raiz", required=True); p.add_argument("--antiga", required=True)
    p.add_argument("--nova", required=True); p.add_argument("--porque", required=True); p.set_defaults(fn=cmd_substituir)
    p = sp.add_parser("mapa"); p.add_argument("--raiz", required=True); p.add_argument("--tags", type=int, default=8)
    p.set_defaults(fn=cmd_mapa)
    return ap


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    if "--selftest" in sys.argv:
        return selftest()
    a = build().parse_args()
    a.fn(a)
    return 0


if __name__ == "__main__":
    sys.exit(main())
