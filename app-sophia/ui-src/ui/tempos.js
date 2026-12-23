// Tempo por palavra da legenda (portado do ui/app.js antigo).
// Peso por sílabas + pausa na pontuação, ancorado nos silêncios reais do áudio (vindos do main).

export function silabas(w) {
  const m = String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[aeiouy]+/g);
  return Math.max(1, m ? m.length : 1);
}

export const estimarDuracao = (t) => t.length / 14.5 + (t.match(/[.!?…]/g) || []).length * 0.35 + 0.3;

// quebra o texto em frases e palavras
export function dividir(texto) {
  const frases = String(texto || '').split(/(?<=[.!?…])\s+/).filter(Boolean);
  const palavras = [];
  const porFrase = frases.map((fr, fi) => {
    const ws = fr.split(/\s+/).filter(Boolean);
    return ws.map((w, k) => {
      const p = { w, frase: fi, fimFrase: k === ws.length - 1, virgula: /[,;:]$/.test(w) };
      palavras.push(p);
      return p;
    });
  });
  return { frases: porFrase, palavras };
}

// devolve [[t0, t1], ...] por palavra
export function calcularTempos(palavras, { inicio = 0.15, fim, silencios = [] }) {
  const n = palavras.length; if (!n) return [];
  const ps = palavras.map((p) => silabas(p.w) + 0.35);
  const fronteiras = [];
  palavras.forEach((p, i) => { if (i < n - 1 && (p.fimFrase || p.virgula)) fronteiras.push(i); });
  const pausa = (i) => (palavras[i].fimFrase ? 1.6 : palavras[i].virgula ? 0.8 : 0);
  const unid = ps.map((w, i) => w + pausa(i));
  const total = unid.reduce((a, b) => a + b, 0);
  const util = Math.max(0.5, fim - inicio);
  let t = inicio; const est = [];
  for (let i = 0; i < n; i++) { const d = (unid[i] / total) * util; est.push([t, t + d * (ps[i] / unid[i])]); t += d; }
  // âncoras: cada silêncio real vai para a fronteira estimada mais próxima, em ordem
  const anc = []; let f0 = 0;
  for (const [a, b] of silencios) {
    let melhor = -1, dist = 1e9;
    for (let k = f0; k < fronteiras.length; k++) { const dd = Math.abs(est[fronteiras[k]][1] - a); if (dd < dist) { dist = dd; melhor = k; } }
    if (melhor >= 0 && dist < 1.5) { anc.push({ i: fronteiras[melhor], ini: a, fim: b }); f0 = melhor + 1; }
  }
  const tempos = new Array(n);
  let iA = 0, tA = inicio;
  for (const bl of [...anc, { i: n - 1, ini: fim, fim }]) {
    const seg = ps.slice(iA, bl.i + 1), soma = seg.reduce((a, b) => a + b, 0) || 1;
    let tt = tA; const dur = Math.max(0.1, bl.ini - tA);
    for (let k = iA; k <= bl.i; k++) { const d = (ps[k] / soma) * dur; tempos[k] = [tt, tt + d]; tt += d; }
    iA = bl.i + 1; tA = bl.fim;
    if (iA >= n) break;
  }
  return tempos;
}

// índice da palavra no tempo pos (-1 antes da primeira)
export function indiceEm(tempos, pos) {
  let lo = 0, hi = tempos.length - 1, idx = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (pos >= tempos[m][0]) { idx = m; lo = m + 1; } else hi = m - 1; }
  return idx;
}
