#!/usr/bin/env python3
"""Contador de cota mensal com teto diário para conectores pagos ou limitados (Brave, Firecrawl, outros).

  budget.py status <servico>
  budget.py use <servico> [--n 1]       exit 0 = liberado e contado; exit 1 = BLOQUEADO (passe ao próximo da cadeia); exit 2 = contador ilegível
  budget.py cota <servico> <N>          grava a cota mensal (N >= 0); serviço sem cota só é contado
  budget.py renew-day <servico> <DIA>   dia de renovação do ciclo (1 a 31), se a conta não renova no dia 1; não zera o uso do mês
  budget.py --selftest                  testes offline em pasta temporária

A cota é da conta, não do projeto. Pasta: --dir, senão variável PESQUISA_BUDGET_DIR, senão ~/.claude/pesquisa-profunda/
(ou CLAUDE_CONFIG_DIR/pesquisa-profunda/). Arquivos: cotas.json e contadores/<servico>.json.
Cotas padrão: brave 1000, firecrawl 500 (confira o seu plano e ajuste com `cota`).
Teto do dia, recalculado no 1º uso do dia: floor((cota - usadas_mes) / dias_restantes_no_ciclo, contando hoje), no mínimo 1
enquanto sobra cota no ciclo; 0 quando a cota acabou. Para Firecrawl, conte em CRÉDITOS (uma busca custa cerca de 2).
Chamadas em paralelo são seguras (trava de arquivo + gravação atômica). Arquivo ilegível = erro: nada é zerado.
"""
import argparse, calendar, json, math, os, re, sys, tempfile
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import gravar_atomico, ler_texto, pasta_usuario, trava, utf8_console  # noqa: E402

PADRAO = {"brave": 1000, "firecrawl": 500}
NOME_OK = re.compile(r"[a-z0-9_-]{1,40}")


class ContadorIlegivel(Exception):
    pass


def pasta_base(override=None):
    return Path(override or os.environ.get("PESQUISA_BUDGET_DIR") or pasta_usuario())


def ler_json(p, rotulo="arquivo"):
    """Ausente = vazio. Ilegível = erro (nunca vira 'zero usadas': o orçamento sumiria sem aviso)."""
    p = Path(p)
    if not p.exists():
        return {}
    try:
        d = json.loads(ler_texto(p))
        if not isinstance(d, dict):
            raise ValueError("não é um objeto JSON")
        for k in ("usadas_mes", "usadas_dia", "teto_dia", "renova_dia"):
            if k in d and d[k] is not None and (isinstance(d[k], bool) or not isinstance(d[k], int) or d[k] < 0):
                raise ValueError(f"campo {k} inválido")
        return d
    except (OSError, ValueError) as e:
        raise ContadorIlegivel(f"{rotulo} ilegível: {p} ({e}). Nada foi zerado. Conserte o JSON ou apague o arquivo para recomeçar (perde a contagem).")


def cotas(base):
    c = dict(PADRAO)
    for k, v in ler_json(base / "cotas.json", "arquivo de cotas").items():
        if isinstance(v, int) and not isinstance(v, bool) and v >= 0:
            c[k] = v
    return c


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


def arq(base, s):
    return base / "contadores" / f"{s}.json"


def salvar(base, s, d):
    ordem = {k: d[k] for k in ("mes", "usadas_mes", "dia", "usadas_dia", "teto_dia") if k in d}
    if d.get("renova_dia"):
        ordem["renova_dia"] = d["renova_dia"]
    gravar_atomico(arq(base, s), json.dumps(ordem, ensure_ascii=False) + "\n")


