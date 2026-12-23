"""Funções comuns dos scripts do estudo (só biblioteca padrão): UTF-8, gravação atômica, trava de arquivo,
validação de id e de URL. Não é um comando: é importado por budget.py, kb.py, jev_hook.py, jev_tools.py e free_sources.py."""
import ipaddress, os, re, sys, tempfile, time, unicodedata
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit


HOME_CC = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")


def config():
    """~/.claude/estudo.json, escrito pelo instalador: {"base", "nome", "ferramentas": [mcps instalados], "extras": [...]}."""
    try:
        import json
        d = json.loads((HOME_CC / "estudo.json").read_text(encoding="utf-8-sig"))
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def raiz_base():
    """Pasta da base de conhecimento: variável PESQUISA_KB_ROOT, depois estudo.json, depois a pasta do usuário."""
    return Path(os.environ.get("PESQUISA_KB_ROOT") or config().get("base") or Path.home() / "base-de-conhecimento")


def chave_salva(nome):
    """Chave que a pessoa digitou na Central de contas (~/.claude/estudo-chaves.json). Nunca imprima o valor."""
    try:
        import json
        return str(json.loads((HOME_CC / "estudo-chaves.json").read_text(encoding="utf-8-sig")).get(nome) or "")
    except (OSError, ValueError, AttributeError):
        return ""


def comando_python():
    """Caminho deste Python que roda igual no Git Bash e no PowerShell: sem aspas (no PowerShell, comando só entre
    aspas é impresso em vez de executado). Com espaço no caminho, usa o nome curto do Windows."""
    p = sys.executable
    if os.name == "nt" and re.search(r"[^\w:\\/.~-]", p):
        import ctypes
        b = ctypes.create_unicode_buffer(1024)
        if ctypes.windll.kernel32.GetShortPathNameW(p, b, 1024): p = b.value
        casa = Path.home()  # sem nome curto neste disco: "~/..." dispensa aspas nos dois terminais
        if " " in p and p.lower().startswith(str(casa).lower() + "\\") and " " not in p[len(str(casa)):] \
                and (os.environ.get("HOMEDRIVE", "") + os.environ.get("HOMEPATH", "")).lower() in ("", str(casa).lower()):
            p = "~" + p[len(str(casa)):]
    p = p.replace("\\", "/")
    return p if not re.search(r"[\s()&;']", p) else f'"{p}"'


def utf8_console():
    """No Windows o padrão é cp1252: sem isto, stdout e stderr corrompem os acentos."""
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass


def ler_texto(p):
    """Lê texto aceitando BOM (comum no PowerShell 5.1)."""
    return Path(p).read_text(encoding="utf-8-sig", errors="replace")


def gravar_atomico(p, texto):
    """Grava em arquivo temporário e troca de nome: nunca deixa o arquivo pela metade."""
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix=f".{p.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(texto)
        for i in range(30):  # no Windows, antivírus ou sincronização de nuvem podem segurar o arquivo por instantes
            try:
                os.replace(tmp, p)
                break
            except PermissionError:
                if i == 29:
                    raise
                time.sleep(0.05 * (i + 1))
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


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
