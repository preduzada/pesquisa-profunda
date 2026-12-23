// Sincronia do palco: transforma a aula preparada (main) numa linha do tempo em quadros.
// Puro (sem React), testável com node: ui-src/palco/teste/sincronia.test.mjs

import { FPS, Q, LEGENDA } from './tokens.js';
import { elementosDaCena } from './elementos.js';

export const seg2q = (s) => Math.round((Number(s) || 0) * FPS);

// Tira {tags} do palco/avatar e <tags> do TTS.
export const limparTexto = (s) => String(s || '').replace(/\{[^}]*\}/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// Minúsculas, sem acento, só letras e números (para casar gatilho com palavra falada).
export const normalizar = (w) => String(w || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Lê as {tags} de um texto com a posição em palavras (para estimar o tempo sem o main).
export function tagsDoTexto(texto) {
  const out = [];
  let palavras = 0;
  for (const parte of String(texto || '').split(/(\{[^}]*\})/)) {
    const m = parte.match(/^\{([^}]*)\}$/);
    if (m) out.push({ tag: m[1].trim(), palavra: palavras });
    else palavras += limparTexto(parte).split(' ').filter(Boolean).length;
  }
  return out;
}

// Palavras com tempo. Usa as do main; sem elas, distribui pelo tamanho da palavra dentro de [t0, t1].
export function palavrasDaFala(falaPrep = {}, falaAula = {}) {
  const prontas = Array.isArray(falaPrep.palavras) ? falaPrep.palavras.filter((p) => p && p.w != null) : [];
  if (prontas.length) return prontas.map((p) => ({ w: limparTexto(p.w), t0: +p.t0 || 0, t1: +p.t1 || +p.t0 || 0 })).filter((p) => p.w);
  const ws = limparTexto(falaAula.texto).split(' ').filter(Boolean);
  const t0 = +falaPrep.t0 || 0, t1 = Math.max(t0, +falaPrep.t1 || t0);
  const pesos = ws.map((w) => normalizar(w).length + 2);
  const soma = pesos.reduce((a, b) => a + b, 0) || 1;
  let t = t0;
  return ws.map((w, i) => { const d = (t1 - t0) * pesos[i] / soma; const p = { w, t0: t, t1: t + d }; t += d; return p; });
}

// Acha o tempo (s) em que o gatilho é falado, a partir de "desde". Tenta a frase inteira; depois a palavra mais longa.
export function acharGatilho(palavras, gatilho, desde = 0) {
  const alvo = limparTexto(gatilho).split(' ').map(normalizar).filter(Boolean);
  if (!alvo.length) return null;
  const ns = palavras.map((p) => normalizar(p.w));
  const buscar = (seq, inicio) => {
    for (let i = 0; i <= ns.length - seq.length; i++) {
      if (palavras[i].t0 < inicio - 1e-6) continue;
      if (seq.every((s, k) => ns[i + k] === s || (s.length >= 4 && ns[i + k].startsWith(s)))) return palavras[i].t0;
    }
    return null;
  };
  const tentativas = [alvo, ...[...alvo].filter((s) => s.length >= 4).sort((a, b) => b.length - a.length).map((s) => [s])];
  for (const ini of [desde, 0]) for (const seq of tentativas) { const t = buscar(seq, ini); if (t != null) return t; }
  return null;
}

