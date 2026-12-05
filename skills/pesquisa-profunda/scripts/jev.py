#!/usr/bin/env python
"""Cliente mínimo do Jev (TypeSafe AI, modelo System One) para economizar tokens de LLM.

Jev NÃO gera texto: recebe `state` + perguntas tipadas e devolve escolha/nota/probabilidade.
Use para decisões estreitas (triagem, roteamento, checagem de trecho). Código decide; LLM só no que sobrar.

Segurança: a chave vem SOMENTE da variável de ambiente TYPESAFE_API_KEY (nunca impressa nem gravada).
Privacidade: segredos são sempre recusados por scanner local. sensitive=True recusa a chamada (opt-out do chamador).
Resiliência: sem chave/rede/erro => retorna None (quem chama cai para regra ou Haiku). Cache local por hash.

Uso em Python:  from jev import Jev, noul, choice, score, gate
CLI:            python jev.py ping | stats | noul --state "..." --q "pergunta" | classify --state "..." --q "..." --opt a=desc --opt b=desc
                python jev.py --selftest   (testes offline: scanner de segredos e degradação sem chave)
Variáveis: TYPESAFE_API_KEY (chave), JEV_HOME (pasta de cache/ledger), JEV_MODEL, JEV_OFFLINE=1 (finge "sem chave").
Ledger jev-uso.jsonl: campo model = versão que a API devolveu (model_api=true) ou, se ela não devolver, a pedida.
Fonte da API: https://docs.typesafe.ai/api/system-one.md (verificado 2026-10-31). Versão deste arquivo: 2.0 (SDK oficial typesafe-sdk; HTTP puro como reserva)
"""
import argparse, gzip, hashlib, importlib.util, json, os, re, sys, time, urllib.error, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import pasta_estado, utf8_console  # noqa: E402

BASE = os.environ.get("TYPESAFE_API_BASE", "https://api.typesafe.ai").rstrip("/")
# Pinar a versão evita que limiares calibrados mudem quando o alias mover (docs: models.md > Aliases).
MODEL = os.environ.get("JEV_MODEL", "jev-1.14.0")
HOME = pasta_estado()  # JEV_HOME, senão ~/.claude/pesquisa-profunda
CACHE_DIR = HOME / "jev-cache"
LEDGER = HOME / "jev-uso.jsonl"
SDK = importlib.util.find_spec("typesafe_sdk") is not None
MAX_STATE_CHARS = 24000  # ~6k tokens; docs: precisão cai com estado grande e irrelevante


class JevBlocked(Exception):
    """Chamada recusada por política (dado sensível)."""


# Segredos nunca saem da máquina (política da TypeSafe: retenção sem prazo, hospedagem nos EUA).
# Prefixos de chave exigem BORDA (não casar "risk-assessment-..." como "sk-..."): (?<![A-Za-z0-9]) antes do prefixo.
_B = r"(?<![A-Za-z0-9])"
_SEGREDO = re.compile("|".join([
    _B + r"apikey_[A-Za-z0-9_]{12,}", _B + r"sk-[A-Za-z0-9_-]{20,}", _B + r"fc-[A-Za-z0-9]{16,}",
    _B + r"gh[pousr]_[A-Za-z0-9]{20,}", _B + r"github_pat_[A-Za-z0-9_]{20,}", _B + r"xox[bap]-[A-Za-z0-9-]{10,}",
    _B + r"AKIA[0-9A-Z]{16}", _B + r"AIza[0-9A-Za-z_-]{30,}", _B + r"BSA[0-9A-Za-z_-]{20,}",
    _B + r"tvly-[A-Za-z0-9_-]{16,}", _B + r"hf_[A-Za-z0-9]{30,}", _B + r"ya29\.[0-9A-Za-z_-]{20,}",
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
    r"(?i:bearer\s+[A-Za-z0-9._-]{20,})",
    # chave: valor, inclusive em JSON ("password": "...") e em .env (API_KEY=...)
    r"""(?i:(?<![A-Za-z0-9_])["']?(?:password|passwd|senha|auth_token|sessionid|ct0|api[_-]?key|secret[_-]?key|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["']?[^\s"',;]{6,})""",
]))


def _textos(o):
    """Todas as strings de um objeto (estado e perguntas), uma por linha: o scanner lê o texto cru, não o JSON escapado."""
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for k, v in o.items():
            if isinstance(k, str) and isinstance(v, (str, int, float)):
                yield f"{k}: {v}"  # preserva o par chave: valor ({"password": "..."})
            yield from _textos(k)
            yield from _textos(v)
    elif isinstance(o, (list, tuple)):
        for v in o:
            yield from _textos(v)


def segredo_em(obj):
    """Devolve o trecho que parece segredo (ou None). Aceita texto ou qualquer estrutura JSON."""
    m = _SEGREDO.search("\n".join(_textos(obj)))
    return m.group(0) if m else None


