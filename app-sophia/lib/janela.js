// Modos da janela: 'compacta' (≈460×330) e 'palco' (maior). Anima setBounds em 200 ms com cubic-bezier(0,0,0,1),
// ancorando no canto inferior direito (a S✰phia fica no canto direito) e sem sair da área útil do monitor.
'use strict';

// cubic-bezier(0,0,0,1): x(t)=t³, y(t)=3t²-2t³ -> para um progresso x, t = cbrt(x)
const curva = (x) => { const t = Math.cbrt(Math.max(0, Math.min(1, x))); return 3 * t * t - 2 * t * t * t; };

const COMPACTA_PADRAO = { width: 700, height: 500 }; // 19/12: maior, com a S✰phia em destaque
const PALCO_PADRAO = { width: 1120, height: 700 }; // palco cheio: a cena a ~0,64 da composição (letra de 34 vira ~22 px)
const MIN = { width: 600, height: 430 };

// alvo com o mesmo canto inferior direito de `de`, cabendo em `area` ({x,y,width,height})
function alvoAncorado(de, tam, area) {
  const w = Math.max(MIN.width, Math.min(tam.width, area.width)), h = Math.max(MIN.height, Math.min(tam.height, area.height));
  let x = de.x + de.width - w, y = de.y + de.height - h;
  x = Math.max(area.x, Math.min(x, area.x + area.width - w));
  y = Math.max(area.y, Math.min(y, area.y + area.height - h));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

// win: BrowserWindow; screen: módulo screen do Electron. Devolve Promise que resolve no fim da animação.
function animar(win, alvo, ms = 200, reduzMovimento = false) {
  return new Promise((ok) => {
    if (!win || win.isDestroyed()) return ok();
    const de = win.getBounds();
    if (reduzMovimento || ms <= 0) { win.setBounds(alvo); return ok(); }
    const t0 = Date.now();
    const passo = () => {
      if (win.isDestroyed()) return ok();
      const p = Math.min(1, (Date.now() - t0) / ms), k = curva(p);
      win.setBounds({
        x: Math.round(de.x + (alvo.x - de.x) * k), y: Math.round(de.y + (alvo.y - de.y) * k),
        width: Math.round(de.width + (alvo.width - de.width) * k), height: Math.round(de.height + (alvo.height - de.height) * k) });
      if (p < 1) setTimeout(passo, 1000 / 60); else ok();
    };
    passo();
  });
}

module.exports = { curva, alvoAncorado, animar, COMPACTA_PADRAO, PALCO_PADRAO, MIN };