// Resolve o quadro de entrada (relativo à cena) de cada elemento.
// falas: [{t0, t1, palavras:[{w,t0,t1}], tags:[{t, tag}]}] em segundos dentro do áudio da cena.
export function resolverEntradas(elementos, falas, durQ) {
  const palavras = falas.flatMap((f) => f.palavras || []);
  const tags = falas.flatMap((f) => f.tags || []);
  const iniFala = falas.length ? Math.min(...falas.map((f) => +f.t0 || 0)) : 0;
  const fimFala = falas.length ? Math.max(...falas.map((f) => +f.t1 || 0)) : durQ / FPS;
  const tempos = new Array(elementos.length).fill(null);
  let cursor = 0;
  elementos.forEach((e, i) => {
    if (e.fixo) { tempos[i] = 0; return; }
    const tag = tags.find((t) => String(t.tag).trim() === `mostra:${e.id}`);
    let t = null;
    if (tag) {
      const prox = palavras.find((p) => p.t0 >= tag.t - 0.05);
      t = prox ? prox.t0 : +tag.t;
    } else if (e.gatilho) t = acharGatilho(palavras, e.gatilho, cursor);
    else if (e.fim) t = iniFala + (fimFala - iniFala) * 0.7;
    if (t != null) { tempos[i] = t; cursor = Math.max(cursor, t); }
  });
  // Sem tag nem gatilho: uniforme entre os vizinhos resolvidos, em ordem.
  // (elementos fixos não contam como vizinhos)
  const idx = elementos.map((e, k) => k).filter((k) => !elementos[k].fixo);
  let i = 0;
  while (i < idx.length) {
    if (tempos[idx[i]] != null) { i++; continue; }
    let j = i; while (j < idx.length && tempos[idx[j]] == null) j++;
    const temAntes = i > 0, L = temAntes ? tempos[idx[i - 1]] : iniFala;
    let U = j < idx.length ? tempos[idx[j]] : fimFala;
    if (U <= L) U = Math.max(L, fimFala);
    const n = j - i, passo = (U - L) / (n + (temAntes ? 1 : 0));
    for (let k = 0; k < n; k++) tempos[idx[i + k]] = L + passo * (k + (temAntes ? 1 : 0));
    i = j;
  }
  const out = {};
  elementos.forEach((e, k) => {
    const q = e.fixo ? 0 : seg2q(tempos[k]) - Q.antecipa;
    out[e.id] = Math.max(0, Math.min(Math.max(0, durQ - 1), q));
  });
  return out;
}

// Monta a linha do tempo inteira. Quadros "f" são globais; "t" são segundos dentro da cena.
export function montarLinhaDoTempo(preparada) {
  const aula = preparada?.aula || { cenas: [] };
  const defs = Array.isArray(aula.cenas) ? aula.cenas : [];
  const preps = Array.isArray(preparada?.cenas) && preparada.cenas.length ? preparada.cenas : defs.map((d) => ({ id: d.id }));
  let inicio = 0;
  const cenas = preps.map((cp, idx) => {
    const def = defs.find((d) => d.id === cp.id) || defs[idx] || { id: cp.id, tipo: 'titulo', props: {}, falas: [] };
    const falasAula = Array.isArray(def.falas) ? def.falas : [];
    const falasPrep = Array.isArray(cp.falas) && cp.falas.length ? cp.falas : falasAula.map((_, i) => ({ i }));
    const dur = Math.max(Q.minimoCena, Math.ceil((+cp.duracao || 0) * FPS));
    const falas = falasPrep.map((fp, k) => {
      const i = Number.isInteger(fp.i) ? fp.i : k;
      const fa = falasAula[i] || {};
      const t0 = +fp.t0 || 0, t1 = Math.max(t0, +fp.t1 || t0);
      const palavras = palavrasDaFala({ ...fp, t0, t1 }, fa);
      const tags = (Array.isArray(fp.tags) ? fp.tags : []).map((t) => ({ t: +t.t || 0, tag: String(t.tag || '').trim() })).filter((t) => t.tag);
      return {
        i, t0, t1, palavras, tags,
        f0: inicio + seg2q(t0), f1: inicio + Math.min(dur, Math.ceil(t1 * FPS)),
        parada: fa.parada !== false,
        conceitos: (Array.isArray(fa.conceitos) ? fa.conceitos : []).map(normalizar),
      };
    });
    const elementos = elementosDaCena(def.tipo, def.props);
    const c = {
      idx, id: def.id, tipo: def.tipo, def, props: def.props || {}, pose: def.pose || null,
      audio: cp.audio || null, inicio, dur, fim: inicio + dur, falas,
      // pausas reais do áudio da cena [[t0, t1], ...] em segundos (main: lib/aulas.js); a mão para dentro delas
      silencios: (Array.isArray(cp.silencios) ? cp.silencios : []).filter((x) => Array.isArray(x) && x[1] > x[0]).map((x) => [+x[0], +x[1]]),
      entradas: resolverEntradas(elementos, falas, dur),
    };
    inicio += dur;
    return c;
  });
  const paradas = [...new Set(cenas.flatMap((c) => [...c.falas.filter((f) => f.parada).map((f) => f.f1), c.fim]))].sort((a, b) => a - b);
  const tags = cenas.flatMap((c) => c.falas.flatMap((f) => f.tags.map((t) => ({ f: c.inicio + seg2q(t.t), tag: t.tag, cena: c.idx, fala: f.i }))))
    .sort((a, b) => a.f - b.f);
  return { total: Math.max(1, inicio), cenas, paradas, tags };
}

