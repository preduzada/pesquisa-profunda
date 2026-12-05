"""Funções comuns dos scripts da pesquisa-profunda (só biblioteca padrão): UTF-8, JSONL tolerante, gravação atômica, trava de arquivo,
validação de id e de URL, números e datas. Não é um comando: é importado pelos outros scripts. `--selftest` roda testes offline."""
import ipaddress, json, os, re, sys, tempfile, time, unicodedata
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit


def utf8_console():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass


def ler_texto(p):
    """Lê texto aceitando BOM (comum no PowerShell 5.1)."""
    return Path(p).read_text(encoding="utf-8-sig", errors="replace")


def ler_jsonl(p):
    """Lê JSONL. Linha quebrada é avisada no stderr e ignorada, sem derrubar a base."""
    p = Path(p)
    if not p.exists():
        return []
    out = []
    for n, l in enumerate(ler_texto(p).splitlines(), 1):
        if not l.strip():
            continue
        try:
            r = json.loads(l)
        except ValueError:
            print(f"aviso: {p.name} linha {n} ilegível, ignorada (cópia em {p.name}.ilegiveis)", file=sys.stderr)
            try:
                ileg = p.with_name(p.name + ".ilegiveis")
                if not ileg.exists() or l not in ileg.read_text(encoding="utf-8", errors="replace").splitlines():
                    with open(ileg, "a", encoding="utf-8") as g:
                        g.write(l + "\n")
            except OSError:
                pass
            continue
        if isinstance(r, dict):
            out.append(r)
    return out


def gravar_atomico(p, texto):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix=f".{p.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(texto)
        for i in range(30):  # no Windows, leitor, antivírus ou sincronização de nuvem podem segurar o arquivo
            try:
                os.replace(tmp, p)
                break
            except PermissionError:
                if i == 29:
                    raise SystemExit(f"não consegui gravar {p}: arquivo em uso por outro programa. Tente de novo.")
                time.sleep(0.05 * (i + 1))
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def gravar_jsonl(p, regs):
    gravar_atomico(p, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in regs))


def anexar_jsonl(p, reg):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    falta_nl = False
    if p.exists() and p.stat().st_size:
        with open(p, "rb") as f:
            f.seek(-1, os.SEEK_END)
            falta_nl = f.read(1) != b"\n"
    with open(p, "a", encoding="utf-8", newline="\n") as f:
        f.write(("\n" if falta_nl else "") + json.dumps(reg, ensure_ascii=False) + "\n")


@contextmanager
def trava(pasta, nome=".trava", espera=20, velha=60, fatal=True):
    """Trava por arquivo, para chamadas em paralelo não perderem contagem nem duplicarem ids.
    fatal=False levanta TimeoutError (para hooks, que não podem sair com SystemExit)."""
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    lock = pasta / nome
    fim = time.time() + espera
    while True:
        try:
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
            break
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime > velha:  # trava esquecida por um processo que morreu
                    lock.unlink()
                    continue
            except OSError:
                continue
            if time.time() > fim:
                msg = f"ocupado por outro comando ({lock}). Tente de novo; se persistir, apague esse arquivo."
                if fatal:
                    sys.exit(msg)
                raise TimeoutError(msg)
            time.sleep(0.05)
    try:
        yield
    finally:
        try:
            lock.unlink()
        except OSError:
            pass


def frontmatter(texto):
    m = re.match(r"﻿?---\r?\n(.*?)\r?\n---", texto, re.S)
    d = {}
    for l in (m.group(1).splitlines() if m else []):
        if ":" in l:
            k, v = l.split(":", 1)
            d[k.strip()] = v.strip()
    return d, (m.end() if m else 0)


def pasta_usuario():
    """Pasta da skill no perfil do usuário (cotas e contadores valem para a conta, não para um projeto)."""
    return Path(os.environ.get("CLAUDE_CONFIG_DIR") or (Path.home() / ".claude")) / "pesquisa-profunda"