def _chave():
    """Ambiente primeiro; no Windows lê também a variável do usuário (app aberto antes de ela existir).
    JEV_OFFLINE=1 simula 'sem chave' (testes e modo sem Jev)."""
    if os.environ.get("JEV_OFFLINE") == "1":
        return ""
    k = os.environ.get("TYPESAFE_API_KEY", "")
    if k or sys.platform != "win32":
        return k
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
            return winreg.QueryValueEx(h, "TYPESAFE_API_KEY")[0]
    except OSError:
        return ""


def noul(instructions, criteria=None):
    q = {"type": "noul", "instructions": instructions}
    if criteria:
        q["criteria"] = criteria
    return q


def choice(instructions, criteria):
    """criteria: dict opção -> descrição literal (Jev lê literalmente: descreva cada opção)."""
    return {"type": "choice", "instructions": instructions, "criteria": criteria}


def score(instructions, levels):
    """levels: lista ordenada de descrições (nível 0 = primeira)."""
    return {"type": "score", "instructions": instructions, "criteria": list(levels)}


def conf(ans):
    """Confiança 0..1 de qualquer resposta (Noul não traz; derivamos da distância a 0,5)."""
    if ans is None:
        return 0.0
    if ans.get("type") == "noul":
        return abs(ans["noul"] - 0.5) * 2
    return float(ans.get("confidence") or 0.0)


def gate(ans, act=0.85, ask=0.6):
    """'act' (age sozinho), 'ask' (modelo barato/humano confirma) ou 'escalate' (sobe de nível)."""
    c = conf(ans)
    return "act" if c >= act else ("ask" if c >= ask else "escalate")


class Jev:
    def __init__(self, model=MODEL, timeout=20, cache=True, purpose="geral", raise_on_block=True):
        """raise_on_block=False: chamada recusada pelo scanner de segredos devolve None (como 'Jev indisponível') e deixa o
        motivo em self.ultimo_bloqueio. Os CLIs e hooks usam False para nunca terminar em traceback."""
        self.model, self.timeout, self.cache, self.purpose = model, timeout, cache, purpose
        self.raise_on_block = raise_on_block
        self.ultimo_bloqueio = None
        self.key = _chave()

    @property
    def available(self):
        return bool(self.key)

    def ask(self, state, questions, sensitive=False, purpose=None, retries=3):
        """Retorna dict {name: answer} ou None se indisponível. Nunca levanta por falha de rede."""
        self.ultimo_bloqueio = None
        if sensitive or segredo_em([state, questions]):
            msg = ("chamada marcada como sensitive=True pelo chamador" if sensitive
                   else "possível segredo (chave/token/senha/cookie) no texto: nada foi enviado")
            if self.raise_on_block:
                raise JevBlocked(msg)
            self.ultimo_bloqueio = msg
            self._log(purpose, 0, 0, False, error="bloqueado")
            return None
        if not self.available:
            return None
        if isinstance(state, str) and len(state) > MAX_STATE_CHARS:
            state = state[:MAX_STATE_CHARS]
        body = {"model": self.model, "state": state, "questions": questions}
        raw = json.dumps(body, ensure_ascii=False, sort_keys=True).encode("utf-8")
        h = hashlib.sha256(raw).hexdigest()
        cp = CACHE_DIR / f"{h}.json"
        if self.cache and cp.exists():
            try:
                hit = json.loads(cp.read_text(encoding="utf-8"))
                self._log(purpose, 0, 0, True, hit.get("model"))
                return hit["answers"]
            except Exception:
                pass
        try:
            out = self._sdk(state, questions) if SDK else self._http(raw, retries)
        except Exception as e:
            self._log(purpose, 0, 0, False, error=getattr(e, "status_code", None) or type(e).__name__)
            return None  # falha de API é erro, nunca "não": quem chama escala
        u = out.get("usage") or {}
        self._log(purpose, u.get("input_tokens", 0), u.get("output_tokens", 0), False, out.get("model"))  # model = o que a API devolveu
        if self.cache:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            cp.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
        return out["answers"]

    def _sdk(self, state, questions):
        """SDK oficial (retry com backoff e retry-after embutidos). Import preguiçoso: ~1 s."""
        from typesafe_sdk import TypeSafeClient
        with TypeSafeClient(api_key=self.key, model=self.model, timeout=self.timeout) as c:
            return c.system_one(state, questions).model_dump(mode="json")

    def _http(self, raw, retries):
        """Reserva sem dependências, para máquina sem o SDK."""
        data = gzip.compress(raw) if len(raw) > 4096 else raw
        for i in range(retries + 1):
            req = urllib.request.Request(f"{BASE}/v1/systemone", data=data, method="POST", headers={
                "Authorization": f"Bearer {self.key}", "Content-Type": "application/json",
                **({"Content-Encoding": "gzip"} if data is not raw else {})})
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    return json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code not in (429, 529) or i == retries:
                    raise
                ra = e.headers.get("retry-after")
                time.sleep(float(ra) if ra and ra.replace(".", "").isdigit() else 0.5 * 2 ** i)
            except OSError:
                if i == retries:
                    raise
                time.sleep(0.5 * 2 ** i)

    def _log(self, purpose, tin, tout, cached, model=None, error=None):
        try:
            HOME.mkdir(parents=True, exist_ok=True)
            rec = {"t": time.strftime("%Y-%m-%dT%H:%M:%S"), "p": purpose or self.purpose, "in": tin, "out": tout,
                   "cached": cached, "model": model or self.model, "model_api": bool(model)}  # model_api: veio da resposta da API
            if error:
                rec["err"] = error
            with LEDGER.open("a", encoding="utf-8") as f:
                f.write(json.dumps(rec) + "\n")
        except Exception:
            pass