def carregar(base, s, today=None):
    """Retorna (dados, fim_do_ciclo, cota). Recalcula o teto no 1º uso do dia e zera o mês ao virar o ciclo."""
    today = today or date.today()
    d = ler_json(arq(base, s), "contador")
    q = cotas(base).get(s)
    cid, fim = cycle(today, d.get("renova_dia"))
    mudou = not d
    if d.get("mes") != cid:
        d.update(mes=cid, usadas_mes=0, dia=None)
        mudou = True
    d.setdefault("usadas_mes", 0)
    if d.get("dia") != today.isoformat():
        resto = max(1, (fim - today).days + 1)
        sobra = None if q is None else q - d["usadas_mes"]
        d["teto_dia"] = None if q is None else (0 if sobra <= 0 else max(1, math.floor(sobra / resto)))
        d.update(dia=today.isoformat(), usadas_dia=0)
        mudou = True
    d.setdefault("usadas_dia", 0)
    d.setdefault("teto_dia", None if q is None else 1)
    if mudou:
        salvar(base, s, d)
    return d, fim, q


def usar(base, s, n=1, today=None):
    """Retorna (codigo, mensagem). Conta só se liberar."""
    with trava(base, ".trava-budget"):
        d, _, q = carregar(base, s, today)
        teto = d["teto_dia"]
        nota = ""
        if q is not None and n > q - d["usadas_mes"]:
            ok = False
        elif teto is not None and d["usadas_dia"] + n > teto:
            # pedido maior que o teto do dia nunca caberia: libera 1 vez no dia (se cabe no mês) em vez de travar para sempre
            ok = d["usadas_dia"] == 0 and n > teto
            nota = f" (pedido de {n} passa do teto diário {teto}, mas cabe no mês: liberado como exceção do dia)" if ok else ""
        else:
            ok = True
        if not ok:
            return 1, f"BLOQUEADO {s}: hoje {d['usadas_dia']}/{teto}, mês {d['usadas_mes']}/{q}. Use o próximo da cadeia."
        d["usadas_dia"] += n
        d["usadas_mes"] += n
        salvar(base, s, d)
        return 0, texto_status(d, q) + nota


def texto_status(d, q):
    teto = "sem teto" if d["teto_dia"] is None else d["teto_dia"]
    return f"hoje {d['usadas_dia']}/{teto} · mês {d['usadas_mes']}/{'sem cota' if q is None else q}"


def definir_cota(base, s, n):
    with trava(base, ".trava-budget"):
        c = ler_json(base / "cotas.json", "arquivo de cotas")
        c[s] = n
        gravar_atomico(base / "cotas.json", json.dumps(c, ensure_ascii=False, indent=2) + "\n")
        p = arq(base, s)
        if p.exists():  # recalcula o teto do dia com a cota nova
            d = ler_json(p, "contador")
            d["dia"] = None
            salvar(base, s, d)
    return f"cota de {s}: {n}/ciclo"


def renovar_dia(base, s, dia, today=None):
    """Troca o ciclo para 'renova no dia N' preservando usadas_mes (o ciclo atual contém hoje, então o uso continua valendo)."""
    today = today or date.today()
    with trava(base, ".trava-budget"):
        d, _, _ = carregar(base, s, today)
        d["renova_dia"] = dia
        d["mes"] = cycle(today, dia)[0]
        d["dia"] = None
        salvar(base, s, d)
        carregar(base, s, today)
    return f"{s}: ciclo renova no dia {dia} (uso do ciclo preservado)"


