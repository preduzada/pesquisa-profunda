#!/usr/bin/env python
"""Instalador do /estudo e das aulas da S✰phia (Windows). Tudo na pasta do usuário: nunca pede administrador.

  instalar.py diagnostico            olha o PC sem mudar nada e diz o que dá para usar (JSON)
  instalar.py instalar --escolhas A  instala conforme as respostas (A = caminho de um JSON); pode repetir: continua de onde parou
  instalar.py contas [gemini ...]    abre a página local onde a pessoa cola as chaves (nunca no chat)
  instalar.py login-claude           abre a página de login do Claude para as respostas escritas da aula
  instalar.py video                  mostra o vídeo de apresentação das aulas
  instalar.py testar                 usa cada ferramenta de verdade e diz o que passou
  instalar.py consertar              refaz só o que falhou no último teste
  instalar.py atualizar              baixa a versão nova e reinstala, sem apagar aulas, estudos nem chaves
  instalar.py atalho                 põe a S✰phia no Menu Iniciar (rode pelo terminal do app, não pela ferramenta de comando)
  instalar.py remover [--tudo]       desfaz a instalação; --tudo apaga também chaves e aulas (a base de estudos fica sempre)

escolhas: {"nome": "Ana", "aulas": true, "contas": ["gemini","brave","jev"], "plano": "pro"}   ("" em nome = sem nome)
Só biblioteca padrão. Chave e senha nunca são impressas nem passam por linha de comando.
"""
import concurrent.futures as cf
import functools, hashlib, json, os, platform, re, shutil, subprocess, sys, time, urllib.error, urllib.request, zipfile
from pathlib import Path

for s in (sys.stdout, sys.stderr):
    try: s.reconfigure(encoding="utf-8", line_buffering=True)
    except Exception: pass

AQUI = Path(__file__).resolve().parent
REPO = AQUI.parent
CC = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
RAIZ = CC / "estudo"
SOPHIA = Path(os.environ.get("VOZ_DIR") or CC / "sophia")
APP = SOPHIA / "app"
CFG, CHAVES, ESTADO = CC / "estudo.json", CC / "estudo-chaves.json", RAIZ / "estado.json"
WIN = os.name == "nt"
PY = Path(sys.executable)
ZIP_REPO = "https://codeload.github.com/preduzada/pesquisa-profunda/zip/refs/heads/main"
SEM_JANELA = {"creationflags": 0x08000000} if WIN else {}