def stats():
    if not LEDGER.exists():
        print("sem uso registrado")
        return
    por = {}
    for ln in LEDGER.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            r = json.loads(ln)
            r["p"], r["cached"], r["in"]
        except (ValueError, KeyError, TypeError):
            continue  # linha truncada ou de outro formato: não derruba o comando
        d = por.setdefault(r["p"], {"chamadas": 0, "cache": 0, "erros": 0, "tokens_in": 0})
        d["chamadas"] += 1
        d["cache"] += 1 if r["cached"] else 0
        d["erros"] += 1 if r.get("err") else 0
        d["tokens_in"] += r["in"]
    tot = sum(d["tokens_in"] for d in por.values())
    for p, d in sorted(por.items()):
        print(f"{p}: {d}")
    print(f"total tokens de entrada Jev: {tot} (~US$ {tot * 0.042 / 1e6:.5f} a US$0,042/Mtok; saída grátis)")


def usar_pasta_temporaria():
    """Testes nunca escrevem no ledger nem no cache reais do usuário."""
    import tempfile
    global HOME, CACHE_DIR, LEDGER
    HOME = Path(tempfile.mkdtemp(prefix="jev-teste-"))
    CACHE_DIR, LEDGER = HOME / "jev-cache", HOME / "jev-uso.jsonl"


def selftest():
    usar_pasta_temporaria()
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or bool(c)
    r = []
    r.append(ok(segredo_em("risk-assessment-framework-2026") is None, "slug 'risk-assessment-framework-2026' NÃO é segredo (borda de palavra)"))
    r.append(ok(segredo_em("task-based-approach-for-developers-and-teams") is None, "slug com 'sk-' no meio NÃO é segredo"))
    r.append(ok(segredo_em("use sk-ant-api03-abcdefghijklmnopqrstuvwx por favor"), "chave sk- real é detectada"))
    r.append(ok(segredo_em({"password": "hunter2hunter2"}), 'JSON {"password": "..."} é detectado'))
    r.append(ok(segredo_em("AIza" + "A" * 35), "chave Google AIza"))
    r.append(ok(segredo_em("BSA" + "x" * 24), "chave Brave BSA"))
    r.append(ok(segredo_em("tvly-" + "a" * 24), "chave Tavily"))
    r.append(ok(segredo_em("github_pat_" + "a" * 30), "token GitHub fine-grained"))
    r.append(ok(segredo_em("hf_" + "a" * 34), "token Hugging Face"))
    r.append(ok(segredo_em("O ponto de ebulição da água é 100 graus; a senha do wifi é longa") is None, "texto comum passa"))
    r.append(ok(segredo_em("Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123") is not None, "Bearer token"))
    os.environ["JEV_OFFLINE"] = "1"
    j = Jev(raise_on_block=False)
    r.append(ok(j.ask("texto", {"q": noul("x?")}) is None and not j.available, "sem chave: ask devolve None"))
    r.append(ok(j.ask("sk-ant-api03-abcdefghijklmnopqrstuvwx", {"q": noul("x?")}) is None and j.ultimo_bloqueio, "bloqueio sem raise: None + motivo"))
    try:
        Jev().ask("sk-ant-api03-abcdefghijklmnopqrstuvwx", {"q": noul("x?")})
        r.append(ok(False, "devia levantar JevBlocked"))
    except JevBlocked:
        r.append(ok(True, "raise_on_block=True levanta JevBlocked"))
    r.append(ok(gate({"type": "noul", "noul": 0.97}) == "act" and gate({"type": "noul", "noul": 0.5}) == "escalate", "gate"))
    print("selftest jev:", "OK" if all(r) else "FALHOU")
    return 0 if all(r) else 1


def main():
    utf8_console()
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["ping", "stats", "noul", "classify"])
    ap.add_argument("--state", default="")
    ap.add_argument("--q", default="")
    ap.add_argument("--opt", action="append", default=[], help="opcao=descricao")
    a = ap.parse_args()
    if a.cmd == "stats":
        return stats()
    j = Jev(purpose="cli", raise_on_block=False)
    if not j.available:
        print("TYPESAFE_API_KEY ausente: defina a variável de ambiente (não cole a chave em arquivos).")
        return 1
    if a.cmd == "ping":
        r = j.ask("ping", {"ok": noul("O texto é a palavra ping?")})
        print("ok" if r else "falhou", r)
    elif a.cmd == "noul":
        print(json.dumps(j.ask(a.state, {"r": noul(a.q)}), ensure_ascii=False))
    else:
        crit = dict(o.split("=", 1) for o in a.opt)
        print(json.dumps(j.ask(a.state, {"r": choice(a.q, crit)}), ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
