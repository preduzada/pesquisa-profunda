// Lógica pura do avatar (sem Pixi, sem DOM): testável em node.

// ---------- curvas ----------
// Nomes padrão (não os do Ren'Py): o "easein" do Ren'Py é o nosso saiSuave.
export const curvas = {
  linear: (p) => p,
  entraSuave: (p) => p * p * p, // lento -> rápido (Ren'Py "easeout")
  saiSuave: (p) => 1 - Math.pow(1 - p, 3), // rápido -> lento (Ren'Py "easein")
  suave: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
};

export const limitar = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// ---------- números do contrato ----------
export const TEMPOS = {
  dissolveRosto: 120, // 100–150 ms
  dissolvePose: 0, // corte seco entre poses (fade de 250 ms deixava dois braços fantasma no meio da troca)
  fadeReduzido: 83,
  hopSobe: 100,
  hopDesce: 100,
  hopPx: 20,
  voltaNeutro: 1000, // depois de falarFim
  trocaRoupa: 400,
  glitchMax: 300,
  antecipaTag: 0.1, // s antes da palavra
  tagVelha: 0.75, // s: tag atrasada demais é descartada
  piscarMin: 2000,
  piscarMax: 6000,
  piscarDupla: 0.05,
  piscarDur: 90,
  piscarIntervaloDupla: 110,
  respiraEscala: 0.006,
  respiraPeriodoMin: 3000,
  respiraPeriodoMax: 4000,
  olharApontaMin: 1000,
  olharApontaMax: 2000,
  bocaSegura: 70, // ms mínimos numa forma de boca (evita tremedeira)
  audioRecente: 300, // ms de silêncio até considerar que parou de falar
};

// ---------- boca por RMS ----------
export const BOCA = {
  fftSize: 1024,
  subida: 0.6, // peso do valor anterior ao subir (abre rápido)
  descida: 0.85, // peso do valor anterior ao descer (fecha devagar)
  ganho: 8, // rms*8 (empírico)
  limiarFala: 0.08, // abaixo disso é silêncio
  limiarMeia: 0.12,
  limiarAberta: 0.38,
  centroideO: 900, // Hz: aberta com centróide baixo vira "o"
};

export function rms(amostras) {
  let s = 0;
  for (let i = 0; i < amostras.length; i++) s += amostras[i] * amostras[i];
  return amostras.length ? Math.sqrt(s / amostras.length) : 0;
}

// Suavização assimétrica, normalizada para 60 fps.
export function suavizarNivel(anterior, alvo, dtMs = 16.67) {
  const k = alvo > anterior ? BOCA.subida : BOCA.descida;
  const kEf = Math.pow(k, limitar(dtMs, 1, 100) / 16.67);
  return anterior * kEf + alvo * (1 - kEf);
}

export function nivelDeRms(valorRms) {
  return limitar(valorRms * BOCA.ganho, 0, 1);
}

// Centróide espectral em Hz a partir de getByteFrequencyData.
export function centroide(bytes, taxa) {
  let soma = 0;
  let pesos = 0;
  const larg = taxa / 2 / bytes.length;
  for (let i = 1; i < bytes.length; i++) {
    soma += bytes[i] * i * larg;
    pesos += bytes[i];
  }
  return pesos ? soma / pesos : 0;
}

export function nivelParaBoca(nivel, centroideHz = null) {
  if (nivel < BOCA.limiarMeia) return 'fechada';
  if (nivel < BOCA.limiarAberta) return 'meia';
  if (centroideHz != null && centroideHz > 0 && centroideHz < BOCA.centroideO) return 'o';
  return 'aberta';
}

// ---------- piscar ----------
// Devolve {espera, dupla}. aleatorio injetável para teste.
export function proximoPiscar(aleatorio = Math.random) {
  const espera = TEMPOS.piscarMin + aleatorio() * (TEMPOS.piscarMax - TEMPOS.piscarMin);
  const dupla = aleatorio() < TEMPOS.piscarDupla;
  return { espera, dupla };
}

