// Utilidades de áudio PCM 16-bit mono (sem dependências): WAV, silêncios, recorte e duração.
'use strict';
const fs = require('fs');

function wavDe(pcm, taxa = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22); h.writeUInt32LE(taxa, 24); h.writeUInt32LE(taxa * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Lê um WAV PCM16 mono: devolve {pcm, taxa} (procura o bloco "data", não assume 44 bytes).
function lerWav(arq) {
  const b = Buffer.isBuffer(arq) ? arq : fs.readFileSync(arq);
  if (b.subarray(0, 4).toString() !== 'RIFF') return { pcm: b, taxa: 24000 };
  let taxa = 24000, i = 12;
  while (i + 8 <= b.length) {
    const id = b.subarray(i, i + 4).toString(), tam = b.readUInt32LE(i + 4);
    if (id === 'fmt ') taxa = b.readUInt32LE(i + 12);
    if (id === 'data') return { pcm: b.subarray(i + 8, Math.min(b.length, i + 8 + tam)), taxa };
    i += 8 + tam + (tam % 2);
  }
  return { pcm: b.subarray(44), taxa };
}

// Pausas reais no áudio (RMS em janelas de 20 ms): servem de âncora para a legenda.
// minimo = janelas seguidas de silêncio para contar como pausa (11 x 20 ms = 220 ms).
function silencios(pcm, taxa = 24000, minimo = 11) {
  const n = Math.floor(pcm.length / 2), win = Math.round(taxa * 0.02), rms = [];
  for (let i = 0; i + win <= n; i += win) {
    let s = 0; for (let j = 0; j < win; j++) { const v = pcm.readInt16LE((i + j) * 2); s += v * v; }
    rms.push(Math.sqrt(s / win));
  }
  if (!rms.length) return { duracao: 0, silencios: [], inicio: 0, fim: 0 };
  const ord = [...rms].sort((a, b) => a - b), p90 = ord[Math.floor(ord.length * 0.9)];
  const lim = Math.max(250, p90 * 0.1), fala = rms.map((v) => v > lim);
  const ini = fala.indexOf(true), fim = fala.lastIndexOf(true);
  const out = []; let k = ini;
  while (k >= 0 && k <= fim) {
    if (!fala[k]) { const a = k; while (k <= fim && !fala[k]) k++; if (k - a >= minimo) out.push([+(a * 0.02).toFixed(2), +(k * 0.02).toFixed(2)]); } else k++;
  }
  return { duracao: +(n / taxa).toFixed(2), silencios: out, inicio: +(Math.max(0, ini) * 0.02).toFixed(2), fim: +((fim + 1) * 0.02).toFixed(2) };
}

// Corta o PCM em `partes` pedaços pelos maiores silêncios (frases gravadas juntas numa chamada só).
// Devolve [{pcm, t0, t1}] com 60 ms de folga nas bordas, ou null se não achou silêncios suficientes.
function cortarPorSilencios(pcm, partes, taxa = 24000) {
  const a = silencios(pcm, taxa, 8);
  if (partes <= 1) return [{ pcm, t0: 0, t1: a.duracao }];
  if (a.silencios.length < partes - 1) return null;
  const cortes = [...a.silencios].sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, partes - 1).sort((x, y) => x[0] - y[0]);
  const bordas = [[a.inicio, cortes[0][0]]];
  for (let i = 0; i < cortes.length; i++) bordas.push([cortes[i][1], i + 1 < cortes.length ? cortes[i + 1][0] : a.fim]);
  const byte = (t) => Math.max(0, Math.min(pcm.length, Math.round(t * taxa) * 2));
  return bordas.map(([t0, t1]) => {
    const x0 = Math.max(0, t0 - 0.06), x1 = Math.min(a.duracao, t1 + 0.06);
    return { pcm: pcm.subarray(byte(x0), byte(x1)), t0: +x0.toFixed(2), t1: +x1.toFixed(2) };
  });
}

// Duração de um MP3 do edge-tts (CBR 48 kbps, 24 kHz mono): aproximação pelo tamanho.
const duracaoMp3Edge = (bytes) => +((bytes * 8) / 48000).toFixed(2);

// Leitora do Live que segue falando depois do texto. Fala normal passa de 12 letras por segundo; abaixo de 9, sobrou fala.
function passouDoTexto(duracao, leitura) { return duracao > String(leitura || '').length / 9 + 3; }

// Trecho [de, ate] do roteiro quando a transcrição tem 2 ou mais palavras a mais antes ou depois dele; senão null.
function sobraDeFala(falas, ws, duracao) {
  const ps = falas.flatMap((f) => f.palavras || []);
  if (!ps.length || !ws?.length) return null;
  const ini = ps[0].t0, fim = ps[ps.length - 1].t1;
  const antes = ws.filter((w) => w.t1 <= ini + 0.05), depois = ws.filter((w) => w.t0 >= fim - 0.05);
  // ponta estimada (número lido por extenso, sigla): não dá para saber onde o roteiro acaba, então não corta
  const [certaIni, certaFim] = falas.pontas || [false, false];
  const de = certaIni && antes.length >= 2 ? Math.max(0, (antes[antes.length - 1].t1 + ini) / 2, ini - 0.15) : 0;
  const ate = certaFim && depois.length >= 2 ? Math.min(fim + 0.35, Math.max(fim, (fim + depois[0].t0) / 2)) : duracao;
  return de > 0 || ate < duracao ? { de, ate } : null;
}

// Corta um PCM de 16 bits em segundos, com 25 ms de rampa nas pontas (sem estalo).
function cortarPcm(pcm, de, ate, taxa = 24000) {
  const a = Math.max(0, Math.round(de * taxa)), b = Math.min(pcm.length >> 1, Math.round(ate * taxa));
  const out = Buffer.from(pcm.subarray(a * 2, b * 2)), n = out.length >> 1, r = Math.min(Math.round(0.025 * taxa), n >> 1);
  for (let i = 0; i < r; i++) for (const k of [i, n - 1 - i]) out.writeInt16LE(Math.round(out.readInt16LE(k * 2) * (i / r)), k * 2);
  return out;
}

module.exports = { wavDe, lerWav, silencios, cortarPorSilencios, duracaoMp3Edge, passouDoTexto, sobraDeFala, cortarPcm };
