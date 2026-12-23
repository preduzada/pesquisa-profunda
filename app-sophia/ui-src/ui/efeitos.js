// Efeitos de tela: estrelinhas, glitch fofo curto e CRT (só como overlay do palco).
// Com prefers-reduced-motion: estrelinhas viram um brilho parado de 83 ms e o glitch some.

export function criarEfeitos(camada, { reduzMovimento = false } = {}) {
  function estrelinhas(alvo, n = 7) {
    const r = (alvo || camada).getBoundingClientRect(), base = camada.getBoundingClientRect();
    const cx = r.left - base.left + r.width * 0.5, cy = r.top - base.top + r.height * 0.3;
    for (let i = 0; i < (reduzMovimento ? 3 : n); i++) {
      const s = document.createElement('span');
      s.className = 'estrela';
      const ang = (Math.PI * 2 * i) / n + Math.random() * 0.6, dist = 30 + Math.random() * 40;
      s.style.left = `${cx}px`; s.style.top = `${cy}px`;
      s.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      s.style.setProperty('--dy', `${Math.sin(ang) * dist - 10}px`);
      s.style.setProperty('--atraso', `${i * 25}ms`);
      camada.appendChild(s);
      setTimeout(() => s.remove(), reduzMovimento ? 300 : 900);
    }
  }

  // tremidinha com separação de cor, 280 ms
  function glitch(el) {
    if (reduzMovimento || !el) return;
    el.classList.remove('glitch'); void el.offsetWidth; el.classList.add('glitch');
    setTimeout(() => el.classList.remove('glitch'), 300);
  }

  function crt(palco, ligado) { palco?.classList.toggle('crt', !!ligado); }

  return { estrelinhas, glitch, crt };
}
