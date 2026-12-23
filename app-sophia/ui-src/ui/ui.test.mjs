// Testes do reamostrador do mic e do tempo da legenda: node --test ui-src/ui/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Reamostrador } from './reamostrador.js';
import { dividir, calcularTempos, indiceEm } from './tempos.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COR, contraste, luminancia, textoSobre } from '../palco/tokens.js';

test('reamostrador: 48 kHz -> 16 kHz em pedaços de 30 ms', () => {
  const r = new Reamostrador(48000, { amostrasPorPedaco: 480 });
  const pedacos = [];
  const seno = (f, n, off = 0) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * (i + off)) / 48000));
  // 1 s em blocos de 128 (como o AudioWorklet)
  for (let off = 0; off < 48000; off += 128) r.empurrar(seno(440, 128, off), (b) => pedacos.push(new Int16Array(b)));
  r.esvaziar((b) => pedacos.push(new Int16Array(b)));
  const total = pedacos.reduce((a, p) => a + p.length, 0);
  assert.ok(Math.abs(total - 16000) <= 2, `total ${total}`);
  assert.ok(pedacos.slice(0, -1).every((p) => p.length === 480));
  // 440 Hz passa com amplitude ~0,5
  const pico = Math.max(...pedacos.slice(5, 20).flatMap((p) => [...p]).map(Math.abs)) / 32768;
  assert.ok(pico > 0.45 && pico < 0.55, `pico ${pico}`);
});

test('reamostrador: 12 kHz (acima de Nyquist de 16 k) é cortado', () => {
  const r = new Reamostrador(48000, { amostrasPorPedaco: 480 });
  const out = [];
  for (let off = 0; off < 48000; off += 128) {
    const b = Float32Array.from({ length: 128 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 12000 * (i + off)) / 48000));
    r.empurrar(b, (x) => out.push(...new Int16Array(x)));
  }
  const rms = Math.sqrt(out.slice(1000).reduce((a, v) => a + (v / 32768) ** 2, 0) / (out.length - 1000));
  assert.ok(rms < 0.02, `rms ${rms}`);
});

test('reamostrador: 44,1 kHz também dá 16 k por segundo', () => {
  const r = new Reamostrador(44100, { amostrasPorPedaco: 320 });
  let n = 0;
  for (let off = 0; off < 44100; off += 128) r.empurrar(new Float32Array(Math.min(128, 44100 - off)), (b) => (n += b.byteLength / 2));
  r.esvaziar((b) => (n += b.byteLength / 2));
  assert.ok(Math.abs(n - 16000) <= 2, `n ${n}`);
});

test('legenda: tempos crescentes, dentro da fala, ancorados no silêncio', () => {
  const { palavras } = dividir('Oi, tudo bem? Hoje é dia de cache. Bora!');
  const t = calcularTempos(palavras, { inicio: 0.1, fim: 4, silencios: [[1.2, 1.5]] });
  assert.equal(t.length, palavras.length);
  for (let i = 1; i < t.length; i++) assert.ok(t[i][0] >= t[i - 1][0]);
  assert.ok(t.at(-1)[1] <= 4.0001);
  const iBem = palavras.findIndex((p) => p.w === 'bem?');
  assert.ok(Math.abs(t[iBem][1] - 1.2) < 0.01, 'fim de frase encosta no silêncio');
  assert.equal(indiceEm(t, 0), -1);
  assert.equal(indiceEm(t, 3.99), palavras.length - 1);
});

// ---------- sons ----------
// Audio falso: o node não tem; conta quem está tocando
class AudioFalso {
  static todos = [];
  constructor(src) { this.src = src; this.paused = true; this.currentTime = 0; this.volume = 1; this.ouvintes = {}; AudioFalso.todos.push(this); }
  addEventListener(n, f) { (this.ouvintes[n] ||= []).push(f); }
  load() { this.carregou = true; }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  acabar() { this.paused = true; for (const f of this.ouvintes.ended || []) f(); }
}

