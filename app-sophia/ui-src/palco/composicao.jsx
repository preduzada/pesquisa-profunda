// Composição Remotion da aula: uma <Sequence> por cena, com o <Audio> dela. O Player é o relógio mestre.
// Ponte entre cenas (a cena nova aparece congelada no quadro 8, nunca vazia): quando há silêncio depois da última
// fala da cena anterior, a nova entra num corte diagonal de quadro de mangá (PONTE quadros, sempre ANTES do corte,
// para o áudio não mudar de lugar). Nunca depois de uma pergunta (o palco pausa no fim dela) e nunca com reduzMovimento.
import { AbsoluteFill, Audio, Freeze, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { COR, FONTE, FPS, PONTE } from './tokens.js';
import { Corte, LinhasFoco, PapelPicado, Pincelada, TINTA_PICO, TINTA_Q } from './manga.jsx';
import { CenaCtx, curva } from './comum.jsx';
import { CENAS } from './cenas/index.js';
import { CenaTitulo } from './cenas/texto.jsx';

// Quadros de corte diagonal antes do início da cena idx (0 = corte seco).
export function quadrosDePonte(tl, idx, reduz) {
  if (reduz || idx <= 0) return 0;
  const ant = tl.cenas[idx - 1], c = tl.cenas[idx];
  if (!ant || !c || ant.tipo === 'pergunta') return 0;
  const ultimaFala = Math.max(ant.inicio, ...ant.falas.map((f) => f.f1 || ant.inicio));
  const folga = c.inicio - ultimaFala - 2;
  return folga >= 4 ? Math.min(PONTE, folga) : 0;
}

// {chamada} na fala: quebra de padrão para puxar a atenção de volta (re-gancho dos vídeos de retenção).
// 2 quadros de impacto em tinta e papel, zoom de 8% que volta sozinho e linhas de foco. 0,6 s no total.
// Com movimento reduzido: só o escurecido leve nas bordas, sem zoom, sem clarão.
export const CHAMADA_Q = 18;
export function quadroDaChamada(quadros, frame) {
  let d = null;
  for (const f of quadros) { const x = frame - f; if (x >= 0 && x < CHAMADA_Q && (d == null || x < d)) d = x; }
  return d;
}
function Chamada({ quadros, impactos, reduz, children }) {
  const frame = useCurrentFrame();
  const d = quadros.length ? quadroDaChamada(quadros, frame) : null;
  const di = impactos.length ? quadroDaChamada(impactos, frame) : null;
  const escala = reduz ? 1 : (d == null ? 1 : interpolate(d, [0, 3, 15], [1, 1.08, 1], { extrapolateRight: 'clamp', easing: curva('assenta') }))
    * (di == null ? 1 : interpolate(di, [0, 2, 9], [1.05, 1.02, 1], { extrapolateRight: 'clamp' }));
  const foco = d == null ? 0 : interpolate(d, [0, 2, 9, 15], [1, 1, 0.75, 0], { extrapolateRight: 'clamp' });
  const treme = di != null && di < 6 && !reduz ? [6, -5, 4, -3, 2, -1][di] : 0;
  const choque = !reduz && ((d != null && d < 2) || (di != null && di < 2));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translate(${treme}px, ${(-treme * 0.6).toFixed(1)}px) scale(${escala})`, transformOrigin: '50% 50%', filter: choque ? 'grayscale(1) contrast(2.6) brightness(1.05) sepia(.32)' : undefined }}>{children}</AbsoluteFill>
      {d != null && (reduz ? <AbsoluteFill style={{ pointerEvents: 'none', boxShadow: 'inset 0 0 160px 40px rgba(10,14,26,.7)', opacity: foco }} /> : <LinhasFoco forca={foco} abertura={0.66} />)}
      {di != null && !reduz && <LinhasFoco forca={interpolate(di, [0, 3, 10], [1, 0.8, 0], { extrapolateRight: 'clamp' })} abertura={0.7} cor={COR.papel} n={40} />}
    </AbsoluteFill>
  );
}

// Cena: "transicao": "tinta" (a pincelada cobre a tela no corte). Fala: {impacto} e {fita} (choque na palavra) e {confete}.
export function efeitosDaAula(tl, reduz) {
  if (reduz || !tl) return [];
  const out = [];
  (tl.cenas || []).forEach((c, i) => {
    const ant = tl.cenas[i - 1];
    if (c.def?.transicao === 'tinta' && ant && ant.tipo !== 'pergunta') out.push({ id: `t${i}`, tipo: 'tinta', de: Math.max(ant.inicio, c.inicio - TINTA_PICO), dur: TINTA_Q });
  });
  (tl.tags || []).forEach((x, i) => {
    const c = tl.cenas[x.cena];
    // dentro da própria cena: a pergunta pausa no fim e congelaria o papel no ar
    if (x.tag === 'confete' && c && !(c.tipo === 'pergunta' && x.f + 78 > c.inicio + c.dur - 4)) out.push({ id: `e${i}`, tipo: 'confete', de: x.f, dur: 78 });
  });
  return out;
}

// inputProps: { tl (montarLinhaDoTempo), base, reduz, respostas, responder }
export function AulaComposicao({ tl, base, reduz, respostas, responder }) {
  const cenas = tl?.cenas || [];
  const quadrosDe = (...nomes) => (tl?.tags || []).filter((x) => nomes.includes(x.tag)).map((x) => x.f);
  return (
    <AbsoluteFill style={{ background: COR.noite, fontFamily: FONTE }}>
      <Chamada quadros={quadrosDe('chamada')} impactos={quadrosDe('impacto', 'fita')} reduz={!!reduz}>
      {cenas.map((c) => {
        const Comp = CENAS[c.tipo] || CenaTitulo;
        const ctx = { entradas: c.entradas, reduz: !!reduz, base, cena: c, respostas: respostas || {}, responder: (i) => responder && responder(c.idx, i) };
        const pre = !reduz && c.def?.transicao === 'tinta' ? 0 : quadrosDePonte(tl, c.idx, reduz);
        return [
          c.audio ? (
            <Sequence key={`a-${c.id || c.idx}`} from={c.inicio} durationInFrames={c.dur} premountFor={4 * FPS} name={`${c.idx + 1}. áudio`} layout="none">
              <Audio src={c.audio} pauseWhenBuffering />
            </Sequence>
          ) : null,
          pre > 0 ? (
            <Sequence key={`p-${c.id || c.idx}`} from={c.inicio - pre} durationInFrames={pre} name={`${c.idx + 1}. ponte`}>
              <Corte lado={c.idx % 2 ? 1 : -1}>
                <Freeze frame={8}>
                  <CenaCtx.Provider value={ctx}><Comp p={c.props} /></CenaCtx.Provider>
                </Freeze>
              </Corte>
            </Sequence>
          ) : null,
          <Sequence key={`v-${c.id || c.idx}`} from={c.inicio} durationInFrames={c.dur} premountFor={FPS} postmountFor={Math.round(FPS / 2)} name={`${c.idx + 1}. ${c.tipo}`}>
            <CenaCtx.Provider value={ctx}><Comp p={c.props} /></CenaCtx.Provider>
          </Sequence>,
        ];
      })}
      {efeitosDaAula(tl, reduz).map((e) => (
        <Sequence key={e.id} from={e.de} durationInFrames={e.dur} layout="none" name={e.tipo}>{e.tipo === 'tinta' ? <Pincelada /> : <PapelPicado beiras />}</Sequence>
      ))}
      </Chamada>
    </AbsoluteFill>
  );
}
