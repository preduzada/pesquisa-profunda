// S✰phia em janela própria (Electron). Toda a lógica fica em lib/nucleo.js; aqui só janela, atalhos e permissões.
'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, globalShortcut, session, shell, screen, systemPreferences } = require('electron');
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');
const { criarNucleo } = require('./lib/nucleo');
const janelaLib = require('./lib/janela');

let win = null, tray = null, saindo = false, modoJanela = 'compacta', animando = false;
const enviar = (canal, dado) => { if (win && !win.isDestroyed()) win.webContents.send(canal, dado); };
const N = criarNucleo({ dirApp: __dirname, enviar });
const TESTE = process.argv.includes('--teste');
// perfil dentro da pasta da S✰phia: o app do Claude isola o AppData dos programas que ele abre
app.setPath('userData', path.join(N.EST, TESTE ? 'navegador-teste' : 'navegador'));
if (!app.requestSingleInstanceLock()) { app.exit(0); }

const arqJanela = (m) => path.join(N.EST, m === 'palco' ? 'janela-palco.json' : 'janela.json');
const icone = () => nativeImage.createFromPath(path.join(__dirname, 'ui', 'icone.png'));
function exibir() { if (process.env.SOPHIA_SEM_ABRIR || !win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function alternar() { if (win?.isVisible() && !win.isMinimized()) win.hide(); else exibir(); }

function criarJanela() {
  // posição salva num monitor que não existe mais: ignora
  const b = N.lerJson(arqJanela('compacta'), null), P = janelaLib.COMPACTA_PADRAO, M = janelaLib.MIN;
  const vale = b && screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width - 60 && b.x + b.width > a.x + 60 && b.y >= a.y - 10 && b.y < a.y + a.height - 60);
  win = new BrowserWindow({
    width: Math.max(M.width, vale ? b.width : P.width), height: Math.max(M.height, vale ? b.height : P.height), x: vale ? b.x : undefined, y: vale ? b.y : undefined,
    minWidth: M.width, minHeight: M.height, title: 'S✰phia', backgroundColor: '#15171c', autoHideMenuBar: true, show: false, icon: icone(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { exibir(); N.publicar(); });
  const salvar = () => { if (!win.isDestroyed() && !win.isMinimized() && !win.isMaximized() && !animando) N.gravarAtomico(arqJanela(modoJanela), JSON.stringify(win.getBounds())); };
  win.on('resized', salvar); win.on('moved', salvar);
  win.on('close', (e) => { if (!saindo) { e.preventDefault(); win.hide(); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => { N.log({ ev: 'tela_caiu', motivo: d.reason }); if (!saindo) win.reload(); });
  if (TESTE) win.webContents.on('console-message', (e) => N.log({ ev: 'console', msg: String(e.message || '').slice(0, 300) }));
}
async function mudarJanela(modo) {
  if (!win || win.isDestroyed() || !['compacta', 'palco'].includes(modo)) return { ok: false };
  if (modo === modoJanela) return { ok: true, modo };
  const de = win.getBounds();
  if (!win.isMaximized() && !win.isMinimized()) N.gravarAtomico(arqJanela(modoJanela), JSON.stringify(de));
  const salvo = N.lerJson(arqJanela(modo), null), tam = salvo?.width ? salvo : modo === 'palco' ? janelaLib.PALCO_PADRAO : janelaLib.COMPACTA_PADRAO;
  modoJanela = modo; animando = true;
  const reduz = systemPreferences.getAnimationSettings?.().shouldRenderRichAnimation === false;
  try { if (!win.isMaximized()) await janelaLib.animar(win, janelaLib.alvoAncorado(de, tam, screen.getDisplayMatching(de).workArea), 200, reduz); } finally { animando = false; }
  return { ok: true, modo };
}

for (const [canal, fn] of Object.entries(N.canais)) {
  ipcMain.handle(canal, (e, ...a) => { if (!win || e.sender !== win.webContents) throw new Error('canal só da janela da S✰phia'); return fn(...a); });
}
ipcMain.handle('janela', (_e, modo) => mudarJanela(modo));
ipcMain.on('live:mic', (e, pcm) => { if (win && e.sender === win.webContents) N.live.mic(pcm); });

app.on('second-instance', () => exibir());
app.whenReady().then(async () => {
  const ehTela = (wc) => !!(win && !win.isDestroyed() && wc === win.webContents);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, det) => cb(perm === 'media' && ehTela(wc) && (det?.mediaTypes || []).every((t) => t === 'audio') && det?.isMainFrame !== false));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media' && ehTela(wc));
  // a tela não acessa a rede; de arquivo, só o app e a pasta da S✰phia
  const raizes = [__dirname, N.VOZ].map((d) => path.resolve(d).toLowerCase() + path.sep);
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'file://*/*'] }, (d, cb) => {
    let ok = false;
    try { const u = new URL(d.url); ok = u.protocol === 'file:' && !u.host && raizes.some((r) => path.resolve(fileURLToPath(u)).toLowerCase().startsWith(r)); } catch {}
    if (!ok) N.log({ ev: 'bloqueou', url: d.url.slice(0, 120) });
    cb({ cancel: !ok });
  });
  await N.servir({ modo: 'janela', aoMostrar: exibir });
  criarJanela();
  tray = new Tray(icone()); tray.setToolTip('S✰phia'); tray.on('click', alternar);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Mostrar a S✰phia', click: exibir }, { type: 'separator' }, { label: 'Sair', click: () => { saindo = true; app.quit(); } }]));
  for (const [tecla, acao] of [['P', 'pausa'], ['M', 'mao'], ['E', 'escrever'], ['X', 'cancelar']]) {
    if (!globalShortcut.register(`Control+Alt+${tecla}`, () => { if (acao === 'escrever') exibir(); else if (win && !win.isVisible()) win.showInactive(); enviar('atalho', { acao }); })) N.log({ ev: 'atalho_ocupado', tecla });
  }
  setInterval(N.publicar, 10000);
  N.log({ ev: 'abriu', modo: 'janela', mic: systemPreferences.getMediaAccessStatus?.('microphone') });
}).catch((e) => { N.log({ ev: 'nao_abriu', msg: String(e?.message || e).slice(0, 200) }); app.exit(1); });
app.on('window-all-closed', (e) => e.preventDefault());
process.on('sophia:encerrar', () => { saindo = true; app.quit(); });
app.on('before-quit', () => { saindo = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); N.encerrar(); });
