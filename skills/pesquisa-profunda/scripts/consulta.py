#!/usr/bin/env python
"""Busca filtrada na base de pesquisa (fichas, afirmações, fontes). Sem acento e sem caixa. Só biblioteca padrão.

  consulta.py --texto "energia solar"                     termos (todos contam; mais termos achados = mais alto)
  consulta.py --texto "bateria" --tag energia --grau-min B filtros
  consulta.py --tipo fichas|afirmacoes|fontes|todos        padrão: todos
  consulta.py --desde 2026-01-01 --estudo exemplo --n 20
  consulta.py --listar                                     lista fichas com tema e as_of

Raiz: --raiz, env PESQUISA_BASE, ou ./base-pesquisa.
"""
import argparse, json, os, re, sys, unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import frontmatter as _fm, ler_jsonl, ler_texto

sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
GRAUS = "ABCDE"


def norm(s):
    return unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()


def raiz(a):
    if a.raiz:
        return Path(a.raiz)
    if os.environ.get("PESQUISA_BASE"):
        return Path(os.environ["PESQUISA_BASE"])
    return Path.cwd() / "base-pesquisa"


def frontmatter(t):
    return _fm(t)[0]


def passa(grau, as_of, tags, a):
    if a.grau_min and grau and grau in GRAUS and GRAUS.index(grau) > GRAUS.index(a.grau_min):
        return False
    if a.desde and as_of and as_of < a.desde:
        return False
    if a.tag and norm(a.tag) not in norm(" ".join(tags) if isinstance(tags, list) else tags):
        return False
    return True


def pontua(txt, termos):
    t = norm(txt)
    achou = [x for x in termos if x in t]
    return len(achou) * 10 + sum(t.count(x) for x in achou) if achou else 0