// ---------- tags ----------
export const POSE_DA_TAG = { aponta: 'apontando', mao: 'mao', explica: 'explicando' };
// tags de palco da própria S✰phia: sai da caixinha, volta, comemora
export const GESTOS = { sai: 'sair', volta: 'voltar', comemora: 'comemorar' };
// Gestos com clipe animado (sophia/clipes/clipes.json, chave <variante>-<gesto>). Sem clipe da roupa atual,
// cada um tem um substituto feito com as peças paradas (ver gesto() em index.js).
// Na fala: {gesto:aceno}; {comemora} e {aceno} também valem sozinhos.
export const GESTOS_CLIPE = ['comemora', 'aceno', 'pensando', 'surpresa', 'aponta', 'da_a_palavra', 'giro', 'explica_com_as_maos', 'concorda', 'discorda', 'risada', 'ideia', 'escreve_no_ar'];
export const EFEITOS = ['estrelinhas', 'gota', 'blush', 'glitch'];

// Traduz uma tag do roteiro numa ação do avatar (ou null se for de outra parte).
export function interpretarTag(tag, expressoes) {
  if (typeof tag !== 'string') return null;
  const t = tag.trim().replace(/^\{|\}$/g, '');
  if (!t) return null;
  if (t.startsWith('olha:')) {
    const alvo = t.slice(5);
    return alvo === 'aluno' || alvo === 'palco' ? { tipo: 'olhar', valor: alvo } : null;
  }
  if (t.startsWith('mostra:')) return null; // é do palco
  if (t === 'chamada') return { tipo: 'olhar', valor: 'aluno' }; // o palco faz o zoom; ela olha pro aluno
  if (t.startsWith('gesto:')) {
    const g = t.slice(6);
    return GESTOS_CLIPE.includes(g) ? { tipo: 'gesto_clipe', valor: g } : null;
  }
  if (t === 'aceno' || t === 'da_a_palavra') return { tipo: 'gesto_clipe', valor: t };
  if (Object.prototype.hasOwnProperty.call(POSE_DA_TAG, t)) return { tipo: 'pose', valor: POSE_DA_TAG[t] };
  if (Object.prototype.hasOwnProperty.call(GESTOS, t)) return { tipo: 'gesto', valor: GESTOS[t] };
  if (EFEITOS.includes(t)) return { tipo: 'efeito', valor: t };
  if (expressoes && Object.prototype.hasOwnProperty.call(expressoes, t)) return { tipo: 'expressao', valor: t };
  return null;
}

// Fila de tags pelo relógio do AudioContext (segundos).
export class Agendador {
  constructor() {
    this.fila = [];
  }
  agendar(tags, t0) {
    for (const item of tags || []) {
      if (!item || typeof item.t !== 'number' || !isFinite(item.t)) continue;
      this.fila.push({ quando: t0 + item.t, tag: item.tag });
    }
    this.fila.sort((a, b) => a.quando - b.quando);
  }
  cancelar() {
    this.fila.length = 0;
  }
  // Devolve as tags vencidas agora (já tirando da fila). Tags muito atrasadas somem sem disparar.
  vencidas(agora) {
    const saida = [];
    while (this.fila.length && this.fila[0].quando - TEMPOS.antecipaTag <= agora) {
      const it = this.fila.shift();
      if (agora - it.quando <= TEMPOS.tagVelha) saida.push(it.tag);
    }
    return saida;
  }
  get pendentes() {
    return this.fila.length;
  }
}

// ---------- manifesto ----------
export const NOMES = {
  poses: ['explicando', 'apontando', 'mao'],
  olhos: ['aberto', 'fechado', 'feliz', 'esquerda', 'direita', 'arregalado', 'baixo', 'cima', 'semicerrado', 'piscadinha', 'apertado', 'brilho', 'triste'],
  sobrancelhas: ['neutra', 'levantada', 'franzida', 'triste', 'cetica'],
  bocas: ['fechada', 'meia', 'aberta', 'o', 'sorriso', 'torta', 'bico', 'ondulada', 'triste', 'gato', 'dentes', 'lingua'],
  extras: ['blush', 'gota', 'estrelinha', 'lagrima', 'interrogacao', 'veia', 'coracoes'],
};

export const EXPRESSOES_PADRAO = {
  neutra: { olhos: 'aberto', sobrancelhas: 'neutra', boca_pausa: 'sorriso', extras: [] },
  feliz: { olhos: 'feliz', sobrancelhas: 'levantada', boca_pausa: 'sorriso', extras: [] },
  surpresa: { olhos: 'aberto', sobrancelhas: 'levantada', boca_pausa: 'o', extras: [] },
  pensando: { olhos: 'direita', sobrancelhas: 'franzida', boca_pausa: 'torta', extras: [] },
  timida: { olhos: 'feliz', sobrancelhas: 'neutra', boca_pausa: 'torta', extras: ['blush'] },
  preocupada: { olhos: 'aberto', sobrancelhas: 'franzida', boca_pausa: 'torta', extras: ['gota'] },
  brava_fofa: { olhos: 'aberto', sobrancelhas: 'franzida', boca_pausa: 'fechada', extras: ['blush'] },
  sacada: { olhos: 'aberto', sobrancelhas: 'levantada', boca_pausa: 'sorriso', extras: ['estrelinha'] },
};