// Sem áudio (prévia, teste): estima tempos a 2,6 palavras/s, 0,4 s entre falas.
export function prepararSemAudio(aula, base = '') {
  const cenas = (aula?.cenas || []).map((c) => {
    let t = 0.3;
    const falas = (c.falas || []).map((f, i) => {
      const n = limparTexto(f.texto).split(' ').filter(Boolean).length;
      const t0 = t, t1 = t0 + Math.max(0.8, n / 2.6);
      const ws = palavrasDaFala({ t0, t1 }, f);
      const tags = tagsDoTexto(f.texto).map((x) => ({ t: ws[x.palavra] ? ws[x.palavra].t0 : t1, tag: x.tag }));
      t = t1 + 0.4;
      return { i, t0, t1, palavras: ws, tags };
    });
    return { id: c.id, audio: null, duracao: t + 0.6, falas };
  });
  return { aula, base, cenas };
}

// Posição (cena, fala) de um quadro global.
export function localizar(tl, frame) {
  const c = tl.cenas.find((x) => frame >= x.inicio && frame < x.fim) || tl.cenas[tl.cenas.length - 1];
  if (!c) return { cena: 0, fala: 0 };
  let fala = c.falas.length ? c.falas[0].i : 0;
  for (const f of c.falas) if (frame >= f.f0) fala = f.i;
  return { cena: c.idx, fala };
}

export function frameDaPosicao(tl, cena, fala = 0) {
  const c = tl.cenas[Math.max(0, Math.min(tl.cenas.length - 1, cena | 0))];
  if (!c) return 0;
  const f = c.falas.find((x) => x.i === fala);
  return f ? f.f0 : c.inicio;
}

