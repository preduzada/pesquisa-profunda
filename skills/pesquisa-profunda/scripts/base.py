#!/usr/bin/env python
"""Base de pesquisa do projeto: estudos, fontes, afirmações, índice e lint. Só biblioteca padrão.

Raiz: --raiz (antes ou depois do subcomando), ou env PESQUISA_BASE, ou <projeto>/base-pesquisa

  base.py init [--projeto P]                       cria a raiz vazia a partir de conhecimento/ da skill (não sobrescreve)
  base.py novo "tema" [--modo padrao]              cria estudos/<slug>-<data>/ e imprime o slug
  base.py fonte SLUG --url U --titulo T --tier T1..T5 --tipo oficial [--data D] [--origem O] [--via V] [--interesse]
  base.py afirmacao SLUG --texto TXT --fontes S001,S002 --grau A..E --status supported [--tags a,b] [--central]
                 [--trecho "trecho literal" | --trecho "S002|trecho literal"]...
  base.py auditar SLUG C001 [--status S] [--grau G] [--nota N] [--fontes S004] [--trecho "S004|trecho"]
  base.py verificar SLUG [--afirmacao C001] [--offline] [--refresh] [--timeout 30]
                                                   baixa a página de cada afirmação com trecho (guarda em estudos/<slug>/raw/cache/), confere se o
                                                   trecho aparece (casamento aproximado) e se os números e datas da afirmação estão no trecho;
                                                   grava verificado_codigo true/false. Sem rede: usa só o cache e avisa
  base.py lint SLUG                                erros bloqueiam; avisos não
  base.py fechar SLUG                              marca o estudo como concluído e refaz o índice
  base.py indice
  base.py log "mensagem"

SLUG aceita prefixo único. --origem = quem originou a informação (empresa, autor, órgão), não o site que repete.
"""
import argparse, hashlib, html, json, os, re, shutil, socket, subprocess, sys, tempfile, time, unicodedata
import urllib.error, urllib.request
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import (anexar_jsonl, fold, frontmatter, gravar_atomico, gravar_jsonl, ler_jsonl, ler_texto, numeros, trava,
                    url_http_publica, utf8_console)

utf8_console()
SKILL = Path(__file__).resolve().parent.parent
TIPOS = ("oficial", "academica", "imprensa", "comunidade", "social", "video", "codigo", "arquivo", "outro")
STATUS = ("verified", "supported", "single-source", "contested", "refuted", "unverified")
GRAUS = ("A", "B", "C", "D", "E")
TIERS = ("T1", "T2", "T3", "T4", "T5")
RASTREIO = re.compile(r"^(utm_.*|fbclid|gclid|mc_cid|mc_eid|igshid|ref_src)$", re.I)
HOJE = date.today().isoformat()
UA = "pesquisa-profunda/1.0 (research skill; verificacao de citacoes)"
MATCH_MIN = 0.90  # fração das palavras do trecho que precisa aparecer na página


def raiz(a):
    return Path(a.raiz or os.environ.get("PESQUISA_BASE") or (Path(getattr(a, "projeto", None) or os.getcwd()) / "base-pesquisa"))


def exige_base(R):
    if not (R / "INDEX.md").exists() and not (R / "dados").exists():
        sys.exit(f"Base não encontrada em {R}. Rode: python <skill>/scripts/base.py init")
    return R


def slugify(t):
    s = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60].strip("-")
    return s or "tema-" + hashlib.sha1(t.encode("utf-8")).hexdigest()[:6]


def limpa_url(u):
    """URL sem rastreadores (utm_*, fbclid...). Sem esquema vira https://."""
    u = u.strip()
    if u and "://" not in u and not u.startswith(("mailto:", "//")):
        u = "https://" + u
    try:
        p = urlsplit(u)
    except ValueError:
        return u
    pares = parse_qsl(p.query, keep_blank_values=True)
    limpos = [(k, v) for k, v in pares if not RASTREIO.match(k)]
    if len(limpos) == len(pares):
        return u
    return urlunsplit((p.scheme, p.netloc, p.path, urlencode(limpos), p.fragment))


