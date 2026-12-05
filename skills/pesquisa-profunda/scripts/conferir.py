#!/usr/bin/env python
"""Confere marcas de texto de IA em pt-BR e os itens "Evitar" do perfil do usuário. Sai com 1 se houver aviso.

  conferir.py --arquivo relatorio.md [--perfil .pesquisa-profunda/perfil-escrita.md] [--max-frase 35]

Catálogo de marcas derivado de eurafaeldecarvalho/humanizer-pt-br (MIT); ver references/catalogo-*.md.
"""
import argparse, pathlib, re, sys

MARCAS = {
    r"\b(em um mundo|na era digital|no mundo atual|no cenário atual|cada vez mais (conectado|digital))": "abertura pronta",
    r"\b(desde os primórdios|mais do que nunca|você sabia que|já parou para pensar|vamos mergulhar|vamos explorar|neste artigo)": "abertura pronta",
    r"\b(vale ressaltar|vale destacar|é importante (destacar|ressaltar|notar)|cabe mencionar|outro ponto importante|como mencionado|em última análise|no que diz respeito|nesse sentido|dito isso|ademais)\b": "conectivo vazio",
    r"\b(vou|vamos|irei|estarei|vai) estar \w+ndo\b|\bestarei \w+ndo\b": "gerundismo",
    r"\bnão (é )?(apenas|só|somente)\b.{1,60}\b(mas (também|sim)|é)\b": "paralelismo não apenas",
    r"\b(alavanc\w+|entregar valor|endereçar o problema|abordagem holística|visão 360|compromisso com a excelência|de forma eficaz|de maneira estratégica|gerar impacto|jornada de|papel fundamental|solução completa|potencializ\w+|otimizando resultados|robust[oa]s?|abrangente|sinergia|sob medida|experiência única|uma gama de|uma série de fatores|imprescindível|transformador\w*|revolucionári\w+|fascinante)\b": "vocabulário de IA",
    r"\b(em suma|a verdade é que|desafios e oportunidades|não pode ser subestimad\w+|não é segredo|juntos, podemos|o futuro é promissor|por fim, mas não menos importante)\b": "fecho pronto",
    r"\b(espero que (esta mensagem|este e-mail)|fico à disposição|não hesite|ótima pergunta|excelente pergunta)\b": "fórmula de chatbot",
}


def evitar_do_perfil(p):
    if not p or not pathlib.Path(p).exists():
        return []
    t = pathlib.Path(p).read_text(encoding="utf-8-sig")
    m = re.search(r"\*?\*?Evitar\*?\*?:?(.*?)(\n\s*[-*]\s*\*\*|\n#|\Z)", t, re.S | re.I)
    return [x.lower() for x in re.findall(r"[\"“']([^\"”']{2,40})[\"”']", m.group(1))] if m else []


def conferir(texto, evitar, max_frase):
    av, baixo = [], texto.lower()
    for rx, nome in MARCAS.items():
        for m in re.finditer(rx, baixo):
            av.append(f"{nome}: \"{m.group(0)}\"")
    if re.search(r"\s[—–]\s|\w—\w", texto):
        av.append("travessão decorativo (troque por vírgula ou ponto)")
    if re.search(r"[🚀✨✅🔥💡🎯]{2,}", texto):
        av.append("fileira de emoji")
    if re.search(r"^#{1,6} (\w+ ){1,}[A-ZÀ-Ý]\w+ [A-ZÀ-Ý]", texto, re.M):
        av.append("título com maiúscula em cada palavra")
    corpo = re.sub(r"```.*?```|`[^`]*`|^\s*\|.*\|\s*$|^#.*$|https?://\S+|\[[^\]]*\]\([^)]*\)", " ", texto, flags=re.S | re.M)
    for f in re.split(r"(?<=[.!?:;])\s+|\n+", corpo):
        q = len(re.findall(r"\w+", f))
        if q > max_frase:
            av.append(f"frase com {q} palavras: \"{f.strip()[:50]}...\"")
    for e in evitar:
        if e in baixo:
            av.append(f"o perfil pede para evitar: \"{e}\"")
    return av


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    ruim = "Vale ressaltar que a solução robusta alavanca sinergia. Em suma, é fascinante."
    ok(len(conferir(ruim, [], 35)) >= 3, "acha marcas de texto de IA")
    ok(conferir("A loja vende o produto por R$ 10. O frete é grátis.", [], 35) == [], "texto limpo passa")
    ok(any("evitar" in x for x in conferir("Isso é muito importante.", ["muito importante"], 35)), "item Evitar do perfil")
    print("selftest conferir:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--arquivo", required=True)
    ap.add_argument("--perfil")
    ap.add_argument("--max-frase", type=int, default=35)
    a = ap.parse_args()
    if not pathlib.Path(a.arquivo).exists():
        sys.exit(f"arquivo não encontrado: {a.arquivo}")
    av = conferir(pathlib.Path(a.arquivo).read_text(encoding="utf-8-sig"), evitar_do_perfil(a.perfil), a.max_frase)
    if not av:
        print("OK")
        return 0
    print(f"{len(av)} aviso(s):")
    for x in av:
        print(" - " + x)
    return 1


if __name__ == "__main__":
    sys.exit(main())
