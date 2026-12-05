#!/usr/bin/env python
"""Configuração da pesquisa-profunda: censo, plano por nível, instalação dos itens sem login e config do projeto.

  setup.py status                                   o que já existe (programas e MCPs)
  setup.py plano    --nivel 1|2|3 [--itens a,b]     passos auto/voce com tempo
  setup.py instalar --nivel 1|2|3 [--itens a,b] --sim    roda `claude mcp add` só dos itens sem login
  setup.py salvar   --nivel 1|2|3 [--itens a,b] [--confirmados exa,brave] [--projeto P]   grava .pesquisa-profunda/config.json
  setup.py rapido   [--projeto P]                   uma linha: configurado ou não (sem rede)

Nível 4 (específicos) = qualquer nível com --itens. Só biblioteca padrão.
Este script nunca lê, pede nem grava senha, cookie ou chave.
  setup.py --selftest                               testes offline (versões fixas, passos por sistema, detecção do Python)
"""
import argparse, json, os, re, shutil, subprocess, sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import utf8_console  # noqa: E402

utf8_console()

# id: (nome, nivel, login, minutos, comando ou None, o que o usuário faz, (poder, velocidade, economia))
# As notas de cada item somam sobre a base do nível 1 (4; 5; 3) e dão a nota de qualquer seleção.
# yt-dlp fica sem versão fixa de propósito: o YouTube muda toda semana e a versão velha quebra (atualize com `uv tool upgrade yt-dlp`).
CAT = {
    "sondas": ("Sondas grátis da skill", 1, False, 0, None, "", (0, 0, 0)),
    "fetch": ("Fetch (leitura de página)", 2, False, 1, ["fetch", "--", "uvx", "mcp-server-fetch==2026.11.11"], "", (0, .3, 1)),
    "youtube": ("Transcrição do YouTube", 2, False, 2, ["youtube", "--", "uvx", "--from", "git+https://github.com/jkawamoto/mcp-youtube-transcript@1afa2d2f9cbb7a2b42a0ea03a89550ac48be8da7", "mcp-youtube-transcript"], "", (.5, 0, .8)),
    "video-extract": ("Video Extract", 2, False, 3, ["video-extract", "--", "npx", "-y", "@yanlinglabs/video-extract-mcp@0.16.2"], "", (.4, 0, .4)),
    "xearch": ("xearch (X por índice)", 2, False, 2, ["xearch", "--", "uvx", "--from", "git+https://github.com/overtimepog/xearch-mcp.git@94bf3cc3afca6ecf515c8b8053ad398041605b84", "xearch-mcp"], "", (.5, .3, .2)),
    "tiktok": ("TikTok", 2, False, 2, ["tiktok", "--", "uvx", "tiktok-mcp-server==1.0.0"], "", (.3, 0, .2)),
    "reddit": ("Reddit (arquivo Arctic Shift, sem chave)", 2, False, 1, ["reddit", "--", "npx", "-y", "reddit-mcp-server@2.0.3"], "", (.4, .2, .3)),
    "deepwiki": ("DeepWiki", 2, False, 1, ["--transport", "http", "deepwiki", "https://mcp.deepwiki.com/mcp"], "", (.3, .4, .4)),
    "ytdlp": ("yt-dlp", 2, False, 2, "uv tool install yt-dlp", "", (.2, .3, .2)),
    "brave": ("Brave Search", 3, True, 10, None, "Crie a chave grátis em brave.com/search/api. No SEU terminal: {LER:BRAVE_API_KEY} ; depois: npm i -g @brave/brave-search-mcp-server@2.1.4 ; claude mcp add brave-search -s user -e {ENV:BRAVE_API_KEY} -- {BIN:brave-search-mcp-server} --transport stdio", (.4, .5, .3)),
    "firecrawl": ("Firecrawl", 3, True, 10, None, "Crie a chave em firecrawl.dev. No SEU terminal: {LER:FIRECRAWL_API_KEY} ; depois: claude mcp add --transport http firecrawl -s user https://mcp.firecrawl.dev/v2/mcp --header {HDR:FIRECRAWL_API_KEY}", (.4, .2, .2)),
    "tavily": ("Tavily", 3, True, 5, None, "Rode no SEU terminal: claude mcp add --transport http tavily -s user https://mcp.tavily.com/mcp . Na próxima sessão do Claude Code, digite /mcp e autorize o Tavily.", (.2, .3, .4)),
    "exa": ("Exa", 3, True, 5, None, "Ligue o conector Exa no claude.ai (Configurações > Conectores) e faça login. Só aparece para quem entra no Claude Code com conta claude.ai.", (.4, .2, .2)),
    "parallel": ("Parallel", 3, True, 5, None, "Ligue o conector Parallel no claude.ai e faça login.", (.3, .2, .1)),
    "tinyfish": ("TinyFish", 3, True, 5, None, "Ligue o conector TinyFish no claude.ai e faça login. Cobra crédito.", (.2, 0, 0)),
    "apify": ("Apify", 3, True, 5, None, "Ligue o conector Apify no claude.ai e faça login. Cobra crédito.", (.3, .1, .1)),
    "consensus": ("Consensus", 3, True, 5, None, "Ligue o conector Consensus no claude.ai.", (.2, .1, .1)),
    "searxng": ("SearXNG próprio", 3, True, 30, None, "Instale e abra o Docker Desktop. Depois: docker run -d --name searxng -p 127.0.0.1:8888:8080 searxng/searxng:2026.11.15-2d500cb6b ; ligue 'json' em search.formats no settings.yml ; npm i -g mcp-searxng@2.12.0 ; claude mcp add searxng -s user -e SEARXNG_URL=http://localhost:8888 -- {BIN:mcp-searxng} . No settings.yml, desligue as engines que pedem CAPTCHA (duckduckgo, google, qwant, brave) e deixe bing, yahoo e wiby", (.2, .2, 0)),
    "x-sessao": ("X com sessão (twikit)", 3, True, 15, None, "Exporte os cookies da sua conta do X. No SEU terminal: {LER:TWITTER_COOKIES} ; depois: claude mcp add twitter -s user -e {ENV:TWITTER_COOKIES} -- uvx twikit-mcp==0.1.45 . Depois bloqueie as ferramentas de escrita (references/configuracao.md, seção 5). Risco de bloqueio da conta em excesso.", (.2, 0, 0)),
    "instagram": ("Instagram com sessão", 3, True, 20, None, "Escolha um MCP de Instagram de comunidade com sessão de navegador, leia o README, fixe a versão e faça login. Bloqueie as ferramentas de escrita. Risco de bloqueio da conta.", (.2, 0, 0)),
    "gemini": ("Gemini no navegador", 3, True, 10, None, "Rode no SEU terminal: npm i -g gemini-browser-mcp@1.1.4 ; claude mcp add gemini-browser-mcp -s user -- {BIN:gemini-browser-mcp} start . Instale a extensão do gemini-browser-mcp e deixe uma aba logada no Gemini.", (0, .1, 0)),
    "jev": ("Jev (TypeSafe)", 3, True, 10, None, "Crie a chave em typesafe.ai. No SEU terminal: {LER:TYPESAFE_API_KEY} ; depois: npm i -g @jkudish/jev-mcp@0.14.8 ; claude mcp add jev -s user -e {ENV:TYPESAFE_API_KEY} -- {BIN:jev-mcp} ; {PERSISTIR:TYPESAFE_API_KEY} (os scripts jev_tools.py leem a chave da variável de ambiente)", (0, .1, .6)),
}
BASE_NOTA = (4, 5, 3)
PRE = {"uv": ("uv", 3, "winget install astral-sh.uv  (Mac/Linux: curl -LsSf https://astral.sh/uv/install.sh | sh)"),
       "node": ("npx", 5, "winget install OpenJS.NodeJS.LTS  (Mac: brew install node, ou nodejs.org)"),
       "git": ("git", 3, "winget install Git.Git  (Mac: xcode-select --install)")}
