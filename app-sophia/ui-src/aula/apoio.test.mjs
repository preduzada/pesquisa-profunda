// Testes de comandos, guarda-roupa e linha do tempo: node --test ui-src/aula/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerComando } from './comandos.js';
import { escolherVariante, decidirTroca, proximaTroca, lerData } from './guarda-roupa.js';
import { localizar, inicios, criarDetector, segundoDe } from './linha.js';

test('comandos curtos reconhecidos', () => {
  const casos = {
    'Pausa': 'pausa', 'pera aí': 'pausa', 'Espera um pouco': 'pausa',
    'volta': 'continua', 'pode continuar': 'continua', 'ok, pode seguir': 'continua',
    'volta um pouco': 'voltar_trecho', 'Volta lá atrás': 'voltar_trecho',
    'repete': 'repete', 'repete essa parte': 'repete', 'fala de novo': 'repete',
    'guarda pra depois': 'guardar', 'Deixa para depois': 'guardar', 'guarda a aula': 'guardar',
  };
  for (const [t, c] of Object.entries(casos)) assert.equal(lerComando(t), c, t);
});

test('frases normais não viram comando', () => {
  for (const t of ['por que ela volta pro começo?', 'não entendi a parte do forno', 'a pausa do processador é igual?', '', 'repete o que é RAM e depois me explica o disco'])
    assert.equal(lerComando(t), null, t);
});

test('guarda-roupa: nunca repete as últimas 3', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  for (let i = 0; i < 200; i++) {
    const v = escolherVariante(ids, ['a', 'b', 'c']);
    assert.ok(['d', 'e'].includes(v));
  }
  // poucas roupas: só evita a última
  assert.equal(escolherVariante(['a', 'b'], ['a', 'b'], () => 0), 'a');
});

test('guarda-roupa: troca ao abrir, espera 45–90 min, nunca fora de OCIOSO', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const agora = 1_000_000;
  assert.equal(decidirTroca({ ids, salvo: {}, agora, abrindo: true, ocioso: false }), null);
  const p = decidirTroca({ ids, salvo: { variante: 'a', ultimas: ['c', 'b', 'a'] }, agora, abrindo: true, ocioso: true, rng: () => 0 });
  assert.equal(p.variante, 'd');
  assert.deepEqual(p.ultimas, ['b', 'a', 'd']);
  assert.equal(typeof p.proxima_troca, 'string', 'proxima_troca vai como ISO');
  const prox = Date.parse(p.proxima_troca);
  assert.ok(prox >= agora + 45 * 60_000 && prox <= agora + 90 * 60_000);
  assert.equal(decidirTroca({ ids, salvo: p, agora: agora + 10 * 60_000, abrindo: false, ocioso: true }), null);
  assert.ok(decidirTroca({ ids, salvo: p, agora: prox + 1, abrindo: false, ocioso: true }));
  // estado antigo em ms ainda vale
  assert.equal(decidirTroca({ ids, salvo: { ...p, proxima_troca: prox }, agora: agora + 10 * 60_000, abrindo: false, ocioso: true }), null);
  assert.equal(lerData('lixo'), 0);
  assert.ok(proximaTroca(0, () => 1) === 90 * 60_000);
});

const prep = {
  cenas: [
    { id: 'c1', duracao: 4, falas: [{ i: 0, t0: 0.2, t1: 1.8 }, { i: 1, t0: 2.0, t1: 3.9 }] },
    { id: 'c2', duracao: 3, falas: [{ i: 0, t0: 0.1, t1: 2.8 }] },
  ],
};

test('linha: localiza cena e fala', () => {
  assert.deepEqual(inicios(prep, 30), [0, 4, 7]);
  assert.equal(localizar(prep, 0.5).fala, 0);
  assert.equal(localizar(prep, 2.5).fala, 1);
  const p = localizar(prep, 5);
  assert.equal(p.cena, 1); assert.equal(p.fala, 0); assert.ok(Math.abs(p.seg - 1) < 1e-9);
  assert.equal(segundoDe(prep, 1, 0), 4.1);
});

