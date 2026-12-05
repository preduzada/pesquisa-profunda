#!/usr/bin/env python
"""Confere uma ficha da base contra as regras ASD-STE100 adaptadas (references/base-e-ste.md).

  ste_check.py <ficha.md> [--max-desc 25] [--max-instr 20]

Confere: frontmatter (tema, as_of, grau_geral, tags), tamanho de frase, uma ideia por item,
grau [A-E|S|O] e fonte entre parênteses no fim de cada item A-E ([S] e [O] dispensam), conectivos vazios.
Sai com 1 se houver aviso.
"""
import argparse, re, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
VAZIOS = r"\b(vale ressaltar|vale destacar|é importante (destacar|ressaltar|notar)|cabe mencionar|nesse sentido|dito isso|ademais|em suma|em última análise|no que diz respeito)\b"
IMPERATIVO = re.compile(r"^(use|rode|crie|faça|confira|grave|evite|mantenha|escolha|instale|leia|teste|aprove|defina|abra|envie|mova|valide|meça|comece|pare|escreva|cole|gere|mostre|peça|registre|inclua|descreva|parta|inspecione|desligue|separe|compare|cite|marque)\b", re.I)


def frases(t):
    t = re.sub(r"`[^`]*`|\([^)]*\)|\[[^\]]*\]", "", t)
    return [f for f in re.split(r"(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9])", t.strip()) if f.strip()]


def selftest():
    import subprocess, tempfile
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    bom = "---\ntema: Teste\nas_of: 2026-12-05\ngrau_geral: B\ntags: [a]\n---\n# Resumo\n- A loja vende o item por R$ 10. [B] (C001; loja.com/a)\n"
    ruim = "---\ntema: Teste\n---\n# Resumo\n- Vale ressaltar que a loja vende o item por um preço bem menor do que todos os concorrentes que existem hoje no mercado inteiro.\n"
    with tempfile.TemporaryDirectory() as t:
        (Path(t) / "bom.md").write_text(bom, encoding="utf-8")
        (Path(t) / "ruim.md").write_text(ruim, encoding="utf-8")
        run = lambda f: subprocess.run([sys.executable, str(Path(__file__).resolve()), str(Path(t) / f)], capture_output=True, text=True, encoding="utf-8")
        ok(run("bom.md").returncode == 0, "ficha correta passa")
        r = run("ruim.md")
        ok(r.returncode == 1 and "frontmatter" in r.stdout and "sem grau" in r.stdout, "ficha ruim: frontmatter, grau e frase longa")
    print("selftest ste_check:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser()
    ap.add_argument("ficha")
    ap.add_argument("--max-desc", type=int, default=25)
    ap.add_argument("--max-instr", type=int, default=20)
    a = ap.parse_args()
    if not Path(a.ficha).exists():
        sys.exit(f"ficha não encontrada: {a.ficha}")
    txt = Path(a.ficha).read_text(encoding="utf-8-sig").replace("\r\n", "\n")
    av = []
    m = re.match(r"---\n(.*?)\n---", txt, re.S)
    fm = m.group(1) if m else ""
    for k in ("tema", "as_of", "grau_geral", "tags"):
        if not re.search(rf"^{k}:", fm, re.M):
            av.append(f"frontmatter sem '{k}'")
    if not re.search(r"^as_of: \d{4}-\d{2}-\d{2}", fm, re.M):
        av.append("as_of fora do formato AAAA-MM-DD")
    corpo = txt[m.end():] if m else txt
    secao, bloco = "", False
    for n, l in enumerate(corpo.splitlines(), 1):
        if l.lstrip().startswith("```"):
            bloco = not bloco
            continue
        if bloco:
            continue
        if l.startswith("#"):
            secao = l.lower()
            continue
        if not re.match(r"\s*(-|\d+\.)\s", l):
            continue
        if re.match(r"#+\s*(fontes|lacunas)", secao):
            continue
        item = re.sub(r"^\s*(-|\d+\.)\s+", "", l)
        item_sem_nome = re.sub(r"^\*\*[^*]+\*\*:\s*", "", item)
        ref = f"linha {n}: \"{item[:50]}\""
        fs = frases(item_sem_nome)
        if len(fs) > 3:
            av.append(f"{ref}: {len(fs)} frases no item; divida (uma ideia por item)")
        for f in fs:
            q = len(re.findall(r"\w+", f))
            lim = a.max_instr if IMPERATIVO.match(f) else a.max_desc
            if q > lim:
                av.append(f"{ref}: frase com {q} palavras (limite {lim})")
        if not re.search(r"\[[A-ESO]\]", item):
            av.append(f"{ref}: sem grau [A-E], [S] ou [O]")
        elif re.search(r"\[[A-E]\]", item) and not re.search(r"\[[A-E]\]\s*\(.+\)\s*$", item):
            av.append(f"{ref}: item com grau A-E sem fonte entre parênteses no fim (ex.: [B] (C004; site.org))")
        if re.search(VAZIOS, item.lower()):
            av.append(f"{ref}: conectivo vazio")
    if not av:
        print("OK")
        return 0
    print(f"{len(av)} aviso(s):")
    for x in av:
        print(" - " + x)
    return 1


if __name__ == "__main__":
    sys.exit(main())
