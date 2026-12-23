// Modo navegador: cria window.voz com o mesmo formato do preload.js, por HTTP local. No Electron não faz nada.
if (!window.voz) {
  document.documentElement.dataset.modoWeb = 'sim';
  const ouvintes = new Map();
  const inv = (canal) => async (...a) => {
    const r = await (await fetch(`/api/${encodeURIComponent(canal)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })).json();
    if (!r.ok) throw new Error(r.erro || 'falhou'); return r.valor;
  };
  const avisar = (canal, d) => ouvintes.get(canal)?.forEach((f) => f(d));
  new EventSource('/eventos').onmessage = (e) => {
    const { canal, dado } = JSON.parse(e.data);
    if (dado?.pcm64) { const s = atob(dado.pcm64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); avisar(canal, { ...dado, pcm64: undefined, pcm: b }); } else avisar(canal, dado);
  };
  // o microfone manda em ordem: um pedido por vez, juntando o que chegou no meio
  let fila = [], mandando = false;
  const mandar = async () => {
    if (mandando) return; mandando = true;
    try { while (fila.length) { const b = new Blob(fila); fila = []; await fetch('/api/live%3Amic', { method: 'POST', body: b }); } } catch {} finally { mandando = false; }
  };
  const micVazio = async () => { while (fila.length || mandando) await new Promise((r) => setTimeout(r, 10)); };
  const falaFim = inv('live:falaFim');
  window.voz = {
    estado: inv('estado'), vozes: inv('vozes'), ctl: inv('ctl'), frase: inv('frase'), janela: async () => ({ ok: true }),
    on: (canal, cb) => { if (!ouvintes.has(canal)) ouvintes.set(canal, new Set()); ouvintes.get(canal).add(cb); return () => ouvintes.get(canal).delete(cb); },
    aula: { listar: inv('aula:listar'), preparar: inv('aula:preparar'), guardar: inv('aula:guardar'), apagar: inv('aula:apagar'), ativa: inv('aula:ativa'), registrar: inv('aula:registrar'), pendente: inv('aula:pendente') },
    conversa: { texto: inv('conversa:texto') },
    live: { abrir: inv('live:abrir'), falaInicio: inv('live:falaInicio'), falaFim: async () => { await micVazio(); return falaFim(); }, texto: inv('live:texto'), fechar: inv('live:fechar'), mic: (p) => { fila.push(p); mandar(); } },
    sophia: { estado: inv('sophia:estado'), gravar: inv('sophia:gravar') },
    claude: { duvida: inv('claude:duvida') },
  };
  // os atalhos globais só existem na janela própria; aqui valem com a janela em foco
  const TECLAS = { p: 'pausa', m: 'mao', e: 'escrever', x: 'cancelar' };
  addEventListener('keydown', (e) => { if (e.ctrlKey && e.altKey && TECLAS[e.key.toLowerCase()]) { e.preventDefault(); avisar('atalho', { acao: TECLAS[e.key.toLowerCase()] }); } });
}
