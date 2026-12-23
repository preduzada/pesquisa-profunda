#!/usr/bin/env python
"""Ponte entre os workflows do /estudo e a base (kb.py). Só biblioteca padrão.

  importar.py achados   --estudo E [--arquivos raw/agente-*.json ...]   achados dos batedores -> fontes + afirmações
  importar.py fila      --estudo E [--todas] [--amostra X]            fila CEGA em lotes -> raw/fila-rN-K.json
  importar.py vereditos --estudo E [--rodada N] [--arquivos ...]      vereditos da rodada -> status e grau
  importar.py promover  --estudo E --fontes S001,S004 --tier T1 --porque "abri o original: é a doc oficial"
  importar.py --selftest

Achado (JSON array ou JSONL; campos extras são ignorados):
  {"afirmacao": "...", "url": "...", "titulo": "...", "data": "AAAA-MM-DD", "trecho": "literal curto",
   "tipo": "official|academic|journalism|community|social|video|code|archive|other",
   "origem": "dominio ou autor", "confianca": "A..E", "pergunta": "P1", "central": false, "via": "exa"}
Recusado (e guardado em raw/recusados.json): sem url, afirmação ou trecho; acima do teto por subpergunta.
Número/data/versão da afirmação que não está no trecho, na URL, no título nem na data vira "numeros_fora" (zona cinza). Paráfrase na mesma pergunta (Jaccard >= 0,6) junta fonte e trecho.
"central" do batedor vira só "central_sugerida": central de verdade é o coordenador quem marca (kb.py set-claim --central).
Tier de batedor nunca passa de T2: T1 só por `promover`, depois de o coordenador abrir o original.
Arquivo já importado (mesmo nome e conteúdo) é pulado: reimportar não duplica nem ressuscita texto corrigido.

Veredito (JSON array ou JSONL):
  {"id": "C003", "veredito": "confirmada|corrigida|rebaixada|refutada|conflito|nao_verificada",
   "url": "...", "trecho": "...", "versao_corrigida": "...", "grau": "A..E", "nota": "..."}
Confirmar ou corrigir sem url e trecho vira nao_verificada. 'verified' exige 2+ origens independentes.
Item fora da fila da rodada é ignorado. Sem veredito continua 'unverified' (falta de veredito NÃO é refutação).
"""
import argparse, glob, hashlib, json, math, random, re, sys, unicodedata
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from _comum import numeros, utf8_console  # noqa: E402
import kb  # noqa: E402

TIPO_TIER = {"official": "T2", "code": "T2", "academic": "T2", "journalism": "T2", "archive": "T3",
             "video": "T3", "community": "T4", "social": "T4", "other": "T5"}
TETO_TIER_BATEDOR = "T2"
VEREDITO = {  # veredito -> (status, grau padrão)
    "confirmada": ("supported", "C"), "corrigida": ("supported", "C"), "rebaixada": ("single-source", "D"),
    "refutada": ("refuted", "E"), "conflito": ("contested", "C"), "nao_verificada": ("unverified", "D"),
}
MODO = {  # teto de afirmações novas por subpergunta, amostra da fila, teto de lotes
    "relampago": (4, 0.0, 1), "economico": (8, 0.0, 3), "padrao": (12, 0.15, 5),
    "profunda": (20, 0.15, 8), "ostensiva": (30, 0.15, 12),
}
POR_EXTENSO = {w: str(i) for i, ws in enumerate([
    "zero", "one um uma", "two dois duas", "three tres", "four quatro", "five cinco", "six seis", "seven sete",
    "eight oito", "nine nove", "ten dez", "eleven onze", "twelve doze"]) for w in ws.split()}
POR_EXTENSO.update({"twenty": "20", "vinte": "20", "thirty": "30", "trinta": "30", "forty": "40", "quarenta": "40",
                    "fifty": "50", "cinquenta": "50", "hundred": "100", "cem": "100", "cento": "100"})
STOP = set("a o e de da do das dos em no na nos nas um uma para por com que se the of and to in is for on by".split())


def ler_lista(p):
    """Aceita JSON array, objeto com lista dentro, ou JSONL. Linha quebrada é pulada e contada."""
    txt = Path(p).read_text(encoding="utf-8-sig", errors="replace").strip()
    if not txt:
        return [], 0
    txt = re.sub(r"^```(?:json)?\s*|\s*```$", "", txt)
    try:
        d = json.loads(txt)
        if isinstance(d, dict):
            d = next((v for v in d.values() if isinstance(v, list)), [d])
        return [x for x in d if isinstance(x, dict)], 0
    except ValueError:
        itens, ruins = [], 0
        for linha in txt.splitlines():
            linha = linha.strip().rstrip(",")
            if not linha or linha in "[]":
                continue
            try:
                o = json.loads(linha)
                itens.append(o) if isinstance(o, dict) else None
            except ValueError:
                ruins += 1
        return itens, ruins


