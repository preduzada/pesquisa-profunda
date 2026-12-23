"""Central de contas: uma página só neste PC (127.0.0.1) onde a pessoa cola as chaves. A chave é testada na hora, vai para
~/.claude/estudo-chaves.json (só o usuário lê) e nunca aparece no chat, em comando ou em registro."""
import http.server, json, os, secrets, subprocess, sys, threading, time, urllib.error, urllib.request, webbrowser
from pathlib import Path

import instalar as I

SERVICOS = {
    "gemini": {"nome": "Gemini", "chave": "GEMINI_API_KEY", "preco": "Grátis, sem cartão", "url": "https://aistudio.google.com/apikey",
               "ganho": "A S✰phia fala com emoção e ouve sua pergunta pelo microfone.", "sem": "Voz mais neutra, e as perguntas são digitadas.",
               "passos": ["Entre com sua conta Google", "Clique em <b>Criar chave de API</b>", "Copie e cole aqui"]},
    "brave": {"nome": "Brave Search", "chave": "BRAVE_API_KEY", "preco": "Tem cota grátis; pode pedir cartão", "url": "https://api-dashboard.search.brave.com/app/keys",
              "ganho": "Mais um buscador na pesquisa: menos chance de perder uma fonte.", "sem": "A pesquisa usa o Exa e a busca do Claude. Já funciona bem.",
              "passos": ["Crie a conta e escolha o plano com cota grátis", "Em <b>API Keys</b>, crie uma chave", "Copie e cole aqui"]},
    "jev": {"nome": "Jev", "chave": "TYPESAFE_API_KEY", "preco": "Pago por uso", "url": "https://console.typesafe.ai",
            "ganho": "Faz as triagens pequenas e poupa a cota do seu Claude em pesquisa grande.", "sem": "O próprio Claude tria: mesma resposta, gastando mais cota.",
            "passos": ["Entre no site com a sua conta", "Procure <b>API Keys</b> e crie uma chave", "Copie e cole aqui"]},
}


