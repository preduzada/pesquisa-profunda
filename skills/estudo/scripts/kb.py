#!/usr/bin/env python3
"""Base de conhecimento de pesquisas: pastas, fontes, afirmações, lint, conferência por código e exportação para qualquer IA.

Raiz: env PESQUISA_KB_ROOT, "base" em ~/.claude/estudo.json ou ~/base-de-conhecimento. Só biblioteca padrão.

  kb.py init                                        cria a raiz (SCHEMA.md, index.md, log.md, wiki/)
  kb.py new "tema" [--mode padrao] [--as-of DATA]   cria studies/<slug>-<data>/ e imprime o caminho. Se a pasta já existe NÃO sobrescreve
                                                    nada: reaproveita (mesmo tema) ou cria <slug>-<hash> (tema diferente no mesmo dia)
  kb.py add-source ESTUDO --url U --title T --tier T1..T5 --type TIPO [--date D] [--origin ID] [--via CONECTOR] [--note N]
  kb.py add-claim  ESTUDO --text TXT --sources S001,S002 --status STATUS [--grade A..E] [--tags a,b] [--as-of D]
                   [--quote "trecho literal" | --quote "S002|trecho literal"]... [--central]
  kb.py set-claim  ESTUDO C001 [--status STATUS] [--grade G] [--note N] [--text "novo texto"] [--central] [--add-sources S004,S005] [--add-quote "S004|trecho"]   (auditoria)
  kb.py verify --estudo ESTUDO [--claim C001] [--offline] [--refresh] [--timeout 30]
                                                    baixa a página de cada claim com url+trecho (guarda em raw/cache/), confere se o trecho aparece
                                                    (casamento aproximado normalizado) e se números/datas do claim aparecem no trecho;
                                                    grava verificado_codigo true/false no claim. Sem rede: pula com aviso (usa só o cache)
  kb.py lint ESTUDO                                 confere citações, independência, datas, órfãos, grau A, verificado_codigo=false
  kb.py export [ESTUDO] --out kb.jsonl              uma linha por afirmação/fonte/trecho de página (RAG, embeddings, contexto)
  kb.py index                                       reconstrói index.md
  kb.py log "mensagem"                              acrescenta ao log.md
  kb.py --selftest                                  testes offline (usa uma raiz temporária)

ESTUDO = nome da pasta (ou prefixo único) dentro de studies/, ou o caminho da pasta do estudo.
TIPO: official academic journalism community social video code archive other
STATUS: verified supported single-source contested refuted unverified
"""
import argparse, hashlib, html, json, os, re, shutil, socket, subprocess, sys, tempfile, threading, time, unicodedata
import urllib.error, urllib.request
from datetime import date, datetime
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import fold, gravar_atomico, numeros, raiz_base, trava, url_http_publica, utf8_console  # noqa: E402

ROOT = raiz_base()
TIERS = ("T1", "T2", "T3", "T4", "T5")
TYPES = ("official", "academic", "journalism", "community", "social", "video", "code", "archive", "other")
STATUS = ("verified", "supported", "single-source", "contested", "refuted", "unverified")
UA = "estudo/1.0 (research skill; verificacao de citacoes)"
MATCH_MIN = 0.90  # fração das palavras do trecho que precisa aparecer na página

SCHEMA = """# SCHEMA — como esta base funciona (leia antes de usar)

Base de conhecimento de pesquisas, mantida por agentes. Padrão: raw imutável + wiki compilada + este schema (ideia do "LLM wiki").

## Camadas
- `studies/<slug>-<data>/` — uma pesquisa: `brief.md`, `plan.md`, `report.md`, `manifest.json`, `sources.jsonl`, `claims.jsonl`, `gaps.md`, `raw/` (cópias imutáveis; `raw/cache/` = páginas baixadas pelo `kb.py verify`).
- `wiki/` — páginas compiladas e vivas: `entities/`, `concepts/`, `sources/` (perfis de fonte e de canal), `topics/`. Frontmatter YAML obrigatório (type, aliases, tags, confidence, last_verified, sources).
- `index.md` — catálogo (leia primeiro). `log.md` — histórico append-only (`## [AAAA-MM-DD] tipo | título`).
- `kb.jsonl` (gerado por `kb.py export`) — formato plano para RAG/embeddings/contexto de outras IAs.

## Convenções
- Toda afirmação tem id (C###), status, grau (A–E) e fontes (S###). Sem fonte, não entra. Afirmação com trecho literal (`quotes`) pode ser conferida por `kb.py verify` (campo `verificado_codigo`).
- Fonte: tier T1 primária/oficial … T5 anônima/agregador; `origin` agrupa fontes que copiam a mesma origem (contam como UMA).
- Datas em ISO. `as_of` diz até quando a afirmação foi checada. Afirmação velha vira `unverified` até ser revalidada.
- Nunca editar `raw/`. Contradição não se apaga: marque `contested` e linke as duas.
- Pesquisa nova começa por `grep`/leitura do index: não refazer o que já está aqui.
"""


