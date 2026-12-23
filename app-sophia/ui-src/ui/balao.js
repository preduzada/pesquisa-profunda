// Balão de fala estilo visual novel (caixa com plaquinha do nome), para frases da S✰phia fora da aula
// e para as escolhas rápidas (aula nova, visual pronto). Texto aparece letra a letra; clique completa.
// A digitação anda pelo relógio (não por contagem de ticks): com a janela escondida ou em segundo plano o Chromium
// segura os timers, e o balão ficava parado no meio ("Bor"). Ao voltar a aparecer, o texto já vem inteiro.
import { NOME } from './textos.js';

export const DIGITA = { porLetraMs: 22, maxMs: 1400, passoMs: 33 };
// Quantas letras mostrar depois de 'passou' ms (puro, testável).
export function letrasAte(passou, total) {
  const dur = Math.min(DIGITA.maxMs, total * DIGITA.porLetraMs);
  if (dur <= 0 || passou >= dur) return total;
  return Math.max(0, Math.min(total, Math.ceil((passou / dur) * total)));
}

export function criarBalao(el, { reduzMovimento = false } = {}) {
  const nome = el.querySelector('.nome');
  const texto = el.querySelector('.texto');
  const botoes = el.querySelector('.botoes');
  nome.textContent = NOME;
  // leitor de tela recebe a frase inteira de uma vez; a digitação visível fica escondida dele
  let leitor = el.querySelector('.leitor');
  if (!leitor) {
    leitor = document.createElement('span');
    leitor.className = 'so-leitor leitor';
    texto.before(leitor);
  }
  texto.setAttribute('aria-hidden', 'true');
  let timerDig = 0, timerFechar = 0, resolver = null, completo = '';

  function completar() { clearInterval(timerDig); timerDig = 0; texto.textContent = completo; }
  el.addEventListener('click', (e) => { if (e.target === el || e.target === texto) completar(); });
  document.addEventListener('visibilitychange', () => { if (timerDig && document.visibilityState === 'visible') completar(); });

  function esconder(valor = null) {
    clearInterval(timerDig); clearTimeout(timerFechar);
    el.classList.remove('visivel');
    el.hidden = true;
    const r = resolver; resolver = null; r?.(valor);
  }

  /**
   * mostrar('texto', {botoes: [{rotulo, valor, prim}], ms}) -> Promise<valor|null>
   * sem botões, some sozinho depois do tempo de leitura (ou ms).
   */
  function mostrar(t, { botoes: bs = [], ms } = {}) {
    const novo = String(t || '');
    // o mesmo balão crescendo (resposta -> resposta + pergunta da checagem): segue digitando de onde estava,
    // sem apagar e redigitar o que ele já leu
    const visto = texto.textContent || '';
    const segue = !el.hidden && visto.length > 0 && novo.startsWith(visto) ? visto.length : 0;
    if (segue) { clearTimeout(timerFechar); const r = resolver; resolver = null; r?.(null); }
    else if (resolver) esconder(null);
    completo = novo;
    leitor.textContent = completo;
    botoes.replaceChildren();
    for (const b of bs) {
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = b.rotulo; if (b.prim) x.className = 'prim';
      x.addEventListener('click', (e) => { e.stopPropagation(); esconder(b.valor); });
      botoes.appendChild(x);
    }
    botoes.hidden = !bs.length;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('visivel'));
    clearInterval(timerDig); timerDig = 0;
    if (reduzMovimento || document.visibilityState === 'hidden') texto.textContent = completo;
    else {
      // ~45 letras por segundo, no máximo 1,4 s: lê no ritmo da fala sem atrasar quem lê rápido
      const inicio = performance.now();
      texto.textContent = completo.slice(0, segue);
      timerDig = setInterval(() => {
        const n = segue + letrasAte(performance.now() - inicio, completo.length - segue);
        texto.textContent = completo.slice(0, n);
        if (n >= completo.length) completar();
      }, DIGITA.passoMs);
    }
    if (bs.length) setTimeout(() => botoes.querySelector('button')?.focus({ preventScroll: true }), 50);
    else {
      const leitura = ms ?? Math.min(12000, 2200 + completo.length * 60);
      timerFechar = setTimeout(() => esconder(null), leitura);
    }
    return new Promise((r) => { resolver = r; });
  }

  return { mostrar, esconder, completar, get aberto() { return !el.hidden; } };
}
