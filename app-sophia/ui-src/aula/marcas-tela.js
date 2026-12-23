// Marcas da S✰phia no lado da tela: geometria do traço feito à mão (puro, sem DOM) e tempos.
// Quem desenha é ui-src/palco/anotacoes.jsx; quem decide e aplica os limites é ui-src/aula/maquina.js
// (com lib/marcas.js, o mesmo código que o main usa). Regras: sophia/cerebro/didatica.md, 3.3 e 3.4.

// Tempos (ms). Traço entre 300 e 600 ms; com movimento reduzido tudo aparece direto.
export const TEMPO = Object.freeze({
  circular: 520, sublinhar: 380, seta: 560, apontar: 420, numerar: 360, marca_texto: 420,
  isolar: 250,          // escurecer o resto
  escreverPorLetra: 70, escreverMax: 1200,
  saida: 200, apagarAnterior: 200,
  lapisSome: 180,
});
export const OPACIDADE_ANTERIOR = 0.3; // a marca 1 cai a 30% quando a 2 começa (menos em sequência numerada)
export const RESTO_ISOLAR = 0.78;      // véu quase preto sobre o resto (>= 65% de escurecimento, medido na foto): o alvo isolado é de longe a coisa mais clara
export const COR_VEU = '#02060C';      // o véu antigo era o azul-noite das cenas e, sobre cena escura, escurecia ~30%
export const ZOOM_ISOLAR = 1.6;        // isolar vem junto com a câmera chegando perto do alvo (sinalização de Mayer)
export const FOLGA = 10;               // px entre o elemento e o traço

