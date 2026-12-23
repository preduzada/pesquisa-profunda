#!/usr/bin/env python3
"""Contador de orçamento mensal/diário para Brave e Firecrawl (cota 1000/ciclo cada; outros serviços valem o mesmo).

Segue as regras do ~/.claude/CLAUDE.md:
  - arquivos ~/.claude/contador-<servico>.json (ou a pasta de --dir / PESQUISA_BUDGET_DIR: nuvem e testes)
  - formato {"mes","usadas_mes","dia","usadas_dia","teto_dia"}
  - no 1º uso de cada dia: teto_dia = max(1, floor((1000 - usadas_mes) / dias_restantes_no_ciclo)), contando hoje
  - ao virar o ciclo, zera usadas_mes
  - Brave: mês calendário. Firecrawl: mês calendário, ou ciclo que renova no dia N se o arquivo
    tiver a chave opcional "renova_dia" (use o comando renew-day).
A pasta NÃO segue CLAUDE_CONFIG_DIR de propósito: a cota é da chave do Brave/Firecrawl, que vale para as duas contas do Claude.

Uso:
  budget.py status brave|firecrawl
  budget.py use brave|firecrawl [--n 1]     # exit 0 = liberado e contado, exit 1 = BLOQUEADO (passe ao próximo da cadeia)
  budget.py renew-day firecrawl 17          # dia de renovação mostrado no painel (1 a 31); não zera o uso do mês
  budget.py --selftest                      # testes offline em pasta temporária
Opções: --dir PASTA (ou variável PESQUISA_BUDGET_DIR). Exit 2 = contador ilegível (nada é zerado: conserte ou apague o arquivo).
Para Firecrawl, conte em CRÉDITOS (o resultado traz creditsUsed; uma busca costuma custar 2).
Chamadas em paralelo são seguras (trava de arquivo + gravação atômica).
"""
import argparse, calendar, json, math, os, re, sys, tempfile
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import gravar_atomico, ler_texto, trava, utf8_console  # noqa: E402

QUOTA = 1000
NOME_OK = re.compile(r"[a-z0-9_-]{1,40}")


class ContadorIlegivel(Exception):
    pass


def pasta_base(override=None):
    return Path(override or os.environ.get("PESQUISA_BUDGET_DIR") or (Path.home() / ".claude"))


def path_for(name, base):
    return base / f"contador-{name}.json"


def cycle(today, renova_dia):
    """Retorna (id_do_ciclo, ultimo_dia_do_ciclo)."""
    if not renova_dia:
        last = date(today.year, today.month, calendar.monthrange(today.year, today.month)[1])
        return today.strftime("%Y-%m"), last

    def clamp(y, m):
        return date(y, m, min(renova_dia, calendar.monthrange(y, m)[1]))
    start = clamp(today.year, today.month)
    if start > today:
        py, pm = (today.year, today.month - 1) if today.month > 1 else (today.year - 1, 12)
        start = clamp(py, pm)
    ny, nm = (start.year, start.month + 1) if start.month < 12 else (start.year + 1, 1)
    end = clamp(ny, nm) - timedelta(days=1)
    return start.strftime("%Y-%m-%d"), end


def ler(p):
    """Arquivo ausente = contador novo. Arquivo ilegível = erro (nunca vira 'zero usadas': o orçamento sumiria sem aviso)."""
    p = Path(p)
    if not p.exists():
        return {}
    try:
        d = json.loads(ler_texto(p))
        if not isinstance(d, dict):
            raise ValueError("não é um objeto JSON")
        for k in ("usadas_mes", "usadas_dia", "teto_dia", "renova_dia"):
            if k in d and (isinstance(d[k], bool) or not isinstance(d[k], int) or d[k] < 0):
                raise ValueError(f"campo {k} inválido")
        return d
    except (OSError, ValueError) as e:
        raise ContadorIlegivel(f"contador ilegível: {p} ({e}). Nada foi zerado. Conserte o JSON "
                               '(formato {"mes":"AAAA-MM","usadas_mes":N,"dia":"AAAA-MM-DD","usadas_dia":N,"teto_dia":N}) '
                               "ou apague o arquivo para recomeçar (perde a contagem).")


