// Foto ou vídeo real no meio da aula, do jeito documental: entra em corte seco já em movimento, começa em duotone
// (tinta + papel), a cor acende, a etiqueta é batida letra a letra e a mídia sai. Fica 2 a 4 s e nunca substitui o desenho.
// props.real: [{id, arquivo: 'real/x.jpg', credito, etiqueta?, dur_s?, inicio_s? (vídeo), jeito?: 'foto'|'cheia', foco?: {x, y}}]; entra em {mostra:<id>}.
import { useEffect, useRef, useState } from 'react';
import { Html5Video, Img, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { ALTURA, COR, DISPLAY, FONTE, FPS, LARGURA } from './tokens.js';
import { Alvo, clamp, curva, lista, urlDaAula, useCena, useDurCena } from './comum.jsx';
import { LinhasAcao, Tira } from './manga.jsx';

export const durReal = (r) => Math.round(Math.max(1.8, Math.min(4.5, Number(r?.dur_s) || 3)) * FPS);
const VIDEO = /\.(mp4|webm)$/i;

export function MidiaReal() {
  const { cena, entradas } = useCena();
  const dur = useDurCena();
  return lista(cena?.props?.real).slice(0, 3).map((r, i) => {
    const q = entradas?.[String(r?.id || `real-${i}`)];
    if (!r?.arquivo || !Number.isFinite(q)) return null;
    // sobra curta até o fim da cena: a mídia fica até o corte, senão o desenho de trás piscaria
    const cola = durReal(r) >= dur - q - 24, total = Math.max(1, cola ? dur - q : durReal(r));
    return <Sequence key={i} from={q} durationInFrames={total} premountFor={(VIDEO.test(r.arquivo) ? 8 : 2) * FPS} layout="none"><Uma r={r} id={String(r.id || `real-${i}`)} n={i} total={total} cola={cola} /></Sequence>;
  });
}

// cola: a mídia vai até o fim da cena, então sai no corte (sem a cena anterior piscar de volta por trás)
function Uma({ r, id, n, total, cola }) {
  const frame = useCurrentFrame();
  const { base, reduz } = useCena();
  const url = urlDaAula(base, r.arquivo), cheia = r.jeito === 'cheia', lado = n % 2 ? -1 : 1;
  const e = reduz ? 1 : interpolate(frame, [0, 7], [0, 1], { ...clamp, easing: curva('assenta') });
  const s = reduz || cola ? 0 : interpolate(frame, [total - 6, total], [0, 1], { ...clamp, easing: curva('sair') });
  // vídeo que ainda não tem quadro pronto não aparece: melhor o desenho da cena do que um retângulo vazio
  const caixa = useRef(null), [pronto, setPronto] = useState(!VIDEO.test(r.arquivo));
  useEffect(() => {
    if (pronto) return undefined;
    const t = setInterval(() => { const v = caixa.current?.querySelector('video'); if (v && v.readyState >= 2 && !v.seeking) setPronto(true); }, 30);
    return () => clearInterval(t);
  }, [pronto]);
  const vai = frame / Math.max(1, total);
  // cor: duotone até ~0,8 s; a cor abre num círculo a partir do foco
  const cor = reduz ? 1 : interpolate(frame, [20, 32], [0, 1], { ...clamp, easing: curva('pan') });
  const fx = (r.foco?.x ?? 0.5) * 100, fy = (r.foco?.y ?? 0.5) * 100;
  const W = cheia ? LARGURA + 40 : 860, H = cheia ? ALTURA + 40 : 500;
  const zoom = reduz ? 1 : 1.04 + 0.09 * vai;
  const Midia = (st) => (VIDEO.test(r.arquivo)
    ? <Html5Video src={url} muted trimBefore={Math.max(0, Math.round((Number(r.inicio_s) || 0) * FPS))} pauseWhenBuffering={false} onError={() => {}} style={{ width: '100%', height: '100%', objectFit: 'cover', ...st }} />
    : <Img src={url} onError={() => {}} style={{ width: '100%', height: '100%', objectFit: 'cover', ...st }} />);
  const etq = String(r.etiqueta || ''), letras = reduz ? etq.length : Math.floor(interpolate(frame, [8, 8 + Math.min(24, etq.length * 1.6)], [0, etq.length], clamp));
  const tr = cheia ? `scale(${(1.12 - 0.12 * e).toFixed(3)})`
    : `translate(${(lado * s * 900).toFixed(0)}px, ${(-10 * vai).toFixed(1)}px) rotate(${(lado * (-2.2 + (1 - e) * 7 + vai * 0.8)).toFixed(2)}deg) scale(${(1.28 - 0.28 * e).toFixed(3)})`;
  return (
    <div ref={caixa} style={{ position: 'absolute', inset: 0, opacity: !pronto ? 0 : reduz ? Math.min(1, frame / 3) : cheia ? 1 - s : 1 }}>
      <div style={{ position: 'absolute', inset: 0, background: COR.tinta, opacity: 0.78 * (1 - s) }} />
      {!cheia && <LinhasAcao x={LARGURA / 2} y={ALTURA / 2 - 20} raio={520} n={26} achata={0.62} p={reduz ? 0 : Math.min(1, (frame + 0.5) / 9)} />}
      <Alvo id={id} style={{ position: 'absolute', left: (LARGURA - W) / 2, top: cheia ? -20 : 74, width: W, height: H, transform: tr }}>
        <div style={{ position: 'absolute', inset: cheia ? 0 : -16, background: COR.papel, boxShadow: cheia ? 'none' : `9px 13px 0 ${COR.tinta}` }} />
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: COR.tinta }}>
          <div style={{ position: 'absolute', inset: 0, transform: `scale(${zoom.toFixed(4)})`, transformOrigin: `${fx}% ${fy}%` }}>
            {VIDEO.test(r.arquivo) ? (<>
              {Midia({ filter: `grayscale(${(1 - cor).toFixed(2)}) contrast(${(1.35 - 0.29 * cor).toFixed(2)})` })}
              {cor < 1 && <Duotone opacidade={1 - cor} />}
            </>) : (<>
              {Midia({ filter: 'contrast(1.06) saturate(1.05)' })}
              {cor < 1 && (
                <div style={{ position: 'absolute', inset: 0, isolation: 'isolate', WebkitMaskImage: `radial-gradient(circle at ${fx}% ${fy}%, transparent ${(cor * 120).toFixed(1)}%, #000 ${(cor * 120 + 1).toFixed(1)}%)` }}>
                  {Midia({ filter: 'grayscale(1) contrast(1.55) brightness(1.06)' })}
                  <Duotone />
                </div>
              )}
            </>)}
          </div>
        </div>
      </Alvo>
      {letras > 0 && <div style={{ position: 'absolute', left: cheia ? 60 : 180, bottom: cheia ? 84 : 92, opacity: 1 - s }}><Tira texto={etq.slice(0, letras)} tamanho={62} giro={-3} estado="atual" /></div>}
      {r.credito && <div style={{ position: 'absolute', right: cheia ? 34 : 200, bottom: cheia ? 24 : 62, maxWidth: 760, padding: '3px 10px', background: 'rgba(10,14,26,.8)', color: COR.giz, fontFamily: FONTE, fontSize: 22, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: 1 - s }}>{r.credito}</div>}
    </div>
  );
}

function Duotone({ opacidade = 1 }) {
  const c = { position: 'absolute', inset: 0, opacity: opacidade };
  return (<><div style={{ ...c, background: '#EFCF97', mixBlendMode: 'multiply' }} /><div style={{ ...c, background: '#16233F', mixBlendMode: 'lighten' }} /></>);
}
