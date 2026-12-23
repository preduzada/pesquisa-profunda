// Camada de anotações da S✰phia sobre o palco: traço feito à mão que se desenha (300–600 ms) com um lápis
// visível na ponta, mirando os elementos das cenas pelo atributo data-alvo="<id>" (ids de docs/aula-formato.md).
// Com movimento reduzido a marca aparece inteira, sem traço animado, sem lápis andando, sem zoom animado.
// Também mora aqui o aviso "vi sua mão" e a etiqueta de quando ela volta a uma cena anterior.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COR, FONTE } from './tokens.js';
import {
  TEMPO, OPACIDADE_ANTERIOR, RESTO_ISOLAR, COR_VEU, ZOOM_ISOLAR, rabiscoCirculo, rabiscoSublinhado, faixaMarcaTexto, rabiscoSeta,
  rabiscoApontar, bolinhaNumero, lugarDoTexto, buraco, zoomPara, duracaoDa,
} from '../aula/marcas-tela.js';

// Uma cor de marca na aula inteira: amarelo de impacto com contorno em tinta (contraste alto na folha clara
// e no fundo noite; a forma do traço também diz o que é, nunca só a cor).
const TINTA_MARCA = COR.impacto || '#FFC93C';
const HALO = COR.tinta || '#0A1728';
const LETRA = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'; // manuscrita do sistema; nada baixado
const PX_TEXTO = 24; // >= 22 px na tela

const CSS = `
.anot{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:visible}
.anot-g{transition:opacity ${TEMPO.apagarAnterior}ms ease-out}
.anot--saindo .anot-g{opacity:0 !important;transition:opacity ${TEMPO.saida}ms ease-in}
.anot-sinal{position:absolute;inset:0;z-index:6;display:flex;align-items:center;gap:10px;
  box-sizing:border-box;padding:6px 10px 6px 14px;border-radius:6px;background:${COR.noite || '#12233A'};color:${COR.giz || '#E8EEF4'};
  font:600 16px/1.3 ${FONTE};box-shadow:0 0 0 2px ${TINTA_MARCA},0 4px 10px rgba(6,24,52,.4);animation:anot-entra 160ms cubic-bezier(0,0,0,1)}
.anot-sinal-mao{flex:none;width:22px;height:22px}
.anot-sinal button{flex:none;font:600 16px/1 ${FONTE};min-height:32px;padding:4px 12px;border-radius:4px;cursor:pointer;
  color:${COR.tinta || '#0A1728'};background:${COR.giz || '#E8EEF4'};border:1px solid ${COR.tintaSuave || '#23354C'}}
.anot-sinal button:focus-visible{outline:3px solid ${TINTA_MARCA};outline-offset:2px}
.anot-chip{position:absolute;right:10px;top:10px;z-index:6;max-width:calc(100% - 20px);box-sizing:border-box;padding:6px 12px 6px 10px;border-radius:6px;
  background:${COR.tinta || '#0A1728'};color:${COR.giz || '#E8EEF4'};font:700 16px/1.3 ${FONTE};box-shadow:0 0 0 2px ${TINTA_MARCA};
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:8px}
.anot-chip::before{content:"";flex:none;width:12px;height:12px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${TINTA_MARCA};box-shadow:0 0 0 2px ${COR.tinta || '#0A1728'}}
.palco--reduz .anot-sinal{animation:none}
@keyframes anot-entra{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.anot-sinal{animation:none}.anot-g{transition:none}}
`;
let estiloPosto = false;
function porEstilo() {
  if (estiloPosto || typeof document === 'undefined') return;
  estiloPosto = true;
  const el = document.createElement('style');
  el.id = 'anotacoes-estilo';
  el.textContent = CSS;
  document.head.appendChild(el);
}

