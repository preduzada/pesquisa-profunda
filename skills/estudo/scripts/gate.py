#!/usr/bin/env python
"""Portão do /estudo: só este script diz que um estudo terminou. Só biblioteca padrão.

  gate.py conferir --estudo E            APROVADO (sai 0) ou REPROVADO com a lista do que falta (sai 1)
  gate.py decisao  --estudo E --fase F --decisao "..." --porque "..." [--evidencia ...] [--resultado ...]
  gate.py --selftest

O que é exigido depende do modo gravado no manifest.json (relampago < economico < padrao < profunda < ostensiva).
O diário de decisões (decisoes.tsv) é append-only: decisão errada ganha linha nova, nunca edição.
"""
import argparse, json, re, subprocess, sys
from datetime import datetime
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from _comum import utf8_console  # noqa: E402
import kb  # noqa: E402

MODOS = ["relampago", "economico", "padrao", "profunda", "ostensiva"]
CAB = "ts\tfase\tdecisao\tporque\tevidencia\tresultado\n"
SECOES = {  # seção do report.md -> modo mínimo que a exige (as 7 da Fase 6)
    r"resposta em 60 segundos": "relampago",
    r"achados": "economico",
    r"escondido|raro|novo": "economico",
    r"diverg[eê]ncias|incertezas": "economico",
    r"n[aã]o resolvido": "economico",
    r"fontes": "economico",
    r"m[eé]todo": "economico",
}
BRIEF_MODELO = re.compile(r"(?m)^(# Brief|Tema:.*|As of:.*|## Pergunta de decisão|## Público e uso|## Suposições)\s*$")
APOIO = {"verified", "supported", "single-source"}


def nivel(m):
    return MODOS.index(m) if m in MODOS else 2


def limpa(s):
    return re.sub(r"[\t\r\n]+", " ", str(s or "")).strip()


def cmd_decisao(a):
    d = kb.study_dir(a.estudo)
    p = d / "decisoes.tsv"
    linha = "\t".join(limpa(x) for x in (datetime.now().isoformat(timespec="seconds"), a.fase, a.decisao, a.porque, a.evidencia, a.resultado))
    with kb.trava(d, ".trava-decisoes"):
        novo = not p.exists()
        with p.open("a", encoding="utf-8", newline="\n") as f:
            f.write((CAB if novo else "") + linha + "\n")
    print("ok")


