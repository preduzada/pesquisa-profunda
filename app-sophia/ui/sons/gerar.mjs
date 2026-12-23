// Gera os sons da interface por síntese (seno + parciais + envelope). Nada copiado de lugar nenhum.
// Uso: node ui/sons/gerar.mjs  -> escreve os .wav nesta pasta (44,1 kHz, 16 bits, mono).
// Mixagem: todos no mesmo volume percebido (RMS da parte ativa em -20 dBFS, pico <= -6 dBFS);
// a cauda decai sozinha até abaixo de -40 dB e só então entra um fade final de 45 ms em meio cosseno.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAXA = 44100;
const PASTA = dirname(fileURLToPath(import.meta.url));
export const RMS_ALVO_DB = -20, PICO_MAX_DB = -6, CAUDA_DB = -40, FADE_S = 0.045;
const db = (x) => 10 ** (x / 20);
const FOLGA_S = 1.5; // espaço para a cauda natural decair antes do corte

// ruído determinístico (o arquivo sai igual toda vez)
let semente = 12345;
const ruido = () => ((semente = (semente * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1;

// nota com parciais tipo sino de vidro e envelope ataque/decaimento exponencial
function nota(buf, inicio, freq, dur, { vol = 0.3, ataque = 0.004, decai = 6, parciais = [[1, 1], [2.01, 0.25], [3.02, 0.08]], glide = 0 } = {}) {
  // a nota soa até o envelope cair a -66 dB (sem corte seco no meio); 'dur' só guia o glide
  const i0 = Math.round(inicio * TAXA), n = Math.round(Math.max(dur, Math.log(2000) / decai) * TAXA);
  let fase = parciais.map(() => 0);
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const t = i / TAXA;
    const env = Math.min(1, t / ataque) * Math.exp(-decai * t) * Math.min(1, (n - i) / (0.006 * TAXA));
    const f = freq * (1 + glide * Math.min(1, t / dur));
    let v = 0;
    parciais.forEach(([m, a], k) => { fase[k] += (2 * Math.PI * f * m) / TAXA; v += a * Math.sin(fase[k]); });
    buf[i0 + i] += vol * env * v;
  }
}

function tique(buf, inicio, { vol = 0.25, dur = 0.018, freq = 2600 } = {}) {
  const i0 = Math.round(inicio * TAXA), n = Math.round(Math.max(dur, Math.log(2000) / 260) * TAXA);
  let ant = 0;
  for (let i = 0; i < n && i0 + i < buf.length; i++) {
    const t = i / TAXA, env = Math.exp(-t * 260);
    ant = ant * 0.55 + ruido() * 0.45; // ruído abafado
    buf[i0 + i] += vol * env * (0.6 * Math.sin(2 * Math.PI * freq * t) + 0.4 * ant);
  }
}

// RMS da parte ativa: janelas de 10 ms até 20 dB abaixo da mais forte (a cauda longa não puxa a média para baixo)
export function rmsAtivo(buf, taxa = TAXA) {
  const w = Math.max(1, Math.round(0.01 * taxa)), pot = [];
  for (let i = 0; i < buf.length; i += w) { let a = 0, k = 0; for (let j = i; j < Math.min(buf.length, i + w); j++, k++) a += buf[j] * buf[j]; pot.push(a / k); }
  const max = Math.max(...pot); if (!max) return 0;
  const ativas = pot.filter((p) => p >= max / 100);
  return Math.sqrt(ativas.reduce((a, p) => a + p, 0) / ativas.length);
}

// ganho pelo loudness, teto de pico, corte onde a cauda já passou de -40 dB e fade em meio cosseno
export function mixar(bruto) {
  const pico = bruto.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const rms = rmsAtivo(bruto);
  if (!pico || !rms) return new Float32Array(0);
  const ganho = Math.min(db(RMS_ALVO_DB) / rms, db(PICO_MAX_DB) / pico);
  const x = bruto.map((v) => v * ganho);
  let ultimo = 0;
  for (let i = x.length - 1; i >= 0; i--) if (Math.abs(x[i]) >= db(CAUDA_DB)) { ultimo = i; break; }
  const nf = Math.round(FADE_S * TAXA), fim = Math.min(x.length, ultimo + 1 + nf);
  const out = x.slice(0, fim);
  for (let i = 0; i < nf && ultimo + 1 + i < fim; i++) out[ultimo + 1 + i] *= 0.5 * (1 + Math.cos((Math.PI * (i + 1)) / nf));
  return out;
}

function gravar(nome, dur, desenhar) {
  const bruto = new Float32Array(Math.round((dur + FOLGA_S) * TAXA));
  desenhar(bruto);
  const buf = mixar(bruto);
  const alvo = 1;
  const dados = Buffer.alloc(44 + buf.length * 2);
  dados.write('RIFF', 0); dados.writeUInt32LE(36 + buf.length * 2, 4); dados.write('WAVE', 8);
  dados.write('fmt ', 12); dados.writeUInt32LE(16, 16); dados.writeUInt16LE(1, 20); dados.writeUInt16LE(1, 22);
  dados.writeUInt32LE(TAXA, 24); dados.writeUInt32LE(TAXA * 2, 28); dados.writeUInt16LE(2, 32); dados.writeUInt16LE(16, 34);
  dados.write('data', 36); dados.writeUInt32LE(buf.length * 2, 40);
  for (let i = 0; i < buf.length; i++) dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i] * alvo)) * 32767), 44 + i * 2);
  writeFileSync(join(PASTA, `${nome}.wav`), dados);
  const p = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return `${nome}.wav ${Math.round((buf.length / TAXA) * 1000)} ms, RMS ${(20 * Math.log10(rmsAtivo(buf))).toFixed(1)} dB, pico ${(20 * Math.log10(p)).toFixed(1)} dBFS`;
}

const Hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) gerarTodos();

function gerarTodos() {
const feitos = [
  gravar('clique', 0.04, (b) => tique(b, 0)),
  gravar('abrir', 0.26, (b) => { nota(b, 0, Hz(76), 0.18, { decai: 14 }); nota(b, 0.07, Hz(81), 0.19, { decai: 12 }); }),
  gravar('fechar', 0.24, (b) => { nota(b, 0, Hz(81), 0.16, { decai: 16 }); nota(b, 0.06, Hz(76), 0.18, { decai: 14 }); }),
  gravar('mao', 0.5, (b) => { nota(b, 0, Hz(84), 0.48, { decai: 7, parciais: [[1, 1], [2.76, 0.18], [5.4, 0.05]] }); }),
  gravar('aviso', 0.34, (b) => { nota(b, 0, Hz(79), 0.16, { decai: 10 }); nota(b, 0.12, Hz(74), 0.22, { decai: 9 }); }),
  // erro: fundamental em 370 Hz descendo a ~330 Hz (grave o bastante para soar "não", sem zumbido)
  gravar('erro', 0.2, (b) => { nota(b, 0, 370, 0.18, { decai: 14, glide: -0.12, parciais: [[1, 1], [2, 0.3]] }); }),
  gravar('mic-liga', 0.09, (b) => { nota(b, 0, Hz(79), 0.08, { decai: 30, glide: 0.06 }); }),
  gravar('mic-desliga', 0.09, (b) => { nota(b, 0, Hz(74), 0.08, { decai: 30, glide: -0.06 }); }),
  gravar('guardar', 0.42, (b) => { [72, 76, 79].forEach((m, k) => nota(b, k * 0.07, Hz(m), 0.26, { decai: 11 })); }),
  gravar('estrelinha', 0.5, (b) => {
    [88, 91, 95, 100].forEach((m, k) => nota(b, k * 0.055, Hz(m), 0.3, { decai: 16, vol: 0.22, parciais: [[1, 1], [2.92, 0.12]] }));
  }),
  // batida seca e grave do {impacto}: um baque que cai de tom e um estalo de papel
  gravar('impacto', 0.32, (b) => {
    nota(b, 0, 150, 0.12, { decai: 15, glide: -0.55, vol: 0.5, ataque: 0.002, parciais: [[1, 1], [1.7, 0.35]] });
    const n = Math.round(0.09 * TAXA); let lp = 0;
    for (let i = 0; i < n; i++) { lp += 0.35 * (ruido() - lp); b[i] += 0.5 * Math.exp(-i / TAXA * 60) * lp; }
  }),
  gravar('roupa', 0.45, (b) => {
    // "fuuu" de giro: ruído filtrado subindo + duas notas
    const n = Math.round(0.3 * TAXA); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / TAXA, a = 0.05 + 0.4 * (t / 0.3); lp += a * (ruido() - lp); b[i] += 0.25 * Math.sin(Math.PI * (t / 0.3)) * lp; }
    nota(b, 0.22, Hz(86), 0.2, { decai: 12, vol: 0.2 }); nota(b, 0.28, Hz(91), 0.17, { decai: 14, vol: 0.18 });
  }),
];
console.log(feitos.join('\n'));
}