// Para onde cair quando a peça não existe mas o grupo tem outras reais.
export const APELIDOS = {
  poses: { apontando: ['explicando'], mao: ['explicando'], explicando: ['apontando', 'mao'] },
  olhos: { feliz: ['fechado', 'aberto'], fechado: ['aberto'], esquerda: ['aberto'], direita: ['aberto'], arregalado: ['aberto'], baixo: ['esquerda', 'aberto'], cima: ['direita', 'aberto'], semicerrado: ['aberto'], piscadinha: ['feliz', 'aberto'], apertado: ['fechado', 'aberto'], brilho: ['aberto'], triste: ['aberto'] },
  sobrancelhas: { levantada: ['neutra'], franzida: ['neutra'], triste: ['neutra'], cetica: ['levantada', 'neutra'] },
  bocas: {
    meia: ['aberta', 'fechada'],
    o: ['aberta', 'meia'],
    aberta: ['meia', 'o'],
    sorriso: ['fechada'],
    torta: ['fechada', 'sorriso'],
    fechada: ['sorriso'],
    bico: ['fechada'], ondulada: ['torta', 'fechada'], triste: ['fechada'], gato: ['sorriso'], dentes: ['aberta'], lingua: ['sorriso'],
  },
  extras: {},
};

function peca(cru, base) {
  if (!cru || typeof cru !== 'object') return { arquivo: null, url: null, x: 0, y: 0 };
  const arquivo = typeof cru.arquivo === 'string' && cru.arquivo ? cru.arquivo : null;
  let url = null;
  if (arquivo) {
    try {
      url = new URL(arquivo, base).href;
    } catch {
      url = null;
    }
  }
  return { arquivo, url, x: Number(cru.x) || 0, y: Number(cru.y) || 0 };
}

function grupo(cru, nomes, base) {
  const saida = Object.create(null); // sem protótipo: 'toString' não vira peça
  const fonte = cru && typeof cru === 'object' ? cru : {};
  for (const n of new Set([...nomes, ...Object.keys(fonte)])) saida[n] = peca(fonte[n], base);
  return saida;
}

// Completa o manifesto com padrões e resolve caminhos relativos à pasta dele.
// cru pode ser null (sem manifesto): sai um avatar todo desenhado.
export function normalizarManifesto(cru, base = 'file:///') {
  const m = cru && typeof cru === 'object' ? cru : {};
  const w = Number(m.canvas?.w) || 1360;
  const h = Number(m.canvas?.h) || 2048;
  const pivo = { x: Number(m.pivo?.x) || w / 2, y: Number(m.pivo?.y) || h };
  const variantes = Object.create(null);
  const vCru = m.variantes && typeof m.variantes === 'object' ? m.variantes : {};
  for (const [id, v] of Object.entries(vCru)) {
    variantes[id] = { look: v?.look || null, poses: grupo(v?.poses, NOMES.poses, base) };
  }
  if (!Object.keys(variantes).length) variantes.padrao = { look: null, poses: grupo(null, NOMES.poses, base) };
  const r = m.rosto || {};
  const rosto = {
    olhos: grupo(r.olhos, NOMES.olhos, base),
    sobrancelhas: grupo(r.sobrancelhas, NOMES.sobrancelhas, base),
    bocas: grupo(r.bocas, NOMES.bocas, base),
    extras: grupo(r.extras, NOMES.extras, base),
  };
  // camadas fixas opcionais: base do rosto (sob os olhos) e óculos (sobre olhos e sobrancelhas)
  const fixas = {
    base: r.base && typeof r.base === 'object' && r.base.arquivo ? peca(r.base, base) : null,
    oculos: r.oculos && typeof r.oculos === 'object' && r.oculos.arquivo ? peca(r.oculos, base) : null,
  };
  const expressoes = Object.create(null);
  const eCru = m.expressoes && typeof m.expressoes === 'object' ? m.expressoes : {};
  for (const nome of new Set([...Object.keys(EXPRESSOES_PADRAO), ...Object.keys(eCru)])) {
    const pad = EXPRESSOES_PADRAO[nome] || EXPRESSOES_PADRAO.neutra;
    const e = eCru[nome] || {};
    expressoes[nome] = {
      olhos: e.olhos || pad.olhos,
      sobrancelhas: e.sobrancelhas || pad.sobrancelhas,
      boca_pausa: e.boca_pausa || pad.boca_pausa,
      extras: Array.isArray(e.extras) ? e.extras.slice() : pad.extras.slice(),
    };
  }
  // "cabeca" {x,y,w,h} é opcional (o orquestrador manda): vira a âncora dos substitutos e efeitos
  let cabeca = null;
  let caixaCabeca = null; // caixa crua {x,y,w,h}: o enquadramento 'busto' usa
  const c = m.cabeca;
  if (c && Number(c.w) > 0 && Number(c.h) > 0) {
    const cx0 = Number(c.x) || 0;
    const cy0 = Number(c.y) || 0;
    const cw = Number(c.w);
    const ch = Number(c.h);
    cabeca = { cx: cx0 + cw / 2, cy: cy0 + ch / 2, r: Math.min(cw, ch) * 0.36 };
    caixaCabeca = { x: cx0, y: cy0, w: cw, h: ch };
  }
  return { canvas: { w, h }, pivo, variantes, rosto, fixas, expressoes, cabeca, caixaCabeca };
}