def selftest():
    import subprocess, tempfile
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    aqui = Path(__file__).resolve().parent
    with tempfile.TemporaryDirectory() as t:
        R = str(Path(t) / "b")

        def run(script, *args):
            r = subprocess.run([sys.executable, str(aqui / script), *args, "--raiz", R], capture_output=True, text=True, encoding="utf-8")
            return r.returncode, (r.stdout + r.stderr).strip()
        run("base.py", "init")
        vazio = run("consulta.py", "--texto", "bateria")[1]
        ok("vazia" in vazio, "base vazia: avisa")
        slug = run("base.py", "novo", "Baterias de sódio")[1].splitlines()[-1]
        run("base.py", "fonte", slug, "--url", "https://exemplo.org/a", "--titulo", "Relatório", "--tier", "T1", "--tipo", "oficial", "--origem", "Exemplo", "--data", "2026-01-01")
        run("base.py", "afirmacao", slug, "--texto", "A bateria de sódio custa menos que a de lítio", "--fontes", "S001", "--grau", "B", "--status", "supported", "--central",
            "--trecho", "custa menos que a de litio")
        out = run("consulta.py", "--texto", "bateria sodio")[1]
        ok("C001" in out and "sódio" in out, "acha a afirmação sem acento e sem caixa")
        comp = run("consulta.py", "--estudo", slug, "--completo")[1]
        ok("CENTRAL" in comp and "custa menos" in comp and "S001" in comp, "--completo mostra central, trecho e fontes")
    print("selftest consulta:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--texto", default="")
    ap.add_argument("--tag")
    ap.add_argument("--grau-min", choices=list(GRAUS))
    ap.add_argument("--desde")
    ap.add_argument("--estudo")
    ap.add_argument("--tipo", default="todos", choices=["fichas", "afirmacoes", "fontes", "todos"])
    ap.add_argument("--n", type=int, default=15)
    ap.add_argument("--raiz")
    ap.add_argument("--listar", action="store_true")
    ap.add_argument("--completo", action="store_true", help="com --estudo: todas as afirmações do estudo, texto inteiro e todas as fontes (para o auditor)")
    a = ap.parse_args()
    R = raiz(a)
    if not R.exists():
        sys.exit(f"Base não encontrada em {R}. Rode: python scripts/base.py init")
    termos = [norm(x) for x in re.findall(r"\w+", a.texto) if len(x) > 1]
    if a.completo:
        if not a.estudo:
            sys.exit("--completo precisa de --estudo")
        n = 0
        fts = {x.get("id"): x for x in ler_jsonl(R / "dados" / "fontes.jsonl")}
        for r in ler_jsonl(R / "dados" / "afirmacoes.jsonl"):
            if a.estudo not in str(r.get("estudo", "")):
                continue
            n += 1
            conf = {True: "código confirmou", False: "código NÃO confirmou"}.get(r.get("verificado_codigo"), "código não conferiu")
            print(f"{r.get('id')} · grau {r.get('grau')} · {r.get('status')} · {r.get('as_of')}" + (" · CENTRAL" if r.get("central") else "") + f" · {conf}\n  {r.get('texto', '')}")
            for q in r.get("trechos", []):
                print(f"  > {q.get('fonte')}: \"{q.get('texto', '')[:200]}\"")
            for fo in r.get("fontes", []):
                x = fts.get(fo.get("id"), {})
                print(f"  - {fo.get('id')}: {fo.get('titulo', '')} ({fo.get('url', '')}) {fo.get('data') or ''} · {x.get('tier', '?')} · origem {x.get('origem', '?')}"
                      + (" · com interesse" if x.get("interesse") else ""))
        print(f"{n} afirmação(ões)")
        return
    res = []
    fichas = sorted((R / "fichas").glob("*.md"))
    if a.listar:
        for f in fichas:
            fm = frontmatter(ler_texto(f))
            print(f"{f.stem:40} {fm.get('as_of', ''):10} {fm.get('grau_geral', ''):2} {fm.get('tema', '')}")
        return
    if not termos and not (a.tag or a.estudo):
        sys.exit("informe --texto, --tag ou --estudo (ou --listar)")
    if a.tipo in ("fichas", "todos"):
        for f in fichas:
            t = ler_texto(f)
            fm = frontmatter(t)
            if a.estudo and a.estudo not in f.stem:
                continue
            if not passa(None, fm.get("as_of"), fm.get("tags", ""), a):
                continue
            secao, bloco = "", False
            for l in t[_fm(t)[1]:].splitlines():
                if l.lstrip().startswith("```"):
                    bloco = not bloco
                    continue
                if bloco:
                    continue
                if l.startswith("#"):
                    secao = l.lstrip("# ").strip()
                if not l.lstrip().startswith(("-", "1", "2", "3", "4", "5", "6", "7", "8", "9")):
                    continue
                g = re.search(r"\[([A-ESO])\]", l)
                if a.grau_min and g and g.group(1) in GRAUS and GRAUS.index(g.group(1)) > GRAUS.index(a.grau_min):
                    continue
                s = pontua(l + " " + fm.get("tema", "") + " " + secao, termos) if termos else 1
                if s:
                    res.append((s + 5, f"[ficha {f.stem} · {secao} · {fm.get('as_of', '')}] {l.strip()}"))
    if a.tipo in ("afirmacoes", "todos"):
        for r in ler_jsonl(R / "dados" / "afirmacoes.jsonl"):
            if a.estudo and a.estudo not in str(r.get("estudo", "")):
                continue
            if r.get("status") == "refuted" or not passa(r.get("grau"), r.get("as_of"), r.get("tags", []), a):
                continue
            s = pontua(str(r.get("texto", "")) + " " + str(r.get("tema", "")), termos) if termos else 1
            if s:
                url = next((f["url"] for f in r.get("fontes", []) if f.get("url")), "")
                res.append((s, f"[{r.get('id')} · {r.get('grau')} · {r.get('status')} · {r.get('as_of')}] {str(r.get('texto', ''))[:400]} ({url})"))
    if a.tipo in ("fontes", "todos") and not a.tag and not a.grau_min:
        for r in ler_jsonl(R / "dados" / "fontes.jsonl"):
            if a.estudo and a.estudo not in str(r.get("estudo", "")):
                continue
            if a.desde and r.get("data") and r["data"] < a.desde:
                continue
            s = pontua(f"{r.get('titulo', '')} {r.get('url', '')}", termos) if termos else 1
            if s:
                res.append((s - 3, f"[fonte {r.get('id')} · {r.get('tier')} · {r.get('data')}] {r.get('titulo', '')} ({r.get('url')})"))
    res.sort(key=lambda x: -x[0])
    if not res:
        vazia = not fichas and not any((R / "dados" / n).exists() and (R / "dados" / n).stat().st_size for n in ("afirmacoes.jsonl", "fontes.jsonl"))
        print("A base ainda está vazia. Pesquise na web e registre o resultado." if vazia else "Nada na base sobre isso. Pesquise na web e registre o resultado.")
    for _, linha in res[:a.n]:
        print(linha)
    if len(res) > a.n:
        print(f"... mais {len(res) - a.n} resultado(s); use --n ou filtros.")


if __name__ == "__main__":
    sys.exit(main() or 0)
