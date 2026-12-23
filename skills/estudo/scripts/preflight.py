#!/usr/bin/env python3
"""Preflight do /estudo: confere cada ferramenta ANTES de gastar token e diz como consertar.

Regra da pessoa: nunca seguir com função quebrada. Conserte (este script faz o que é seguro
com --consertar) e, se não der, cancele e avise. Saída JSON; código 1 = há falha que bloqueia.

Uso:
  python preflight.py --status-file status.json --modo profunda [--consertar] [--json]
  (status.json = saída de session_connectors_status gravada em arquivo)
  python preflight.py --selftest

Por que existe: no Agent SDK um servidor MCP que falha ao conectar NÃO lança erro, a sessão
segue sem as ferramentas (falha silenciosa). E o Claude Code desiste após 30 s de conexão.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import HOME_CC as CFG, config  # noqa: E402

HOME = Path.home()

# servidor -> (camada, conserto da pessoa se continuar fora)
ESSENCIAIS = {
    "brave-search": "busca L1 (só o coordenador)",
    "searxng": "busca L1/L3 dos batedores",
    "fetch": "leitura bruta de página",
    "jev": "triagem e decisão barata",
    "reddit": "comunidade (Arctic Shift)",
    "youtube": "transcrição de vídeo",
    "xearch": "X sem chave",
}
CONECTORES_ESSENCIAIS = {"Exa Search": "busca semântica dos batedores"}
OPCIONAIS = {
    "video-extract": "vídeo sem legenda",
    "tiktok": "TikTok",
    "twitter-yoppa": "X logado (reserva)",
    "twitter": "X twikit (reserva)",
    "instagram": "Instagram",
    "gemini-browser-mcp": "Gemini Pro (2ª família de modelo)",
    "Parallel Search": "busca reserva",
    "Search1API": "busca reserva",
    "duckduckgo": "só leitura de página",
}
POR_MODO = {  # o que vira essencial conforme o modo
    "relampago": {"brave-search", "fetch"},
    "economico": {"brave-search", "searxng", "fetch", "jev"},
}


def _http(url: str, timeout: float = 6.0, headers: dict | None = None) -> int:
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "estudo-preflight/1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def _porta_ocupada(porta: int) -> bool:
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", porta)) == 0


def _run(cmd: list[str], timeout: int = 60) -> tuple[int, str]:
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return p.returncode, (p.stdout + p.stderr)[-400:]
    except Exception as e:  # noqa: BLE001
        return 99, str(e)


def instaladas():
    f = config().get("ferramentas")
    return list(f) if isinstance(f, list) else None


def avaliar_status(status: dict, modo: str, instaladas_mcp=None) -> list[dict]:
    """Falhas de MCP a partir da saída de session_connectors_status (função pura)."""
    falhas = []
    por_nome = {s.get("name"): s for s in status.get("servers", [])}
    # o conector Exa aparece como "Exa" ou "Exa Search" conforme a versão do app
    for apelido, canonico in (("Exa", "Exa Search"), ("Search1API", "plugin:search1api:search1api")):
        if apelido in por_nome and canonico not in por_nome:
            por_nome[canonico] = por_nome[apelido]
        if canonico in por_nome and apelido not in por_nome:
            por_nome[apelido] = por_nome[canonico]
    essenciais = {**ESSENCIAIS, **CONECTORES_ESSENCIAIS}
    # o que a pessoa escolheu não instalar não é falha: a busca segue pelas ferramentas que ela tem
    tem = instaladas() if instaladas_mcp is None else instaladas_mcp
    if tem is not None:
        essenciais = {("Exa Search" if n == "exa" and "exa" not in por_nome else n): {**ESSENCIAIS, "exa": "busca semântica"}.get(n, "ferramenta instalada") for n in tem}
    if modo in POR_MODO:
        essenciais = {k: v for k, v in essenciais.items() if k in POR_MODO[modo]}
    for nome, papel in {**essenciais, **OPCIONAIS}.items():
        s = por_nome.get(nome)
        bloqueia = nome in essenciais
        if s is None:
            if bloqueia:
                falhas.append({"item": nome, "papel": papel, "bloqueia": True,
                               "causa": "não configurado nesta sessão",
                               "conserto_dono": f"conversa aberta antes da instalação? abra uma nova. Senão: consertar pelo instalador, ou ligar o conector {nome}"})
            continue
        st = s.get("status")
        if st == "connected":
            continue
        if st == "disabled" and not bloqueia:
            continue
        erro = s.get("error", "") or st
        conserto = "digite /mcp e clique em Reconectar em " + nome
        auto = None
        if "timed out" in erro:
            auto = "MCP_TIMEOUT=120000 em settings.json + binário fixo (setup.py --corrigir)"
        if st == "needs_auth":
            conserto = f"/mcp → entrar em {nome} (login é da pessoa)"
        if st == "disabled":
            conserto = f"ligar o conector {nome} (set_session_connector_enabled, com OK da pessoa)"
        falhas.append({"item": nome, "papel": papel, "bloqueia": bloqueia, "causa": erro[:160],
                       "conserto_auto": auto, "conserto_dono": conserto})
    return falhas


def checar_ambiente(consertar: bool) -> tuple[list[dict], list[str], dict]:
    falhas, feitos, estado = [], [], {}
    # MCP_TIMEOUT
    sett = CFG / "settings.json"
    legivel = True
    try:
        d = json.loads(sett.read_text(encoding="utf-8-sig"))
        if not isinstance(d, dict): raise ValueError
    except Exception:  # existe e não dá para ler: nunca regravar, seria apagar permissões e ganchos da pessoa
        d, legivel = {}, False
    if not (d.get("env") or {}).get("MCP_TIMEOUT"):
        if consertar and legivel:
            d.setdefault("env", {})["MCP_TIMEOUT"] = "120000"
            sett.write_text(json.dumps(d, indent=2, ensure_ascii=False), encoding="utf-8")
            feitos.append("MCP_TIMEOUT=120000 gravado (vale na próxima sessão)")
        else:
            falhas.append({"item": "MCP_TIMEOUT", "bloqueia": False,
                           "causa": "limite de conexão padrão (30 s) derruba MCPs na partida",
                           "conserto_auto": "preflight.py --consertar"})
    # Docker + SearXNG
    lista = instaladas()
    if shutil.which("docker") and (lista is None or "searxng" in lista):
        rc, _ = _run(["docker", "info", "--format", "{{.ServerVersion}}"], 20)
        estado["docker_aberto"] = rc == 0
        if rc != 0 and consertar:
            exe = Path(r"C:\Program Files\Docker\Docker\Docker Desktop.exe")
            if exe.exists():
                subprocess.Popen([str(exe)])
                feitos.append("Docker Desktop aberto (anote docker_aberto_pela_skill)")
                estado["docker_aberto_pela_skill"] = True
                for _ in range(24):
                    if _run(["docker", "info"], 10)[0] == 0:
                        break
                    import time; time.sleep(5)
        if _http("http://localhost:8888/search?q=teste&format=json") != 200:
            if consertar:
                _run(["docker", "start", "searxng"], 60)
                import time; time.sleep(4)
            if _http("http://localhost:8888/search?q=teste&format=json") == 200:
                feitos.append("SearXNG ligado")
            else:
                falhas.append({"item": "SearXNG", "bloqueia": True, "causa": "localhost:8888 não responde",
                               "conserto_auto": "abrir Docker Desktop e docker start searxng"})
    # Jev
    from jev import _chave
    if not _chave() and (lista is None or "jev" in lista):
        falhas.append({"item": "Jev", "bloqueia": False, "causa": "TYPESAFE_API_KEY ausente: tudo cai para regra local",
                       "conserto_dono": "pôr a chave nas variáveis de ambiente do Windows"})
    # xearch: syndication do X bloqueada desde 12/2026; patch local cai no FxTwitter
    xs = list((HOME / "AppData/Roaming/uv/tools/xearch-mcp").glob("Lib/site-packages/xearch_mcp/syndication.py"))
    if xs and "_fx_to_syndication" not in xs[0].read_text(encoding="utf-8", errors="ignore"):
        if _http("https://cdn.syndication.twimg.com/tweet-result?id=20&token=a") == 403:
            falhas.append({"item": "xearch", "bloqueia": False,
                           "causa": "syndication do X dá 403 e o patch FxTwitter sumiu (reinstalação?)",
                           "conserto_auto": "reaplicar patch: ver references/connectors.md, seção xearch"})
    # Gemini (ponte por extensão no Brave, porta 8085, uma sessão por vez)
    log = HOME / "AppData/Roaming/npm/node_modules/gemini-browser-mcp/server.log"
    if log.exists():
        cauda = log.read_text(encoding="utf-8", errors="ignore")[-1500:]
        if "No Gemini tab open" in cauda or "not connected" in cauda.split("CallToolRequest")[-1]:
            estado["gemini"] = "ponte sem aba ou sem extensão"
            falhas.append({"item": "gemini-browser-mcp", "bloqueia": False,
                           "causa": estado["gemini"],
                           "conserto_auto": "abrir https://gemini.google.com/app no BRAVE (a extensão está lá)",
                           "conserto_dono": "se seguir falhando: brave://extensions → recarregar 'Gemini Bridge'"})
    # Cotas
    for nome in ("brave", "firecrawl"):
        if not (CFG / f"contador-{nome}.json").exists():
            falhas.append({"item": f"contador-{nome}", "bloqueia": False, "causa": "arquivo de cota ausente",
                           "conserto_auto": "budget.py status " + nome})
    return falhas, feitos, estado


def selftest() -> None:
    TODAS = list(ESSENCIAIS) + ["Exa Search"]
    st = {"servers": [
        {"name": "brave-search", "status": "failed", "error": "connection timed out after 30000ms"},
        {"name": "searxng", "status": "connected"}, {"name": "fetch", "status": "connected"},
        {"name": "jev", "status": "connected"}, {"name": "reddit", "status": "connected"},
        {"name": "youtube", "status": "connected"}, {"name": "xearch", "status": "connected"},
        {"name": "Exa Search", "status": "connected"},
        {"name": "tiktok", "status": "failed", "error": "timed out"},
        {"name": "tavily", "status": "needs_auth"},
    ]}
    f = avaliar_status(st, "profunda", TODAS)
    nomes = {x["item"]: x for x in f}
    assert nomes["brave-search"]["bloqueia"] and "MCP_TIMEOUT" in nomes["brave-search"]["conserto_auto"]
    assert not nomes["tiktok"]["bloqueia"]
    assert "tavily" not in nomes
    assert [x["item"] for x in avaliar_status(st, "relampago", TODAS) if x["bloqueia"]] == ["brave-search"]
    st["servers"][0]["status"] = "connected"
    assert not [x for x in avaliar_status(st, "profunda", TODAS) if x["bloqueia"]]
    assert not [x for x in avaliar_status({"servers": [{"name": "exa", "status": "connected"}, {"name": "fetch", "status": "connected"}]}, "profunda", ["exa", "fetch"]) if x["bloqueia"]]
    assert [x["item"] for x in avaliar_status({"servers": [{"name": "fetch", "status": "connected"}]}, "profunda", ["reddit", "fetch"]) if x["bloqueia"]] == ["reddit"]
    print("selftest OK")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--status-file")
    ap.add_argument("--modo", default="profunda")
    ap.add_argument("--consertar", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        selftest(); return 0
    falhas = []
    if a.status_file:
        falhas += avaliar_status(json.loads(Path(a.status_file).read_text(encoding="utf-8")), a.modo)
    f2, feitos, estado = checar_ambiente(a.consertar)
    falhas += f2
    bloq = [f for f in falhas if f.get("bloqueia")]
    out = {"ok": not bloq, "bloqueiam": len(bloq), "falhas": falhas, "consertado_agora": feitos, "estado": estado,
           "regra": "bloqueiam>0: conserte e rode de novo; se não der, CANCELE o estudo e avise a pessoa"}
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 1 if bloq else 0


if __name__ == "__main__":
    sys.exit(main())