def salvar(name, base, data):
    ordered = {k: data[k] for k in ("mes", "usadas_mes", "dia", "usadas_dia", "teto_dia") if k in data}
    if data.get("renova_dia"):
        ordered["renova_dia"] = data["renova_dia"]
    gravar_atomico(path_for(name, base), json.dumps(ordered, ensure_ascii=False) + "\n")


def carregar(name, base, today=None):
    today = today or date.today()
    data = ler(path_for(name, base))
    cid, end = cycle(today, data.get("renova_dia"))
    changed = not data
    if data.get("mes") != cid:
        data.update(mes=cid, usadas_mes=0)
        data["dia"] = None
        changed = True
    if data.get("dia") != today.isoformat():
        remaining = (end - today).days + 1
        data["teto_dia"] = max(1, math.floor((QUOTA - data.get("usadas_mes", 0)) / max(1, remaining)))
        data.update(dia=today.isoformat(), usadas_dia=0)
        changed = True
    for k, v in (("usadas_mes", 0), ("usadas_dia", 0), ("teto_dia", 1)):
        data.setdefault(k, v)
    if changed:
        salvar(name, base, data)
    return data, end


def usar(name, base, n=1, today=None):
    """Retorna (codigo, mensagem). Conta só se liberar."""
    with trava(base, ".trava-budget"):
        data, _ = carregar(name, base, today)
        saldo_mes = QUOTA - data["usadas_mes"]
        saldo_dia = data["teto_dia"] - data["usadas_dia"]
        nota = ""
        if n > saldo_mes:
            ok = False
        elif n > saldo_dia:
            # um pedido maior que o teto do dia nunca caberia: libera 1 vez no dia (se ainda cabe no mês) em vez de travar para sempre
            ok = data["usadas_dia"] == 0 and n > data["teto_dia"]
            nota = f" (pedido de {n} passa do teto diário {data['teto_dia']}, mas cabe no mês: liberado como exceção do dia)" if ok else ""
        else:
            ok = True
        if not ok:
            return 1, (f"BLOQUEADO {name}: teto do dia {data['usadas_dia']}/{data['teto_dia']}, mês {data['usadas_mes']}/{QUOTA}. "
                       "Pule para o próximo da cadeia.")
        data["usadas_dia"] += n
        data["usadas_mes"] += n
        salvar(name, base, data)
        return 0, f"OK {name}: hoje {data['usadas_dia']}/{data['teto_dia']}, mês {data['usadas_mes']}/{QUOTA}{nota}"


def renovar_dia(name, base, d, today=None):
    """Troca o ciclo para 'renova no dia d' PRESERVANDO usadas_mes (o ciclo atual contém hoje, então o uso continua valendo)."""
    today = today or date.today()
    with trava(base, ".trava-budget"):
        data, _ = carregar(name, base, today)
        data["renova_dia"] = d
        data["mes"] = cycle(today, d)[0]
        data["dia"] = None  # recalcula o teto do dia com o fim do novo ciclo
        salvar(name, base, data)
        carregar(name, base, today)
    return f"{name}: ciclo renova no dia {d} (uso do mês preservado)"


def status(name, base, today=None):
    with trava(base, ".trava-budget"):
        data, end = carregar(name, base, today)
    saldo_mes = QUOTA - data["usadas_mes"]
    saldo_dia = data["teto_dia"] - data["usadas_dia"]
    return (f"{name}: mês {data['mes']} usadas {data['usadas_mes']}/{QUOTA} (saldo {saldo_mes}) | "
            f"hoje {data['usadas_dia']}/{data['teto_dia']} (saldo do dia {max(0, saldo_dia)}) | ciclo termina {end}")