test('linha: detector avisa início e fim de cada fala uma vez', () => {
  const log = [];
  const d = criarDetector(prep, 30, { onInicio: (c, f) => log.push(`i${c}.${f}`), onFim: (c, f) => log.push(`f${c}.${f}`), onCena: (c) => log.push(`c${c}`) });
  for (let t = 0; t <= 7; t += 1 / 30) d.passo(t);
  assert.deepEqual(log, ['c0', 'i0.0', 'f0.0', 'i0.1', 'f0.1', 'c1', 'i1.0', 'f1.0']);
});

// ---------- mão levantada: onde o palco para (palco/sincronia.js, planoDaMao) ----------
import { montarLinhaDoTempo, planoDaMao, prepararSemAudio, quadroCompleto, quadroParado } from '../palco/sincronia.js';
import { FPS } from '../palco/tokens.js';
import { rabiscoCirculo, rabiscoSeta, lugarDoTexto, buraco, zoomPara, atrasoDoGatilho, gatilhoDito, duracaoDa, semente, elipseEmVolta, ENVOLVE, RESTO_ISOLAR, COR_VEU } from './marcas-tela.js';
import { DE_ES, criarFilaES, executarEfeitos } from './fila.js';

// uma cena com palavras a 0,4 s cada (pausa extra onde indicado), a partir de 0,5 s
function cenaCom(falas, silencios = []) {
  let t = 0.5;
  const prepFalas = falas.map((txt, i) => {
    const ws = txt.split(' ').map((w) => { const p = { w, t0: t, t1: t + 0.35 }; t += 0.4; if (/,$/.test(w)) t += 0.3; return p; });
    const f = { i, t0: ws[0].t0, t1: ws.at(-1).t1, palavras: ws, tags: [] }; t += 0.5; return f;
  });
  const aula = { cenas: [{ id: 'c1', tipo: 'lista', props: {}, falas: falas.map((texto) => ({ texto })) }, { id: 'c2', tipo: 'lista', props: {}, falas: [{ texto: 'Fim.' }] }] };
  const prep = { aula, cenas: [{ id: 'c1', duracao: t + 0.5, falas: prepFalas, silencios }, { id: 'c2', duracao: 2, falas: [{ i: 0, t0: 0.2, t1: 0.6, palavras: [{ w: 'Fim.', t0: 0.2, t1: 0.6 }] }] }] };
  return { tl: montarLinhaDoTempo(prep), falas: prepFalas };
}
const q = (s) => Math.round(s * FPS);
const palavraEm = (falas, w) => falas.flatMap((f) => f.palavras).find((p) => p.w === w);

test('mão: termina a frase (não a fala inteira) e volta da próxima frase', () => {
  const { tl, falas } = cenaCom(['O cache fica perto. Por isso ele responde rápido.']);
  const perto = palavraEm(falas, 'perto.'), por = palavraEm(falas, 'Por');
  const p = planoDaMao(tl, q(0.6)); // no meio de "O cache"
  assert.equal(p.motivo, 'frase');
  assert.equal(p.quadro, Math.ceil(perto.t1 * FPS), 'para no fim de "perto.", não no fim da fala');
  assert.ok(p.retomarQuadro >= p.quadro && p.retomarQuadro <= Math.ceil(por.t0 * FPS), 'volta do "Por isso"');
  assert.equal(p.repetir, false);
  assert.ok(p.esperaS > 0 && p.esperaS < 8);
});

test('mão: a tela não congela com um elemento no meio da entrada', () => {
  const tl = { cenas: [{ inicio: 100, fim: 400, entradas: { a: 0, b: 60, c: 150 } }] };
  assert.equal(quadroParado(tl, 200, 230), 200, 'nada entrando: fica');
  assert.equal(quadroParado(tl, 162, 200), 174, 'elemento da frase dita termina de entrar');
  assert.equal(quadroParado(tl, 251, 248), 248, 'elemento da próxima frase ainda não aparece');
  assert.equal(quadroParado(tl, 249, 249), 248, 'nem um quadro antes');
});

