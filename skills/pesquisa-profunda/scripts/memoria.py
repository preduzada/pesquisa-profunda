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
            melhor["estudos"] = sorted(set(melhor.get("estudos", [])) | {a.estudo})[-12:]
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
def documentos(R):
    """Rende (estudo, tipo, texto, data, caminho) dos dois formatos de base."""
    R = Path(R)
    for d in sorted((R / "studies").glob("*")) if (R / "studies").is_dir() else []:
        for c in ler_jsonl(d / "claims.jsonl"):
            yield d.name, f"afirmação {c.get('id', '')} [{c.get('status', '')}/{c.get('grade') or '-'}]", c.get("text", ""), c.get("as_of", ""), d / "claims.jsonl"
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
