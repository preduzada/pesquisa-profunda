// Empacota só a página de teste do avatar: node ui-src/avatar/construir-teste.mjs
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const aqui = path.dirname(fileURLToPath(import.meta.url));
await build({
  entryPoints: [path.join(aqui, 'teste-entrada.js')],
  outfile: path.join(aqui, 'teste-dist.js'),
  bundle: true,
  format: 'iife',
  target: 'chrome140',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  sourcemap: 'linked',
  logLevel: 'info',
});