def conferir(d):
    """Devolve (modo, lista de faltas). Cada falta é uma frase acionável."""
    f = []
    try:
        man = json.loads((d / "manifest.json").read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return "?", ["manifest.json ausente ou ilegível"]
    modo = man.get("mode", "padrao")
    n = nivel(modo)
    brief = (d / "brief.md").read_text(encoding="utf-8-sig") if (d / "brief.md").exists() else ""
    if len(re.sub(r"\s", "", BRIEF_MODELO.sub("", brief))) < 40 and n >= 1:
        f.append("brief.md ainda é o modelo vazio (Fase 0)")
    plan = (d / "plan.md").read_text(encoding="utf-8-sig") if (d / "plan.md").exists() else ""
    if n >= 1 and not re.search(r"\|\s*(aberta|respondida|lacuna)\s*\|", plan):
        f.append("plan.md sem a tabela de status por subpergunta (Fase 1)")
    if n >= 1 and re.search(r"\|\s*aberta\s*\|", plan):
        f.append("plan.md ainda tem subpergunta 'aberta': responda ou declare 'lacuna' com o que foi tentado")
    rep = (d / "report.md").read_text(encoding="utf-8-sig") if (d / "report.md").exists() else ""
    for pad, minimo in SECOES.items():
        if n >= nivel(minimo) and not re.search(rf"(?im)^#+ .*({pad})", rep):
            f.append(f"report.md sem a seção '{pad}' (Fase 6)")
    srcs = {s["id"]: s for s in kb.read_jsonl(d / "sources.jsonl")}
    claims = kb.read_jsonl(d / "claims.jsonl")
    if n >= 1:
        if not claims:
            f.append("claims.jsonl vazio: nenhuma afirmação registrada")
        citadas = set(re.findall(r"\[(S\d{3,})\]", rep))
        if not citadas:
            f.append("report.md não cita nenhuma fonte [S###]")
        if citadas - set(srcs):
            f.append(f"report.md cita fontes inexistentes: {sorted(citadas - set(srcs))}")
        com_apoio = {s for c in claims if c["status"] in APOIO for s in c.get("sources", [])}
        # nas seções de conclusão só valem fontes que sustentam afirmação verificada; Divergências/Não resolvido/Fontes/Método podem citar o resto
        # isenção por seção de nível 2 (um "### Fontes" dentro de Achados continua conclusivo)
        partes = re.split(r"(?m)^(## .*)$", rep)
        conclusivo = partes[0] + "".join(corpo for tit, corpo in zip(partes[1::2], partes[2::2])
                                         if not re.search(r"(?i)diverg|incertez|n[aã]o resolvido|fontes|m[eé]todo", tit))
        st = {c["id"]: c["status"] for c in claims}
        ids_fracos = sorted(i for i in set(re.findall(r"\((C\d{3,})\)", conclusivo)) if i in st and st[i] not in APOIO)
        if ids_fracos:
            f.append(f"Resposta/Achados citam afirmações sem apoio verificado: {ids_fracos[:8]} (mova para Divergências/Não resolvido)")
        so_fracas = sorted((set(re.findall(r"\[(S\d{3,})\]", conclusivo)) & set(srcs)) - com_apoio)
        if so_fracas:
            f.append(f"report.md cita fontes que só sustentam afirmações não verificadas, contestadas ou refutadas: {so_fracas[:8]} (mova para 'Divergências'/'Não resolvido' ou retire)")
        if not (d / "relatorio.html").exists():
            f.append("relatorio.html ausente: rode relatorio_html.py (Fase 6)")
        com_trecho = [c for c in claims if c.get("quotes")]
        nao_conferidas = [c["id"] for c in com_trecho if "verificado_codigo" not in c and c["status"] != "refuted"]
        if nao_conferidas:
            f.append(f"{len(nao_conferidas)} afirmações sem conferência por código: rode `kb.py verify --estudo {d.name}`")
        centrais = [c for c in claims if c.get("central") and c["status"] != "refuted"]
        if not centrais:
            f.append("nenhuma afirmação marcada como central (as que sustentam a conclusão)")
        aplicados = set(json.loads((d / "raw" / "vereditos-aplicados.json").read_text(encoding="utf-8"))) if (d / "raw" / "vereditos-aplicados.json").exists() else set()
        # só vale veredito gravado pelo importar.py (via + arquivo no ledger); kb.py set-claim recusa a nota "auditoria cega"
        cega = lambda c: any(x.get("via") == "importar" and x.get("arquivo") in aplicados and x.get("veredito") != "nao_verificada"
                             for x in c.get("audit", []))
        sem_auditoria = [c["id"] for c in centrais if not cega(c)]
        if sem_auditoria:
            f.append(f"centrais sem veredito real de auditor cego (nao_verificada não conta): {sem_auditoria} (Fase 5)")
        fracas = [c["id"] for c in centrais if c["status"] not in APOIO | {"contested"}]
        if fracas:
            f.append(f"centrais sem apoio verificado: {fracas} (audite de novo, rebaixe a não central ou leve a Não resolvido)")
        r = subprocess.run([sys.executable, "-I", str(AQUI / "kb.py"), "lint", str(d)], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            probs = [x for x in r.stdout.splitlines()[1:] if x.strip()]
            f.append(f"kb.py lint com {len(probs)} problema(s): " + "; ".join(probs[:5]))
        gaps = (d / "gaps.md").read_text(encoding="utf-8-sig") if (d / "gaps.md").exists() else ""
        if len(re.sub(r"#.*|\s", "", gaps)) < 20:
            f.append("gaps.md vazio: registre lacunas e onde procurar depois (mesmo que seja 'nenhuma relevante, porque ...')")
    if n >= 2:
        dec = d / "decisoes.tsv"
        linhas = dec.read_text(encoding="utf-8").splitlines()[1:] if dec.exists() else []
        if len(linhas) < 3:
            f.append("decisoes.tsv com menos de 3 decisões (modo, plano, parada): use `gate.py decisao`")
    if n >= 3:
        adv = any("advogado" in json.dumps(c.get("audit", []), ensure_ascii=False) for c in claims) or any((d / "raw").glob("advogado*.json"))
        if not adv:
            f.append("modo Profunda+ sem advogado do diabo (raw/advogado.json)")
        if not any((d / "raw").glob("critico*.json")):
            f.append("modo Profunda+ sem crítico de completude (raw/critico.json)")
    if n >= 1 and man.get("status") != "concluido":
        f.append("manifest.json ainda não está com status 'concluido' (Fase 7)")
    raiz = kb.ROOT
    if n >= 1:
        lic = (raiz or d.parent.parent) / "licoes.jsonl"
        if not lic.exists() or d.name not in lic.read_text(encoding="utf-8", errors="replace"):
            f.append("nenhuma lição gravada com --estudo deste estudo (Fase 7, memoria.py licao)")
    return modo, f


def cmd_conferir(a):
    d = kb.study_dir(a.estudo)
    modo, faltas = conferir(d)
    if faltas:
        print(f"REPROVADO ({modo}): {len(faltas)} pendência(s)")
        for x in faltas:
            print(" -", x)
        return 1
    print(f"APROVADO ({modo})")
    return 0


def selftest():
    import tempfile
    ok = []
    with tempfile.TemporaryDirectory() as t:
        d = Path(t) / "est"
        (d / "raw").mkdir(parents=True)
        (d / "manifest.json").write_text(json.dumps({"mode": "economico", "status": "em-andamento"}), encoding="utf-8")
        for x in ("sources.jsonl", "claims.jsonl"):
            (d / x).touch()
        modo, f = conferir(d)
        ok.append(modo == "economico" and any("brief.md" in x for x in f) and any("concluido" in x for x in f))
        (d / "manifest.json").write_text(json.dumps({"mode": "relampago"}), encoding="utf-8")
        (d / "report.md").write_text("# R\n## Resposta em 60 segundos\nx\n", encoding="utf-8")
        ok.append(conferir(d)[1] == [])
        a = argparse.Namespace(estudo=str(d), fase="0", decisao="modo\tEcon", porque="pedido", evidencia="", resultado="ok")
        (d / "claims.jsonl").write_text("", encoding="utf-8")
        cmd_decisao(a); cmd_decisao(a)
        linhas = (d / "decisoes.tsv").read_text(encoding="utf-8").splitlines()
        ok.append(len(linhas) == 3 and linhas[0].startswith("ts\t") and linhas[1].count("\t") == 5)
    print("selftest gate:", "OK" if all(ok) else f"FALHOU {ok}")
    return 0 if all(ok) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("conferir"); s.add_argument("--estudo", required=True); s.set_defaults(fn=cmd_conferir)
    s = sub.add_parser("decisao"); s.add_argument("--estudo", required=True); s.add_argument("--fase", required=True)
    s.add_argument("--decisao", required=True); s.add_argument("--porque", required=True)
    s.add_argument("--evidencia", default=""); s.add_argument("--resultado", default=""); s.set_defaults(fn=cmd_decisao)
    a = p.parse_args()
    sys.exit(a.fn(a) or 0)


if __name__ == "__main__":
    main()
