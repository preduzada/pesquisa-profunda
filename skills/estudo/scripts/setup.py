#!/usr/bin/env python
"""Verificação de primeiro uso do estudo.

  setup.py               relatório completo (lento: consulta `claude mcp list`)
  setup.py --rapido      uma linha, sem rede; roda a cada invocação da skill
  setup.py --corrigir    instala o que não exige credencial (peça o OK da pessoa antes)
  setup.py --selftest    testes offline (versões fixas etc.)

Credenciais e logins são da pessoa: este script nunca lê, pede nem grava senha, cookie ou chave.
Só biblioteca padrão.
"""
import argparse, importlib.util, json, os, re, shutil, subprocess, sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from _comum import HOME_CC, comando_python, config, raiz_base, utf8_console  # noqa: E402

KB = raiz_base()
SDK = "typesafe-sdk==0.7.5"
LEITURA = ("mcp__fetch__fetch|mcp__searxng__web_url_read|mcp__duckduckgo__fetch_content|mcp__.*firecrawl_scrape|"
           "mcp__.*web_fetch_exa|mcp__.*fetch_content|mcp__youtube__get_transcript")

# nome -> comando; só entram aqui os que não exigem credencial no cadastro.
# Versões e commits FIXOS (conferidos em 2026-12-05 em PyPI, npm e GitHub): MCP de terceiros com `@latest` ou git sem commit
# executaria código novo sem revisão. Para atualizar: confira o changelog/diff e troque o número aqui.
MCPS = {
    "duckduckgo": ["uvx", "duckduckgo-mcp-server==0.7.0"],  # só fetch_content (leitura); a busca dele cai em CAPTCHA
    "youtube": ["uvx", "--from", "git+https://github.com/jkawamoto/mcp-youtube-transcript@1afa2d2f9cbb7a2b42a0ea03a89550ac48be8da7", "mcp-youtube-transcript"],
    "xearch": ["uvx", "--from", "git+https://github.com/overtimepog/xearch-mcp.git@94bf3cc3afca6ecf515c8b8053ad398041605b84", "xearch-mcp"],
    "tiktok": ["uvx", "tiktok-mcp-server==1.0.0"],
    "reddit": ["npx", "-y", "reddit-mcp-server@2.0.3"],  # arquivo Arctic Shift sem chave (reddit-no-auth morreu: 403)
    "video-extract": ["npx", "-y", "@yanlinglabs/video-extract-mcp@0.16.2"],
    "jev": ["npx", "-y", "@jkudish/jev-mcp@0.14.7"],  # 0.14.7 fixo de propósito: ler o diff de 0.14.8+ antes de subir
}
ACOES_DO_DONO = {
    "brave-search": "crie a chave em brave.com/search/api e cadastre o MCP brave-search com ela",
    "firecrawl-key": "defina FIRECRAWL_API_KEY e adicione https://mcp.firecrawl.dev/v2/mcp",
    "searxng": "instale o Docker Desktop e suba o contêiner searxng em localhost:8888",
    "twitter-yoppa": "faça login no X no seu navegador e configure a sessão do MCP (conta própria, somente leitura)",
    "twitter": "faça login no X e configure o twikit-mcp (conta própria, somente leitura)",
    "instagram": "faça login no Instagram e configure a sessão do MCP (somente leitura)",
    "gemini-browser-mcp": "carregue a extensão no navegador e deixe uma aba logada no Gemini",
}


def texto_instalado(f):
    """Agentes levam o caminho deste Python e desta pasta no hook de quarentena; workflow vai como está."""
    b = f.read_bytes()
    if f.suffix != ".md":
        return b
    return (b.replace(b"{{PYTHON}}", Path(sys.executable).as_posix().encode()).replace(b"{{SKILL}}", AQUI.parent.as_posix().encode()))