// elemento visível com data-alvo=id dentro da raiz (a cena pré-montada também tem os mesmos ids, mas escondida)
function acharAlvo(raiz, id) {
  if (!raiz || !id) return null;
  const esc = typeof window !== 'undefined' && window.CSS?.escape ? window.CSS.escape(String(id)) : String(id).replace(/["\\]/g, '\\$&');
  const sel = `[data-alvo="${esc}"]`;
  for (const el of raiz.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    return el;
  }
  return null;
}

// escala que está aplicada agora na raiz (lê a matriz: vale até no meio da transição do zoom)
function escalaAtual(raiz) {
  const m = /matrix\(([^,]+),/.exec(getComputedStyle(raiz).transform || '');
  const v = m ? parseFloat(m[1]) : 1;
  return Number.isFinite(v) && v > 0 ? v : 1;
}
// retângulo do elemento em px da raiz, sem o zoom (a raiz pode estar escalada)
// Caixa justa: o que de fato aparece dentro do nó (texto, desenho, imagem), não a caixa do bloco,
// que às vezes ocupa a largura toda da cena e faria o sublinhado e o marca-texto atravessarem a tela.
// Nó sem conteúdo (moldura invisível posta por cima de um desenho) usa a própria caixa.
const VISUAIS = 'svg, img, canvas, video, button, [data-desenho]';
function caixaJusta(el) {
  const b = el.getBoundingClientRect();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const somar = (r) => {
    if (!r || r.width < 1 || r.height < 1) return;
    x0 = Math.min(x0, Math.max(r.left, b.left)); y0 = Math.min(y0, Math.max(r.top, b.top));
    x1 = Math.max(x1, Math.min(r.right, b.right)); y1 = Math.max(y1, Math.min(r.bottom, b.bottom));
  };
  try {
    const visiveis = (n) => !n.checkVisibility || n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const faixa = document.createRange();
    for (let t = it.nextNode(), k = 0; t && k < 400; t = it.nextNode(), k++) {
      if (!t.nodeValue.trim() || !t.parentElement || !visiveis(t.parentElement)) continue;
      faixa.selectNodeContents(t); somar(faixa.getBoundingClientRect());
    }
    const outros = el.matches(VISUAIS) ? [] : el.querySelectorAll(VISUAIS);
    for (const n of outros) if (!n.parentElement?.closest('svg') && visiveis(n)) somar(n.getBoundingClientRect());
  } catch { /* sem DOM completo: fica a caixa do nó */ }
  if (!(x1 > x0 && y1 > y0)) return b;
  // conteúdo quase do tamanho do nó: fica o nó (mantém a borda de painéis e cartões)
  if ((x1 - x0) * (y1 - y0) > b.width * b.height * 0.8) return b;
  return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
}
// caixa justa do alvo em px da janela (DOMRect-like), ou null se o alvo não está visível
export function retanguloDoAlvo(raiz, id) {
  const el = acharAlvo(raiz, id);
  if (!el) return null;
  const b = caixaJusta(el);
  return { left: b.left, top: b.top, width: b.width, height: b.height, right: b.left + b.width, bottom: b.top + b.height, x: b.left, y: b.top };
}
function medirRet(raiz, el, escala = escalaAtual(raiz)) {
  const a = raiz.getBoundingClientRect(), b = caixaJusta(el);
  return { x: (b.left - a.left) / escala, y: (b.top - a.top) / escala, w: b.width / escala, h: b.height / escala };
}

// caixa que junta várias caixas {x,y,w,h}
function uniao(rs) {
  if (!rs.length) return null;
  const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y));
  const x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// Traço que se desenha: halo escuro por baixo e tinta por cima; o lápis segue a ponta.
function Traco({ d, largura = 5, dur = 0, atraso = 0, cor = TINTA_MARCA, halo = true, opacidade = 1, linecap = 'round', lapis = true }) {
  const tinta = useRef(null), sombra = useRef(null), ponta = useRef(null);
  useLayoutEffect(() => {
    const p = tinta.current;
    if (!p || !dur || typeof p.getTotalLength !== 'function') return undefined;
    const L = p.getTotalLength();
    if (!L) return undefined;
    const els = [p, sombra.current].filter(Boolean);
    const anims = els.map((e) => e.animate([{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }],
      { duration: dur, delay: atraso, easing: 'linear', fill: 'both' }));
    let raf = 0;
    const lp = ponta.current;
    if (lp && lapis) {
      const ini = performance.now() + atraso;
      const mover = (agora) => {
        const k = Math.max(0, Math.min(1, (agora - ini) / dur));
        const pt = p.getPointAtLength(L * k);
        lp.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        lp.style.opacity = agora < ini ? '0' : k < 1 ? '1' : '0';
        if (k < 1) raf = requestAnimationFrame(mover);
      };
      raf = requestAnimationFrame(mover);
    }
    return () => { anims.forEach((a) => a.cancel()); cancelAnimationFrame(raf); };
  }, [d, dur, atraso, lapis]);
  return (
    <g opacity={opacidade}>
      {halo && <path ref={sombra} d={d} fill="none" stroke={HALO} strokeOpacity=".85" strokeWidth={largura + 3.5} strokeLinecap={linecap} strokeLinejoin="round" />}
      <path ref={tinta} d={d} fill="none" stroke={cor} strokeWidth={largura} strokeLinecap={linecap} strokeLinejoin="round" />
      {lapis && dur > 0 && (
        <g ref={ponta} style={{ opacity: 0, transition: `opacity ${TEMPO.lapisSome}ms` }} aria-hidden="true">
          {/* lápis inclinado com a ponta na origem: quem desenha aparece (Fiorella e Mayer) */}
          <g transform="rotate(-38)">
            <path d="M0 0 L5 -9 L5 -44 L-5 -44 L-5 -9 Z" fill={COR.ambar || '#D89A2B'} stroke={HALO} strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M0 0 L5 -9 L-5 -9 Z" fill={COR.papel || '#E3DCC8'} stroke={HALO} strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M0 0 L1.7 -3 L-1.7 -3 Z" fill={HALO} />
            <rect x="-5" y="-50" width="10" height="6" fill={COR.perigo || '#82190E'} stroke={HALO} strokeWidth="1.4" />
          </g>
        </g>
      )}
    </g>
  );
}

// Texto manuscrito que vai aparecendo da esquerda para a direita.
function Escrita({ x, y, texto, dur, atraso = 0, opacidade = 1 }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t || !dur) return undefined;
    const a = t.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)' }], { duration: dur, delay: atraso, easing: 'linear', fill: 'both' });
    return () => a.cancel();
  }, [texto, dur, atraso]);
  return (
    <text ref={ref} x={x} y={y} opacity={opacidade} fill={TINTA_MARCA} stroke={HALO} strokeWidth="4.5" strokeLinejoin="round"
      style={{ paintOrder: 'stroke', font: `700 ${PX_TEXTO}px/1 ${LETRA}` }}>{texto}</text>
  );
}

