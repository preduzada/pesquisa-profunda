#!/usr/bin/env python
"""Hook PreToolUse dos agentes estudo-batedor e estudo-auditor (frontmatter `hooks:`). Só biblioteca padrão.

Write: só o arquivo de saída do papel, em <KB>/studies/<estudo>/raw/(agente|auditoria|advogado|critico)-rN*.json.
Read/Grep/Glob: só dentro da base de conhecimento e da pasta da skill (nada de credenciais, .env, configs).
Qualquer outra coisa sai com código 2 (o Claude Code bloqueia e mostra o motivo ao agente).
  quarentena_hook.py --selftest
"""
import json, os, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _comum import raiz_base  # noqa: E402

SKILL = Path(__file__).resolve().parent.parent
KB = raiz_base()
SAIDA = re.compile(r"^(agente|auditoria|advogado|critico)-r\d+[\w.-]*\.json$")


def dentro(p, raiz):
    try:
        Path(p).resolve().relative_to(raiz.resolve())
        return True
    except (ValueError, OSError):
        return False


def decidir(ev):
    nome, ent = ev.get("tool_name", ""), ev.get("tool_input") or {}
    if nome == "Write":
        p = ent.get("file_path") or ""
        rp = Path(p)
        ok = (".." not in rp.parts and SAIDA.match(rp.name) and rp.parent.name == "raw"
              and dentro(p, KB / "studies"))
        return None if ok else f"quarentena: Write só em <base>/studies/<estudo>/raw/<papel>-rN*.json (pedido: {p})"
    if nome in ("Read", "Grep", "Glob"):
        p = ent.get("file_path") or ent.get("path") or ""
        if not p:
            return None if nome != "Read" else "quarentena: Read sem caminho"
        return None if dentro(p, KB) or dentro(p, SKILL) else f"quarentena: leitura só na base de conhecimento e na skill (pedido: {p})"
    if nome in ("Edit", "MultiEdit", "NotebookEdit", "Bash", "PowerShell", "Agent"):
        return f"quarentena: {nome} proibido para este agente"
    return None


def selftest():
    est = KB / "studies" / "x-20261216" / "raw"
    casos = [({"tool_name": "Write", "tool_input": {"file_path": str(est / "agente-r1-o1-1.json")}}, True),
             ({"tool_name": "Write", "tool_input": {"file_path": str(est / ".." / "claims.jsonl")}}, False),
             ({"tool_name": "Write", "tool_input": {"file_path": str(SKILL / "agents" / "estudo-batedor.md")}}, False),
             ({"tool_name": "Write", "tool_input": {"file_path": str(est / "auditoria-r2-1.json")}}, True),
             ({"tool_name": "Read", "tool_input": {"file_path": str(Path.home() / ".claude" / ".credentials.json")}}, False),
             ({"tool_name": "Read", "tool_input": {"file_path": str(est / "fila-r1-1.json")}}, True),
             ({"tool_name": "Bash", "tool_input": {"command": "ls"}}, False),
             ({"tool_name": "mcp__fetch__fetch", "tool_input": {"url": "https://x"}}, True)]
    ok = [(decidir(e) is None) == esperado for e, esperado in casos]
    print("selftest quarentena_hook:", "OK" if all(ok) else f"FALHOU {ok}")
    return 0 if all(ok) else 1


def main():
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    try:
        ev = json.loads(sys.stdin.read() or "{}")
    except ValueError:
        print("quarentena: entrada ilegível", file=sys.stderr)
        sys.exit(2)
    motivo = decidir(ev)
    if motivo:
        print(motivo, file=sys.stderr)
        sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
