// Desenhos vetoriais no estilo cartoon chapado dos vídeos de referência: cor chapada, contorno grosso em tinta,
// luz de cima-esquerda (faixa de brilho), personagens simples com rosto. viewBox 120×120: o traço engrossa
// junto com o tamanho (em 300 px vira ~10 px, como nos vídeos).
// Uso: <Desenho nome="geladeira" tamanho={280} />. Nome desconhecido desenha uma moldura vazia com "?".
// "boneco", "boneco-feliz", "boneco-cansado", "boneco-surpreso", "boneco-bravo": bonequinho que reage ao fato.
import { Img } from 'remotion';
import { COR, TRACO } from './tokens.js';
import { proporcaoDoIcone, urlDoIcone } from './cenas/cenario.jsx';

const S = { stroke: COR.tinta, strokeWidth: TRACO, strokeLinejoin: 'round', strokeLinecap: 'round' };
const LUZ = { fill: COR.giz, opacity: 0.4 };

// Rostinho (olhos + boca) centrado em (cx, cy). humor: feliz, cansado, surpreso, bravo, neutro.
function Rosto({ cx, cy, s = 1, humor = 'feliz' }) {
  const o = 7 * s, r = 3.2 * s;
  const olhos = humor === 'cansado'
    ? <><path d={`M ${cx - o - 4 * s} ${cy} q ${4 * s} ${3 * s} ${8 * s} 0`} fill="none" {...S} strokeWidth={3} /><path d={`M ${cx + o - 4 * s} ${cy} q ${4 * s} ${3 * s} ${8 * s} 0`} fill="none" {...S} strokeWidth={3} /></>
    : humor === 'bravo'
      ? <><circle cx={cx - o} cy={cy + 1} r={r} fill={COR.tinta} /><circle cx={cx + o} cy={cy + 1} r={r} fill={COR.tinta} />
        <path d={`M ${cx - o - 5 * s} ${cy - 7 * s} L ${cx - o + 4 * s} ${cy - 4 * s} M ${cx + o + 5 * s} ${cy - 7 * s} L ${cx + o - 4 * s} ${cy - 4 * s}`} {...S} strokeWidth={3} /></>
      : <><circle cx={cx - o} cy={cy} r={humor === 'surpreso' ? r * 1.3 : r} fill={COR.tinta} /><circle cx={cx + o} cy={cy} r={humor === 'surpreso' ? r * 1.3 : r} fill={COR.tinta} /></>;
  const boca = {
    feliz: <path d={`M ${cx - 7 * s} ${cy + 8 * s} q ${7 * s} ${8 * s} ${14 * s} 0`} fill={COR.perigo} {...S} strokeWidth={3} />,
    cansado: <path d={`M ${cx - 6 * s} ${cy + 11 * s} q ${6 * s} ${-4 * s} ${12 * s} 0`} fill="none" {...S} strokeWidth={3} />,
    surpreso: <ellipse cx={cx} cy={cy + 11 * s} rx={4 * s} ry={5 * s} fill={COR.perigo} {...S} strokeWidth={3} />,
    bravo: <path d={`M ${cx - 7 * s} ${cy + 12 * s} q ${7 * s} ${-6 * s} ${14 * s} 0`} fill="none" {...S} strokeWidth={3} />,
    neutro: <line x1={cx - 6 * s} y1={cy + 10 * s} x2={cx + 6 * s} y2={cy + 10 * s} {...S} strokeWidth={3} />,
  }[humor] || null;
  return <g>{olhos}{boca}</g>;
}

function Boneco({ humor = 'feliz' }) {
  return (<>
    <path d="M48 76 L40 112 M72 76 L80 112" fill="none" {...S} strokeWidth={TRACO + 1} />
    <path d="M44 64 L24 84 M76 64 L96 50" fill="none" {...S} strokeWidth={TRACO + 1} />
    <ellipse cx="60" cy="70" rx="20" ry="24" fill={COR.azulClaro} {...S} />
    <circle cx="66" cy="64" r="5" fill={COR.perigo} {...S} strokeWidth={2} />
    <circle cx="60" cy="30" r="22" fill={COR.pele} {...S} />
    <path d="M38 28 Q40 6 60 8 Q82 6 82 28 Q72 18 60 20 Q48 18 38 28 Z" fill={COR.castanho} {...S} />
    <Rosto cx={60} cy={32} s={0.9} humor={humor} />
    {humor === 'cansado' && <path d="M86 26 q6 8 0 12 q-6 -4 0 -12 Z" fill={COR.fluxo} {...S} strokeWidth={2.5} />}
  </>);
}

