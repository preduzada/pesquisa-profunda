// Composição Remotion da aula: uma <Sequence> por cena, com o <Audio> dela. O Player é o relógio mestre.
// Ponte entre cenas (a cena nova aparece congelada no quadro 8, já com manchete e lugares marcados, nunca vazia): quando há silêncio depois da última fala da cena anterior, a cena nova nasce numa íris
// com aro amarelo a partir do foco dela (PONTE quadros, sempre ANTES do corte, para o áudio não mudar de lugar).
// Nunca depois de uma pergunta (o palco pausa no fim dela) e nunca com reduzMovimento.
import { AbsoluteFill, Audio, Freeze, Html5Video, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { COR, FONTE, FPS, PONTE, TRACO_GROSSO } from './tokens.js';
import { CenaCtx, curva } from './comum.jsx';
import { CENAS } from './cenas/index.js';
import { CenaTitulo } from './cenas/texto.jsx';
import { transicaoPorNome, urlDoPreset } from './cenas/cenario.jsx';

// Quadros de íris antes do início da cena idx (0 = corte seco).
export function quadrosDePonte(tl, idx, reduz) {
  if (reduz || idx <= 0) return 0;
  const ant = tl.cenas[idx - 1], c = tl.cenas[idx];
  if (!ant || !c || ant.tipo === 'pergunta') return 0;
  const ultimaFala = Math.max(ant.inicio, ...ant.falas.map((f) => f.f1 || ant.inicio));
  const folga = c.inicio - ultimaFala - 2;
  return folga >= 4 ? Math.min(PONTE, folga) : 0;
}

function Iris({ children, foco = { x: 0.5, y: 0.55 } }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const k = interpolate(frame + 1, [0, durationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: curva('saida') });
  const r = 1500 * k;
  const cx = foco.x * 1280, cy = foco.y * 720;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `circle(${r}px at ${cx}px ${cy}px)` }}>{children}</AbsoluteFill>
      <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width="1280" height="720">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={COR.tinta} strokeWidth={TRACO_GROSSO * 4} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={COR.impacto} strokeWidth={TRACO_GROSSO * 2} />
      </svg>
    </AbsoluteFill>
  );
}

// {chamada} na fala: quebra de padrão para puxar a atenção de volta (re-gancho dos vídeos de retenção).
// Zoom rápido de 7% que volta sozinho, aro amarelo na borda e um "!" que pula no canto. 0,8 s no total.
// Com movimento reduzido: só o aro, sem zoom nem pulo.
export const CHAMADA_Q = 24;
export function quadroDaChamada(quadros, frame) {
  let d = null;
  for (const f of quadros) { const x = frame - f; if (x >= 0 && x < CHAMADA_Q && (d == null || x < d)) d = x; }
  return d;
}
function Chamada({ quadros, reduz, children }) {
  const frame = useCurrentFrame();
  const d = quadros.length ? quadroDaChamada(quadros, frame) : null;
  const escala = d == null || reduz ? 1 : interpolate(d, [0, 5, 18], [1, 1.07, 1], { extrapolateRight: 'clamp', easing: curva('saida') });
  const aro = d == null ? 0 : interpolate(d, [0, 3, 12, CHAMADA_Q], [0, 1, 1, 0], { extrapolateRight: 'clamp' });
  const pulo = d == null || reduz ? 1 : interpolate(d, [0, 4, 8], [0.4, 1.25, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${escala})`, transformOrigin: '50% 50%' }}>{children}</AbsoluteFill>
      {d != null ? (
        <AbsoluteFill style={{ pointerEvents: 'none', opacity: aro }}>
          <div style={{ position: 'absolute', inset: 0, border: `14px solid ${COR.impacto}`, boxShadow: `inset 0 0 0 4px ${COR.tinta}, inset 0 0 60px rgba(255,200,40,.35)` }} />
          <div style={{ position: 'absolute', right: 40, top: 36, width: 86, height: 86, borderRadius: '50%', background: COR.impacto, border: `5px solid ${COR.tinta}`,
            boxShadow: `0 6px 0 ${COR.tinta}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 64, fontWeight: 900, color: COR.tinta,
            transform: `scale(${pulo}) rotate(-8deg)` }}>!</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
}

