// Legenda karaokê (fora da aula): frase atual em destaque, palavra dita marcada como marca-texto.
import { dividir, calcularTempos, estimarDuracao, indiceEm } from './tempos.js';
import { T } from './textos.js';

export function criarLegenda(raiz) {
  const L = { id: null, palavras: [], tempos: [], el: [], frasesEl: [], inicio: 0.15, fim: 0, silencios: [], estimada: true, ultimo: -1 };

  function recalcular() { L.tempos = calcularTempos(L.palavras, { inicio: L.inicio, fim: L.fim, silencios: L.silencios }); }

  function vazia() {
    raiz.replaceChildren();
    const p = document.createElement('p'); p.className = 'vazio'; p.textContent = T.legendaVazia; raiz.appendChild(p);
    L.id = null; L.palavras = []; L.el = []; L.frasesEl = []; L.tempos = []; L.ultimo = -1;
  }

  function montar(id, texto, projeto) {
    L.id = id; L.el = []; L.frasesEl = []; L.ultimo = -1;
    raiz.replaceChildren();
    if (projeto) { const p = document.createElement('p'); p.className = 'projeto'; p.textContent = projeto; raiz.appendChild(p); }
    const { frases, palavras } = dividir(texto);
    frases.forEach((ws) => {
      const p = document.createElement('p'); p.className = 'frase'; L.frasesEl.push(p);
      ws.forEach((pw, k) => {
        const s = document.createElement('span'); s.className = 'p'; s.textContent = pw.w; p.appendChild(s);
        if (k < ws.length - 1) p.appendChild(document.createTextNode(' '));
        L.el.push(s);
      });
      raiz.appendChild(p);
    });
    L.palavras = palavras;
    L.inicio = 0.15; L.fim = estimarDuracao(texto); L.silencios = []; L.estimada = true;
    recalcular();
  }

  // análise real do áudio vinda do main: {duracao, inicio, fim, silencios}
  function aplicarAnalise(d) {
    if (!d || !d.duracao) return;
    L.inicio = d.inicio ?? 0.1; L.fim = d.fim ?? d.duracao; L.silencios = d.silencios || []; L.estimada = false;
    recalcular();
  }
  // stream: enquanto não sabemos a duração final, a estimativa cresce se o áudio passar dela
  function crescer(recebido) { if (L.estimada && recebido > L.fim) { L.fim = recebido + 0.8; recalcular(); } }
  function duracaoArquivo(d) { if (L.estimada) { L.fim = d - 0.25; recalcular(); } }

  function acender(pos) {
    if (!L.tempos.length) return;
    const idx = indiceEm(L.tempos, pos);
    if (idx === L.ultimo) return;
    if (L.ultimo >= 0 && L.el[L.ultimo]) L.el[L.ultimo].classList.remove('agora');
    L.ultimo = idx;
    if (idx < 0) return;
    L.el[idx].classList.add('agora');
    const fr = L.palavras[idx].frase;
    L.frasesEl.forEach((p, k) => { p.classList.toggle('dita', k < fr); p.classList.toggle('atual', k === fr); });
    const alvo = L.frasesEl[fr];
    if (alvo) { const top = alvo.offsetTop - raiz.offsetTop - 8; if (Math.abs(raiz.scrollTop - top) > 4) raiz.scrollTop = top; }
  }

  // há palavra sendo dita agora? (boca sintética)
  function falandoEm(pos) {
    const i = indiceEm(L.tempos, pos);
    return i >= 0 && pos < L.tempos[i][1] + 0.04;
  }

  function inteira() {
    if (L.ultimo >= 0 && L.el[L.ultimo]) L.el[L.ultimo].classList.remove('agora');
    L.ultimo = -1;
    L.frasesEl.forEach((p) => { p.classList.remove('dita'); p.classList.add('atual'); });
  }

  vazia();
  return { montar, aplicarAnalise, crescer, duracaoArquivo, acender, falandoEm, inteira, vazia, get id() { return L.id; } };
}