const D = {
  bancada: () => (<>
    <rect x="6" y="64" width="108" height="14" fill={COR.madeira} {...S} />
    <rect x="14" y="78" width="12" height="36" fill={COR.madeiraEscura} {...S} />
    <rect x="94" y="78" width="12" height="36" fill={COR.madeiraEscura} {...S} />
    <rect x="16" y="52" width="46" height="12" rx="3" fill={COR.ambarClaro} {...S} />
    <circle cx="76" cy="50" r="13" fill={COR.alerta} {...S} />
    <path d="M76 37 q4 -6 9 -4" fill="none" {...S} strokeWidth={3} />
    <path d="M94 64 L100 34 L108 64 Z" fill={COR.gramaLuz} {...S} />
    <rect x="10" y="66" width="60" height="4" rx="2" {...LUZ} />
  </>),
  geladeira: () => (<>
    <rect x="28" y="6" width="64" height="108" rx="8" fill={COR.ceuClaro} {...S} />
    <line x1="28" y1="44" x2="92" y2="44" {...S} />
    <line x1="80" y1="20" x2="80" y2="34" {...S} strokeWidth={TRACO + 2} />
    <line x1="80" y1="56" x2="80" y2="80" {...S} strokeWidth={TRACO + 2} />
    <rect x="34" y="12" width="8" height="26" rx="3" {...LUZ} />
    <rect x="34" y="50" width="8" height="56" rx="3" {...LUZ} />
    <circle cx="50" cy="66" r="6" fill={COR.alerta} {...S} strokeWidth={2.5} />
    <rect x="32" y="112" width="10" height="6" fill={COR.tinta} /><rect x="78" y="112" width="10" height="6" fill={COR.tinta} />
  </>),
  mercado: () => (<>
    <rect x="12" y="46" width="96" height="66" fill={COR.papel} {...S} />
    <path d="M6 46 L18 18 L102 18 L114 46 Z" fill={COR.alerta} {...S} />
    <path d="M30 18 L26 46 M46 18 L44 46 M62 18 L62 46 M78 18 L80 46 M94 18 L98 46" {...S} fill="none" />
    <path d="M18 18 L30 18 L26 46 L8 46 Z M46 18 L62 18 L62 46 L44 46 Z M78 18 L94 18 L98 46 L80 46 Z" fill={COR.giz} opacity="0.55" />
    <rect x="48" y="72" width="26" height="40" fill={COR.ceu} {...S} />
    <rect x="20" y="60" width="20" height="18" fill={COR.ceuClaro} {...S} />
    <rect x="82" y="60" width="20" height="18" fill={COR.ceuClaro} {...S} />
    <rect x="34" y="4" width="52" height="14" rx="3" fill={COR.impacto} {...S} />
  </>),
  cpu: () => (<>
    {[34, 50, 66, 82].map((v) => (<g key={v}>
      <line x1={v} y1="22" x2={v} y2="8" {...S} /><line x1={v} y1="98" x2={v} y2="112" {...S} />
      <line x1="22" y1={v} x2="8" y2={v} {...S} /><line x1="98" y1={v} x2="112" y2={v} {...S} />
    </g>))}
    <rect x="22" y="22" width="76" height="76" rx="8" fill={COR.azulClaro} {...S} />
    <rect x="30" y="30" width="60" height="60" rx="5" fill={COR.fluxo} {...S} />
    <rect x="34" y="34" width="22" height="8" rx="3" {...LUZ} />
    <Rosto cx={60} cy={58} s={1.1} humor="feliz" />
  </>),
  cache: () => (<>
    <rect x="16" y="34" width="88" height="62" rx="6" fill={COR.impacto} {...S} />
    <rect x="16" y="22" width="88" height="16" rx="4" fill={COR.ambar} {...S} />
    <rect x="46" y="54" width="28" height="10" rx="5" fill={COR.tinta} />
    <path d="M58 72 L50 88 L60 86 L54 104" fill="none" stroke={COR.alerta} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    <rect x="22" y="40" width="30" height="8" rx="3" {...LUZ} />
  </>),
  ram: () => (<>
    <rect x="6" y="38" width="108" height="44" rx="3" fill={COR.grama} {...S} />
    {[16, 42, 68, 94].map((x) => <rect key={x} x={x - 2} y="46" width="16" height="24" rx="2" fill={COR.tinta} />)}
    <path d="M6 82 L6 94 L114 94 L114 82" fill={COR.impacto} {...S} />
    {[14, 26, 38, 50, 70, 82, 94, 106].map((x) => <line key={x} x1={x} y1="84" x2={x} y2="94" stroke={COR.tinta} strokeWidth={2} />)}
    <rect x="12" y="42" width="40" height="4" rx="2" {...LUZ} />
  </>),
  ssd: () => (<>
    <rect x="10" y="26" width="100" height="68" rx="8" fill={COR.face} {...S} />
    <rect x="22" y="38" width="52" height="22" rx="3" fill={COR.azul} {...S} />
    <circle cx="94" cy="80" r="6" fill={COR.certo} {...S} />
    <rect x="16" y="30" width="44" height="5" rx="2" {...LUZ} />
  </>),
  nuvem: () => (<>
    <path d="M28 90 Q6 90 10 68 Q12 50 32 52 Q34 28 58 30 Q80 18 90 44 Q114 44 110 70 Q108 90 88 90 Z" fill={COR.ceuClaro} {...S} />
    <path d="M30 58 Q36 40 56 40" fill="none" stroke={COR.giz} strokeWidth={5} strokeLinecap="round" opacity="0.6" />
  </>),
  globo: () => (<>
    <circle cx="60" cy="60" r="48" fill={COR.agua} {...S} />
    <path d="M30 30 Q44 26 50 40 Q44 54 30 50 Q22 40 30 30 Z M66 56 Q86 50 92 66 Q84 86 70 84 Q60 70 66 56 Z M58 14 Q70 18 66 28 Q56 26 58 14 Z" fill={COR.certo} {...S} strokeWidth={3} />
    <path d="M24 44 Q30 24 50 18" fill="none" stroke={COR.giz} strokeWidth={5} strokeLinecap="round" opacity="0.55" />
  </>),
  navegador: () => (<>
    <rect x="8" y="14" width="104" height="92" rx="6" fill={COR.papel} {...S} />
    <path d="M8 34 L8 20 Q8 14 14 14 L106 14 Q112 14 112 20 L112 34 Z" fill={COR.azulClaro} {...S} />
    <circle cx="20" cy="24" r="4" fill={COR.alerta} /><circle cx="32" cy="24" r="4" fill={COR.impacto} /><circle cx="44" cy="24" r="4" fill={COR.certo} />
    <rect x="20" y="46" width="38" height="30" fill={COR.ceu} {...S} />
    <path d="M20 76 L32 62 L42 70 L50 60 L58 76 Z" fill={COR.grama} {...S} strokeWidth={2.5} />
    <line x1="66" y1="50" x2="100" y2="50" {...S} /><line x1="66" y1="62" x2="94" y2="62" {...S} /><line x1="20" y1="90" x2="100" y2="90" {...S} />
  </>),
  foto: () => (<>
    <rect x="14" y="22" width="92" height="76" fill={COR.ceuClaro} {...S} />
    <path d="M14 98 L14 76 Q50 56 106 72 L106 98 Z" fill={COR.grama} {...S} />
    <circle cx="80" cy="44" r="9" fill={COR.impacto} {...S} />
  </>),
  relogio: () => (<>
    <circle cx="60" cy="62" r="46" fill={COR.papel} {...S} />
    <path d="M60 30 L60 62 L82 74" fill="none" {...S} strokeWidth={TRACO + 2} />
    <circle cx="60" cy="62" r="5" fill={COR.tinta} />
    <rect x="50" y="6" width="20" height="10" rx="3" fill={COR.alerta} {...S} />
  </>),
  check: () => (<>
    <circle cx="60" cy="60" r="48" fill={COR.certo} {...S} />
    <path d="M34 62 L52 80 L86 42" fill="none" {...S} strokeWidth={TRACO * 2.4} />
    <path d="M28 40 Q38 20 60 16" fill="none" stroke={COR.giz} strokeWidth={6} strokeLinecap="round" opacity="0.5" />
  </>),
  x: () => (<>
    <circle cx="60" cy="60" r="48" fill={COR.alerta} {...S} />
    <path d="M40 40 L80 80 M80 40 L40 80" fill="none" {...S} strokeWidth={TRACO * 2.4} />
    <path d="M28 40 Q38 20 60 16" fill="none" stroke={COR.giz} strokeWidth={6} strokeLinecap="round" opacity="0.45" />
  </>),
  vassoura: () => (<>
    <line x1="92" y1="8" x2="58" y2="64" {...S} strokeWidth={TRACO * 2} />
    <line x1="92" y1="8" x2="58" y2="64" stroke={COR.madeira} strokeWidth={TRACO} strokeLinecap="round" />
    <path d="M48 58 L70 70 L58 108 L18 90 Z" fill={COR.impacto} {...S} />
    <path d="M30 94 L46 70 M42 100 L56 76" {...S} fill="none" />
  </>),
  pasta: () => (<>
    <path d="M10 30 L46 30 L54 40 L110 40 L110 100 L10 100 Z" fill={COR.ambar} {...S} />
    <path d="M10 50 L110 50" {...S} />
    <rect x="16" y="56" width="50" height="6" rx="3" {...LUZ} />
  </>),
  lupa: () => (<>
    <line x1="72" y1="72" x2="106" y2="106" {...S} strokeWidth={TRACO * 3.5} />
    <line x1="74" y1="74" x2="104" y2="104" stroke={COR.madeira} strokeWidth={TRACO * 2} strokeLinecap="round" />
    <circle cx="48" cy="48" r="32" fill={COR.fluxo} fillOpacity="0.55" {...S} strokeWidth={TRACO + 2} />
    <path d="M30 40 Q34 26 48 24" fill="none" stroke={COR.giz} strokeWidth={6} strokeLinecap="round" opacity="0.7" />
  </>),
  pacote: () => (<>
    <path d="M20 40 L60 22 L100 40 L100 88 L60 106 L20 88 Z" fill={COR.ambar} {...S} />
    <path d="M20 40 L60 58 L100 40 M60 58 L60 106" fill="none" {...S} />
    <path d="M40 31 L80 49" fill="none" stroke={COR.madeiraEscura} strokeWidth={6} />
  </>),
  raio: () => (<path d="M70 6 L26 66 L56 66 L44 114 L96 46 L64 46 Z" fill={COR.impacto} {...S} strokeWidth={TRACO + 1} />),
  carrinho: () => (<>
    <path d="M6 20 L22 20 L34 78 L96 78 L106 36 L28 36" fill="none" {...S} strokeWidth={TRACO + 1} />
    <path d="M28 36 L106 36 L96 78 L34 78 Z" fill={COR.fluxo} {...S} />
    <circle cx="42" cy="96" r="9" fill={COR.tinta} /><circle cx="88" cy="96" r="9" fill={COR.tinta} />
  </>),
  boneco: () => <Boneco humor="neutro" />,
  'boneco-feliz': () => <Boneco humor="feliz" />,
  'boneco-cansado': () => <Boneco humor="cansado" />,
  'boneco-surpreso': () => <Boneco humor="surpreso" />,
  'boneco-bravo': () => <Boneco humor="bravo" />,
};