test('mão: no silêncio entre duas frases para ali mesmo', () => {
  const { tl, falas } = cenaCom(['Primeira frase aqui.', 'Segunda frase agora.']);
  const fim1 = falas[0].t1;
  const f = q(fim1 + 0.25);
  const p = planoDaMao(tl, f);
  assert.equal(p.motivo, 'silencio');
  assert.equal(p.quadro, f);
  assert.equal(p.esperaS, 0);
});

test('mão: nunca para em vírgula solta; frase longa para no fim de oração com pausa e repete a frase', () => {
  // 30 palavras numa frase só: passa dos 8 s; a vírgula com pausa depois de 4+ palavras é o ponto
  const longa = 'Quando o processador precisa de um dado ele olha primeiro na bancada pequena que fica bem pertinho, e só depois ele vai até a geladeira que fica um pouco mais longe da cozinha toda.';
  const { tl, falas } = cenaCom([longa]);
  const pertinho = palavraEm(falas, 'pertinho,');
  const p = planoDaMao(tl, q(0.6));
  assert.equal(p.motivo, 'oracao');
  assert.equal(p.quadro, Math.ceil(pertinho.t1 * FPS));
  assert.equal(p.repetir, true);
  assert.ok(p.retomarQuadro <= Math.ceil(falas[0].t0 * FPS), 'repete a frase do começo');
  // frase curta com vírgula: espera o ponto final
  const curta = cenaCom(['Olha, isso é cache.']);
  assert.equal(planoDaMao(curta.tl, q(0.55)).motivo, 'frase');
});

test('mão: segundo clique antecipa para a próxima oração; sem oração, o fim da frase', () => {
  const { tl, falas } = cenaCom(['Ele olha primeiro na bancada pequena, e depois vai até a geladeira grande.']);
  const p = planoDaMao(tl, q(0.6), { antecipar: true });
  assert.equal(p.quadro, Math.ceil(palavraEm(falas, 'pequena,').t1 * FPS));
  const semVirgula = cenaCom(['Ele olha primeiro na bancada e depois vai até a geladeira.']);
  assert.equal(planoDaMao(semVirgula.tl, q(0.6), { antecipar: true }).motivo, 'frase');
});

test('mão: frase acima do teto de 12 s para na maior pausa e marca "comprida"', () => {
  const enorme = Array.from({ length: 40 }, (_, i) => (i === 20 ? 'meio' : `p${i}`)).join(' ') + '.';
  const { tl, falas } = cenaCom([enorme], [[0.5 + 21 * 0.4 - 0.05, 0.5 + 21 * 0.4 + 0.5]]);
  const p = planoDaMao(tl, q(0.6));
  assert.equal(p.motivo, 'comprida');
  assert.ok(p.esperaS <= 12.1, `espera ${p.esperaS}`);
  assert.equal(p.quadro, Math.ceil(palavraEm(falas, 'meio').t1 * FPS), 'para na pausa medida no áudio');
  assert.equal(p.repetir, true);
});

test('mão: 20 instantes da aula de exemplo param em fim de frase, nunca no meio de palavra, até 12 s', async () => {
  const fs = await import('node:fs');
  const aula = JSON.parse(fs.readFileSync(new URL('../../aulas/exemplo-cache.json', import.meta.url), 'utf8'));
  const tl = montarLinhaDoTempo(prepararSemAudio(aula));
  const rnd = semente('mao-20');
  const esperas = [];
  for (let k = 0; k < 20; k++) {
    const f = Math.floor(rnd() * (tl.total - 2));
    const p = planoDaMao(tl, f);
    esperas.push(p.esperaS);
    assert.ok(p.quadro >= f && p.esperaS <= 12.05, `quadro ${f}: ${JSON.stringify(p)}`);
    const c = tl.cenas.find((x) => p.quadro >= x.inicio && p.quadro <= x.fim);
    const t = (p.quadro - c.inicio) / FPS;
    const noMeio = c.falas.flatMap((fa) => fa.palavras).some((w) => t > w.t0 + 0.05 && t < w.t1 - 0.05);
    assert.ok(!noMeio, `quadro ${f} parou no meio de uma palavra (${p.motivo})`);
  }
  esperas.sort((a, b) => a - b);
  assert.ok(esperas[10] <= 4.5, `mediana da espera ${esperas[10].toFixed(2)} s`);
});