def sincronizar_workflows():
    """Copia workflows/*.js e agents/*.md da skill para ~/.claude/workflows/ e ~/.claude/agents/
    (onde o Claude Code os acha pelo nome). Só arquivos da própria skill; link simbólico não é tocado."""
    novos = []
    for pasta, padrao in (("workflows", "*.js"), ("agents", "*.md")):
        origem, destino = AQUI.parent / pasta, HOME_CC / pasta
        if not origem.is_dir():
            continue
        destino.mkdir(parents=True, exist_ok=True)
        for f in sorted(origem.glob(padrao)):
            alvo = destino / f.name
            if alvo.is_symlink():
                continue
            if not alvo.exists() or alvo.read_bytes() != texto_instalado(f):
                alvo.write_bytes(texto_instalado(f))
                novos.append(f.stem)
    return novos


_AGENTES_NOVOS = []


def agentes_prontos():
    if any(n.startswith("estudo-") and n in ("estudo-batedor", "estudo-auditor") for n in _AGENTES_NOVOS):
        return False  # instalados agora: só valem na próxima sessão
    return all((HOME_CC / "agents" / f"{n}.md").exists() for n in ("estudo-batedor", "estudo-auditor"))


def rapido_problemas():
    p = []
    try:
        novos = sincronizar_workflows()
        _AGENTES_NOVOS.extend(novos)
        if novos:
            p.append(f"workflows/agentes instalados ou atualizados agora ({', '.join(novos)}): nesta sessão passe o script inline em `script` e agentes=false; nas próximas, pelo nome")
    except OSError as e:
        p.append(f"não consegui instalar os workflows: {e}")
    if not publica() and "jev_hook" not in _settings_txt():
        p.append("hooks do Jev ausentes")
    if not (KB / "SCHEMA.md").exists():
        p.append(f"base de conhecimento ausente em {KB}")
    sys.path.insert(0, str(AQUI))
    from jev import _chave
    if not _chave():
        pass  # sem conta do Jev: a triagem cai para regra local e Haiku, por escolha da pessoa
    return p


INSTALADOR = HOME_CC / "estudo" / "repo" / "instalador" / "instalar.py"


def publica():
    """Veio do instalador público: ele cuida das ferramentas, e este script não mexe em nada global."""
    return "ferramentas" in config() or INSTALADOR.exists()


def _settings_txt():
    try:
        return (HOME_CC / "settings.json").read_text(encoding="utf-8-sig")
    except OSError:
        return ""


def add_hooks():
    p = HOME_CC / "settings.json"
    d = json.loads(_settings_txt() or "{}")
    if "jev_hook" in json.dumps(d.get("hooks", {})):
        return "hooks já presentes"
    if p.exists():
        shutil.copy(p, str(p) + ".antes-jev")
    h = d.setdefault("hooks", {})
    hook = (AQUI / "jev_hook.py").as_posix()
    item = lambda m, ev: {"matcher": m, "hooks": [{"type": "command", "command": Path(sys.executable).as_posix(), "args": [hook, ev], "timeout": 20}]}
    h.setdefault("PreToolUse", []).append(item("Agent", "agent"))
    h.setdefault("PostToolUse", []).append(item(LEITURA, "reduce"))
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
    return "hooks adicionados (valem em chats novos, e só agem com /jev ou /estudo)"


def add_comandos():
    hook = (AQUI / "jev_hook.py").as_posix()
    feitos = []
    for nome, acao, desc in (("jev", "on", "Liga o Jev só neste chat. Use quando a pessoa digitar /jev."),
                             ("jev-off", "off", "Desliga o Jev neste chat. Use quando a pessoa digitar /jev-off.")):
        f = HOME_CC / "skills" / nome / "SKILL.md"
        if not f.exists():
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(f"---\nname: {nome}\ndescription: {desc}\ndisable-model-invocation: true\n---\n\n"
                         f'!`{comando_python()} "{hook}" {acao} ${{CLAUDE_SESSION_ID}}`\n\nConfirme em uma linha.\n', encoding="utf-8")
            feitos.append(nome)
    return f"comandos criados: {feitos}" if feitos else "comandos /jev já presentes"


