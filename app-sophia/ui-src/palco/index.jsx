// PALCO (Interface 4 do CONTRATO-sophia.md): a tela de desenho do Paint onde a aula acontece.
// O @remotion/player é o relógio mestre: cada cena é uma <Sequence> com o <Audio> dela.
// Ref: play(evento?), pause(), seekCena(cena, fala=0), frame(), segundos(), addEventListener/removeEventListener
//      + extras: posicao(), pausarNaParada({antecipar}), anteciparMao(), cancelarMao(), sinalMao(ligado, texto?),
//        marcar(marca|lista), limparMarcas(), marcas(), retanguloDoAlvo(id), mostrarCenaCompleta(cena, texto?), fimRevendo(),
//        responder(i), audio(), tocando(), linhaDoTempo(), seekQuadro(q)
//      eventos próprios (addEventListener): 'cancelar_mao' (botão "Deixa, pode seguir" ou Esc),
//        'limpar_marcas' (Esc com marca na tela), 'marca_falhou' {marca, motivo} (alvo sem data-alvo visível)
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Player } from '@remotion/player';
import { ALTURA, CAIXA_DE_CORES, COR, FPS, LARGURA } from './tokens.js';
import { frameDaPosicao, localizar, montarLinhaDoTempo, planoDaMao, quadroCompleto, quadroParado, semTinta, sobTinta, tagsEntre } from './sincronia.js';
import { Anotacoes, ChipRevendo, SinalMao, retanguloDoAlvo } from './anotacoes.jsx';
import { AulaComposicao } from './composicao.jsx';
import { Legenda, Status, tituloDaCena } from './legenda.jsx';
import { alvosDaCena } from '../../lib/aula-formato.js';

// Quadro em que um alvo da cena já entrou e é o destaque (o conceito do par, se tiver, também já entrou).
function quadroDoAlvo(tl, cena, alvo) {
  const c = tl.cenas[cena];
  const base = String(alvo || '').replace(/\.conceito$/, '');
  const e = c?.entradas || {};
  const qs = [e[base], e[`${base}.conceito`]].filter(Number.isFinite);
  if (!c || !qs.length) return null;
  const teto = quadroCompleto(tl, cena);
  return Math.max(c.inicio, Math.min(teto, c.inicio + Math.max(...qs) + 18));
}
function rotuloDoAlvo(tl, cena, alvo) {
  try {
    const def = tl.cenas[cena]?.def;
    const a = alvosDaCena(def).find((x) => x.id === alvo);
    return a?.rotulo ? String(a.rotulo).replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  } catch { return ''; }
}
import { injetarEstilo } from './estilo.js';

export { FPS };
export { montarLinhaDoTempo, prepararSemAudio, limparTexto } from './sincronia.js';

const VAZIA = { aula: { cenas: [] }, base: '', cenas: [] };
const EVENTOS_PROPRIOS = new Set(['cancelar_mao', 'limpar_marcas', 'marca_falhou']);
const ALTURA_LEGENDA = 86; // legenda de até 2 linhas (22 px) abaixo da tela + espaço

function reduzDoSistema() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