// número pseudoaleatório estável por texto (o mesmo alvo desenha sempre o mesmo traço)
export function semente(texto) {
  let h = 2166136261;
  for (const ch of String(texto || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const f1 = (n) => Math.round(n * 10) / 10;

// caminho suave (Catmull-Rom -> Bézier) por uma lista de pontos
export function caminhoSuave(pts) {
  if (pts.length < 2) return '';
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}

// Círculo à mão em volta de um retângulo {x,y,w,h} (a caixa justa do alvo): elipse que não fecha certinho
// (passa um pouco do começo). Só somar folga aos semieixos corta os cantos de caixa grande; √2 nos dois eixos
// envolve os cantos mas, em caixa larga (manchete, chip), a elipse sobra muito para os lados e pisa no vizinho.
// Aqui: o eixo curto cresce mais (até 1,5x) e o longo só o preciso para a elipse passar pelos cantos da caixa
// encolhida a ENVOLVE (os cantos de uma caixa de texto ficam vazios e o traço grosso cobre o resto).
// area {w,h}: a elipse não sai da área (perto da borda ela encolhe daquele lado em vez de sumir da tela).
export const ENVOLVE = 0.97;
export function elipseEmVolta(r, area = null) {
  let cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const longo = Math.max(r.w, r.h), curto = Math.max(1, Math.min(r.w, r.h));
  const k = (ENVOLVE * Math.SQRT2);
  const kc = k + (1.5 - k) * Math.min(1, (longo / curto - 1) / 2);   // eixo curto: √2·0,97 (quadrado) a 1,5 (3:1 ou mais)
  const kl = 1 / Math.sqrt(Math.max(0.05, 1 / (ENVOLVE * ENVOLVE) - 1 / (kc * kc))); // eixo longo: o preciso para os cantos
  const [kx, ky] = r.w >= r.h ? [kl, kc] : [kc, kl];
  let rx = (r.w / 2) * kx + FOLGA, ry = (r.h / 2) * ky + FOLGA;
  if (area && area.w && area.h) {
    // margem até a borda (espessura do traço) e o traço termina até 7% por fora da elipse.
    // Alvo perto da borda: o lado de lá da elipse para na borda e o centro anda para dentro (o lado de cá continua
    // por fora do alvo); antes os dois lados encolhiam e a elipse fina cortava o alvo ao meio.
    const m = 5, f = 1.08;
    const caber = (c, raio, max) => { const a = Math.max(m, c - raio * f), b = Math.min(max - m, c + raio * f); return [(a + b) / 2, Math.max(8, (b - a) / 2 / f)]; };
    [cx, rx] = caber(cx, rx, area.w);
    [cy, ry] = caber(cy, ry, area.h);
  }
  return { cx, cy, rx, ry };
}
export function rabiscoCirculo(r, id = '', area = null) {
  const rnd = semente(`c${id}`);
  const { cx, cy, rx, ry } = elipseEmVolta(r, area);
  const ini = -Math.PI * (0.62 + rnd() * 0.1), volta = Math.PI * 2 * (1.08 + rnd() * 0.05);
  const n = 18, pts = [];
  for (let i = 0; i <= n; i++) {
    const a = ini + (volta * i) / n;
    const k = 1 + (rnd() - 0.5) * 0.06 + (i / n) * 0.04; // termina um tiquinho por fora, como a mão faz
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return caminhoSuave(pts);
}

// Linha à mão de (x0,y0) a (x1,y1), com tremor leve e um pouco de curva.
export function rabiscoLinha(x0, y0, x1, y1, id = '', curva = 0.04) {
  const rnd = semente(`l${id}`);
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L, n = Math.max(3, Math.round(L / 40)), pts = [];
  const lado = rnd() < 0.5 ? -1 : 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, arco = Math.sin(Math.PI * t) * L * curva * lado, tremor = (i === 0 || i === n) ? 0 : (rnd() - 0.5) * 2.4;
    pts.push([x0 + dx * t + nx * (arco + tremor), y0 + dy * t + ny * (arco + tremor)]);
  }
  return caminhoSuave(pts);
}

// Sublinhado: um traço logo abaixo do elemento, levemente inclinado.
export function rabiscoSublinhado(r, id = '') {
  const rnd = semente(`s${id}`);
  const y = r.y + r.h + 6, inc = (rnd() - 0.5) * 4;
  return rabiscoLinha(r.x - 4, y + inc, r.x + r.w + 6, y - inc, id, 0.015);
}

// Marca-texto: faixa grossa no meio-baixo do elemento (largura do traço = 60% da altura, entre 14 e 34 px).
export function faixaMarcaTexto(r, id = '') {
  const rnd = semente(`m${id}`);
  const y = r.y + r.h * 0.58, inc = (rnd() - 0.5) * 3;
  return { d: rabiscoLinha(r.x - 3, y + inc, r.x + r.w + 3, y - inc, id, 0.006), largura: Math.max(14, Math.min(34, r.h * 0.6)) };
}

// ponto da borda do retângulo na direção de (px,py), com folga
function borda(r, px, py, folga = FOLGA) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = px - cx, dy = py - cy;
  if (!dx && !dy) return [cx, cy];
  const hw = r.w / 2 + folga, hh = r.h / 2 + folga;
  const k = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return [cx + dx * k, cy + dy * k];
}
// ponta da seta: duas perninhas de 14 px a ±28°
function ponta(x, y, ang, id) {
  const rnd = semente(`p${id}`), L = 14 + rnd() * 3, a = 0.49;
  const p = (s) => [x - Math.cos(ang + s * a) * L, y - Math.sin(ang + s * a) * L];
  const [ax, ay] = p(1), [bx, by] = p(-1);
  return `M${f1(ax)} ${f1(ay)} L${f1(x)} ${f1(y)} L${f1(bx)} ${f1(by)}`;
}

// Seta do elemento "de" até o elemento "para" (borda a borda), na direção da causa.
export function rabiscoSeta(de, para, id = '') {
  const [x0, y0] = borda(de, para.x + para.w / 2, para.y + para.h / 2);
  const [x1, y1] = borda(para, de.x + de.w / 2, de.y + de.h / 2);
  const ang = Math.atan2(y1 - y0, x1 - x0);
  return { corpo: rabiscoLinha(x0, y0, x1, y1, id, 0.1), ponta: ponta(x1, y1, ang, id) };
}

// Apontar: seta curta que chega ao elemento vindo do lado com mais espaço na área {w,h}.
export function rabiscoApontar(r, area, id = '') {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  // vem de cima (ou de baixo, sem espaço em cima) e meio de lado, e a ponta cai perto do meio da borda:
  // vindo da diagonal a ponta caía no canto e pisava no rótulo vizinho
  const daEsq = cx > area.w / 2;
  const L = Math.max(46, Math.min(90, Math.min(area.w, area.h) * 0.14));
  const deCima = r.y - L >= 6 || r.y + r.h + L > area.h - 6;
  const ox = cx + (daEsq ? -1 : 1) * Math.min(r.w * 0.35 + L * 0.5, L * 1.1), oy = deCima ? r.y - L : r.y + r.h + L;
  const [x1, y1] = borda(r, ox, oy, 6);
  const sx = Math.max(6, Math.min(area.w - 6, ox)), sy = Math.max(6, Math.min(area.h - 6, oy));
  return { corpo: rabiscoLinha(sx, sy, x1, y1, id, 0.12), ponta: ponta(x1, y1, Math.atan2(y1 - sy, x1 - sx), id) };
}

// Número numa bolinha no canto de cima à esquerda do elemento.
export function bolinhaNumero(r, area) {
  const raio = 17;
  return { cx: Math.max(raio + 2, Math.min(area.w - raio - 2, r.x - 4)), cy: Math.max(raio + 2, Math.min(area.h - raio - 2, r.y - 4)), raio };
}

// Onde escrever a etiqueta: acima do elemento se couber, senão abaixo; nunca fora da área.
// Devolve {x, y, ancora} (y = linha de base do texto de tamanho "px").
export function lugarDoTexto(r, area, largura, px = 24) {
  const x = Math.max(6, Math.min(area.w - largura - 6, r.x + r.w / 2 - largura / 2));
  const acima = r.y - FOLGA - 6;
  if (acima - px >= 4) return { x, y: acima, ancora: 'acima' };
  const abaixo = r.y + r.h + FOLGA + px + 4;
  if (abaixo <= area.h - 4) return { x, y: abaixo, ancora: 'abaixo' };
  return { x, y: Math.max(px + 4, Math.min(area.h - 6, r.y + r.h / 2 + px / 3)), ancora: 'dentro' };
}

// Buraco do "isolar": retângulo com folga, sem sair da área.
export function buraco(r, area, folga = FOLGA) {
  const x = Math.max(0, r.x - folga), y = Math.max(0, r.y - folga);
  return { x, y, w: Math.min(area.w, r.x + r.w + folga) - x, h: Math.min(area.h, r.y + r.h + folga) - y };
}

// Zoom de 1,5 a 2x no elemento, sem mostrar borda vazia e sem cortar o alvo: o alvo ampliado cabe em 62% da área
// (alvo grande = zoom menor; abaixo de 1,15x não vale a pena e não há zoom: devolve null).
// Devolve {escala, tx, ty} para transform: translate(tx,ty) scale(escala) com origem 0 0; o alvo vai para o meio
// até onde dá (encostado na borda, a imagem para na borda). ox/oy: o centro do alvo, para quem só quer saber onde é.
export const ZOOM_MINIMO = 1.15;
export const ZOOM_OCUPA = 0.62;
// coberto: px da área tapados embaixo por algo fora do palco (o balão da resposta); o alvo vai para o meio do que sobra.
export function zoomPara(r, area, escala = 1.75, coberto = 0) {
  const pedida = Math.max(1.5, Math.min(2, Number(escala) || 1.75));
  const hv = Math.max(area.h * 0.4, area.h - Math.max(0, Number(coberto) || 0));
  // o alvo ampliado ocupa no máximo 62% da área visível: sobra lugar para o círculo e a etiqueta em volta dele
  const cabe = Math.min((area.w * ZOOM_OCUPA) / Math.max(1, r.w), (hv * ZOOM_OCUPA) / Math.max(1, r.h));
  const s = Math.min(pedida, cabe);
  if (!(s >= ZOOM_MINIMO)) return null;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const tx = Math.max(area.w * (1 - s), Math.min(0, area.w / 2 - s * cx));
  // embaixo, o que fica atrás do balão pode ficar sem imagem (ninguém vê): o alvo sobe até o meio da parte visível
  const ty = Math.max(hv - s * area.h, Math.min(0, hv / 2 - s * cy));
  return { escala: +s.toFixed(3), tx: Math.round(tx), ty: Math.round(ty), ox: Math.max(0, Math.min(area.w, cx)), oy: Math.max(0, Math.min(area.h, cy)) };
}

// duração do traço de cada marca (ms); 0 com movimento reduzido
export function duracaoDa(marca, reduz) {
  if (reduz) return 0;
  if (marca.tipo === 'escrever') return Math.min(TEMPO.escreverMax, Math.max(300, String(marca.texto || '').length * TEMPO.escreverPorLetra));
  return TEMPO[marca.tipo] ?? 400;
}

// Atraso (ms) até a palavra-gatilho numa fala que ainda vai ser dita, a ~14 letras por segundo.
// Sem gatilho ou sem achar: 0 (aparece já).
export function atrasoDoGatilho(fala, gatilho, letrasPorSeg = 14) {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const g = norm(gatilho).trim();
  if (!g) return 0;
  const i = norm(fala).indexOf(g);
  if (i < 0) return 0;
  return Math.max(0, Math.round((i / letrasPorSeg) * 1000) - 100); // começa 100 ms antes da palavra
}

// a fala dela (transcrição do Live, acumulada) já chegou na palavra-gatilho?
export function gatilhoDito(textoAteAgora, gatilho) {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
  const g = norm(gatilho).trim();
  return !!g && norm(textoAteAgora).includes(g);
}
