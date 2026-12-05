#!/usr/bin/env python3
"""Sondas gratuitas, sem chave, para camadas que os buscadores comuns cobrem mal.

Só biblioteca padrão. Saída: linhas legíveis; use --json para registros normalizados (um JSON por linha).
Cada comando faz poucas requisições, com User-Agent identificado (sem impersonação de navegador) e recuo em 429/5xx
(respeita Retry-After). Só http(s) público: file:// e endereços locais são recusados. Parou em CAPTCHA, login ou 403 por política? Registre como lacuna.

Comandos (todos aceitam --n e --json):
  hn QUERY [--sort date|pop] [--tags story|comment] [--days N]     Hacker News (Algolia)
  reddit-sub SUB [--dias 30]                                         posts recentes de um subreddit (arquivo Arctic Shift, sem chave)
  reddit-search QUERY --sub SUB [--dias 30] [--so-titulo]            busca num subreddit (janela curta; encurta sozinho se der timeout)
  reddit-thread URL|ID [--n 20] [--chars 600]                        corpo do post + comentários. Ache o fio com site:reddit.com e leia aqui
  wayback-cdx PADRAO [--match auto|exact|prefix|host|domain] [--collapse urlkey|digest|timestamp:6|none] [--status 200|any]
              [--mime application/pdf] [--from AAAA] [--to AAAA] [--pages]     arquivos que o Google não devolve (ex.: dominio.com/*)
  wayback-avail URL                                                  snapshot mais próximo
  cc-index PADRAO [--crawl CC-MAIN-AAAA-SS] [--filter status:200]    índice do Common Crawl (cai para o crawl anterior se o mais novo falhar)
  cc-fetch URL [--crawl ID] [--chars 1500]                           corpo de uma URL no Common Crawl (índice -> Range no WARC), sem tocar no site
  sitemap DOMINIO                                                    URLs de robots.txt/sitemap (aceita .xml.gz; mostra lastmod e news-sitemap)
  feeds URL                                                          descobre RSS/Atom de um site/newsletter
  probe URL [--js N] [--leve]                                        radiografia: llms.txt, Accept: text/markdown, feeds, sitemap, JSON-LD/OG,
                                                                     __NEXT_DATA__, wp-json, dicas de endpoint (--leve = só a página; --js N lê N scripts)
  mdfetch URL [--save ARQ] [--full]                                  tenta markdown nativo: Accept: text/markdown, depois .md, depois /llms.txt
  crtsh DOMINIO                                                      subdomínios por certificados (crt.sh; lento: até 90 s)
  wp SITE [--kind posts|pages] [--search Q]                          API REST pública do WordPress (/wp-json/wp/v2/)
  openalex QUERY [--from AAAA] [--sort cited|date]                   artigos (OpenAlex; OPENALEX_API_KEY opcional; sem chave: ~US$0,10/dia por IP)
  crossref QUERY                                                     DOIs e metadados
  arxiv QUERY [--sort date|rel]                                      preprints (várias palavras = AND)
  hf QUERY [--kind models|datasets|papers] [--sort recent|likes|downloads]   Hugging Face (fluxo novo de modelos/datasets/papers)
  github-repos QUERY [--sort updated|stars] [--pushed-after AAAA-MM-DD]      repositórios (descobre o novo demais)
  github-issues QUERY                                                issues/PRs (problemas reais, contornos)
  stackexchange QUERY [--site stackoverflow]                         perguntas e respostas
  wikipedia QUERY [--lang pt]                                        artigos + referências para seguir
  marginalia QUERY                                                   small web (api2 + chave 'public' estoura limite: MARGINALIA_KEY opcional)
  mwmbl QUERY                                                        small web independente (Mwmbl, sem chave)
  wiby QUERY                                                         web antiga/pessoal "feita à mão" (Wiby, sem chave)
  telegram CANAL [--q TERMO]                                         mensagens de canal público com pré-visualização web (t.me/s/CANAL?q=)
  itunes-podcast QUERY [--country BR] [--transcripts]                acha podcasts e o feedUrl (RSS); --transcripts conta <podcast:transcript> no feed
  --selftest                                                         testes offline
"""
import argparse, gzip, html, io, json, os, re, sys, time, urllib.parse, urllib.request, urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import url_http_publica, utf8_console  # noqa: E402

UA = "pesquisa-profunda/1.0 (research skill; contact: local-user)"
MAX_BYTES = 8_000_000
_ULTIMA = {}  # host -> instante da última chamada (pausa educada em arquivos)


def _pausa_arquivo(url):
    h = urllib.parse.urlsplit(url).hostname or ""
    if h.endswith(("archive.org", "commoncrawl.org", "arquivo.pt")):
        falta = 1.5 - (time.time() - _ULTIMA.get(h, 0))
        if falta > 0:
            time.sleep(falta)
        _ULTIMA[h] = time.time()


def _descomprimir(b, limite=20_000_000):
    if b[:2] == b"\x1f\x8b":
        with gzip.GzipFile(fileobj=io.BytesIO(b)) as g:
            return g.read(limite)
    return b


def fetch(url, accept="application/json", tries=3, timeout=30, headers=None, method="GET", maxbytes=MAX_BYTES):
    """Retorna (status, headers, bytes). 429/5xx: recua respeitando Retry-After (até 20 s). Outros 4xx: levanta na hora."""
    url_http_publica(url)
    last = None
    for i in range(tries):
        _pausa_arquivo(url)
        h = {"User-Agent": UA, "Accept": accept, "Accept-Encoding": "gzip", **(headers or {})}
        tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
        if tok and url.startswith("https://api.github.com/"):  # 10 -> 30 buscas/min
            h["Authorization"] = f"Bearer {tok}"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h, method=method), timeout=timeout) as r:
                body = r.read(maxbytes)
                if "gzip" in (r.headers.get("Content-Encoding") or "").lower():
                    body = _descomprimir(body)
                return r.status, dict(r.headers.items()), body
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503, 504) and i < tries - 1:
                ra = (e.headers.get("Retry-After") or "").strip()
                time.sleep(min(float(ra), 20) if ra.replace(".", "", 1).isdigit() else 2 * (i + 1))
                continue
            raise
        except (urllib.error.URLError, OSError) as e:  # timeout, DNS, reset
            last = e
            if i < tries - 1:
                time.sleep(1.5 * (i + 1))
    raise last


def hget(h, nome, padrao=""):
    """Cabeçalho sem diferenciar maiúsculas (o servidor manda X-Markdown-Tokens, o código procura x-markdown-tokens)."""
    nome = nome.lower()
    return next((v for k, v in (h or {}).items() if k.lower() == nome), padrao)