// Uma marca já medida -> SVG
function Marca({ m, ret, para, area, reduz, opacidade, mascaraId, largura }) {
  const dur = duracaoDa(m, reduz);
  const id = `${m.cena}-${m.alvo}-${m.grupo}`;
  switch (m.tipo) {
    // círculo de giz grosso (8–10 px) em amarelo-impacto com contorno tinta: elipse em volta da caixa justa, sem sair da tela
    case 'circular': return <Traco d={rabiscoCirculo(ret, id, area)} largura={largura + 2} dur={dur} opacidade={opacidade} />;
    case 'sublinhar': return <Traco d={rabiscoSublinhado(ret, id)} largura={largura} dur={dur} opacidade={opacidade} />;
    case 'marca_texto': {
      const f = faixaMarcaTexto(ret, id);
      return <Traco d={f.d} largura={f.largura} dur={dur} cor={TINTA_MARCA} halo={false} opacidade={0.42 * opacidade} linecap="square" />;
    }
    case 'seta': {
      if (!para) return null;
      const s = rabiscoSeta(ret, para, id);
      return <g><Traco d={s.corpo} largura={largura} dur={dur} opacidade={opacidade} /><Traco d={s.ponta} largura={largura} dur={reduz ? 0 : 140} atraso={dur} opacidade={opacidade} lapis={false} /></g>;
    }
    case 'apontar': {
      const s = rabiscoApontar(ret, area, id);
      return <g><Traco d={s.corpo} largura={largura} dur={dur} opacidade={opacidade} /><Traco d={s.ponta} largura={largura} dur={reduz ? 0 : 140} atraso={dur} opacidade={opacidade} lapis={false} /></g>;
    }
    case 'numerar': {
      const b = bolinhaNumero(ret, area);
      const circ = `M${b.cx + b.raio} ${b.cy} A${b.raio} ${b.raio} 0 1 1 ${b.cx + b.raio - 0.1} ${b.cy - 2}`;
      return (
        <g>
          <circle cx={b.cx} cy={b.cy} r={b.raio} fill={HALO} opacity={0.85 * opacidade} />
          <Traco d={circ} largura={largura - 1} dur={dur} opacidade={opacidade} />
          <text x={b.cx} y={b.cy + 7} textAnchor="middle" fill={TINTA_MARCA} style={{ font: `700 22px/1 ${LETRA}` }} opacity={opacidade}>{m.numero || 1}</text>
        </g>
      );
    }
    case 'escrever': {
      const larguraTexto = String(m.texto || '').length * PX_TEXTO * 0.6;
      const lugar = lugarDoTexto(ret, area, larguraTexto, PX_TEXTO);
      return <Escrita x={lugar.x} y={lugar.y} texto={m.texto} dur={dur} opacidade={opacidade} />;
    }
    case 'isolar': return <IsolarVeu mascaraId={mascaraId} dur={dur} opacidade={opacidade} area={area} />;
    default: return null; // zoom é a câmera do palco, não um traço
  }
}

