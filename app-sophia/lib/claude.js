// Resposta escrita pelo Claude da própria pessoa (claude -p), para quem não tem Gemini ou quando ele falha.
// Sem ferramentas, sem hooks e sem gravar sessão. O texto vai pela entrada padrão, nunca pelo comando.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

// esquema do Gemini (tipos em maiúsculas) -> JSON Schema
function paraJsonSchema(s) {
  if (Array.isArray(s)) return s.map(paraJsonSchema);
  if (!s || typeof s !== 'object') return s;
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'type' && typeof v === 'string') o.type = v.toLowerCase();
    else if (k === 'maxItems') o.maxItems = Number(v);
    else if (k === 'properties') o.properties = Object.fromEntries(Object.entries(v).map(([n, x]) => [n, paraJsonSchema(x)]));
    else o[k] = v && typeof v === 'object' && !Array.isArray(v) ? paraJsonSchema(v) : v;
  }
  return o;
}
function achar(cfg) {
  const cand = [cfg.claude, path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude')];
  for (const c of cand) if (c && fs.existsSync(c)) return c;
  return process.platform === 'win32' ? null : 'claude';
}

function perguntar(ctx, { sistema, contents, esquema, sinal, prazoMs = 45000 }) {
  return new Promise((ok, falha) => {
    const exe = achar(ctx.cfg());
    if (!exe) return falha(new Error('claude não encontrado'));
    const tmp = path.join(ctx.EST, `sistema-${process.pid}-${Date.now()}.txt`);
    fs.writeFileSync(tmp, sistema);
    const conversa = contents.map((c) => `${c.role === 'model' ? 'S✰phia' : 'Aluno'}: ${c.parts.map((p) => p.text).join('\n')}`).join('\n\n');
    // variáveis da sessão que abriu o app não podem vazar para esta chamada
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE$|CLAUDE_CODE_|CLAUDE_AGENT_|CLAUDE_EFFORT$|CLAUDE_PID$|ELECTRON_RUN)/.test(k) || k === 'CLAUDE_CODE_GIT_BASH_PATH'));
    const t0 = Date.now();
    const p = spawn(exe, ['-p', '--model', 'haiku', '--output-format', 'json', '--json-schema', JSON.stringify(paraJsonSchema(esquema)), '--system-prompt-file', tmp,
      '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence'], { cwd: ctx.EST, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let saida = '', erro = '', fim = false;
    const acabar = (f, v) => { if (fim) return; fim = true; clearTimeout(limite); sinal?.removeEventListener?.('abort', parar); try { fs.unlinkSync(tmp); } catch {} f(v); };
    const parar = () => { try { p.kill(); } catch {} acabar(falha, new Error('claude cancelado')); };
    const limite = setTimeout(() => { try { p.kill(); } catch {} acabar(falha, new Error('claude passou do prazo')); }, prazoMs);
    sinal?.addEventListener?.('abort', parar, { once: true });
    p.stdout.on('data', (d) => { saida += d; }); p.stderr.on('data', (d) => { erro += d; });
    p.on('error', (e) => acabar(falha, e));
    p.on('close', () => {
      try {
        const j = JSON.parse(saida);
        if (j.is_error) throw new Error(String(j.result || 'erro').slice(0, 160));
        const obj = j.structured_output || JSON.parse(String(j.result).replace(/^```(?:json)?\s*|\s*```$/g, ''));
        ctx.log({ ev: 'claude_respondeu', ms: Date.now() - t0 }); acabar(ok, obj);
      } catch (e) { acabar(falha, new Error(`claude: ${ctx.sigilo(e.message || erro).slice(0, 160)}`)); }
    });
    p.stdin.on('error', () => {}); p.stdin.end(`Conversa até aqui:\n\n${conversa}\n\nResponda à última mensagem do aluno no formato pedido.`);
  });
}
module.exports = { perguntar, paraJsonSchema };