def exige_raiz():
    if ROOT is None:
        sys.exit("defina a variável PESQUISA_KB_ROOT com a pasta da base de conhecimento (fora do Windows não existe raiz padrão)")
    return ROOT


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60] or "pesquisa"


def canon(url):
    u = url.strip()
    if not re.match(r"^[a-z][a-z0-9+.-]*://", u, re.I):
        u = "https://" + u.lstrip("/")  # sem esquema, urlsplit jogaria o host dentro de 'path'
    p = urlsplit(u)
    host = p.netloc.lower().removeprefix("www.")
    path = p.path.rstrip("/")
    query = "&".join(x for x in p.query.split("&") if x and not x.lower().startswith(("utm_", "fbclid", "gclid", "ref=")))
    return urlunsplit(("https", host, path, query, ""))


def read_jsonl(p):
    """Lê JSONL. Linha quebrada é avisada, copiada para <arquivo>.ilegiveis e ignorada (a reescrita não apaga o que não entendeu)."""
    p = Path(p)
    if not p.exists():
        return []
    out = []
    for n, l in enumerate(p.read_text(encoding="utf-8-sig", errors="replace").splitlines(), 1):
        if not l.strip():
            continue
        try:
            r = json.loads(l)
        except ValueError:
            print(f"aviso: {p.name} linha {n} ilegível, ignorada (cópia em {p.name}.ilegiveis)", file=sys.stderr)
            ileg = p.with_name(p.name + ".ilegiveis")
            try:
                if not ileg.exists() or l not in ileg.read_text(encoding="utf-8", errors="replace").splitlines():
                    with open(ileg, "a", encoding="utf-8") as g:
                        g.write(l + "\n")
            except OSError:
                pass
            continue
        if isinstance(r, dict):
            out.append(r)
    return out


def write_jsonl(p, rows):
    gravar_atomico(p, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))


def proximo_id(rows, prefixo):
    n = [int(m.group(1)) for r in rows if (m := re.fullmatch(rf"{prefixo}(\d+)", str(r.get("id", ""))))]
    return f"{prefixo}{(max(n) if n else 0) + 1:03d}"


def study_dir(name):
    pth = Path(name)
    if pth.is_dir() and (pth / "claims.jsonl").exists():
        return pth
    base = exige_raiz() / "studies"
    if (base / name).is_dir():
        return base / name
    hits = [d for d in base.iterdir() if d.is_dir() and d.name.startswith(name)] if base.exists() else []
    if len(hits) != 1:
        sys.exit(f"estudo '{name}' não encontrado ou ambíguo ({[h.name for h in hits]})")
    return hits[0]


def log(msg, kind="nota"):
    exige_raiz().mkdir(parents=True, exist_ok=True)
    with (ROOT / "log.md").open("a", encoding="utf-8") as f:
        f.write(f"## [{date.today().isoformat()}] {kind} | {msg}\n")


def cmd_init(a):
    exige_raiz()
    for d in ("studies", "wiki/entities", "wiki/concepts", "wiki/sources", "wiki/topics", "inbox"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)
    if not (ROOT / "SCHEMA.md").exists():
        (ROOT / "SCHEMA.md").write_text(SCHEMA, encoding="utf-8")
    if not (ROOT / "log.md").exists():
        (ROOT / "log.md").write_text("# Log\n\n", encoding="utf-8")
        log("base criada", "init")
    cmd_index(a)
    print(ROOT)


