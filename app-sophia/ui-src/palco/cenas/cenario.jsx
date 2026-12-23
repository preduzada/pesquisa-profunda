// Cenários desenhados (fundo de cada cena) com paralaxe, e fundos prontos do Higgsfield (presets) por nome.
// Três planos: longe (anda pouco), meio, perto (anda mais). Tudo em SVG chapado com contorno, sem texto.
// Paleta: Frutiger Aero / XP com a luz baixa (tokens.js COR). Nada de branco puro.
import { Img, Loop, Html5Video, useVideoConfig } from 'remotion';
import { COR } from '../tokens.js';
import presets from '../../../sophia/presets/presets.json';

export const NOMES_CENARIOS = ['ceu', 'noite', 'cozinha', 'mesa', 'placa', 'quadro', 'estrada'];

// ---------- fundos prontos (sophia/presets/presets.json) ----------
// Mapa nome -> URL. Quem conhece a pasta do app chama registrarFundos(); carregarFundos() tenta ler o JSON sozinho.
const FUNDOS = new Map();
let BASE_PRESETS = '';
export function registrarFundos(mapa, base = '') {
  if (base) BASE_PRESETS = base;
  const pares = [];
  if (Array.isArray(mapa)) mapa.forEach((x) => x && pares.push([x.nome || x.id, x.arquivo || x.imagem || x.url || x.caminho]));
  else if (mapa && Array.isArray(mapa.presets)) mapa.presets.forEach((x) => x && pares.push([x.nome || x.id, x.arquivo || x.imagem || x.url || x.caminho]));
  else if (mapa && typeof mapa === 'object') Object.entries(mapa).forEach(([k, v]) => pares.push([k, typeof v === 'string' ? v : v?.arquivo || v?.imagem || v?.url || v?.caminho]));
  for (const [nome, arq] of pares) {
    if (!nome || !arq) continue;
    let url = arq;
    try { url = /^(file|blob|data|https?):/i.test(arq) ? arq : new URL(String(arq).replace(/^\.?\//, ''), base || undefined).href; } catch { /* fica como veio */ }
    FUNDOS.set(String(nome), url);
  }
  return FUNDOS.size;
}
export function urlDoFundo(nome) { return FUNDOS.get(String(nome)) || null; }

// Ícones prontos (sophia/presets/icones, mesma pasta dos fundos). Sem a pasta registrada: null (quem chama usa o desenho).
export const NOMES_ICONES = Object.keys(presets.icones || {});
export function urlDoIcone(nome) {
  const ic = presets.icones?.[nome];
  if (!ic || !BASE_PRESETS) return null;
  try { return new URL(ic.arquivo, BASE_PRESETS).href; } catch { return null; }
}
export function urlDoPreset(arquivo) {
  if (!arquivo || !BASE_PRESETS) return null;
  try { return new URL(arquivo, BASE_PRESETS).href; } catch { return null; }
}
export const lacoPorNome = (nome) => presets.lacos?.[nome] || null;
export const molduraPorNome = (nome) => presets.molduras?.[nome] || null;
export const transicaoPorNome = (nome) => presets.transicoes?.[nome] || null;
export const proporcaoDoIcone = (nome) => { const ic = presets.icones?.[nome]; return ic ? ic.w / ic.h : 1; };
export async function carregarFundos(urlJson) {
  try {
    const r = await fetch(urlJson);
    if (!r.ok) return 0;
    return registrarFundos(await r.json(), new URL('.', urlJson).href);
  } catch { return 0; }
}

// ---------- desenho dos cenários ----------
const T = { stroke: COR.tinta, strokeWidth: 6, strokeLinejoin: 'round', strokeLinecap: 'round' };
const SANGRA = 90; // margem desenhada além do quadro para a câmera andar sem mostrar borda

function Camada({ dx = 0, dy = 0, s = 1, children }) {
  return (
    <svg viewBox={`${-SANGRA} ${-SANGRA} ${1280 + 2 * SANGRA} ${720 + 2 * SANGRA}`} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA}
      style={{ position: 'absolute', left: -SANGRA, top: -SANGRA, transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: '50% 50%' }} aria-hidden="true">
      {children}
    </svg>
  );
}

function Nuvem({ x, y, s = 1, op = 0.5 }) {
  return (
    <path transform={`translate(${x} ${y}) scale(${s})`} opacity={op} fill={COR.ceuClaro} {...T} strokeWidth={5}
      d="M-90 30 Q-110 30 -104 10 Q-98 -8 -76 -4 Q-70 -34 -36 -30 Q-12 -52 18 -30 Q48 -40 60 -10 Q94 -12 96 14 Q100 30 80 30 Z" />
  );
}

function Estrela({ x, y, s = 10, op = 0.8 }) {
  return <path d={`M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z`} fill={COR.impacto} opacity={op} />;
}

// Cada cenário: [longe, meio, perto]; a câmera move cada um numa velocidade.
const CENARIOS = {
  ceu: () => [
    <>
      <defs><linearGradient id="ceu-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#24507F" /><stop offset="0.7" stopColor={COR.ceu} /><stop offset="1" stopColor={COR.ceuClaro} /></linearGradient></defs>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill="url(#ceu-g)" />
      <Nuvem x={170} y={150} s={1.1} op={0.45} /><Nuvem x={1080} y={110} s={0.9} op={0.4} /><Nuvem x={720} y={230} s={0.7} op={0.3} />
    </>,
    <path d="M-90 560 Q 220 400 520 520 Q 820 430 1370 520 L1370 810 L-90 810 Z" fill="#2E6A22" {...T} />,
    <>
      <path d="M-90 620 Q 300 520 700 610 Q 1000 560 1370 600 L1370 810 L-90 810 Z" fill={COR.grama} {...T} />
      <path d="M-40 640 Q 300 560 680 630" fill="none" stroke={COR.gramaLuz} strokeWidth={10} strokeLinecap="round" opacity={0.6} />
    </>,
  ],
  estrada: () => [
    CENARIOS.ceu()[0],
    <path d="M-90 520 Q 320 430 640 500 Q 960 440 1370 500 L1370 810 L-90 810 Z" fill="#2E6A22" {...T} />,
    <>
      <path d="M-90 560 L1370 560 L1370 810 L-90 810 Z" fill={COR.grama} {...T} />
      <path d="M-90 600 L1370 600 L1370 700 L-90 700 Z" fill="#3B4A5A" {...T} />
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={-80 + i * 100} y={645} width={56} height={10} rx={4} fill={COR.impacto} opacity={0.85} />)}
    </>,
  ],
  noite: () => [
    <>
      <defs><radialGradient id="noite-g" cx="0.5" cy="0.45" r="0.75"><stop offset="0" stopColor={COR.noiteLuz} /><stop offset="1" stopColor={COR.noite} /></radialGradient></defs>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill="url(#noite-g)" />
    </>,
    <g opacity={0.16}>
      {Array.from({ length: 12 }, (_, i) => {
        const a0 = (i / 12) * Math.PI * 2, a1 = a0 + Math.PI / 24;
        return <path key={i} d={`M640 360 L ${640 + 1400 * Math.cos(a0)} ${360 + 1400 * Math.sin(a0)} L ${640 + 1400 * Math.cos(a1)} ${360 + 1400 * Math.sin(a1)} Z`} fill={COR.fluxo} />;
      })}
    </g>,
    <>{[[120, 120, 9], [1160, 160, 12], [220, 600, 7], [1080, 590, 9], [980, 80, 6], [330, 300, 5], [940, 420, 5]].map(([x, y, s], i) => <Estrela key={i} x={x} y={y} s={s} op={0.55} />)}</>,
  ],
  cozinha: () => [
    <>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill={COR.cozinhaParede} />
      {Array.from({ length: 18 }, (_, i) => <line key={`v${i}`} x1={-90 + i * 90} y1={-90} x2={-90 + i * 90} y2={560} stroke={COR.cozinhaAzulejo} strokeWidth={4} />)}
      {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1={-90} y1={-90 + i * 90} x2={1370} y2={-90 + i * 90} stroke={COR.cozinhaAzulejo} strokeWidth={4} />)}
    </>,
    <>
      <rect x={60} y={250} width={300} height={22} fill={COR.madeira} {...T} />
      <rect x={90} y={196} width={46} height={54} rx={8} fill={COR.ambarClaro} {...T} />
      <rect x={156} y={210} width={40} height={40} rx={8} fill={COR.agua} {...T} />
      <rect x={214} y={186} width={52} height={64} rx={8} fill={COR.perigo} {...T} />
      <rect x={930} y={230} width={300} height={22} fill={COR.madeira} {...T} />
      <circle cx={990} cy={200} r={28} fill={COR.gramaLuz} {...T} />
      <rect x={1050} y={176} width={50} height={54} rx={8} fill={COR.ambarClaro} {...T} />
    </>,
    <>
      <rect x={-90} y={568} width={1460} height={36} fill={COR.madeira} {...T} />
      <rect x={-90} y={604} width={1460} height={210} fill={COR.madeiraEscura} {...T} />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={-40 + i * 190} y={630} width={160} height={120} rx={6} fill="none" stroke={COR.tinta} strokeWidth={4} opacity={0.55} />)}
    </>,
  ],
  mesa: () => [
    <>
      <defs><linearGradient id="mesa-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2A4560" /><stop offset="1" stopColor="#3E6283" /></linearGradient></defs>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill="url(#mesa-g)" />
      <rect x={880} y={60} width={300} height={220} fill="#24507F" {...T} />
      <line x1={1030} y1={60} x2={1030} y2={280} {...T} /><line x1={880} y1={170} x2={1180} y2={170} {...T} />
      <Nuvem x={960} y={120} s={0.4} op={0.5} />
    </>,
    <path d="M60 0 L60 120 L20 180 L140 180 L100 120 L100 0" fill={COR.ambarClaro} {...T} opacity={0.9} />,
    <>
      <rect x={-90} y={590} width={1460} height={30} fill={COR.madeira} {...T} />
      <rect x={-90} y={620} width={1460} height={200} fill={COR.madeiraEscura} {...T} />
    </>,
  ],
  placa: () => [
    <>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill={COR.placa} />
      {Array.from({ length: 14 }, (_, i) => {
        const y = -40 + i * 64, x = (i * 137) % 900;
        return <path key={i} d={`M -90 ${y} L ${x} ${y} L ${x + 60} ${y + 40} L 1370 ${y + 40}`} fill="none" stroke={COR.placaLuz} strokeWidth={6} opacity={0.55} />;
      })}
    </>,
    <>{Array.from({ length: 14 }, (_, i) => { const y = -40 + i * 64, x = (i * 137) % 900; return <circle key={i} cx={x} cy={y} r={9} fill={COR.ambarClaro} stroke={COR.tinta} strokeWidth={4} opacity={0.6} />; })}</>,
    null,
  ],
  quadro: () => [
    <>
      <rect x={-SANGRA} y={-SANGRA} width={1280 + 2 * SANGRA} height={720 + 2 * SANGRA} fill={COR.madeiraEscura} />
      <rect x={20} y={20} width={1240} height={680} fill={COR.cortica} stroke={COR.tinta} strokeWidth={8} />
      {Array.from({ length: 120 }, (_, i) => <circle key={i} cx={40 + ((i * 97) % 1200)} cy={40 + ((i * 53) % 640)} r={3 + (i % 3)} fill={COR.madeiraEscura} opacity={0.35} />)}
    </>,
    null,
    null,
  ],
};

