// Peças comuns das cenas: contexto, entradas sincronizadas, câmera viva, manchete em dois níveis,
// seta de fluxo, balão de quadrinho, placa de rótulo, brilhos, marcador e imagem da aula.
// Linguagem visual: tirada de vídeos de referência:
// ilustração cheia por ideia, contorno grosso chapado, manchete kicker + palavra enorme, câmera sempre viva.
import { createContext, useContext } from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { APAGADO, COR, CURVAS, FONTE, MANCHETE, MARGEM, MOLAS, PUNCH, Q, TRACO, TRACO_GROSSO, TXT, textoSobre } from './tokens.js';
import { Cenario } from './cenas/cenario.jsx';

export const CenaCtx = createContext({ entradas: {}, reduz: false, base: '', cena: null, respostas: {} });
export const useCena = () => useContext(CenaCtx);

export const curva = (nome) => Easing.bezier(...CURVAS[nome]);
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
export const lista = (v) => (Array.isArray(v) ? v : []);

// Progresso 0..1 entre dois quadros com uma curva.
export function prog(frame, inicio, dur, nome = 'saida') {
  if (!Number.isFinite(inicio)) return 0;
  return interpolate(frame, [inicio, inicio + Math.max(1, dur)], [0, 1], { ...clamp, easing: curva(nome) });
}

// Duração da cena em quadros (a Sequence visual pode durar mais por causa da ponte).
export function useDurCena() {
  const { cena } = useCena();
  const { durationInFrames } = useVideoConfig();
  return cena?.dur || durationInFrames;
}

// Quadro de entrada de um elemento (Infinity = nunca entra).
export function useQuadro(id) {
  const { entradas } = useCena();
  return entradas?.[id] ?? Infinity;
}

function entradaDe(frame, fps, reduz, ini, dur, mola) {
  if (!Number.isFinite(ini) || frame < ini) return 0;
  if (reduz) return interpolate(frame, [ini, ini + Q.reduz], [0, 1], clamp);
  if (MOLAS[mola]) return spring({ frame: frame - ini, fps, config: MOLAS[mola], durationInFrames: dur });
  return prog(frame, ini, dur, mola);
}

// Progresso de entrada de um elemento. mola 'calma' (sem quique), 'pop' ou uma curva.
// Com reduzMovimento: só fade de 83 ms (3 quadros).
export function useEntrada(id, { dur = Q.entrada, mola = 'calma', atraso = 0 } = {}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  return entradaDe(frame, fps, reduz, useQuadro(id) + atraso, dur, mola);
}

// Entrada a partir de um quadro qualquer (não de um id).
export function useEntradaEm(ini, { dur = Q.entrada, mola = 'calma' } = {}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  return entradaDe(frame, fps, reduz, ini, dur, mola);
}

// Id do elemento "atual" (o último que já entrou) dentro de uma lista de ids.
export function useAtivo(ids) {
  const frame = useCurrentFrame();
  const { entradas } = useCena();
  let ativo = null, melhor = -1;
  for (const id of ids) { const q = entradas?.[id]; if (q != null && frame >= q && q >= melhor) { melhor = q; ativo = id; } }
  return ativo;
}

// Quadro-resumo: nos últimos 30 q da cena tudo volta a 100% (nada apagado no fim).
export function useResumo() {
  const frame = useCurrentFrame();
  const dur = useDurCena();
  return frame >= dur - 30;
}

// Opacidade de sinalização: atual 1, já explicado APAGADO, ainda não entrou 0 (usa a entrada).
export const opSinal = (entrada, ehAtivo, apagado = APAGADO) => entrada * (ehAtivo ? 1 : apagado);

// Alvo das marcas da S✰phia: todo elemento mirável leva data-alvo="<id>"
// (os mesmos ids de alvosDaCena em lib/aula-formato.js).
export function Alvo({ id, style, children, ...resto }) {
  return <div data-alvo={id} style={style} {...resto}>{children}</div>;
}