# DuckDuckGo saiu em 2026-12-05: a busca dele cai em CAPTCHA quase sempre (MCP e engine do SearXNG).
CADEIA = ["brave", "exa", "searxng", "tavily", "parallel", "websearch-nativo"]
# nomes exatos com que cada item costuma ser cadastrado
NOMES_MCP = {"brave": ("brave-search", "brave"), "x-sessao": ("twitter", "twikit"), "gemini": ("gemini-browser-mcp", "gemini"),
             "youtube": ("youtube", "youtube-transcript"), "searxng": ("searxng", "mcp-searxng")}
CONECTOR_AI = {"exa", "parallel", "tinyfish", "apify", "consensus"}


def mcps_cadastrados():
    nomes = set()
    cfg = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home()) / ".claude.json"
    try:
        d = json.loads(cfg.read_text(encoding="utf-8"))
        nomes |= set(d.get("mcpServers", {}) or {})
        for p in (d.get("projects", {}) or {}).values():
            nomes |= set((p or {}).get("mcpServers", {}) or {})
    except (OSError, ValueError, AttributeError):
        pass
    try:
        nomes |= set(json.loads((Path.cwd() / ".mcp.json").read_text(encoding="utf-8")).get("mcpServers", {}) or {})
    except (OSError, ValueError, AttributeError):
        pass
    return {n.lower() for n in nomes}