// véu do isolar: escurece tudo menos os buracos (a máscara junta os buracos de todos os "isolar")
function IsolarVeu({ mascaraId, dur, opacidade, area }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const r = ref.current;
    if (!r || !dur) return undefined;
    const a = r.animate([{ opacity: 0 }, { opacity: RESTO_ISOLAR * opacidade }], { duration: dur, easing: 'ease-out', fill: 'both' });
    return () => a.cancel();
  }, [dur, opacidade]);
  return <rect ref={ref} x="0" y="0" width={area.w} height={area.h} fill={COR_VEU} opacity={RESTO_ISOLAR * opacidade} mask={`url(#${mascaraId})`} />;
}

// Quanto da parte de baixo da área (px da raiz, sem zoom) está tapado por um elemento [data-cobre-palco] visível
// que vem de baixo (o balão da resposta). A raiz pode estar escalada: mede pelo pai, que não tem transform.
function cobertoEmbaixo(raiz) {
  const caixa = raiz.parentElement?.getBoundingClientRect();
  if (!caixa || caixa.height < 2) return 0;
  let topo = caixa.bottom;
  for (const el of document.querySelectorAll('[data-cobre-palco]')) {
    if (el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 2 || r.right <= caixa.left || r.left >= caixa.right || r.bottom < caixa.bottom - 4) continue;
    topo = Math.min(topo, Math.max(caixa.top, r.top));
  }
  return Math.max(0, (caixa.bottom - topo) * (raiz.clientHeight / caixa.height));
}

/**
 * Anotacoes: marcas = [{tipo, cena, alvo, para?, texto?, grupo, numero?, escala?}] (já validadas pela máquina).
 * raizRef = elemento onde estão os data-alvo (e onde este SVG fica; pode estar com zoom).
 * onFalha(marca, motivo) quando o alvo não aparece na tela; onZoom({escala, ox, oy} | null).
 */