// ---------- câmera ----------
// Batidas da câmera na cena (vídeos de referência: um plano novo a cada frase ou 2–4 s):
// - cada {mostra} fecha o plano (punch-in até PUNCH, ~1,08);
// - cada fala nova abre (1,00); cada frase nova dentro da fala troca de plano (fecha se estava aberto e vice-versa);
// - sem nada novo por 3,5 s, troca de plano sozinha.
// Cada batida fechada leva um pan leve (até ±14 px), alternando o lado. Devolve [{q, escala, dx, dy}].
const PANS = [[0, 0], [14, -6], [-14, 5], [10, 7], [-10, -7], [6, -8]];
export function batidasDaCena(cena, dur, punch = PUNCH) {
  const ev = [{ q: 0, escala: 1 }];
  const ini = cena?.inicio || 0;
  for (const f of cena?.falas || []) {
    ev.push({ q: Math.max(0, (f.f0 ?? 0) - ini), escala: 1, fala: true });
    const ws = f.palavras || [];
    for (let k = 1; k < ws.length; k++) {
      if (/[.!?…]["”)]*$/.test(ws[k - 1].w || '')) ev.push({ q: Math.max(0, Math.round((ws[k].t0 || 0) * 30)), alterna: true });
    }
  }
  for (const q of Object.values(cena?.entradas || {})) if (Number.isFinite(q) && q > 0) ev.push({ q, escala: punch });
  ev.sort((a, b) => a.q - b.q || (a.fala ? -1 : b.fala ? 1 : a.alterna ? -1 : 1));
  const out = [];
  const troca = (e) => (e.escala > 1 ? 1 : punch);
  for (const e0 of ev) {
    const ult = out[out.length - 1];
    const e = e0.alterna ? { ...e0, escala: ult ? troca(ult) : punch } : e0;
    if (ult && e.q - ult.q < 8) { out[out.length - 1] = { ...e, q: ult.q }; continue; } // eventos colados: vale o último
    while (out.length && e.q - out[out.length - 1].q > Q.batidaMax) {
      const a = out[out.length - 1];
      out.push({ q: a.q + Q.batidaMax, escala: troca(a) });
    }
    out.push(e);
  }
  const fim = Math.max(1, dur || 0);
  while (out.length && fim - out[out.length - 1].q > Q.batidaMax + 30) { const a = out[out.length - 1]; out.push({ q: a.q + Q.batidaMax, escala: troca(a) }); }
  return out.map((b, i) => {
    const [px, py] = PANS[i % PANS.length];
    const f = punch > 1 ? (b.escala - 1) / (punch - 1) : 0;
    return { q: b.q, escala: b.escala, dx: px * f, dy: py * f };
  });
}
function planoBatida(batidas, frame, fps) {
  let i = 0;
  for (let k = 0; k < batidas.length; k++) if (batidas[k].q <= frame) i = k;
  const atual = batidas[i], antes = batidas[i - 1] || atual;
  const k = spring({ frame: frame - atual.q, fps, config: { damping: 18, stiffness: 150, mass: 0.8 }, durationInFrames: Q.batida + 4 });
  const mix = (a, b) => a + (b - a) * k;
  return { s: mix(antes.escala, atual.escala), dx: mix(antes.dx, atual.dx), dy: mix(antes.dy, atual.dy) };
}

// Plano de câmera da cena que muda em quadros marcados: eventos [{q, s, x, y}] (q em ordem). Mola entre o plano
// anterior e o atual a partir do quadro da troca (sem pulo). Com reduz: corte seco.
export function usePlano(eventos) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const ev = eventos.filter((e) => Number.isFinite(e.q)).sort((a, b) => a.q - b.q);
  let i = 0;
  for (let k = 0; k < ev.length; k++) if (ev[k].q <= frame) i = k;
  const atual = ev[i] || { s: 1, x: 640, y: 360 }, antes = ev[i - 1] || atual;
  const k = reduz ? 1 : spring({ frame: frame - (atual.q || 0), fps, config: { damping: 22, stiffness: 90, mass: 1 }, durationInFrames: 24 });
  const mix = (a, b) => a + (b - a) * k;
  return { s: mix(antes.s, atual.s), x: mix(antes.x, atual.x), y: mix(antes.y, atual.y) };
}

// Quadro (relativo à cena) em que uma palavra (ou frase curta) é dita pela 1ª vez. Infinity se não aparece.
export function useQuadroDaPalavra(gatilho) {
  const { cena } = useCena();
  if (!gatilho || !cena) return Infinity;
  const alvo = String(gatilho).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean);
  const ws = (cena.falas || []).flatMap((f) => f.palavras || []);
  const norm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ºª]/g, '');
  for (let i = 0; i + alvo.length <= ws.length; i++) {
    if (alvo.every((a, k) => norm(ws[i + k].w).startsWith(a))) return Math.round((ws[i].t0 || 0) * 30);
  }
  return Infinity;
}