def mcps_existentes():
    claude = shutil.which("claude")
    if not claude:
        return None
    try:
        r = subprocess.run([claude, "mcp", "list"], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    except subprocess.TimeoutExpired:
        print("aviso: `claude mcp list` passou de 180 s; segui sem a lista de MCPs.", file=sys.stderr)
        return None
    return {ln.split(":")[0].strip(): ln for ln in r.stdout.splitlines() if ":" in ln}


def relatorio():
    print("== Ferramentas ==")
    for b in ("python", "node", "npx", "uvx", "yt-dlp", "docker", "deno", "git"):
        print(f"  {'ok ' if shutil.which(b) else 'FALTA'} {b}")
    print("== Rápido ==")
    pr = rapido_problemas()
    print("  ok" if not pr else "\n".join(f"  FALTA {x}" for x in pr))
    print("== MCPs ==")
    m = mcps_existentes()
    if m is None:
        print("  CLI `claude` não encontrada no PATH")
        return
    for nome in list(MCPS) + list(ACOES_DO_DONO):
        ln = m.get(nome)
        estado = "ausente" if not ln else ("ok" if "Connected" in ln and "failed" not in ln else "com problema")
        print(f"  {estado:13} {nome}" + (f"  -> SEU PASSO: {ACOES_DO_DONO[nome]}" if nome in ACOES_DO_DONO and estado != "ok" else ""))
    print("Obs.: `claude mcp list` testa a conexão, não se o login da conta segue válido.")


def _run(args, timeout=600):
    try:
        r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
        return r.returncode == 0, ((r.stdout or "") + (r.stderr or "")).strip()
    except (subprocess.TimeoutExpired, OSError) as e:
        return False, str(e)


def fixar_binario(cmd, executar=_run):
    """Troca `npx -y pkg@v` e `uvx ...` por um binário instalado de vez (npm -g / uv tool install).
    Motivo: npx e uvx resolvem o pacote a cada sessão e estouram o tempo de conexão do MCP (30 s), sobretudo no Windows.
    Devolve (cmd novo, aviso). Se a instalação falhar, devolve o cmd original (funciona, só que mais lento)."""
    if "--" not in cmd:
        return cmd, ""
    k = cmd.index("--")
    nome, launcher, resto = cmd[:k], cmd[k + 1], cmd[k + 2:]
    if launcher == "npx" and resto[:1] == ["-y"] and len(resto) >= 2:
        pkg, extra = resto[1], resto[2:]
        npm = shutil.which("npm")
        if not npm:
            return cmd, "npm ausente: ficou com npx"
        ok, msg = executar([npm, "i", "-g", pkg])
        if not ok:
            return cmd, f"npm i -g falhou ({msg[-120:]}): ficou com npx"
        ok, raiz = executar([npm, "root", "-g"], 60)
        base = re.sub(r"@[^@/]+$", "", pkg)
        try:
            meta = json.loads((Path(raiz.splitlines()[-1]) / base / "package.json").read_text(encoding="utf-8"))
            b = meta.get("bin")
            alvo = b if isinstance(b, str) else (b.get(base.split("/")[-1]) or b.get(base.split("/")[-1] + "-mcp") or next(iter(b.values())))
            entrada = Path(raiz.splitlines()[-1]) / base / alvo
            node = shutil.which("node")
            if node and entrada.exists():
                return nome + ["--", node, str(entrada)] + extra, f"instalado de vez: {pkg}"
        except (OSError, ValueError, AttributeError, StopIteration, IndexError):
            pass
        return cmd, "não achei o binário depois do npm -g: ficou com npx"
    if launcher == "uvx":
        uv = shutil.which("uv")
        if not uv:
            return cmd, "uv ausente: ficou com uvx"
        if resto[:1] == ["--from"] and len(resto) >= 3:
            fonte, exe, extra = resto[1], resto[2], resto[3:]
        else:
            fonte, extra = resto[0], resto[1:]
            exe = re.split(r"[=<>\[]", fonte)[0]
        ok, msg = executar([uv, "tool", "install", "--force", fonte])
        if not ok:
            return cmd, f"uv tool install falhou ({msg[-120:]}): ficou com uvx"
        ok, pasta = executar([uv, "tool", "dir", "--bin"], 60)
        binario = Path(pasta.splitlines()[-1] if pasta else "") / (exe + (".exe" if os.name == "nt" else ""))
        if ok and binario.exists():
            return nome + ["--", str(binario)] + extra, f"instalado de vez: {fonte}"
        return cmd, "não achei o executável depois do uv tool install: ficou com uvx"
    return cmd, ""


def corrigir():
    if not importlib.util.find_spec("typesafe_sdk"):
        r = subprocess.run([sys.executable, "-m", "pip", "install", "--user", "--quiet", SDK])
        print("SDK:", "instalado" if r.returncode == 0 else "falhou (o cliente usa HTTP puro como reserva)")
    if not (KB / "SCHEMA.md").exists():
        subprocess.run([sys.executable, str(AQUI / "kb.py"), "init"])
    print(add_hooks())
    print(add_comandos())
    for c in ("brave", "firecrawl"):
        subprocess.run([sys.executable, str(AQUI / "budget.py"), "status", c], capture_output=True)
    if shutil.which("docker"):
        subprocess.run(["docker", "start", "searxng"], capture_output=True)
    m = mcps_existentes() or {}
    claude = shutil.which("claude")
    for nome, cmd in MCPS.items():
        if claude and nome not in m and shutil.which(cmd[0]):
            novo, aviso = fixar_binario([nome, "--", *cmd])  # instala de vez: npx/uvx a cada sessão estoura o tempo de conexão
            exe = novo[novo.index("--") + 1:]
            pre = ["cmd", "/c"] if os.name == "nt" and exe[0] == "npx" else []
            r = subprocess.run([claude, "mcp", "add", nome, "-s", "user", "--", *pre, *exe], capture_output=True)
            print(f"MCP {nome}:", "adicionado" if r.returncode == 0 else "falhou", f"({aviso})" if aviso else "")
    print("Passos que são só seus (login e chave):")
    for n, t in ACOES_DO_DONO.items():
        if n not in m:
            print(f"  {n}: {t}")
    if not os.environ.get("TYPESAFE_API_KEY"):
        print("  jev: crie a chave em console.typesafe.ai e salve em TYPESAFE_API_KEY (variável de usuário), nunca no chat")


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    ok(all("@latest" not in " ".join(c) for c in MCPS.values()), "nenhum MCP instalado com @latest")
    ok(all(any(("==" in x) or re.search(r"@[0-9a-f]{7,40}$|@\d+\.\d+", x) for x in c) for c in MCPS.values()), "todo MCP tem versão ou commit fixo")
    ok(SDK.startswith("typesafe-sdk=="), "SDK com versão fixa")
    ok(callable(mcps_existentes) and callable(add_hooks), "funções principais carregam")
    print("selftest setup:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser()
    ap.add_argument("--rapido", action="store_true")
    ap.add_argument("--corrigir", action="store_true")
    a = ap.parse_args()
    if a.rapido:
        pr = rapido_problemas()
        ag = "agentes=true" if agentes_prontos() else "agentes=false"
        ag += f". Ferramentas deste PC: {', '.join(config().get('ferramentas') or ['(estudo.json ausente: use as que a sessão mostrar)'])}. Base: {KB}" + (f". Plano da pessoa: {config()['plano']} (Pro ou não sei: recomende Econômico)" if config().get('plano') else '')
        print(f"Ambiente ok. {ag}" if not pr else f"{ag}. PRIMEIRO USO OU AMBIENTE INCOMPLETO: " + "; ".join(pr)
              + (f'. Rode {comando_python()} "{INSTALADOR.as_posix()}" consertar' if publica() else ". Rode `setup.py`, mostre o resultado e peça OK antes de `setup.py --corrigir`") + ".")
    elif a.corrigir:
        if publica():
            print(f'Quem conserta aqui é o instalador: {comando_python()} "{INSTALADOR.as_posix()}" consertar')
            return 2
        corrigir()
    else:
        relatorio()


if __name__ == "__main__":
    sys.exit(main())