export const NOMES_DESENHOS = Object.keys(D);

export function Desenho({ nome, tamanho = 160, style }) {
  const f = D[nome];
  return (
    <svg viewBox="0 0 120 120" width={tamanho} height={tamanho} style={{ overflow: 'visible', ...style }} aria-hidden="true">
      {f ? f() : (<>
        <rect x="16" y="16" width="88" height="88" fill={COR.face} {...S} strokeDasharray="10 8" />
        <text x="60" y="76" textAnchor="middle" fontSize="48" fontWeight="800" fill={COR.tinta}>?</text>
      </>)}
    </svg>
  );
}

// Ícone pronto do Higgsfield (sophia/presets/icones) com o mesmo contorno grosso em tinta e a sombra dura dos
// desenhos chapados: o brilho "Aero" do ícone fica, mas a borda e o peso casam com o resto da cena.
// Sem a pasta de presets registrada (ou nome desconhecido): cai no desenho de mesmo nome (ou no reserva).
export function Icone({ nome, tamanho = 160, reserva = null, style }) {
  const url = urlDoIcone(nome);
  if (!url) return <Desenho nome={reserva || nome} tamanho={tamanho} style={style} />;
  const r = proporcaoDoIcone(nome);
  const w = r >= 1 ? tamanho : tamanho * r, h = r >= 1 ? tamanho / r : tamanho;
  const k = Math.max(2, Math.round(tamanho / 46));
  const t = COR.tinta;
  return (
    <div style={{ width: tamanho, height: tamanho, display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      <Img src={url} alt="" style={{ width: w, height: h, objectFit: 'contain',
        filter: `drop-shadow(${k}px 0 0 ${t}) drop-shadow(-${k}px 0 0 ${t}) drop-shadow(0 ${k}px 0 ${t}) drop-shadow(0 -${k}px 0 ${t}) drop-shadow(0 ${2 * k}px 0 ${t})` }} />
    </div>
  );
}