// Câmera viva: o cenário anda em paralaxe (fundo devagar, frente mais rápido) e empurra devagar;
// o conteúdo entra com um "empurrão" e, a cada frase ou elemento novo, a câmera dá um punch-in com pan leve.
// entrada: 'empurra' (de perto para o plano), 'desliza' (vem da direita), 'sobe' (vem de baixo), 'nenhuma'.
// punch: escala máxima das batidas (1 = sem batidas). Conteúdo crítico fica entre y 27 e 693 (cabe no punch de 1,08).
// plano: {s, x, y} controlado pela cena (zoom num ponto da composição); soma ao punch.
export function Camera({ children, cenario = 'ceu', foco = null, escala = 1, entrada = 'empurra', deriva = 1, punch = PUNCH, plano = null, hud = null, semFundo = false }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = useDurCena();
  const { reduz, cena } = useCena();
  const fundo = semFundo ? null : cena?.def?.fundo ?? cena?.props?.fundo ?? null;
  const k = reduz ? 1 : spring({ frame, fps, config: MOLAS.calma, durationInFrames: 18 });
  const fx = foco ? foco.x * 100 : 50, fy = foco ? foco.y * 100 : 50;
  let tr = '';
  if (!reduz) {
    if (entrada === 'empurra') tr = `scale(${1.06 - 0.06 * k})`;
    else if (entrada === 'desliza') tr = `translateX(${(1 - k) * 120}px)`;
    else if (entrada === 'sobe') tr = `translateY(${(1 - k) * 90}px)`;
  }
  const op = interpolate(frame, [0, reduz ? Q.reduz : 5], [0, 1], clamp);
  const t = reduz ? 0 : interpolate(frame, [0, Math.max(1, dur)], [0, 1], clamp) * deriva;
  const b = reduz || !cena || punch <= 1 ? { s: 1, dx: 0, dy: 0 } : planoBatida(batidasDaCena(cena, dur, punch), frame, fps);
  if (b.s !== 1 || b.dx || b.dy) tr = `${tr} translate(${b.dx.toFixed(2)}px, ${b.dy.toFixed(2)}px) scale(${b.s.toFixed(4)})`;
  // plano da cena: zoom em volta de (x, y) da composição, sem mostrar borda (s >= 1 e ponto dentro do quadro)
  const pl = plano && !reduz ? `translate(${(plano.x * (1 - plano.s)).toFixed(2)}px, ${(plano.y * (1 - plano.s)).toFixed(2)}px) scale(${plano.s.toFixed(4)})` : '';
  return (
    <AbsoluteFill style={{ background: COR.noite, overflow: 'hidden', fontFamily: FONTE, color: COR.tinta }}>
      <Cenario nome={cenario} fundo={fundo} t={t} entrada={k} reduz={reduz} />
      <AbsoluteFill style={{ transform: `${tr} scale(${escala})`, transformOrigin: foco ? `${fx}% ${fy}%` : '50% 50%', opacity: op }}>
        {pl ? <AbsoluteFill style={{ transform: pl, transformOrigin: '0 0' }}>{children}</AbsoluteFill> : children}
        {hud}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ---------- lugar marcado ----------
// "Fantasma" de um elemento que ainda vai entrar: contorno tracejado em giz sobre um véu escuro. A cena nunca
// começa vazia (o olho já sabe onde as coisas vão aparecer) e some no quadro em que o elemento entra.
export function Fantasma({ id, x, y, w, h, raio = 24, texto = null }) {
  const frame = useCurrentFrame();
  const q = useQuadro(id);
  if (Number.isFinite(q) && frame >= q) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, boxSizing: 'border-box', borderRadius: raio, border: `7px dashed ${COR.giz}`,
      background: 'rgba(10,23,40,.5)', opacity: 0.7, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
      fontSize: Math.min(110, h * 0.5), fontWeight: 900, ...estiloContorno(7, COR.giz) }}>{texto}</div>
  );
}