export function Anotacoes({ marcas = [], raizRef, reduz = false, onFalha, onZoom }) {
  useMemo(porEstilo, []);
  const [medidas, setMedidas] = useState({ area: { w: 0, h: 0 }, rets: {} });
  const [mostradas, setMostradas] = useState(marcas);
  const [saindo, setSaindo] = useState(false);
  const cbs = useRef({}); cbs.current = { onFalha, onZoom };
  const mascaraId = useMemo(() => `anot-mascara-${Math.random().toString(36).slice(2, 8)}`, []);

  // saída de 200 ms quando as marcas somem (com movimento reduzido some na hora)
  useEffect(() => {
    if (marcas.length || reduz) { setSaindo(false); setMostradas(marcas); return undefined; }
    if (!mostradas.length) return undefined;
    setSaindo(true);
    const t = setTimeout(() => { setMostradas([]); setSaindo(false); }, TEMPO.saida + 20);
    return () => clearTimeout(t);
  }, [marcas, reduz]); // eslint-disable-line react-hooks/exhaustive-deps

  // mede os alvos; tenta por ~0,6 s (a cena pode estar entrando ou o Player ainda pintando depois de um seek)
  useLayoutEffect(() => {
    const raiz = raizRef?.current;
    if (!raiz || !marcas.length) { cbs.current.onZoom?.(null); return undefined; }
    let raf = 0, tentativas = 0, vivo = true;
    const medir = () => {
      if (!vivo) return;
      const area = { w: raiz.clientWidth, h: raiz.clientHeight };
      const rets = {}, faltam = [];
      for (const m of marcas) {
        for (const id of [m.alvo, m.para].filter(Boolean)) {
          if (rets[id]) continue;
          const el = acharAlvo(raiz, id);
          if (el) rets[id] = medirRet(raiz, el); else faltam.push({ m, id });
        }
      }
      setMedidas({ area, rets });
      if (faltam.length && ++tentativas < 36) { raf = requestAnimationFrame(medir); return; }
      for (const f of faltam) cbs.current.onFalha?.(f.m, `sem data-alvo="${f.id}" visível na tela`);
      // câmera: zoom pedido, ou o isolar mais recente (o alvo isolado chega perto além de ficar sozinho na luz).
      // O enquadramento junta os alvos do isolar e da marca mais nova: um círculo noutro alvo não fica fora da tela.
      const z = marcas.find((m) => m.tipo === 'zoom' && rets[m.alvo]) || [...marcas].reverse().find((m) => m.tipo === 'isolar' && rets[m.alvo]);
      let quadro = null;
      if (z) {
        const ult = Math.max(0, ...marcas.map((m) => m.grupo || 0));
        const ids = [z.alvo, z.para, ...marcas.filter((m) => (m.grupo || 0) === ult && m.tipo !== 'zoom').flatMap((m) => [m.alvo, m.para])];
        quadro = uniao(ids.filter((id) => id && rets[id]).map((id) => rets[id]));
      }
      cbs.current.onZoom?.(quadro ? zoomPara(quadro, area, z.tipo === 'isolar' ? ZOOM_ISOLAR : z.escala, cobertoEmbaixo(raiz)) : null);
    };
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { tentativas = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(medir); }) : null;
    ro?.observe(raiz);
    // o balão da resposta (fora do palco) tapa a parte de baixo: quando ele aparece ou cresce, reenquadra
    for (const el of document.querySelectorAll('[data-cobre-palco]')) ro?.observe(el);
    return () => { vivo = false; cancelAnimationFrame(raf); ro?.disconnect(); };
  }, [marcas, raizRef]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mostradas.length) return null;
  const { area, rets } = medidas;
  if (!area.w || !area.h) return null;
  // traço de giz: 6 a 8 px na tela (o círculo ganha +2)
  const largura = Math.max(6, Math.min(8, area.w / 100));
  const ultimoGrupo = Math.max(0, ...mostradas.map((m) => m.grupo || 0));
  // a marca anterior fica apagadinha; o véu do isolar não (apagado, ele deixava a tela só ~20% mais escura)
  const opac = (m) => ((m.grupo || 0) < ultimoGrupo && m.tipo !== 'numerar' && m.tipo !== 'isolar' ? OPACIDADE_ANTERIOR : 1);
  const isolados = mostradas.filter((m) => m.tipo === 'isolar');
  // buracos: os alvos isolados e, com véu na tela, o alvo da marca mais nova (um círculo noutro alvo não fica no escuro)
  const idsBuraco = isolados.length ? [...new Set([...isolados.flatMap((m) => [m.alvo, m.para]),
    ...mostradas.filter((m) => (m.grupo || 0) === ultimoGrupo && m.tipo !== 'zoom').flatMap((m) => [m.alvo, m.para])])] : [];
  const buracos = idsBuraco.filter((id) => id && rets[id]).map((id) => buraco(rets[id], area));
  // borda de giz no recorte só onde não há círculo: círculo + retângulo no mesmo alvo virava uma caixa dentro da elipse
  const circulados = new Set(mostradas.filter((m) => m.tipo === 'circular').map((m) => m.alvo));
  const bordas = idsBuraco.filter((id) => id && rets[id] && !circulados.has(id)).map((id) => buraco(rets[id], area));

  return (
    <svg className={`anot${saindo ? ' anot--saindo' : ''}`} width={area.w} height={area.h} viewBox={`0 0 ${area.w} ${area.h}`} aria-hidden="true">
      {isolados.length > 0 && (
        <defs>
          <mask id={mascaraId} maskUnits="userSpaceOnUse" x="0" y="0" width={area.w} height={area.h}>
            <rect x="0" y="0" width={area.w} height={area.h} fill="#fff" />
            {buracos.map((b, i) => <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill="#000" />)}
          </mask>
        </defs>
      )}
      {/* o véu do isolar fica por baixo das outras marcas */}
      {[...mostradas].sort((a, b) => (b.tipo === 'isolar') - (a.tipo === 'isolar')).map((m) => {
        const ret = rets[m.alvo];
        if (!ret) return null;
        return (
          <g key={`${m.grupo}-${m.tipo}-${m.alvo}-${m.para || ''}`} className="anot-g" style={{ opacity: opac(m) }}>
            <Marca m={m} ret={ret} para={m.para ? rets[m.para] : null} area={area} reduz={reduz} opacidade={1} mascaraId={mascaraId} largura={largura} />
          </g>
        );
      })}
      {/* borda do buraco: brilho amarelo por fora e traço de giz de 4 px (o recorte fica nítido, não um retângulo solto) */}
      {bordas.map((b, i) => (
        <g key={`borda-${i}`} className="anot-g">
          <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} rx="12" fill="none" stroke={TINTA_MARCA} strokeOpacity=".45" strokeWidth="10" />
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill="none" stroke={COR.giz || '#E8EEF4'} strokeWidth="4" />
        </g>
      ))}
    </svg>
  );
}

// Aviso imediato de que ela viu a mão; o botão desiste da pergunta e a aula nem para.
export function SinalMao({ texto = 'Já vi, só termino a frase.', rotuloCancelar = 'Deixa, pode seguir', onCancelar }) {
  useMemo(porEstilo, []);
  return (
    <div className="anot-sinal" role="status" aria-live="polite">
      <svg className="anot-sinal-mao" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11 M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5 M14 10.5V5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6.5 7-2.6 0-4.3-1.4-5.6-3.6L3.2 13a1.4 1.4 0 0 1 2.3-1.6L8 14"
          fill="none" stroke={TINTA_MARCA} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{texto}</span>
      {onCancelar && <button type="button" onClick={onCancelar}>{rotuloCancelar}</button>}
    </div>
  );
}

// Etiqueta fixa quando ela volta a uma cena já vista: a aula continua guardada no ponto onde parou.
export function ChipRevendo({ texto }) {
  useMemo(porEstilo, []);
  return <div className="anot-chip" role="status">{texto}</div>;
}
