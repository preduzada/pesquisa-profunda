// Baixa Nunito Sans, Hind e Anton (licença OFL) do Google Fonts para esta pasta e regrava fontes.css.
// Uso: node ui/fontes/baixar.mjs   (só precisa rodar uma vez; depois a tela funciona sem internet)
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Hind:wght@400;500;600;700&family=Nunito+Sans:opsz,wght@6..12,400..900&display=swap';
const LICENCAS = {
  'OFL-NunitoSans.txt': 'https://raw.githubusercontent.com/google/fonts/main/ofl/nunitosans/OFL.txt',
  'OFL-Anton.txt': 'https://raw.githubusercontent.com/google/fonts/main/ofl/anton/OFL.txt',
  'OFL-Hind.txt': 'https://raw.githubusercontent.com/google/fonts/main/ofl/hind/OFL.txt',
};
const SUBCONJUNTOS = new Set(['latin', 'latin-ext']); // pt-BR cabe nos dois
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'; // sem isso o Google manda TTF

async function pegar(url) {
  const r = await fetch(url, { headers: { 'User-Agent': NAVEGADOR } });
  if (!r.ok) throw new Error(`${r.status} em ${url}`);
  return r;
}

const css = await (await pegar(CSS)).text();
const blocos = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].filter((m) => SUBCONJUNTOS.has(m[1]));
if (!blocos.length) throw new Error('o Google Fonts mudou o formato do CSS');

const saida = ['/* Gerado por ui/fontes/baixar.mjs. Nunito Sans, Hind e Anton: SIL Open Font License 1.1 (OFL-*.txt nesta pasta). */'];
for (const [, sub, bloco] of blocos) {
  const url = new URL(bloco.match(/url\((https:[^)]+\.woff2)\)/)[1]);
  if (url.hostname !== 'fonts.gstatic.com') throw new Error('endereço inesperado: ' + url.hostname);
  const familia = bloco.match(/font-family:\s*'([^']+)'/)[1].toLowerCase().replace(/\s+/g, '-');
  const peso = bloco.match(/font-weight:\s*([\d ]+)/)[1].trim().replace(' ', '_');
  const nome = `${familia}-${peso}-${sub}.woff2`;
  const bytes = Buffer.from(await (await pegar(url)).arrayBuffer());
  if (bytes.toString('latin1', 0, 4) !== 'wOF2') throw new Error('não é woff2: ' + nome);
  await writeFile(join(AQUI, nome), bytes);
  saida.push(bloco.replace(/url\([^)]+\)/, `url("${nome}")`));
  console.log(nome, bytes.length);
}
for (const [nome, url] of Object.entries(LICENCAS)) await writeFile(join(AQUI, nome), await (await pegar(url)).text());
await writeFile(join(AQUI, 'fontes.css'), saida.join('\n') + '\n');
