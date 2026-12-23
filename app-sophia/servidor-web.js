// S✰phia no navegador (Edge ou Chrome em janela de app), para PC que não deixa abrir a janela própria.
// Tudo fica em 127.0.0.1, com token na primeira abertura e cookie só deste servidor.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { fileURLToPath, pathToFileURL } = require('url');
const { criarNucleo } = require('./lib/nucleo');

const telas = new Set();
const N = criarNucleo({ dirApp: __dirname, enviar: (canal, d) => {
  const dado = d?.pcm ? { ...d, pcm: undefined, pcm64: Buffer.from(d.pcm.buffer, d.pcm.byteOffset, d.pcm.byteLength).toString('base64') } : d;
  const linha = `data: ${JSON.stringify({ canal, dado: trocar(dado) })}\n\n`;
  for (const r of telas) r.write(linha);
} });
const raizApp = pathToFileURL(__dirname).href + '/', raizVoz = pathToFileURL(N.VOZ).href + '/';
// file:///... vira endereço deste servidor
function trocar(v) {
  if (typeof v === 'string') return v.startsWith(raizVoz) ? `/voz/${v.slice(raizVoz.length)}` : v.startsWith(raizApp) ? `/${v.slice(raizApp.length)}` : v;
  if (Array.isArray(v)) return v.map(trocar);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)]));
  return v;
}
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webm': 'video/webm', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
// só o que a tela usa: nada de lib/, node_modules, config, estado ou log
const PASTAS = [['/ui/', path.join(__dirname, 'ui')], ['/sophia/', path.join(__dirname, 'sophia')], ['/voz/aulas/', path.join(N.VOZ, 'aulas')], ['/voz/sophia/', path.join(N.VOZ, 'sophia')]];
function arquivoDe(url) {
  const p = decodeURIComponent(url.split('?')[0]);
  for (const [pre, dir] of PASTAS) if (p.startsWith(pre)) {
    const f = path.resolve(dir, p.slice(pre.length));
    if (f.startsWith(path.resolve(dir) + path.sep) && TIPOS[path.extname(f).toLowerCase()] && fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}
function mandarArquivo(req, res, f) {
  const tam = fs.statSync(f).size, base = { 'Content-Type': TIPOS[path.extname(f).toLowerCase()], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    const ini = m[1] ? Number(m[1]) : Math.max(0, tam - Number(m[2])), fim = m[1] && m[2] ? Math.min(tam - 1, Number(m[2])) : tam - 1;
    if (ini > fim) { res.writeHead(416, { 'Content-Range': `bytes */${tam}` }); res.end(); return; }
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${ini}-${fim}/${tam}`, 'Content-Length': fim - ini + 1 }); fs.createReadStream(f, { start: ini, end: fim }).pipe(res); return;
  }
  res.writeHead(200, { ...base, 'Content-Length': tam }); fs.createReadStream(f).pipe(res);
}

async function rotas(req, res, porta) {
  const u = new URL(req.url, `http://127.0.0.1:${porta}`);
  if (req.method === 'GET' && u.pathname === '/') {
    if (!N.mesmo(u.searchParams.get('t') || '', N.token)) return false;
    res.writeHead(302, { 'Set-Cookie': `sophia=${N.token}; HttpOnly; SameSite=Strict; Path=/`, Location: '/ui/index.html' }); res.end(); return true;
  }
  const cookie = /(?:^|;\s*)sophia=([0-9a-f]+)/.exec(req.headers.cookie || '')?.[1] || '';
  if (!N.mesmo(cookie, N.token)) return false;
  if (req.method === 'GET' && u.pathname === '/eventos') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(':ok\n\n');
    telas.add(res); clearTimeout(sozinho); req.on('close', () => { telas.delete(res); contarSaida(); }); return true;
  }
  if (req.method === 'POST' && u.pathname.startsWith('/api/')) {
    if (req.headers.origin !== `http://127.0.0.1:${porta}`) return false;
    const canal = decodeURIComponent(u.pathname.slice(5));
    if (canal === 'live:mic') { const b = await N.lerCorpo(req, 256 * 1024); N.live.mic(new Uint8Array(b).buffer); res.writeHead(204); res.end(); return true; }
    const a = JSON.parse((await N.lerCorpo(req, 512 * 1024)).toString('utf8') || '[]');
    if (!Object.hasOwn(N.canais, canal)) return false;
    let r; try { r = { ok: true, valor: trocar(await N.canais[canal](...a)) }; } catch (e) { r = { ok: false, erro: N.sigilo(e?.message || e).slice(0, 200) }; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r)); return true;
  }
  if (req.method === 'GET') { const f = arquivoDe(u.pathname); if (f) { mandarArquivo(req, res, f); return true; } }
  return false;
}

// janela fechada: sai sozinho depois de 90 s sem ninguém olhando
let sozinho = null;
function contarSaida() { clearTimeout(sozinho); if (!telas.size) sozinho = setTimeout(() => { if (!telas.size) { N.encerrar(); process.exit(0); } }, 90000); }

function navegador() {
  const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  for (const rel of ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'])
    for (const p of pf) { const f = path.join(p, rel); if (fs.existsSync(f)) return f; }
  return null;
}
let porta = 0;
function abrirTela() {
  const url = `http://127.0.0.1:${porta}/?t=${N.token}`, exe = navegador();
  if (process.env.SOPHIA_SEM_ABRIR) return;
  if (exe) spawn(exe, [`--app=${url}`, '--window-size=1180,760', `--user-data-dir=${path.join(N.EST, 'navegador-web')}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required'], { detached: true, stdio: 'ignore' }).unref();
  else spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref();
}
N.servir({ modo: 'navegador', aoMostrar: () => { if (!telas.size) abrirTela(); }, extra: rotas }).then((srv) => {
  porta = srv.address().port; N.log({ ev: 'abriu', modo: 'navegador' }); abrirTela(); contarSaida(); setInterval(N.publicar, 10000).unref();
}).catch((e) => { N.log({ ev: 'nao_abriu', msg: String(e?.message || e).slice(0, 200) }); process.exit(1); });
for (const s of ['SIGINT', 'SIGTERM', 'sophia:encerrar']) process.on(s, () => { N.encerrar(); process.exit(0); });
