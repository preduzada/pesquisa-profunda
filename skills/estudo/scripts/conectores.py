#!/usr/bin/env python
"""Decide quais conectores ligar e desligar para a pesquisa e lembra o que foi desligado.

  conectores.py plano --status-file arq.json [--financas] [--demanda exa,parallel,...]   lê a saída de session_connectors_status
  conectores.py --selftest
  conectores.py registrar --sessao S [--ligados a,b] [--desligados c,d]
  conectores.py pendente --sessao S                         o que perguntar à pessoa no fim
  conectores.py religados --sessao S                        limpa o registro

Quem aplica é o coordenador, com as ferramentas do app. Só biblioteca padrão.
"""
import argparse, json, os, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import gravar_atomico, utf8_console  # noqa: E402

HOME_CC = Path(os.environ.get("CLAUDE_CONFIG_DIR", Path.home() / ".claude"))
SESSOES = HOME_CC / "jev-sessao"

PESQUISA = {"deepwiki github", "hugging face", "consensus", "elicit"}  # grátis ou sem custo por uso: ligados em toda pesquisa
# gastam crédito de terceiro (regra 1e: Exa e X só sob demanda; "sozinha" nunca gasta): só entram com --demanda NOME
SOB_DEMANDA = {"exa": "exa search", "parallel": "parallel search", "parallel-task": "parallel task", "search1api": "search1api",
               "tinyfish": "tinyfish", "apify": "apify web scraping"}
FINANCAS = {"banco central", "twelve data", "frank furter"}  # fonte de dado, só em tema financeiro
FORA = {"21st", "canva", "claude docs", "figma", "mobbin", "sanity", "webflow"}
DUPLICADOS = {"firecrawl"}  # o firecrawl-key já cobre, com cota controlada


def registro(sid):
    import re
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", sid or ""):
        sys.exit("sessão inválida: use só letras, números, _ e -")
    return SESSOES / f"{sid}.conectores.json"


def ler(sid):
    try:
        return json.loads(registro(sid).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"ligados": [], "desligados": []}


def plano(status, financas=False, demanda=()):
    if not isinstance(status, dict):
        raise ValueError("o arquivo de status deve ser o JSON de session_connectors_status ({\"servers\": [...]})")
    uteis = PESQUISA | (FINANCAS if financas else set()) | {SOB_DEMANDA[d] for d in demanda if d in SOB_DEMANDA}
    p = {"ligar": [], "desligar": [], "reconectar": [], "dono": [], "fora_do_alcance": [], "desconhecidos": []}
    for s in status.get("servers", []):
        nome, tipo, st = s.get("name", ""), s.get("kind"), s.get("status")
        chave = nome.lower()
        if tipo == "connector":
            if chave in uteis:
                if st == "disabled":
                    p["ligar"].append(nome)
                elif st == "failed":
                    p["reconectar"].append(nome)
                elif st == "needs_auth":
                    p["dono"].append(nome)
            elif chave in FORA or chave in DUPLICADOS or chave in FINANCAS:
                if st != "disabled":
                    p["desligar"].append(nome)
            elif st != "disabled":
                p["desconhecidos"].append(nome)
        elif tipo == "plugin":
            if st == "connected":
                p["fora_do_alcance"].append(nome)
        elif st in ("needs_auth", "failed"):
            p["dono"].append(nome)
    p["pausa"] = bool(p["ligar"] or p["desligar"] or p["reconectar"])  # o app só aplica ao fim do turno
    return p


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    st = {"servers": [{"name": "Exa Search", "kind": "connector", "status": "disabled"},
                      {"name": "Consensus", "kind": "connector", "status": "disabled"},
                      {"name": "Figma", "kind": "connector", "status": "connected"}]}
    p = plano(st)
    ok(p["ligar"] == ["Consensus"] and "Exa Search" not in p["ligar"], "Exa NÃO é ligado por padrão (só sob demanda)")
    ok("Exa Search" in plano(st, demanda=("exa",))["ligar"], "--demanda exa liga o Exa")
    ok(p["desligar"] == ["Figma"] and p["pausa"], "desliga o que é de design e pede pausa")
    try:
        plano([])
        ok(False, "lista devia dar erro claro")
    except ValueError:
        ok(True, "JSON em lista dá erro claro (sem AttributeError)")
    print("selftest conectores:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("plano")
    a.add_argument("--status-file", required=True)
    a.add_argument("--financas", action="store_true")
    a.add_argument("--demanda", default="", help="liga sob demanda: exa,parallel,parallel-task,search1api,tinyfish,apify")
    a = sub.add_parser("registrar")
    a.add_argument("--sessao", required=True)
    a.add_argument("--ligados", default="")
    a.add_argument("--desligados", default="")
    for c in ("pendente", "religados"):
        sub.add_parser(c).add_argument("--sessao", required=True)
    a = ap.parse_args()

    if a.cmd == "plano":
        try:
            status = json.loads(Path(a.status_file).read_text(encoding="utf-8-sig"))
            print(json.dumps(plano(status, a.financas, tuple(x.strip() for x in a.demanda.split(",") if x.strip())), ensure_ascii=False, indent=1))
        except (OSError, ValueError) as e:
            print(f"ERRO plano: {e}", file=sys.stderr)
            return 2
    elif a.cmd == "registrar":
        r = ler(a.sessao)
        for campo, valor in (("ligados", a.ligados), ("desligados", a.desligados)):
            r[campo] = sorted(set(r[campo]) | {x.strip() for x in valor.split(",") if x.strip()})
        gravar_atomico(registro(a.sessao), json.dumps(r, ensure_ascii=False))
        print(json.dumps(r, ensure_ascii=False))
    elif a.cmd == "pendente":
        print(json.dumps(ler(a.sessao), ensure_ascii=False))
    else:
        registro(a.sessao).unlink(missing_ok=True)
        print("registro limpo")


if __name__ == "__main__":
    sys.exit(main())