// ---------- texto com contorno ----------
// Letra clara com contorno escuro grosso por fora (paint-order) e sombra dura: lê em qualquer fundo.
export function estiloContorno(contorno = MANCHETE.contorno, cor = COR.giz) {
  return {
    color: cor, WebkitTextStroke: `${contorno}px ${COR.tinta}`, paintOrder: 'stroke fill',
    textShadow: `0 ${Math.round(contorno * 0.5)}px 0 ${COR.tinta}`,
  };
}

// Manchete em dois níveis: kicker pequeno (caixa alta, amarelo) + palavra-chave enorme, pesada, com contorno.
// cor: cor de impacto da palavra (nome em COR, como 'giz', 'impacto', 'alerta', 'certo', ou #hex).
// id: data-alvo da manchete (padrão 'titulo').
export function Manchete({ kicker, palavra, cor = 'giz', id = 'titulo', alinhar = 'center', x = MARGEM, w = null, topo = MANCHETE.topo,
  q = 0, tamanho = null, style }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  if (!kicker && !palavra) return null;
  const pal = String(palavra || '').toUpperCase();
  const tam = tamanho || (pal.length > 12 ? MANCHETE.palavraLonga : MANCHETE.palavra);
  const kk = reduz ? (frame >= q ? 1 : 0) : prog(frame, q, 8, 'saida');
  const kp = frame < q + 3 ? 0 : reduz ? 1 : spring({ frame: frame - q - 3, fps, config: MOLAS.pop, durationInFrames: 14 });
  const largura = w ?? 1280 - 2 * x;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x, top: topo, width: largura, textAlign: alinhar, lineHeight: 1, pointerEvents: 'none', ...style }}>
      {kicker && (
        <div style={{ fontSize: MANCHETE.kicker, fontWeight: 900, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 8,
          ...estiloContorno(MANCHETE.contornoKicker, COR.impacto), opacity: kk, transform: `translateY(${(1 - kk) * -12}px)` }}>{kicker}</div>
      )}
      {pal && (
        <div style={{ fontSize: tam, fontWeight: MANCHETE.peso, letterSpacing: '-0.005em', lineHeight: 1.0,
          ...estiloContorno(MANCHETE.contorno, COR[cor] || cor), opacity: Math.min(1, kp * 1.6),
          transform: `scale(${reduz ? 1 : 0.7 + 0.3 * kp})`, transformOrigin: alinhar === 'left' ? '0% 60%' : '50% 60%' }}>{pal}</div>
      )}
    </Alvo>
  );
}

// Título curto vira manchete (kicker opcional).
export function TituloCena({ texto, kicker, cor }) {
  if (!texto && !kicker) return null;
  return <Manchete kicker={kicker} palavra={texto} cor={cor} tamanho={String(texto || '').length > 16 ? 60 : 76} />;
}

// Placa de rótulo (tinta com letra giz e contorno grosso), presa a um objeto.
export function Placa({ texto, ativo = false, cor = COR.tinta, tamanho = TXT.rotulo + 2, style }) {
  if (!texto) return null;
  return (
    <div style={{ display: 'inline-block', padding: '6px 18px 8px', background: cor, color: textoSobre(cor, COR.giz), border: `${TRACO}px solid ${COR.tinta}`,
      borderRadius: 12, fontSize: tamanho, fontWeight: 900, letterSpacing: '0.02em', lineHeight: 1.1, textTransform: 'uppercase', whiteSpace: 'nowrap',
      boxShadow: `0 5px 0 ${COR.tinta}${ativo ? `, 0 0 0 5px ${COR.impacto}, 0 5px 0 5px ${COR.impacto}` : ''}`, ...style }}>{texto}</div>
  );
}

// Caixa "pintada": preenchimento chapado e contorno em tinta. A cor do texto se ajusta para continuar legível.
export function Caixa({ x, y, w, h, fundo = COR.tela, borda = COR.tinta, raio = 0, style, children, alvo }) {
  return (
    <div data-alvo={alvo} style={{ position: 'absolute', left: x, top: y, width: w, height: h, background: fundo, border: `${TRACO}px solid ${borda}`,
      borderRadius: raio, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...style, color: textoSobre(fundo, style?.color) }}>
      {children}
    </div>
  );
}