def url_chave(u):
    """Chave canônica para achar duplicata: sem www., sem caixa no host, sem barra final, sem fragmento, sem rastreadores."""
    try:
        p = urlsplit(limpa_url(u))
    except ValueError:
        return u.strip().lower()
    host = (p.hostname or "").lower().removeprefix("www.")
    porta = f":{p.port}" if p.port and p.port not in (80, 443) else ""
    return f"{host}{porta}{p.path.rstrip('/')}" + (f"?{p.query}" if p.query else "")


def achar(R, slug):
    ests = [d.name for d in (R / "estudos").glob("*") if d.is_dir()]
    cand = [e for e in ests if e == slug] or [e for e in ests if e.startswith(slug)]
    if len(cand) != 1:
        sys.exit(f"estudo '{slug}' não encontrado ou ambíguo: {cand[:5]}")
    return cand[0]


def proximo(regs, slug, letra):
    ns = []
    for r in regs:
        sufixo = str(r.get("id", "")).split(":")[-1]
        if r.get("estudo") == slug and sufixo[:1] == letra and sufixo[1:].isdigit():
            ns.append(int(sufixo[1:]))
    return f"{slug}:{letra}{(max(ns) + 1 if ns else 1):03d}"


def log(R, tipo, msg):
    R.mkdir(parents=True, exist_ok=True)
    with open(R / "log.md", "a", encoding="utf-8") as f:
        f.write(f"\n## [{HOJE}] {tipo} | {msg}\n")


def cmd_init(a):
    R = raiz(a)
    src = SKILL / "conhecimento"
    novos = 0
    with trava(R):
        for f in src.rglob("*"):
            if f.is_dir():
                continue
            dst = R / f.relative_to(src)
            dst.parent.mkdir(parents=True, exist_ok=True)
            if f.suffix == ".jsonl" and dst.exists():
                ids = {r.get("id") for r in ler_jsonl(dst)}
                for r in ler_jsonl(f):
                    if r.get("id") not in ids:
                        anexar_jsonl(dst, r)
                        novos += 1
            elif not dst.exists():
                shutil.copy2(f, dst)
                novos += 1
        (R / "estudos").mkdir(exist_ok=True)
        if not (R / "log.md").exists():
            (R / "log.md").write_text("# Log\n", encoding="utf-8")
        log(R, "init", f"base criada ou atualizada ({novos} arquivos novos)")
    cmd_indice(a)
    print(f"Base em {R}")


def cmd_novo(a):
    R = exige_base(raiz(a))
    slug = f"{slugify(a.tema)}-{HOJE.replace('-', '')}"
    d = R / "estudos" / slug
    with trava(R):
        if (d / "manifest.json").exists():
            tema_antigo = json.loads(ler_texto(d / "manifest.json")).get("tema")
            if tema_antigo != a.tema:
                slug = f"{slug}-{hashlib.sha1(a.tema.encode('utf-8')).hexdigest()[:4]}"
                d = R / "estudos" / slug
        (d / "raw").mkdir(parents=True, exist_ok=True)
        man = {"tema": a.tema, "modo": a.modo, "as_of": HOJE, "status": "em-andamento", "conectores": [], "agentes": [], "suposicoes": []}
        if not (d / "manifest.json").exists():
            gravar_atomico(d / "manifest.json", json.dumps(man, ensure_ascii=False, indent=2))
        for n in ("brief.md", "plan.md", "report.md", "gaps.md"):
            if not (d / n).exists():
                (d / n).write_text(f"# {n[:-3].capitalize()} — {a.tema}\n", encoding="utf-8")
        log(R, "novo", f"{slug} ({a.modo})")
    print(slug)


