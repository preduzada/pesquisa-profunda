// Testes de unidade da lógica pura: node --test ui-src/avatar/testes/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  curvas, rms, suavizarNivel, nivelDeRms, nivelParaBoca, centroide, proximoPiscar,
  interpretarTag, Agendador, normalizarManifesto, resolverPeca, APELIDOS, encaixe, hopPx, TEMPOS, EXPRESSOES_PADRAO,
  encaixeBusto, caixaDaCabeca, BUSTO, alcanceDe, caixaNaTela, calcularSaida, pontaDoDedo, curvaJanela, SAIDA,
  GESTOS_CLIPE, encaixeClipe, alcanceDoClipe, descerParaCaber, acharClipe,
} from '../logica.js';
import { medirTudo } from '../medir-alcance.mjs';
import { readFileSync } from 'node:fs';

test('curvas vão de 0 a 1', () => {
  for (const f of Object.values(curvas)) {
    assert.equal(f(0), 0);
    assert.ok(Math.abs(f(1) - 1) < 1e-9);
  }
  assert.ok(curvas.saiSuave(0.5) > 0.5, 'saiSuave começa rápido');
  assert.ok(curvas.entraSuave(0.5) < 0.5, 'entraSuave começa lento');
});

test('rms de seno de amplitude 1 ~ 0,707', () => {
  const a = new Float32Array(1024);
  for (let i = 0; i < a.length; i++) a[i] = Math.sin((i / 1024) * Math.PI * 2 * 8);
  assert.ok(Math.abs(rms(a) - Math.SQRT1_2) < 0.01);
  assert.equal(rms(new Float32Array(0)), 0);
});

test('boca abre rápido e fecha devagar', () => {
  const sobe = suavizarNivel(0, 1);
  const desce = 1 - suavizarNivel(1, 0);
  assert.ok(Math.abs(sobe - 0.4) < 1e-6);
  assert.ok(Math.abs(desce - 0.15) < 1e-6);
  assert.ok(sobe > desce);
  // a 30 fps anda mais por quadro que a 60 fps
  assert.ok(suavizarNivel(0, 1, 33.3) > suavizarNivel(0, 1, 16.67));
});

test('limiares da boca', () => {
  assert.equal(nivelParaBoca(0), 'fechada');
  assert.equal(nivelParaBoca(0.2), 'meia');
  assert.equal(nivelParaBoca(0.6), 'aberta');
  assert.equal(nivelParaBoca(0.6, 500), 'o');
  assert.equal(nivelParaBoca(0.6, 2000), 'aberta');
  assert.equal(nivelDeRms(1), 1);
  assert.ok(Math.abs(nivelDeRms(0.05) - 0.4) < 1e-9);
});

test('centróide acha a faixa de energia', () => {
  const b = new Uint8Array(512);
  b[10] = 255; // 10 * (48000/2/512) = 468,75 Hz
  assert.ok(Math.abs(centroide(b, 48000) - 468.75) < 1);
});

test('piscar entre 2 e 6 s, dupla em 5%', () => {
  assert.deepEqual(proximoPiscar(() => 0), { espera: 2000, dupla: true });
  const r = proximoPiscar(() => 0.999);
  assert.ok(r.espera < 6000 && r.espera > 5990 && !r.dupla);
  let duplas = 0;
  for (let i = 0; i < 20000; i++) if (proximoPiscar().dupla) duplas++;
  assert.ok(duplas > 700 && duplas < 1300, 'perto de 5%: ' + duplas);
});

test('tags do roteiro viram ações', () => {
  const ex = EXPRESSOES_PADRAO;
  assert.deepEqual(interpretarTag('feliz', ex), { tipo: 'expressao', valor: 'feliz' });
  assert.deepEqual(interpretarTag('{surpresa}', ex), { tipo: 'expressao', valor: 'surpresa' });
  assert.deepEqual(interpretarTag('aponta', ex), { tipo: 'pose', valor: 'apontando' });
  assert.deepEqual(interpretarTag('mao', ex), { tipo: 'pose', valor: 'mao' });
  assert.deepEqual(interpretarTag('explica', ex), { tipo: 'pose', valor: 'explicando' });
  assert.deepEqual(interpretarTag('olha:palco', ex), { tipo: 'olhar', valor: 'palco' });
  assert.deepEqual(interpretarTag('glitch', ex), { tipo: 'efeito', valor: 'glitch' });
  assert.equal(interpretarTag('mostra:cpu', ex), null);
  assert.equal(interpretarTag('olha:teto', ex), null);
  assert.equal(interpretarTag('toString', ex), null);
  assert.equal(interpretarTag(null, ex), null);
});

