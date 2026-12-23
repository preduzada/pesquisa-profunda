// Janela de diálogo Luna (usa <dialog> nativo: prende o foco, Esc fecha).
import { som } from './sons.js';

export function criarDialogo(dlg) {
  const titulo = dlg.querySelector('.titulo-texto');
  const corpo = dlg.querySelector('.dialogo-texto');
  const botoes = dlg.querySelector('.dialogo-botoes');
  const xFechar = dlg.querySelector('.fechar-x');
  let resolver = null;

  function fechar(valor) {
    if (!dlg.open) return;
    const r = resolver; resolver = null;
    dlg.close();
    som('fechar');
    r?.(valor);
  }
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(null); });
  xFechar?.addEventListener('click', () => fechar(null));

  // perguntar({titulo, texto, botoes:[{rotulo, valor, prim, perigo}]}) -> Promise<valor|null>
  function perguntar({ titulo: t, texto, botoes: bs }) {
    if (dlg.open) fechar(null);
    titulo.textContent = t; corpo.textContent = texto;
    botoes.replaceChildren();
    for (const b of bs) {
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = b.rotulo;
      x.className = [b.prim && 'prim', b.perigo && 'perigo'].filter(Boolean).join(' ');
      x.addEventListener('click', () => fechar(b.valor));
      botoes.appendChild(x);
    }
    dlg.showModal();
    som('aviso');
    botoes.querySelector('.prim')?.focus();
    return new Promise((r) => { resolver = r; });
  }

  return { perguntar, fechar: () => fechar(null), get aberto() { return dlg.open; } };
}
