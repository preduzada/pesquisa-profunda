// Testes de unidade do palco (sem janela): node --test ui-src/palco/teste/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  limparTexto, normalizar, acharGatilho, resolverEntradas, montarLinhaDoTempo, prepararSemAudio,
  localizar, sobTinta, semTinta, quadroParado, frameDaPosicao, quadroDaMao, tagsEntre, paginaLegenda, tagsDoTexto,
} from '../sincronia.js';
import { elementosDaCena, TIPOS } from '../elementos.js';
import { FPS, Q } from '../tokens.js';

// AULA=<caminho> confere outra aula com as mesmas regras
const aula = JSON.parse(readFileSync(process.env.AULA || fileURLToPath(new URL('../../../aulas/exemplo-cache.json', import.meta.url)), 'utf8').replace(/,?\s*\{\{nome\}\}/g, '')); // {{nome}} vira o nome da pessoa ao tocar
const TAGS_TTS = ['laugh', 'chuckle', 'sigh', 'breath', 'short pause', 'long pause'];
const TAGS_PALCO = /^(confete|fita|impacto|feliz|surpresa|pensando|timida|preocupada|brava_fofa|sacada|neutra|animada|rindo|triste|chorosa|desconfiada|brincalhona|convencida|encantada|confusa|emburrada|nervosa|envergonhada|aponta|mao|explica|olha:aluno|olha:palco|estrelinhas|gota|glitch|sai|volta|comemora|aceno|da_a_palavra|chamada|gesto:(comemora|aceno|pensando|surpresa|aponta|da_a_palavra|giro)|mostra:[a-z0-9_.-]+)$/;

test('limparTexto tira {tags} e <tags>', () => {
  assert.equal(limparTexto('Oi! <chuckle> Bora {feliz} lá {mostra:x}.'), 'Oi! Bora lá .');
  assert.equal(normalizar('Cópia,'), 'copia');
});

test('tagsDoTexto conta a posição em palavras', () => {
  assert.deepEqual(tagsDoTexto('{feliz} Oi gente {mostra:a} cache'), [{ tag: 'feliz', palavra: 0 }, { tag: 'mostra:a', palavra: 2 }]);
});

test('acharGatilho acha frase e cai para a palavra mais longa', () => {
  const ps = [{ w: 'a', t0: 0, t1: 0.2 }, { w: 'memória', t0: 0.3, t1: 0.8 }, { w: 'RAM.', t0: 0.9, t1: 1.2 }, { w: 'cache', t0: 1.5, t1: 1.9 }];
  assert.equal(acharGatilho(ps, 'Memória RAM'), 0.3);
  assert.equal(acharGatilho(ps, 'a tal memória'), 0.3);
  assert.equal(acharGatilho(ps, 'Cache', 1.0), 1.5);
  assert.equal(acharGatilho(ps, 'inexistente'), null);
});

test('resolverEntradas: {mostra} > gatilho > uniforme, 3 quadros antes', () => {
  const falas = [{ t0: 0, t1: 4, palavras: [
    { w: 'um', t0: 0, t1: 0.5 }, { w: 'dois', t0: 1, t1: 1.5 }, { w: 'tres', t0: 2, t1: 2.5 }, { w: 'quatro', t0: 3, t1: 3.5 }],
  tags: [{ t: 0.95, tag: 'mostra:b' }] }];
  const els = [{ id: 'a', gatilho: 'quatro' }, { id: 'b', gatilho: null }, { id: 'c', gatilho: null }, { id: 'fixo', fixo: true }];
  const e = resolverEntradas(els, falas, 200);
  assert.equal(e.a, 3 * FPS - Q.antecipa);
  assert.equal(e.b, 1 * FPS - Q.antecipa); // palavra seguinte à tag
  assert.equal(e.fixo, 0);
  assert.ok(e.c > e.b, 'c sem gatilho entra depois de b');
});

test('todos os tipos têm lista de elementos', () => {
  assert.equal(TIPOS.length, 14);
  for (const t of TIPOS) assert.ok(Array.isArray(elementosDaCena(t, {})), t);
});

test('aula de exemplo: formato, tipos, tags e limites', () => {
  assert.equal(aula.formato, 'sophia-aula/1');
  assert.ok(aula.id && aula.titulo && aula.objetivo);
  const ids = new Set();
  for (const c of aula.cenas) {
    assert.ok(!ids.has(c.id), `id repetido ${c.id}`); ids.add(c.id);
    assert.ok(TIPOS.includes(c.tipo), `tipo ${c.tipo}`);
    const elIds = new Set(elementosDaCena(c.tipo, c.props).map((e) => e.id));
    for (const f of c.falas) {
      const tts = [...f.texto.matchAll(/<([^>]+)>/g)].map((m) => m[1]);
      assert.ok(tts.length <= 2, `máx. 2 tags TTS em ${c.id}`);
      for (const t of tts) assert.ok(TAGS_TTS.includes(t), `tag TTS ${t}`);
      for (const m of f.texto.matchAll(/\{([^}]+)\}/g)) {
        assert.match(m[1], TAGS_PALCO, `tag ${m[1]} em ${c.id}`);
        if (m[1].startsWith('mostra:')) assert.ok(elIds.has(m[1].slice(7)), `{${m[1]}} sem elemento em ${c.id}`);
      }
      for (const fr of limparTexto(f.texto).split(/(?<=[.!?])\s+/)) {
        const caps = (fr.match(/\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}\b/g) || []).filter((w) => !['RAM', 'SSD', 'PC'].includes(w));
        assert.ok(caps.length <= 1, `mais de 1 MAIÚSCULA: ${fr}`);
      }
    }
    if (c.tipo === 'pergunta') assert.ok(c.props.certa >= 0 && c.props.certa < c.props.opcoes.length);
  }
  const perguntas = aula.cenas.filter((c) => c.tipo === 'pergunta').length;
  assert.ok(perguntas >= 1 && perguntas <= 3, 'de 1 a 3 perguntas');
});

