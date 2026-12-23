// Legenda curta por palavra e barra de status. Ficam FORA do <Player> (irmãos) e ouvem 'frameupdate'
// pela ref, para o tempo atual não re-renderizar o Player (boa prática do Remotion).
import { useEffect, useRef, useState } from 'react';
import { FPS } from './tokens.js';
import { localizar, paginaLegenda } from './sincronia.js';

// Assina 'frameupdate' do Player e devolve um valor derivado do quadro; só re-renderiza quando a chave muda.
export function useDoQuadro(playerRef, tl, derivar, chave) {
  const [v, setV] = useState(() => derivar(0));
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return undefined;
    let ultima = null;
    const f = (e) => {
      const frame = e?.detail?.frame ?? p.getCurrentFrame();
      const novo = derivar(frame);
      const k = chave(novo);
      if (k !== ultima) { ultima = k; setV(novo); }
    };
    f({ detail: { frame: p.getCurrentFrame() } });
    p.addEventListener('frameupdate', f);
    p.addEventListener('seeked', f);
    return () => { p.removeEventListener('frameupdate', f); p.removeEventListener('seeked', f); };
  }, [playerRef, tl]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

export function Legenda({ playerRef, tl, largura, respostas }) {
  const resp = useRef(respostas); resp.current = respostas;
  const pagina = useDoQuadro(playerRef, tl, (frame) => {
    const c = tl.cenas[localizar(tl, frame).cena];
    return c ? paginaLegenda(c, frame - c.inicio) : [];
  }, (pg) => pg.map((p) => `${p.w}${p.ativa ? '*' : ''}${p.dita ? '.' : ''}`).join(' '));
  // respondida: a pergunta sai da legenda, para não competir com o retorno na tela
  const cenaAgora = playerRef.current ? tl.cenas[localizar(tl, playerRef.current.getCurrentFrame()).cena] : null;
  const calada = cenaAgora?.tipo === 'pergunta' && resp.current?.[cenaAgora.id] !== undefined;
  return (
    <div className="palco-legenda" style={{ width: largura }} aria-live="off">
      {/* espaço real entre as palavras: leitor de tela e copiar/colar recebem a frase como foi dita */}
      {(calada ? [] : pagina).flatMap((p, i) => [i ? ' ' : null,
        <span key={i} className={`palco-palavra${p.dita ? ' palco-palavra--dita' : ''}${p.ativa ? ' palco-palavra--ativa' : ''}${p.chave ? ' palco-palavra--chave' : ''}`}>{p.w}</span>]).filter((x) => x !== null)}
    </div>
  );
}

const NOMES = {
  titulo: 'Abertura', diagrama: 'Diagrama', versus: 'Mito ou fato', linha_tempo: 'Linha do tempo', numero: 'Número', codigo: 'Código',
  zoom: 'Lupa', metafora: 'Comparação',  lista: 'Lista', mapa_mental: 'Mapa', passos: 'Passo a passo', palavra: 'Palavras', pergunta: 'Pergunta', recap: 'Resumo',
};

// Nome humano da cena para a barra de status ("Cena 3 de 10 · Cache x RAM"), não o tipo interno.
export function tituloDaCena(c) {
  if (!c) return '';
  const p = c.props || {};
  const t = p.titulo || p.kicker || (c.tipo === 'pergunta' ? 'Pergunta rápida' : '') || NOMES[c.tipo] || c.tipo;
  const limpo = String(t).replace(/\s+/g, ' ').trim();
  return limpo.length > 26 ? `${limpo.slice(0, 25)}…` : limpo;
}

const mmss = (q) => { const s = Math.max(0, Math.floor(q / FPS)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function Status({ playerRef, tl }) {
  const st = useDoQuadro(playerRef, tl, (frame) => {
    const { cena } = localizar(tl, frame);
    return { cena, seg: Math.floor(frame / FPS) };
  }, (s) => `${s.cena}:${s.seg}`);
  const c = tl.cenas[st.cena];
  return (
    <div className="palco-status">
      <span>{c ? `Cena ${st.cena + 1} de ${tl.cenas.length} · ${tituloDaCena(c)}` : 'Nenhuma aula'}</span>
      <span>{mmss(st.seg * FPS)} / {mmss(tl.total)}</span>
    </div>
  );
}
