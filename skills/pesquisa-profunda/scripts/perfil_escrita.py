#!/usr/bin/env python
"""Coleta, só nesta máquina, sinais do estilo de escrita do usuário do projeto. Não envia nada para fora.

  perfil_escrita.py --listar [--projeto P]            só mostra QUAIS arquivos e chats seriam lidos (não lê o conteúdo); mostre ao usuário e peça OK
  perfil_escrita.py [--projeto P] [--amostras 25] [--json]

Fontes lidas: mensagens digitadas pelo usuário nos chats deste projeto (~/.claude/projects/<projeto>/*.jsonl),
CLAUDE.md do projeto e do usuário, MEMORY.md e arquivos de memória, README e notas .md/.txt do projeto (até 40).
Saída: medidas de estilo + pedidos explícitos sobre escrita + amostras curtas (e-mail, telefone e URL mascarados;
mensagens com cara de chave, token, senha ou cookie são descartadas). O script não usa a rede, mas a saída entra na
conversa com o modelo, como qualquer texto do chat.
O agente lê a saída e escreve .pesquisa-profunda/perfil-escrita.md (references/escrita.md).
"""
import argparse, json, os, random, re, statistics, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
HOME_CC = Path(os.environ.get("CLAUDE_CONFIG_DIR") or (Path.home() / ".claude"))
PEDIDOS = re.compile(r"(seja|escreva|fale|responda|explique|sem |nunca |evite|prefiro|quero que|não use|use )[^.\n]{0,120}(texto|escrit|linguagem|jargão|frase|tom|resposta|curt|longo|simples|direto|técnic|leigo|travessão|emoji|tabela|lista|inglês|português)", re.I)
ABREV = r"\b(vc|vcs|pq|tb|tbm|q|oq|msm|blz|ent|dps|dnv|aq|cmg|ctz|vlw|obg|pfv|pls|tmj)\b"
GIRIA = r"\b(mano|mlk|slk|pprt|tlg|paia|top|massa|show|daora|irado|cara|véi|parça)\b"
RISADA = {"kkk": r"\bk{3,}\b", "haha": r"\b(ha){2,}h?\b", "rsrs": r"\b(rs){2,}\b", "lol": r"\blol\b"}
PALAVRAO = r"\b(porra|caralho|foda\w*|merda|puta|cacete|fuck\w*|shit)\b"
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
EN = r"\b(the|and|you|with|for|this|that|is|are|please|just|like)\b"


def pasta_chats(proj):
    return HOME_CC / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(proj))


def mensagens(pasta):
    out = []
    for f in sorted(pasta.glob("*.jsonl")):
        try:
            fh = open(f, encoding="utf-8-sig", errors="replace")
        except OSError:
            continue
        for l in fh:
            try:
                r = json.loads(l)
            except ValueError:
                continue
            if r.get("type") != "user" or r.get("isMeta") or r.get("isSidechain"):
                continue
            c = (r.get("message") or {}).get("content")
            if isinstance(c, list):
                c = " ".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
            if not isinstance(c, str):
                continue
            c = c.strip()
            if not c or c.startswith("<") or "tool_use_id" in c or c.startswith("Caveat:") or len(c) > 4000:
                continue
            c = re.sub(r"<[^>]+>.*?</[^>]+>", "", c, flags=re.S).strip()
            if c:
                out.append(c)
        fh.close()
    return out


SENSIVEL = re.compile(r"\b(saude|saúde|doenca|doença|diagnostic\w+|remedio|remédio|medic\w+|terapia|depress\w+|ansiedade|salario|salário|divida|dívida|cpf|rg|cnpj|banco|cartao|cartão|"
                      r"namorad\w+|casament\w+|divorci\w+|filh[oa]s?|processo judicial)\b", re.I)
SEGREDO = re.compile(
    r"(sk-[A-Za-z0-9_-]{12,}|sk-ant-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}"
    r"|xox[abpr]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|Bearer\s+\S{12,}"
    r"|(?i:token|api[_-]?key|chave|senha|password|passwd|cookie|secret|auth)\s*[:=]\s*\S+|(?=[A-Za-z0-9+/_=-]*\d)[A-Za-z0-9+/_=-]{32,})")


def tem_segredo(s):
    return bool(SEGREDO.search(s)) or bool(SENSIVEL.search(s))  # tema íntimo (saúde, dinheiro, família) também fica fora do perfil


def curto(p):
    """Caminho sem o nome de usuário do sistema."""
    s = str(p)
    for base, rot in ((str(HOME_CC), "~/.claude"), (str(Path.home()), "~")):
        if s.startswith(base):
            return rot + s[len(base):].replace("\\", "/")
    return s


def raizes(proj):
    """O projeto e, se for um worktree (<repo>/.claude/worktrees/<nome>), o repositório principal: os chats ficam lá."""
    r = [proj]
    partes = proj.as_posix().split("/.claude/worktrees/")
    if len(partes) == 2:
        r.append(Path(partes[0]))
    return r


def mascara(s):
    s = SEGREDO.sub("<segredo>", s)
    s = re.sub(r"[\w.+-]+@[\w-]+\.[\w.]+", "<email>", s)
    s = re.sub(r"https?://\S+", "<url>", s)
    return re.sub(r"\+?\d[\d\s().-]{7,}\d", "<numero>", s)


def arquivos(proj):
    fs = [proj / "CLAUDE.md", proj / ".claude" / "CLAUDE.md", HOME_CC / "CLAUDE.md"]
    mem = pasta_chats(proj) / "memory"
    fs += sorted(mem.glob("*.md")) if mem.exists() else []
    notas = [p for p in proj.glob("*.md") if p.name.lower() not in ("claude.md",)] + list(proj.glob("*.txt"))
    return [f for f in fs + notas[:40] if f.exists() and f.stat().st_size < 400_000]