test('linha do tempo da aula de exemplo (sem áudio)', () => {
  const tl = montarLinhaDoTempo(prepararSemAudio(aula, 'file:///x/aulas/cache-1/'));
  assert.equal(tl.cenas.length, aula.cenas.length);
  const s = tl.total / FPS;
  assert.ok(s > 100 && s < 360, `duração estimada ${s.toFixed(0)} s`);
  // cenas contíguas e entradas dentro da cena
  tl.cenas.forEach((c, i) => {
    assert.equal(c.inicio, i ? tl.cenas[i - 1].fim : 0);
    for (const [id, q] of Object.entries(c.entradas)) assert.ok(q >= 0 && q < c.dur, `${c.id}.${id}=${q}`);
  });
  // a ordem de {mostra} no diagrama é respeitada
  const d = tl.cenas.find((c) => c.id === 'c4')?.entradas;
  if (d) assert.ok(d.cpu < d.s1 && d.s1 < d.cache && d.cache < d.s2 && d.s2 < d.ram && d.ram < d.s3 && d.s3 < d.ssd);
  // posição e volta
  const f = frameDaPosicao(tl, 3, 1);
  assert.deepEqual(localizar(tl, f), { cena: 3, fala: 1 });
  // mão: pausa numa parada ou no máximo 6 s à frente
  const m = quadroDaMao(tl, f + 5);
  assert.ok(m >= f + 5 && m <= f + 5 + 6 * FPS);
  // tags do avatar disparam antes do quadro
  const t = tl.tags[0];
  if (t) assert.ok(tagsEntre(tl, t.f - Q.tagAntes - 1, t.f - Q.tagAntes).some((x) => x.tag === t.tag));
  // legenda: página curta com a palavra ativa
  const c = tl.cenas[0], w = c.falas[0].palavras[2];
  const pg = paginaLegenda(c, Math.ceil((w.t0 + 0.01) * FPS));
  assert.ok(pg.length > 0 && pg.length <= 17);
  assert.ok(pg.some((p) => p.ativa));
});

test('preparada do main (formato da Interface 3) é aceita', () => {
  const prep = {
    aula: { cenas: [{ id: 'a', tipo: 'lista', props: { itens: [{ id: 'i1', texto: 'um' }, { id: 'i2', texto: 'dois' }] }, falas: [{ texto: '{mostra:i1} um e {mostra:i2} dois' }] }] },
    base: 'file:///C:/x/', cenas: [{ id: 'a', audio: 'file:///C:/x/audio/a.wav', duracao: 2.5,
      falas: [{ i: 0, t0: 0.1, t1: 2, palavras: [{ w: 'um', t0: 0.1, t1: 0.4 }, { w: 'e', t0: 0.5, t1: 0.6 }, { w: 'dois', t0: 1.2, t1: 1.6 }], tags: [{ t: 0.1, tag: 'mostra:i1' }, { t: 1.1, tag: 'mostra:i2' }] }] }],
  };
  const tl = montarLinhaDoTempo(prep);
  assert.equal(tl.total, Math.ceil(2.5 * FPS));
  assert.equal(tl.cenas[0].audio, 'file:///C:/x/audio/a.wav');
  assert.equal(tl.cenas[0].entradas.i2, Math.round(1.2 * FPS) - Q.antecipa);
});

test('sobTinta: só o começo de cena com pincelada, nunca depois de pergunta', () => {
  const cena = (tipo, inicio, transicao) => ({ tipo, inicio, fim: inicio + 100, def: { transicao } });
  const tl = { cenas: [cena('titulo', 0, 'tinta'), cena('dados', 100, 'tinta'), cena('pergunta', 200), cena('titulo', 300, 'tinta')] };
  assert.deepEqual([0, 99, 100, 110, 111, 205, 300].map((q) => sobTinta(tl, q)), [false, false, true, true, false, false, false]);
  assert.deepEqual([80, 95, 100, 105, 120, 299].map((q) => semTinta(tl, q)), [80, 90, 111, 111, 120, 299]);
  for (let q = 0; q < 400; q++) assert.ok(!sobTinta(tl, quadroParado(tl, q)), String(q));
});