// Mesmo "ar" para fundo pronto e cenário desenhado: céu da manchete mais escuro (texto lê), vinheta em tinta
// e uma moldura fina de tinta, como o contorno dos desenhos chapados.
export function TratamentoFundo({ manchete = true }) {
  return (<>
    {manchete && <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(to bottom, rgba(10,23,40,.55) 0%, rgba(10,23,40,.18) 30%, rgba(10,23,40,0) 48%)` }} />}
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 55%, rgba(10,23,40,0) 58%, rgba(10,23,40,.42) 100%)' }} />
    <div style={{ position: 'absolute', inset: 0, boxShadow: `inset 0 0 0 6px ${COR.tinta}` }} />
  </>);
}

// nome: um de NOMES_CENARIOS; fundo: nome de preset (se registrado, a imagem entra no lugar do plano de longe).
// t = 0..1 ao longo da cena (paralaxe); entrada = 0..1 (empurrão inicial).
// Fundo vivo (presets.lacos): a imagem parada fica sempre embaixo; o vídeo entra por cima quando carrega.
function FundoVivo({ laco }) {
  const { fps } = useVideoConfig();
  const url = urlDoPreset(laco.arquivo);
  if (!url) return null;
  return (
    <Loop durationInFrames={Math.max(1, Math.round((laco.dur_s || 3) * fps))} layout="none">
      <Html5Video src={url} muted onError={() => {}} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
    </Loop>
  );
}

export function Cenario({ nome = 'ceu', fundo = null, t = 0, entrada = 1, reduz = false }) {
  const f = CENARIOS[nome] || CENARIOS.ceu;
  const [longe, meio, perto] = f();
  const laco = fundo ? lacoPorNome(String(fundo)) : null;
  const urlFundo = laco ? urlDoPreset(laco.parado) : fundo ? urlDoFundo(fundo) || (/[./\\]/.test(String(fundo)) ? String(fundo) : null) : null;
  const m = reduz ? 0 : 1;
  const zoom = m ? 1.04 + 0.05 * t + 0.08 * (1 - entrada) : 1.04;
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {urlFundo ? (
        <div style={{ position: 'absolute', inset: -40, transform: `translate(${-14 * t * m}px, 0) scale(${zoom})` }}>
          <Img src={urlFundo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          {laco && !reduz && <FundoVivo laco={laco} />}
        </div>
      ) : <Camada dx={-12 * t * m} s={zoom}>{longe}</Camada>}
      {meio && !urlFundo && <Camada dx={-30 * t * m} s={zoom}>{meio}</Camada>}
      {perto && !urlFundo && <Camada dx={-56 * t * m} s={zoom}>{perto}</Camada>}
      <TratamentoFundo manchete={!!urlFundo} />
    </div>
  );
}
