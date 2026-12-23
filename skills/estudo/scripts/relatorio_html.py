#!/usr/bin/env python
"""Gera o briefing HTML do estudo (um arquivo, sem internet): report.md + afirmações + fontes + contagem da auditoria.

  relatorio_html.py --estudo E [--out caminho.html]    padrão: <estudo>/relatorio.html
  relatorio_html.py --selftest

Mesmo visual em todo estudo (padrão STORM/briefing): resposta em 60 s no topo, achados com selo de status e grau,
[S###] viram links para a lista de fontes. Só biblioteca padrão.
"""
import argparse, html, json, re, sys
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from _comum import utf8_console  # noqa: E402
import kb  # noqa: E402

MODELO = AQUI.parent / "templates" / "relatorio.html"
ROTULO = {"verified": "verificada", "supported": "sustentada", "single-source": "fonte única", "contested": "em disputa",
          "refuted": "refutada", "unverified": "não verificada"}


def inline(t):
    t = html.escape(t, quote=True)
    t = re.sub(r"\[\[([^\]|]{1,60})\|([^\]]{1,160})\]\]", r'<span class="termo" tabindex="0">\1<span role="tooltip">\2</span></span>', t)  # [[termo|explicação]]: prévia ao passar o mouse
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s<>]+)\)", r'<a href="\2" rel="noopener noreferrer">\1</a>', t)
    t = re.sub(r"\[(S\d{3,})\]", r'<a class="ref" href="#\1">\1</a>', t)
    return t


def md(texto):
    """Markdown simples -> HTML: títulos, listas, tabelas, citações, parágrafos, código cercado."""
    out, par, lista, tabela, codigo = [], [], None, [], None

    def fecha():
        nonlocal par, lista, tabela
        if par:
            out.append("<p>" + inline(" ".join(par)) + "</p>"); par = []
        if lista:
            out.append(f"</{lista}>"); lista = None
        if tabela:
            linhas = [r for r in tabela if not re.fullmatch(r"\|?\s*:?-{2,}.*", r.strip())]
            cel = lambda r: [c.strip() for c in r.strip().strip("|").split("|")]
            h = "".join(f"<th>{inline(c)}</th>" for c in cel(linhas[0]))
            b = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in cel(r)) + "</tr>" for r in linhas[1:])
            out.append(f"<div class=tab><table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>"); tabela = []

    for ln in texto.splitlines():
        if codigo is not None:
            if ln.strip().startswith("```"):
                out.append("<pre><code>" + html.escape("\n".join(codigo)) + "</code></pre>"); codigo = None
            else:
                codigo.append(ln)
            continue
        if ln.strip().startswith("```"):
            fecha(); codigo = []; continue
        m = re.match(r"^(#{1,4})\s+(.*)", ln)
        if m:
            fecha(); n = len(m.group(1)) + (1 if len(m.group(1)) < 4 else 0)
            out.append(f"<h{n}>{inline(m.group(2))}</h{n}>"); continue
        if ln.strip().startswith("|"):
            if par or lista:
                fecha()
            tabela.append(ln); continue
        m = re.match(r"^\s*([-*]|\d+[.)])\s+(.*)", ln)
        if m:
            if par or tabela:
                fecha()
            tipo = "ol" if m.group(1)[0].isdigit() else "ul"
            if lista != tipo:
                if lista:
                    out.append(f"</{lista}>")
                out.append(f"<{tipo}>"); lista = tipo
            out.append(f"<li>{inline(m.group(2))}</li>"); continue
        if ln.startswith(">"):
            fecha(); out.append(f"<blockquote>{inline(ln.lstrip('> '))}</blockquote>"); continue
        if not ln.strip():
            fecha(); continue
        if lista or tabela:
            fecha()
        par.append(ln.strip())
    fecha()
    if codigo is not None:
        out.append("<pre><code>" + html.escape("\n".join(codigo)) + "</code></pre>")
    return "\n".join(out)


def gerar(d):
    man = json.loads((d / "manifest.json").read_text(encoding="utf-8-sig")) if (d / "manifest.json").exists() else {}
    rep = (d / "report.md").read_text(encoding="utf-8-sig") if (d / "report.md").exists() else "# Relatório\n"
    srcs = kb.read_jsonl(d / "sources.jsonl")
    claims = kb.read_jsonl(d / "claims.jsonl")
    cont = Counter(c["status"] for c in claims)
    selos = "".join(f'<span class="selo s-{k}">{ROTULO.get(k, k)}: {v}</span>' for k, v in cont.most_common())
    linhas = []
    for c in sorted(claims, key=lambda c: (not c.get("central"), c.get("grade", "C"), c["id"])):
        refs = " ".join(f'<a class="ref" href="#{html.escape(s)}">{html.escape(s)}</a>' for s in c["sources"])
        st, gr = html.escape(c["status"]), html.escape(str(c.get("grade", "")))
        linhas.append(f'<tr class="st-{st}"><td>{html.escape(c["id"])}{" ★" if c.get("central") else ""}</td><td>{inline(c["text"])}</td>'
                      f'<td><span class="selo s-{st}">{html.escape(ROTULO.get(c["status"], c["status"]))}</span></td><td class=g>{gr}</td><td>{refs}</td></tr>')
    fontes = "".join(f'<li id="{html.escape(s["id"])}"><b>{html.escape(s["id"])}</b> <span class=t>{html.escape(s["tier"])} · {html.escape(s["type"])} · {html.escape(s.get("date") or "sem data")} · {html.escape(s["origin"])}</span><br>'
                     f'<a href="{html.escape(s["url"])}" rel="noopener noreferrer">{html.escape(s["title"])}</a></li>' for s in srcs)
    corpo = MODELO.read_text(encoding="utf-8")
    trocas = {"{{TITULO}}": html.escape(man.get("topic", d.name)), "{{MODO}}": html.escape(man.get("mode", "")),
              "{{AS_OF}}": html.escape(man.get("as_of", "")), "{{SELOS}}": selos, "{{RELATORIO}}": md(rep),
              "{{AFIRMACOES}}": "\n".join(linhas) or "<tr><td colspan=5>sem afirmações registradas</td></tr>",
              "{{FONTES}}": fontes or "<li>sem fontes</li>", "{{N_FONTES}}": str(len(srcs)),
              "{{N_ORIGENS}}": str(len({s["origin"] for s in srcs})), "{{N_AFIRMACOES}}": str(len(claims))}
    for k, v in trocas.items():
        corpo = corpo.replace(k, v)
    return corpo


def selftest():
    ok = []
    h = md("# T\nTexto **forte** e [S001].\n\n- a\n- b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n```\n<b>\n```\n")
    x = md('[a](https://x.y/"onmouseover="alert(1)) <script>z</script>')
    ok.append("<script>" not in x and '"onmouseover' not in x)
    ok.append("<h2>T</h2>" in h and "<strong>forte</strong>" in h and 'href="#S001"' in h)
    ok.append("<ul>" in h and "<td>1</td>" in h and "&lt;b&gt;" in h)
    ok.append("<script>" not in md("<script>alert(1)</script>"))
    print("selftest relatorio_html:", "OK" if all(ok) else f"FALHOU {ok}")
    return 0 if all(ok) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--estudo", required=True); p.add_argument("--out")
    a = p.parse_args()
    d = kb.study_dir(a.estudo)
    out = Path(a.out) if a.out else d / "relatorio.html"
    kb.gravar_atomico(out, gerar(d))
    print(out)


if __name__ == "__main__":
    main()