test('agendador dispara ~100 ms antes e descarta tag velha', () => {
  const ag = new Agendador();
  ag.agendar([{ t: 1, tag: 'a' }, { t: 0.5, tag: 'b' }, { t: NaN, tag: 'x' }, { t: 3, tag: 'c' }], 10);
  assert.equal(ag.pendentes, 3);
  assert.deepEqual(ag.vencidas(10.3), []);
  assert.deepEqual(ag.vencidas(10.41), ['b']);
  assert.deepEqual(ag.vencidas(10.9), ['a']);
  // pulou para muito depois: 'c' venceu há mais de 0,75 s e some sem disparar
  assert.deepEqual(ag.vencidas(14), []);
  assert.equal(ag.pendentes, 0);
  ag.agendar([{ t: 0, tag: 'd' }], 0);
  ag.cancelar();
  assert.deepEqual(ag.vencidas(1), []);
});

test('manifesto vazio vira avatar desenhado completo', () => {
  const m = normalizarManifesto(null, 'file:///x/');
  assert.deepEqual(m.canvas, { w: 1360, h: 2048 });
  assert.deepEqual(m.pivo, { x: 680, y: 2048 });
  assert.deepEqual(Object.keys(m.variantes), ['padrao']);
  assert.equal(m.rosto.bocas.o.url, null);
  assert.equal(Object.keys(m.expressoes).length, 8);
});

test('manifesto resolve caminhos e completa expressões', () => {
  const m = normalizarManifesto({
    canvas: { w: 1000, h: 1500 },
    variantes: { 'bib-0': { look: 'bibliotecaria', poses: { explicando: { arquivo: 'corpo/a b.png', x: 0, y: 0 } } } },
    rosto: { bocas: { aberta: { arquivo: 'rosto/boca.png', x: 500, y: 300 } } },
    expressoes: { feliz: { olhos: 'feliz' }, nova: { boca_pausa: 'torta', extras: ['gota'] } },
  }, 'file:///C:/sprites/manifest.json');
  assert.equal(m.pivo.x, 500);
  assert.equal(m.variantes['bib-0'].poses.explicando.url, 'file:///C:/sprites/corpo/a%20b.png');
  assert.equal(m.variantes['bib-0'].poses.mao.url, null);
  assert.deepEqual([m.rosto.bocas.aberta.x, m.rosto.bocas.aberta.y], [500, 300]);
  assert.equal(m.expressoes.feliz.boca_pausa, 'sorriso');
  assert.equal(m.expressoes.nova.olhos, 'aberto');
  assert.deepEqual(m.expressoes.nova.extras, ['gota']);
});

test('peça faltando: apelido se o grupo tem real, desenho se não tem nada', () => {
  assert.deepEqual(resolverPeca('o', new Set(), APELIDOS.bocas), { nome: 'o', desenhar: true });
  assert.deepEqual(resolverPeca('o', new Set(['aberta', 'fechada']), APELIDOS.bocas), { nome: 'aberta', desenhar: false });
  assert.deepEqual(resolverPeca('feliz', new Set(['aberto']), APELIDOS.olhos), { nome: 'aberto', desenhar: false });
  assert.deepEqual(resolverPeca('mao', new Set(['apontando']), APELIDOS.poses), { nome: 'apontando', desenhar: false });
  assert.deepEqual(resolverPeca('aberto', new Set(['aberto']), APELIDOS.olhos), { nome: 'aberto', desenhar: false });
});

test('encaixe cabe na caixa com folga para o hop', () => {
  const e = encaixe({ w: 1360, h: 2048 }, 200, 330);
  assert.ok(e.escala * 2048 <= 330 * 0.94 + 1e-9);
  assert.ok(e.escala * 1360 <= 200 + 1e-9);
  assert.deepEqual([e.x, e.y], [100, 330]);
  assert.equal(hopPx(1000), TEMPOS.hopPx);
  assert.ok(hopPx(200) < TEMPOS.hopPx);
});

test('nomes do protótipo não viram variante, expressão nem peça', () => {
  const m = normalizarManifesto(null);
  assert.equal(m.variantes.toString, undefined);
  assert.equal(m.expressoes.constructor, undefined);
  assert.equal(m.rosto.bocas.__proto__, undefined);
  assert.equal(interpretarTag('constructor', m.expressoes), null);
});

test('cabeca opcional vira âncora', () => {
  assert.equal(normalizarManifesto(null).cabeca, null);
  const m = normalizarManifesto({ cabeca: { x: 380, y: 0, w: 600, h: 600 } });
  assert.deepEqual(m.cabeca, { cx: 680, cy: 300, r: 216 });
});