def cmd_new(a):
    exige_raiz()
    if not (ROOT / "SCHEMA.md").exists():
        cmd_init(argparse.Namespace())
    slug = f"{slugify(a.topic)}-{date.today():%Y%m%d}"
    d = ROOT / "studies" / slug
    novo = True
    with trava(ROOT, ".trava-kb"):
        mf = d / "manifest.json"
        if mf.exists():
            try:
                antigo = json.loads(mf.read_text(encoding="utf-8-sig")).get("topic")
            except ValueError:
                antigo = None
            if antigo == a.topic:
                novo = False  # mesmo tema no mesmo dia: reaproveita, não sobrescreve brief/plan/report/gaps/manifest
            else:  # tema diferente com o mesmo slug: pasta própria
                slug = f"{slug}-{hashlib.sha1(a.topic.encode('utf-8')).hexdigest()[:4]}"
                d = ROOT / "studies" / slug
        (d / "raw").mkdir(parents=True, exist_ok=True)
        manifest = {"topic": a.topic, "mode": a.mode, "as_of": a.as_of or date.today().isoformat(), "created": datetime.now().isoformat(timespec="seconds"),
                    "status": "em-andamento", "connectors_used": [], "assumptions": [], "budget": {}}
        if not (d / "manifest.json").exists():
            gravar_atomico(d / "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
        for f, txt in (("brief.md", f"# Brief\n\nTema: {a.topic}\nAs of: {manifest['as_of']}\n\n## Pergunta de decisão\n\n## Público e uso\n\n## Suposições\n"),
                       ("plan.md", "# Plano\n\n## Árvore de perguntas\n\n## Lentes\n\n## Camadas e conectores\n\n## Critério de parada\n"),
                       ("report.md", "# Relatório\n"), ("gaps.md", "# Lacunas e onde procurar depois\n")):
            if not (d / f).exists():
                (d / f).write_text(txt, encoding="utf-8")
        for f in ("sources.jsonl", "claims.jsonl"):
            (d / f).touch()
        if novo:
            log(a.topic, "new-study")
    if not novo:
        print(f"aviso: o estudo já existia; nada foi sobrescrito ({d.name})", file=sys.stderr)
    print(d)


def cmd_add_source(a):
    d = study_dir(a.study)
    url = canon(a.url)
    origin = a.origin or urlsplit(url).netloc
    if not origin:
        sys.exit("não consegui descobrir a origem da URL; passe --origin")
    with trava(ROOT or d, ".trava-kb"):
        rows = read_jsonl(d / "sources.jsonl")
        for r in rows:
            if r["canonical_url"] == url:
                print(r["id"] + " (já existia)")
                return
        sid = proximo_id(rows, "S")
        rows.append({"id": sid, "canonical_url": url, "url": a.url, "title": a.title, "tier": a.tier, "type": a.type, "date": a.date or "",
                     "origin": origin, "found_via": a.via or "", "accessed": date.today().isoformat(), "note": a.note or ""})
        write_jsonl(d / "sources.jsonl", rows)
    print(sid)


def parse_quotes(lista, ids):
    """--quote 'S002|texto' liga o trecho à fonte S002; sem prefixo vale para a primeira fonte da afirmação."""
    out = []
    for q in lista or []:
        m = re.match(r"^(S\d+)\|(.+)$", q, re.S)
        sid, txt = (m.group(1), m.group(2)) if m else (ids[0] if ids else "", q)
        if sid not in ids:
            sys.exit(f"trecho ligado à fonte {sid!r}, que não está nas fontes da afirmação {ids}")
        out.append({"source": sid, "text": txt.strip()})
    return out


def cmd_add_claim(a):
    d = study_dir(a.study)
    ids = [x.strip() for x in a.sources.split(",") if x.strip()]
    with trava(ROOT or d, ".trava-kb"):
        rows = read_jsonl(d / "claims.jsonl")
        srcs = {s["id"] for s in read_jsonl(d / "sources.jsonl")}
        bad = [i for i in ids if i not in srcs]
        if bad:
            sys.exit(f"fontes inexistentes: {bad}")
        cid = proximo_id(rows, "C")
        rows.append({"id": cid, "text": a.text, "sources": ids, "status": a.status, "grade": a.grade, "tags": [t for t in (a.tags or "").split(",") if t],
                     "as_of": a.as_of or date.today().isoformat(), "quotes": parse_quotes(a.quote, ids), "central": bool(a.central), "audit": []})
        write_jsonl(d / "claims.jsonl", rows)
    print(cid)


def cmd_set_claim(a):
    d = study_dir(a.study)
    extra = [x.strip() for x in (a.add_sources or "").split(",") if x.strip()]
    with trava(ROOT or d, ".trava-kb"):
        rows = read_jsonl(d / "claims.jsonl")
        srcs = {s["id"] for s in read_jsonl(d / "sources.jsonl")}
        bad = [i for i in extra if i not in srcs]
        if bad:
            sys.exit(f"fontes inexistentes: {bad}")
        if (a.note or "").strip().lower().startswith("auditoria cega"):
            sys.exit("nota 'auditoria cega' só o importar.py vereditos grava")
        for r in rows:
            if r["id"] == a.claim:
                r["sources"] = r["sources"] + [i for i in extra if i not in r["sources"]]
                if getattr(a, "text", None) and a.text.strip() != r["text"]:
                    r.setdefault("textos_antigos", []).append(r["text"])
                    r["text"] = a.text.strip()
                    r.pop("verificado_codigo", None)  # texto novo: confira de novo
                if a.add_quote:
                    r["quotes"] = r.get("quotes", []) + parse_quotes(a.add_quote, r["sources"])
                    r.pop("verificado_codigo", None)  # trecho novo: a conferência anterior não vale mais
                r.setdefault("audit", []).append({"date": date.today().isoformat(), "from": r["status"], "to": a.status or r["status"], "note": a.note or ""})
                r["status"] = a.status or r["status"]
                r["grade"] = a.grade or r["grade"]
                if getattr(a, "central", False):
                    r["central"] = True
                write_jsonl(d / "claims.jsonl", rows)
                print(f"{a.claim} -> {r['status']} {r['grade']}")
                return
    sys.exit("afirmação não encontrada")


def cmd_lint(a):
    d = study_dir(a.study)
    srcs = {s["id"]: s for s in read_jsonl(d / "sources.jsonl")}
    claims = read_jsonl(d / "claims.jsonl")
    problems, used = [], set()
    for c in claims:
        used.update(c["sources"])
        cs = [srcs[i] for i in c["sources"] if i in srcs]
        origins = {s["origin"] for s in cs}
        if not cs:
            problems.append(f"{c['id']}: sem fonte")
        if c["status"] == "verified" and len(origins) < 2 and not any(s["tier"] == "T1" for s in cs):
            problems.append(f"{c['id']}: 'verified' com {len(origins)} origem(ns) independente(s) e sem T1")
        if c["status"] == "single-source" and len(origins) > 1:
            problems.append(f"{c['id']}: marcada single-source mas tem {len(origins)} origens (promover?)")
        if c["status"] in ("verified", "supported") and cs and all(s["tier"] in ("T4", "T5") for s in cs):
            problems.append(f"{c['id']}: só fontes T4/T5 sustentam afirmação '{c['status']}'")
        if c.get("grade") == "A" and cs and not (any(s["tier"] == "T1" for s in cs) or len(origins) >= 3):
            problems.append(f"{c['id']}: grau A exige fonte primária (T1) ou 3+ origens independentes")
        cego_ok = any(x.get("via") == "importar" and x.get("veredito") in ("confirmada", "corrigida") for x in c.get("audit", []))
        if c.get("verificado_codigo") is False and c["status"] != "refuted" and not cego_ok and (c.get("central") or c["status"] in ("verified", "supported")):
            problems.append(f"{c['id']}: verificado_codigo=false (trecho ou número não confere na página; veja `kb.py verify`)")
    for s in srcs.values():
        if not s["date"] and "sem data:" not in (s.get("note") or "").lower():
            problems.append(f"{s['id']}: fonte sem data (ou nota 'sem data: <motivo>')")
        if s["id"] not in used:
            problems.append(f"{s['id']}: fonte órfã (nenhuma afirmação usa)")
    print(f"{len(claims)} afirmações, {len(srcs)} fontes, {len({s['origin'] for s in srcs.values()})} origens")
    print("\n".join(problems) if problems else "lint limpo")
    return 1 if problems else 0


# --- verify: conferência por código -------------------------------------------------------------------------
def html_para_texto(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg|template|head)\b.*?</\1>", " ", h)
    h = re.sub(r"(?i)<(br|/p|/div|/li|/h\d|/tr)\b[^>]*>", "\n", h)
    h = re.sub(r"(?s)<!--.*?-->", " ", h)
    return re.sub(r"[ \t\r\f\v]+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h)))


def norm_palavras(t):
    """Texto -> lista de palavras minúsculas, sem acento nem pontuação (aspas e travessões 'bonitos' viram espaço)."""
    t = unicodedata.normalize("NFKC", t).replace("’", "'")
    return re.sub(r"[^0-9a-z]+", " ", fold(t)).split()


def achar_trecho(quote, pagina_palavras):
    """Retorna (score 0..1, exato). Exato = sequência igual (normalizada). Senão procura a melhor janela por âncoras de 3 palavras."""
    qw = norm_palavras(quote)
    if not qw or not pagina_palavras:
        return 0.0, False
    pj, qj = " " + " ".join(pagina_palavras) + " ", " " + " ".join(qw) + " "
    if qj in pj:
        return 1.0, True
    if len(qw) < 3:
        return 0.0, False
    ancoras = {}
    for i in range(len(qw) - 2):
        ancoras.setdefault(tuple(qw[i:i + 3]), i)
    cands = {}
    for pos in range(len(pagina_palavras) - 2):
        i = ancoras.get(tuple(pagina_palavras[pos:pos + 3]))
        if i is not None:
            cands[(pos - i) // 4] = pos - i  # agrupa candidatos vizinhos
    melhor = 0.0
    for ini in list(cands.values())[:60]:
        janela = pagina_palavras[max(0, ini - 3): ini + len(qw) + 3]
        blocos = SequenceMatcher(None, qw, janela, autojunk=False).get_matching_blocks()
        melhor = max(melhor, sum(b.size for b in blocos) / len(qw))
    return round(melhor, 3), False


def tem_rede():
    try:
        socket.create_connection(("1.1.1.1", 443), timeout=3).close()
        return True
    except OSError:
        return False


def baixar(url, timeout=30, max_bytes=40_000_000):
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
    return d / "raw" / "cache" / f"{hashlib.sha1(canon(url).encode('utf-8')).hexdigest()[:16]}.txt"


def texto_da_pagina(d, url, offline=False, refresh=False, timeout=30):
    """Retorna (texto, via, erro). Guarda o texto baixado em raw/cache/ (cabeçalho '# URL' + corpo)."""
    c = arq_cache(d, url)
    if c.exists() and not refresh:
        t = c.read_text(encoding="utf-8", errors="replace")
        return re.sub(r"\A(# (URL|baixado):[^\n]*\n)+\n?", "", t), "cache", None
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
        m = re.search(rb"charset=([\w-]+)", ct.encode() if isinstance(ct, str) else ct) or re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", raw[:4000], re.I)
        try:
            enc = m.group(1).decode() if m else "utf-8"
            raw.decode(enc)
        except (LookupError, UnicodeDecodeError):
            enc = "utf-8"
        texto = html_para_texto(raw.decode(enc, "replace"))
    gravar_atomico(c, f"# URL: {url}\n# baixado: {date.today().isoformat()}\n\n{texto}")
    return texto, "rede", None


def claim_quotes(c, srcs):
    """Trechos de uma afirmação: lista quotes [{source,text}], ou os campos soltos quote/trecho (+ url) de agentes que gravaram direto."""
    out = []
    for q in c.get("quotes") or []:
        s = srcs.get(q.get("source"), {})
        if q.get("text") and (s.get("url") or q.get("url")):
            out.append((q.get("source", ""), q.get("url") or s.get("url"), q["text"]))
    solto = c.get("quote") or c.get("trecho")
    if solto and not out:
        sid = (c.get("sources") or [""])[0]
        url = c.get("url") or srcs.get(sid, {}).get("url")
        if url:
            out.append((sid, url, solto))
    return out


def cmd_verify(a):
    d = study_dir(a.estudo)
    srcs = {s["id"]: s for s in read_jsonl(d / "sources.jsonl")}
    claims = read_jsonl(d / "claims.jsonl")
    alvo = [c for c in claims if (not a.claim or c["id"] == a.claim)]
    pendentes = [c for c in alvo if claim_quotes(c, srcs)]
    sem_trecho = [c["id"] for c in alvo if not claim_quotes(c, srcs)]
    if not pendentes:
        print(f"nenhuma afirmação com url+trecho para conferir ({len(alvo)} afirmações; use add-claim --quote)")
        return 0
    online = (not a.offline) and tem_rede()
    if not online:
        print("aviso: sem rede (ou --offline): conferindo só páginas já guardadas em raw/cache/; as outras ficam como estão.", file=sys.stderr)
    paginas = {}  # url -> (palavras, via, erro)
    resumo = {"ok": 0, "falhou": 0, "pulou": 0}
    atualizados = {}
    for c in pendentes:
        itens, nums_ausentes = [], set()
        for sid, url, quote in claim_quotes(c, srcs):
            if url not in paginas:
                txt, via, erro = texto_da_pagina(d, url, offline=not online, refresh=a.refresh, timeout=a.timeout)
                paginas[url] = (norm_palavras(txt) if txt is not None else None, via, erro, numeros(txt or "") | numeros(url))
                if via == "rede":
                    time.sleep(0.4)  # educação com o servidor
            pw, via, erro, nums_pagina = paginas[url]
            if pw is None:
                itens.append({"source": sid, "url": url, "achou": None, "erro": erro})
                continue
            score, exato = achar_trecho(quote, pw)
            fora_do_trecho = numeros(c["text"]) - numeros(quote) - {EXTENSO[w] for w in fold(quote).split() if w in EXTENSO}
            nums_pagina = nums_pagina | numeros(srcs.get(sid, {}).get("date") or "")
            ausentes = sorted(fora_do_trecho - nums_pagina)  # número que nem a página (nem a data dela) tem
            nums_ausentes.update(ausentes)
            itens.append({"source": sid, "url": url, "achou": score >= MATCH_MIN, "score": score, "exato": exato, "via": via,
                          "numeros_ausentes": ausentes, "numeros_so_na_pagina": sorted(fora_do_trecho & nums_pagina)})
        conferidos = [i for i in itens if i["achou"] is not None]
        if not conferidos:
            resumo["pulou"] += 1
            print(f"{c['id']}: PULOU ({itens[0].get('erro')})")
            if online:  # página bloqueada (403, CAPTCHA, JS): não trava o portão; o auditor cego decide
                c["verificado_codigo"] = "inacessivel"
                c["verificacao_codigo"] = {"data": date.today().isoformat(), "itens": itens}
                atualizados[c["id"]] = c
            continue
        # basta UM trecho literal achado; número só reprova se faltar em TODAS as páginas conferidas
        faltam = set.intersection(*[set(i["numeros_ausentes"]) for i in conferidos])
        verdade = any(i["achou"] for i in conferidos) and not faltam
        c["verificado_codigo"] = verdade
        c["verificacao_codigo"] = {"data": date.today().isoformat(), "itens": itens}
        atualizados[c["id"]] = c
        resumo["ok" if verdade else "falhou"] += 1
        det = "; ".join(f"{i['source']} {'achou' if i['achou'] else 'NÃO achou'} ({i['score']:.2f})" + (f", números que nem a página tem: {i['numeros_ausentes']}" if i["numeros_ausentes"] else "")
                        for i in conferidos)
        print(f"{c['id']}: {'OK' if verdade else 'FALHOU'} — {det}")
    if atualizados:
        with trava(ROOT or d, ".trava-kb"):
            atuais = read_jsonl(d / "claims.jsonl")
            for r in atuais:  # só os campos novos: não desfaz mudanças feitas em paralelo por outro comando
                if r["id"] in atualizados:
                    r["verificado_codigo"] = atualizados[r["id"]]["verificado_codigo"]
                    r["verificacao_codigo"] = atualizados[r["id"]]["verificacao_codigo"]
            write_jsonl(d / "claims.jsonl", atuais)
    print(f"verify: {resumo['ok']} ok, {resumo['falhou']} falharam, {resumo['pulou']} puladas (sem rede/página); {len(sem_trecho)} sem trecho")
    return 1 if resumo["falhou"] else 0


# --- export / index ------------------------------------------------------------------------------------------
def chunks_from_md(path):
    text = path.read_text(encoding="utf-8")
    fm = ""
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if m:
        fm, text = m.group(1), text[m.end():]
    parts = re.split(r"\n(?=#{1,3} )", text)
    return fm, [p.strip() for p in parts if len(p.strip()) > 40]


def cmd_export(a):
    studies = [study_dir(a.study)] if a.study else sorted(p for p in (exige_raiz() / "studies").iterdir() if p.is_dir())
    rows = []
    for d in studies:
        srcs = {s["id"]: s for s in read_jsonl(d / "sources.jsonl")}
        for s in srcs.values():
            # o campo `type` da fonte (official, other...) NÃO pode sobrescrever o tipo da linha: vai para source_type
            rows.append({"type": "source", "study": d.name, **{k: v for k, v in s.items() if k != "type"}, "source_type": s.get("type")})
        for c in read_jsonl(d / "claims.jsonl"):
            rows.append({"type": "claim", "study": d.name, "id": c["id"], "text": c["text"], "status": c["status"], "grade": c["grade"], "as_of": c["as_of"],
                         "tags": c.get("tags", []), "central": c.get("central", False), "verificado_codigo": c.get("verificado_codigo"),
                         "quotes": c.get("quotes", []),
                         "sources": [{"id": i, "url": srcs[i]["url"], "title": srcs[i]["title"], "tier": srcs[i]["tier"], "date": srcs[i]["date"]}
                                     for i in c["sources"] if i in srcs]})
        rep = d / "report.md"
        if rep.exists():
            for n, ch in enumerate(chunks_from_md(rep)[1]):
                rows.append({"type": "report_chunk", "study": d.name, "id": f"{d.name}#{n}", "text": ch})
    wiki = ROOT / "wiki"
    for p in sorted(wiki.rglob("*.md")) if wiki.exists() else []:
        fm, chs = chunks_from_md(p)
        for n, ch in enumerate(chs):
            rows.append({"type": "wiki_chunk", "id": f"{p.relative_to(ROOT).as_posix()}#{n}", "frontmatter": fm, "text": ch})
    out = Path(a.out or ROOT / "kb.jsonl")
    write_jsonl(out, rows)
    print(f"{len(rows)} registros -> {out}")


EXTENSO = {w: str(i) for i, ws in enumerate([
    "zero", "one um uma", "two dois duas", "three tres", "four quatro", "five cinco", "six seis", "seven sete",
    "eight oito", "nine nove", "ten dez", "eleven onze", "twelve doze"]) for w in ws.split()}
EXTENSO.update({"twenty": "20", "vinte": "20", "thirty": "30", "trinta": "30", "fifty": "50", "cinquenta": "50", "hundred": "100", "cem": "100"})


def cmd_index(a):
    exige_raiz()
    lines = ["# Índice\n", f"_atualizado {date.today().isoformat()}_\n", "## Estudos\n"]
    for d in sorted((ROOT / "studies").glob("*/")) if (ROOT / "studies").exists() else []:
        mf = d / "manifest.json"
        try:
            m = json.loads(mf.read_text(encoding="utf-8-sig")) if mf.exists() else {}
        except ValueError:
            m = {}
        nc, ns = len(read_jsonl(d / "claims.jsonl")), len(read_jsonl(d / "sources.jsonl"))
        lines.append(f"- [{m.get('topic', d.name)}](studies/{d.name}/report.md) — {m.get('status', '?')}, {m.get('mode', '?')}, as_of {m.get('as_of', '?')}, {nc} afirmações, {ns} fontes")
    lines.append("\n## Wiki\n")
    for p in sorted((ROOT / "wiki").rglob("*.md")) if (ROOT / "wiki").exists() else []:
        first = next((l.lstrip("# ").strip() for l in p.read_text(encoding="utf-8").splitlines() if l.startswith("# ")), p.stem)
        lines.append(f"- [{first}]({p.relative_to(ROOT).as_posix()})")
    gravar_atomico(ROOT / "index.md", "\n".join(lines) + "\n")
    print("index.md atualizado", file=sys.stderr)


def cmd_log(a):
    log(a.msg)
    print("ok")
    return 0


# --- selftest ----------------------------------------------------------------------------------------------------
def selftest():
    global ROOT
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))

    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            corpo = ("<html><head><title>t</title><script>var x=1;</script></head><body><p>O preço da assinatura é de <b>20 dólares</b> por mês em "
                     "dezembro de 2026.</p><p>Outro parágrafo qualquer.</p></body></html>").encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(corpo)

        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/pagina"
    os.environ["PESQUISA_PERMITIR_LOCAL"] = "1"
    with tempfile.TemporaryDirectory() as t:
        ROOT = Path(t) / "kb"
        main_ = lambda *args: _quieto(lambda: _rodar(list(args)))
        cap = lambda *args: _cap(lambda *a_: _rodar(list(a_)), *args)
        main_("init")
        main_("new", "Tema de teste")
        d = next((ROOT / "studies").iterdir())
        (d / "report.md").write_text("# Relatório importante\n\ntexto que não pode sumir\n", encoding="utf-8")
        main_("new", "Tema de teste")
        ok("importante" in (d / "report.md").read_text(encoding="utf-8"), "L2: new repetido NÃO sobrescreve o report")
        n_antes = len(list((ROOT / "studies").iterdir()))
        # mesmo slug, tema diferente
        (d / "manifest.json").write_text(json.dumps({"topic": "OUTRO"}), encoding="utf-8")
        main_("new", "Tema de teste")
        ok(len(list((ROOT / "studies").iterdir())) == n_antes + 1, "tema diferente com o mesmo slug ganha pasta própria")
        (d / "manifest.json").write_text(json.dumps({"topic": "Tema de teste"}), encoding="utf-8")
        ok(_rodar(["log", "olá"]) == 0, "L3: kb.py log sai com código 0")
        ok(canon("example.com/semscheme") == "https://example.com/semscheme", "L5: URL sem esquema ganha https")
        sid = cap("add-source", d.name, "--url", base, "--title", "Pág", "--tier", "T1", "--type", "official", "--date", "2026-12-01")
        s2 = cap("add-source", d.name, "--url", "example.com/semscheme", "--title", "X", "--tier", "T3", "--type", "other", "--date", "2026-12-01")
        ok(sid == "S001" and s2 == "S002", f"ids das fontes ({sid}, {s2})")
        srcs = read_jsonl(d / "sources.jsonl")
        ok(srcs[1]["origin"] == "example.com", "L5: origem da fonte sem esquema não fica vazia")
        c1 = cap("add-claim", d.name, "--text", "A assinatura custa 20 dólares por mês em dezembro de 2026.", "--sources", "S001", "--status", "supported",
                  "--quote", "o preço da assinatura é de 20 dólares por mês em dezembro de 2026", "--central")
        c2 = cap("add-claim", d.name, "--text", "A assinatura custa 25 dólares por mês.", "--sources", "S001", "--status", "supported",
                  "--quote", "O preço da assinatura é de 20 dólares por mês")
        c3 = cap("add-claim", d.name, "--text", "O produto tem garantia vitalícia.", "--sources", "S001", "--status", "supported",
                  "--quote", "garantia vitalícia de cinco anos para todos os produtos")
        c5 = cap("add-claim", d.name, "--text", "sem trecho", "--sources", "S001", "--status", "unverified")
        rc = _rodar(["verify", "--estudo", str(d)])
        cl = {c["id"]: c for c in read_jsonl(d / "claims.jsonl")}
        ok(cl["C001"].get("verificado_codigo") is True, "verify: trecho literal + números batem => true")
        ok(cl["C002"].get("verificado_codigo") is False and "25" in str(cl["C002"]["verificacao_codigo"]), "verify: número do claim (25) ausente no trecho => false")
        ok(cl["C003"].get("verificado_codigo") is False, "verify: trecho que não está na página => false")
        ok("verificado_codigo" not in cl["C004"], "verify: claim sem trecho não é tocada")
        ok(rc == 1, "verify: sai com 1 quando alguma falha")
        ok(any((d / "raw" / "cache").glob("*.txt")), "verify: texto baixado guardado em raw/cache/")
        ok(achar_trecho("O preço da assinatura é de 20 dólares por mês", norm_palavras("... O PREÇO da assinatura é de 20 dólares, por mês ..."))[0] == 1.0, "casamento ignora caixa, acento e pontuação")
        ok(0.7 < achar_trecho("o preço da assinatura mudou de 20 para 30 dólares por mês", norm_palavras("o preço da assinatura é de 20 dólares por mês"))[0] < 0.95, "casamento aproximado dá nota parcial")
        # offline: só cache, e sem rede real não derruba
        srv.shutdown()
        ok(_rodar(["verify", "--estudo", str(d), "--offline"]) in (0, 1), "verify --offline usa o cache e não levanta erro")
        for c in cl.values():
            c.pop("verificado_codigo", None)
        write_jsonl(d / "claims.jsonl", list(cl.values()))
        shutil.rmtree(d / "raw" / "cache")
        ok(_rodar(["verify", "--estudo", str(d), "--offline"]) == 0, "sem rede e sem cache: pula com aviso (exit 0), sem alterar nada")
        ok("verificado_codigo" not in read_jsonl(d / "claims.jsonl")[0], "sem rede: nenhum claim foi marcado")
        # export: type da linha preservado
        _rodar(["export", d.name, "--out", str(Path(t) / "kb.jsonl")])
        rows = read_jsonl(Path(t) / "kb.jsonl")
        ok(rows and rows[0]["type"] == "source" and rows[0]["source_type"] == "official", "L4: export mantém type=source e guarda o tipo em source_type")
        ok(_rodar(["lint", d.name]) in (0, 1), "lint roda")
        # linha quebrada não derruba nem apaga
        with open(d / "claims.jsonl", "a", encoding="utf-8") as f:
            f.write("{quebrada\n")
        ok(len(read_jsonl(d / "claims.jsonl")) == 4 and (d / "claims.jsonl.ilegiveis").exists(), "linha quebrada: aviso e cópia em .ilegiveis")
        # paralelo de verdade: 8 processos add-claim ao mesmo tempo não repetem id nem perdem linha
        write_jsonl(d / "claims.jsonl", [])
        env = {**os.environ, "PESQUISA_KB_ROOT": str(ROOT)}
        ps = [subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "add-claim", d.name, "--text", f"c{i}", "--sources", "S001", "--status", "unverified"],
                               env=env, stdout=subprocess.PIPE, text=True) for i in range(8)]
        ids = [p_.communicate()[0].strip() for p_ in ps]
        ok(len(set(ids)) == 8 and len(read_jsonl(d / "claims.jsonl")) == 8, f"8 add-claim em processos paralelos: 8 ids distintos e 8 linhas ({sorted(ids)[:3]}...)")
    print("selftest kb:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def _quieto(fn):
    import io, contextlib
    with contextlib.redirect_stdout(io.StringIO()):
        return fn()


def _cap(fn, *args):
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        fn(*args)
    return buf.getvalue().strip().split()[0] if buf.getvalue().strip() else ""


def _rodar(argv):
    ap = build()
    try:
        a = ap.parse_args(argv)
        return a.fn(a) or 0
    except SystemExit as e:
        return e.code if isinstance(e.code, int) else 1


def build():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("init"); s.set_defaults(fn=cmd_init)
    s = sub.add_parser("new"); s.add_argument("topic"); s.add_argument("--mode", default="economico", choices=["relampago", "economico", "padrao", "profunda", "ostensiva"]); s.add_argument("--as-of"); s.set_defaults(fn=cmd_new)
    s = sub.add_parser("add-source"); s.add_argument("study"); s.add_argument("--url", required=True); s.add_argument("--title", required=True)
    s.add_argument("--tier", choices=TIERS, required=True); s.add_argument("--type", choices=TYPES, required=True)
    for f in ("date", "origin", "via", "note"):
        s.add_argument("--" + f)
    s.set_defaults(fn=cmd_add_source)
    s = sub.add_parser("add-claim"); s.add_argument("study"); s.add_argument("--text", required=True); s.add_argument("--sources", required=True)
    s.add_argument("--status", choices=STATUS, required=True); s.add_argument("--grade", choices=list("ABCDE"), default="C")
    s.add_argument("--tags"); s.add_argument("--as-of"); s.add_argument("--quote", action="append", help="trecho literal; 'S002|trecho' liga à fonte S002")
    s.add_argument("--central", action="store_true", help="afirmação que sustenta a conclusão (sempre passa pelo auditor)"); s.set_defaults(fn=cmd_add_claim)
    s = sub.add_parser("set-claim"); s.add_argument("study"); s.add_argument("claim"); s.add_argument("--status", choices=STATUS)
    s.add_argument("--grade", choices=list("ABCDE")); s.add_argument("--note"); s.add_argument("--add-sources")
    s.add_argument("--add-quote", action="append"); s.add_argument("--central", action="store_true", help="marca como central (vai sempre ao auditor)")
    s.add_argument("--text", help="reescreve o texto (o antigo fica em textos_antigos)"); s.set_defaults(fn=cmd_set_claim)
    s = sub.add_parser("verify"); s.add_argument("--estudo", required=True); s.add_argument("--claim"); s.add_argument("--offline", action="store_true")
    s.add_argument("--refresh", action="store_true", help="baixa de novo, ignorando raw/cache/"); s.add_argument("--timeout", type=int, default=30); s.set_defaults(fn=cmd_verify)
    s = sub.add_parser("lint"); s.add_argument("study"); s.set_defaults(fn=cmd_lint)
    s = sub.add_parser("export"); s.add_argument("study", nargs="?"); s.add_argument("--out"); s.set_defaults(fn=cmd_export)
    s = sub.add_parser("index"); s.set_defaults(fn=cmd_index)
    s = sub.add_parser("log"); s.add_argument("msg"); s.set_defaults(fn=cmd_log)
    return ap


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    a = build().parse_args()
    return a.fn(a) or 0


if __name__ == "__main__":
    sys.exit(main())
