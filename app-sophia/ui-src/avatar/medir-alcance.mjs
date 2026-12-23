// Mede até onde cada pose da S✰phia chega (cabeça, mãos, acessórios) acima da linha de corte do busto.
// O motor usa isso para nunca cortar mão nem cabelo. Rode de novo sempre que um PNG de corpo mudar:
//   node ui-src/avatar/medir-alcance.mjs
// Não dá para medir na tela: imagem de file:// suja o canvas e o navegador proíbe ler os pixels.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUSTO } from './logica.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SPRITES = resolve(AQUI, '../../sophia/sprites');
const ALFA_MIN = 40;

// Canal alfa de um PNG RGBA de 8 bits sem entrelaçamento (é o que os scripts do orquestrador gravam).
export function lerAlfa(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 6 || buf[28] !== 0) throw new Error('esperava PNG RGBA de 8 bits sem entrelaçamento');
  const partes = [];
  for (let p = 8; p < buf.length;) {
    const n = buf.readUInt32BE(p);
    if (buf.toString('latin1', p + 4, p + 8) === 'IDAT') partes.push(buf.subarray(p + 8, p + 8 + n));
    p += 12 + n;
  }
  const cru = inflateSync(Buffer.concat(partes));
  const linha = w * 4, alfa = new Uint8Array(w * h);
  let ant = new Uint8Array(linha), cur = new Uint8Array(linha);
  for (let y = 0, p = 0; y < h; y++) {
    const f = cru[p++];
    for (let i = 0; i < linha; i++) {
      const a = i >= 4 ? cur[i - 4] : 0, b = ant[i], c = i >= 4 ? ant[i - 4] : 0;
      let v = cru[p++];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v;
      if ((i & 3) === 3) alfa[y * w + (i >> 2)] = cur[i];
    }
    [ant, cur] = [cur, ant];
  }
  return { w, h, alfa };
}

// {x0, x1, y0}: caixa do que aparece acima da linha de corte mais baixa (BUSTO.fundoMax);
// ponta: altura do pixel mais à esquerda (dedo que aponta); caixa: [x0,y0,x1,y1] do corpo inteiro (casa os clipes)
export function medirPeca(arquivo, dx = 0, dy = 0) {
  const { w, h, alfa } = lerAlfa(readFileSync(arquivo));
  let x0 = w, x1 = 0, y0 = h, ponta = null;
  let cx0 = w, cx1 = 0, cy1 = 0;
  const fim = Math.min(h, BUSTO.fundoMax - dy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alfa[y * w + x] < ALFA_MIN) continue;
      if (x < cx0) cx0 = x;
      if (x > cx1) cx1 = x;
      cy1 = y;
      if (y >= fim) continue;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (x < x0) { x0 = x; ponta = y; }
    }
  }
  return { x0: x0 + dx, x1: x1 + 1 + dx, y0: y0 + dy, ponta: ponta + dy, caixa: [cx0 + dx, y0 + dy, cx1 + 1 + dx, cy1 + 1 + dy] };
}

export function medirTudo() {
  const man = JSON.parse(readFileSync(join(SPRITES, 'manifest.json'), 'utf8'));
  const saida = {};
  for (const [id, v] of Object.entries(man.variantes)) {
    saida[id] = {};
    for (const [pose, p] of Object.entries(v.poses)) saida[id][pose] = medirPeca(join(SPRITES, p.arquivo), p.x || 0, p.y || 0);
  }
  return saida;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = medirTudo();
  const linhas = Object.entries(m).map(([id, poses]) => `  ${JSON.stringify(id)}: ${JSON.stringify(poses)}`);
  writeFileSync(join(AQUI, 'alcance.json'), `{\n${linhas.join(',\n')}\n}\n`);
  console.log(`alcance.json: ${linhas.length} variantes`);
}