test('rosto.base e rosto.oculos viram camadas fixas com caminho resolvido', () => {
  const vazio = normalizarManifesto(null);
  assert.deepEqual(vazio.fixas, { base: null, oculos: null });
  const m = normalizarManifesto({
    rosto: {
      base: { arquivo: 'rosto/base.png', x: 560, y: 160 },
      oculos: { arquivo: 'rosto/oculos.png', x: '510', y: 170 },
    },
  }, 'file:///C:/sprites/manifest.json');
  assert.deepEqual(m.fixas.base, { arquivo: 'rosto/base.png', url: 'file:///C:/sprites/rosto/base.png', x: 560, y: 160 });
  assert.deepEqual(m.fixas.oculos, { arquivo: 'rosto/oculos.png', url: 'file:///C:/sprites/rosto/oculos.png', x: 510, y: 170 });
  // não entram nos grupos que trocam com a expressão
  for (const g of Object.values(m.rosto)) {
    assert.equal(g.base, undefined);
    assert.equal(g.oculos, undefined);
  }
  // sem arquivo = sem camada
  const s = normalizarManifesto({ rosto: { base: { x: 1, y: 2 }, oculos: 'x' } });
  assert.deepEqual(s.fixas, { base: null, oculos: null });
});

test('caixa crua da cabeça fica guardada para o busto', () => {
  assert.equal(normalizarManifesto(null).caixaCabeca, null);
  const m = normalizarManifesto({ cabeca: { x: 380, y: 0, w: 600, h: 600 } });
  assert.deepEqual(m.caixaCabeca, { x: 380, y: 0, w: 600, h: 600 });
  // sem cabeca: estimada pela âncora padrão, dentro do canvas
  const c = caixaDaCabeca(normalizarManifesto(null));
  assert.ok(c.w > 0 && c.y >= 0 && c.y + c.h < 2048 / 2);
});

const MAN = normalizarManifesto({ canvas: { w: 1360, h: 2048 }, pivo: { x: 680, y: 2048 }, cabeca: { x: 510, y: 20, w: 340, h: 400 } });
const TABELA = JSON.parse(readFileSync(new URL('../alcance.json', import.meta.url), 'utf8'));
const POSES = ['explicando', 'apontando', 'mao'];
const uniao = (id) => {
  const a = POSES.map((p) => alcanceDe(TABELA, id, p));
  return { x0: Math.min(...a.map((z) => z.x0)), x1: Math.max(...a.map((z) => z.x1)), y0: Math.min(...a.map((z) => z.y0)), ponta: alcanceDe(TABELA, id, 'apontando').ponta };
};
// [canvas, moldura]: compacta 460x330, palco 980x640, palco grande, compacta com ajustes abertos
const TELAS = [
  [460, 234, { x: 318, y: 8, w: 134, h: 218 }],
  [980, 544, { x: 694, y: 12, w: 274, h: 520 }],
  [1600, 900, { x: 1208, y: 12, w: 380, h: 876 }],
  [460, 120, { x: 318, y: 8, w: 134, h: 104 }],
];
const encaixes = function* () {
  for (const id of Object.keys(TABELA)) for (const [w, h, moldura] of TELAS) {
    yield { id, w, h, moldura, lim: uniao(id), enc: encaixeBusto(MAN, w, h, { moldura, alcances: POSES.map((p) => alcanceDe(TABELA, id, p)) }) };
  }
};
const dentro = (c, w, onde) => {
  assert.ok(c.y0 >= 0, `${onde}: cabeça cortada em cima (${c.y0.toFixed(1)})`);
  assert.ok(c.x0 >= 0 && c.x1 <= w, `${onde}: mão cortada do lado (${c.x0.toFixed(1)} a ${c.x1.toFixed(1)} de ${w})`);
};

test('busto: nenhuma roupa, pose ou tela corta mão, cabeça ou acessório', () => {
  for (const { id, w, moldura, lim, enc } of encaixes()) {
    dentro(caixaNaTela(enc, lim), w, `${id} ${w}`);
    assert.ok(Math.abs(enc.base - (moldura.y + moldura.h)) < 1e-9, 'o corpo assenta na borda de baixo da moldura');
    assert.ok((340 * enc.escala) / moldura.w <= BUSTO.cabecaMax + 1e-9);
    assert.ok(Math.abs(enc.centro - (moldura.x + moldura.w / 2)) < moldura.w * 0.15, `${id}: fora do centro da moldura`);
  }
});

