// Peças de mangá do palco: retícula, linhas de ação e de foco, tira de papel rasgado, revelação da silhueta,
// corte diagonal, pincelada de tinta e papel picado. Tudo desenhado por código, determinístico por quadro.
// Regra de movimento: câmera em 30/s; desenho (linhas, papel) "em 2", 12 a 15 desenhos por segundo.
import { useEffect, useState } from 'react';
import { interpolate, useCurrentFrame, useVideoConfig, spring } from 'remotion';
import { ALTURA, COR, DISPLAY, LARGURA, TXT } from './tokens.js';
import { clamp, curva, useCena, useQuadro } from './comum.jsx';
import { EstadoVisual } from './desenhos.jsx';

export const acaso = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const semente = (t) => { let h = 7; for (const c of String(t || '')) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };

// Retícula: pontos em 45°, como a tela de mangá impressa.
export const reticula = (cor = 'rgba(10,14,26,.55)', passo = 12, raio = 2.6) => ({
  backgroundImage: `radial-gradient(${cor} ${raio}px, transparent ${raio + 0.6}px), radial-gradient(${cor} ${raio}px, transparent ${raio + 0.6}px)`,
  backgroundSize: `${passo}px ${passo}px`, backgroundPosition: `0 0, ${passo / 2}px ${passo / 2}px`,
});

// Traços curtos em volta de algo que acabou de aparecer. Vive só enquanto p sobe (uns 8 quadros).
export function LinhasAcao({ x, y, raio = 160, p = 1, n = 15, achata = 0.8, sem = 1 }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  if (reduz || p <= 0.02 || p >= 0.985) return null;
  const s = Math.floor(frame / 2) * 31 + sem;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} width="1" height="1">
      {Array.from({ length: n }, (_, i) => {
        const a = ((i + acaso(s + i) * 0.7) / n) * Math.PI * 2, r0 = raio * (0.82 + 0.5 * p + 0.16 * acaso(s + i * 3)), L = raio * (0.28 + 0.42 * acaso(s + i * 7)) * (1.1 - p), g = 0.018 + 0.03 * acaso(s + i * 5);
        const pt = (r, da) => `${(x + r * Math.cos(a + da)).toFixed(1)},${(y + r * achata * Math.sin(a + da)).toFixed(1)}`;
        return <polygon key={i} points={`${pt(r0, 0)} ${pt(r0 + L, g)} ${pt(r0 + L, -g)}`} fill={i % 3 ? COR.papel : COR.tinta} stroke={COR.tinta} strokeWidth={i % 3 ? 3 : 0} strokeLinejoin="round" />;
      })}
    </svg>
  );
}

// Linhas de foco na tela toda, apontando para (x, y).
export function LinhasFoco({ x = LARGURA / 2, y = ALTURA / 2, forca = 1, abertura = 0.62, cor = COR.tinta, n = 64 }) {
  const frame = useCurrentFrame();
  if (forca <= 0.01) return null;
  const s = Math.floor(frame / 2) * 17;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width={LARGURA} height={ALTURA}>
      {Array.from({ length: n }, (_, i) => {
        const a = ((i + acaso(s + i)) / n) * Math.PI * 2, r0 = LARGURA * (abertura + 0.22 * acaso(s + i * 3)) * (1.5 - 0.5 * forca) * 0.62, g = 0.008 + 0.022 * acaso(s + i * 5), R = 1100;
        return <polygon key={i} points={`${x + r0 * Math.cos(a)},${y + r0 * 0.66 * Math.sin(a)} ${x + R * Math.cos(a + g)},${y + R * Math.sin(a + g)} ${x + R * Math.cos(a - g)},${y + R * Math.sin(a - g)}`} fill={cor} opacity={0.92} />;
      })}
    </svg>
  );
}