test('voltar de cena: abre no quadro em que tudo já entrou', () => {
  const { tl } = cenaCom(['Um dois três.', 'Quatro cinco seis.']);
  const qc = quadroCompleto(tl, 0), c = tl.cenas[0];
  assert.ok(qc >= c.inicio + Math.max(...Object.values(c.entradas || { a: 0 })) && qc <= c.falas.at(-1).f1 + 2, `quadro ${qc}`);
  // nunca dentro da íris da cena seguinte (ela começa depois da última fala + 2)
  assert.ok(qc < c.fim);
});

// ---------- marcas: geometria do traço à mão ----------
test('traço à mão: estável por alvo, fica em volta do elemento e dentro da área', () => {
  const r = { x: 100, y: 80, w: 120, h: 40 };
  assert.equal(rabiscoCirculo(r, 'cpu'), rabiscoCirculo(r, 'cpu'), 'o mesmo alvo desenha o mesmo traço');
  assert.notEqual(rabiscoCirculo(r, 'cpu'), rabiscoCirculo(r, 'ram'));
  const nums = rabiscoCirculo(r, 'cpu').match(/-?\d+(\.\d+)?/g).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...xs) < r.x && Math.max(...xs) > r.x + r.w, 'o círculo passa por fora do elemento');
  assert.ok(Math.min(...ys) < r.y && Math.max(...ys) > r.y + r.h);
  const s = rabiscoSeta({ x: 0, y: 0, w: 50, h: 30 }, { x: 200, y: 0, w: 50, h: 30 }, 'x');
  assert.match(s.corpo, /^M\d/); assert.match(s.ponta, /^M.*L.*L/);
  const area = { w: 640, h: 360 };
  assert.equal(lugarDoTexto({ x: 10, y: 100, w: 80, h: 30 }, area, 100).ancora, 'acima');
  assert.equal(lugarDoTexto({ x: 10, y: 4, w: 80, h: 30 }, area, 100).ancora, 'abaixo');
  const l = lugarDoTexto({ x: 600, y: 100, w: 30, h: 20 }, area, 200);
  assert.ok(l.x + 200 <= area.w - 6, 'o texto não sai da tela');
  const b = buraco({ x: -5, y: 2, w: 50, h: 50 }, area);
  assert.ok(b.x >= 0 && b.y >= 0);
  assert.equal(zoomPara(r, area, 9).escala, 2); assert.equal(zoomPara(r, area, 1).escala, 1.5);
});

// pontos (x,y) de um caminho "M x y C ..." (todos os pares de números)
const pontos = (d) => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); const p = []; for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]); return p; };
// o ponto (px,py) está dentro do polígono?
function dentro(pol, px, py) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