def chave(t):
    t = unicodedata.normalize("NFKD", t or "").encode("ascii", "ignore").decode().lower()
    return " ".join(re.findall(r"[a-z0-9]+", t))


def tokens(t):
    return {w for w in chave(t).split() if w not in STOP}


def jaccard(a, b):
    return len(a & b) / len(a | b) if a and b else 0.0


def _data(s):
    s = (s or "").strip()
    return s if re.fullmatch(r"\d{4}(-\d{2}){0,2}", s) else ""


def modo_de(d):
    try:
        return json.loads((d / "manifest.json").read_text(encoding="utf-8-sig")).get("mode", "padrao")
    except (OSError, ValueError):
        return "padrao"


def ler_json(p, padrao):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return padrao


def assinatura(arq):
    return f"{Path(arq).name}:{hashlib.sha1(Path(arq).read_bytes()).hexdigest()[:12]}"


def numeros_da_prova(a, trecho, url):
    """Números que a prova sustenta: os do trecho (inclusive por extenso), os da URL, do título e da data da fonte
    (versão no título do changelog, número da issue na URL, data de publicação)."""
    base = " ".join([trecho, url, a.get("titulo") or "", a.get("data") or ""])
    return numeros(base) | {POR_EXTENSO[w] for w in chave(trecho).split() if w in POR_EXTENSO}


NEGACAO = re.compile(r"\b(nao|nunca|sem|nenhum|nenhuma|jamais|not|no|never|without|none|cannot|doesnt|isnt|wont|cant)\b")


def parecida(c, texto, tk):
    """'igual' (junta), 'conflito' (parecida mas com número ou negação diferente: nunca junta) ou None."""
    textos = [c["text"], *c.get("textos_antigos", [])]
    if any(chave(t) == chave(texto) for t in textos):
        return "igual"
    for t in textos:
        if jaccard(tk, tokens(t)) >= 0.6:
            if numeros(t) != numeros(texto) or bool(NEGACAO.search(chave(t))) != bool(NEGACAO.search(chave(texto))):
                return "conflito"
            return "igual"
    return None