// ---------- mão levantada: onde parar (sophia/cerebro/didatica.md, 5.1 e 5.2) ----------
export const MAO = Object.freeze({
  alvoS: 8,        // espera normal máxima: termina a frase se ela acaba até aqui
  tetoS: 12,       // teto absoluto, só para frase mal escrita
  pausaOracaoS: 0.25, // vírgula/;/: só conta como fim de oração com pausa real desta duração
  palavrasOracao: 4,  // e com pelo menos 4 palavras antes na frase
  respiroMs: 250,  // respiro depois da última palavra, antes do "Pode falar"
});
const FIM_FRASE = /[.!?…]["'”’)\]]*$/;
const FIM_ORACAO = /[,;:]["'”’)\]]*$/;
// palavra que não pode ficar pendurada no fim de um trecho ("porque," / "que,")
const PENDURA = new Set(['porque', 'se', 'quando', 'que', 'e', 'ou', 'mas', 'o', 'a', 'os', 'as', 'um', 'uma', 'de', 'do', 'da', 'no', 'na', 'em', 'pra', 'para', 'com']);

// Palavras de uma cena em ordem, com o índice da fala e se fecham frase (ou a fala).
function palavrasDaCena(c) {
  const out = [];
  for (const f of c.falas) {
    f.palavras.forEach((p, k) => {
      const ultima = k === f.palavras.length - 1;
      out.push({ w: p.w, t0: p.t0, t1: p.t1, fala: f.i,
        // fim da fala conta como fim de frase, menos quando o roteiro diz que ali não é ponto seguro (parada: false)
        frase: (FIM_FRASE.test(p.w) || ultima) && !(ultima && !f.parada), oracao: FIM_ORACAO.test(p.w) });
    });
  }
  return out;
}
// maior pausa (s) logo depois da palavra i: pelo tempo das palavras e pelos silêncios medidos no áudio
function pausaDepois(c, ps, i) {
  const fim = ps[i].t1, prox = ps[i + 1]?.t0 ?? fim;
  let gap = Math.max(0, prox - fim);
  for (const [a, b] of c.silencios || []) if (a <= fim + 0.15 && b >= fim - 0.05) gap = Math.max(gap, b - Math.max(a, fim - 0.05));
  return gap;
}
// fim de oração que dá para usar: vírgula/;/: com pausa real, 4+ palavras antes na frase, nada pendurado
function oracaoValida(c, ps, i) {
  if (!ps[i].oracao) return false;
  let n = 1;
  for (let k = i - 1; k >= 0 && !ps[k].frase; k--) n++;
  return n >= MAO.palavrasOracao && pausaDepois(c, ps, i) >= MAO.pausaOracaoS && !PENDURA.has(normalizar(ps[i].w));
}
// início (s) da frase que contém a palavra i
function inicioDaFrase(ps, i) {
  let k = i;
  while (k > 0 && !ps[k - 1].frase) k--;
  return ps[k].t0;
}

// Plano da mão levantada no quadro global "frame". Puro.
// Devolve {quadro, motivo, esperaS, retomarQuadro, repetir, cena, fala}:
//  motivo 'silencio' (já estava entre frases) | 'frase' | 'oracao' (frase longa) | 'comprida' (passou do teto) | 'cena' (fim da cena)
//  retomarQuadro: onde a aula volta depois da conversa (próxima frase não dita, ou o começo da frase se repetir)
// antecipar = segundo clique: para no próximo fim de oração ou de frase, sem esperar mais.
export function planoDaMao(tl, frame, { antecipar = false } = {}) {
  const q = (s, c) => c.inicio + Math.ceil(s * FPS);
  const c = tl.cenas.find((x) => frame >= x.inicio && frame < x.fim);
  const plano = (quadro, motivo, retomarQuadro, repetir = false) => {
    const pos = localizar(tl, Math.max(0, Math.min(tl.total - 1, quadro)));
    return { quadro, motivo, esperaS: Math.max(0, (quadro - frame) / FPS), retomarQuadro: Math.max(0, Math.min(tl.total - 1, retomarQuadro)), repetir, cena: pos.cena, fala: pos.fala };
  };
  if (!c) return plano(frame, 'silencio', frame);
  const t = (frame - c.inicio) / FPS;
  const ps = palavrasDaCena(c);
  const agora = ps.findIndex((p) => p.t1 > t); // palavra soando ou a próxima
  // depois da última palavra da cena: para já e a aula segue da próxima cena
  if (agora < 0) return plano(frame, 'silencio', c.fim);
  // no silêncio entre duas frases (ou antes da 1ª palavra): para ali mesmo, sem começar a próxima
  if (ps[agora].t0 > t && (agora === 0 || ps[agora - 1].frase)) return plano(frame, 'silencio', Math.max(frame, q(ps[agora].t0, c) - Q.antecipa));
  const depois = (i) => (ps[i + 1] ? Math.max(q(ps[i].t1, c), q(ps[i + 1].t0, c) - Q.antecipa) : c.fim);
  const fimFrase = ps.findIndex((p, i) => i >= agora && p.frase);
  const iFim = fimFrase < 0 ? ps.length - 1 : fimFrase;
  const resta = ps[iFim].t1 - t;
  const pararEm = (i, motivo, repetir = false) => plano(q(ps[i].t1, c), motivo, repetir ? Math.max(c.inicio, q(inicioDaFrase(ps, i), c) - Q.antecipa) : depois(i), repetir);
  if (antecipar) {
    for (let i = agora; i < iFim; i++) if (oracaoValida(c, ps, i)) return pararEm(i, 'oracao', true);
    return pararEm(iFim, fimFrase < 0 ? 'cena' : 'frase');
  }
  if (resta <= MAO.alvoS) return pararEm(iFim, fimFrase < 0 ? 'cena' : 'frase');
  // frase longa: último fim de oração dentro dos 8 s; ao voltar, repete a frase do começo
  for (let i = iFim - 1; i >= agora; i--) if (ps[i].t1 - t <= MAO.alvoS && oracaoValida(c, ps, i)) return pararEm(i, 'oracao', true);
  if (resta <= MAO.tetoS) return pararEm(iFim, fimFrase < 0 ? 'cena' : 'frase');
  // passou do teto: maior pausa antes dele; registra como defeito do roteiro
  let melhor = -1, maior = -1;
  for (let i = agora; i < iFim && ps[i].t1 - t <= MAO.tetoS; i++) { const g = pausaDepois(c, ps, i); if (g > maior && !PENDURA.has(normalizar(ps[i].w))) { maior = g; melhor = i; } }
  if (melhor < 0) for (let i = agora; i < iFim && ps[i].t1 - t <= MAO.tetoS; i++) melhor = i;
  return pararEm(Math.max(agora, melhor), 'comprida', true);
}

// Quadro que fica parado na tela durante a conversa. Se um elemento está no meio da entrada, ela não congela assim:
// elemento da frase que acabou termina de entrar; elemento da próxima frase ainda não aparece.
const ENTRANDO = 14;
export const quadroParado = (tl, quadro, retomarQuadro = quadro) => semTinta(tl, foraDaEntrada(tl, quadro, retomarQuadro));
function foraDaEntrada(tl, quadro, retomarQuadro) {
  const c = tl.cenas.find((x) => quadro >= x.inicio && quadro < x.fim);
  if (!c) return quadro;
  const qs = Object.values(c.entradas || {}).filter((q) => Number.isFinite(q) && q > 0).map((q) => q + c.inicio).sort((a, b) => a - b);
  const meio = qs.filter((q) => quadro >= q - 1 && quadro < q + ENTRANDO);
  if (!meio.length) return quadro;
  const proxima = meio.find((q) => q >= retomarQuadro - 6);
  if (proxima != null) return Math.max(c.inicio, proxima - 2);
  const seguinte = qs.find((q) => q > quadro);
  return Math.min(meio[meio.length - 1] + ENTRANDO, seguinte != null ? seguinte - 2 : Infinity, c.fim - 3);
}

// Quadro onde pausar ao levantar a mão (atalho para planoDaMao).
export const quadroDaMao = (tl, frame) => planoDaMao(tl, frame).quadro;

// Quadro em que todos os elementos da cena já entraram (voltar de cena: abre parada, com tudo visível).
export function quadroCompleto(tl, cena) {
  const c = tl.cenas[Math.max(0, Math.min(tl.cenas.length - 1, cena | 0))];
  if (!c) return 0;
  const ultimaEntrada = Math.max(0, ...Object.values(c.entradas || {}).filter(Number.isFinite));
  // Antes da íris da cena seguinte: ela nasce no silêncio depois da última fala desta (composicao.jsx,
  // quadrosDePonte) e cobre a tela com a cena nova ainda vazia. Por isso o teto é o fim da última fala + 2.
  const ultimaFala = Math.max(c.inicio, ...(c.falas || []).map((f) => f.f1 || c.inicio));
  const teto = Math.min(c.fim - 1, c.falas?.length ? ultimaFala + 2 : c.fim - 1);
  return Math.max(c.inicio, Math.min(teto, c.inicio + ultimaEntrada + Q.entrada + 2));
}

// Tags que cruzaram (de, ate], disparadas Q.tagAntes quadros antes.
export function tagsEntre(tl, de, ate) {
  return tl.tags.filter((t) => t.f - Q.tagAntes > de && t.f - Q.tagAntes <= ate);
}

// Palavras que nunca terminam uma página da legenda (artigo, preposição, conjunção, pronome átono):
// "vira o" / "do" sozinhos não ajudam a ler.
const NAO_FECHA = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'pelo', 'pela', 'pra', 'pro', 'para', 'com', 'sem', 'e', 'ou', 'mas', 'que', 'se', 'ao', 'aos', 'as', 'num', 'numa', 'seu', 'sua', 'meu', 'minha',
  'lhe', 'me', 'te', 'nem', 'quando', 'como', 'porque', 'onde', 'tem', 'vai', 'vira', 'ate', 'mais', 'muito', 'ja', 'nao']);