// Escolhe qual peça mostrar. reais = Set dos nomes com textura carregada no grupo.
// Devolve {nome, desenhar}: desenhar=true quando o grupo inteiro não tem nada real.
export function resolverPeca(nome, reais, apelidos = {}) {
  if (reais.has(nome)) return { nome, desenhar: false };
  if (!reais.size) return { nome, desenhar: true };
  for (const alt of apelidos[nome] || []) if (reais.has(alt)) return { nome: alt, desenhar: false };
  return { nome: reais.values().next().value, desenhar: false };
}

// Âncora do rosto (centro da cabeça e raio) no canvas do corpo, usada pelos substitutos.
export function ancoraPadrao(canvas) {
  return { cx: canvas.w * 0.5, cy: canvas.h * 0.17, r: canvas.w * 0.15 };
}

// Escala e posição para caber no elemento (pés no chão, folga para o hop).
export function encaixe(canvas, w, h, folga = 0.06) {
  const util = h * (1 - folga);
  const escala = Math.max(0.01, Math.min(w / canvas.w, util / canvas.h));
  return { escala, x: w / 2, y: h };
}

// ---------- enquadramento 'busto' (plano americano: cabeça até o meio da coxa) ----------
// A linha de corte fica abaixo das mãos em repouso (a mais baixa termina em y ~1216), então nenhuma pose perde a mão.
export const BUSTO = {
  fundo: 1240, // y do canvas (1360x2048) onde a moldura corta o corpo
  fundoMax: 1400, // se sobrar altura (escala presa pela largura), o corte desce até aqui em vez de deixar céu vazio em cima
  cabecaMax: 0.46, // fração máxima da largura da moldura ocupada pela cabeça
  borda: 4, // px de respiro entre a ponta da mão e a beira do canvas
};

// Caixa da cabeça: a do manifesto, ou uma estimada pela âncora padrão.
export function caixaDaCabeca(man) {
  if (man.caixaCabeca) return man.caixaCabeca;
  const a = man.cabeca || ancoraPadrao(man.canvas);
  const lado = a.r / 0.36;
  return { x: a.cx - lado / 2, y: a.cy - lado / 2, w: lado, h: lado };
}

// Alcance usado quando a variante não está em alcance.json: o maior de todas, com folga.
export const ALCANCE_PADRAO = {
  explicando: { x0: 320, x1: 1040, y0: 10, ponta: 1100 },
  apontando: { x0: 55, x1: 1040, y0: 10, ponta: 515 },
  mao: { x0: 320, x1: 1150, y0: 10, ponta: 1100 },
};
export const alcanceDe = (tabela, variante, pose) =>
  tabela?.[variante]?.[pose] || ALCANCE_PADRAO[pose] || ALCANCE_PADRAO.apontando;