// Borda rasgada nas pontas (polígono estável por texto).
function rasgo(sem) {
  const d = [], e = [], N = 7;
  for (let i = 0; i <= N; i++) { d.push(`calc(100% - ${(2 + 9 * acaso(sem + i)).toFixed(1)}px) ${((i / N) * 100).toFixed(1)}%`); e.push(`${(2 + 9 * acaso(sem + 40 + i)).toFixed(1)}px ${(100 - (i / N) * 100).toFixed(1)}%`); }
  return `polygon(${d.join(',')},${e.join(',')})`;
}
// Tira de papel com o rótulo. p = 0..1 desenrola da esquerda. estado: 'atual' | 'normal' | 'mudo'
export function Tira({ texto, p = 1, tamanho = TXT.tira, estado = 'normal', giro = null, cor = null, style }) {
  if (!texto) return null;
  const s = semente(texto), a = giro ?? (acaso(s) * 3 - 1.5);
  const fundo = cor || (estado === 'atual' ? COR.impacto : COR.papel);
  return (
    <div style={{ display: 'inline-block', transform: `rotate(${a.toFixed(2)}deg)`, filter: `${estado === 'mudo' ? 'saturate(.7) brightness(.84) ' : ''}drop-shadow(3px 5px 0 ${COR.tinta})`, clipPath: p < 1 ? `inset(-20% ${((1 - p) * 104).toFixed(1)}% -30% -5%)` : undefined, ...style }}>
      <div style={{ clipPath: rasgo(s), background: `linear-gradient(177deg, rgba(255,255,255,.22), rgba(255,255,255,0) 45%, rgba(60,30,0,.14)), ${fundo}`, color: COR.tinta, fontFamily: DISPLAY, fontSize: tamanho, lineHeight: 1.22,
        padding: `${Math.round(tamanho * 0.1)}px ${Math.round(tamanho * 0.52)}px ${Math.round(tamanho * 0.14)}px`, letterSpacing: '.012em', textTransform: 'uppercase', textAlign: 'center' }}>{texto}</div>
    </div>
  );
}

// Silhueta que se revela na palavra: antes, sombra em tinta com borda de papel (dá vontade de saber o que é);
// na palavra, 2 quadros de clarão e a cor entra em corte seco, já em movimento, com linhas de ação.
export function Revela({ id, tamanho, ativo = false, apagado = false, raio = null, fase = 0, children }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const d = Number.isFinite(q) ? frame - q : -1;
  const entrou = d >= 0;
  const k = !entrou ? 0 : reduz ? 1 : spring({ frame: d, fps, config: { damping: 13, stiffness: 190, mass: 0.7 }, durationInFrames: 16 });
  const vivo = reduz ? 0 : 1, lento = Math.floor(frame / 2) * 2;
  const deriva = vivo * Math.sin((lento + fase) / 26);
  const escala = !entrou ? 0.9 : (1.26 - 0.26 * k) * (ativo ? 1.06 : 1), giro = !entrou ? deriva * 1.2 : (1 - k) * -7 + deriva * (ativo ? 1.6 : 0.6);
  const mudo = interpolate(apagado ? 1 : 0, [0, 1], [0, 1]);
  return (
    <div style={{ position: 'relative', width: tamanho, height: tamanho }}>
      <LinhasAcao x={tamanho / 2} y={tamanho / 2} raio={raio || tamanho * 0.56} p={entrou && !reduz ? Math.min(1, (d + 0.5) / 9) : 0} sem={semente(id)} achata={0.95} />
      <div style={{ width: tamanho, height: tamanho, transform: `translateY(${(deriva * (ativo ? 5 : 2)).toFixed(1)}px) rotate(${giro.toFixed(2)}deg) scale(${escala.toFixed(3)})`, transformOrigin: '50% 62%' }}>
        <EstadoVisual.Provider value={{ modo: !entrou ? 'silhueta' : d < 2 && !reduz ? 'clarao' : 'cor', mudo }}>{children}</EstadoVisual.Provider>
      </div>
    </div>
  );
}

// Corte diagonal de quadro: a cena nova entra atrás de uma faixa de papel e tinta.
export function Corte({ children, lado = 1 }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const k = interpolate(frame + 1, [0, durationInFrames], [0, 1], { ...clamp, easing: curva('corte') });
  const x = LARGURA + 260 - (LARGURA + 560) * k, i = 150;
  const pts = (a, b) => `${a + i},-10 ${b + i},-10 ${b - i},${ALTURA + 10} ${a - i},${ALTURA + 10}`;
  const vira = lado < 0 ? 'scaleX(-1)' : undefined;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0, clipPath: lado < 0
        ? `polygon(0 0, ${LARGURA - x - i}px 0, ${LARGURA - x + i}px 100%, 0 100%)` : `polygon(${x + i}px 0, 101% 0, 101% 100%, ${x - i}px 100%)` }}>{children}</div>
      <svg style={{ position: 'absolute', left: 0, top: 0, transform: vira, pointerEvents: 'none' }} width={LARGURA} height={ALTURA}>
        <polygon points={pts(x - 74, x + 8)} fill={COR.tinta} /><polygon points={pts(x - 58, x - 26)} fill={COR.papel} /><polygon points={pts(x - 104, x - 92)} fill={COR.tinta} />
      </svg>
    </div>
  );
}