test('círculo: elipse à mão que envolve os 4 cantos da caixa justa, sem sair da área', () => {
  const area = { w: 1280, h: 720 };
  // caixas de vários formatos: quadrada, alta (painel), larga (manchete), uma palavra
  for (const [r, id] of [[{ x: 500, y: 300, w: 160, h: 160 }, 'q'], [{ x: 80, y: 120, w: 300, h: 420 }, 'bancada'], [{ x: 300, y: 40, w: 680, h: 70 }, 'manchete'], [{ x: 600, y: 500, w: 90, h: 28 }, 'cpu']]) {
    const pol = pontos(rabiscoCirculo(r, id, area));
    // os cantos da caixa (encolhida a ENVOLVE: canto de caixa de texto é vazio e o traço grosso cobre o resto) ficam dentro
    const mx = r.x + r.w / 2, my = r.y + r.h / 2, k = ENVOLVE;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = mx + sx * (r.w / 2) * k, py = my + sy * (r.h / 2) * k;
      assert.ok(dentro(pol, px, py), `${id}: canto ${px},${py} fora do círculo`);
    }
    // os pontos do traço (não os de controle da curva) ficam na área
    for (const [x, y] of pol.filter((_, i) => i % 3 === 0)) assert.ok(x >= 0 && x <= area.w && y >= 0 && y <= area.h, `${id}: ponto ${x},${y} fora da área`);
    // elipse, não retângulo nem círculo perfeito: proporção acompanha a caixa
    const e = elipseEmVolta(r, area);
    if (r.w > r.h * 3) assert.ok(e.rx > e.ry * 1.5, `${id}: elipse larga`);
    // e não sobra para os lados: o eixo longo passa no máximo 32% da caixa (mais a folga); o curto até 1,6x
    const longoX = r.w >= r.h;
    assert.ok((longoX ? e.rx * 2 <= r.w * 1.32 + 22 : e.ry * 2 <= r.h * 1.32 + 22) || r.w / r.h < 1.5, `${id}: sobra no eixo longo ${JSON.stringify(e)}`);
    assert.ok(e.rx * 2 <= r.w * 1.6 + 22 && e.ry * 2 <= r.h * 1.6 + 22, `${id}: ${JSON.stringify(e)}`);
  }
  // perto da borda: o lado de lá para na borda e o centro anda para dentro; o lado de cá continua por fora do alvo
  const borda = { x: 1100, y: 300, w: 170, h: 300 };
  const eb = elipseEmVolta(borda, area);
  assert.ok(eb.cx + eb.rx * 1.08 <= area.w - 4, JSON.stringify(eb));
  assert.ok(eb.cx - eb.rx < borda.x - 5, `o lado de dentro ainda passa por fora do alvo: ${JSON.stringify(eb)}`);
  assert.ok(eb.rx > borda.w / 2, 'não vira uma elipse fina que corta o alvo');
  for (const [x] of pontos(rabiscoCirculo({ x: 2, y: 300, w: 200, h: 100 }, 'b', area)).filter((_, i) => i % 3 === 0)) assert.ok(x >= 0, `x=${x}`);
});

test('isolar: véu quase preto de >= 65%; zoom faz o alvo caber e não mostra borda vazia', () => {
  assert.ok(RESTO_ISOLAR >= 0.65, `véu ${RESTO_ISOLAR}`);
  const lum = parseInt(COR_VEU.slice(1, 3), 16) + parseInt(COR_VEU.slice(3, 5), 16) + parseInt(COR_VEU.slice(5, 7), 16);
  assert.ok(lum < 40, `cor do véu ${COR_VEU} precisa ser quase preta`);
  const area = { w: 1280, h: 720 };
  // painel alto na esquerda (o caso da foto 11: com 1,6x fixo ele saía pela esquerda)
  const painel = { x: 60, y: 100, w: 360, h: 470 };
  const z = zoomPara(painel, area, 1.6);
  assert.ok(z === null || z.escala * painel.h <= area.h * 0.62 + 1, JSON.stringify(z));
  const pequeno = { x: 40, y: 600, w: 120, h: 60 };
  const z2 = zoomPara(pequeno, area, 1.6);
  assert.equal(z2.escala, 1.6);
  // o alvo ampliado fica inteiro na tela e a imagem não descola da borda
  const x0 = z2.escala * pequeno.x + z2.tx, x1 = z2.escala * (pequeno.x + pequeno.w) + z2.tx;
  const y0 = z2.escala * pequeno.y + z2.ty, y1 = z2.escala * (pequeno.y + pequeno.h) + z2.ty;
  assert.ok(x0 >= 0 && x1 <= area.w && y0 >= 0 && y1 <= area.h, JSON.stringify({ x0, x1, y0, y1 }));
  assert.ok(z2.tx <= 0 && z2.tx >= area.w * (1 - z2.escala) && z2.ty <= 0 && z2.ty >= area.h * (1 - z2.escala));
  // alvo quase do tamanho da tela: sem zoom
  assert.equal(zoomPara({ x: 0, y: 0, w: 1200, h: 650 }, area, 1.6), null);
});