def _decodificar(b, headers):
    m = re.search(r"charset=([\w-]+)", hget(headers, "Content-Type"))
    try:
        return b.decode(m.group(1) if m else "utf-8", "replace")
    except LookupError:
        return b.decode("utf-8", "replace")


def get(url, accept="application/json", tries=3, timeout=30, headers=None):
    st, h, b = fetch(url, accept, tries, timeout, headers)
    return _decodificar(b, h)


def jget(url, **kw):
    return json.loads(get(url, **kw))


def q(s):
    return urllib.parse.quote(s, safe="")


def rec(title, url, date="", score="", extra=""):
    return {"title": (title or "").strip(), "url": url, "date": date or "", "score": score, "extra": extra or ""}


def out(records, a):
    for r in records[: a.n]:
        if a.json:
            print(json.dumps(r, ensure_ascii=False))
        else:
            meta = " | ".join(str(x) for x in (r["date"], r["score"], r["extra"]) if x not in ("", None))
            print(f"- {r['title']}\n  {r['url']}" + (f"\n  {meta}" if meta else ""))
    if not records and not a.json:
        print("(sem resultados)")


def limpa_html(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg|template|head)\b.*?</\1>", " ", h)
    h = re.sub(r"(?i)<(br|/p|/div|/li|/h\d)\b[^>]*>", "\n", h)
    return re.sub(r"[ \t]+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


# ---------- comunidades ----------
def c_hn(a):
    params = f"query={q(a.query)}&tags={a.tags}&hitsPerPage={a.n}"
    if a.days:
        since = int((datetime.now(timezone.utc) - timedelta(days=a.days)).timestamp())
        params += f"&numericFilters=created_at_i>{since}"
    ep = "search_by_date" if a.sort == "date" else "search"
    d = jget(f"https://hn.algolia.com/api/v1/{ep}?{params}")
    recs = []
    for h in d["hits"]:
        title = h.get("title") or (h.get("comment_text") or "")[:140].replace("\n", " ")
        recs.append(rec(title, f"https://news.ycombinator.com/item?id={h['objectID']}", h.get("created_at", "")[:10],
                        f"{h.get('points', 0)} pts", f"{h.get('num_comments', 0)} comentários; fonte: {h.get('url') or ''}"))
    return recs


def atom_entries(xml_text):
    ns = {"a": "http://www.w3.org/2005/Atom"}
    root = ET.fromstring(xml_text)
    recs = []
    for e in root.findall("a:entry", ns):
        link = e.find("a:link", ns)
        recs.append(rec(e.findtext("a:title", "", ns), link.get("href") if link is not None else "",
                        (e.findtext("a:updated", "", ns) or "")[:10], "", (e.findtext("a:author/a:name", "", ns) or "")))
    return recs


ARCTIC = "https://arctic-shift.photon-reddit.com/api"
REDDIT_AVISO = ("Reddit fechou a leitura sem login (.json 403 desde 30/05/2026; RSS encerrado em 13/11/2026). "
                "Estes comandos leem o arquivo público Arctic Shift (sem chave; atraso de horas a dias). "
                "Busca de texto só é rápida com --sub e janela curta; se der timeout, o comando encurta a janela sozinho.")


def reddit_id(s):
    """Aceita URL de post, t3_xxx ou id puro (função pura, testável)."""
    s = (s or "").strip()
    m = re.search(r"/comments/([a-z0-9]+)", s)
    if m:
        return m.group(1)
    return re.sub(r"^t3_", "", s)


def _arctic(path, params, dias=0, tentativas=3):
    """GET no Arctic Shift. Com dias>0, põe after=hoje-dias e, se o servidor responder Timeout, corta a janela pela metade."""
    for i in range(tentativas):
        pr = dict(params)
        if dias:
            pr["after"] = (datetime.now(timezone.utc) - timedelta(days=max(1, dias))).strftime("%Y-%m-%d")
        url = f"{ARCTIC}/{path}?" + urllib.parse.urlencode({k: v for k, v in pr.items() if v not in ("", None)})
        try:
            d = jget(url, timeout=45, tries=1)
        except urllib.error.HTTPError as e:  # o Arctic Shift devolve timeout como HTTP 422
            try:
                d = json.loads(e.read().decode("utf-8", "replace"))
            except Exception:
                raise e
        if d.get("data") is not None:
            return d["data"]
        err = str(d.get("error") or "")
        if "imeout" not in err or i == tentativas - 1:
            raise RuntimeError(f"Arctic Shift: {err or 'sem dados'}. Tente --sub e uma janela menor (--dias).")
        if dias:
            dias = max(1, dias // 2)
        time.sleep(3 + 3 * i)
    return []


def _post_rec(p):
    dt = datetime.fromtimestamp(p.get("created_utc", 0), timezone.utc).strftime("%Y-%m-%d") if p.get("created_utc") else ""
    return rec(p.get("title", ""), f"https://www.reddit.com/r/{p.get('subreddit', '')}/comments/{p.get('id', '')}/", dt,
               f"{p.get('score', 0)} pts", f"{p.get('num_comments', 0)} comentários; r/{p.get('subreddit', '')}")


CAMPOS_POST = "id,title,subreddit,created_utc,score,num_comments"


def c_reddit_sub(a):
    print("aviso: " + REDDIT_AVISO, file=sys.stderr)
    return [_post_rec(p) for p in _arctic("posts/search", {"subreddit": a.sub, "limit": a.n, "sort": "desc", "fields": CAMPOS_POST}, dias=a.dias)]


def c_reddit_search(a):
    print("aviso: " + REDDIT_AVISO, file=sys.stderr)
    if not a.sub:
        raise RuntimeError("Busca no Reddit sem --sub costuma estourar o tempo no Arctic Shift. Use --sub, ou ache o fio com "
                           "Exa/SearXNG/Brave usando site:reddit.com e leia com reddit-thread.")
    campo = "title" if a.so_titulo else "query"
    return [_post_rec(p) for p in _arctic("posts/search", {"subreddit": a.sub, campo: a.query, "limit": a.n, "fields": CAMPOS_POST}, dias=a.dias)]


def achatar_comentarios(itens, nivel=0, saida=None):
    """Árvore do Arctic Shift (kind t1 / more) -> lista (nível, autor, pontos, texto). Função pura."""
    saida = [] if saida is None else saida
    for it in itens or []:
        if it.get("kind") != "t1":
            continue
        d = it.get("data", {})
        corpo = (d.get("body") or "").strip()
        if corpo and corpo not in ("[deleted]", "[removed]"):
            saida.append((nivel, d.get("author", "?"), d.get("score", 0), corpo))
        rep = d.get("replies")
        if isinstance(rep, dict):
            achatar_comentarios(rep.get("data", {}).get("children", []), nivel + 1, saida)
        elif isinstance(rep, list):
            achatar_comentarios(rep, nivel + 1, saida)
    return saida


def c_reddit_thread(a):
    """Corpo do post + comentários (Arctic Shift). Imprime texto direto; --json devolve um registro."""
    pid = reddit_id(a.post)
    posts = _arctic("posts/ids", {"ids": pid, "fields": CAMPOS_POST + ",selftext,url,author"})
    if not posts:
        raise RuntimeError(f"post {pid} não está no Arctic Shift (pode ser novo demais ou removido).")
    p = posts[0]
    coms = achatar_comentarios(_arctic("comments/tree", {"link_id": pid, "limit": max(a.n, 1)}))
    coms.sort(key=lambda c: (c[0] > 0, -int(c[2] or 0)))
    corpo = (p.get("selftext") or "").strip()[: a.chars]
    r = _post_rec(p)
    if a.json:
        r["extra"] += f"; corpo: {corpo}"
        r["comentarios"] = [{"nivel": n, "autor": au, "pontos": sc, "texto": tx[: a.chars]} for n, au, sc, tx in coms[: a.n]]
        print(json.dumps(r, ensure_ascii=False))
    else:
        print(f"# {r['title']}\n{r['url']} | {r['date']} | {r['score']} | u/{p.get('author', '?')}\n")
        if corpo:
            print(corpo + "\n")
        print(f"## Comentários (top {min(a.n, len(coms))} de {len(coms)})")
        for n, au, sc, tx in coms[: a.n]:
            print(f"{'  ' * n}- u/{au} ({sc} pts): {tx[: a.chars].replace(chr(10), ' ')}")
    return None


# ---------- arquivos e web escondida ----------
def cdx_params(pattern, n, match="auto", collapse="urlkey", status="200", mime="", frm="", to="", pages=False):
    """Parâmetros do CDX do Wayback (função pura, testável). match != auto usa matchType e tira o '*' final do padrão."""
    pat, p = pattern, []
    if match != "auto":
        pat = re.sub(r"/?\*$", "", pattern)
    p.append(f"url={q(pat)}")
    if match != "auto":
        p.append(f"matchType={match}")
    if pages:
        return "&".join(p + ["showNumPages=true"])
    p += ["output=json", f"limit={n}", "fl=original,timestamp,mimetype,statuscode,digest"]
    if collapse and collapse != "none":
        p.append(f"collapse={urllib.parse.quote(collapse, safe=':')}")
    if status != "any":
        p.append(f"filter=statuscode:{status}")
    if mime:
        p.append(f"filter=mimetype:{urllib.parse.quote(mime, safe='/')}")
    if frm:
        p.append(f"from={frm}")
    if to:
        p.append(f"to={to}")
    return "&".join(p)


def cdx_registros(rows, maxurl=300):
    """Linhas do CDX -> registros curtos. URL gigante (lixo codificado, às vezes milhares de caracteres) é descartada e contada."""
    recs, longas = [], 0
    for r in rows[1:] if rows and rows[0] and rows[0][0] == "original" else rows:
        orig, ts, mime, st, dg = (list(r) + [""] * 5)[:5]
        if len(orig) > maxurl:
            longas += 1
            continue
        recs.append(rec(orig[:180], f"https://web.archive.org/web/{ts}id_/{orig}", f"{ts[:4]}-{ts[4:6]}-{ts[6:8]}", mime, f"{st} {dg[:8]}".strip()))
    if longas:
        recs.append(rec(f"({longas} URL(s) longas demais omitidas)", ""))
    return recs


def c_wayback_cdx(a):
    p = cdx_params(a.pattern, a.n, a.match, a.collapse, a.status, a.mime, a.__dict__["from"], a.to, a.pages)
    ultimo = None
    for base in ("http://web.archive.org/cdx/search/cdx", "https://web.archive.org/cdx/search/cdx"):  # https falha mais (testado): http primeiro
        for tentativa in range(2):
            try:
                txt = get(f"{base}?{p}", accept="application/json", tries=2, timeout=60)
                if "Temporarily Offline" in txt[:2000]:
                    raise RuntimeError("web.archive.org 'Temporarily Offline'")
                if a.pages:
                    return [rec("páginas de resultado do CDX", a.pattern, "", txt.strip())]
                return cdx_registros(json.loads(txt) if txt.strip() else [])
            except Exception as e:
                ultimo = e
                time.sleep(3 * (tentativa + 1))
    raise RuntimeError(f"CDX do Wayback indisponível depois de 4 tentativas (http e https): {ultimo}. É intermitente: tente de novo em alguns minutos.")


def c_wayback_avail(a):
    d = jget(f"https://archive.org/wayback/available?url={q(a.url)}", tries=3)
    s = d.get("archived_snapshots", {}).get("closest")
    return [rec(a.url, s["url"], s["timestamp"][:8], f"status {s['status']}")] if s else []


def _crawls(crawl):
    if crawl:
        return [crawl]
    return [c["id"] for c in jget("https://index.commoncrawl.org/collinfo.json", timeout=30)][:3]


def c_cc_index(a):
    ultimo, filt = None, (f"&filter={q(a.filter)}" if a.filter else "")
    for crawl in _crawls(a.crawl):  # o crawl mais novo dá 502 por um tempo: cai para o anterior
        try:
            txt = get(f"https://index.commoncrawl.org/{crawl}-index?url={q(a.pattern)}&output=json&limit={a.n}{filt}", timeout=45, tries=1)
        except Exception as e:
            ultimo = e
            continue
        recs = []
        for line in txt.splitlines():
            if not line.strip():
                continue
            j = json.loads(line)
            recs.append(rec(j["url"], j["url"], j.get("timestamp", "")[:8], j.get("mime", ""), crawl))
        return recs
    raise RuntimeError(f"Common Crawl indisponível nos 3 crawls mais novos: {ultimo}")


def parse_warc(b, chars=1500):
    """Registro WARC (já descomprimido) -> (cabeçalho WARC, linha de status HTTP, corpo em texto limpo)."""
    partes = b.split(b"\r\n\r\n", 2)
    warc = partes[0].decode("utf-8", "replace")
    http = partes[1].decode("utf-8", "replace") if len(partes) > 1 else ""
    corpo = partes[2] if len(partes) > 2 else b""
    if re.search(r"(?i)content-encoding:\s*gzip", http):
        try:
            corpo = _descomprimir(corpo)
        except OSError:
            pass
    txt = corpo.decode("utf-8", "replace")
    if re.search(r"<html|<body|<!doctype", txt[:2000], re.I):
        txt = limpa_html(txt)
    return warc, http.splitlines()[0] if http else "", re.sub(r"\s+", " ", txt)[:chars]


def c_cc_fetch(a):
    ultimo, row, crawl_ok = None, None, None
    for crawl in _crawls(a.crawl):
        try:
            txt = get(f"https://index.commoncrawl.org/{crawl}-index?url={q(a.url)}&output=json&limit=1&filter=status:200", timeout=45, tries=1)
            row, crawl_ok = json.loads(txt.splitlines()[0]), crawl
            break
        except Exception as e:
            ultimo = e
    if not row:
        raise RuntimeError(f"URL não achada no índice do Common Crawl (3 crawls mais novos): {ultimo}")
    o, ln = int(row["offset"]), int(row["length"])
    st, h, raw = fetch("https://data.commoncrawl.org/" + row["filename"], accept="*/*", timeout=60, tries=2, headers={"Range": f"bytes={o}-{o + ln - 1}"})
    warc, http, corpo = parse_warc(_descomprimir(raw), a.chars)
    return [rec(row["url"], row["url"], row.get("timestamp", "")[:8], row.get("mime", ""), f"{crawl_ok} | {http} | {corpo}")]


def sitemap_urls(xml_bytes):
    """Retorna (tipo, itens). tipo 'index' => itens = [(loc, lastmod)] de sub-sitemaps; 'urlset' => [(loc, lastmod, é_news)]. Aceita .gz."""
    root = ET.fromstring(_descomprimir(xml_bytes))
    tag = lambda e: e.tag.rsplit("}", 1)[-1]
    if tag(root) == "sitemapindex":
        itens = []
        for sm in root:
            loc = next((c.text.strip() for c in sm if tag(c) == "loc" and c.text), None)
            lm = next((c.text.strip() for c in sm if tag(c) == "lastmod" and c.text), "")
            if loc:
                itens.append((loc, lm))
        return "index", itens
    itens = []
    for u in root:
        if tag(u) != "url":
            continue
        loc = next((c.text.strip() for c in u if tag(c) == "loc" and c.text), None)
        lm = next((c.text.strip() for c in u if tag(c) == "lastmod" and c.text), "")
        news = any(tag(c) == "news" for c in u)
        if loc:
            itens.append((loc, lm, news))
    return "urlset", itens


def c_sitemap(a):
    dom = re.sub(r"^https?://", "", a.domain).strip("/")
    fila = []
    try:
        for line in get(f"https://{dom}/robots.txt", accept="text/plain", tries=2).splitlines():
            if line.lower().startswith("sitemap:"):
                fila.append((line.split(":", 1)[1].strip(), ""))
    except Exception:
        pass
    fila = fila or [(f"https://{dom}/sitemap.xml", "")]
    recs, vistos = [], set()
    while fila and len(vistos) < 10 and len(recs) < a.n * 5:
        fila.sort(key=lambda x: (0 if "news" in x[0].lower() else 1, 0 if x[1] else 1, [-ord(c) for c in x[1]]))  # news primeiro, depois o mais recente
        u, _ = fila.pop(0)
        if u in vistos:
            continue
        vistos.add(u)
        try:
            st, h, b = fetch(u, accept="application/xml,text/xml,*/*", tries=2, timeout=40)
            tipo, itens = sitemap_urls(b)
        except Exception as e:
            recs.append(rec(f"(falhou {u})", u, extra=str(e)[:60]))
            continue
        if tipo == "index":
            fila.extend(itens)
        else:
            for loc, lm, news in itens:
                recs.append(rec(loc, loc, lm[:10], "news" if (news or "news" in u.lower()) else "", f"de {u.rsplit('/', 1)[-1]}"))
    if any(r["date"] for r in recs):
        recs.sort(key=lambda r: r["date"], reverse=True)  # o mais recente primeiro (frescor)
    return recs


def c_feeds(a):
    if "://" not in a.url:
        a.url = "https://" + a.url
    h = get(a.url, accept="text/html")
    recs = []
    for m in re.finditer(r'<link[^>]+type="application/(?:rss|atom)\+xml"[^>]*>', h, re.I):
        tag = m.group(0)
        href = re.search(r'href="([^"]+)"', tag)
        title = re.search(r'title="([^"]*)"', tag)
        if href:
            recs.append(rec(title.group(1) if title else "feed", urllib.parse.urljoin(a.url, html.unescape(href.group(1)))))
    for guess in ("/feed", "/rss", "/atom.xml", "/index.xml", "/feed.xml"):
        recs.append(rec("(palpite)", urllib.parse.urljoin(a.url, guess), extra="testar"))
    return recs


# ---------- por trás do front ----------
def analisar_pagina(t, base_url, headers=None):
    """HTML -> registros de dados estruturados e pistas de API (função pura, testável)."""
    r = []
    m = re.search(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', t, re.S)
    if m:
        try:
            d = json.loads(m.group(1))
            bid = d.get("buildId")
            r.append(rec("__NEXT_DATA__", base_url, "", f"buildId={bid}", f"page={d.get('page')} pageProps={list((d.get('props', {}).get('pageProps') or {}))[:12]} "
                         f"-> {urllib.parse.urljoin(base_url, '/_next/data/' + str(bid) + '/')}<rota>.json"))
        except ValueError:
            r.append(rec("__NEXT_DATA__ (JSON ilegível)", base_url))
    for name in ("__NUXT__", "__NUXT_DATA__", "__INITIAL_STATE__", "__APOLLO_STATE__", "__PRELOADED_STATE__", "__remixContext"):
        if name in t:
            r.append(rec("estado inline", base_url, "", name))
    if "self.__next_f.push" in t:
        r.append(rec("Next app router (RSC)", base_url, "", "sem /_next/data; tente Accept: text/markdown ou o JSON-LD"))
    for mm in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', t, re.S | re.I):
        try:
            d = json.loads(mm.group(1).strip())
        except ValueError:
            continue
        itens = d if isinstance(d, list) else d.get("@graph", [d]) if isinstance(d, dict) else []
        for x in itens:
            if isinstance(x, dict):
                r.append(rec("JSON-LD " + str(x.get("@type")), base_url, str(x.get("datePublished") or x.get("dateModified") or "")[:10],
                             "", str(x.get("headline") or x.get("name") or "")[:100]))
    for k, v in re.findall(r'<meta[^>]+(?:property|name)=["\']((?:og|article):[^"\']+)["\'][^>]+content=["\']([^"\']*)["\']', t, re.I)[:8]:
        r.append(rec(k, base_url, "", html.unescape(v)[:100]))
    for tag in re.findall(r'<link[^>]+rel=["\'](?:alternate|https://api\.w\.org/)["\'][^>]*>', t, re.I)[:10]:
        href = re.search(r'href=["\']([^"\']+)["\']', tag)
        typ = re.search(r'type=["\']([^"\']+)["\']', tag)
        if href:
            r.append(rec("link " + (typ.group(1) if typ else "api.w.org"), urllib.parse.urljoin(base_url, html.unescape(href.group(1)))))
    for ep in sorted(set(re.findall(r'["\'](/(?:api|graphql|wp-json|_next/data|rest|v\d)/[A-Za-z0-9_\-/\.]{0,60})["\']', t)))[:15]:
        r.append(rec("dica de endpoint (inline)", urllib.parse.urljoin(base_url, ep)))
    g = re.search(r'<meta[^>]+name=["\']generator["\'][^>]+content=["\']([^"\']+)["\']', t, re.I)
    if g:
        r.append(rec("generator", base_url, "", g.group(1), "WordPress => tente `wp SITE`" if "wordpress" in g.group(1).lower() else ""))
    if re.search(r"/wp-json/|wp-content/", t) and not any(x["title"] == "generator" and "WordPress" in x["score"] for x in r):
        r.append(rec("WordPress (pistas no HTML)", urllib.parse.urljoin(base_url, "/wp-json/"), "", "", "tente `wp SITE`"))
    return r


def _corpo_texto(url, accept, timeout=20, tries=1):
    """Pequena leitura com cabeçalhos; devolve (status, headers, texto) ou (None, {}, erro)."""
    try:
        st, h, b = fetch(url, accept=accept, tries=tries, timeout=timeout, maxbytes=400_000)
        return st, h, _decodificar(b, h)
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers.items()), ""
    except Exception as e:
        return None, {}, f"{type(e).__name__}: {str(e)[:60]}"


def c_probe(a):
    if "://" not in a.url:
        a.url = "https://" + a.url
    st, h, t = _corpo_texto(a.url, "text/html,application/xhtml+xml", timeout=30, tries=2)
    if st is None:
        raise RuntimeError(t)
    r = [rec(f"HTTP {st}", a.url, "", hget(h, "Content-Type"), f"server={hget(h, 'Server', '-')} cf={'sim' if hget(h, 'cf-ray') else 'não'}")]
    if st != 200:
        return r
    r += analisar_pagina(t, a.url, h)
    if not a.leve:
        origem = "{0.scheme}://{0.netloc}".format(urllib.parse.urlsplit(a.url))
        st2, h2, t2 = _corpo_texto(a.url, "text/markdown", timeout=20)
        ct = hget(h2, "Content-Type")
        if st2 == 200 and "markdown" in ct.lower():
            r.append(rec("Accept: text/markdown FUNCIONA", a.url, "", ct, f"x-markdown-tokens={hget(h2, 'x-markdown-tokens', '?')} Content-Signal={hget(h2, 'Content-Signal', '-')} -> `mdfetch`"))
        st3, h3, t3 = _corpo_texto(origem + "/llms.txt", "text/plain", timeout=15)
        if st3 == 200 and "html" not in hget(h3, "Content-Type").lower() and t3.strip():
            r.append(rec("llms.txt", origem + "/llms.txt", "", f"{len(t3)} chars", t3.strip().splitlines()[0][:100]))
        st4, h4, t4 = _corpo_texto(origem + "/robots.txt", "text/plain", timeout=15)
        sm = [ln.split(":", 1)[1].strip() for ln in t4.splitlines() if ln.lower().startswith("sitemap:")][:3] if st4 == 200 else []
        for s in sm:
            r.append(rec("sitemap (robots.txt)", s, "", "", "use `sitemap DOMINIO`"))
        cs = re.search(r"(?im)^content-signal:\s*(.+)$", t4) if st4 == 200 else None
        if cs:
            r.append(rec("Content-Signal (robots.txt)", origem + "/robots.txt", "", cs.group(1).strip()[:100], "RESPEITE: ai-input=no/ai-train=no valem"))
    if a.js:
        for s in [urllib.parse.urljoin(a.url, x) for x in re.findall(r'<script[^>]+src=["\']([^"\']+)["\']', t)][: a.js]:
            st5, hh, js = _corpo_texto(s, "*/*", timeout=20)
            if st5 != 200:
                r.append(rec("(js falhou)", s, "", "", js[:50] if st5 is None else f"HTTP {st5}"))
                continue
            sm_ = re.search(r"//[#@]\s*sourceMappingURL=(\S+)", js[-400:]) or hget(hh, "SourceMap")
            eps = sorted(set(re.findall(r'["\'`](/(?:api|graphql|v\d)/[A-Za-z0-9_\-/\.]{2,60})["\'`]', js)))[:10]
            r.append(rec("js", s, "", "sourcemap" if sm_ else "sem sourcemap", " ".join(eps)))
            time.sleep(1)
    return r


def c_mdfetch(a):
    if "://" not in a.url:
        a.url = "https://" + a.url
    origem = "{0.scheme}://{0.netloc}".format(urllib.parse.urlsplit(a.url))
    base = a.url.split("#")[0].split("?")[0].rstrip("/")
    tentativas = [("Accept: text/markdown", a.url, "text/markdown"), ("sufixo .md", re.sub(r"\.html?$", "", base) + ".md", "text/markdown,text/plain"),
                  ("llms.txt", origem + "/llms.txt", "text/plain")]
    recs = []
    for rotulo, url, acc in tentativas:
        st, h, t = _corpo_texto(url, acc, timeout=25)
        ct = hget(h, "Content-Type")
        if st is None:
            recs.append(rec(rotulo + " falhou", url, "", "", t))
            continue
        e_md = st == 200 and t.strip() and ("markdown" in ct.lower() or (rotulo != "Accept: text/markdown" and "html" not in ct.lower() and not re.match(r"\s*<(!doctype|html)", t, re.I)))
        if not e_md:
            recs.append(rec(f"{rotulo}: não serviu", url, "", f"HTTP {st} {ct}"))
            continue
        sinal = hget(h, "Content-Signal") or "-"
        if re.search(r"ai-input\s*=\s*no", sinal):
            recs.append(rec(f"{rotulo} OK, mas Content-Signal proíbe ai-input", url, "", ct, f"signal={sinal}: não use o conteúdo"))
            break
        recs.append(rec(rotulo + " OK", url, "", f"{len(t)} chars", f"tokens={hget(h, 'x-markdown-tokens', '?')} signal={sinal} | " + re.sub(r"\s+", " ", t[:300])))
        if a.save:
            Path(a.save).write_text(t, encoding="utf-8")
            recs.append(rec("salvo em", a.save, "", f"{len(t)} chars"))
        if a.full:
            print(t)
        break
    return recs


# ---------- academia ----------
def c_openalex(a):
    s = "cited_by_count:desc" if a.sort == "cited" else "publication_date:desc"
    flt = f"&filter=from_publication_date:{a.__dict__['from']}-01-01" if a.__dict__["from"] else ""
    key = os.environ.get("OPENALEX_API_KEY")
    try:
        d = jget(f"https://api.openalex.org/works?search={q(a.query)}&per-page={a.n}&sort={s}{flt}" + (f"&api_key={q(key)}" if key else ""))
    except urllib.error.HTTPError as e:
        if e.code in (402, 429):
            raise RuntimeError("OpenAlex: orçamento diário esgotado (sem chave: ~US$0,10/dia por IP). Defina OPENALEX_API_KEY (grátis, pedida por e-mail pelo dono) ou use crossref/arxiv.")
        raise
    return [rec(w["display_name"], w.get("doi") or w["id"], w.get("publication_date", ""), f"{w.get('cited_by_count', 0)} citações",
                (w.get("primary_location") or {}).get("landing_page_url") or "") for w in d["results"]]


def c_crossref(a):
    d = jget(f"https://api.crossref.org/works?query={q(a.query)}&rows={a.n}")
    return [rec((w.get("title") or [""])[0], w.get("URL", ""), "-".join(str(x) for x in (w.get("issued", {}).get("date-parts") or [[""]])[0]),
                f"{w.get('is-referenced-by-count', 0)} citações", (w.get("container-title") or [""])[0]) for w in d["message"]["items"]]


def arxiv_consulta(query):
    """Várias palavras = AND de all:palavra (só a primeira levava 'all:' e a busca saía fora do tema)."""
    return "+AND+".join(f"all:{q(w)}" for w in query.split())


def c_arxiv(a):
    s = "submittedDate" if a.sort == "date" else "relevance"
    txt = get(f"https://export.arxiv.org/api/query?search_query={arxiv_consulta(a.query)}&max_results={a.n}&sortBy={s}&sortOrder=descending", accept="application/atom+xml")
    ns = {"a": "http://www.w3.org/2005/Atom"}
    return [rec(re.sub(r"\s+", " ", e.findtext("a:title", "", ns)), e.findtext("a:id", "", ns), (e.findtext("a:published", "", ns) or "")[:10])
            for e in ET.fromstring(txt).findall("a:entry", ns)]


def c_hf(a):
    if a.kind == "papers":
        d = jget(f"https://huggingface.co/api/papers/search?q={q(a.query)}&limit={a.n}")
        recs = []
        for x in d if isinstance(d, list) else d.get("papers", []):
            p = x.get("paper", x)
            recs.append(rec(p.get("title", ""), f"https://huggingface.co/papers/{p.get('id', '')}", (p.get("publishedAt") or "")[:10], f"{p.get('upvotes', 0)} votos"))
        return recs
    sort = {"recent": "lastModified", "likes": "likes", "downloads": "downloads"}[a.sort]
    d = jget(f"https://huggingface.co/api/{a.kind}?search={q(a.query)}&sort={sort}&direction=-1&limit={a.n}")
    pref = "" if a.kind == "models" else "datasets/"
    return [rec(x.get("id", ""), f"https://huggingface.co/{pref}{x.get('id', '')}", (x.get("lastModified") or x.get("createdAt") or "")[:10],
                f"{x.get('likes', 0)} likes", f"{x.get('downloads', 0)} downloads") for x in d]


# ---------- código e perguntas ----------
def c_github_repos(a):
    qq = a.query + (f" pushed:>{a.pushed_after}" if a.pushed_after else "")
    d = jget(f"https://api.github.com/search/repositories?q={q(qq)}&sort={a.sort}&per_page={a.n}")
    return [rec(r["full_name"], r["html_url"], r["pushed_at"][:10], f"{r['stargazers_count']} estrelas", (r.get("description") or "")[:140]) for r in d["items"]]


def c_github_issues(a):
    qq = a.query if re.search(r"\bis:(issue|pr|pull-request)\b", a.query) else a.query + " is:issue"  # exigido com token
    d = jget(f"https://api.github.com/search/issues?q={q(qq)}&sort=reactions&per_page={a.n}")
    return [rec(i["title"], i["html_url"], i["created_at"][:10], f"{i['comments']} comentários", i["state"]) for i in d["items"]]


def c_stackexchange(a):
    d = jget(f"https://api.stackexchange.com/2.3/search/advanced?q={q(a.query)}&site={a.site}&pagesize={a.n}&order=desc&sort=votes")
    return [rec(html.unescape(i["title"]), i["link"], datetime.fromtimestamp(i["creation_date"], timezone.utc).strftime("%Y-%m-%d"),
                f"{i['score']} votos", "respondida" if i.get("is_answered") else "sem resposta aceita") for i in d["items"]]


def c_wikipedia(a):
    d = jget(f"https://{a.lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch={q(a.query)}&format=json&srlimit={a.n}")
    return [rec(i["title"], f"https://{a.lang}.wikipedia.org/wiki/{q(i['title'].replace(' ', '_'))}", i.get("timestamp", "")[:10],
                "", re.sub(r"<[^>]+>", "", i.get("snippet", ""))) for i in d["query"]["search"]]


# ---------- small web ----------
def c_marginalia(a):
    key = os.environ.get("MARGINALIA_KEY") or "public"
    try:
        d = jget(f"https://api2.marginalia-search.com/search?query={q(a.query)}&count={a.n}", headers={"API-Key": key}, timeout=25, tries=3)
    except urllib.error.HTTPError as e:
        if e.code == 429:
            raise RuntimeError("Marginalia 429 (a chave 'public' estoura o limite por minuto). Espere 1 min, defina MARGINALIA_KEY (grátis por e-mail, uso não comercial) "
                               "ou use `mwmbl`/`wiby`.")
        raise
    return [rec(r.get("title", ""), r["url"], "", "", re.sub(r"\s+", " ", (r.get("description") or ""))[:140]) for r in d.get("results", []) if r.get("url")]


def mwmbl_registros(d, n):
    def partes(x):
        if isinstance(x, list):
            return "".join(p.get("value", "") if isinstance(p, dict) else str(p) for p in x)
        return str(x or "")
    itens = d if isinstance(d, list) else d.get("results", [])
    return [rec(partes(r.get("title")), r.get("url", ""), "", "", re.sub(r"\s+", " ", partes(r.get("extract")))[:140]) for r in itens[:n] if r.get("url")]


def c_mwmbl(a):
    return mwmbl_registros(jget(f"https://mwmbl.org/api/v1/search?s={q(a.query)}", tries=3), a.n)  # sem barra final: funciona (testado 2026-12-05)


def c_wiby(a):
    d = jget(f"https://wiby.me/json/?q={q(a.query)}", tries=3)
    return [rec(r.get("Title", ""), r.get("URL", ""), "", "", re.sub(r"\s+", " ", r.get("Snippet", "") or r.get("Description", ""))[:140]) for r in (d if isinstance(d, list) else [])]


def telegram_registros(h, canal, n):
    recs = []
    for bloco in re.split(r'(?=<div class="tgme_widget_message_wrap)', h)[1:]:
        post = re.search(r'data-post="([^"]+)"', bloco)
        texto = re.search(r'<div class="tgme_widget_message_text[^>]*>(.*?)</div>', bloco, re.S)
        dt = re.search(r'<time[^>]+datetime="([^"]+)"', bloco)
        views = re.search(r'tgme_widget_message_views">([^<]+)<', bloco)
        if post and texto:
            recs.append(rec(re.sub(r"\s+", " ", limpa_html(texto.group(1)))[:160], f"https://t.me/{post.group(1)}", (dt.group(1) if dt else "")[:10], (views.group(1) + " views") if views else ""))
    return recs[-n:][::-1]  # os mais recentes primeiro


def c_telegram(a):
    canal = re.sub(r"^(https?://)?t\.me/(s/)?", "", a.canal).strip("/@")
    h = get(f"https://t.me/s/{q(canal)}" + (f"?q={q(a.q)}" if a.q else ""), accept="text/html", tries=2)
    if "tgme_widget_message" not in h:
        raise RuntimeError("canal sem pré-visualização web (nem todo canal público tem t.me/s/) ou nome errado")
    return telegram_registros(h, canal, a.n)


def c_itunes_podcast(a):
    d = jget(f"https://itunes.apple.com/search?term={q(a.query)}&media=podcast&limit={a.n}&country={a.country}")
    recs = []
    for x in d.get("results", []):
        extra = f"feed: {x.get('feedUrl', '-')}"
        if a.transcripts and x.get("feedUrl"):
            st, h, t = _corpo_texto(x["feedUrl"], "application/rss+xml,*/*", timeout=20)
            extra += f" | <podcast:transcript> no feed: {len(re.findall(r'<podcast:transcript', t))}" if st == 200 else " | feed não abriu"
        recs.append(rec(x.get("collectionName", ""), x.get("collectionViewUrl", ""), (x.get("releaseDate") or "")[:10], x.get("primaryGenreName", ""), extra))
    return recs


# ---------- certificados e WordPress ----------
def c_crtsh(a):
    d = jget(f"https://crt.sh/?q=%25.{q(a.domain)}&output=json&exclude=expired", timeout=90, tries=2)
    nomes = sorted({n.strip() for x in d for n in x.get("name_value", "").split("\n") if n.strip() and not n.startswith("*")})
    return [rec(n, "https://" + n) for n in nomes]


def c_wp(a):
    base = a.site if "://" in a.site else "https://" + a.site
    base = base.rstrip("/")
    d = jget(f"{base}/wp-json/wp/v2/{a.kind}?per_page={a.n}&_fields=id,date,modified,link,title,excerpt" + (f"&search={q(a.search)}" if a.search else ""), tries=2)
    if not isinstance(d, list):
        raise RuntimeError("a REST do WordPress respondeu em outro formato (desligada ou protegida): pare e registre como lacuna")
    return [rec(html.unescape((x.get("title") or {}).get("rendered", "")), x.get("link", ""), (x.get("modified") or x.get("date") or "")[:10], "",
                re.sub(r"\s+", " ", limpa_html((x.get("excerpt") or {}).get("rendered", "")))[:120]) for x in d]


def build():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add(name, fn, *args, **opts):
        p = sub.add_parser(name)
        for arg in args:
            p.add_argument(arg)
        p.add_argument("--n", type=int, default=10)
        p.add_argument("--json", action="store_true")
        for flag, kw in opts.items():
            p.add_argument("--" + flag.replace("_", "-"), **kw)
        p.set_defaults(fn=fn)

    add("hn", c_hn, "query", sort={"default": "pop"}, tags={"default": "story"}, days={"type": int, "default": 0})
    add("reddit-sub", c_reddit_sub, "sub", dias={"type": int, "default": 30})
    add("reddit-search", c_reddit_search, "query", sub={"default": ""}, dias={"type": int, "default": 30}, so_titulo={"action": "store_true"})
    add("reddit-thread", c_reddit_thread, "post", chars={"type": int, "default": 600})
    add("wayback-cdx", c_wayback_cdx, "pattern", mime={"default": ""}, to={"default": ""}, match={"default": "auto", "choices": ["auto", "exact", "prefix", "host", "domain"]},
        collapse={"default": "urlkey"}, status={"default": "200"}, pages={"action": "store_true"}, **{"from": {"default": ""}})
    add("wayback-avail", c_wayback_avail, "url")
    add("cc-index", c_cc_index, "pattern", crawl={"default": ""}, filter={"default": ""})
    add("cc-fetch", c_cc_fetch, "url", crawl={"default": ""}, chars={"type": int, "default": 1500})
    add("openalex", c_openalex, "query", sort={"default": "cited"}, **{"from": {"default": ""}})
    add("crossref", c_crossref, "query")
    add("arxiv", c_arxiv, "query", sort={"default": "date"})
    add("hf", c_hf, "query", kind={"default": "models", "choices": ["models", "datasets", "papers"]}, sort={"default": "recent", "choices": ["recent", "likes", "downloads"]})
    add("github-repos", c_github_repos, "query", sort={"default": "updated"}, pushed_after={"default": ""})
    add("github-issues", c_github_issues, "query")
    add("stackexchange", c_stackexchange, "query", site={"default": "stackoverflow"})
    add("wikipedia", c_wikipedia, "query", lang={"default": "pt"})
    add("marginalia", c_marginalia, "query")
    add("mwmbl", c_mwmbl, "query")
    add("wiby", c_wiby, "query")
    add("telegram", c_telegram, "canal", q={"default": ""})
    add("itunes-podcast", c_itunes_podcast, "query", country={"default": "BR"}, transcripts={"action": "store_true"})
    add("feeds", c_feeds, "url")
    add("sitemap", c_sitemap, "domain")
    add("probe", c_probe, "url", js={"type": int, "default": 0}, leve={"action": "store_true"})
    add("mdfetch", c_mdfetch, "url", save={"default": ""}, full={"action": "store_true"})
    add("crtsh", c_crtsh, "domain")
    add("wp", c_wp, "site", kind={"default": "posts", "choices": ["posts", "pages"]}, search={"default": ""})
    return ap


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    ok(reddit_id("https://www.reddit.com/r/x/comments/1t8xp6w/titulo/") == "1t8xp6w" and reddit_id("t3_abc") == "abc", "reddit_id aceita URL e t3_")
    arv = [{"kind": "t1", "data": {"author": "a", "score": 5, "body": "oi", "replies": {"data": {"children": [
        {"kind": "t1", "data": {"author": "b", "score": 1, "body": "resposta", "replies": ""}}, {"kind": "more", "data": {}}]}}}},
           {"kind": "t1", "data": {"author": "c", "score": 0, "body": "[deleted]"}}]
    ok(achatar_comentarios(arv) == [(0, "a", 5, "oi"), (1, "b", 1, "resposta")], "achatar_comentarios segue respostas e pula apagados")
    try:
        get("file:///C:/Windows/win.ini")
        ok(False, "file:// devia ser recusado")
    except ValueError:
        ok(True, "get recusa file://")
    for u in ("http://localhost:8888/", "http://127.0.0.1/x", "http://192.168.0.5/", "http://[::1]/"):
        try:
            fetch(u, tries=1)
            ok(False, f"{u} devia ser recusado")
        except ValueError:
            pass
    ok(True, "get recusa localhost, 127.0.0.1, rede privada e ::1 (SSRF)")
    ok(arxiv_consulta("retrieval augmented generation") == "all:retrieval+AND+all:augmented+AND+all:generation", "arxiv: várias palavras viram AND de all:")
    p = cdx_params("example.com/*", 5)
    ok("url=example.com%2F%2A" in p and "matchType" not in p and "collapse=urlkey" in p and "filter=statuscode:200" in p and "limit=5" in p, f"cdx: padrão com * sem matchType ({p[:60]}...)")
    p = cdx_params("example.com/*", 5, match="domain", collapse="timestamp:6", status="any", mime="application/pdf")
    ok("url=example.com&matchType=domain" in p and "collapse=timestamp:6" in p and "filter=statuscode" not in p and "mimetype:application/pdf" in p, "cdx: matchType, collapse, status any, mime")
    ok("showNumPages=true" in cdx_params("a.com", 5, pages=True), "cdx: --pages")
    rows = [["original", "timestamp", "mimetype", "statuscode", "digest"], ["http://a.com/x", "20240115101010", "text/html", "200", "ABCDEFGHIJ"], ["http://a.com/" + "x" * 3000, "20240115101010", "text/html", "200", "ZZ"]]
    rs = cdx_registros(rows)
    ok(len(rs) == 2 and rs[0]["url"] == "https://web.archive.org/web/20240115101010id_/http://a.com/x" and "omitidas" in rs[1]["title"], "cdx: saída curta, link id_, URL gigante descartada")
    gz = gzip.compress(b'<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://a.com/1</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://a.com/2</loc></url></urlset>')
    tipo, itens = sitemap_urls(gz)
    ok(tipo == "urlset" and itens[0] == ("https://a.com/1", "2026-12-01", False), "sitemap: .xml.gz e lastmod")
    tipo, itens = sitemap_urls(b'<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://a.com/news.xml</loc><lastmod>2026-12-02</lastmod></sitemap></sitemapindex>')
    ok(tipo == "index" and itens == [("https://a.com/news.xml", "2026-12-02")], "sitemap: índice por <sitemapindex>, não pela extensão")
    html_ex = ('<html><head><meta name="generator" content="WordPress 6.5"><meta property="og:title" content="T &amp; U"><link rel="alternate" type="application/rss+xml" href="/feed">'
               '<script type="application/ld+json">{"@type":"NewsArticle","headline":"Manchete","datePublished":"2026-12-01T10:00:00"}</script>'
               '<script id="__NEXT_DATA__" type="application/json">{"buildId":"abc","page":"/x","props":{"pageProps":{"a":1}}}</script></head>'
               '<body><a href="/wp-json/wp/v2/posts">x</a><script>fetch("/api/v2/items")</script></body></html>')
    tit = [x["title"] for x in analisar_pagina(html_ex, "https://s.com/p")]
    ok("__NEXT_DATA__" in tit and "JSON-LD NewsArticle" in tit and "og:title" in tit and "generator" in tit and any("dica de endpoint" in x for x in tit) and any("rss" in x for x in tit),
       f"probe: NEXT_DATA, JSON-LD, OG, generator, feed e dica de endpoint ({len(tit)} achados)")
    tg = ('<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="canal/12"><div class="tgme_widget_message_text js-message_text">Olá <b>mundo</b></div>'
          '<span class="tgme_widget_message_views">1.2K</span><time datetime="2026-12-03T10:00:00+00:00"></time></div></div>')
    r = telegram_registros(tg, "canal", 5)
    ok(r and r[0]["url"] == "https://t.me/canal/12" and r[0]["title"] == "Olá mundo" and r[0]["date"] == "2026-12-03", "telegram: parser de mensagens")
    mw = [{"title": [{"value": "Gopher "}, {"value": "RFC"}], "url": "https://x.org", "extract": [{"value": "protocolo"}]}]
    ok(mwmbl_registros(mw, 5)[0]["title"] == "Gopher RFC", "mwmbl: título em partes")
    warc = b"WARC/1.0\r\nWARC-Type: response\r\n\r\nHTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<html><body><p>Corpo da p\xc3\xa1gina</p></body></html>"
    w, hl, corpo = parse_warc(warc, 100)
    ok(hl == "HTTP/1.1 200 OK" and corpo == "Corpo da página", "cc-fetch: parser de registro WARC")
    ns = argparse.Namespace(n=5, json=True)
    import contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        out([], ns)
    ok(buf.getvalue() == "", "--json sem resultados não imprime '(sem resultados)' no meio do JSON")
    ok(html.unescape("&quot;x&quot;") == '"x"', "entidades HTML desfeitas (Stack Exchange)")
    b = build()
    ok(all(c in b._subparsers._group_actions[0].choices for c in ("probe", "mdfetch", "cc-fetch", "crtsh", "wp", "hf", "telegram", "itunes-podcast", "mwmbl")), "subcomandos novos registrados")
    print("selftest free_sources:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    a = build().parse_args()
    try:
        r = a.fn(a)
        if r is not None:
            out(r, a)
        return 0
    except Exception as e:
        print(f"FALHOU {a.cmd}: {type(e).__name__}: {str(e)[:300]}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