def medir(msgs):
    if not msgs:
        return {}
    pal = [len(re.findall(r"\w+", m)) for m in msgs]
    n = len(msgs)
    tudo = "\n".join(msgs).lower()
    pct = lambda cond: round(100 * sum(1 for m in msgs if cond(m)) / n, 1)
    return {
        "mensagens": n,
        "palavras_media": round(statistics.mean(pal), 1),
        "palavras_mediana": statistics.median(pal),
        "pct_comeca_minuscula": pct(lambda m: m[:1].islower()),
        "pct_termina_ponto": pct(lambda m: m.rstrip().endswith(".")),
        "pct_com_exclamacao": pct(lambda m: "!" in m),
        "pct_com_pergunta": pct(lambda m: "?" in m),
        "pct_com_emoji": pct(lambda m: bool(EMOJI.search(m))),
        "pct_com_lista_markdown": pct(lambda m: bool(re.search(r"^\s*([-*]|\d+\.)\s", m, re.M))),
        "pct_com_travessao": pct(lambda m: "—" in m or " – " in m),
        "risada": {k: len(re.findall(v, tudo)) for k, v in RISADA.items()},
        "abreviacoes_por_100_msgs": round(100 * len(re.findall(ABREV, tudo)) / n, 1),
        "giria_por_100_msgs": round(100 * len(re.findall(GIRIA, tudo)) / n, 1),
        "palavrao_por_100_msgs": round(100 * len(re.findall(PALAVRAO, tudo)) / n, 1),
        "ingles_por_100_msgs": round(100 * len(re.findall(EN, tudo)) / n, 1),
        "acentos_por_100_palavras": round(100 * len(re.findall(r"[áéíóúâêôãõç]", tudo)) / max(1, sum(pal)), 1),
    }


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    ok(tem_segredo("minha senha: abc123xyz") and tem_segredo("sk-" + "a" * 30), "mensagem com senha ou chave é descartada")
    ok(tem_segredo("tenho um diagnóstico de ansiedade") and not tem_segredo("escreva em frases curtas"), "tema íntimo (saúde) é descartado; pedido de estilo passa")
    mail = "a" + chr(64) + "b.com"
    m = mascara(f"fale com {mail} ou +55 11 98888-7777 em https://x.com/y")
    ok("<email>" in m and "<url>" in m and "<numero>" in m and mail not in m, "e-mail, URL e telefone mascarados")
    ok(curto(Path.home() / "x" / "y").startswith("~"), "caminho sem o nome de usuário do sistema")
    ok(len(raizes(Path("/r/.claude/worktrees/w"))) == 2 and len(raizes(Path("/r/p"))) == 1, "worktree: lê também os chats do repositório principal")
    md = medir(["oi, tudo bem?", "quero um texto curto", "valeu!"])
    ok(md["mensagens"] == 3 and md["pct_com_pergunta"] > 0, "medidas de estilo")
    print("selftest perfil_escrita:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--projeto", default=os.getcwd())
    ap.add_argument("--amostras", type=int, default=25)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--listar", action="store_true", help="só lista o que seria lido, sem ler o conteúdo")
    a = ap.parse_args()
    proj = Path(a.projeto).resolve()
    if a.listar:
        print("Seriam lidos, só nesta máquina (nomes de usuário do sistema escondidos):")
        for r in raizes(proj):
            pc = pasta_chats(r)
            print(f"  chats: {curto(pc)} ({len(list(pc.glob('*.jsonl'))) if pc.exists() else 0} arquivos)")
        for f in arquivos(proj)[:50]:
            print(f"  arquivo: {curto(f)}")
        print("Só as suas mensagens (não as respostas do Claude). Linhas com cara de senha ou chave, ou sobre saúde, dinheiro e família, são descartadas.")
        return
    msgs = [m for r in raizes(proj) for m in mensagens(pasta_chats(r))]
    pedidos = []
    def linhas_com_pedido(origem, texto):
        for l in re.split(r"\n|(?<=[.!?])\s", texto):
            if PEDIDOS.search(l) and not tem_segredo(l):
                pedidos.append(f"{origem}: {mascara(l.strip())[:200]}")
    for f in arquivos(proj):
        linhas_com_pedido(f.name, f.read_text(encoding="utf-8-sig", errors="replace"))
    for m in msgs:
        linhas_com_pedido("chat", m)
    random.seed(7)
    curtas = [mascara(m) for m in msgs if 3 <= len(m.split()) <= 45 and not m.startswith(("@", "/", "!")) and not tem_segredo(m)]
    amostras = random.sample(curtas, min(a.amostras, len(curtas)))
    conf = "alta" if len(msgs) > 50 else "media" if len(msgs) >= 10 else "baixa"
    out = {"projeto": curto(proj), "chats_lidos": [curto(pasta_chats(r)) for r in raizes(proj)], "confianca": conf, "medidas": medir(msgs),
           "pedidos_explicitos": list(dict.fromkeys(pedidos))[:30], "arquivos_lidos": [curto(f) for f in arquivos(proj)][:50],
           "amostras": amostras}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return
    print(f"Projeto: {curto(proj)}\nConfiança: {conf} ({len(msgs)} mensagens do usuário)")
    print("Medidas:", json.dumps(out["medidas"], ensure_ascii=False))
    print("Pedidos explícitos sobre escrita:")
    for p in out["pedidos_explicitos"] or ["(nenhum achado)"]:
        print("  -", p)
    print("Amostras (estilo só; não copie fatos pessoais):")
    for s in amostras:
        print("  >", s.replace("\n", " / ")[:300])


if __name__ == "__main__":
    sys.exit(main() or 0)