CURL = next((c for c in (str(Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32/curl.exe"), shutil.which("curl")) if c and Path(c).exists()), None)
NODE = "24.24.0"
NODE_SOMA = {"x64": "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc", "arm64": "e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f"}
# versões fixas e conferidas: nada de @latest, que rodaria código novo sem revisão
# nem as peças internas delas: nada publicado depois desta data entra (evita surpresa e pacote sequestrado)
CORTE = "2026-12-22T00:00:00Z"
PIP = ["edge-tts==7.4.2", "yt-dlp==2026.12.12", "typesafe-sdk==0.7.5"]
FERR_PY = {
    "fetch": ("mcp-server-fetch==2026.12.18", "mcp-server-fetch"),
    "youtube": ("https://github.com/jkawamoto/mcp-youtube-transcript/archive/1afa2d2f9cbb7a2b42a0ea03a89550ac48be8da7.zip#egg=mcp-youtube-transcript", "mcp-youtube-transcript"),
    "xearch": ("https://github.com/overtimepog/xearch-mcp/archive/94bf3cc3afca6ecf515c8b8053ad398041605b84.zip#egg=xearch-mcp", "xearch-mcp"),
}
FERR_NODE = {"reddit": ("reddit-mcp-server", "2.0.3", None), "brave-search": ("@brave/brave-search-mcp-server", "2.1.4", "BRAVE_API_KEY"),
             "jev": ("@jkudish/jev-mcp", "0.14.7", "TYPESAFE_API_KEY")}
CONTA_FERR = {"brave": "brave-search", "jev": "jev"}
EXA = {"type": "http", "url": "https://mcp.exa.ai/mcp"}


# ---------- utilidades ----------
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


def ler(p, pad=None):
    try: return json.loads(Path(p).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError): return pad


def ler_da_pessoa(p):
    """Arquivo que é da pessoa: se existe e não dá para ler, para tudo. Nunca trata como vazio (seria apagar o que é dela)."""
    p = Path(p)
    if not p.exists(): return {}
    for vez in range(5):
        d = ler(p)
        if isinstance(d, dict): return d
        time.sleep(0.4)
    raise RuntimeError(f"não consegui ler {p.name}; não mudei nada nele")


def copia_de_seguranca(p):
    """Uma cópia do original, feita antes da primeira mudança e nunca sobrescrita."""
    c = RAIZ / f"{Path(p).name.lstrip('.')}.antes"
    if Path(p).exists() and not c.exists(): c.parent.mkdir(parents=True, exist_ok=True); shutil.copy(p, c)


def gravar(p, d):
    p = Path(p); p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
    for vez in range(8):  # antivírus ou outro programa pode estar segurando o arquivo por um instante
        try: os.replace(tmp, p); return
        except PermissionError:
            if vez == 7: tmp.unlink(missing_ok=True); raise
            time.sleep(0.25)


def diz(*a): print(*a, flush=True)


def ambiente(**extra):
    """Rede de empresa: usa os certificados do Windows e o proxy configurado nele. Pastas de tudo dentro de ~/.claude/estudo."""
    e = dict(os.environ)
    # a sessão do Claude que me chamou não pode vazar para os programas que eu abro
    for k in list(e):
        if re.match(r"CLAUDECODE$|CLAUDE_CODE_(?!GIT_BASH)|CLAUDE_AGENT_|CLAUDE_EFFORT$|CLAUDE_PID$|VIRTUAL_ENV$|PYTHON(HOME|PATH)$", k): del e[k]
    e.update(UV_PYTHON_INSTALL_DIR=str(RAIZ / "python"), UV_TOOL_DIR=str(RAIZ / "tools"), UV_TOOL_BIN_DIR=str(RAIZ / "bin"), UV_CACHE_DIR=str(RAIZ / "cache"),
             UV_PYTHON_PREFERENCE="only-managed", UV_NO_CONFIG="1", UV_SYSTEM_CERTS="1", UV_NATIVE_TLS="1", NODE_USE_SYSTEM_CA="1", PYTHONUTF8="1",
             npm_config_cache=str(RAIZ / "cache" / "npm"), npm_config_update_notifier="false", npm_config_fund="false", npm_config_audit="false")
    px = urllib.request.getproxies()
    if px.get("https") or px.get("http"):
        p = px.get("https") or px["http"]
        for k in ("HTTPS_PROXY", "HTTP_PROXY"): e.setdefault(k, p)
        e.setdefault("NO_PROXY", "localhost,127.0.0.1"); e["ELECTRON_GET_USE_PROXY"] = "1"; e["NODE_USE_ENV_PROXY"] = "1"
    e.update({k: str(v) for k, v in extra.items()})
    return e


def rodar(cmd, prazo=600, cwd=None, env=None, entrada=None):
    """(ok, saída). Programa barrado pelo Windows vira 'BLOQUEADO'."""
    try:
        r = subprocess.run([str(c) for c in cmd], cwd=cwd, env=env or ambiente(), capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=prazo, input=entrada, **({} if entrada is not None else {"stdin": subprocess.DEVNULL}), **SEM_JANELA)
        return r.returncode == 0, ((r.stdout or "") + (r.stderr or "")).strip()
    except subprocess.TimeoutExpired: return False, f"passou de {prazo} s"
    except OSError as e:
        w = getattr(e, "winerror", None)
        return False, f"BLOQUEADO pelo Windows ({w})" if w in (5, 225, 577, 1260, 4551) else str(e)


def baixar(url, destino, sha=None, prazo=300):
    """curl do Windows primeiro (usa os certificados e o proxy do sistema); urllib de reserva."""
    destino = Path(destino); destino.parent.mkdir(parents=True, exist_ok=True)
    curl = CURL
    ok, msg = rodar([curl, "-fsSL", "--retry", "3", "-o", destino, url], prazo) if curl else (False, "sem curl")
    if not ok:
        try:
            with urllib.request.urlopen(url, timeout=60) as r, open(destino, "wb") as f: shutil.copyfileobj(r, f)
        except Exception as e: raise RuntimeError(f"não baixou {url.split('/')[2]}: {msg[-120:] or e}")
    if sha and hashlib.sha256(destino.read_bytes()).hexdigest() != sha.lower():
        destino.unlink(); raise RuntimeError("o arquivo baixado não confere com o original")
    return destino


def certificados():
    """Empresa que inspeciona a rede troca os certificados dos sites: junta os do Windows num arquivo para as ferramentas em Python."""
    import base64, ssl
    f = RAIZ / "certificados.pem"
    try:
        pem = []
        for loja in ("ROOT", "CA"):
            for der, tipo, uso in ssl.enum_certificates(loja):
                if tipo == "x509_asn" and (uso is True or "1.3.6.1.5.5.7.3.1" in uso): pem.append(ssl.DER_cert_to_PEM_cert(der))
        ok, base = rodar([PY, "-c", "import certifi;print(certifi.where())"], 30)
        pub = Path(base.splitlines()[-1]).read_text(encoding="utf-8") if ok else ""
        if not pub: return None
        f.write_text(pub + "\n" + "\n".join(dict.fromkeys(pem)), encoding="utf-8"); return str(f)
    except (OSError, IndexError): return None


@functools.lru_cache(1)
def claude_exe():
    cand = [c for c in [os.environ.get("CLAUDE_CODE_EXECPATH"), shutil.which("claude.exe"), str(Path.home() / ".local/bin/claude.exe"), shutil.which("claude"), shutil.which("claude.cmd")] if c and Path(c).exists() and not str(c).lower().endswith(".ps1")]
    return next((c for c in dict.fromkeys(cand) if "Claude Code" in rodar([c, "--version"], 25)[1]), None)


def anotar(passo, ok, msg=""):
    d = ler(ESTADO, {}) or {}
    d.setdefault("passos", {})[passo] = {"ok": bool(ok), "msg": str(msg)[-300:], "em": time.strftime("%Y-%m-%d %H:%M:%S")}
    gravar(ESTADO, d)


def feito(passo): return bool(((ler(ESTADO, {}) or {}).get("passos", {}).get(passo) or {}).get("ok"))


# ---------- diagnóstico ----------
def politica():
    """Regras que a empresa pôs no Claude Code (registro ou arquivo). Só leitura; vale a fonte de maior autoridade."""
    pasta = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "ClaudeCode"
    def registro(raiz):
        import winreg
        try:
            with winreg.OpenKey(raiz, r"SOFTWARE\Policies\ClaudeCode") as h: return json.loads(winreg.QueryValueEx(h, "Settings")[0])
        except (OSError, ValueError): return {}
    def arquivos():
        d = {}
        for p in (pasta / "managed-settings.json", *sorted((pasta / "managed-settings.d").glob("*.json"))): d.update(ler(p, {}) or {})
        return d
    d = {}
    if WIN:
        import winreg
        d = registro(winreg.HKEY_LOCAL_MACHINE) or arquivos() or registro(winreg.HKEY_CURRENT_USER)
    d = dict(d) if isinstance(d, dict) else {}
    if (pasta / "managed-mcp.json").exists(): d["allowManagedMcpServersOnly"] = True
    return d


def alcanca(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "instalador"}), timeout=8) as r: return r.status < 500
    except urllib.error.HTTPError as e: return e.code not in (407, 502, 503)
    except Exception:
        ok, _ = rodar([CURL, "-sS", "-o", os.devnull, "-m", "8", url], 12); return ok


def diagnostico():
    if not WIN: return {"sistema": platform.system(), "serve": False, "motivo": "por enquanto só funciona em Windows"}
    sites = {"github": "https://codeload.github.com", "python": "https://pypi.org/simple/edge-tts/", "node": "https://nodejs.org/dist/index.json", "npm": "https://registry.npmjs.org/esbuild",
             "exa": "https://mcp.exa.ai/", "voz_microsoft": "https://speech.platform.bing.com/", "gemini": "https://generativelanguage.googleapis.com/", "janela_electron": "https://release-assets.githubusercontent.com/"}
    ps = "$c=Get-CimInstance Win32_ComputerSystem; @{dominio=$c.PartOfDomain; modo=[string]$ExecutionContext.SessionState.LanguageMode; mic=@(Get-CimInstance Win32_SoundDevice).Count} | ConvertTo-Json -Compress"
    with cf.ThreadPoolExecutor(12) as ex:
        rede = {n: ex.submit(alcanca, u) for n, u in sites.items()}
        f_ps = ex.submit(rodar, ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps], 25)
        cl = claude_exe(); f_auth = ex.submit(rodar, [cl, "auth", "status"], 25) if cl else None
        rede = {n: f.result() for n, f in rede.items()}
        ok, s = f_ps.result(); pc = {}
        try: pc = json.loads(s) if ok else {}
        except ValueError: pass
        auth = {}
        if f_auth:
            try: a = json.loads(f_auth.result()[1]); auth = {"logado": bool(a.get("loggedIn")), "plano": a.get("subscriptionType")}
            except ValueError: pass
    pol = politica()
    c = ler(CC / ".claude.json" if os.environ.get("CLAUDE_CONFIG_DIR") else Path.home() / ".claude.json", {}) or {}
    chaves = ler(CHAVES, {}) or {}
    skills = sorted(p.parent.name for p in (CC / "skills").glob("*/SKILL.md"))
    tem = {"claude_ajudante_logado": auth.get("logado", False), "gemini": bool(chaves.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY")), "brave": bool(chaves.get("BRAVE_API_KEY")) or "brave-search" in c.get("mcpServers", {}),
           "jev": bool(chaves.get("TYPESAFE_API_KEY") or os.environ.get("TYPESAFE_API_KEY"))}
    travas = []
    if pol.get("allowManagedMcpServersOnly") or "allowedMcpServers" in pol: travas.append("mcp: a empresa só aceita ferramentas da lista dela; a pesquisa usa a busca do próprio Claude")
    if pol.get("allowManagedPermissionRulesOnly"): travas.append("comandos: a empresa controla as permissões; os comandos automáticos do /estudo podem parar. Use o modo leve")
    if (pol.get("permissions") or {}).get("disableAutoMode") == "disable" or pol.get("disableAutoMode") == "disable": travas.append("modo_automatico: desligado pela empresa; o Claude vai pedir alguns OKs")
    if pc.get("modo") not in (None, "", "FullLanguage"): travas.append("powershell: modo restrito; o instalador não depende dele")
    for n, v in rede.items():
        if not v: travas.append(f"rede: {n} não abriu")
    livre = shutil.disk_usage(CC if CC.exists() else Path.home()).free // 2**20
    nav = next((n for n, ps_ in (("Edge", [r"Microsoft\Edge\Application\msedge.exe"]), ("Chrome", [r"Google\Chrome\Application\chrome.exe"])) for b in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA") for x in ps_ if (Path(os.environ.get(b, "C:/")) / x).exists()), None)
    serve_aula = rede["npm"] and rede["node"] or bool(shutil.which("node"))
    return {"sistema": f"Windows {platform.release()}", "serve": True, "pc_de_empresa": bool(pc.get("dominio")) or bool(pol), "travas": travas, "espaco_livre_mb": livre, "espaco_ok": livre > 1800,
            "navegador": nav, "som": bool(pc.get("mic")), "aulas_possiveis": bool(serve_aula and rede["voz_microsoft"] or serve_aula and rede["gemini"]), "contas_prontas": tem, "plano_claude": auth.get("plano"),
            "ja_instalado": {k: v["ok"] for k, v in ((ler(ESTADO, {}) or {}).get("passos") or {}).items()}, "skills_da_pessoa": skills,
            "mcps_da_pessoa": sorted(c.get("mcpServers", {})), "pesquisa_profunda_antiga": "pesquisa-profunda" in skills}


# ---------- passos ----------
def p_node():
    """Usa o Node que já existe (se for novo o bastante); senão, um portátil só nosso."""
    achado = shutil.which("node")
    if achado:
        ok, v = rodar([achado, "--version"], 20)
        m = re.match(r"v(\d+)\.(\d+)", v)
        if ok and m and (int(m[1]), int(m[2])) >= (22, 15) and (Path(achado).parent / "node_modules/npm/bin/npm-cli.js").exists(): return achado
    arq = "arm64" if "ARM" in platform.machine().upper() else "x64"
    pasta = RAIZ / "node" / f"node-v{NODE}-win-{arq}"
    if not (pasta / "node.exe").exists():
        sha = NODE_SOMA[arq]
        z = baixar(f"https://nodejs.org/dist/v{NODE}/{pasta.name}.zip", RAIZ / "node/node.zip", sha)
        with zipfile.ZipFile(z) as f: f.extractall(RAIZ / "node")
        z.unlink()
    ok, v = rodar([pasta / "node.exe", "--version"], 30)
    if not ok: raise RuntimeError(v)
    return str(pasta / "node.exe")


def node(): return (ler(ESTADO, {}) or {}).get("node")
def npm(n, *a, cwd=None, prazo=600):
    """Rede instável derruba a conexão no meio: tenta até 3 vezes, aproveitando o que já baixou."""
    for vez in range(3):
        ok, s = rodar([n, Path(n).parent / "node_modules/npm/bin/npm-cli.js", *a, "--prefer-offline", "--fetch-retries=5"], prazo, cwd, ambiente(PATH=str(Path(n).parent) + os.pathsep + os.environ.get("PATH", "")))
        if ok or not re.search(r"ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|network|socket", s): break
        if vez < 2: diz("  a internet oscilou; tentando de novo..."); time.sleep(4 * (vez + 1))
    return ok, s


def p_python():
    ok, s = rodar([RAIZ / "uv/uv.exe", "pip", "install", "--quiet", "--exclude-newer", CORTE, "--python", PY, *PIP], 600)
    if not ok: raise RuntimeError(s)


def p_ferramenta_py(nome):
    fonte, exe = FERR_PY[nome]
    if fonte.startswith("https:"):
        url, egg = fonte.split("#egg="); fonte = f"{egg} @ {url}"
    ok, s = rodar([RAIZ / "uv/uv.exe", "tool", "install", "--quiet", "--force", "--exclude-newer", CORTE, "--python", "3.12", fonte], 600)
    if not ok: raise RuntimeError(s)
    if nome == "xearch":
        sys.path.insert(0, str(AQUI)); import remendo_xearch; remendo_xearch.aplicar(RAIZ / "tools")
    return str(RAIZ / "bin" / f"{exe}.exe")


def p_ferramentas_node(n, nomes):
    pasta = RAIZ / "npm"; pasta.mkdir(parents=True, exist_ok=True)
    if not (pasta / "package.json").exists(): gravar(pasta / "package.json", {"name": "ferramentas-estudo", "private": True})
    ok, s = npm(n, "install", "--ignore-scripts", "--save-exact", f"--before={CORTE}", *[f"{FERR_NODE[x][0]}@{FERR_NODE[x][1]}" for x in nomes], cwd=pasta)
    if not ok: raise RuntimeError(s)


def definicao(nome, n):
    if nome == "exa": return EXA
    def lanca(chave, *cmd): return {"type": "stdio", "command": str(PY), "args": [str(REPO / "instalador/ligar.py"), chave or "-", "--", *map(str, cmd)]}
    if nome in FERR_PY: return lanca(None, RAIZ / "bin" / f"{FERR_PY[nome][1]}.exe")
    pac, _, chave = FERR_NODE[nome]
    base = RAIZ / "npm/node_modules" / pac; b = (ler(base / "package.json", {}) or {}).get("bin")
    ent = base / (b if isinstance(b, str) else next(iter(b.values())))
    return lanca(chave, n, ent, *(["--transport", "stdio"] if nome == "brave-search" else []))


def arq_claude(): return CC / ".claude.json" if os.environ.get("CLAUDE_CONFIG_DIR") else Path.home() / ".claude.json"


def cadastrar(nome, d):
    """Cadastra no Claude (escopo do usuário). O que a pessoa já tinha com o mesmo nome fica como está."""
    meus = (ler(ESTADO, {}) or {}).get("mcps", {})
    atual = (ler(arq_claude(), {}) or {}).get("mcpServers", {}).get(nome)
    if atual and nome not in meus: return "já era seu"
    if atual == d: return "ok"
    ler_da_pessoa(arq_claude()); copia_de_seguranca(arq_claude())
    cl = claude_exe()
    if cl and not cl.lower().endswith(".cmd"):  # pelo .cmd as aspas do cadastro se perdem: grava direto
        if atual: rodar([cl, "mcp", "remove", nome, "-s", "user"], 60)
        ok, s = rodar([cl, "mcp", "add-json", nome, json.dumps(d), "-s", "user"], 60)
        if not ok:  # recusa por regra da empresa: não gravo por fora
            if re.search(r"policy|managed|not allowed|enterprise|administrator", s, re.I): raise RuntimeError("a empresa não aceita esta ferramenta; a pesquisa usa a busca do próprio Claude")
            raise RuntimeError(s)
    if (ler(arq_claude(), {}) or {}).get("mcpServers", {}).get(nome) != d:
        c = ler_da_pessoa(arq_claude()); copia_de_seguranca(arq_claude())
        c.setdefault("mcpServers", {})[nome] = d; gravar(arq_claude(), c)
    e = ler(ESTADO, {}) or {}; e.setdefault("mcps", {})[nome] = d; gravar(ESTADO, e)
    return "ok"


def copiar_skill(nome):
    destino = CC / "skills" / nome
    if destino.exists() and nome not in ((ler(ESTADO, {}) or {}).get("skills") or []):
        guardar(destino)
    novo = destino.with_name(f".{nome}.novo")
    shutil.rmtree(novo, ignore_errors=True)
    shutil.copytree(REPO / "skills" / nome, novo, ignore=shutil.ignore_patterns("__pycache__"))
    py = comando_python()
    troca = {'"{{PYTHON}}"': py, "{{PYTHON}}": py, "{{APP}}": APP.as_posix(), "{{INSTALADOR}}": (REPO / "instalador/instalar.py").as_posix(), "{{SKILL}}": destino.as_posix()}
    for f in novo.rglob("*"):
        if f.suffix not in (".md", ".js") or "agents" in f.parts: continue
        t = f.read_text(encoding="utf-8")
        for a, b in troca.items(): t = t.replace(a, b)
        # o Python é o nosso, pelo caminho inteiro: o do PC pode não existir ou ser o atalho da loja
        t = re.sub(r'(?<![\w/{])python (?=("|scripts/|~/))', lambda _: py + ' ', t)
        f.write_text(t, encoding="utf-8", newline="\n")
    if destino.exists(): shutil.rmtree(destino)
    os.replace(novo, destino)
    e = ler(ESTADO, {}) or {}; e["skills"] = sorted(set(e.get("skills") or []) | {nome}); gravar(ESTADO, e)


def guardar(p):
    """Nunca apaga o que já era da pessoa: muda para a pasta de guardados."""
    g = RAIZ / "guardados" / f"{p.name}-{time.strftime('%Y%m%d-%H%M%S')}"
    g.parent.mkdir(parents=True, exist_ok=True); shutil.move(str(p), str(g)); diz(f"  guardei a versão antiga de {p.name} em {g}")


def p_estudo(nome):
    antiga = CC / "skills/pesquisa-profunda"
    if antiga.exists(): guardar(antiga)
    copiar_skill("estudo")
    c = ler(CFG, {}) or {}
    c.setdefault("base", str(Path.home() / "base-de-conhecimento")); c["nome"] = nome
    c["plano"] = ((ler(ESTADO, {}) or {}).get("escolhas") or {}).get("plano", ""); gravar(CFG, c)
    s = CC / "skills/estudo/scripts"
    ok, m = rodar([PY, s / "setup.py", "--rapido"], 60)
    if not ok: raise RuntimeError(m)
    if not (Path(c["base"]) / "SCHEMA.md").exists():
        ok, m = rodar([PY, s / "kb.py", "init"], 60)
        if not ok: raise RuntimeError(m)
    # ferramentas externas demoram a ligar em PC lento: o limite padrão de 30 s derruba
    sp = CC / "settings.json"
    try: st = ler_da_pessoa(sp)
    except RuntimeError as ex: diz(f"  aviso: {ex}; em PC lento uma busca pode demorar a ligar"); return
    if not (st.get("env") or {}).get("MCP_TIMEOUT"):
        copia_de_seguranca(sp)
        st.setdefault("env", {})["MCP_TIMEOUT"] = "120000"; gravar(sp, st)
        e = ler(ESTADO, {}) or {}; e["prazo_meu"] = True; gravar(ESTADO, e)


def fechar_sophia():
    a = ler(SOPHIA / "estado/app.json")
    if not a: return
    try:
        r = urllib.request.Request(f"http://127.0.0.1:{int(a['porta'])}/v1/evento", data=b'{"tipo":"encerrar"}', headers={"X-Voz-Token": a["token"], "Content-Type": "application/json"}, method="POST")
        urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r, timeout=4).read(); time.sleep(1.5)
    except Exception: pass


def p_app(n, nome):
    fechar_sophia()
    APP.mkdir(parents=True, exist_ok=True)
    for x in list(APP.iterdir()):
        if x.name != "node_modules": shutil.rmtree(x) if x.is_dir() else x.unlink()
    shutil.copytree(REPO / "app-sophia", APP, dirs_exist_ok=True, ignore=shutil.ignore_patterns("node_modules", "dist"))
    # peças iguais às da última vez: não baixa de novo (atualizar e consertar funcionam até sem internet)
    marca = APP / "node_modules/.pronto"; impr = hashlib.sha256((APP / "package-lock.json").read_bytes()).hexdigest()
    if not marca.exists() or marca.read_text() != impr:
        ok, s = npm(n, "ci", "--ignore-scripts", cwd=APP, prazo=900)
        if not ok: raise RuntimeError(s)
        marca.write_text(impr)
    ok, s = rodar([n, APP / "scripts/build.mjs"], 180, APP)
    if not ok: raise RuntimeError(s)
    c = ler(SOPHIA / "config.json", {}) or {}
    c.update(nome=nome, node=n, python=str(PY)); cl = claude_exe()
    if cl: c["claude"] = cl
    gravar(SOPHIA / "config.json", c)
    copiar_skill("aula"); copiar_skill("videoaula-manga")  # as peças pesadas do vídeo só baixam na primeira videoaula


def p_janela(n):
    """Janela própria (Electron). Se a rede ou o Windows não deixarem, a S✰phia abre no Edge ou no Chrome: mesma aula."""
    e = APP / "node_modules/electron"; exe = e / "dist/electron.exe"
    if not exe.exists(): rodar([n, e / "install.js"], 420, APP, ambiente(PATH=str(Path(n).parent) + os.pathsep + os.environ.get("PATH", "")))
    ok = exe.exists() and rodar([exe, "--version"], 40, env=ambiente(ELECTRON_RUN_AS_NODE="1"))[0]
    c = ler(SOPHIA / "config.json", {}) or {}; c["modo_app"] = "janela" if ok else "navegador"; gravar(SOPHIA / "config.json", c)
    return "janela própria" if ok else "pelo navegador (este PC não deixou instalar a janela própria)"


def vivo(pid):
    import ctypes
    k = ctypes.windll.kernel32; h = k.OpenProcess(0x1000, 0, int(pid))
    if not h: return False
    c = ctypes.c_ulong(); k.GetExitCodeProcess(h, ctypes.byref(c)); k.CloseHandle(h); return c.value == 259


def ocupado(esperar=0):
    """Outra instalação rodando agora? (as contas e o instalador andam juntos e mexem nos mesmos arquivos)"""
    fim = time.time() + esperar; t = RAIZ / "instalando.lock"
    while True:
        try: pid = int(t.read_text() or 0)
        except (OSError, ValueError): pid = 0
        if not pid or pid == os.getpid() or not vivo(pid): return False
        if time.time() >= fim: return True
        time.sleep(2)


def instalar(esc):
    if ocupado(): diz("Já existe uma instalação em andamento."); return 4
    RAIZ.mkdir(parents=True, exist_ok=True); t = RAIZ / "instalando.lock"; t.unlink(missing_ok=True)
    try:
        with open(t, "x") as f: f.write(str(os.getpid()))
    except FileExistsError: diz("Já existe uma instalação em andamento."); return 4
    try: return _instalar(esc)
    finally: t.unlink(missing_ok=True)


def _instalar(esc):
    nome = re.sub(r"[^\w .'-]", "", str(esc.get("nome") or "")).strip()[:40]
    aulas = esc.get("aulas", True); contas_ = [c for c in esc.get("contas", []) if c in ("gemini", "brave", "jev")]
    RAIZ.mkdir(parents=True, exist_ok=True)
    e = ler(ESTADO, {}) or {}; e["escolhas"] = {"nome": nome, "aulas": bool(aulas), "contas": contas_, "plano": str(esc.get("plano") or "")[:20]}; gravar(ESTADO, e)
    total = 6 if aulas else 4; k = [0]; falhas = []; t0 = time.time()

    def passo(id_, texto, fn, fatal=False):
        k[0] += 1; diz(f"[{k[0]}/{total}] {texto}...")
        try: r = fn(); anotar(id_, True, r or ""); return r or True
        except Exception as ex:
            anotar(id_, False, ex); falhas.append(id_); diz(f"  não deu: {str(ex)[-200:]}")
            if fatal: raise SystemExit(20)

    n = passo("node", "Motor dos programas (Node)", p_node)
    if n: e = ler(ESTADO); e["node"] = n; gravar(ESTADO, e)
    precisa_node = ["reddit"] + [CONTA_FERR[c] for c in contas_ if c in CONTA_FERR]
    pol = politica(); mcp_ok = not (pol.get("allowManagedMcpServersOnly") or "allowedMcpServers" in pol)

    def ferramentas():
        with cf.ThreadPoolExecutor(6) as ex:
            f = {"voz": ex.submit(p_python)}
            if mcp_ok:
                f.update({x: ex.submit(p_ferramenta_py, x) for x in FERR_PY})
                if n: f["node"] = ex.submit(p_ferramentas_node, n, precisa_node)
        ruins = {x: str(y.exception())[-160:] for x, y in f.items() if y.exception()}
        certificados()
        boas = [x for x in FERR_PY if x in f and x not in ruins] + (precisa_node if n and mcp_ok and "node" not in ruins else []) + (["exa"] if mcp_ok else [])
        chaves = ler(CHAVES, {}) or {}  # sem chave guardada a ferramenta não entra: a página das contas liga depois
        boas = [x for x in boas if x not in FERR_NODE or not FERR_NODE[x][2] or chaves.get(FERR_NODE[x][2])]
        for x in list(boas):
            try: cadastrar(x, definicao(x, n))
            except Exception as ex: ruins[x] = str(ex)[-160:]; boas.remove(x)
        c = ler(CFG, {}) or {}; c["ferramentas"] = sorted(boas); gravar(CFG, c)
        e = ler(ESTADO, {}); e["faltam"] = ruins; gravar(ESTADO, e)
        if ruins: raise RuntimeError("; ".join(f"{x}: {m}" for x, m in ruins.items()))
        return ", ".join(sorted(boas))
    passo("ferramentas", "Ferramentas de busca (páginas, Reddit, YouTube, X)", ferramentas)
    passo("estudo", "Pesquisa profunda (/estudo)", lambda: p_estudo(nome), fatal=True)
    if aulas and n:
        if passo("aulas", "Professora S✰phia (leva 1 a 3 minutos)", lambda: p_app(n, nome)): passo("janela", "Janela da S✰phia", lambda: p_janela(n))
    diz(f"[{total}/{total}] Testando tudo de verdade..."); r = testar(quieto=True)
    if r["ok"]: shutil.rmtree(RAIZ / "cache", ignore_errors=True)  # ~170 MB que só serviam para instalar
    diz(json.dumps({"minutos": round((time.time() - t0) / 60, 1), "falhas_na_instalacao": falhas, **r}, ensure_ascii=False, indent=1))
    return 0 if r["ok"] else 1


# ---------- teste de verdade ----------
def conversa_mcp(d, chamada=None, prazo=60):
    """Liga a ferramenta, lista o que ela faz e (se pedido) usa uma vez."""
    if d.get("type") == "http":
        def post(b):
            r = urllib.request.Request(d["url"], data=json.dumps(b).encode(), headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "User-Agent": "instalador"}, method="POST")
            with urllib.request.urlopen(r, timeout=prazo) as x: t = x.read().decode("utf-8", "replace")
            return json.loads(t.split("data: ", 1)[1].split("\n")[0] if "data: " in t else t)
        r = post({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": chamada})
        return not r.get("error") and not r["result"].get("isError"), json.dumps(r)[:200]
    import threading
    # o mesmo que o Claude vai dar a ela: só o ambiente da pessoa mais o que está no cadastro
    LIMPO = {k: v for k, v in os.environ.items() if not re.match(r"CLAUDE|SSL_CERT|REQUESTS_CA|NODE_|UV_|npm_", k)}
    p = subprocess.Popen([d["command"], *d["args"]], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env={**LIMPO, "CLAUDE_CONFIG_DIR": str(CC), **d.get("env", {})}, text=True, encoding="utf-8", errors="replace", **SEM_JANELA)
    t = threading.Timer(prazo, p.kill); t.start()
    try:
        def manda(b): p.stdin.write(json.dumps(b) + "\n"); p.stdin.flush()
        def espera(i):
            for ln in p.stdout:
                try: m = json.loads(ln)
                except ValueError: continue
                if m.get("id") == i: return m
            raise RuntimeError("a ferramenta fechou ou não respondeu a tempo")
        manda({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "instalador", "version": "1"}}}); espera(1)
        manda({"jsonrpc": "2.0", "method": "notifications/initialized"})
        manda({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": chamada} if chamada else {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        r = espera(2)
        ok = not r.get("error") and not (r.get("result") or {}).get("isError")
        return ok, json.dumps(r, ensure_ascii=False)[:240]
    finally:
        t.cancel()
        if WIN: subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, **SEM_JANELA)
        else: p.kill()


USO = {"exa": {"name": "web_search_exa", "arguments": {"query": "Claude Code skills documentation", "numResults": 1}},
       "fetch": {"name": "fetch", "arguments": {"url": "https://example.com"}},
       "reddit": {"name": "get_subreddit_info", "arguments": {"subreddit_name": "brasil"}},
       "youtube": {"name": "get_transcript", "arguments": {"url": "https://www.youtube.com/watch?v=jNQXAC9IVRw", "lang": "en"}},
       "xearch": {"name": "get_tweet", "arguments": {"tweet": "20"}}, "brave-search": None, "jev": None}


def testar(quieto=False):
    itens = {}
    e = ler(ESTADO, {}) or {}; ferr = (ler(CFG, {}) or {}).get("ferramentas") or []
    cad = (ler(arq_claude(), {}) or {}).get("mcpServers", {}); ch = ler(CHAVES, {}) or {}

    def um(nome):
        chave = (FERR_NODE.get(nome) or (0, 0, None))[2]
        if chave and not ch.get(chave): return "espera", "falta colar a chave (instalar.py contas)"
        for tent in range(2):
            try: ok, m = conversa_mcp(cad[nome], USO.get(nome))
            except KeyError: return "falhou", "não está cadastrada no Claude"
            except Exception as ex: ok, m = False, str(ex)
            if ok: return "ok", ""
            time.sleep(3)
        return "falhou", m

    def estudo():
        s = CC / "skills/estudo/scripts"
        for x in ("setup", "preflight", "kb", "gate", "quarentena_hook"):
            ok, m = rodar([PY, s / f"{x}.py", "--selftest"], 120)
            if not ok: return "falhou", f"{x}: {m[-160:]}"
        return "ok", ""

    def voz():
        d = RAIZ / "teste"; d.mkdir(exist_ok=True); (d / "t.txt").write_text("Oi! Tudo pronto.", encoding="utf-8")
        ok, m = rodar([PY, APP / "scripts/edge_voz.py", d / "t.txt", d / "t.mp3", "pt-BR-FranciscaNeural", "+5%"], 60)
        shutil.rmtree(d, ignore_errors=True); return ("ok", "") if ok and '"w"' in m else ("falhou", m[-160:])

    def videoaula():
        ok, m = rodar([PY, CC / "skills/videoaula-manga/motor/ferramentas/faz.py", "trilhas"], 40)
        return ("ok", "") if ok and "efeitos:" in m else ("falhou", m[-160:])

    def app_abre():
        d = RAIZ / "teste-app"; shutil.rmtree(d, ignore_errors=True)
        gravar(d / "config.json", {**(ler(SOPHIA / "config.json", {}) or {})})
        env = ambiente(VOZ_DIR=d, SOPHIA_APP=APP, SOPHIA_SEM_ABRIR="1", CLAUDE_CONFIG_DIR=CC)
        ok, m = rodar([PY, CC / "skills/aula/scripts/sophia.py", "aula", APP / "aulas/exemplo-cache.json", "--guardar"], 90, env=env)
        modo = (ler(d / "config.json", {}) or {}).get("modo_app"); a = ler(d / "estado/app.json")
        if a and a.get("pid"): subprocess.run(["taskkill", "/PID", str(int(a["pid"])), "/T", "/F"], capture_output=True, **SEM_JANELA)
        if ok and modo:
            c = ler(SOPHIA / "config.json", {}); c["modo_app"] = modo; gravar(SOPHIA / "config.json", c)
        time.sleep(1); shutil.rmtree(d, ignore_errors=True); return ("ok", modo) if ok else ("falhou", m[-200:])

    with cf.ThreadPoolExecutor(8) as ex:
        f = {f"busca:{x}": ex.submit(um, x) for x in ferr}
        f["estudo"] = ex.submit(estudo)
        if (e.get("escolhas") or {}).get("aulas"): f["aula:voz"] = ex.submit(voz); f["aula:programa"] = ex.submit(app_abre); f["aula:video"] = ex.submit(videoaula)
        itens = {k: {"resultado": v.result()[0], "detalhe": v.result()[1]} for k, v in f.items()}
    nomes = {"gemini": "GEMINI_API_KEY", **{c: FERR_NODE[x][2] for c, x in CONTA_FERR.items()}}
    for c in (e.get("escolhas") or {}).get("contas") or []:
        if nomes.get(c) and not ch.get(nomes[c]): itens[f"conta:{c}"] = {"resultado": "espera", "detalhe": "sem chave ainda; o resto funciona sem ela (instalar.py contas)"}
    for x, m in (e.get("faltam") or {}).items(): itens[f"busca:{x}"] = {"resultado": "falhou", "detalhe": m}
    if (e.get("escolhas") or {}).get("aulas") and not (APP / "ui/dist/app.js").exists(): itens["aula:programa"] = {"resultado": "falhou", "detalhe": "a instalação do programa não terminou"}
    e = ler(ESTADO, {}) or {}; e["teste"] = itens; gravar(ESTADO, e)
    r = {"ok": not [1 for v in itens.values() if v["resultado"] == "falhou"], "testes": itens}
    if not quieto: diz(json.dumps(r, ensure_ascii=False, indent=1))
    return r


def consertar():
    e = ler(ESTADO, {}) or {}
    if not e.get("escolhas"): raise SystemExit("Ainda não foi instalado: use 'instalar'.")
    return instalar(e["escolhas"])  # tudo aqui pode repetir: o que está certo passa rápido


def atualizar():
    z = baixar(ZIP_REPO, RAIZ / "novo.zip", prazo=1200); d = RAIZ / "repo-novo"; shutil.rmtree(d, ignore_errors=True)
    with zipfile.ZipFile(z) as f: f.extractall(d)
    z.unlink(); raiz = next(d.iterdir())
    if not (raiz / "instalador/instalar.py").exists(): raise SystemExit("o pacote baixado veio incompleto; nada mudou")
    velho = RAIZ / "repo-velho"; shutil.rmtree(velho, ignore_errors=True); shutil.copytree(REPO, velho)
    def troca(de):
        for x in REPO.iterdir(): shutil.rmtree(x) if x.is_dir() else x.unlink()
        shutil.copytree(de, REPO, dirs_exist_ok=True)
    try: troca(raiz)
    except OSError as ex: troca(velho); raise SystemExit(f"não consegui trocar os arquivos ({ex}); a versão de antes continua")
    finally: shutil.rmtree(d, ignore_errors=True)
    shutil.rmtree(velho, ignore_errors=True)
    return subprocess.call([str(PY), str(REPO / "instalador/instalar.py"), "consertar"])


def login_claude():
    cl = claude_exe()
    if not cl: raise SystemExit("não achei o programa do Claude neste PC")
    ok, s = rodar([cl, "auth", "status"], 30)
    if ok and '"loggedIn": true' in s: diz("Já está conectado."); return 0
    import threading
    p = subprocess.Popen([cl, "auth", "login"], env=ambiente(), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", **SEM_JANELA)
    def repassa():
        for ln in p.stdout:
            m = re.search(r"https://\S+", ln)
            if m: diz(f"Se a página não abriu, o link é: {m[0]}")
    threading.Thread(target=repassa, daemon=True).start()
    diz("Abri a página do Claude. Falta só clicar em Autorizar (na sua conta de sempre).")
    try:
        for _ in range(100):
            time.sleep(3)
            if '"loggedIn": true' in rodar([cl, "auth", "status"], 30)[1]: diz("Conectado."); return 0
            if p.poll() is not None: break
    finally:
        if p.poll() is None: p.kill()
    diz("Ainda não conectou."); return 1


def atalho():
    alvo = PY.with_name("pythonw.exe"); ico = APP / "ui/icone.ico"
    ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Sophia (aulas).lnk'));"
          "$s.TargetPath=$env:A;$s.Arguments='\"'+$env:B+'\" abrir';if(Test-Path $env:C){$s.IconLocation=$env:C};$s.Save()")
    ok, m = rodar(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps], 40, env=ambiente(A=alvo if alvo.exists() else PY, B=CC / "skills/aula/scripts/sophia.py", C=ico))
    diz("Atalho criado no Menu Iniciar: Sophia (aulas)." if ok else f"Sem atalho neste PC ({m[-120:]}). Peça ao Claude: abre a Sophia."); return 0 if ok else 1


def video():
    v = REPO / "propaganda/sophia.mp4"
    if not v.exists(): diz("o vídeo não veio no pacote"); return 1
    os.startfile(v); diz("Abri o vídeo."); return 0  # noqa: vai para o player padrão do Windows


def remover(tudo):
    e = ler(ESTADO, {}) or {}; cl = claude_exe(); sobrou = []
    ler_da_pessoa(arq_claude()); ler_da_pessoa(CC / "settings.json"); fechar_sophia()  # ilegível: para antes de mexer em qualquer coisa
    for nome, d in (e.get("mcps") or {}).items():
        def ainda(): return (ler(arq_claude(), {}) or {}).get("mcpServers", {}).get(nome) == d
        if ainda() and cl: rodar([cl, "mcp", "remove", nome, "-s", "user"], 60)
        if ainda():
            c = ler_da_pessoa(arq_claude()); copia_de_seguranca(arq_claude()); del c["mcpServers"][nome]; gravar(arq_claude(), c)
        if ainda(): sobrou.append(nome)
    # configuração: sai só o que é desta ferramenta (gancho que aponta para arquivo apagado travaria o Claude)
    sp = CC / "settings.json"; st = ler_da_pessoa(sp); antes = json.dumps(st)
    for ev in list(st.get("hooks") or {}):
        st["hooks"][ev] = [g for g in st["hooks"][ev] if "skills/estudo/scripts/" not in json.dumps(g).replace("\\\\", "/")]
        if not st["hooks"][ev]: del st["hooks"][ev]
    if "hooks" in st and not st["hooks"]: del st["hooks"]
    if e.get("prazo_meu") and (st.get("env") or {}).get("MCP_TIMEOUT") == "120000":
        del st["env"]["MCP_TIMEOUT"]
        if not st["env"]: del st["env"]
    if json.dumps(st) != antes: copia_de_seguranca(sp); gravar(sp, st)
    for s in e.get("skills") or []: shutil.rmtree(CC / "skills" / s, ignore_errors=True)
    for x in (CC / "agents/estudo-batedor.md", CC / "agents/estudo-auditor.md", CC / "workflows/estudo-varredura.js", CC / "workflows/estudo-auditoria.js",
              Path(os.environ.get("APPDATA", RAIZ)) / "Microsoft/Windows/Start Menu/Programs/Sophia (aulas).lnk"): x.unlink(missing_ok=True)
    shutil.rmtree(APP, ignore_errors=True); base = (ler(CFG, {}) or {}).get("base", "~/base-de-conhecimento")
    if tudo: shutil.rmtree(SOPHIA, ignore_errors=True); CHAVES.unlink(missing_ok=True); CFG.unlink(missing_ok=True)
    for x in ("tools", "bin", "npm", "node", "cache"): shutil.rmtree(RAIZ / x, ignore_errors=True)
    if sobrou: diz(f"Não consegui tirar do Claude: {', '.join(sobrou)}. Rode 'remover' de novo."); return 1
    ESTADO.unlink(missing_ok=True); g = RAIZ / "guardados"
    diz(f"Removido. Ficaram a base de estudos ({base}) e a pasta {RAIZ}, com o Python que rodou esta limpeza" + (f" e as skills antigas da pessoa em {g} (para voltar, mova para {CC / 'skills'})" if g.exists() else "") + ".")
    if (Path.home() / "videoaulas/ferramentas/faz.py").exists(): diz(f"Seus vídeos ficaram em {Path.home() / 'videoaulas'} (com uns 2 GB de peças). Não apaguei.")
    diz("Para fechar: apague a pasta do instalador" + (", guardando antes o que quiser de volta." if g.exists() else ".")); return 0


def main():
    a = sys.argv[1:]; c = a[0] if a else ""
    if c == "diagnostico": diz(json.dumps(diagnostico(), ensure_ascii=False, indent=1)); return 0
    if not WIN: diz("Por enquanto só funciona em Windows."); return 3
    if c == "instalar":
        esc = ler(a[a.index("--escolhas") + 1]) if "--escolhas" in a else (ler(ESTADO, {}) or {}).get("escolhas")
        if not isinstance(esc, dict): raise SystemExit("falta o arquivo de escolhas (veja --help)")
        return instalar(esc)
    if c == "contas":
        sys.path.insert(0, str(AQUI)); import contas as ct
        return ct.abrir(a[1:])
    if c == "testar": return 0 if testar()["ok"] else 1
    if c == "remover": return remover("--tudo" in a)
    f = {"consertar": consertar, "atualizar": atualizar, "login-claude": login_claude, "atalho": atalho, "video": video}.get(c)
    if f: return f()
    diz(__doc__); return 0 if c in ("", "-h", "--help") else 2


if __name__ == "__main__":
    try: sys.exit(main())
    except RuntimeError as ex: diz(f"Parei: {ex}"); sys.exit(1)