test('zoom das marcas: com o balão tapando embaixo, o alvo ampliado fica inteiro acima dele', () => {
  const area = { w: 1280, h: 720 }, coberto = 120;
  const alvo = { x: 380, y: 470, w: 520, h: 180 };
  const z = zoomPara(alvo, area, 1.6, coberto);
  assert.ok(z, 'tem zoom');
  const y1 = z.escala * (alvo.y + alvo.h) + z.ty;
  assert.ok(y1 <= area.h - coberto + 1, JSON.stringify({ z, y1 }));
  assert.ok(z.ty <= 0 && z.escala * area.h + z.ty >= area.h - coberto - 1, "sem borda vazia na parte visível");
  assert.deepEqual(zoomPara(alvo, area, 1.6, 0), zoomPara(alvo, area, 1.6));
});

test('fila de E/S: Live e microfone não seguram a fila de eventos; entre eles a ordem fica', async () => {
  const ordem = [];
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const executar = async (e) => {
    if (e.tipo === 'mic_ligar') { await espera(80); ordem.push('mic_ligar'); return; }
    if (e.tipo === 'mic_desligar') { await espera(10); ordem.push('mic_desligar'); return; }
    ordem.push(e.tipo);
  };
  const fila = criarFilaES();
  const t0 = Date.now();
  // o aluno aperta o botão (Live ainda fechado) e logo em seguida pausa
  await executarEfeitos([{ tipo: 'live_abrir' }, { tipo: 'mic_ligar' }, { tipo: 'live_fala_inicio' }, { tipo: 'fechar_caixa' }], executar, fila);
  await executarEfeitos([{ tipo: 'pause' }, { tipo: 'mic_desligar' }, { tipo: 'live_fala_fim' }], executar, fila);
  assert.ok(Date.now() - t0 < 40, `a fila de eventos esperou ${Date.now() - t0} ms`);
  assert.ok(ordem.includes('fechar_caixa') && ordem.includes('pause') && !ordem.includes('mic_ligar'), `os da tela já rodaram; o microfone ainda não: ${ordem}`);
  await fila.vazia();
  assert.deepEqual(ordem.filter((t) => DE_ES.has(t)), ['live_abrir', 'mic_ligar', 'live_fala_inicio', 'mic_desligar', 'live_fala_fim']);
  // um erro de E/S não para a fila
  const f2 = criarFilaES(() => {}); const feitos = [];
  f2(() => { throw new Error('x'); }); f2(() => feitos.push(1)); await f2.vazia();
  assert.deepEqual(feitos, [1]);
  for (const t of ['live_abrir', 'mic_ligar', 'live_texto']) assert.ok(DE_ES.has(t));
});

test('marcas: tempo do traço entre 300 e 600 ms; movimento reduzido aparece direto', () => {
  for (const tipo of ['circular', 'sublinhar', 'seta', 'apontar', 'marca_texto', 'numerar']) {
    const d = duracaoDa({ tipo }, false);
    assert.ok(d >= 300 && d <= 600, `${tipo}: ${d}`);
    assert.equal(duracaoDa({ tipo }, true), 0);
  }
  assert.ok(duracaoDa({ tipo: 'escrever', texto: 'perto = rápido' }, false) <= 1200);
  assert.equal(atrasoDoGatilho('Esse aqui é o processador.', 'processador') > 800, true);
  assert.equal(atrasoDoGatilho('Esse aqui.', 'zzz'), 0);
  assert.equal(gatilhoDito('Olha a Geladeira, ó', 'geladeira'), true);
  assert.equal(gatilhoDito('Olha a', 'geladeira'), false);
});
