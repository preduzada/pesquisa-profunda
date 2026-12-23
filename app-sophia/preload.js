// Ponte entre a tela (isolada) e o programa. O formato é o mesmo de ui-src/ponte-web.js (modo navegador).
const { contextBridge, ipcRenderer } = require('electron');
const CANAIS = ['estado', 'aula:nova', 'aula:progresso', 'live:audio', 'live:transcricao', 'live:funcao', 'live:fim', 'live:erro', 'live:interrompido', 'atalho', 'conversa:previa', 'conversa:voz', 'conversa:voz_fim'];
const inv = (canal) => (...a) => ipcRenderer.invoke(canal, ...a);
contextBridge.exposeInMainWorld('voz', {
  estado: inv('estado'), vozes: inv('vozes'), ctl: inv('ctl'), frase: inv('frase'), janela: inv('janela'),
  on: (canal, cb) => { if (!CANAIS.includes(canal)) return () => {}; const f = (_e, d) => cb(d); ipcRenderer.on(canal, f); return () => ipcRenderer.removeListener(canal, f); },
  aula: { listar: inv('aula:listar'), preparar: inv('aula:preparar'), guardar: inv('aula:guardar'), apagar: inv('aula:apagar'), ativa: inv('aula:ativa'), registrar: inv('aula:registrar'), pendente: inv('aula:pendente') },
  conversa: { texto: inv('conversa:texto') },
  live: { abrir: inv('live:abrir'), falaInicio: inv('live:falaInicio'), falaFim: inv('live:falaFim'), texto: inv('live:texto'), fechar: inv('live:fechar'), mic: (pcm) => ipcRenderer.send('live:mic', pcm) },
  sophia: { estado: inv('sophia:estado'), gravar: inv('sophia:gravar') },
  claude: { duvida: inv('claude:duvida') },
});
