// Build da tela: esbuild empacota ui-src/main.jsx em ui/dist/app.js (iife) e o worklet do mic em ui/dist/mic-worklet.js.
// Uso: npm run build            (normal)
//      node scripts/build.mjs --stubs   (força os stubs de avatar/palco: testa só a INTERFACE)
//      node scripts/build.mjs --watch
// Se ui-src/avatar/index.js ou ui-src/palco/index.jsx ainda não existirem, usa os stubs de ui-src/ui/stubs/ e avisa.
import * as esbuild from 'esbuild';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const forcarStubs = args.has('--stubs');
const vigiar = args.has('--watch');

const PECAS = [
  { filtro: /[\\/]avatar[\\/]index\.js$|^\.\/avatar\/index\.js$/, real: join(RAIZ, 'ui-src/avatar/index.js'), stub: join(RAIZ, 'ui-src/ui/stubs/avatar.js'), nome: 'AVATAR' },
  { filtro: /[\\/]palco[\\/]index\.jsx$|^\.\/palco\/index\.jsx$/, real: join(RAIZ, 'ui-src/palco/index.jsx'), stub: join(RAIZ, 'ui-src/ui/stubs/palco.jsx'), nome: 'PALCO' },
];

// troca avatar/palco pelos stubs quando faltam (ou com --stubs)
const stubs = {
  name: 'stubs-temporarios',
  setup(b) {
    for (const p of PECAS) {
      b.onResolve({ filter: p.filtro }, (a) => {
        const alvo = resolve(a.resolveDir, a.path);
        if (alvo !== p.real) return undefined;
        if (forcarStubs || !existsSync(p.real)) {
          console.warn(`[build] ${p.nome}: usando stub temporário (${forcarStubs ? '--stubs' : 'módulo ainda não existe'})`);
          return { path: p.stub };
        }
        return undefined;
      });
    }
  },
};

const comum = {
  bundle: true, minify: true, sourcemap: 'linked', target: ['chrome140'], logLevel: 'info', legalComments: 'none',
};

const app = {
  ...comum,
  entryPoints: [join(RAIZ, 'ui-src/main.jsx')],
  outfile: join(RAIZ, 'ui/dist/app.js'),
  format: 'iife', platform: 'browser',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.js': 'jsx', '.png': 'file', '.woff2': 'file' },
  assetNames: 'assets/[name]-[hash]',
  plugins: [stubs],
};
const worklet = {
  ...comum,
  entryPoints: [join(RAIZ, 'ui-src/ui/mic-worklet.js')],
  outfile: join(RAIZ, 'ui/dist/mic-worklet.js'),
  format: 'iife', platform: 'browser',
};

if (vigiar) {
  for (const o of [app, worklet]) { const c = await esbuild.context(o); await c.watch(); }
  console.log('[build] vigiando ui-src/ …');
} else {
  const r = await Promise.all([esbuild.build(app), esbuild.build(worklet)]);
  const erros = r.reduce((n, x) => n + x.errors.length, 0);
  process.exit(erros ? 1 : 0);
}