def importar_achados(d, arquivos):
    srcs = kb.read_jsonl(d / "sources.jsonl")
    claims = kb.read_jsonl(d / "claims.jsonl")
    por_url = {s["canonical_url"]: s for s in srcs}
    teto = MODO.get(modo_de(d), MODO["padrao"])[0]
    ledger_p = d / "raw" / "importados.json"
    ledger = ler_json(ledger_p, [])
    recusados = ler_json(d / "raw" / "recusados.json", [])
    conflitos = ler_json(d / "raw" / "conflitos.json", [])
    novas_por_perg = {}  # teto vale por chamada (rodada), não acumulado: a "volta" da Fase 4/5 ainda cabe
    n = {"fontes_novas": 0, "afirmacoes_novas": 0, "juntadas": 0, "conflitos": 0, "recusados": 0, "numero_fora_do_trecho": 0,
         "excedentes": 0, "linhas_ruins": 0, "arquivos_ja_importados": 0}
    for arq in arquivos:
        sig = assinatura(arq)
        if sig in ledger:
            n["arquivos_ja_importados"] += 1
            continue
        itens, ruins = ler_lista(arq)
        n["linhas_ruins"] += ruins
        for a in itens:
            url, texto, trecho = (a.get("url") or "").strip(), (a.get("afirmacao") or "").strip(), (a.get("trecho") or "").strip()
            if not (url.startswith("http") and texto and trecho):
                n["recusados"] += 1
                recusados.append({"arquivo": Path(arq).name, "motivo": "sem url, afirmação ou trecho", "achado": a})
                continue
            fora = sorted(numeros(texto) - numeros_da_prova(a, trecho, url))
            perg = (a.get("pergunta") or "").strip()
            tk = tokens(texto)
            mesma = [c for c in claims if not perg or not c.get("tags") or perg in c["tags"]]
            rel = [(x, parecida(x, texto, tk)) for x in mesma]
            c = next((x for x, r in rel if r == "igual"), None)
            rivais = [x for x, r in rel if r == "conflito"] if not c else []
            if not c and perg and novas_por_perg.get(perg, 0) >= teto:
                n["excedentes"] += 1
                recusados.append({"arquivo": Path(arq).name, "motivo": f"teto de {teto} afirmações em {perg}", "achado": a})
                continue
            cu = kb.canon(url)
            s = por_url.get(cu)
            if not s:
                tipo = a.get("tipo") if a.get("tipo") in kb.TYPES else "other"
                tier = a.get("tier") if a.get("tier") in kb.TIERS else TIPO_TIER[tipo]
                tier = max(tier, TETO_TIER_BATEDOR)  # "T1" < "T2": batedor nunca dá T1
                s = {"id": kb.proximo_id(srcs, "S"), "canonical_url": cu, "url": url, "title": (a.get("titulo") or url)[:300],
                     "tier": tier, "type": tipo, "date": _data(a.get("data")), "origin": a.get("origem") or kb.urlsplit(cu).netloc,
                     "found_via": a.get("via") or Path(arq).stem, "accessed": kb.date.today().isoformat(), "note": ""}
                srcs.append(s)
                por_url[cu] = s
                n["fontes_novas"] += 1
            if c:
                if s["id"] not in c["sources"]:
                    c["sources"].append(s["id"])
                if not any(q["text"] == trecho for q in c.get("quotes", [])):
                    c.setdefault("quotes", []).append({"source": s["id"], "text": trecho})
                    c.pop("verificado_codigo", None)
                c["central_sugerida"] = c.get("central_sugerida") or bool(a.get("central"))
                n["juntadas"] += 1
                continue
            grau = a.get("confianca") if a.get("confianca") in list("ABCDE") else "C"
            c = {"id": kb.proximo_id(claims, "C"), "text": texto, "sources": [s["id"]], "status": "unverified", "grade": grau,
                 "tags": [perg] if perg else [], "as_of": kb.date.today().isoformat(),
                 "quotes": [{"source": s["id"], "text": trecho}], "central_sugerida": bool(a.get("central")), "audit": []}
            if fora:
                c["numeros_fora"] = fora
                n["numero_fora_do_trecho"] += 1
            if rivais:  # contradição não some na dedup: as duas ficam e vão à fila como contestadas
                c["status"] = "contested"
                for x in rivais:
                    if x["status"] in ("unverified", "supported", "single-source", "verified"):
                        x["status"] = "contested"
                    conflitos.append({"novo": c["id"], "existente": x["id"], "textos": [c["text"], x["text"]]})
                n["conflitos"] += 1
            claims.append(c)
            novas_por_perg[perg] = novas_por_perg.get(perg, 0) + 1
            n["afirmacoes_novas"] += 1
        ledger.append(sig)
    kb.write_jsonl(d / "sources.jsonl", srcs)
    kb.write_jsonl(d / "claims.jsonl", claims)
    kb.gravar_atomico(ledger_p, json.dumps(ledger, ensure_ascii=False, indent=1))
    kb.gravar_atomico(d / "raw" / "recusados.json", json.dumps(recusados[-500:], ensure_ascii=False, indent=1))
    if conflitos:
        kb.gravar_atomico(d / "raw" / "conflitos.json", json.dumps(conflitos, ensure_ascii=False, indent=1))
    return n


def ultima_rodada(d):
    rs = [int(m.group(1)) for p in (d / "raw").glob("fila-r*.json") for m in [re.fullmatch(r"fila-r(\d+)\.json", p.name)] if m]
    return max(rs, default=0)


