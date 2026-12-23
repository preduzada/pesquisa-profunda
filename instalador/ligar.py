"""Liga uma ferramenta de busca com o que ela precisa nesta hora e nesta rede:
- chave (se houver) só pela memória do processo: não aparece em comando nem na configuração do Claude;
- certificados do Windows e proxy de agora: o notebook muda de rede, por isso nada disso fica gravado no cadastro.
Uso: python ligar.py NOME_DA_CHAVE|- -- programa arg1 arg2"""
import json, os, socket, subprocess, sys, urllib.request
from pathlib import Path
from urllib.parse import urlsplit


def rede():
    e = {"NODE_USE_SYSTEM_CA": "1"}
    pem = Path(sys.prefix).parent / "certificados.pem"
    if pem.exists() and not os.environ.get("SSL_CERT_FILE"): e.update(SSL_CERT_FILE=str(pem), REQUESTS_CA_BUNDLE=str(pem))
    if os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy"): return {**e, "NODE_USE_ENV_PROXY": "1"}
    px = urllib.request.getproxies(); p = px.get("https") or px.get("http")
    if not p: return e
    if "://" not in p: p = "http://" + p
    try:
        u = urlsplit(p); socket.create_connection((u.hostname, u.port or 80), timeout=1.5).close()
    except (OSError, ValueError): return e  # proxy da empresa fora do alcance (em casa): vai direto
    return {**e, "HTTPS_PROXY": p, "HTTP_PROXY": p, "NO_PROXY": "localhost,127.0.0.1", "NODE_USE_ENV_PROXY": "1"}


if __name__ == "__main__":
    nome, cmd = sys.argv[1], sys.argv[sys.argv.index("--") + 1:]
    env = {**os.environ, **rede()}
    if nome != "-":
        cc = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
        try: valor = json.loads((cc / "estudo-chaves.json").read_text(encoding="utf-8")).get(nome)
        except (OSError, ValueError): valor = None
        if not valor: sys.exit(f"{nome} ainda não foi cadastrada: rode o instalador com 'contas'")
        env[nome] = valor
    sys.exit(subprocess.call(cmd, env=env))
