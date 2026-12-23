// Tempo de cada fala e de cada palavra dentro do áudio de uma cena.
// 1) alinhar(): usa as palavras com tempo do gemini-transcribe-1 casadas com o texto conhecido (LCS).
// 2) estimarCena(): sem transcrição, peso por sílabas + pausas na pontuação, ancorado nos silêncios reais
//    (mesma ideia da legenda karaokê do painel, com as fronteiras entre falas casadas primeiro).
'use strict';

const semAcento = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = (w) => semAcento(w).toLowerCase().replace(/[^a-z0-9]/g, '');
function silabas(w) { const m = semAcento(w).toLowerCase().match(/[aeiouy]+/g); return Math.max(1, m ? m.length : 1); }
const r2 = (x) => Math.round(x * 100) / 100;

// achata as falas em uma lista de palavras com marcas de fronteira
function achatar(falasPalavras) {
  const ws = [];
  falasPalavras.forEach((ps, f) => ps.forEach((w, k) => ws.push({
    w, f, fimFala: k === ps.length - 1, fimFrase: /[.!?…]["')\]]*$/.test(w), virgula: /[,;:]["')\]]*$/.test(w) })));
  return ws;
}

// monta a saída por fala a partir dos tempos por palavra
function porFala(falasPalavras, ws, tempos, duracao) {
  const out = falasPalavras.map(() => ({ t0: 0, t1: 0, palavras: [] }));
  ws.forEach((x, i) => out[x.f].palavras.push({ w: x.w, t0: r2(tempos[i][0]), t1: r2(tempos[i][1]) }));
  out.forEach((f, k) => {
    if (!f.palavras.length) return;
    f.t0 = f.palavras[0].t0;
    const prox = out[k + 1]?.palavras[0]?.t0 ?? duracao;
    f.t1 = r2(Math.min(prox, f.palavras[f.palavras.length - 1].t1 + 0.15));
  });
  return out;
}

function estimarCena(falasPalavras, analise = {}) {
  const ws = achatar(falasPalavras), n = ws.length;
  const duracao = analise.duracao || 0;
  if (!n) return falasPalavras.map(() => ({ t0: 0, t1: 0, palavras: [] }));
  const inicio = analise.inicio ?? 0.1, fim = analise.fim || duracao || n * 0.35;
  const ps = ws.map((x) => silabas(x.w) + 0.35);
  const pausa = (i) => (i === n - 1 ? 0 : ws[i].fimFala ? 3 : ws[i].fimFrase ? 1.6 : ws[i].virgula ? 0.8 : 0);
  const unid = ps.map((p, i) => p + pausa(i));
  const total = unid.reduce((a, b) => a + b, 0);
  const util = Math.max(0.5, fim - inicio);
  // estimativa sem âncoras
  let t = inicio; const est = [];
  for (let i = 0; i < n; i++) { const d = (unid[i] / total) * util; est.push([t, t + d * (ps[i] / unid[i])]); t += d; }

  const sil = (analise.silencios || []).map(([a, b]) => ({ a, b, usado: false }));
  const anc = []; // {i: palavra antes da pausa, ini, fim}
  // passo 1: fronteiras entre falas pegam os silêncios mais longos perto do lugar esperado, em ordem
  const frontFala = ws.map((x, i) => (x.fimFala && i < n - 1 ? i : -1)).filter((i) => i >= 0);
  let s0 = 0;
  frontFala.forEach((i, j) => {
    const resta = frontFala.length - j - 1; // silêncios que precisam sobrar para as próximas fronteiras
    let melhor = -1, nota = -1e9;
    for (let k = s0; k < sil.length - resta; k++) {
      const s = sil[k], sc = (s.b - s.a) * 2 - Math.abs(s.a - est[i][1]) * 0.5;
      if (sc > nota) { nota = sc; melhor = k; }
    }
    if (melhor >= 0 && Math.abs(sil[melhor].a - est[i][1]) < Math.max(3, util * 0.25)) {
      anc.push({ i, ini: sil[melhor].a, fim: sil[melhor].b }); sil[melhor].usado = true; s0 = melhor + 1;
    }
  });
  // passo 2: os outros silêncios vão para a fronteira de frase/vírgula mais próxima, sem cruzar âncoras
  const fronteiras = ws.map((x, i) => (i < n - 1 && !x.fimFala && (x.fimFrase || x.virgula) ? i : -1)).filter((i) => i >= 0);
  for (const s of sil) {
    if (s.usado) continue;
    let melhor = -1, dist = 1e9;
    for (const i of fronteiras) {
      if (anc.some((a) => a.i === i)) continue;
      const d = Math.abs(est[i][1] - s.a);
      if (d < dist) { dist = d; melhor = i; }
    }
    if (melhor < 0 || dist >= 1.2) continue;
    // mantém a ordem: a âncora nova não pode inverter tempo com as vizinhas
    const antes = anc.filter((a) => a.i < melhor).sort((x, y) => y.i - x.i)[0];
    const depois = anc.filter((a) => a.i > melhor).sort((x, y) => x.i - y.i)[0];
    if ((antes && antes.fim > s.a) || (depois && depois.ini < s.b)) continue;
    anc.push({ i: melhor, ini: s.a, fim: s.b });
  }
  anc.sort((x, y) => x.i - y.i);
  // distribui as palavras entre âncoras, por sílabas
  const tempos = new Array(n);
  let iA = 0, tA = inicio;
  for (const bl of [...anc, { i: n - 1, ini: fim, fim }]) {
    if (bl.i < iA) continue;
    const soma = ps.slice(iA, bl.i + 1).reduce((a, b) => a + b, 0) || 1;
    let tt = tA; const dur = Math.max(0.1, bl.ini - tA);
    for (let k = iA; k <= bl.i; k++) { const d = (ps[k] / soma) * dur; tempos[k] = [tt, tt + d]; tt += d; }
    iA = bl.i + 1; tA = bl.fim;
    if (iA >= n) break;
  }
  return porFala(falasPalavras, ws, tempos, duracao || fim);
}

// transcritas: [{w, t0, t1}] em ordem. Devolve null se casou menos da metade das palavras.
function alinhar(falasPalavras, transcritas, duracao) {
  const ws = achatar(falasPalavras), n = ws.length, m = transcritas.length;
  if (!n || !m) return null;
  const a = ws.map((x) => norm(x.w)), b = transcritas.map((x) => norm(x.w));
  // LCS clássico (n e m pequenos: uma cena tem até umas 200 palavras)
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const par = new Array(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] && a[i] === b[j]) { par[i] = j; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const casadas = par.filter((x) => x >= 0).length;
  if (casadas < Math.max(1, n * 0.5)) return null;
  const tempos = par.map((j) => (j >= 0 ? [transcritas[j].t0, Math.max(transcritas[j].t0 + 0.04, transcritas[j].t1)] : null));
  // palavras sem par (números, siglas): interpola entre as casadas vizinhas por sílabas
  for (let i = 0; i < n;) {
    if (tempos[i]) { i++; continue; }
    let k = i; while (k < n && !tempos[k]) k++;
    const ini = i > 0 ? tempos[i - 1][1] : Math.max(0, (tempos[k]?.[0] ?? 0) - 0.4 * (k - i));
    const fim = k < n ? tempos[k][0] : Math.min(duracao || ini + 0.4 * (k - i), ini + 0.45 * (k - i) + 0.2);
    const ps = ws.slice(i, k).map((x) => silabas(x.w)), soma = ps.reduce((x, y) => x + y, 0);
    let t = ini;
    for (let q = i; q < k; q++) { const d = (Math.max(0.05, fim - ini) * ps[q - i]) / soma; tempos[q] = [t, t + d]; t += d; }
    i = k;
  }
  // garante ordem crescente
  for (let i = 1; i < n; i++) if (tempos[i][0] < tempos[i - 1][0]) tempos[i] = [tempos[i - 1][1], Math.max(tempos[i - 1][1] + 0.04, tempos[i][1])];
  const r = porFala(falasPalavras, ws, tempos, duracao);
  r.cobertura = +(casadas / n).toFixed(2);
  r.pontas = [par[0] >= 0, par[n - 1] >= 0]; // 1ª e última palavra ouvidas de verdade (sem isso o tempo delas é estimado)
  return r;
}

// tags [{i, tag}] -> [{t, tag}] (t = início da palavra i; i no fim da fala = fim da fala)
function tagsComTempo(tags, fala) {
  return (tags || []).map(({ i, tag }) => {
    const p = fala.palavras[i];
    return { t: p ? p.t0 : fala.t1, tag };
  });
}

module.exports = { estimarCena, alinhar, tagsComTempo, silabas, norm };
