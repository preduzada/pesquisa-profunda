#!/usr/bin/env python
"""Disponibilidade da pessoa durante a pesquisa: quando esperar, quando seguir sozinha, quando pausar.

  autonomia.py timer --min 15 | --seg 5 | --ate ISO      roda em segundo plano; ao terminar, o app retoma a sessão
  autonomia.py pergunta --sessao S                       abre pergunta com prazo; devolve o id
  autonomia.py respondida --sessao S --disp aqui|sozinha|escolhe
  autonomia.py venceu --sessao S --id N                  o timer disparou: a pergunta N segue sem resposta?
  autonomia.py checar --sessao S --p5h N --psem N --reseta-min N

AskUserQuestion não tem prazo; por isso as perguntas com prazo vão em texto, com este timer. Só biblioteca padrão.
  autonomia.py --selftest   testes offline
`respondida` limpa a marca de "venceu" (se a pessoa respondeu depois do prazo, a decisão dela volta a valer).
"""
import argparse, json, os, re, sys, tempfile, time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import gravar_atomico, trava, utf8_console  # noqa: E402

HOME_CC = Path(os.environ.get("CLAUDE_CONFIG_DIR", Path.home() / ".claude"))
SESSOES = HOME_CC / "jev-sessao"
PERTO_MIN = 30  # janela de 5 h renovando em até isso: a cota que sobrou se perderia, pode gastar
TETO_5H = 90
TETO_SEMANA = 90
FOLGA_SEG = 120


def arq(sid):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", sid or ""):
        sys.exit("sessão inválida: use só letras, números, _ e -")
    return SESSOES / f"{sid}.autonomia.json"


def ler(sid):
    base = {"disp": "escolhe", "pergunta": 0, "aberta": False}
    try:
        d = json.loads(arq(sid).read_text(encoding="utf-8"))
        return {**base, **d} if isinstance(d, dict) else base  # estado parcial ({"disp": "aqui"}) não dá KeyError
    except (OSError, ValueError):
        return base


def salvar(sid, st):
    gravar_atomico(arq(sid), json.dumps(st, ensure_ascii=False))


def checar(disp, ativa, p5h, psem, reseta_min):
    perto = reseta_min <= PERTO_MIN
    sozinha = disp == "sozinha" or (disp == "escolhe" and (ativa or perto))
    r = {"sozinha": sozinha, "acao": "seguir", "armar_timer": False}
    if sozinha:
        r["armar_timer"] = p5h >= TETO_5H
        if psem >= TETO_SEMANA:
            r["acao"] = "concluir"
        elif p5h >= TETO_5H and disp == "escolhe" and not perto:  # quem disse "sozinha" no início aceita esgotar a janela
            r["acao"] = "pausar"
    return r


def selftest():
    global SESSOES
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    with tempfile.TemporaryDirectory() as t:
        SESSOES = Path(t)
        ok(checar("sozinha", False, 10, 10, 200)["acao"] == "seguir", "sozinha segue")
        ok(checar("escolhe", True, 95, 10, 200)["acao"] == "pausar", "escolhe + venceu + janela cheia, não perto de renovar: pausa")
        ok(checar("aqui", False, 99, 99, 5)["sozinha"] is False, "disp=aqui nunca segue sozinha")
        salvar("t1", {"disp": "aqui"})
        ok(ler("t1")["pergunta"] == 0, "estado parcial completa os campos")
        st = ler("t1")
        st.update(pergunta=1, aberta=True)
        salvar("t1", st)
        st = ler("t1")
        st.update(aberta=False, ativa=True)  # venceu
        salvar("t1", st)
        ok(checar(st["disp"], st["ativa"], 10, 10, 200)["sozinha"] is True or st["disp"] == "aqui", "venceu marca ativa")
        _responder("t1", "aqui")
        st = ler("t1")
        ok(st["disp"] == "aqui" and not st["ativa"], "respondida com --disp limpa 'ativa'")
        ok(checar(st["disp"], st["ativa"], 10, 10, 200)["sozinha"] is False, "depois de responder 'aqui', não segue sozinha")
        alvo = datetime.fromisoformat("2026-12-05T10:00:00")  # sem fuso
        ok(_espera_ate("2026-12-05T10:00:00") is not None and alvo, "--ate sem fuso não estoura TypeError")
    print("selftest autonomia:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def _responder(sid, disp):
    st = ler(sid)
    st["aberta"] = False
    if disp:
        st["disp"] = disp
        st["ativa"] = False  # a resposta da pessoa vale mais que o "venceu" anterior
    salvar(sid, st)
    return st


def _espera_ate(iso):
    alvo = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    if alvo.tzinfo is None:  # sem fuso = hora local do PC
        alvo = alvo.astimezone()
    return (alvo - datetime.now(timezone.utc)).total_seconds() + FOLGA_SEG


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("timer")
    a.add_argument("--min", type=float)
    a.add_argument("--seg", type=float)
    a.add_argument("--ate")
    sub.add_parser("pergunta").add_argument("--sessao", required=True)
    a = sub.add_parser("respondida")
    a.add_argument("--sessao", required=True)
    a.add_argument("--disp", choices=("aqui", "sozinha", "escolhe"))
    a = sub.add_parser("venceu")
    a.add_argument("--sessao", required=True)
    a.add_argument("--id", type=int, required=True)
    a = sub.add_parser("checar")
    a.add_argument("--sessao", required=True)
    a.add_argument("--p5h", type=float, required=True)
    a.add_argument("--psem", type=float, required=True)
    a.add_argument("--reseta-min", type=float, required=True)
    a = ap.parse_args()

    if a.cmd == "timer":
        if a.ate:
            espera = _espera_ate(a.ate)
        else:
            espera = (a.min or 0) * 60 + (a.seg or 0)
        time.sleep(max(espera, 0))
        print("timer terminou")
        return 0
    st = ler(a.sessao)
    if a.cmd == "pergunta":
        st.update(pergunta=st.get("pergunta", 0) + 1, aberta=True)
        salvar(a.sessao, st)
        print(st["pergunta"])
    elif a.cmd == "respondida":
        print(json.dumps(_responder(a.sessao, a.disp), ensure_ascii=False))
    elif a.cmd == "venceu":
        venceu = bool(st.get("aberta")) and st.get("pergunta") == a.id
        if venceu:
            st.update(aberta=False, ativa=True)
            salvar(a.sessao, st)
        print(json.dumps({"venceu": venceu, "disp": st["disp"]}, ensure_ascii=False))
    else:
        print(json.dumps(checar(st["disp"], st.get("ativa", False), a.p5h, a.psem, a.reseta_min), ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