test('busto sem moldura usa o elemento inteiro e cabe', () => {
  for (const [w, h] of [[200, 330], [300, 450], [460, 330], [160, 600], [800, 200]]) {
    const enc = encaixeBusto(MAN, w, h);
    dentro(caixaNaTela(enc, { x0: 55, x1: 1150, y0: 10 }), w, `${w}x${h}`);
  }
});

test('sair da caixinha: anda para o palco, cabe na tela e não tampa a aula', () => {
  for (const { id, w, h, moldura, lim, enc } of encaixes()) {
    for (const alvo of ['palco', 'aluno', { x: 60, y: 60 }, { x: w * 0.5, y: h * 0.5 }, { x: w + 500, y: -200 }]) {
      const s = calcularSaida(enc, lim, alvo, w, moldura.w);
      const onde = `${id} ${w} ${JSON.stringify(alvo)}`;
      dentro(caixaNaTela(enc, lim, s), w, onde);
      assert.ok(Math.abs(s.giro) <= SAIDA.giroMax + 1e-9 && s.zoom >= 1 && s.zoom <= SAIDA.zoomAluno, onde);
      // a trava do meio vale até onde a própria moldura permite
      if (w >= SAIDA.larguraMin) assert.ok(enc.centro + s.dx >= w * SAIDA.meio - 1, onde + ': passou do meio');
    }
    assert.ok(calcularSaida(enc, lim, 'palco', w, moldura.w).dx < 0 || w < SAIDA.larguraMin, 'palco fica à esquerda');
  }
});

test('apontar para um alvo ao alcance deixa o dedo ao lado dele', () => {
  const [w, h, moldura] = TELAS[1];
  const enc = encaixeBusto(MAN, w, h, { moldura });
  const lim = uniao('nerd-0');
  const livre = pontaDoDedo(enc, lim);
  const alvo = { x: livre.x - 60, y: livre.y + 5 };
  const p = pontaDoDedo(enc, lim, calcularSaida(enc, lim, alvo, w, moldura.w));
  assert.ok(Math.abs(p.x - alvo.x - SAIDA.folgaAlvo) < 2, `x ${p.x} alvo ${alvo.x}`);
  assert.ok(Math.abs(p.y - alvo.y) < 6, `y ${p.y} alvo ${alvo.y}`);
});

test('curva da janela é a cubic-bezier(0,0,0,1) e os tempos ficam em 167–250 ms', () => {
  assert.equal(curvaJanela(0), 0);
  assert.equal(curvaJanela(1), 1);
  assert.ok(Math.abs(curvaJanela(0.125) - 0.5) < 1e-9);
  for (const t of [SAIDA.ida, SAIDA.volta]) assert.ok(t >= 167 && t <= 250);
});

test('tags {sai}, {volta} e {comemora}', () => {
  assert.deepEqual(interpretarTag('{sai}', {}), { tipo: 'gesto', valor: 'sair' });
  assert.deepEqual(interpretarTag('volta', {}), { tipo: 'gesto', valor: 'voltar' });
  assert.deepEqual(interpretarTag('comemora', {}), { tipo: 'gesto', valor: 'comemorar' });
});

test('alcance.json bate com os PNG do corpo (senão: node ui-src/avatar/medir-alcance.mjs)', () => {
  const medido = medirTudo();
  assert.deepEqual(Object.keys(TABELA).sort(), Object.keys(medido).sort());
  for (const [id, poses] of Object.entries(medido)) for (const [pose, m] of Object.entries(poses)) {
    const t = TABELA[id][pose];
    for (const k of ['x0', 'x1', 'y0']) assert.ok(Math.abs(t[k] - m[k]) <= 3, `${id}/${pose} ${k}: tabela ${t[k]}, imagem ${m[k]}`);
  }
});

// ---------- enquadramento: sem céu vazio ----------
test('busto: cabeça perto do topo da moldura; se a escala trava pela largura, o corte desce (até fundoMax)', () => {
  for (const { id, moldura, enc } of encaixes()) {
    const topoTela = enc.base + (enc.topo - enc.fundo) * enc.escala;
    const vazio = topoTela - moldura.y;
    assert.ok(enc.fundo >= BUSTO.fundo - 1e-9 && enc.fundo <= BUSTO.fundoMax + 1e-9, `${id}: corte em ${enc.fundo}`);
    // ou a cabeça encosta na folga de cima, ou o corte já está no máximo
    if (enc.fundo < BUSTO.fundoMax - 1e-6) assert.ok(vazio <= moldura.h * 0.06 + 1, `${id} ${moldura.w}x${moldura.h}: ${vazio.toFixed(1)} px de céu vazio`);
  }
});