// Escala e posição do pivô para ela morar dentro da moldura {x,y,w,h} de um canvas largura x altura.
// A moldura só corta embaixo; para cima e para os lados ela pode transbordar, e por isso a conta garante
// que cabeça e mãos de TODAS as poses da variante caibam no canvas.
export function encaixeBusto(man, w, h, { folga = 0.06, moldura = null, alcances = null } = {}) {
  const m = moldura || { x: 0, y: 0, w, h };
  const cab = caixaDaCabeca(man);
  let fundo = Math.min(man.canvas.h, (BUSTO.fundo / 2048) * man.canvas.h);
  const todos = alcances || Object.values(ALCANCE_PADRAO);
  const topo = Math.max(0, Math.min(cab.y, ...todos.map((a) => a.y0)));
  const x0 = Math.min(...todos.map((a) => a.x0)), x1 = Math.max(...todos.map((a) => a.x1));
  const porAltura = (m.h * (1 - folga)) / Math.max(1, fundo - topo);
  const porCabeca = (m.w * BUSTO.cabecaMax) / cab.w;
  const porLargura = (w - 2 * BUSTO.borda) / (x1 - x0);
  const escala = Math.max(0.01, Math.min(porAltura, porCabeca, porLargura));
  // escala presa pela cabeça ou pela largura: em vez de sobrar céu acima do boné, o corte desce (no máximo até fundoMax)
  const fundoMax = Math.min(man.canvas.h, (BUSTO.fundoMax / 2048) * man.canvas.h);
  fundo = Math.min(fundoMax, Math.max(fundo, topo + (m.h * (1 - folga)) / escala));
  const cx = cab.x + cab.w / 2;
  // cabeça no centro da moldura; só desliza se uma mão for passar da beira do canvas
  let centro = m.x + m.w / 2;
  centro = Math.min(centro, w - BUSTO.borda - (x1 - cx) * escala);
  centro = Math.max(centro, BUSTO.borda + (cx - x0) * escala);
  return { escala, x: centro + (man.pivo.x - cx) * escala, y: m.y + m.h + (man.pivo.y - fundo) * escala, topo, fundo, cx, centro, base: m.y + m.h };
}

// ---------- sair da caixinha ----------
export const SAIDA = {
  ida: 250, volta: 200, // ms, faixa 167–250
  passo: 0.35, // 'palco': fração da largura da moldura que ela anda para dentro do palco
  passoMax: 0.08, // e nunca mais que esta fração do canvas (na janela compacta o passo encolhe)
  meio: 0.58, // andando até um alvo, o centro do corpo não passa daqui para a esquerda (não tampa a aula)
  giroMax: 0.1, // rad
  giroPalco: -0.06,
  zoomPalco: 1.03,
  zoomAluno: 1.1,
  folgaAlvo: 10, // px entre o dedo e o alvo
  larguraMin: 640, // canvas mais estreito que isto: apontar não dá o passo, para não tampar a legenda
  apontar: 2600, // ms fora ao apontar por tag
  comemorar: 1700,
};

// cubic-bezier(0,0,0,1) exata: x = t³, y = 3t² - 2t³
export const curvaJanela = (p) => {
  const t = Math.cbrt(limitar(p));
  return 3 * t * t - 2 * t * t * t;
};

