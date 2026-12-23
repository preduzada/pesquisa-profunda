// Conferência rápida da legenda da aula de exemplo: nenhuma página termina em artigo/preposição/conjunção
// (fora o fim da fala) e o contraste das palavras ainda não ditas passa de 4,5:1.
import { readFileSync } from 'node:fs';
import { prepararSemAudio, montarLinhaDoTempo, paginasDaFala } from '../sincronia.js';
import { contraste, COR } from '../tokens.js';
const aula = JSON.parse(readFileSync(new URL('../../../aulas/exemplo-cache.json', import.meta.url)));
const tl = montarLinhaDoTempo(prepararSemAudio(aula, ''));
const RUINS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'por', 'pra', 'pro', 'para', 'com', 'e', 'ou', 'que', 'se', 'ao']);
let ruins = 0, paginas = 0;
for (const c of tl.cenas) for (const f of c.falas) {
  const pgs = paginasDaFala(f.palavras);
  pgs.forEach((pg, i) => { paginas++; const w = pg[pg.length - 1].w.toLowerCase().replace(/[^a-zà-ú]/g, ''); if (i < pgs.length - 1 && RUINS.has(w)) { ruins++; console.log('quebra ruim', c.id, pg.map((x) => x.w).join(' ')); } });
}
console.log(`páginas: ${paginas}, quebras ruins: ${ruins}, contraste futura/noite: ${contraste('#B8C6D6', COR.noite).toFixed(1)}:1`);