def montar_fila(d, todas=False, amostra=None, lote=8, semente=None):
    """Fila cega por rodada: só id, afirmação, trecho e URL, embaralhada e já dividida em lotes (um arquivo por auditor).
    Entram: centrais, zona cinza (código reprovou ou contestada) e, a partir do Padrão, amostra do resto."""
    _, amostra_modo, teto_lotes = MODO.get(modo_de(d), MODO["padrao"])
    amostra = amostra_modo if amostra is None else amostra
    srcs = {s["id"]: s for s in kb.read_jsonl(d / "sources.jsonl")}
    claims = [c for c in kb.read_jsonl(d / "claims.jsonl") if c["status"] != "refuted"]
    rodada = ultima_rodada(d) + 1
    rng = random.Random(semente if semente is not None else f"{d.name}-{rodada}")
    def prioridade(c):
        if not todas and c.get("auditado_texto") == c["text"]:
            return None  # já passou pelo auditor cego com este texto: não volta (evita fome das cortadas)
        if c.get("central"):
            return 0
        if c["status"] == "contested":
            return 1
        if c.get("verificado_codigo") is False or c.get("numeros_fora"):
            return 2
        return 3 if todas or rng.random() < amostra else None
    cand = sorted(((p, i, c) for i, c in enumerate(claims) for p in [prioridade(c)] if p is not None), key=lambda x: x[:2])
    teto = len(cand) if todas else teto_lotes * lote
    alvo = [c for _, _, c in cand[:teto]]
    cortadas = [c["id"] for _, _, c in cand[teto:]]
    rng.shuffle(alvo)
    fila = [{"id": c["id"], "afirmacao": c["text"],
             "evidencias": [{"url": srcs[q["source"]]["url"], "trecho": q["text"]} for q in c.get("quotes", []) if q["source"] in srcs]}
            for c in alvo]
    n_lotes = min(teto_lotes, max(1, math.ceil(len(fila) / lote))) if fila else 0
    arquivos = []
    for k in range(n_lotes):
        p = d / "raw" / f"fila-r{rodada}-{k + 1}.json"
        kb.gravar_atomico(p, json.dumps(fila[k::n_lotes], ensure_ascii=False, indent=1))
        arquivos.append(p.name)
    kb.gravar_atomico(d / "raw" / f"fila-r{rodada}.json", json.dumps(fila, ensure_ascii=False, indent=1))
    return {"rodada": rodada, "itens": len(fila), "n_lotes": n_lotes, "arquivos": arquivos,
            "fora_da_fila": len(claims) - len(fila), "cortadas_pelo_teto": cortadas}


def anexar_prova(c, srcs_lista, url, trecho):
    """O trecho que o auditor abriu vira citação da afirmação (fonte nova entra como T3, a promover se for o caso),
    para o kb.py verify conferir o texto que o auditor confirmou ou corrigiu."""
    if not (url.startswith("http") and trecho):
        return
    cu = kb.canon(url)
    s = next((x for x in srcs_lista if x["canonical_url"] == cu), None)
    if not s:
        s = {"id": kb.proximo_id(srcs_lista, "S"), "canonical_url": cu, "url": url, "title": url[:300], "tier": "T3", "type": "other",
             "date": "", "origin": kb.urlsplit(cu).netloc, "found_via": "auditor", "accessed": kb.date.today().isoformat(),
             "note": "sem data: aberta pelo auditor cego"}
        srcs_lista.append(s)
    if s["id"] not in c["sources"]:
        c["sources"].append(s["id"])
    if not any(q["text"] == trecho for q in c.get("quotes", [])):
        c.setdefault("quotes", []).append({"source": s["id"], "text": trecho})
        c.pop("verificado_codigo", None)


def aplicar_vereditos(d, rodada=None, arquivos=None):
    rodada = rodada or ultima_rodada(d)
    claims = kb.read_jsonl(d / "claims.jsonl")
    srcs_lista = kb.read_jsonl(d / "sources.jsonl")
    srcs = {s["id"]: s for s in srcs_lista}
    por_id = {c["id"]: c for c in claims}
    fila = {x["id"] for x in ler_json(d / "raw" / f"fila-r{rodada}.json", [])}
    arquivos = arquivos or sorted(glob.glob(str(d / "raw" / f"auditoria-r{rodada}-*.json")))
    ledger_p = d / "raw" / "vereditos-aplicados.json"
    ledger = ler_json(ledger_p, [])
    vistos, n = set(), {v: 0 for v in VEREDITO}
    n.update({"desconhecidos": 0, "fora_da_fila": 0, "sem_prova_viraram_nao_verificada": 0, "arquivos_ja_aplicados": 0})
    for arq in arquivos:
        sig = assinatura(arq)
        if sig in ledger:
            n["arquivos_ja_aplicados"] += 1
            continue
        for v in ler_lista(arq)[0]:
            c = por_id.get(v.get("id"))
            ver = chave(v.get("veredito")).replace(" ", "_").replace("nao_consegui_verificar", "nao_verificada")
            if not c or ver not in VEREDITO:
                n["desconhecidos"] += 1
                continue
            if c["id"] not in fila or c["id"] in vistos:
                n["fora_da_fila"] += 1
                continue
            if ver in ("confirmada", "corrigida") and not ((v.get("url") or "").startswith("http") and (v.get("trecho") or "").strip()):
                ver = "nao_verificada"
                n["sem_prova_viraram_nao_verificada"] += 1
            status, grau = VEREDITO[ver]
            origens = {srcs[s]["origin"] for s in c["sources"] if s in srcs}
            if ver == "confirmada" and len(origens) >= 2:
                status = "verified"
            grau = v.get("grau") if v.get("grau") in list("ABCDE") else grau
            nota = f"auditoria cega: {ver} (rodada {rodada})"
            if ver == "corrigida" and (v.get("versao_corrigida") or "").strip():
                c.setdefault("textos_antigos", []).append(c["text"])
                c["text"] = v["versao_corrigida"].strip()
                c.pop("verificado_codigo", None)
                nota += f"; texto antigo: {c['textos_antigos'][-1]}"
            if v.get("nota"):
                nota += f"; {v['nota']}"
            c.setdefault("audit", []).append({"date": kb.date.today().isoformat(), "from": c["status"], "to": status, "note": nota[:500],
                                              "via": "importar", "arquivo": sig, "veredito": ver,
                                              "evidencia": {"url": v.get("url", ""), "trecho": (v.get("trecho") or "")[:400]}})
            c["auditado_texto"] = c["text"]
            if ver in ("confirmada", "corrigida"):
                anexar_prova(c, srcs_lista, (v.get("url") or "").strip(), (v.get("trecho") or "").strip())
            c["status"], c["grade"] = status, grau
            vistos.add(c["id"])
            n[ver] += 1
        ledger.append(sig)
    kb.write_jsonl(d / "sources.jsonl", srcs_lista)
    kb.write_jsonl(d / "claims.jsonl", claims)
    kb.gravar_atomico(ledger_p, json.dumps(ledger, ensure_ascii=False, indent=1))
    n["rodada"] = rodada
    n["sem_veredito_continuam_unverified"] = sorted(fila - vistos)
    return n