// Caixa na tela do que aparece, com deslocamento, giro (em torno da linha de corte) e zoom aplicados.
export function caixaNaTela(enc, alc, { dx = 0, dy = 0, giro = 0, zoom = 1 } = {}) {
  const s = enc.escala * zoom, cos = Math.cos(giro), sen = Math.sin(giro);
  const pontos = [[alc.x0, alc.y0], [alc.x1, alc.y0], [alc.x0, enc.fundo], [alc.x1, enc.fundo]].map(([px, py]) => {
    const x = (px - enc.cx) * s, y = (py - enc.fundo) * s;
    return [enc.centro + dx + x * cos - y * sen, enc.base + dy + x * sen + y * cos];
  });
  const xs = pontos.map((p) => p[0]), ys = pontos.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Ponto da tela onde fica o dedo que aponta.
export function pontaDoDedo(enc, alc, { dx = 0, dy = 0, giro = 0, zoom = 1 } = {}) {
  const s = enc.escala * zoom, x = (alc.x0 - enc.cx) * s, y = (alc.ponta - enc.fundo) * s;
  return { x: enc.centro + dx + x * Math.cos(giro) - y * Math.sin(giro), y: enc.base + dy + x * Math.sin(giro) + y * Math.cos(giro) };
}

// Corrige uma saída para que nada passe da beira do canvas: primeiro o zoom, depois o giro, por fim o lugar.
export function caberNoCanvas(enc, alc, saida, w) {
  const r = { dx: 0, dy: 0, giro: 0, zoom: 1, ...saida };
  for (let i = 0; i < 12 && caixaNaTela(enc, alc, r).y0 < 1; i++) {
    if (r.zoom > 1) r.zoom = Math.max(1, r.zoom - 0.02);
    else r.giro *= 0.6;
  }
  const c = caixaNaTela(enc, alc, r);
  if (c.x0 < BUSTO.borda) r.dx += BUSTO.borda - c.x0;
  else if (c.x1 > w - BUSTO.borda) r.dx -= c.x1 - (w - BUSTO.borda);
  return r;
}

// Para onde ela vai. alvo: 'palco' (passo para dentro), 'aluno' (chega mais perto da câmera)
// ou {x, y} em px do canvas (o dedo para ao lado do ponto).
export function calcularSaida(enc, alc, alvo, w, molduraW, { livre = false } = {}) {
  let s;
  if (alvo === 'aluno') s = { zoom: SAIDA.zoomAluno };
  else if (alvo && typeof alvo === 'object' && Number.isFinite(alvo.x)) {
    let giro = 0;
    if (Number.isFinite(alvo.y)) {
      // inclina o corpo para o dedo subir ou descer até o alvo
      const p = pontaDoDedo(enc, alc);
      const raio = Math.max(1, (enc.cx - alc.x0) * enc.escala);
      giro = limitar(-(alvo.y - p.y) / raio, -SAIDA.giroMax, SAIDA.giroMax / 2);
    }
    const p = pontaDoDedo(enc, alc, { giro });
    let dx = alvo.x + SAIDA.folgaAlvo - p.x;
    if (!livre) dx = Math.max(dx, w * SAIDA.meio - enc.centro);
    s = { giro, dx: Math.min(0, dx) };
  } else s = { dx: -Math.min(molduraW * SAIDA.passo, w * SAIDA.passoMax), giro: SAIDA.giroPalco, zoom: SAIDA.zoomPalco };
  return caberNoCanvas(enc, alc, s, w);
}

// ---------- clipes animados ----------
// Casa o clipe com o sprite parado: corpo_inicial ([x0,y0,x1,y1] da personagem no 1º quadro, px do clipe) vira a
// caixa do corpo inteiro da pose no canvas do manifesto ([x0,y0,x1,y1]). Mesma altura, mesmo pé, mesmo centro.
// Devolve {k, x, y}: px do clipe -> canvas = (x + px*k, y + py*k).
export function encaixeClipe(clipe, caixaSprite) {
  const [cx0, cy0, cx1, cy1] = clipe.corpo_inicial;
  const [sx0, sy0, sx1, sy1] = caixaSprite;
  const k = (sy1 - sy0) / Math.max(1, cy1 - cy0);
  return { k, x: (sx0 + sx1) / 2 - ((cx0 + cx1) / 2) * k, y: sy1 - cy1 * k };
}

// Caixa (no canvas do manifesto) que o clipe inteiro ocupa, no formato do alcance: {x0, x1, y0, ponta}.
// O clipe vem aparado pelo converter.py (8 px de folga em volta de tudo que se mexe).
export function alcanceDoClipe(clipe, mapa, alcPose) {
  const x0 = mapa.x, x1 = mapa.x + clipe.w * mapa.k, y0 = mapa.y;
  if (!alcPose) return { x0, x1, y0, ponta: y0 };
  return { x0: Math.min(x0, alcPose.x0), x1: Math.max(x1, alcPose.x1), y0: Math.min(y0, alcPose.y0), ponta: alcPose.ponta };
}

// Quanto descer (px da tela) para o topo do que aparece não passar da beira de cima do canvas.
export function descerParaCaber(caixaTela, borda = BUSTO.borda) {
  return Math.max(0, borda - caixaTela.y0);
}

// Acha o clipe de um gesto para a roupa atual em clipes.json (aceita o formato {nome: {...}}).
export function acharClipe(tabela, variante, gesto) {
  const c = tabela?.[`${variante}-${gesto}`];
  if (!c || !c.arquivo || !Array.isArray(c.corpo_inicial) || c.corpo_inicial.length !== 4 || !(c.w > 0) || !(c.h > 0)) return null;
  return c;
}

export function hopPx(alturaTela) {
  return Math.min(TEMPOS.hopPx, alturaTela * 0.06);
}