def id_seguro(s, rotulo="id"):
    """Id de sessão/serviço vira parte de nome de arquivo: só letras, números, _ e -. Evita escrever fora da pasta."""
    if not isinstance(s, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", s):
        sys.exit(f"{rotulo} inválido: use só letras, números, _ e - (até 64 caracteres)")
    return s


def fold(t):
    """Minúsculas sem acento, mantendo o MESMO comprimento do texto original (posições valem no original)."""
    out = []
    for c in t:
        d = unicodedata.normalize("NFKD", c)
        b = d[0] if d and ord(d[0]) < 128 else c
        b = b.lower()
        out.append(b if len(b) == 1 else c)
    return "".join(out)


def url_http_publica(url):
    """Só http(s) e nunca máquina local/rede privada (um robots.txt ou página não pode mandar a skill ler file:// nem o SearXNG).
    PESQUISA_PERMITIR_LOCAL=1 libera (só para os testes automáticos)."""
    p = urlsplit(url.strip())
    if p.scheme.lower() not in ("http", "https"):
        raise ValueError("só http(s)")
    host = (p.hostname or "").lower()
    if not host:
        raise ValueError("URL sem host")
    if os.environ.get("PESQUISA_PERMITIR_LOCAL") == "1":
        return url
    if host == "localhost" or host.endswith((".localhost", ".local", ".internal")):
        raise ValueError("endereço local recusado")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_unspecified:
            raise ValueError("endereço local recusado")
    except ValueError as e:
        if "recusado" in str(e):
            raise
    return url


MESES = {"janeiro": 1, "jan": 1, "january": 1, "fevereiro": 2, "fev": 2, "february": 2, "feb": 2, "marco": 3, "mar": 3, "march": 3,
         "abril": 4, "abr": 4, "april": 4, "apr": 4, "maio": 5, "may": 5, "junho": 6, "jun": 6, "june": 6, "julho": 7, "jul": 7, "july": 7,
         "agosto": 8, "ago": 8, "august": 8, "aug": 8, "setembro": 9, "set": 9, "september": 9, "sep": 9, "outubro": 10, "out": 10, "october": 10, "oct": 10,
         "novembro": 11, "nov": 11, "november": 11, "dezembro": 12, "dez": 12, "december": 12, "dec": 12}


def numero_norm(n):
    """Normaliza número BR/EN para comparar: 1.299,90 == 1,299.90 == 1299.9; 05 == 5."""
    if "," in n and "." in n:
        dec = "," if n.rfind(",") > n.rfind(".") else "."
        n = n.replace("." if dec == "," else ",", "").replace(dec, ".")
    elif "," in n or "." in n:
        sep = "," if "," in n else "."
        partes = n.split(sep)
        if len(partes) > 2 or (len(partes[-1]) == 3 and 1 <= len(partes[0]) <= 3 and partes[0] != "0"):
            n = "".join(partes)  # milhar
        else:
            n = ".".join(partes)  # decimal
    if "." in n:
        n = n.rstrip("0").rstrip(".")
    if n.startswith("."):
        return "0" + n
    return n.lstrip("0") or "0"


def numeros(t, meses=True):
    """Conjunto de números normalizados de um texto. Com meses=True, 'dezembro'/'dec' também contam como 12
    ('5 de dezembro de 2026' casa com '2026-12-05')."""
    s = {numero_norm(n) for n in re.findall(r"\d+(?:[.,]\d+)*", t)}
    if meses:
        for w in re.findall(r"[a-z]+", fold(t)):
            if len(w) >= 4 and w in MESES:  # só nomes inteiros: "set", "out", "may", "mar" são palavras comuns
                s.add(str(MESES[w]))
    return s


def pasta_estado():
    """Estado de sessão do Jev e dos hooks: JEV_HOME, senão a pasta da skill no perfil do usuário."""
    return Path(os.environ["JEV_HOME"]) if os.environ.get("JEV_HOME") else pasta_usuario()


def selftest():
    import tempfile
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    ok(fold("Ação é ÓTIMA — ß") == "acao e otima — ß" and len(fold("Ação")) == 4, "fold: sem acento, mesmo comprimento")
    ok(numeros("1.299,90") == numeros("1,299.90") == {"1299.9"} and numeros("05") == {"5"}, "numeros: BR/EN e zero à esquerda")
    ok(numeros("5 de dezembro de 2026") == numeros("2026-12-05"), "numeros: nome do mês = número do mês")
    for u in ("file:///x", "ftp://a.com", "http://localhost/", "http://10.0.0.1/"):
        try:
            url_http_publica(u)
            ok(False, f"{u} devia ser recusado")
        except ValueError:
            pass
    ok(url_http_publica("https://example.com/a") == "https://example.com/a", "url pública passa; file/ftp/local recusados")
    with tempfile.TemporaryDirectory() as t:
        gravar_atomico(Path(t) / "a.txt", "olá")
        ok((Path(t) / "a.txt").read_text(encoding="utf-8") == "olá" and not list(Path(t).glob("*.tmp")), "gravar_atomico sem sobras")
        with trava(t, ".l", espera=1):
            try:
                with trava(t, ".l", espera=0.2, fatal=False):
                    ok(False, "trava ocupada devia estourar")
            except TimeoutError:
                ok(True, "trava ocupada: TimeoutError (fatal=False)")
        with trava(t, ".l", espera=1):
            ok(True, "trava liberada depois do uso")
    print("selftest _comum:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


if __name__ == "__main__":
    utf8_console()
    sys.exit(selftest() if "--selftest" in sys.argv else print("módulo de apoio; use --selftest") or 0)