// Transições e efeitos prontos (presets.transicoes): vídeo por cima de tudo, com o pico no quadro pedido.
// Cena: "transicao": "onda-tinta" (o pico cai no corte). Fala: {confete} {fita} {impacto} (o pico cai na palavra).
export const EFEITO_DA_TAG = { confete: 'confete-acerto', fita: 'fita-luz', impacto: 'anel-energia' };
export function efeitosDaAula(tl, reduz) {
  if (reduz || !tl) return [];
  const out = [];
  (tl.cenas || []).forEach((c, i) => {
    const nome = c.def?.transicao, t = nome && transicaoPorNome(nome), ant = tl.cenas[i - 1];
    if (t && ant && ant.tipo !== 'pergunta') out.push({ id: `t${i}`, t, f: c.inicio, min: ant.inicio });
  });
  (tl.tags || []).forEach((x, i) => {
    const t = EFEITO_DA_TAG[x.tag] && transicaoPorNome(EFEITO_DA_TAG[x.tag]), c = tl.cenas[x.cena];
    // dentro da própria cena: pergunta pausa no fim e congelaria o efeito na tela
    if (t && c && !(c.tipo === 'pergunta' && x.f + (t.quadros - t.pico_quadro) > c.inicio + c.dur - 4)) out.push({ id: `e${i}`, t, f: x.f, min: c.inicio });
  });
  return out.map((e) => ({ id: e.id, t: e.t, de: Math.max(e.min, Math.round(e.f - e.t.pico_quadro * FPS / e.t.fps)), dur: Math.round(e.t.dur_s * FPS) }));
}
function Efeito({ t }) {
  const url = urlDoPreset(t.arquivo);
  if (!url) return null;
  return <Html5Video src={url} muted onError={() => {}} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', mixBlendMode: t.mistura === 'screen' ? 'screen' : 'normal' }} />;
}

// inputProps: { tl (montarLinhaDoTempo), base, reduz, respostas, responder }
export function AulaComposicao({ tl, base, reduz, respostas, responder }) {
  const cenas = tl?.cenas || [];
  const chamadas = (tl?.tags || []).filter((x) => x.tag === 'chamada').map((x) => x.f);
  return (
    <AbsoluteFill style={{ background: COR.noite, fontFamily: FONTE }}>
      <Chamada quadros={chamadas} reduz={!!reduz}>
      {cenas.map((c) => {
        const Comp = CENAS[c.tipo] || CenaTitulo;
        const ctx = { entradas: c.entradas, reduz: !!reduz, base, cena: c, respostas: respostas || {}, responder: (i) => responder && responder(c.idx, i) };
        const pre = !reduz && transicaoPorNome(c.def?.transicao)?.cobre_tudo_quadros ? 0 : quadrosDePonte(tl, c.idx, reduz);
        return [
          c.audio ? (
            <Sequence key={`a-${c.id || c.idx}`} from={c.inicio} durationInFrames={c.dur} premountFor={FPS} name={`${c.idx + 1}. áudio`} layout="none">
              <Audio src={c.audio} pauseWhenBuffering />
            </Sequence>
          ) : null,
          pre > 0 ? (
            <Sequence key={`p-${c.id || c.idx}`} from={c.inicio - pre} durationInFrames={pre} name={`${c.idx + 1}. ponte`}>
              <Iris>
                <Freeze frame={8}>
                  <CenaCtx.Provider value={ctx}><Comp p={c.props} /></CenaCtx.Provider>
                </Freeze>
              </Iris>
            </Sequence>
          ) : null,
          <Sequence key={`v-${c.id || c.idx}`} from={c.inicio} durationInFrames={c.dur} premountFor={FPS} postmountFor={Math.round(FPS / 2)} name={`${c.idx + 1}. ${c.tipo}`}>
            <CenaCtx.Provider value={ctx}><Comp p={c.props} /></CenaCtx.Provider>
          </Sequence>,
        ];
      })}
      {efeitosDaAula(tl, reduz).map((e) => (
        <Sequence key={e.id} from={e.de} durationInFrames={e.dur} premountFor={FPS * 2} layout="none" name="efeito"><Efeito t={e.t} /></Sequence>
      ))}
      </Chamada>
    </AbsoluteFill>
  );
}