def testar_chave(s, k):
    """(ok, mensagem para leigo). A chave vai só ao dono do serviço, por cabeçalho."""
    alvo = {"gemini": ("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {"x-goog-api-key": k}),
            "brave": ("https://api.search.brave.com/res/v1/web/search?q=teste&count=1", {"X-Subscription-Token": k, "Accept": "application/json"})}.get(s)
    try:
        if alvo:
            with urllib.request.urlopen(urllib.request.Request(alvo[0], headers={**alvo[1], "User-Agent": "instalador"}), timeout=15) as r: return r.status == 200, "Funcionou."
        ok, _ = I.rodar([I.PY, I.CC / "skills/estudo/scripts/jev.py", "ping"], 40, env=I.ambiente(TYPESAFE_API_KEY=k)); return ok, "Funcionou." if ok else "O Jev não aceitou essa chave. Copie de novo, inteira."
    except urllib.error.HTTPError as e:
        if e.code == 429: return True, "Chave certa. A cota de agora acabou; volta sozinha."
        return False, "O site não aceitou essa chave. Copie de novo, inteira." if e.code in (400, 401, 403, 422) else f"O site respondeu com erro {e.code}. Tente em um minuto."
    except Exception: return False, "Não consegui falar com o site. Confira a internet e tente de novo."


TRAVA = threading.Lock()


def salvar(nome, valor):
  with TRAVA:
    d = I.ler(I.CHAVES, {}) or {}; d[nome] = valor
    I.gravar(I.CHAVES, d)
    ok, quem = I.rodar(["whoami", "/user", "/fo", "csv", "/nh"], 15)
    sid = quem.rsplit('"', 2)[-2] if ok and quem.count('"') >= 4 else ""
    if sid.startswith("S-1-"): I.rodar(["icacls", I.CHAVES, "/inheritance:r", "/grant:r", f"*{sid}:F", "*S-1-5-18:F"], 20)


PAGINA = """<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Suas contas</title>
<style>
:root{color-scheme:light dark;--f:#f4f6f9;--c:#fff;--t:#18212f;--s:#56637a;--l:#d5dce7;--a:#1a5fd0;--ok:#137a43;--e:#b3261e}
@media(prefers-color-scheme:dark){:root{--f:#12161d;--c:#1b212b;--t:#e8edf5;--s:#a3afc2;--l:#323c4b;--a:#8ab8ff;--ok:#6fd39c;--e:#ff9d94}}
*{box-sizing:border-box}body{margin:0;background:var(--f);color:var(--t);font:17px/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:40px 20px 100px}h1{font-size:28px;margin:0 0 6px}h2{font-size:20px;margin:0}
.lead{color:var(--s);margin:0 0 28px}section{background:var(--c);border:1px solid var(--l);border-radius:12px;padding:20px;margin:0 0 16px}
.topo{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}.preco{color:var(--s);font-size:15px}
p{margin:8px 0}.sem{color:var(--s);font-size:15px}ol{margin:12px 0;padding-left:22px}
.linha{display:flex;gap:8px;flex-wrap:wrap}input{flex:1 1 220px;min-height:44px;padding:0 12px;border:1px solid var(--s);border-radius:8px;background:var(--f);color:var(--t);font:inherit}
button,.abrir{min-height:44px;padding:0 18px;border-radius:8px;border:1px solid var(--a);background:transparent;color:var(--a);font:600 16px/42px "Segoe UI",system-ui;cursor:pointer;text-decoration:none;display:inline-block}
button.p{background:#1a5fd0;border-color:#1a5fd0;color:#fff}button:disabled{opacity:.55;cursor:default}:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.msg{min-height:24px;margin:8px 0 0;font-weight:600}.ok{color:var(--ok)}.e{color:var(--e)}
footer{position:fixed;inset:auto 0 0;background:var(--c);border-top:1px solid var(--l);padding:14px 20px;display:flex;justify-content:center;gap:16px;align-items:center}
</style><main><h1>Suas contas</h1><p class="lead">Chave é um código comprido que o site cria para ligar a sua conta a este programa. Copie de lá e cole aqui, nunca no chat. Ela fica guardada só neste PC. Pode pular qualquer uma e voltar depois.</p>__CARTOES__</main>
<footer><button class="p" id="fim">Terminei</button></footer>
<script nonce="__N__">
const T="__T__",post=(u,b)=>fetch(u,{method:"POST",headers:{"Content-Type":"application/json","X-Token":T},body:JSON.stringify(b)}).then(r=>r.json());
document.querySelectorAll("form").forEach(f=>f.addEventListener("submit",async e=>{e.preventDefault();const i=f.querySelector("input"),b=f.querySelector("button"),m=f.parentNode.querySelector(".msg");
 if(!i.value.trim()){i.focus();return}b.disabled=true;m.className="msg";m.textContent="Testando...";
 try{const r=await post("/salvar",{servico:f.dataset.s,chave:i.value.trim()});m.textContent=r.msg;m.className="msg "+(r.ok?"ok":"e");if(r.ok){i.value="";i.placeholder="Guardada neste PC"}}catch{m.textContent="A página perdeu contato com o instalador.";m.className="msg e"}b.disabled=false}));
document.getElementById("fim").onclick=async()=>{await post("/fim",{}).catch(()=>{});document.body.innerHTML="<main><h1>Pronto.</h1><p class=lead>Pode fechar esta aba e voltar para o Claude.</p></main>"};
</script></html>"""


def abrir(quais):
    quais = [q for q in quais if q in SERVICOS] or [c for c in ((I.ler(I.ESTADO, {}) or {}).get("escolhas") or {}).get("contas", []) if c in SERVICOS] or ["gemini"]
    token, nonce, fim, feitas = secrets.token_urlsafe(24), secrets.token_urlsafe(12), threading.Event(), {}
    ja = I.ler(I.CHAVES, {}) or {}
    cart = "".join(f"""<section><div class="topo"><h2>{s['nome']}</h2><span class="preco">{s['preco']}</span></div><p>{s['ganho']}</p><p class="sem"><b>Sem ela:</b> {s['sem']}</p>
<ol>{''.join(f'<li>{p}</li>' for p in s['passos'])}</ol><p><a class="abrir" href="{s['url']}" target="_blank" rel="noopener noreferrer">Abrir o site</a></p>
<form class="linha" data-s="{q}"><input type="password" autocomplete="off" spellcheck="false" aria-label="Chave do {s['nome']}" placeholder="{'Guardada neste PC' if ja.get(s['chave']) else 'Cole a chave aqui'}"><button class="p">Guardar</button></form><p class="msg" role="status"></p></section>""" for q, s in ((q, SERVICOS[q]) for q in quais))
    html = PAGINA.replace("__CARTOES__", cart).replace("__T__", token).replace("__N__", nonce).encode("utf-8")

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def responde(self, cod, corpo, tipo="application/json; charset=utf-8"):
            self.send_response(cod)
            for k, v in {"Content-Type": tipo, "Content-Length": len(corpo), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
                         "Content-Security-Policy": f"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-{nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'"}.items(): self.send_header(k, str(v))
            self.end_headers(); self.wfile.write(corpo)
        def de_casa(self): return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"
        def do_GET(self):
            if self.de_casa() and secrets.compare_digest(self.path, f"/{token}"): return self.responde(200, html, "text/html; charset=utf-8")
            self.responde(404, b"{}")
        def do_POST(self):
            if not self.de_casa() or not secrets.compare_digest(self.headers.get("X-Token") or "", token): return self.responde(403, b"{}")
            n = int(self.headers.get("Content-Length") or 0)
            if n > 4096: return self.responde(413, b"{}")
            try: d = json.loads(self.rfile.read(n) or b"{}")
            except ValueError: return self.responde(400, b"{}")
            if self.path == "/fim": self.responde(200, b"{}"); fim.set(); return
            s, k = d.get("servico"), str(d.get("chave") or "").strip()
            if self.path != "/salvar" or s not in SERVICOS or not (10 <= len(k) <= 300) or not k.isascii() or any(c.isspace() for c in k): return self.responde(200, json.dumps({"ok": False, "msg": "Isso não parece uma chave. Copie de novo, inteira."}).encode())
            ok, msg = testar_chave(s, k)
            if ok: salvar(SERVICOS[s]["chave"], k); feitas[s] = True
            tudo = ok and set(quais) <= set(feitas)  # guardou todas: segue sozinho, sem precisar do Terminei
            self.responde(200, json.dumps({"ok": ok, "msg": msg + (" Tudo pronto: pode fechar esta aba e voltar para o Claude." if tudo else "")}).encode())
            if tudo: fim.set()

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/{token}"
    if not os.environ.get("CONTAS_SEM_ABRIR"): webbrowser.open(url)
    else: Path(os.environ["CONTAS_SEM_ABRIR"]).write_text(url)
    I.diz("Abri a página das contas no navegador. Espero você clicar em Terminei.")
    fim.wait(30 * 60); time.sleep(1); srv.shutdown()
    novas = I.ler(I.CHAVES, {}) or {}
    I.ocupado(esperar=600)  # a instalação principal ainda pode estar gravando os mesmos arquivos
    # conta nova que traz uma ferramenta de busca: instala e cadastra agora
    e = I.ler(I.ESTADO, {}) or {}; c = I.ler(I.CFG, {}) or {}; n = I.node()
    for q in [q for q in feitas if q in I.CONTA_FERR and n]:
        x = I.CONTA_FERR[q]
        try:
            if not (I.RAIZ / "npm/node_modules" / I.FERR_NODE[x][0]).exists(): I.p_ferramentas_node(n, [x])
            I.cadastrar(x, I.definicao(x, n)); c = I.ler(I.CFG, {}) or {}; c["ferramentas"] = sorted(set(c.get("ferramentas") or []) | {x}); I.gravar(I.CFG, c)
        except Exception as ex: I.diz(f"não consegui ligar {x}: {str(ex)[-160:]}")
    e = I.ler(I.ESTADO, {}) or {}
    if e.get("escolhas"): e["escolhas"]["contas"] = sorted(set(e["escolhas"].get("contas") or []) | set(feitas)); I.gravar(I.ESTADO, e)
    if "gemini" in feitas: I.fechar_sophia()  # reabre já com a voz nova
    I.diz(json.dumps({"guardadas_agora": sorted(feitas), "prontas": [q for q, s in SERVICOS.items() if novas.get(s["chave"])], "terminou": fim.is_set()}, ensure_ascii=False)); return 0