// Pincelada de tinta que cobre a tela inteira no meio (troca de bloco). Dura TINTA_Q quadros; o corte cai em TINTA_PICO.
export const TINTA_Q = 20, TINTA_PICO = 9;
export function Pincelada() {
  const frame = useCurrentFrame();
  const N = 6, h = ALTURA / N + 46;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width={LARGURA} height={ALTURA}>
      <g transform={`rotate(-7 ${LARGURA / 2} ${ALTURA / 2})`}>
        {Array.from({ length: N }, (_, i) => {
          const at = acaso(i + 3) * 2.5, f = (a, b) => interpolate(frame, [a, b], [0, 1], { ...clamp, easing: curva('corte') });
          const dir = -220 + (LARGURA + 520) * f(at, at + 6), esq = -260 + (LARGURA + 620) * f(11 + at, 17.5 + at);
          if (dir <= esq + 4) return null;
          const y = -60 + i * (ALTURA + 120) / N, R = 9, a = [], b = [];
          for (let j = 0; j <= R; j++) { a.push(`${dir + 90 * acaso(i * 11 + j) - 30 * (j % 2)},${y + (h * j) / R}`); b.unshift(`${esq - 120 * acaso(i * 7 + j) + 30 * (j % 2)},${y + (h * j) / R}`); }
          return <g key={i}><polygon points={[...a, ...b].join(' ')} fill={COR.tinta} />
            {[0.3, 0.62].map((v) => <line key={v} x1={Math.max(esq, dir - 420)} x2={dir - 30} y1={y + h * v} y2={y + h * v} stroke={COR.papel} strokeWidth={3} strokeDasharray="120 40 30 60" opacity={0.5} />)}</g>;
        })}
      </g>
    </svg>
  );
}

// Papel picado que cai girando. t em quadros; sozinho = com relógio próprio (palco pausado na pergunta).
// beiras: o papel fica nas laterais, sem passar por cima do texto do meio.
export function PapelPicado({ sozinho = false, beiras = false }) {
  const f = useCurrentFrame();
  const [r, setR] = useState(0);
  useEffect(() => {
    if (!sozinho) return undefined;
    const t0 = performance.now(); let id = 0;
    const passo = () => { const q = ((performance.now() - t0) / 1000) * 30; setR(q); if (q < 80) id = requestAnimationFrame(passo); };
    id = requestAnimationFrame(passo); return () => cancelAnimationFrame(id);
  }, [sozinho]);
  const t = Math.floor((sozinho ? r : f) / 2) * 2;
  if (t > 76) return null;
  const cores = [COR.papel, COR.impacto, COR.alerta, COR.agua, COR.papel];
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width={LARGURA} height={ALTURA}>
      {Array.from({ length: 64 }, (_, i) => {
        const lado = i % 2 ? 1 : -1, vx = lado * -(6 + 15 * acaso(i)) * (beiras ? 0.3 : 1), vy = -(19 + 13 * acaso(i + 90)), x0 = lado > 0 ? LARGURA + 20 : -20;
        const x = x0 + vx * t * (1 - t / 260), y = ALTURA * 0.86 + vy * t + 0.42 * t * t, vira = Math.cos(t * (0.16 + 0.2 * acaso(i + 7)) + i), w = 13 + 15 * acaso(i + 20);
        if (y > ALTURA + 40) return null;
        return <polygon key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(t * (4 + 9 * acaso(i + 50)) * lado).toFixed(0)}) scale(1 ${vira.toFixed(2)})`}
          points={`${-w},${-w * 0.5} ${w * 0.8},${-w * 0.62} ${w},${w * 0.5} ${-w * 0.7},${w * 0.6}`} fill={cores[i % 5]} stroke={COR.tinta} strokeWidth={3} strokeLinejoin="round" />;
      })}
    </svg>
  );
}