// ---------- seta de fluxo ----------
export function pontoQ(x1, y1, cx, cy, x2, y2, t) {
  const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
  return { x: a * x1 + b * cx + c * x2, y: a * y1 + b * cy + c * y2 };
}

// Seta gorda de desenho animado (corpo claro com contorno em tinta), desenhada por p = 0..1.
// bola = 0..1 põe um pacote correndo na seta. alvo = data-alvo (caixa invisível em volta da seta).
export function SetaFluxo({ x1, y1, x2, y2, p, curvaY = 0, cor = COR.fluxo, grossura = 22, rotulo, rotuloY = -60, bola = null, alvo, opacidade = 1 }) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + curvaY;
  const caixa = { left: Math.min(x1, x2) - 20, top: Math.min(y1, y2, cy) - 30, width: Math.abs(x2 - x1) + 40, height: Math.abs(y2 - y1) + Math.abs(curvaY) / 2 + 60 };
  if (p <= 0) return alvo ? <div data-alvo={alvo} style={{ position: 'absolute', ...caixa, pointerEvents: 'none' }} /> : null;
  const N = 24, pts = [];
  const tFim = Math.max(0.02, Math.min(1, p));
  for (let i = 0; i <= N; i++) pts.push(pontoQ(x1, y1, cx, cy, x2, y2, (tFim * i) / N));
  const fim = pts[N], antes = pts[N - 1];
  const ang = Math.atan2(fim.y - antes.y, fim.x - antes.x);
  const cabeca = grossura * 1.2;
  const base = { x: fim.x - cabeca * Math.cos(ang), y: fim.y - cabeca * Math.sin(ang) };
  const corpo = [...pts.slice(0, N).filter((q) => Math.hypot(q.x - x1, q.y - y1) < Math.hypot(base.x - x1, base.y - y1)), base].map((q) => `${q.x},${q.y}`).join(' ');
  const perp = ang + Math.PI / 2;
  const ponta = [
    [fim.x + 4 * Math.cos(ang), fim.y + 4 * Math.sin(ang)],
    [base.x + cabeca * Math.cos(perp), base.y + cabeca * Math.sin(perp)],
    [base.x - cabeca * Math.cos(perp), base.y - cabeca * Math.sin(perp)],
  ].map((v) => v.join(',')).join(' ');
  const bp = bola != null && bola > 0 && bola < 1 ? pontoQ(x1, y1, cx, cy, x2, y2, bola) : null;
  const meio = pontoQ(x1, y1, cx, cy, x2, y2, 0.5);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: opacidade, pointerEvents: 'none' }}>
      {alvo && <div data-alvo={alvo} style={{ position: 'absolute', ...caixa }} />}
      <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width="1280" height="720">
        <polyline points={corpo} fill="none" stroke={COR.tinta} strokeWidth={grossura + 2 * TRACO_GROSSO} strokeLinecap="round" strokeLinejoin="round" />
        <polygon points={ponta} fill={COR.tinta} stroke={COR.tinta} strokeWidth={TRACO_GROSSO * 2} strokeLinejoin="round" />
        <polyline points={corpo} fill="none" stroke={cor} strokeWidth={grossura} strokeLinecap="round" strokeLinejoin="round" />
        <polygon points={ponta} fill={cor} />
        {bp && (<g>
          <circle cx={bp.x} cy={bp.y} r={grossura * 0.9} fill={COR.impacto} stroke={COR.tinta} strokeWidth={TRACO_GROSSO} />
          <circle cx={bp.x - grossura * 0.28} cy={bp.y - grossura * 0.3} r={grossura * 0.22} fill={COR.giz} opacity={0.85} />
        </g>)}
      </svg>
      {rotulo && p > 0.6 && (
        <div style={{ position: 'absolute', left: meio.x - 170, top: meio.y + rotuloY, width: 340, textAlign: 'center',
          fontSize: TXT.rotulo, fontWeight: 900, textTransform: 'uppercase', lineHeight: 1.05, ...estiloContorno(7, COR.giz), opacity: Math.min(1, (p - 0.6) * 2.5) }}>{rotulo}</div>
      )}
    </div>
  );
}

// Seta mais fina (compatibilidade).
export function Seta(props) { return <SetaFluxo grossura={12} {...props} />; }

