// STUB TEMPORÁRIO do PALCO (contrato, Interface 4). Só entra no build se ui-src/palco/index.jsx faltar
// ou com --stubs. Apagar quando o PALCO existir. Relógio falso (sem Remotion), toca o áudio de cada cena.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export const FPS = 30;

export const Palco = forwardRef(function Palco({ preparada, cenaIdx = 0, onPronto }, ref) {
  const cenas = preparada?.cenas || [];
  const ini = []; let q = 0;
  for (const c of cenas) { ini.push(q / FPS); q += Math.max(1, Math.ceil((c.duracao || 0) * FPS)); }
  const total = q / FPS;
  const st = useRef({ t: ini[cenaIdx] || 0, tocando: false, base: 0, ouvintes: {}, audio: null, cena: -1 });
  const [, forca] = useState(0);
  const emitir = (tipo) => (st.current.ouvintes[tipo] || []).forEach((f) => f({ detail: { frame: Math.round(st.current.t * FPS) } }));
  const cenaEm = (t) => { let c = 0; while (c < cenas.length - 1 && t >= ini[c + 1]) c++; return c; };
  function sincAudio() {
    const s = st.current, c = cenaEm(s.t);
    if (c !== s.cena) { s.audio?.pause(); s.cena = c; s.audio = cenas[c]?.audio ? new Audio(cenas[c].audio) : null; }
    if (s.audio) { s.audio.currentTime = Math.max(0, s.t - ini[c]); if (s.tocando) s.audio.play().catch(() => {}); else s.audio.pause(); }
  }
  useImperativeHandle(ref, () => ({
    play() { const s = st.current; if (s.tocando) return; s.tocando = true; s.base = performance.now() / 1000 - s.t; sincAudio(); emitir('play'); },
    pause() { const s = st.current; s.tocando = false; s.audio?.pause(); emitir('pause'); },
    seekCena(c, f = 0) { const s = st.current; s.t = (ini[c] || 0) + (cenas[c]?.falas?.[f]?.t0 || 0); s.base = performance.now() / 1000 - s.t; s.cena = -1; sincAudio(); emitir('frameupdate'); forca((x) => x + 1); },
    frame: () => Math.round(st.current.t * FPS), segundos: () => st.current.t,
    addEventListener(tipo, fn) { (st.current.ouvintes[tipo] ||= []).push(fn); },
    removeEventListener(tipo, fn) { const l = st.current.ouvintes[tipo] || []; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); },
  }), [preparada]);
  useEffect(() => {
    let raf = 0;
    const laco = () => {
      const s = st.current;
      if (s.tocando) {
        s.t = performance.now() / 1000 - s.base;
        if (cenaEm(s.t) !== s.cena) sincAudio();
        emitir('frameupdate'); forca((x) => (x + 1) % 1e6);
        if (s.t >= total) { s.tocando = false; s.audio?.pause(); emitir('ended'); }
      }
      raf = requestAnimationFrame(laco);
    };
    laco(); onPronto?.();
    return () => { cancelAnimationFrame(raf); st.current.audio?.pause(); };
  }, [preparada]);
  const c = cenaEm(st.current.t);
  const cena = preparada?.aula?.cenas?.[c];
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', padding: 24, fontSize: 22, color: '#0b1b33' }}>
      <p style={{ margin: 0, fontSize: 16, color: '#3b4a5e' }}>Palco provisório · cena {c + 1} de {cenas.length} · {cena?.tipo}</p>
      <h2 style={{ fontSize: 28 }}>{preparada?.aula?.titulo}</h2>
      <p>{String(cena?.falas?.[0]?.texto || '').replace(/<[^>]+>|\{[^}]+\}/g, '')}</p>
    </div>
  );
});
