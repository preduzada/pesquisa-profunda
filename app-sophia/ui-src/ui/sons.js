// Sons curtos da interface (ui/sons/*.wav, sintetizados por ui/sons/gerar.mjs).
// Baixinhos, só como resposta a uma ação; dá para desligar nos ajustes.
// Os 12 ficam pré-carregados. Sobreposição limitada: 1 por nome (repetir reinicia) e 2 no total
// (o terceiro corta o mais antigo), para cliques rápidos não virarem barulho.
export const NOMES = ['clique', 'abrir', 'fechar', 'mao', 'aviso', 'erro', 'mic-liga', 'mic-desliga', 'guardar', 'estrelinha', 'roupa', 'impacto'];
export const MAX_JUNTOS = 2;
const cache = new Map();   // nome -> HTMLAudioElement (um por nome)
const tocando = [];        // nomes soando agora, do mais antigo ao mais novo
let ligado = true;
let volume = 0.45;

const tirar = (nome) => { const i = tocando.indexOf(nome); if (i >= 0) tocando.splice(i, 1); };

function elemento(nome) {
  let a = cache.get(nome);
  if (!a) {
    if (typeof Audio !== 'function') return null;
    a = new Audio(`sons/${nome}.wav`);
    a.preload = 'auto';
    a.addEventListener?.('ended', () => tirar(nome));
    a.addEventListener?.('error', () => tirar(nome));
    cache.set(nome, a);
  }
  return a;
}

// carrega os 12 de uma vez (chamado no início da tela)
export function preCarregarSons() {
  for (const n of NOMES) { const a = elemento(n); try { a?.load?.(); } catch {} }
  return cache.size;
}

export function configurarSons({ ligado: l, volume: v } = {}) {
  if (typeof l === 'boolean') ligado = l;
  if (Number.isFinite(v)) volume = Math.max(0, Math.min(1, v)) * 0.45;
}
export const sonsLigados = () => ligado;
export const sonsTocando = () => [...tocando];

function parar(nome) {
  tirar(nome);
  const a = cache.get(nome);
  try { a?.pause(); if (a) a.currentTime = 0; } catch {}
}

export function som(nome) {
  if (!ligado || !NOMES.includes(nome)) return false;
  const a = elemento(nome);
  if (!a) return false;
  // mesmo som de novo: reinicia em vez de sobrepor
  if (tocando.includes(nome)) parar(nome);
  // limite total: corta o mais antigo
  while (tocando.length >= MAX_JUNTOS) parar(tocando[0]);
  try { a.currentTime = 0; } catch {}
  a.volume = volume;
  tocando.push(nome);
  try { a.play?.()?.catch?.(() => tirar(nome)); } catch { tirar(nome); }
  return true;
}
