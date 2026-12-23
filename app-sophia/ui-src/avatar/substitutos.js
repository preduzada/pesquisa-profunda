// Peças desenhadas quando o PNG não existe. Tudo em coordenadas do canvas do corpo.
import { Graphics } from 'pixi.js';

const COR = {
  pele: 0xe8b996, // morena clara quente
  peleSombra: 0xd49d7a,
  cabelo: 0x5a3b2a, // castanho médio
  cabeloEscuro: 0x3e281c,
  linha: 0x2a1d17,
  olho: 0x3a2418,
  branco: 0xfffaf2,
  prata: 0xc9ccd2,
  blush: 0xf08a8a,
  gota: 0x8fd3ff,
  estrela: 0xfff3a6,
};

// Roupa por look (paletas do guarda-roupa.json).
const ROUPA = {
  bibliotecaria: { cima: 0x2b2a2d, baixo: 0x6e2a3a, detalhe: 0xf1e6d0 },
  gotica_suave: { cima: 0x1c1b1e, baixo: 0x1c1b1e, detalhe: 0xf3efe6 },
  grunge_nerd: { cima: 0x1f1f22, baixo: 0x3b3a3e, detalhe: 0x7a2633 },
  padrao: { cima: 0x2b2a2d, baixo: 0x3b3a3e, detalhe: 0xf1e6d0 },
};

// Corpo inteiro simplificado; o braço muda com a pose.
export function desenharCorpo(canvas, ancora, pose, look) {
  const g = new Graphics();
  const { w, h } = canvas;
  const { cx, cy, r } = ancora;
  const roupa = ROUPA[look] || ROUPA.padrao;
  const ombroY = cy + r * 1.25;
  const cinturaY = h * 0.55;
  const saiaY = h * 0.66;
  const ombro = r * 1.15;
  // cabelo de trás
  g.roundRect(cx - r * 1.25, cy - r * 1.1, r * 2.5, r * 2.55, r * 0.9).fill(COR.cabeloEscuro);
  // pernas
  g.roundRect(cx - r * 0.55, saiaY - 10, r * 0.42, h - saiaY - r * 0.25, r * 0.2).fill(0x1b1a1c);
  g.roundRect(cx + r * 0.13, saiaY - 10, r * 0.42, h - saiaY - r * 0.25, r * 0.2).fill(0x1b1a1c);
  // sapatos
  g.roundRect(cx - r * 0.7, h - r * 0.32, r * 0.62, r * 0.3, r * 0.12).fill(0x111012);
  g.roundRect(cx + r * 0.08, h - r * 0.32, r * 0.62, r * 0.3, r * 0.12).fill(0x111012);
  // pescoço
  g.rect(cx - r * 0.22, cy + r * 0.8, r * 0.44, r * 0.55).fill(COR.peleSombra);
  // tronco e saia
  g.poly([cx - ombro, ombroY, cx + ombro, ombroY, cx + r * 0.8, cinturaY, cx - r * 0.8, cinturaY]).fill(roupa.cima);
  g.poly([cx - r * 0.8, cinturaY, cx + r * 0.8, cinturaY, cx + r * 1.25, saiaY, cx - r * 1.25, saiaY]).fill(roupa.baixo);
  g.rect(cx - r * 0.5, ombroY, r, r * 0.12).fill(roupa.detalhe);
  // braço direito (lado direito da tela) sempre junto ao corpo
  braco(g, cx + ombro * 0.92, ombroY + r * 0.1, cx + r * 1.2, cinturaY + r * 0.2, r, roupa);
  // braço esquerdo da tela conforme a pose
  const bx = cx - ombro * 0.92;
  const by = ombroY + r * 0.1;
  if (pose === 'apontando') braco(g, bx, by, cx - r * 2.6, ombroY + r * 0.35, r, roupa);
  else if (pose === 'mao') braco(g, bx, by, cx - r * 1.55, cy - r * 0.3, r, roupa);
  else braco(g, bx, by, cx - r * 1.2, cinturaY + r * 0.2, r, roupa);
  // cabeça
  g.circle(cx, cy, r).fill(COR.pele);
  // franja
  g.poly([cx - r * 1.05, cy - r * 0.1, cx - r * 0.9, cy - r * 0.95, cx, cy - r * 1.18, cx + r * 0.9, cy - r * 0.95, cx + r * 1.05, cy - r * 0.1, cx + r * 0.55, cy - r * 0.45, cx + r * 0.1, cy - r * 0.3, cx - r * 0.35, cy - r * 0.5]).fill(COR.cabelo);
  // presilha de estrela do lado esquerdo do cabelo (direita da tela)
  g.star(cx + r * 0.72, cy - r * 0.62, 5, r * 0.16, r * 0.07).fill(COR.prata);
  // óculos (o aro fica no corpo; o olho é desenhado por dentro)
  for (const lado of [-1, 1]) {
    g.roundRect(cx + lado * r * 0.38 - r * 0.27, cy - r * 0.2, r * 0.54, r * 0.46, r * 0.12).stroke({ width: Math.max(4, r * 0.05), color: COR.linha });
  }
  g.moveTo(cx - r * 0.11, cy - r * 0.02).lineTo(cx + r * 0.11, cy - r * 0.02).stroke({ width: Math.max(4, r * 0.04), color: COR.linha });
  return g;
}