def selftest():
    from concurrent.futures import ThreadPoolExecutor
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or c
    res = []
    with tempfile.TemporaryDirectory() as t:
        base = Path(t)
        hoje = date(2026, 12, 5)
        res.append(ok(cycle(date(2026, 12, 5), None) == ("2026-12", date(2026, 12, 31)), "ciclo mês calendário"))
        res.append(ok(cycle(date(2026, 12, 5), 27) == ("2026-11-27", date(2026, 12, 26)), "ciclo que renova no dia 27"))
        res.append(ok(cycle(date(2026, 2, 5), 31)[1] == date(2026, 2, 27), "renova dia 31 em fevereiro (clamp)"))
        c, m = usar("brave", base, 1, hoje)
        res.append(ok(c == 0 and "mês 1/1000" in m, "use conta 1"))
        with ThreadPoolExecutor(10) as ex:
            rs = list(ex.map(lambda _: usar("brave", base, 1, hoje)[0], range(10)))
        res.append(ok(rs.count(0) == 10 and carregar("brave", base, hoje)[0]["usadas_mes"] == 11, "10 usos em paralelo contam todos (11 no total)"))
        res.append(ok("usadas 11/1000" in status("brave", base, hoje), "status"))
        # teto do dia: 1000/27 dias = 37
        data, _ = carregar("brave", base, hoje)
        res.append(ok(data["teto_dia"] == 37, f"teto do dia = 37 (veio {data['teto_dia']})"))
        c, m = usar("brave", base, 40, hoje)
        res.append(ok(c == 1, "n=40 passa do saldo do dia e o dia já foi usado: bloqueia"))
        c, m = usar("firecrawl", base, 50, hoje)
        res.append(ok(c == 0 and "exceção do dia" in m, "n maior que o teto no 1º uso do dia e cabendo no mês: libera uma vez"))
        res.append(ok(usar("firecrawl", base, 2000, hoje)[0] == 1, "n maior que o saldo do mês: bloqueia"))
        # renew-day preserva o uso
        renovar_dia("brave", base, 27, hoje)
        res.append(ok(carregar("brave", base, hoje)[0]["usadas_mes"] == 11, "renew-day NÃO zera usadas_mes"))
        # arquivo corrompido = erro, nada zerado
        path_for("brave", base).write_text('{"mes": "2026-12", "usadas_mes": ', encoding="utf-8")
        try:
            carregar("brave", base, hoje)
            res.append(ok(False, "arquivo corrompido devia dar erro"))
        except ContadorIlegivel:
            res.append(ok(True, "arquivo corrompido = erro claro (não vira zero)"))
        res.append(ok(not NOME_OK.fullmatch("../x") and NOME_OK.fullmatch("brave"), "nome de serviço validado"))
    print("selftest budget:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["status", "use", "renew-day"])
    ap.add_argument("name", help="brave, firecrawl ou outro serviço (a-z, 0-9, _ e -)")
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--n", type=int, default=1)
    ap.add_argument("--dir", help="pasta dos contadores (padrão: PESQUISA_BUDGET_DIR ou ~/.claude)")
    a = ap.parse_args()
    if not NOME_OK.fullmatch(a.name):
        sys.exit("nome de serviço inválido: use só a-z, 0-9, _ e - (ex.: brave, firecrawl)")
    if a.n < 1:
        sys.exit("--n precisa ser 1 ou mais")
    base = pasta_base(a.dir)
    try:
        if a.cmd == "renew-day":
            if a.arg is None or not a.arg.isdigit() or not 1 <= int(a.arg) <= 31:
                sys.exit("renew-day precisa do dia de renovação, de 1 a 31: budget.py renew-day firecrawl 17")
            print(renovar_dia(a.name, base, int(a.arg)))
            return 0
        if a.cmd == "status":
            print(status(a.name, base))
            return 0
        code, msg = usar(a.name, base, a.n)
        print(msg)
        return code
    except ContadorIlegivel as e:
        print(f"ERRO {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