// ---------- clipes ----------
const CLIPES = JSON.parse(readFileSync(new URL('../../../sophia/clipes/clipes.json', import.meta.url), 'utf8'));

test('clipe casa com o sprite parado: mesma altura, mesmo pé, mesmo centro', () => {
  const c = { w: 436, h: 822, corpo_inicial: [104, 67, 342, 812] };
  const caixa = [359, 15, 987, 2029];
  const m = encaixeClipe(c, caixa);
  const para = (x, y) => [m.x + x * m.k, m.y + y * m.k];
  const [x0, y0] = para(104, 67), [x1, y1] = para(342, 812);
  assert.ok(Math.abs(y1 - 2029) < 1e-9, 'pé no mesmo lugar');
  assert.ok(Math.abs(y0 - 15) < 1e-9, 'topo do boné no mesmo lugar');
  assert.ok(Math.abs((x0 + x1) / 2 - (359 + 987) / 2) < 1e-9, 'mesmo centro');
});

test('clipes.json: cada clipe aponta para um gesto, roupa e pose que existem, e a escala bate com a largura', () => {
  const man = JSON.parse(readFileSync(new URL('../../../sophia/sprites/manifest.json', import.meta.url), 'utf8'));
  for (const [nome, c] of Object.entries(CLIPES)) {
    assert.ok(GESTOS_CLIPE.includes(c.gesto), `${nome}: gesto ${c.gesto}`);
    assert.ok(man.variantes[c.variante], `${nome}: variante ${c.variante}`);
    assert.equal(nome, `${c.variante}-${c.gesto}`);
    assert.ok(acharClipe(CLIPES, c.variante, c.gesto), `${nome}: incompleto`);
    const pose = c.pose_inicial || 'explicando';
    const caixa = TABELA[c.variante]?.[pose]?.caixa;
    assert.ok(caixa, `${nome}: alcance.json sem caixa de ${pose}`);
    const m = encaixeClipe(c, caixa);
    const [cx0, , cx1] = c.corpo_inicial;
    // a largura do corpo no 1º quadro, escalada pela altura, fica perto da largura do sprite (mesma pose)
    const razao = ((cx1 - cx0) * m.k) / (caixa[2] - caixa[0]);
    assert.ok(razao > 0.85 && razao < 1.15, `${nome}: largura ${razao.toFixed(2)}x a do sprite (pose inicial errada?)`);
    const a = alcanceDoClipe(c, m, alcanceDe(TABELA, c.variante, pose));
    assert.ok(a.y0 <= TABELA[c.variante][pose].y0 && a.x1 >= m.x + c.w * m.k - 1e-9);
  }
});

test('clipe: achar por roupa e gesto; peça incompleta não conta', () => {
  const t = { 'nerd-1-comemora': { arquivo: 'a.webm', w: 10, h: 20, corpo_inicial: [1, 2, 3, 4] }, 'nerd-1-aceno': { arquivo: 'b.webm', w: 10, h: 20 } };
  assert.ok(acharClipe(t, 'nerd-1', 'comemora'));
  assert.equal(acharClipe(t, 'nerd-1', 'aceno'), null);
  assert.equal(acharClipe(t, 'bib-0', 'comemora'), null);
  assert.equal(acharClipe(null, 'nerd-1', 'comemora'), null);
});

test('clipe: desce só o que falta para o pulo caber', () => {
  assert.equal(descerParaCaber({ y0: 30 }), 0);
  assert.equal(descerParaCaber({ y0: -20 }), 20 + BUSTO.borda);
});

test('tags de gesto com clipe: {gesto:aceno}, {aceno}, {da_a_palavra}; desconhecido não vale', () => {
  assert.deepEqual(interpretarTag('{gesto:aceno}', {}), { tipo: 'gesto_clipe', valor: 'aceno' });
  assert.deepEqual(interpretarTag('aceno', {}), { tipo: 'gesto_clipe', valor: 'aceno' });
  assert.deepEqual(interpretarTag('da_a_palavra', {}), { tipo: 'gesto_clipe', valor: 'da_a_palavra' });
  assert.deepEqual(interpretarTag('gesto:surpresa', {}), { tipo: 'gesto_clipe', valor: 'surpresa' });
  assert.equal(interpretarTag('gesto:danca', {}), null);
  // {surpresa} sozinho continua sendo expressão
  assert.deepEqual(interpretarTag('surpresa', { surpresa: {} }), { tipo: 'expressao', valor: 'surpresa' });
});