test('sons: pré-carrega os 12; 1 por nome e no máximo 2 juntos', async () => {
  globalThis.Audio = AudioFalso;
  const { preCarregarSons, som, sonsTocando, NOMES, configurarSons } = await import('./sons.js');
  assert.equal(NOMES.length, 12);
  assert.equal(preCarregarSons(), 12);
  assert.ok(AudioFalso.todos.every((a) => a.carregou));
  const tocandoDe = () => AudioFalso.todos.filter((a) => !a.paused).map((a) => a.src);
  som('clique'); som('clique');
  assert.deepEqual(sonsTocando(), ['clique'], 'repetir reinicia, não sobrepõe');
  som('abrir'); som('aviso');
  assert.deepEqual(sonsTocando(), ['abrir', 'aviso'], 'o terceiro corta o mais antigo');
  assert.equal(tocandoDe().length, 2);
  AudioFalso.todos.find((a) => a.src.endsWith('abrir.wav')).acabar();
  assert.deepEqual(sonsTocando(), ['aviso']);
  configurarSons({ ligado: false });
  assert.equal(som('erro'), false);
  configurarSons({ ligado: true });
  assert.equal(som('nao-existe'), false);
  assert.equal(AudioFalso.todos.length, 12, 'nenhum elemento novo além dos 12');
});

// lê um WAV mono 16 bits (o formato do gerar.mjs)
function lerWav(nome) {
  const b = readFileSync(fileURLToPath(new URL(`../../ui/sons/${nome}.wav`, import.meta.url)));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  const taxa = b.readUInt32LE(24), n = b.readUInt32LE(40) / 2;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + i * 2) / 32768;
  return { taxa, x };
}

test('sons gerados: loudness igual, pico <= -6 dBFS, cauda baixa e sem clique no fim', async () => {
  const { NOMES } = await import('./sons.js');
  const { rmsAtivo } = await import('../../ui/sons/gerar.mjs');
  for (const nome of NOMES) {
    const { taxa, x } = lerWav(nome);
    const pico = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(20 * Math.log10(pico) <= -5.95, `${nome} pico`);
    const rms = 20 * Math.log10(rmsAtivo(x, taxa));
    assert.ok(rms > -21.5 && rms < -19.5, `${nome} RMS ${rms.toFixed(1)}`);
    // os últimos 30 ms (dentro do fade) já estão abaixo de -40 dB e a última amostra é ~0
    const fim = x.slice(-Math.round(0.03 * taxa));
    assert.ok(fim.every((v) => Math.abs(v) <= 0.0101), `${nome} cauda`);
    assert.ok(Math.abs(x.at(-1)) < 0.001, `${nome} última amostra`);
  }
});

test('som de erro: fundamental entre 300 e 450 Hz', () => {
  const { taxa, x } = lerWav('erro');
  // cruzamentos por zero nos primeiros 100 ms (a 2ª harmônica não cria cruzamentos extras)
  const n = Math.round(0.1 * taxa);
  let c = 0;
  for (let i = 1; i < n; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) c++;
  const f = c / 2 / 0.1;
  assert.ok(f >= 300 && f <= 450, `fundamental ~${f.toFixed(0)} Hz`);
});

// ---------- tema ----------
const cssTema = readFileSync(fileURLToPath(new URL('../../ui/app.css', import.meta.url)), 'utf8');
const V = Object.fromEntries([...cssTema.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]));