def selftest():
    from concurrent.futures import ThreadPoolExecutor
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    with tempfile.TemporaryDirectory() as t:
        base = Path(t)
        hoje = date(2026, 12, 5)
        ok(cycle(hoje, None) == ("2026-12", date(2026, 12, 31)), "ciclo mês calendário")
        ok(cycle(hoje, 27) == ("2026-11-27", date(2026, 12, 26)), "ciclo que renova no dia 27")
        ok(cycle(date(2026, 2, 5), 31)[1] == date(2026, 2, 27), "renova dia 31 em fevereiro (clamp)")
        c, m = usar(base, "brave", 1, hoje)
        ok(c == 0 and "mês 1/1000" in m, "use conta 1")
        with ThreadPoolExecutor(10) as ex:
            rs = list(ex.map(lambda _: usar(base, "brave", 1, hoje)[0], range(10)))
        ok(rs.count(0) == 10 and carregar(base, "brave", hoje)[0]["usadas_mes"] == 11, "10 usos em paralelo contam todos (11 no total)")
        d, _, q = carregar(base, "brave", hoje)
        ok(d["teto_dia"] == 37 and q == 1000, f"teto do dia = 37 (1000/27 dias); veio {d['teto_dia']}")
        ok(usar(base, "brave", 40, hoje)[0] == 1, "n=40 passa do saldo do dia e o dia já foi usado: bloqueia")
        c, m = usar(base, "firecrawl", 50, hoje)
        ok(c == 0 and "exceção do dia" in m, "n maior que o teto no 1º uso do dia, cabendo no mês: libera uma vez")
        ok(usar(base, "firecrawl", 2000, hoje)[0] == 1, "n maior que o saldo do mês: bloqueia")
        definir_cota(base, "firecrawl", 5)
        ok(usar(base, "firecrawl", 1, hoje)[0] in (0, 1) and cotas(base)["firecrawl"] == 5, "cota configurável")
        c, m = usar(base, "servico-livre", 3, hoje)
        ok(c == 0 and "sem cota" in m, "serviço sem cota só é contado")
        renovar_dia(base, "brave", 27, hoje)
        ok(carregar(base, "brave", hoje)[0]["usadas_mes"] == 11, "renew-day NÃO zera o uso do ciclo")
        arq(base, "brave").write_text('{"mes": "2026-12", "usadas_mes": ', encoding="utf-8")
        try:
            carregar(base, "brave", hoje)
            ok(False, "arquivo corrompido devia dar erro")
        except ContadorIlegivel:
            ok(True, "arquivo corrompido = erro claro (não vira zero)")
        ok(not NOME_OK.fullmatch("../x") and NOME_OK.fullmatch("brave"), "nome de serviço validado")
    print("selftest budget:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["status", "use", "cota", "renew-day"])
    ap.add_argument("servico", help="brave, firecrawl ou outro serviço (a-z, 0-9, _ e -)")
    ap.add_argument("valor", nargs="?", help="cota (comando cota) ou dia 1..31 (comando renew-day)")
    ap.add_argument("--n", type=int, default=1)
    ap.add_argument("--dir", help="pasta dos contadores (padrão: PESQUISA_BUDGET_DIR ou ~/.claude/pesquisa-profunda)")
    a = ap.parse_args()
    s = a.servico.lower().strip()
    if not NOME_OK.fullmatch(s):
        sys.exit("nome de serviço inválido: use só a-z, 0-9, _ e - (ex.: brave, firecrawl)")
    if a.n < 1:
        sys.exit("--n precisa ser 1 ou mais")
    base = pasta_base(a.dir)
    try:
        if a.cmd == "cota":
            if a.valor is None or not a.valor.isdigit():
                sys.exit("informe a cota do ciclo: budget.py cota <servico> <N>, com N >= 0")
            print(definir_cota(base, s, int(a.valor)))
            return 0
        if a.cmd == "renew-day":
            if a.valor is None or not a.valor.isdigit() or not 1 <= int(a.valor) <= 31:
                sys.exit("renew-day precisa do dia de renovação, de 1 a 31: budget.py renew-day firecrawl 17")
            print(renovar_dia(base, s, int(a.valor)))
            return 0
        if a.cmd == "use":
            code, msg = usar(base, s, a.n)
            print(f"OK {s}: {msg}" if code == 0 else msg)
            return code
        with trava(base, ".trava-budget"):
            d, fim, q = carregar(base, s)
        print(f"{s}: " + texto_status(d, q) + f" · ciclo termina {fim}")
        return 0
    except ContadorIlegivel as e:
        print(f"ERRO {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