def roda(cmd):
    """Primeira linha de saída de um comando, ou None se falhar. O atalho da Microsoft Store imprime 'Python was not found' e sai com erro."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=15)
    except (OSError, subprocess.TimeoutExpired):
        return None
    saida = ((r.stdout or "") + (r.stderr or "")).strip()
    return saida.splitlines()[0] if r.returncode == 0 and saida.lower().startswith("python 3") else None


def comando_python():
    """Comando que roda Python 3 de verdade. Windows: `py -3` ou `python` (que NÃO esteja em WindowsApps: é o atalho da loja, que só abre a Microsoft Store).
    Mac e Linux: `python3`, senão `python`. Sem nenhum: o Python que está rodando este script."""
    if os.name == "nt":
        if shutil.which("py") and roda(["py", "-3", "--version"]):
            return "py -3"
        exe = shutil.which("python")
        if exe and "windowsapps" not in exe.lower() and roda([exe, "--version"]):
            return "python"
    else:
        for c in ("python3", "python"):
            if shutil.which(c) and roda([c, "--version"]):
                return c
    return "\"" + sys.executable + "\""


def programas():
    r = {k: bool(shutil.which(exe)) for k, (exe, _, _) in PRE.items()}
    r["python"] = True
    r["yt-dlp"] = bool(shutil.which("yt-dlp"))
    r["docker"] = bool(shutil.which("docker"))
    r["claude"] = bool(shutil.which("claude"))
    return r


def pasta_cfg(projeto=None):
    return Path(projeto or os.getcwd()) / ".pesquisa-profunda"


def ler_cfg(projeto=None):
    p = pasta_cfg(projeto) / "config.json"
    if not p.exists():
        return {}
    d = json.loads(p.read_text(encoding="utf-8-sig"))
    if not isinstance(d, dict):
        raise ValueError("config.json não é um objeto")
    return d


def confirmados(projeto=None):
    try:
        return set(ler_cfg(projeto).get("confirmados", []))
    except (OSError, ValueError):
        return set()


def instalado(i, mcps, progs, conf=None):
    conf = confirmados() if conf is None else conf
    if i == "sondas" or i in conf:
        return True
    if i == "ytdlp":
        return progs["yt-dlp"]
    return any(n in mcps for n in NOMES_MCP.get(i, (i,)))


def selecao(nivel, itens):
    if itens:
        sel = [x.strip() for x in itens.split(",") if x.strip()]
        ruins = [x for x in sel if x not in CAT]
        if ruins:
            sys.exit(f"itens desconhecidos: {', '.join(ruins)}. Válidos: {', '.join(CAT)}")
        return list(dict.fromkeys(["sondas"] + sel))
    return [i for i, v in CAT.items() if v[1] <= nivel]


def nota(sel):
    p, v, e = BASE_NOTA
    for i in sel:
        dp, dv, de = CAT[i][6]
        p, v, e = p + dp, v + dv, e + de
    p, v, e = (min(10.0, round(x, 1)) for x in (p, v, e))
    return p, v, e, round((p + v + e) / 3, 1)


def precisa(sel):
    need = set()
    for i in sel:
        cmd = CAT[i][4]
        txt = " ".join(cmd) if isinstance(cmd, list) else (cmd or CAT[i][5])
        if "uvx" in txt or "uv tool" in txt:
            need.add("uv")
        if "npx" in txt:
            need.add("node")
        if "git+" in txt:
            need.add("git")
    return need


def para_os(txt, win=None):
    """Adapta o passo do usuário ao terminal dele. A chave é lida sem eco e sem ir para o histórico.
    Windows: Read-Host -AsSecureString (PowerShell). Mac e Linux (bash e zsh): `read -rs`, sem `-p` (no zsh `-p` é coprocesso)."""
    win = (os.name == "nt") if win is None else win
    if win:
        ler = lambda m: (f'$env:{m[1]} = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR('
                         f'(Read-Host -AsSecureString "{m[1]}")))')
        persistir = lambda m: f'[Environment]::SetEnvironmentVariable("{m[1]}", $env:{m[1]}, "User") (feche e abra o terminal e o Claude Code depois)'
        env, hdr = (lambda m: f'"{m[1]}=$env:{m[1]}"'), (lambda m: f'"Authorization: Bearer $env:{m[1]}"')
    else:
        ler = lambda m: f'printf "{m[1]}: "; read -rs {m[1]}; echo; export {m[1]}'
        persistir = lambda m: (f'para os scripts enxergarem a chave nas próximas sessões, abra ~/.zshrc (Mac) ou ~/.bashrc (Linux) num editor e '
                               f'digite você mesmo a linha export {m[1]}=... (não cole a chave no chat)')
        env, hdr = (lambda m: f'{m[1]}="${m[1]}"'), (lambda m: f'"Authorization: Bearer ${m[1]}"')
    txt = re.sub(r"\{LER:(\w+)\}", ler, txt)
    txt = re.sub(r"\{PERSISTIR:(\w+)\}", persistir, txt)
    txt = re.sub(r"\{ENV:(\w+)\}", env, txt)
    txt = re.sub(r"\{HDR:(\w+)\}", hdr, txt)
    # {BIN:nome} = binário instalado com npm -g: sem baixar o pacote a cada sessão (npx), que estoura o tempo de conexão do MCP
    txt = re.sub(r"\{BIN:([\w\-]+)\}", lambda m: ("cmd /c " if win else "") + m[1], txt)
    txt = txt.replace("{NPX}", "cmd /c npx" if win else "npx")
    return txt.replace("No SEU terminal:", "Abra o PowerShell (não o cmd) e rode:") if win else txt


def plano(nivel, itens):
    mcps, progs = mcps_cadastrados(), programas()
    sel = selecao(nivel, itens)
    passos = []
    for p in sorted(precisa(sel)):
        if not progs[p]:
            passos.append(("voce", PRE[p][1], f"Instalar pré-requisito {p}: {PRE[p][2]} . Depois feche e abra o Claude Code."))
    for i in sel:
        nome, _, login, mins, cmd, voce, _ = CAT[i]
        if instalado(i, mcps, progs):
            passos.append(("pronto", 0, f"{nome} ({i}) já está ligado"))
        elif cmd and not login:
            txt = cmd if isinstance(cmd, str) else "claude mcp add -s user " + " ".join(cmd)
            passos.append(("auto", mins, f"{nome} ({i}): {txt}"))
        else:
            passos.append(("voce", mins, f"{nome} ({i}): {para_os(voce)}"))
    total = sum(m for _, m, _ in passos)
    chamadas = sum(1 for t, _, _ in passos if t == "voce")
    return sel, passos, total, chamadas


def cmd_status(_):
    progs, mcps = programas(), mcps_cadastrados()
    print("Programas:", ", ".join(f"{k}={'ok' if v else 'falta'}" for k, v in progs.items()))
    print(f"Python para os scripts da skill: {comando_python()}  (no Windows, `python3` costuma ser o atalho da Microsoft Store: não use)")
    print("Sistema:", "Windows" if os.name == "nt" else "Mac ou Linux", "· shell: use PowerShell no Windows; bash ou zsh no Mac e Linux")
    print("Conectores do claude.ai (exa, parallel, tinyfish, apify, consensus) não aparecem aqui: pergunte ao usuário ou procure as ferramentas com ToolSearch.")
    for i, (nome, nivel, login, mins, _, _, _) in CAT.items():
        print(f"  {'ok   ' if instalado(i, mcps, progs) else 'falta'}  nível {nivel}  {'login' if login else 'livre'}  {mins:>2} min  {i:13} {nome}")


def cmd_plano(a):
    sel, passos, total, chamadas = plano(a.nivel, a.itens)
    for tipo, m, txt in passos:
        print(f"[{tipo:6}] {m:>2} min  {txt}")
    p, v, e, med = nota(sel)
    tem_auto = any(t == "auto" for t, _, _ in passos)
    if chamadas:
        auto = f"não: chama você {chamadas} vez(es)" + (" além do OK de instalação" if tem_auto else "")
    else:
        auto = "sim, depois de 1 OK de instalação" if tem_auto else "sim"
    br = lambda x: f"{x:.1f}".replace(".", ",")
    print(f"NOTA: poder {br(p)} · velocidade {br(v)} · economia {br(e)} · média {br(med)}")
    print(f"TOTAL: ~{total} min · segue sozinho: {auto} · itens: {','.join(sel)}")


def mcp_add(claude, cmd):
    cmd = list(cmd)
    if os.name == "nt" and "--" in cmd and cmd[cmd.index("--") + 1] == "npx":
        k = cmd.index("--") + 1
        cmd[k:k] = ["cmd", "/c"]
    return [claude, "mcp", "add", "-s", "user"] + cmd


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


def cmd_instalar(a):
    if not a.sim:
        sys.exit("Falta --sim. Mostre o plano e peça o OK antes.")
    claude = shutil.which("claude")
    if not claude:
        sys.exit("O comando claude não está no PATH: mostre ao usuário os comandos de references/configuracao.md para ele rodar.")
    mcps, progs = mcps_cadastrados(), programas()
    for i in selecao(a.nivel, a.itens):
        nome, _, login, _, cmd, _, _ = CAT[i]
        if not cmd or login or instalado(i, mcps, progs):
            continue
        if isinstance(cmd, str):
            exe = shutil.which(cmd.split()[0])
            if not exe:
                print(f"PULADO {i}: falta {cmd.split()[0]}")
                continue
            args = [exe] + cmd.split()[1:]
        else:
            if "--" in cmd and not shutil.which(cmd[cmd.index("--") + 1]):
                print(f"PULADO {i}: falta {cmd[cmd.index('--') + 1]}")
                continue
            if "git+" in " ".join(cmd) and not progs["git"]:
                print(f"PULADO {i}: falta git")
                continue
            cmd, aviso = fixar_binario(list(cmd))
            if aviso:
                print(f"       {i}: {aviso}")
            args = mcp_add(claude, cmd)
        try:
            r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
            print(f"{'OK    ' if r.returncode == 0 else 'FALHOU'} {i}: {(r.stdout or r.stderr).strip()[:200]}")
        except (subprocess.TimeoutExpired, OSError) as e:
            print(f"FALHOU {i}: {e}")
    print("MCPs novos aparecem na próxima sessão do Claude Code. Para atualizar um deles depois: npm i -g pacote@versão ou uv tool upgrade nome.")


def cmd_salvar(a):
    mcps, progs = mcps_cadastrados(), programas()
    sel = selecao(a.nivel, a.itens)
    d = pasta_cfg(a.projeto)
    d.mkdir(parents=True, exist_ok=True)
    try:
        cfg = ler_cfg(a.projeto)
    except (OSError, ValueError):
        cfg = {}
    conf = set(cfg.get("confirmados", [])) | {x.strip() for x in (a.confirmados or "").split(",") if x.strip() in CAT}
    ok = {i for i in CAT if instalado(i, mcps, progs, conf)}  # a cadeia vale para tudo que já está ligado, não só para a seleção desta chamada
    cadeia = [c for c in CADEIA if c == "websearch-nativo" or c in ok]
    cfg.update({"nivel": 4 if a.itens else a.nivel, "itens": sel, "confirmados": sorted(conf), "cadeia_busca": cadeia,
                "pendentes": [i for i in sel if i not in ok],
                "configurado_em": date.today().isoformat()})
    (d / "config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    gi = d / ".gitignore"
    if not gi.exists():
        gi.write_text("*\n", encoding="utf-8")
    print(f"Gravado {d / 'config.json'} · cadeia {' > '.join(cadeia)} · pendentes: {', '.join(cfg['pendentes']) or 'nenhum'}")


def cmd_rapido(a):
    proj = Path(a.projeto or os.getcwd())
    skill = Path(__file__).resolve().parent.parent
    base = Path(os.environ["PESQUISA_BASE"]) if os.environ.get("PESQUISA_BASE") else proj / "base-pesquisa"
    falta = [n for n, p in (("config", pasta_cfg(proj) / "config.json"), ("perfil", pasta_cfg(proj) / "perfil-escrita.md"),
                            ("base", base / "INDEX.md")) if not p.exists()]
    pref = f"SKILL={skill.as_posix()} · PY={comando_python()} · "
    if falta:
        linha = f"{pref}PRIMEIRO USO: falta {', '.join(falta)}. Faça só esses passos da Fase 0."
    else:
        try:
            c = ler_cfg(proj)
            pend = c.get("pendentes", [])
            linha = (f"{pref}ok · nível {c.get('nivel')} · cadeia {' > '.join(c.get('cadeia_busca', []))}"
                     + (f" · pendentes: {', '.join(pend)}" if pend else ""))
        except (OSError, ValueError):
            linha = f"{pref}PRIMEIRO USO: config.json inválido. Refaça o passo 1 da Fase 0."
    print(linha)
    try:  # a linha Estado: do SKILL.md só lê este arquivo (cat), sem rodar código
        if pasta_cfg(proj).exists():
            (pasta_cfg(proj) / "estado.txt").write_text(linha + f" (checado em {date.today().isoformat()})\n", encoding="utf-8")
    except OSError:
        pass


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    tudo = [c for v in CAT.values() for c in ([v[4]] if isinstance(v[4], str) else (v[4] or []))] + [v[5] for v in CAT.values()]
    ok(all("@latest" not in str(x) for x in tudo), "nenhum item com @latest")
    ok(all(re.search(r"(==|@)[0-9][\w.+-]*|@[0-9a-f]{40}", " ".join(v[4])) for v in CAT.values() if isinstance(v[4], list) and "--transport" not in v[4]),
       "todo MCP de terceiros (uvx/npx/git) tem versão ou commit fixo")
    pacote_fixo = re.compile(r"^(@[\w.-]+/)?[\w.-]+@\d")
    pacotes = [m for v in CAT.values() for m in re.findall(r"(?:npx\}? -y|npm i -g) (\S+)", v[5] + " " + (" ".join(v[4]) if isinstance(v[4], list) else ""), re.I)]
    ok(len(pacotes) >= 5 and all(pacote_fixo.match(x) for x in pacotes), f"todo pacote npm leva versão fixa ({len(pacotes)} pacotes)")
    ok("duckduckgo" not in CADEIA and "duckduckgo" not in CAT, "DuckDuckGo fora (CAPTCHA constante)")
    ok("reddit-mcp-server@" in " ".join(CAT["reddit"][4]), "Reddit usa reddit-mcp-server (Arctic Shift sem chave)")
    falso = lambda args, timeout=600: (True, "/tmp/g" if "root" in args or "dir" in args else "")
    ok(fixar_binario(["x", "--", "npx", "-y", "naoexiste@1.0.0"], falso)[0][2] == "npx", "fixar_binario cai para npx se não achar o binário")
    ok(fixar_binario(["x", "--", "uvx", "pkg==1"], lambda a, timeout=600: (False, "erro"))[0][2] == "uvx", "fixar_binario cai para uvx se a instalação falhar")
    z = para_os(CAT["brave"][5], win=False)
    ok("read -rsp" not in z and "read -rs BRAVE_API_KEY" in z and "export BRAVE_API_KEY" in z, "Mac/Linux: `read -rs` portátil (sem -p, que o zsh trata como coprocesso)")
    w = para_os(CAT["brave"][5], win=True)
    ok("Read-Host -AsSecureString" in w and "cmd /c brave-search-mcp-server" in w and "npm i -g @brave/brave-search-mcp-server@" in w and "$env:BRAVE_API_KEY" in w,
       "Windows: Read-Host -AsSecureString e binário instalado (`npm i -g` + `cmd /c`)")
    j = para_os(CAT["jev"][5], win=True)
    ok("SetEnvironmentVariable" in j and "{PERSISTIR" not in j, "Jev: chave persistente no Windows sem digitar a chave na linha")
    sobra = [m for v in CAT.values() for x in (True, False) for m in re.findall(r"\{(?:LER|ENV|HDR|NPX|PERSISTIR)\b[^}]*\}", para_os(v[5], win=x))]
    ok(not sobra, "nenhum marcador {LER:..} {ENV:..} {NPX} sobrou nos passos")
    ok(mcp_add("claude", ["x", "--", "npx", "-y", "p@1.0.0"])[:4] == ["claude", "mcp", "add", "-s"], "mcp_add monta o comando")
    py = comando_python()
    ok(bool(py) and "windowsapps" not in py.lower(), f"comando Python real detectado: {py}")
    ok(roda([sys.executable, "--version"]) is not None, "roda() reconhece um Python real")
    for n in (1, 2, 3):
        s, passos, total, ch = plano(n, None)
        ok(len(passos) >= 1 and "sondas" in s, f"plano do nível {n}: {len(passos)} passos, ~{total} min")
    print("selftest setup:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("status")
    for n in ("plano", "instalar", "salvar"):
        p = sp.add_parser(n)
        p.add_argument("--nivel", type=int, choices=[1, 2, 3], default=2)
        p.add_argument("--itens")
        if n == "instalar":
            p.add_argument("--sim", action="store_true")
        if n == "salvar":
            p.add_argument("--projeto")
            p.add_argument("--confirmados", help="itens que o usuário disse que ligou (ex.: exa,parallel)")
    p = sp.add_parser("rapido")
    p.add_argument("--projeto")
    a = ap.parse_args()
    return {"status": cmd_status, "plano": cmd_plano, "instalar": cmd_instalar, "salvar": cmd_salvar, "rapido": cmd_rapido}[a.cmd](a) or 0


if __name__ == "__main__":
    sys.exit(main())