const fechaFrase = (w) => /[.!?:;…]["”)]*$/.test(w);
const fechaOracao = (w) => /[,—–]["”)]*$/.test(w);
const podeFechar = (w) => !NAO_FECHA.has(normalizar(w));

// Páginas da fala para a legenda, no estilo dos vídeos curtos: 2 a 4 palavras por vez (alvo 3), uma linha só.
// Fecha em pontuação, numa pausa ou no alvo; nunca depois de artigo/preposição/conjunção (pode ir a 5 para não
// deixar "do" sozinho no fim); sobra de 1 palavra junta na anterior.
export function paginasDaFala(ws) {
  const max = LEGENDA.maxPalavras, alvo = LEGENDA.alvoPalavras || 3;
  const paginas = [];
  let atual = [];
  for (let i = 0; i < ws.length; i++) {
    atual.push(ws[i]);
    if (i === ws.length - 1) break;
    const n = atual.length, w = ws[i].w;
    const gap = (ws[i + 1].t0 - ws[i].t1) * 1000;
    // fim de frase com 1 palavra só ("muito."): volta para a página anterior em vez de abrir a próxima
    if (fechaFrase(w) && n === 1 && paginas.length && paginas[paginas.length - 1].length <= max) { paginas[paginas.length - 1].push(...atual); atual = []; continue; }
    if ((fechaFrase(w) || (fechaOracao(w) && podeFechar(w))) && n >= 2) { paginas.push(atual); atual = []; continue; }
    if (n >= alvo && podeFechar(w) && (gap > LEGENDA.quebraSilencioMs || n >= max)) { paginas.push(atual); atual = []; continue; }
    if (n >= max + 1) {
      let k = n - 1;
      while (k >= 1 && !podeFechar(atual[k].w)) k--;
      if (k < 1) k = n - 1;
      paginas.push(atual.slice(0, k + 1));
      atual = atual.slice(k + 1);
    }
  }
  if (atual.length) {
    if (atual.length === 1 && paginas.length && paginas[paginas.length - 1].length < max + 2) paginas[paginas.length - 1].push(...atual);
    else paginas.push(atual);
  }
  return paginas;
}

export function paginaLegenda(cena, frameRel) {
  if (!cena) return [];
  const t = frameRel / FPS;
  const fala = [...cena.falas].reverse().find((f) => t >= f.t0 - 0.05) || null;
  if (!fala || t > fala.t1 + 0.6) return [];
  const paginas = paginasDaFala(fala.palavras);
  const pag = [...paginas].reverse().find((pg) => t >= pg[0].t0 - 0.05) || paginas[0] || [];
  return pag.map((p) => ({ w: p.w, ativa: t >= p.t0 && t < p.t1 + 0.05, dita: t >= p.t0, chave: fala.conceitos.some((c) => c && normalizar(p.w).startsWith(c)) }));
}

// Quadro em que a tela está coberta de tinta (troca de bloco): a volta depois da mão não pode congelar ali enquanto ela fala.
export function sobTinta(tl, q, duraDepois = 11) {
  const i = tl.cenas.findIndex((c) => q >= c.inicio && q < c.fim), c = tl.cenas[i], ant = tl.cenas[i - 1];
  return !!(c && ant && c.def?.transicao === 'tinta' && ant.tipo !== 'pergunta' && q - c.inicio < duraDepois);
}

// Quadro para congelar perto de uma pincelada: antes dela (fim da cena anterior) ou logo depois que ela sai.
export function semTinta(tl, q) {
  if (sobTinta(tl, q)) return tl.cenas.find((c) => q >= c.inicio && q < c.fim).inicio + 11;
  const prox = tl.cenas.find((c) => c.inicio > q);
  return prox && sobTinta(tl, prox.inicio) && q > prox.inicio - 10 ? prox.inicio - 10 : q;
}