def cmd_fonte(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    p = R / "dados" / "fontes.jsonl"
    url = limpa_url(a.url)
    with trava(R):
        regs = ler_jsonl(p)
        chave = url_chave(url)
        dup = [r for r in regs if r.get("estudo") == slug and url_chave(r.get("url", "")) == chave]
        if dup:
            print(dup[0]["id"].split(":")[-1], "(já existia)")
            return
        dominio = (urlsplit(url).hostname or "").lower().removeprefix("www.")
        reg = {"id": proximo(regs, slug, "S"), "estudo": slug, "titulo": a.titulo, "url": url, "data": a.data, "tier": a.tier,
               "tipo": a.tipo, "origem": a.origem or dominio, "origem_explicita": bool(a.origem), "interesse": a.interesse, "via": a.via, "acesso": HOJE}
        anexar_jsonl(p, reg)
    if not a.origem and a.tier != "T1":
        print("aviso: sem --origem a origem vira o domínio; para contar como origem independente em A/B, informe --origem", file=sys.stderr)
    print(reg["id"].split(":")[-1])


def parse_trechos(lista, curtos):
    """--trecho 'S002|texto' liga o trecho à fonte S002; sem prefixo vale para a primeira fonte da afirmação."""
    out = []
    for q in lista or []:
        m = re.match(r"^(S\d+)\|(.+)$", q, re.S)
        sid, txt = (m.group(1), m.group(2)) if m else (curtos[0] if curtos else "", q)
        if sid not in curtos:
            sys.exit(f"trecho ligado à fonte {sid!r}, que não está nas fontes da afirmação {curtos}")
        if txt.strip():
            out.append({"fonte": sid, "texto": txt.strip()})
    return out


def cmd_afirmacao(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    ids = [f"{slug}:{s.strip()}" for s in a.fontes.split(",") if s.strip()]
    man = R / "estudos" / slug / "manifest.json"
    tema = json.loads(ler_texto(man)).get("tema", slug) if man.exists() else slug
    p = R / "dados" / "afirmacoes.jsonl"
    with trava(R):
        fontes = {r["id"]: r for r in ler_jsonl(R / "dados" / "fontes.jsonl") if r.get("estudo") == slug and "id" in r}
        falta = [i for i in ids if i not in fontes]
        if not ids or falta:
            sys.exit(f"afirmação sem fonte válida não entra. Faltam: {falta or 'nenhuma fonte informada'}")
        regs = ler_jsonl(p)
        reg = {"id": proximo(regs, slug, "C"), "estudo": slug, "tema": tema, "texto": a.texto, "grau": a.grau, "status": a.status,
               "tags": [t.strip() for t in (a.tags or "").split(",") if t.strip()], "as_of": HOJE,
               "central": bool(a.central), "trechos": parse_trechos(a.trecho, [i.split(":")[-1] for i in ids]),
               "fontes": [{"id": i, "titulo": fontes[i].get("titulo"), "url": fontes[i].get("url"), "data": fontes[i].get("data")} for i in ids],
               "auditoria": []}
        anexar_jsonl(p, reg)
    print(reg["id"].split(":")[-1])


def cmd_auditar(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    p = R / "dados" / "afirmacoes.jsonl"
    alvo = f"{slug}:{a.cid}"
    with trava(R):
        regs = ler_jsonl(p)
        fontes = {r["id"]: r for r in ler_jsonl(R / "dados" / "fontes.jsonl") if "id" in r}
        for r in regs:
            if r.get("id") != alvo:
                continue
            de = r.get("status")
            if a.status:
                r["status"] = a.status
            if a.grau:
                r["grau"] = a.grau
            for s in (a.fontes or "").split(","):
                fid = f"{slug}:{s.strip()}"
                if s.strip() and fid in fontes and fid not in [f["id"] for f in r.get("fontes", [])]:
                    f = fontes[fid]
                    r.setdefault("fontes", []).append({"id": fid, "titulo": f.get("titulo"), "url": f.get("url"), "data": f.get("data")})
            if a.trecho:
                r["trechos"] = r.get("trechos", []) + parse_trechos(a.trecho, [f["id"].split(":")[-1] for f in r.get("fontes", [])])
                r.pop("verificado_codigo", None)  # trecho novo: a conferência anterior não vale mais
            r.setdefault("auditoria", []).append({"data": HOJE, "de": de, "para": r["status"], "grau": r.get("grau"), "nota": a.nota or ""})
            gravar_jsonl(p, regs)
            print(f"{a.cid}: {de} -> {r['status']} · grau {r.get('grau')}")
            return
    sys.exit(f"{alvo} não encontrado")


# --- verificar: conferência por código ------------------------------------------------------------------------
def html_para_texto(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg|template|head)\b.*?</\1>", " ", h)
    h = re.sub(r"(?i)<(br|/p|/div|/li|/h\d|/tr)\b[^>]*>", "\n", h)
    h = re.sub(r"(?s)<!--.*?-->", " ", h)
    return re.sub(r"[ \t\r\f\v]+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h)))


def norm_palavras(t):
    """Texto -> lista de palavras minúsculas, sem acento nem pontuação (aspas e travessões 'bonitos' viram espaço)."""
    t = unicodedata.normalize("NFKC", t).replace("’", "'")
    return re.sub(r"[^0-9a-z]+", " ", fold(t)).split()


def achar_trecho(trecho, pagina):
    """Retorna (score 0..1, exato). Exato = sequência igual (normalizada). Senão procura a melhor janela por âncoras de 3 palavras."""
    qw = norm_palavras(trecho)
    if not qw or not pagina:
        return 0.0, False
    if " " + " ".join(qw) + " " in " " + " ".join(pagina) + " ":
        return 1.0, True
    if len(qw) < 3:
        return 0.0, False
    ancoras = {}
    for i in range(len(qw) - 2):
        ancoras.setdefault(tuple(qw[i:i + 3]), i)
    cands = {}
    for pos in range(len(pagina) - 2):
        i = ancoras.get(tuple(pagina[pos:pos + 3]))
        if i is not None:
            cands[(pos - i) // 4] = pos - i  # agrupa candidatos vizinhos
    melhor = 0.0
    for ini in list(cands.values())[:60]:
        janela = pagina[max(0, ini - 3): ini + len(qw) + 3]
        blocos = SequenceMatcher(None, qw, janela, autojunk=False).get_matching_blocks()
        melhor = max(melhor, sum(b.size for b in blocos) / len(qw))
    return round(melhor, 3), False


def tem_rede():
    try:
        socket.create_connection(("1.1.1.1", 443), timeout=3).close()
        return True
    except OSError:
        return False


def baixar(url, timeout=30, max_bytes=6_000_000):
    """Retorna (content_type, bytes). Só http(s) público; um 429 espera e tenta mais uma vez."""
    url_http_publica(url)
    for tentativa in (0, 1):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/pdf,text/plain,*/*;q=0.5"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.headers.get("Content-Type", ""), r.read(max_bytes)
        except urllib.error.HTTPError as e:
            if e.code == 429 and tentativa == 0:
                time.sleep(min(float(e.headers.get("Retry-After", 5) or 5), 15))
                continue
            raise


def arq_cache(d, url):
    return d / "raw" / "cache" / f"{hashlib.sha1(url_chave(url).encode('utf-8')).hexdigest()[:16]}.txt"


def texto_da_pagina(d, url, offline=False, refresh=False, timeout=30):
    """Retorna (texto, via, erro). Guarda o texto baixado em raw/cache/ (cabeçalho '# URL' + corpo)."""
    c = arq_cache(d, url)
    if c.exists() and not refresh:
        return re.sub(r"\A(# (URL|baixado):[^\n]*\n)+\n?", "", c.read_text(encoding="utf-8", errors="replace")), "cache", None
    if offline:
        return None, None, "sem rede e sem cache desta página"
    try:
        ct, raw = baixar(url, timeout)
    except (urllib.error.URLError, OSError, ValueError) as e:
        return None, None, f"{type(e).__name__}: {str(e)[:80]}"
    if "pdf" in ct.lower() or url.lower().split("?")[0].endswith(".pdf") or raw[:5] == b"%PDF-":
        exe = shutil.which("pdftotext")
        if not exe:
            return None, None, "PDF sem extrator (instale o pdftotext/poppler)"
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / "a.pdf").write_bytes(raw)
            subprocess.run([exe, "-q", str(Path(t) / "a.pdf"), str(Path(t) / "a.txt")], timeout=60)
            texto = (Path(t) / "a.txt").read_text(encoding="utf-8", errors="replace") if (Path(t) / "a.txt").exists() else ""
    else:
        m = re.search(r"charset=([\w-]+)", ct) or re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", raw[:4000], re.I)
        enc = (m.group(1).decode() if isinstance(m.group(1), bytes) else m.group(1)) if m else "utf-8"
        try:
            raw.decode(enc)
        except (LookupError, UnicodeDecodeError):
            enc = "utf-8"
        texto = html_para_texto(raw.decode(enc, "replace"))
    gravar_atomico(c, f"# URL: {url}\n# baixado: {HOJE}\n\n{texto}")
    return texto, "rede", None


def trechos_da_afirmacao(r, fontes_url):
    """Lista (fonte, url, trecho) de uma afirmação: o campo trechos, ou campos soltos trecho/quote (agentes que gravaram direto)."""
    out = []
    for q in r.get("trechos") or []:
        url = q.get("url") or fontes_url.get(q.get("fonte"))
        if q.get("texto") and url:
            out.append((q.get("fonte", ""), url, q["texto"]))
    solto = r.get("trecho") or r.get("quote")
    if solto and not out:
        fs = r.get("fontes") or []
        url = r.get("url") or (fs[0].get("url") if fs else None)
        if url:
            out.append((fs[0]["id"].split(":")[-1] if fs else "", url, solto))
    return out


def cmd_verificar(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    d = R / "estudos" / slug
    afs = [r for r in ler_jsonl(R / "dados" / "afirmacoes.jsonl") if r.get("estudo") == slug and (not a.afirmacao or r.get("id", "").endswith(":" + a.afirmacao))]
    pend = []
    for r in afs:
        fontes_url = {f["id"].split(":")[-1]: f.get("url") for f in r.get("fontes", [])}
        tr = trechos_da_afirmacao(r, fontes_url)
        if tr:
            pend.append((r, tr))
    sem = len(afs) - len(pend)
    if not pend:
        print(f"nenhuma afirmação com url+trecho para conferir ({len(afs)} afirmações; use afirmacao --trecho)")
        return 0
    online = (not a.offline) and tem_rede()
    if not online:
        print("aviso: sem rede (ou --offline): conferindo só páginas já guardadas em raw/cache/; as outras ficam como estão.", file=sys.stderr)
    paginas, resumo, novos = {}, {"ok": 0, "falhou": 0, "pulou": 0}, {}
    for r, tr in pend:
        itens = []
        for sid, url, trecho in tr:
            if url not in paginas:
                txt, via, erro = texto_da_pagina(d, url, offline=not online, refresh=a.refresh, timeout=a.timeout)
                paginas[url] = (norm_palavras(txt) if txt is not None else None, via, erro)
                if via == "rede":
                    time.sleep(0.4)  # educação com o servidor
            pw, via, erro = paginas[url]
            if pw is None:
                itens.append({"fonte": sid, "url": url, "achou": None, "erro": erro})
                continue
            score, exato = achar_trecho(trecho, pw)
            ausentes = sorted(numeros(r.get("texto", "")) - numeros(trecho))
            itens.append({"fonte": sid, "url": url, "achou": score >= MATCH_MIN, "score": score, "exato": exato, "via": via, "numeros_ausentes": ausentes})
        conferidos = [i for i in itens if i["achou"] is not None]
        cid = r["id"].split(":")[-1]
        if not conferidos:
            resumo["pulou"] += 1
            print(f"{cid}: PULOU ({itens[0].get('erro')})")
            continue
        verdade = all(i["achou"] and not i["numeros_ausentes"] for i in conferidos)
        novos[r["id"]] = {"verificado_codigo": verdade, "verificacao_codigo": {"data": HOJE, "itens": itens}}
        resumo["ok" if verdade else "falhou"] += 1
        det = "; ".join(f"{i['fonte']} {'achou' if i['achou'] else 'NÃO achou'} ({i['score']:.2f})"
                        + (f", números ausentes no trecho: {i['numeros_ausentes']}" if i["numeros_ausentes"] else "") for i in conferidos)
        print(f"{cid}: {'OK' if verdade else 'FALHOU'} — {det}")
    if novos:
        with trava(R):
            atuais = ler_jsonl(R / "dados" / "afirmacoes.jsonl")
            for r in atuais:  # só os campos novos: não desfaz mudanças feitas em paralelo por outro comando
                if r.get("id") in novos:
                    r.update(novos[r["id"]])
            gravar_jsonl(R / "dados" / "afirmacoes.jsonl", atuais)
    print(f"verificar: {resumo['ok']} ok, {resumo['falhou']} falharam, {resumo['pulou']} puladas (sem rede ou sem página); {sem} sem trecho")
    print("Falha = rechecar (página mudou, sumiu, veio truncada ou exige login), não prova de que a fonte não diz isso.")
    return 1 if resumo["falhou"] else 0


def cmd_lint(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    fontes = {r["id"]: r for r in ler_jsonl(R / "dados" / "fontes.jsonl") if r.get("estudo") == slug and "id" in r}
    afs = [r for r in ler_jsonl(R / "dados" / "afirmacoes.jsonl") if r.get("estudo") == slug]
    erros, avisos, usadas = [], [], set()
    for r in afs:
        rid, grau, st = r.get("id"), r.get("grau"), r.get("status")
        ids = [f.get("id") for f in r.get("fontes", [])]
        usadas |= set(ids)
        if not ids:
            erros.append(f"{rid}: sem fonte")
        if any(i not in fontes for i in ids):
            erros.append(f"{rid}: cita fonte inexistente")
        fs = [fontes[i] for i in ids if i in fontes]
        norm = lambda s: " ".join(str(s).lower().split())
        explicitas = {norm(f.get("origem")) for f in fs if f.get("origem") and (f.get("origem_explicita") or f.get("tier") == "T1")}
        t1_livre = any(f.get("tier") == "T1" and not f.get("interesse") for f in fs)
        t1 = any(f.get("tier") == "T1" for f in fs)
        t12 = any(f.get("tier") in ("T1", "T2") for f in fs)
        auditada = any(x.get("para") == "verified" for x in r.get("auditoria", []))
        if grau not in GRAUS:
            erros.append(f"{rid}: grau inválido ({grau})")
        if st not in STATUS:
            erros.append(f"{rid}: status inválido ({st})")
        if st in ("refuted", "contested") and grau in ("A", "B"):
            erros.append(f"{rid}: status {st} com grau {grau} -> rebaixe o grau")
        if st == "verified" and len(explicitas) < 2 and not t1:
            erros.append(f"{rid}: verified com 1 origem e sem T1 -> rebaixe para supported ou single-source")
        if grau == "A" and not ((len(explicitas) >= 3 and t12) or (t1_livre and auditada)):
            erros.append(f"{rid}: grau A exige 3 origens independentes (com --origem, ao menos 1 T1/T2) ou T1 sem --interesse confirmada pelo auditor")
        if grau == "B" and len(explicitas) < 2 and not t1:
            erros.append(f"{rid}: grau B exige 2 origens independentes (com --origem) ou 1 T1")
        if r.get("verificado_codigo") is False:
            msg = f"{rid}: verificado_codigo=false (trecho ou número não confere na página; veja `base.py verificar`)"
            if r.get("central") and st in ("verified", "supported"):
                erros.append(msg + ": afirmação central não pode ficar " + st + " sem recheca")
            else:
                avisos.append(msg)
        if r.get("central") and not r.get("trechos") and not r.get("trecho"):
            avisos.append(f"{rid}: afirmação central sem trecho literal (use --trecho; sem ele o código não confere)")
    for i, f in fontes.items():
        if not f.get("data"):
            avisos.append(f"{i}: fonte sem data")
        if not f.get("origem"):
            avisos.append(f"{i}: fonte sem origem")
        if i not in usadas:
            avisos.append(f"{i}: fonte não usada por nenhuma afirmação (ok se só serviu de contexto)")
    ficha = R / "fichas" / f"{slug}.md"
    print("\n".join(erros) if erros else "OK")
    for x in avisos:
        print("aviso:", x)
    print(f"{len(afs)} afirmações, {len(fontes)} fontes; ficha {'existe' if ficha.exists() else 'FALTA'}")
    return 1 if erros else 0


def cmd_fechar(a):
    R = exige_base(raiz(a))
    slug = achar(R, a.slug)
    m = R / "estudos" / slug / "manifest.json"
    d = json.loads(ler_texto(m)) if m.exists() else {}
    d.update({"status": "concluido", "concluido_em": HOJE})
    gravar_atomico(m, json.dumps(d, ensure_ascii=False, indent=2))
    log(R, "fechar", slug)
    cmd_indice(a)


def cmd_indice(a):
    R = exige_base(raiz(a))
    afs = ler_jsonl(R / "dados" / "afirmacoes.jsonl")
    cont = {}
    for r in afs:
        cont[r.get("estudo")] = cont.get(r.get("estudo"), 0) + 1
    linhas = ["# Índice da base de pesquisa", f"_atualizado {HOJE}_", "",
              "Leia `LEIA-ME.md` para as regras. Busque com `python <skill>/scripts/consulta.py --texto \"...\"`.", "",
              "## Fichas (resumos em ASD-STE100)", "", "| Ficha | Tema | as_of | Grau | Tags |", "|---|---|---|---|---|"]
    fichas = sorted((R / "fichas").glob("*.md"))
    for f in fichas:
        fm, _ = frontmatter(ler_texto(f))
        linhas.append(f"| [{f.stem}](fichas/{f.name}) | {fm.get('tema', '')} | {fm.get('as_of', '')} | {fm.get('grau_geral', '')} | {fm.get('tags', '')} |")
    linhas += ["", "## Afirmações por estudo (`dados/afirmacoes.jsonl`)", ""]
    linhas += [f"- `{k}`: {v}" for k, v in sorted(cont.items(), key=lambda x: str(x[0]))] or ["- (nenhuma ainda)"]
    ests = sorted((R / "estudos").glob("*/manifest.json"))
    if ests:
        linhas += ["", "## Estudos", ""]
        for m in ests:
            try:
                d = json.loads(ler_texto(m))
            except ValueError:
                continue
            linhas.append(f"- [{d.get('tema')}](estudos/{m.parent.name}/report.md) — {d.get('status')}, {d.get('modo')}, as_of {d.get('as_of')}")
    gravar_atomico(R / "INDEX.md", "\n".join(linhas) + "\n")
    print(f"INDEX.md: {len(fichas)} fichas, {len(afs)} afirmações")


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    with tempfile.TemporaryDirectory() as t:
        R = Path(t) / "base"

        def run(*args):
            r = subprocess.run([sys.executable, str(Path(__file__).resolve()), "--raiz", str(R), *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
            return r.returncode, (r.stdout + r.stderr).strip()
        ok(run("init")[0] == 0 and (R / "INDEX.md").exists(), "init cria a base vazia")
        c, slug = run("novo", "Tema A")
        slug = slug.splitlines()[-1]
        (R / "estudos" / slug / "brief.md").write_text("# Brief\nimportante\n", encoding="utf-8")
        c2, slug2 = run("novo", "Tema A")
        ok(slug2.splitlines()[-1] == slug and "importante" in (R / "estudos" / slug / "brief.md").read_text(encoding="utf-8"), "novo repetido não sobrescreve o brief")
        slug3 = run("novo", "Tema A outro")[1].splitlines()[-1]
        ok(slug3 == slug or slug3.startswith(slug.rsplit("-", 1)[0]), "novo com tema parecido não apaga o estudo")
        c, o = run("fonte", slug, "--url", "https://www.Example.com/a/?utm_source=x&id=1#f", "--titulo", "Loja", "--tier", "T1", "--tipo", "oficial", "--origem", "Loja")
        c2, o2 = run("fonte", slug, "--url", "https://example.com/a?id=1", "--titulo", "Loja", "--tier", "T1", "--tipo", "oficial")
        ok("S001" in o and "já existia" in o2, "fonte duplicada (www, caixa, barra, utm, fragmento) é reconhecida")
        c, o = run("fonte", slug, "--url", "example.org/x", "--titulo", "Sem esquema", "--tier", "T3", "--tipo", "outro", "--origem", "Org", "--data", "2026-01-01")
        ok("S002" in o, "fonte sem esquema entra (https:// assumido)")
        d = R / "estudos" / slug
        pag = arq_cache(d, "https://example.com/a?id=1")
        gravar_atomico(pag, "# URL: x\n\nA loja vende o produto por R$ 1.299,90 desde 5 de dezembro de 2026. Frete grátis.")
        run("afirmacao", slug, "--texto", "O produto custa 1299,90 reais", "--fontes", "S001", "--grau", "B", "--status", "supported", "--central",
            "--trecho", "S001|vende o produto por R$ 1.299,90 desde 5 de dezembro")
        run("afirmacao", slug, "--texto", "O produto custa 1500 reais", "--fontes", "S001", "--grau", "B", "--status", "supported", "--central",
            "--trecho", "vende o produto por R$ 1.299,90")
        run("afirmacao", slug, "--texto", "A loja oferece cupom", "--fontes", "S001", "--grau", "B", "--status", "supported", "--trecho", "oferece cupom de desconto")
        c, o = run("verificar", slug, "--offline")
        ok("C001: OK" in o and "C002: FALHOU" in o and "C003: FALHOU" in o and c == 1, "verificar: trecho achado + número batendo = OK; número ausente ou trecho ausente = FALHOU")
        c, o = run("lint", slug)
        ok(c == 1 and "C002" in o and "central" in o, "lint: central com verificado_codigo=false e status supported é erro")
        run("auditar", slug, "C002", "--status", "unverified", "--grau", "D", "--nota", "número não confere")
        run("auditar", slug, "C003", "--status", "unverified", "--grau", "D")
        c, o = run("lint", slug)
        ok(c == 0, "lint passa depois de rebaixar as que falharam")
        ok(run("verificar", slug, "--offline", "--afirmacao", "C001")[0] == 0, "verificar uma afirmação só")
    print("selftest base:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    comum = argparse.ArgumentParser(add_help=False)
    comum.add_argument("--raiz", default=argparse.SUPPRESS)
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raiz")
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("init", parents=[comum]); p.add_argument("--projeto")
    p = sp.add_parser("novo", parents=[comum]); p.add_argument("tema"); p.add_argument("--modo", default="padrao")
    p = sp.add_parser("fonte", parents=[comum]); p.add_argument("slug")
    p.add_argument("--url", required=True); p.add_argument("--titulo", required=True)
    p.add_argument("--tier", required=True, choices=TIERS); p.add_argument("--tipo", required=True, choices=TIPOS)
    for o in ("--data", "--origem", "--via"):
        p.add_argument(o)
    p.add_argument("--interesse", action="store_true", help="a fonte tem interesse no que afirma (ex.: fornecedor sobre o próprio produto)")
    p = sp.add_parser("afirmacao", parents=[comum]); p.add_argument("slug")
    p.add_argument("--texto", required=True); p.add_argument("--fontes", required=True)
    p.add_argument("--grau", required=True, choices=GRAUS); p.add_argument("--status", required=True, choices=STATUS)
    p.add_argument("--tags"); p.add_argument("--central", action="store_true", help="afirmação que sustenta uma conclusão: exige trecho e auditoria")
    p.add_argument("--trecho", action="append", help="trecho literal da fonte; 'S002|texto' escolhe a fonte; pode repetir")
    p = sp.add_parser("auditar", parents=[comum]); p.add_argument("slug"); p.add_argument("cid")
    p.add_argument("--status", choices=STATUS); p.add_argument("--grau", choices=GRAUS)
    p.add_argument("--nota"); p.add_argument("--fontes"); p.add_argument("--trecho", action="append")
    p = sp.add_parser("verificar", parents=[comum]); p.add_argument("slug"); p.add_argument("--afirmacao")
    p.add_argument("--offline", action="store_true"); p.add_argument("--refresh", action="store_true"); p.add_argument("--timeout", type=int, default=30)
    p = sp.add_parser("lint", parents=[comum]); p.add_argument("slug")
    p = sp.add_parser("fechar", parents=[comum]); p.add_argument("slug")
    sp.add_parser("indice", parents=[comum])
    p = sp.add_parser("log", parents=[comum]); p.add_argument("msg")
    a = ap.parse_args()
    if a.cmd == "log":
        log(exige_base(raiz(a)), "nota", a.msg)
        print("ok")
        return 0
    return {"init": cmd_init, "novo": cmd_novo, "fonte": cmd_fonte, "afirmacao": cmd_afirmacao, "auditar": cmd_auditar,
            "verificar": cmd_verificar, "lint": cmd_lint, "fechar": cmd_fechar, "indice": cmd_indice}[a.cmd](a) or 0


if __name__ == "__main__":
    sys.exit(main())