def promover(d, ids, tier, porque):
    srcs = kb.read_jsonl(d / "sources.jsonl")
    feitos = []
    for s in srcs:
        if s["id"] in ids:
            s["note"] = (s.get("note", "") + f" | tier {s['tier']}->{tier} pelo coordenador: {porque}").strip(" |")
            s["tier"] = tier
            feitos.append(s["id"])
    kb.write_jsonl(d / "sources.jsonl", srcs)
    return {"promovidas": feitos, "nao_achadas": sorted(set(ids) - set(feitos))}


def selftest():
    import tempfile
    ok = []
    with tempfile.TemporaryDirectory() as t:
        d = Path(t) / "est"
        (d / "raw").mkdir(parents=True)
        (d / "manifest.json").write_text(json.dumps({"mode": "economico"}), encoding="utf-8")
        (d / "sources.jsonl").touch(); (d / "claims.jsonl").touch()
        a1 = [{"afirmacao": "X custa 10 reais", "url": "https://ex.com/a?utm_source=z", "trecho": "custa 10 reais", "tipo": "official", "central": True, "pergunta": "P1"},
              {"afirmacao": "sem trecho", "url": "https://ex.com/b"},
              {"afirmacao": "Y saiu na versão 2.1", "url": "https://ex.com/c", "trecho": "Y saiu", "pergunta": "P1"},
              {"afirmacao": "Z tem 3 camadas (issue 42)", "url": "https://gh.com/issues/42", "trecho": "up to three layers", "pergunta": "P2"}]
        (d / "raw" / "agente-o1-1.json").write_text("```json\n" + json.dumps(a1) + "\n```", encoding="utf-8")
        (d / "raw" / "agente-o1-2.json").write_text(json.dumps({"afirmacao": "o X custa 10 reais hoje", "url": "https://outro.org/c", "trecho": "10 reais", "pergunta": "P1"}) + "\nlixo\n", encoding="utf-8")
        arqs = sorted(glob.glob(str(d / "raw" / "agente-*.json")))
        n = importar_achados(d, arqs)
        ok.append(n["afirmacoes_novas"] == 3 and n["juntadas"] == 1 and n["recusados"] == 1 and n["numero_fora_do_trecho"] == 1 and n["linhas_ruins"] == 1)
        c = kb.read_jsonl(d / "claims.jsonl")[0]
        todas = kb.read_jsonl(d / "claims.jsonl")
        ok.append(len(c["sources"]) == 2 and c["central_sugerida"] is True and not c.get("central"))
        kb.write_jsonl(d / "claims.jsonl", [{**x, "central": x["id"] == "C001"} for x in todas])
        ok.append(kb.read_jsonl(d / "sources.jsonl")[0]["tier"] == "T2")
        ok.append(importar_achados(d, arqs)["arquivos_ja_importados"] == 2 and len(kb.read_jsonl(d / "claims.jsonl")) == 3)
        f = montar_fila(d)
        ok.append(f["rodada"] == 1 and f["n_lotes"] == 1 and f["itens"] == 2 and f["fora_da_fila"] == 1)
        lote = json.loads((d / "raw" / "fila-r1-1.json").read_text(encoding="utf-8"))
        x1 = next(x for x in lote if x["id"] == "C001")
        ok.append("status" not in x1 and len(x1["evidencias"]) == 2)
        (d / "raw" / "auditoria-r1-1.json").write_text(json.dumps([
            {"id": "C001", "veredito": "corrigida", "grau": "B", "url": "https://ex.com/a", "trecho": "custa 10 reais", "versao_corrigida": "X custa 10 reais em 2026"},
            {"id": "C999", "veredito": "refutada"}]), encoding="utf-8")
        r = aplicar_vereditos(d)
        c = kb.read_jsonl(d / "claims.jsonl")[0]
        ok.append(c["status"] == "supported" and c["grade"] == "B" and c["text"].endswith("2026") and r["desconhecidos"] == 1)
        ok.append(c["audit"][-1]["note"].startswith("auditoria cega:") and "verificado_codigo" not in c)
        ok.append(aplicar_vereditos(d)["arquivos_ja_aplicados"] == 1)
        (d / "raw" / "agente-o2-1.json").write_text(json.dumps([{"afirmacao": "X custa 10 reais", "url": "https://ex.com/a", "trecho": "custa 10 reais", "pergunta": "P1"}]), encoding="utf-8")
        ok.append(importar_achados(d, [str(d / "raw" / "agente-o2-1.json")])["juntadas"] == 1)
        ok.append(promover(d, ["S001"], "T1", "doc oficial")["promovidas"] == ["S001"])
        (d / "raw" / "agente-o3-1.json").write_text(json.dumps([{"afirmacao": "X custa 12 reais em 2026", "url": "https://z.com/a", "trecho": "custa 12 reais em 2026", "pergunta": "P1"}]), encoding="utf-8")
        r = importar_achados(d, [str(d / "raw" / "agente-o3-1.json")])
        cs = {x["id"]: x for x in kb.read_jsonl(d / "claims.jsonl")}
        ok.append(r["conflitos"] == 1 and cs["C001"]["status"] == "contested" and cs["C004"]["status"] == "contested")
        f2 = montar_fila(d)
        ok.append(f2["rodada"] == 2 and "C004" in [x["id"] for x in json.loads((d / "raw" / "fila-r2.json").read_text(encoding="utf-8"))])
        ok.append("C001" not in [x["id"] for x in json.loads((d / "raw" / "fila-r2.json").read_text(encoding="utf-8"))] or cs["C001"].get("auditado_texto") != cs["C001"]["text"])
    print("selftest importar:", "OK" if all(ok) else f"FALHOU {ok}")
    return 0 if all(ok) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for nome in ("achados", "fila", "vereditos", "promover"):
        sub.add_parser(nome).add_argument("--estudo", required=True)
    sub.choices["achados"].add_argument("--arquivos", nargs="*")
    sub.choices["fila"].add_argument("--todas", action="store_true")
    sub.choices["fila"].add_argument("--amostra", type=float)
    sub.choices["fila"].add_argument("--lote", type=int, default=8)
    sub.choices["vereditos"].add_argument("--rodada", type=int)
    sub.choices["vereditos"].add_argument("--arquivos", nargs="*")
    sub.choices["promover"].add_argument("--fontes", required=True)
    sub.choices["promover"].add_argument("--tier", required=True, choices=kb.TIERS)
    sub.choices["promover"].add_argument("--porque", required=True)
    a = p.parse_args()
    d = kb.study_dir(a.estudo)
    with kb.trava(kb.ROOT or d, ".trava-kb"):
        if a.cmd == "achados":
            r = importar_achados(d, a.arquivos or sorted(glob.glob(str(d / "raw" / "agente-*.json"))))
        elif a.cmd == "fila":
            r = montar_fila(d, a.todas, a.amostra, a.lote)
        elif a.cmd == "vereditos":
            r = aplicar_vereditos(d, a.rodada, a.arquivos)
        else:
            r = promover(d, [x.strip() for x in a.fontes.split(",") if x.strip()], a.tier, a.porque)
    print(json.dumps(r, ensure_ascii=False))


if __name__ == "__main__":
    main()