// Mede a área de trabalho e devolve o maior 16:9 que cabe (descontando a legenda).
function useTamanhoTela(ref) {
  const [t, setT] = useState({ w: 640, h: 360, medido: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const medir = () => {
      const cs = getComputedStyle(el);
      const W = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 8;
      const H = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ALTURA_LEGENDA - 8;
      const w = Math.max(160, Math.floor(Math.min(W, (H * LARGURA) / ALTURA)));
      setT((a) => (a.w === w && a.medido ? a : { w, h: Math.round((w * ALTURA) / LARGURA), medido: true }));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return t;
}

// Ícones da caixa de ferramentas (só aparência; não clicáveis).
const FERRAMENTAS = [
  'M6 20 L18 8 L22 12 L10 24 Z M18 8 L21 5 L25 9 L22 12',  // lápis
  'M8 22 Q8 14 16 10 L22 6 L24 8 L20 14 Q16 22 8 22 Z',     // pincel
  'M9 22 L15 8 L21 22 M11 17 L19 17',                        // texto (A)
  'M6 22 L24 6',                                             // linha
  'M6 8 H24 V22 H6 Z',                                       // retângulo
  'M15 7 A8 8 0 1 1 14.9 7 Z',                               // elipse
];

export const Palco = forwardRef(function Palco({
  preparada, cenaIdx = 0, onPronto, reduzMovimento,
  // extras opcionais (fora do contrato; ver docs/aula-formato.md)
  // cheio: modo aula "palco cheio" (sem caixa de ferramentas nem paleta; status na barra de título fina)
  crt = false, moldura = true, cheio = true, onTag, onPosicao, onPergunta, onResposta, retomarAposRespostaMs = 2500,
}, ref) {
  useMemo(injetarEstilo, []);
  const playerRef = useRef(null);
  const areaRef = useRef(null);
  const prep = preparada || VAZIA;
  const tl = useMemo(() => montarLinhaDoTempo(prep), [prep]);
  const reduz = reduzMovimento ?? reduzDoSistema();
  const [respostas, setRespostas] = useState({});
  const respRef = useRef(respostas);
  respRef.current = respostas;
  const cbs = useRef({});
  cbs.current = { onTag, onPosicao, onPergunta, onResposta, onPronto };
  const tamanho = useTamanhoTela(areaRef);
  // marcas da S✰phia, aviso da mão, cena revista e zoom (a máquina decide; aqui só desenha)
  const zoomRef = useRef(null);
  const [marcas, setMarcas] = useState([]);
  const marcasRef = useRef(marcas); marcasRef.current = marcas;
  const [zoom, setZoom] = useState(null);
  const [sinal, setSinal] = useState(null);
  const sinalRef = useRef(sinal); sinalRef.current = sinal;
  const [revendo, setRevendo] = useState(null);
  const ouvintes = useRef(new Map());
  const avisar = useCallback((nome, dado) => { for (const fn of ouvintes.current.get(nome) || []) { try { fn(dado); } catch (e) { console.warn('palco', nome, e); } } }, []);
  // Esc: apaga as marcas; sem marca, desiste da mão levantada
  useEffect(() => {
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      if (marcasRef.current.length) { setMarcas([]); avisar('limpar_marcas'); }
      else if (sinalRef.current) avisar('cancelar_mao');
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [avisar]);

  useEffect(() => { setRespostas({}); setMarcas([]); setRevendo(null); setSinal(null); }, [prep]);

  // Resposta de uma pergunta (clique na cena ou ref.responder por voz). -1 = pular.
  const timerRetomar = useRef(null);
  const respondidaEm = useRef({}); // id da pergunta -> hora da resposta (o retorno fica na tela o tempo de ler)
  const responder = useCallback((idx, i) => {
    const c = tl.cenas[idx];
    if (!c || c.tipo !== 'pergunta' || respRef.current[c.id] !== undefined) return;
    const escolha = Number.isInteger(i) ? i : -1;
    setRespostas((r) => ({ ...r, [c.id]: escolha }));
    respondidaEm.current[c.id] = Date.now();
    const certa = escolha === c.props.certa;
    cbs.current.onResposta?.({ cena: idx, id: c.id, escolha, certa, pulou: escolha === -1 });
    clearTimeout(timerRetomar.current);
    if (retomarAposRespostaMs != null) {
      timerRetomar.current = setTimeout(() => {
        const p = playerRef.current;
        if (p && !p.isPlaying() && localizar(tl, p.getCurrentFrame()).cena === idx) p.play();
      }, retomarAposRespostaMs);
    }
  }, [tl, retomarAposRespostaMs]);
  useEffect(() => () => clearTimeout(timerRetomar.current), []);

  const inputProps = useMemo(() => ({ tl, base: prep.base || '', reduz, respostas, responder }), [tl, prep.base, reduz, respostas, responder]);

  // Relógio: tags do avatar, posição, pausa na pergunta e pausa da mão levantada.
  const mao = useRef(null); // {alvo, resolver}
  const pausaPropria = useRef(false);
  const revendoCena = useRef(null); // cena revista agora (voltar de cena), para focar o alvo marcado
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return undefined;
    let ultimo = p.getCurrentFrame();
    let posAnt = '';
    const aoQuadro = (e) => {
      const frame = e.detail.frame;
      const passo = frame - ultimo;
      if (passo > 0 && passo <= 10) for (const t of tagsEntre(tl, ultimo, frame)) cbs.current.onTag?.(t.tag, { cena: t.cena, fala: t.fala, frame: t.f });
      // pergunta sem resposta: segura no último quadro da cena. Respondida ainda falando: segura também até o retorno
      // ter ficado retomarAposRespostaMs na tela (o timer da resposta solta); antes a cena seguinte o cortava em <1 s.
      const cAnt = tl.cenas[localizar(tl, ultimo).cena];
      const lendo = (c) => retomarAposRespostaMs != null && Date.now() - (respondidaEm.current[c.id] || 0) < retomarAposRespostaMs - 150;
      const cPerg = [cAnt, tl.cenas[localizar(tl, frame).cena]].find((c) => c && c.tipo === 'pergunta' && (respRef.current[c.id] === undefined || lendo(c))
        && frame >= c.fim - 2 && ultimo < c.fim - 1 && passo > 0 && passo <= 10);
      ultimo = frame;
      if (cPerg && p.isPlaying()) {
        pausaPropria.current = true; // a pausa é do próprio palco (pergunta): a mão esperando trata como fim de frase
        p.pause();
        if (frame !== cPerg.fim - 2) p.seekTo(cPerg.fim - 2);
        if (respRef.current[cPerg.id] === undefined) cbs.current.onPergunta?.({ cena: cPerg.idx, id: cPerg.id, pergunta: cPerg.props.pergunta, opcoes: cPerg.props.opcoes, certa: cPerg.props.certa });
      }
      if (mao.current && frame >= mao.current.plano.quadro) {
        const m = mao.current; mao.current = null;
        p.pause();
        const parado = quadroParado(tl, frame, m.plano.retomarQuadro);
        if (parado !== frame) { ultimo = parado; p.seekTo(parado); }
        m.resolver({ ...localizar(tl, frame), frame: parado, plano: m.plano });
      }
      const pos = localizar(tl, frame);
      const k = `${pos.cena}:${pos.fala}`;
      if (k !== posAnt) { posAnt = k; cbs.current.onPosicao?.(pos); }
    };
    // pausa vinda de fora (Pausar, fim da aula) com a mão esperando: resolve onde parou.
    // Pausa do próprio palco (a pergunta do quiz segura o último quadro): é uma parada normal, a palavra sai já.
    const aoPausar = () => {
      const propria = pausaPropria.current; pausaPropria.current = false;
      if (!mao.current) return;
      const m = mao.current; mao.current = null; const f = p.getCurrentFrame();
      if (propria) m.resolver({ ...localizar(tl, f), frame: f, plano: { ...m.plano, quadro: f, motivo: 'parada', esperaS: 0, retomarQuadro: f, repetir: false } });
      else m.resolver({ ...localizar(tl, f), frame: f, plano: m.plano, interrompida: true });
    };
    p.addEventListener('frameupdate', aoQuadro);
    p.addEventListener('pause', aoPausar);
    return () => { p.removeEventListener('frameupdate', aoQuadro); p.removeEventListener('pause', aoPausar); };
  }, [tl, retomarAposRespostaMs]);

  // Pronto: avisa a tela com o mapa de quadros. Muda de cena quando cenaIdx muda.
  useEffect(() => {
    cbs.current.onPronto?.({ total: tl.total, fps: FPS, cenas: tl.cenas.map((c) => ({ id: c.id, tipo: c.tipo, inicio: c.inicio, dur: c.dur, falas: c.falas.map((f) => ({ i: f.i, f0: f.f0, f1: f.f1, parada: f.parada })) })) });
  }, [tl]);
  const primeiro = useRef(true);
  useEffect(() => {
    if (primeiro.current) { primeiro.current = false; return; }
    playerRef.current?.seekTo(frameDaPosicao(tl, cenaIdx, 0));
  }, [cenaIdx, tl]);

  // volta depois da mão: se o destino está sob a tinta, a imagem atual fica até ela acabar de falar e o salto sai no play
  const pendente = useRef(null);
  // mostrar = é para ver agora, com a aula parada (voltar à cena atual): vai direto, fora da tinta
  const irPara = (q, mostrar) => {
    const p = playerRef.current; if (!p) return;
    if (mostrar) { pendente.current = null; p.seekTo(semTinta(tl, q)); return; }
    pendente.current = !p.isPlaying() && !reduz && sobTinta(tl, q) ? q : null;
    if (pendente.current == null) p.seekTo(q);
  };
  useImperativeHandle(ref, () => ({
    play: (e) => { const q = pendente.current; pendente.current = null; if (q != null) playerRef.current?.seekTo(q); playerRef.current?.play(e); },
    pause: () => playerRef.current?.pause(),
    seekCena: (cena, fala = 0, mostrar) => irPara(frameDaPosicao(tl, cena, fala), mostrar),
    frame: () => playerRef.current?.getCurrentFrame() ?? 0,
    segundos: () => (playerRef.current?.getCurrentFrame() ?? 0) / FPS,
    addEventListener: (nome, fn) => {
      if (!EVENTOS_PROPRIOS.has(nome)) return playerRef.current?.addEventListener(nome, fn);
      if (!ouvintes.current.has(nome)) ouvintes.current.set(nome, new Set());
      ouvintes.current.get(nome).add(fn);
      return undefined;
    },
    removeEventListener: (nome, fn) => (EVENTOS_PROPRIOS.has(nome) ? ouvintes.current.get(nome)?.delete(fn) : playerRef.current?.removeEventListener(nome, fn)),
    // extras
    tocando: () => !!playerRef.current?.isPlaying(),
    posicao: () => localizar(tl, playerRef.current?.getCurrentFrame() ?? 0),
    linhaDoTempo: () => tl,
    seekQuadro: (q, mostrar) => irPara(Math.max(0, Math.min(tl.total - 1, q | 0)), mostrar),
    // Mão levantada: termina a frase (planoDaMao em sincronia.js) e pausa.
    // Resolve {cena, fala, frame, plano: {quadro, motivo, esperaS, retomarQuadro, repetir}} ; {cancelada: true} se desistiu.
    pausarNaParada: ({ antecipar = false } = {}) => new Promise((resolver) => {
      const p = playerRef.current;
      const f = p?.getCurrentFrame() ?? 0;
      const plano = planoDaMao(tl, f, { antecipar });
      if (mao.current) { const velho = mao.current; mao.current = null; velho.resolver({ ...localizar(tl, f), frame: f, plano: velho.plano, substituida: true }); }
      // parada (pergunta do quiz, pausa): dá a palavra já e volta do mesmo quadro
      if (!p || !p.isPlaying()) { resolver({ ...localizar(tl, f), frame: f, plano: { ...plano, quadro: f, motivo: 'parada', esperaS: 0, retomarQuadro: f, repetir: false } }); return; }
      if (plano.quadro <= f) { p.pause(); const parado = quadroParado(tl, f, plano.retomarQuadro); if (parado !== f) p.seekTo(parado); resolver({ ...localizar(tl, f), frame: parado, plano }); return; }
      mao.current = { plano, resolver };
    }),
    // segundo clique na mão: antecipa para o próximo fim de oração (nunca corta seco)
    anteciparMao: () => {
      const p = playerRef.current, m = mao.current;
      if (!p || !m) return null;
      const f = p.getCurrentFrame(), novo = planoDaMao(tl, f, { antecipar: true });
      if (novo.quadro < m.plano.quadro) m.plano = novo;
      if (m.plano.quadro <= f) { mao.current = null; p.pause(); m.resolver({ ...localizar(tl, f), frame: f, plano: m.plano }); }
      return m.plano;
    },
    cancelarMao: () => { const m = mao.current; mao.current = null; if (m) { const f = playerRef.current?.getCurrentFrame() ?? 0; m.resolver({ ...localizar(tl, f), frame: f, cancelada: true }); } },
    sinalMao: (ligado, texto) => setSinal(ligado ? { texto: texto || undefined } : null),
    // marcas: a máquina já validou e cobrou os limites; aqui só desenha
    marcar: (m) => {
      const novas = (Array.isArray(m) ? m : [m]).filter((x) => x && x.alvo);
      // cena revista: o palco vai ao quadro em que o alvo marcado é o par ativo (a manchete passa a falar dele)
      const rc = revendoCena.current;
      const alvoRev = novas.find((x) => rc != null && (x.cena == null || x.cena === rc))?.alvo;
      if (alvoRev) {
        const q = quadroDoAlvo(tl, rc, alvoRev);
        if (q != null) { playerRef.current?.pause(); playerRef.current?.seekTo(q); }
        const rot = rotuloDoAlvo(tl, rc, alvoRev);
        if (rot) setRevendo(`Revendo: ${rot}`);
      }
      setMarcas((atual) => [...atual, ...novas].slice(-6));
    },
    limparMarcas: () => { setMarcas([]); setZoom(null); },
    marcas: () => marcasRef.current,
    // retângulo (px da janela) do alvo visível com data-alvo=id, para o avatar olhar ou apontar para ele; null se não há
    retanguloDoAlvo: (id) => retanguloDoAlvo(zoomRef.current, id),
    // voltar de cena: abre parada no quadro em que tudo já entrou, com a etiqueta fixa
    mostrarCenaCompleta: (cena, texto) => {
      const p = playerRef.current;
      if (!p) return;
      p.pause(); pendente.current = null;
      p.seekTo(quadroCompleto(tl, cena));
      revendoCena.current = cena;
      setRevendo(texto || `Revendo: ${tituloDaCena(tl.cenas[cena]) || `cena ${cena + 1}`}`);
    },
    // aula do começo: esquece as respostas, o aviso da mão e o que estava marcado (a máquina dá o seek e o play)
    reiniciar: () => {
      clearTimeout(timerRetomar.current); pendente.current = null;
      respRef.current = {}; respondidaEm.current = {}; pausaPropria.current = false; revendoCena.current = null;
      setRespostas({}); setMarcas([]); setZoom(null); setRevendo(null); setSinal(null);
    },
    fimRevendo: () => { revendoCena.current = null; setRevendo(null); },
    responder: (i) => responder(localizar(tl, playerRef.current?.getCurrentFrame() ?? 0).cena, i),
    // <audio> que está tocando agora (para o AnalyserNode da boca do avatar). Pode ser null.
    audio: () => {
      const raiz = playerRef.current?.getContainerNode?.() || document;
      const els = [...raiz.querySelectorAll('audio')];
      return els.find((a) => !a.paused) || els[0] || null;
    },
  }), [tl, responder, avisar]);

  const cor = (c) => <span key={c} className="palco-cor" style={{ background: c }} />;
  const titulo = prep.aula?.titulo ? `${prep.aula.titulo}.bmp - Paint` : 'sem título - Paint';

  return (
    <div className={`palco${moldura ? ' palco--moldura' : ''}${cheio ? ' palco--cheio' : ''}${reduz ? ' palco--reduz' : ''}`}>
      {moldura && (
        <div className="palco-titulo">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="1" y="3" width="16" height="12" fill={COR.tela} stroke={COR.tinta} /><circle cx="6" cy="8" r="2" fill={COR.perigo} /><circle cx="11" cy="7" r="2" fill={COR.grama} /><circle cx="9" cy="11" r="2" fill={COR.azul} /></svg>
          <span className="palco-titulo-nome">{titulo}</span>
          {cheio && <Status playerRef={playerRef} tl={tl} />}
        </div>
      )}
      <div className="palco-corpo">
        {!cheio && <div className="palco-ferramentas" aria-hidden="true">
          {FERRAMENTAS.map((d, i) => (
            <div key={i} className={`palco-ferramenta${i === 2 ? ' palco-ferramenta--ativa' : ''}`}>
              <svg width="26" height="26" viewBox="0 0 30 30"><path d={d} fill={i === 1 ? COR.ambar : 'none'} stroke={COR.tinta} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>
            </div>
          ))}
        </div>}
        <div className="palco-area" ref={areaRef}>
          <div className="palco-tela" style={{ width: tamanho.w, height: tamanho.h, visibility: tamanho.medido ? undefined : 'hidden' }}>
            <div className="palco-recorte" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
            <div className="palco-zoom" ref={zoomRef} style={{ position: 'absolute', inset: 0,
              // zoom das marcas: translate + scale com origem 0 0 (zoomPara já cuida de o alvo caber e de não sobrar borda vazia)
              transformOrigin: '0 0', transform: zoom ? `translate(${zoom.tx || 0}px, ${zoom.ty || 0}px) scale(${zoom.escala})` : 'none',
              transition: reduz ? 'none' : 'transform 420ms cubic-bezier(0.42, 0, 0.18, 1)' }}>
            <Player
              ref={playerRef}
              component={AulaComposicao}
              inputProps={inputProps}
              durationInFrames={tl.total}
              fps={FPS}
              compositionWidth={LARGURA}
              compositionHeight={ALTURA}
              style={{ width: tamanho.w, height: tamanho.h }}
              controls={false}
              clickToPlay={false}
              doubleClickToFullscreen={false}
              spaceKeyToPlayOrPause={false}
              moveToBeginningWhenEnded={false}
              initialFrame={Math.min(tl.total - 1, frameDaPosicao(tl, cenaIdx, 0))}
              acknowledgeRemotionLicense
              errorFallback={() => <div className="palco-erro">Ih, essa cena quebrou aqui dentro. Pula pra próxima que eu sigo.</div>}
            />
            <Anotacoes marcas={marcas} raizRef={zoomRef} reduz={reduz} onZoom={setZoom}
              onFalha={(marca, motivo) => avisar('marca_falhou', { marca, motivo })} />
            </div>
            </div>
            {revendo && <ChipRevendo texto={revendo} />}
            {crt && !reduz && <div className="palco-crt" />}
            <span className="palco-alca" style={{ right: -4, bottom: -4 }} />
            <span className="palco-alca" style={{ right: -4, top: 'calc(50% - 3px)' }} />
            <span className="palco-alca" style={{ left: 'calc(50% - 3px)', bottom: -4 }} />
          </div>
          {/* o aviso da mão fica na faixa da legenda: nunca no terço de cima, que é da manchete */}
          <div className="palco-faixa" style={{ width: tamanho.w }}>
            <Legenda playerRef={playerRef} tl={tl} largura={tamanho.w} respostas={respostas} />
            {sinal && <SinalMao texto={sinal.texto} onCancelar={() => avisar('cancelar_mao')} />}
          </div>
        </div>
      </div>
      {!cheio && (
        <div className="palco-rodape">
          <div className="palco-cores" aria-hidden="true">
            <span className="palco-cor-atual"><span style={{ position: 'absolute', left: 3, top: 3, width: 14, height: 14, background: COR.tinta }} /><span style={{ position: 'absolute', right: 3, bottom: 3, width: 14, height: 14, background: COR.tela, border: `1px solid ${COR.tintaSuave}` }} /></span>
            {CAIXA_DE_CORES.map(cor)}
          </div>
          <Status playerRef={playerRef} tl={tl} />
        </div>
      )}
    </div>
  );
});

export default Palco;