// ---------- balão de quadrinho ----------
// Balão de fala com rabicho saindo da borda de baixo. rabo = {x, dx, dy}: o rabicho nasce em x (px a partir
// da esquerda do balão) e a ponta fica em (x + dx, fundo do balão + dy). p = 0..1 (pop a partir da ponta).
export function Balao({ x, y, w, children, rabo = null, p = 1, cor = COR.papel, tamanho = TXT.corpo, alvo, style }) {
  const s = 0.55 + 0.45 * Math.min(1.06, Math.max(0, p));
  const ox = rabo ? rabo.x + rabo.dx : w / 2;
  return (
    <div data-alvo={alvo} style={{ position: 'absolute', left: x, top: y, width: w, transform: `scale(${s})`, transformOrigin: `${ox}px 100%`,
      opacity: p <= 0 ? 0 : Math.min(1, p * 1.5), ...style }}>
      <div style={{ position: 'relative', background: cor, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 34, padding: '16px 28px 18px', boxShadow: `0 7px 0 ${COR.tinta}`,
        fontSize: tamanho, fontWeight: 800, lineHeight: 1.2, color: COR.tinta, textAlign: 'center' }}>
        {children}
        {rabo && (
          <svg style={{ position: 'absolute', left: -TRACO_GROSSO, bottom: -TRACO_GROSSO, overflow: 'visible', pointerEvents: 'none' }} width="1" height="1">
            <path d={`M ${rabo.x} -2 L ${rabo.x + rabo.dx} ${rabo.dy} L ${rabo.x + 54} -2`} fill={cor} stroke={COR.tinta} strokeWidth={TRACO_GROSSO} strokeLinejoin="round" />
            <rect x={rabo.x + 4} y={-TRACO_GROSSO - 8} width={46} height={TRACO_GROSSO + 8} fill={cor} />
          </svg>
        )}
      </div>
    </div>
  );
}

// ---------- brilhos ----------
// Estrelinhas de 4 pontas em volta de um ponto; respiram devagar (nada pisca).
export function Brilhos({ x, y, raio = 160, n = 4, p = 1, cor = COR.impacto }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  if (p <= 0) return null;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} width="1" height="1">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + 0.6;
        const bx = x + raio * Math.cos(a), by = y + raio * 0.8 * Math.sin(a);
        const s = (14 + (i % 2) * 8) * Math.min(1, p) * (reduz ? 1 : 0.85 + 0.15 * Math.sin(frame / 20 + i));
        return <path key={i} d={`M ${bx} ${by - s} Q ${bx} ${by} ${bx + s} ${by} Q ${bx} ${by} ${bx} ${by + s} Q ${bx} ${by} ${bx - s} ${by} Q ${bx} ${by} ${bx} ${by - s} Z`}
          fill={cor} stroke={COR.tinta} strokeWidth={3} strokeLinejoin="round" />;
      })}
    </svg>
  );
}

// Traço de marcador âmbar atrás do texto (p = 0..1), como o realce do Paint.
export function Marcador({ p, cor = COR.marca, children }) {
  return (
    <span style={{ padding: '0 6px', backgroundImage: `linear-gradient(transparent 52%, ${cor} 52%, ${cor} 92%, transparent 92%)`,
      backgroundRepeat: 'no-repeat', backgroundSize: `${Math.max(0, Math.min(1, p)) * 100}% 100%`, WebkitBoxDecorationBreak: 'clone', boxDecorationBreak: 'clone' }}>
      {children}
    </span>
  );
}

// Imagem da aula (relativa à pasta da aula).
export function urlDaAula(base, arquivo) {
  if (!arquivo) return null;
  if (/^(file|blob|data|https?):/i.test(arquivo)) return arquivo;
  try { return new URL(String(arquivo).replace(/^\.?\//, ''), base || undefined).href; } catch { return arquivo; }
}

export function ImagemAula({ arquivo, w, h, alt = '' }) {
  const { base } = useCena();
  const src = urlDaAula(base, arquivo);
  if (!src) return null;
  return <Img src={src} alt={alt} style={{ width: w, height: h, objectFit: 'contain' }} />;
}

// "Vida": o objeto herói sobe e desce devagar. Zero com reduz.
export function useFlutua(amp = 6, periodo = 70, fase = 0) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  return reduz ? 0 : amp * Math.sin(((frame + fase) / periodo) * Math.PI * 2);
}