function braco(g, x0, y0, x1, y1, r, roupa) {
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: r * 0.32, color: roupa.cima, cap: 'round' });
  g.circle(x1, y1, r * 0.17).fill(COR.pele);
}

export function desenharOlhos(ancora, nome) {
  const g = new Graphics();
  const { cx, cy, r } = ancora;
  const oy = cy + r * 0.03;
  const lw = Math.max(4, r * 0.05);
  for (const lado of [-1, 1]) {
    const ox = cx + lado * r * 0.38;
    if (nome === 'fechado') {
      g.moveTo(ox - r * 0.15, oy + r * 0.04).quadraticCurveTo(ox, oy + r * 0.12, ox + r * 0.15, oy + r * 0.04).stroke({ width: lw, color: COR.linha });
    } else if (nome === 'feliz') {
      g.moveTo(ox - r * 0.15, oy + r * 0.06).quadraticCurveTo(ox, oy - r * 0.12, ox + r * 0.15, oy + r * 0.06).stroke({ width: lw, color: COR.linha });
    } else {
      const dx = nome === 'esquerda' ? -r * 0.06 : nome === 'direita' ? r * 0.06 : 0;
      g.ellipse(ox, oy, r * 0.13, r * 0.17).fill(COR.branco);
      g.ellipse(ox + dx, oy + r * 0.02, r * 0.09, r * 0.13).fill(COR.olho);
      g.circle(ox + dx - r * 0.03, oy - r * 0.04, r * 0.03).fill(0xffffff);
    }
  }
  return g;
}

export function desenharSobrancelhas(ancora, nome) {
  const g = new Graphics();
  const { cx, cy, r } = ancora;
  const by = cy - r * 0.3 - (nome === 'levantada' ? r * 0.08 : 0);
  for (const lado of [-1, 1]) {
    const bx = cx + lado * r * 0.38;
    // franzida: ponta de dentro mais baixa
    const dentro = nome === 'franzida' ? r * 0.07 : 0;
    g.moveTo(bx - lado * r * 0.16, by + dentro).lineTo(bx + lado * r * 0.16, by).stroke({ width: Math.max(5, r * 0.055), color: COR.cabeloEscuro, cap: 'round' });
  }
  return g;
}

export function desenharBoca(ancora, nome) {
  const g = new Graphics();
  const { cx, cy, r } = ancora;
  const my = cy + r * 0.52;
  const lw = Math.max(4, r * 0.045);
  const interior = 0x7a2e32;
  switch (nome) {
    case 'meia':
      g.ellipse(cx, my, r * 0.12, r * 0.05).fill(interior);
      break;
    case 'aberta':
      g.ellipse(cx, my + r * 0.02, r * 0.14, r * 0.1).fill(interior);
      g.ellipse(cx, my + r * 0.07, r * 0.08, r * 0.03).fill(0xe77b7b);
      break;
    case 'o':
      g.ellipse(cx, my + r * 0.02, r * 0.07, r * 0.09).fill(interior);
      break;
    case 'sorriso':
      g.moveTo(cx - r * 0.13, my - r * 0.02).quadraticCurveTo(cx, my + r * 0.09, cx + r * 0.13, my - r * 0.02).stroke({ width: lw, color: COR.linha, cap: 'round' });
      break;
    case 'torta':
      g.moveTo(cx - r * 0.12, my + r * 0.02).quadraticCurveTo(cx - r * 0.04, my - r * 0.04, cx, my + r * 0.01).quadraticCurveTo(cx + r * 0.05, my + r * 0.05, cx + r * 0.12, my - r * 0.01).stroke({ width: lw, color: COR.linha, cap: 'round' });
      break;
    default: // fechada
      g.moveTo(cx - r * 0.09, my).lineTo(cx + r * 0.09, my).stroke({ width: lw, color: COR.linha, cap: 'round' });
  }
  return g;
}

export function desenharExtra(ancora, nome) {
  const g = new Graphics();
  const { cx, cy, r } = ancora;
  if (nome === 'blush') {
    for (const lado of [-1, 1]) g.ellipse(cx + lado * r * 0.55, cy + r * 0.33, r * 0.16, r * 0.07).fill({ color: COR.blush, alpha: 0.55 });
  } else if (nome === 'gota') {
    const gx = cx + r * 0.88;
    const gy = cy - r * 0.42;
    g.poly([gx, gy - r * 0.2, gx + r * 0.1, gy, gx - r * 0.1, gy]).fill(COR.gota);
    g.circle(gx, gy + r * 0.02, r * 0.1).fill(COR.gota);
  } else if (nome === 'estrelinha') {
    g.star(cx + r * 0.5, cy - r * 0.1, 4, r * 0.08, r * 0.025).fill(0xffffff);
  } else {
    g.circle(cx, cy, r * 0.05).fill(0xffffff);
  }
  return g;
}

// Textura de partícula para as estrelinhas (desenhada uma vez).
export function desenharEstrelaParticula() {
  const g = new Graphics();
  g.star(0, 0, 5, 26, 11).fill(COR.estrela).stroke({ width: 4, color: 0xffffff });
  return g;
}

export { COR };
