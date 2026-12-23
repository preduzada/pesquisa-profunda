"""Liga uma ferramenta passando a chave só pela memória do processo: ela não aparece em comando nem na configuração do Claude.
Uso: python com_chave.py NOME_DA_CHAVE -- programa arg1 arg2"""
import json, os, subprocess, sys
from pathlib import Path

cc = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
nome, cmd = sys.argv[1], sys.argv[sys.argv.index("--") + 1:]
try:
    valor = json.loads((cc / "estudo-chaves.json").read_text(encoding="utf-8")).get(nome)
except (OSError, ValueError):
    valor = None
if not valor:
    sys.exit(f"{nome} ainda não foi cadastrada: rode o instalador com 'contas'")
sys.exit(subprocess.call(cmd, env={**os.environ, nome: valor}))