test('tema: painéis com luz baixa (luminância 0,24 a 0,45) e nada de branco puro', () => {
  for (const [nome, cor] of [['papel', V['--papel']], ['face', V['--face']], ['face-baixa', V['--face-baixa']], ['fundo', V['--fundo']], ['tela', COR.tela], ['face do Paint', COR.face]]) {
    const l = luminancia(cor);
    assert.ok(l >= 0.24 && l <= 0.45, `${nome} ${cor}: ${l.toFixed(3)}`);
  }
  assert.ok(!/#fff\b|#ffffff\b|\bwhite\b(?!-)/i.test(cssTema), 'branco puro no app.css');
  for (const [nome, cor] of Object.entries(COR)) if (cor.startsWith('#')) assert.ok(luminancia(cor) < 0.9, `${nome} claro demais`);
});

test('tema: texto passa de 4,5:1 em cada par usado', () => {
  const pares = [];
  for (const t of ['--texto', '--texto-2', '--texto-futuro']) for (const f of ['--papel', '--face']) pares.push([V[t], V[f]]);
  for (const f of ['--face-baixa', '--fundo', '--ambar-fundo', '--marca-texto']) pares.push([V['--texto'], V[f]]);
  for (const f of ['--luna', '--luna-corte', '--acao', '--acao-topo', '--perigo', '--perigo-topo']) pares.push([V['--claro'], V[f]]);
  for (const t of ['tinta', 'tintaSuave', 'azul', 'gramaSombra', 'perigo']) pares.push([COR[t], COR.tela]);
  for (const f of ['ceuClaro', 'gramaLuz', 'ambarClaro', 'ambar', 'face']) pares.push([COR.tinta, COR[f]]);
  pares.push([COR.claro, COR.luna]);
  // vidro escuro da conversa (balão, diálogos, fila): texto giz e giz-2 sobre a noite e sobre o botão azul-noite
  for (const t of ['--giz', '--giz-2']) pares.push([V[t], V['--noite']]);
  pares.push([V['--giz'], '#1c355a'], [V['--giz'], '#142a4a']);
  for (const [t, f] of pares) assert.ok(contraste(t, f) >= 4.5, `${t} sobre ${f}: ${contraste(t, f)?.toFixed(2)}`);
});

test('tema: caixa da aula escolhe texto legível para qualquer cor da paleta', () => {
  for (const [nome, cor] of Object.entries(COR)) {
    if (!cor.startsWith('#')) continue;
    for (const pref of [COR.tinta, COR.tela]) assert.ok(contraste(textoSobre(cor, pref), cor) >= 4, `${nome}: ${contraste(textoSobre(cor, pref), cor).toFixed(2)}`);
  }
});

// ---------- balão ----------
test('balão: digitação pelo relógio termina em até 1,4 s e nunca para no meio', async () => {
  const { letrasAte, DIGITA } = await import('./balao.js');
  const frase = 'Chegou aula nova: O que é cache. Bora agora?';
  assert.equal(letrasAte(0, frase.length), 0);
  assert.equal(letrasAte(DIGITA.maxMs, frase.length), frase.length);
  // um tick atrasado (janela em segundo plano) pula direto para onde o relógio está, e não "parado em Bor"
  assert.equal(letrasAte(60000, frase.length), frase.length);
  let ant = 0;
  for (let t = 0; t <= 2000; t += 17) { const n = letrasAte(t, 400); assert.ok(n >= ant); ant = n; }
  assert.equal(letrasAte(DIGITA.maxMs, 400), 400, 'texto longo também acaba no teto');
  assert.equal(letrasAte(5, 0), 0);
});

// ---------- letra e fontes ----------
test('letra: nenhum font-size abaixo de 16 px no app.css e legenda de 22 px', () => {
  for (const m of cssTema.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 16, `font ${m[0]}`);
  for (const m of cssTema.matchAll(/--t-[\w-]+:\s*(\d+)px/g)) assert.ok(Number(m[1]) >= 16, m[0]);
  assert.match(cssTema, /--legenda-px:\s*22px/);
});

test('fontes: Nunito Sans e Hind locais (woff2 + OFL), sem endereço de fora', () => {
  const pasta = new URL('../../ui/fontes/', import.meta.url);
  const css = readFileSync(fileURLToPath(new URL('fontes.css', pasta)), 'utf8');
  const arquivos = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(arquivos.length >= 4, 'fontes.css sem os woff2 (rode node ui/fontes/baixar.mjs)');
  for (const a of arquivos) {
    assert.ok(!/^https?:|^\/\//.test(a), 'fonte de fora: ' + a);
    assert.equal(readFileSync(fileURLToPath(new URL(a, pasta))).toString('latin1', 0, 4), 'wOF2', a);
  }
  assert.match(css, /font-family: 'Nunito Sans'/);
  assert.match(css, /font-family: 'Hind'/);
  for (const l of ['OFL-NunitoSans.txt', 'OFL-Hind.txt']) assert.match(readFileSync(fileURLToPath(new URL(l, pasta)), 'utf8'), /SIL OPEN FONT LICENSE/i);
  const html = readFileSync(fileURLToPath(new URL('../../ui/index.html', import.meta.url)), 'utf8');
  assert.match(html, /font-src 'self'/);
  assert.match(html, /media-src 'self' file:/, 'CSP precisa liberar os clipes locais da S✰phia');
  assert.ok(!/unsafe-eval/.test(html));
});
