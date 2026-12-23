// Cenas de estrutura: diagrama (objetos ligados por setas), mapa_mental, linha_tempo (câmera que anda de data em data),
// zoom (lupa) e metafora (a coisa do dia a dia vira o conceito).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { Img, interpolate, useCurrentFrame } from 'remotion';
import { ALTURA, COR, DISPLAY, LARGURA, MARGEM, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Balao, Camera, Manchete, Placa, SetaFluxo, estiloContorno, lista, prog, useAtivo, useCena, useDurCena, useEntrada,
  usePlano, useQuadro, useResumo } from '../comum.jsx';
import { TratamentoFundo, urlDoFundo } from './cenario.jsx';
import { idItem } from '../elementos.js';
import { Revela, Tira } from '../manga.jsx';
import { Visual, temVisual } from './texto.jsx';

const temManchete = (p) => !!(p.titulo || p.kicker);
const tamManchete = (t) => (String(t || '').length > 18 ? 56 : String(t || '').length > 12 ? 68 : 84);

// Corta a linha entre dois centros na borda dos objetos (meia-largura hw, meia-altura hh).
function bordas(a, b, hw, hh) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy)), 0.45);
  return { x1: a.x + dx * t, y1: a.y + dy * t, x2: b.x - dx * t, y2: b.y - dy * t };
}

// 1. Diagrama: cada nó é um objeto recortado com o nome numa tira; as setas se desenham na palavra.
// O nó atual fica em cor cheia; os outros perdem cor (no fim, todos voltam).
export function CenaDiagrama({ p }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const nos = lista(p.nos);
  const setas = lista(p.setas);
  const resumo = useResumo();
  const a = { x0: MARGEM + 150, x1: LARGURA - MARGEM - 150, y0: temManchete(p) ? 300 : 200, y1: ALTURA - 170 };
  const pos = (n) => ({ x: a.x0 + (a.x1 - a.x0) * (Number(n.x) || 0), y: a.y0 + (a.y1 - a.y0) * (Number(n.y) || 0) });
  const idsNos = nos.map((n, i) => idItem(n, 'no', i));
  const idsSetas = setas.map((s, i) => idItem(s, 'seta', i));
  const ativo = useAtivo([...idsNos, ...idsSetas]);
  const setaAtiva = setas[idsSetas.indexOf(ativo)];
  const brilha = (id) => ativo === id || (setaAtiva && (setaAtiva.de === id || setaAtiva.para === id));
  const P = Object.fromEntries(nos.map((n, i) => [idsNos[i], pos(n)]));
  const D = nos.length > 5 ? 150 : nos.length > 3 ? 190 : 250;
  return (
    <Camera cenario={p.cenario || 'placa'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} />
      {setas.map((s, i) => P[s.de] && P[s.para] && (
        <SetaDiagrama key={idsSetas[i]} id={idsSetas[i]} s={s} a={P[s.de]} b={P[s.para]} hw={D / 2 + 26} hh={D / 2 + 30} ativo={resumo || ativo === idsSetas[i]} frame={frame} reduz={reduz} />
      ))}
      {nos.map((n, i) => <No key={idsNos[i]} id={idsNos[i]} n={n} c={P[idsNos[i]]} d={D} brilha={brilha(idsNos[i])} apagado={!resumo && ativo && !brilha(idsNos[i])} fase={i * 17} />)}
    </Camera>
  );
}

function No({ id, n, c, d, brilha, apagado, fase }) {
  const e = useEntrada(id, { mola: 'assenta', dur: 7, atraso: 1 });
  const tem = temVisual(n);
  return (
    <Alvo id={id} style={{ position: 'absolute', left: c.x - 170, top: c.y - d / 2 - 10, width: 340, display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: brilha ? 2 : 1 }}>
      {tem && <Revela id={id} tamanho={d} ativo={brilha} apagado={apagado} fase={fase}><Visual item={n} tamanho={d} /></Revela>}
      <div style={{ marginTop: tem ? -12 : d / 2 - 30, opacity: e > 0 ? 1 : 0 }}><Placa texto={n.rotulo} p={e} ativo={brilha} mudo={apagado} tamanho={tem ? TXT.tira : 60} /></div>
    </Alvo>
  );
}

function SetaDiagrama({ id, s, a, b, hw, hh, ativo, frame, reduz }) {
  const q = useQuadro(id);
  const p = useEntrada(id, { mola: 'saida', dur: Q.seta });
  const l = bordas(a, b, hw, hh);
  const bola = reduz || !Number.isFinite(q) ? null : interpolate(frame, [q + 8, q + 34], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const vertical = Math.abs(l.y2 - l.y1) > Math.abs(l.x2 - l.x1);
  return <SetaFluxo alvo={id} {...l} p={p} rotulo={s.rotulo} curvaY={s.curva || 0} cor={ativo ? COR.papel : '#A79D88'}
    rotuloY={vertical ? -18 : -78} bola={bola} grossura={20} />;
}

// 9. Mapa mental: objeto central grande, ramos em setas, cada ramo com objeto e tira.
export function CenaMapaMental({ p }) {
  const ramos = lista(p.ramos).slice(0, 6);
  const ids = ramos.map((r, i) => idItem(r, 'ramo', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  // duas colunas, uma de cada lado: nada fica em cima do centro nem corta na borda
  const topo = temManchete(p) ? 168 : 46, c = { x: LARGURA / 2, y: (topo + 690) / 2 };
  const fila = (lado) => Math.ceil((ramos.length - lado) / 2);
  const pts = ramos.map((_, i) => { const lado = i % 2, slot = (690 - topo) / Math.max(1, fila(lado)); return { x: lado ? 1050 : 230, y: topo + slot * (Math.floor(i / 2) + 0.5), slot }; });
  const centro = typeof p.centro === 'object' ? p.centro : { rotulo: p.centro };
  return (
    <Camera cenario={p.cenario || 'noite'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} />
      {ramos.map((r, i) => <Ramo key={ids[i]} id={ids[i]} r={r} c={c} pt={pts[i]} ativo={resumo || !ativo || ativo === ids[i]} />)}
      <Alvo id="centro" style={{ position: 'absolute', left: c.x - 150, top: c.y - 150, width: 300, height: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        {temVisual(centro) && <Revela id="centro" tamanho={230} ativo={!ativo}><Visual item={centro} tamanho={230} /></Revela>}
        <div style={{ marginTop: temVisual(centro) ? -16 : 0 }}><Tira texto={centro.rotulo} estado="atual" tamanho={temVisual(centro) ? 56 : 84} /></div>
      </Alvo>
    </Camera>
  );
}

function Ramo({ id, r, c, pt, ativo }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const p = useEntrada(id, { mola: 'saida', dur: Q.seta });
  const folhas = lista(r.folhas).slice(0, 3), tem = temVisual(r);
  const tam = tem ? Math.min(180, pt.slot - 70 - (folhas.length ? 46 : 0)) : 0, alt = tam + 50 + (folhas.length ? 46 : 0);
  // do centro até a borda do ramo
  const lado = pt.x < c.x ? -1 : 1, dx = pt.x - c.x, dy = pt.y - c.y;
  const l = { x1: c.x + lado * 150, y1: c.y + dy * 0.3, x2: pt.x - lado * 176, y2: c.y + dy * (Math.abs(dx) - 176) / Math.abs(dx) };
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <SetaFluxo {...l} p={p} grossura={16} cor={ativo ? COR.papel : '#A79D88'} />
      <Alvo id={id} style={{ position: 'absolute', left: pt.x - 180, top: pt.y - alt / 2, width: 360, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {tem && <Revela id={id} tamanho={tam} ativo={ativo} apagado={!ativo}><Visual item={r} tamanho={tam} /></Revela>}
        <div style={{ marginTop: temVisual(r) ? -10 : 0, opacity: p > 0 ? 1 : 0 }}><Placa texto={r.rotulo} p={Math.min(1, p * 1.4)} mudo={!ativo} /></div>
        <div style={{ display: 'flex', gap: 18, justifyContent: 'center', marginTop: 4 }}>
          {folhas.map((f, k) => {
            const e = reduz ? (frame >= q + 6 ? 1 : 0) : prog(frame, q + 8 + k * Q.stagger, 8);
            return <span key={k} style={{ fontFamily: DISPLAY, fontSize: TXT.minimo + 4, lineHeight: 1.2, textTransform: 'uppercase', ...estiloContorno(6, COR.giz), opacity: e }}>{typeof f === 'string' ? f : f.texto}</span>;
          })}
        </div>
      </Alvo>
    </div>
  );
}

// 3. Linha do tempo: a data enorme, o objeto da época e o nome; a câmera anda até o evento citado.
export function CenaLinhaTempo({ p }) {
  const frame = useCurrentFrame();
  const { entradas, reduz } = useCena();
  const eventos = lista(p.eventos);
  const ids = eventos.map((e, i) => idItem(e, 'evento', i));
  const ativo = useAtivo(ids);
  const ESP = 520, centro = LARGURA / 2;
  let x = 0;
  ids.forEach((id, i) => { const q = entradas?.[id]; if (q != null && frame >= q - 24) x = reduz ? (frame >= q ? i * ESP : x) : interpolate(prog(frame, q - 24, 24, 'pan'), [0, 1], [x, i * ESP]); });
  return (
    <Camera cenario={p.cenario || 'estrada'} entrada="desliza">
      <div style={{ position: 'absolute', inset: 0, transform: `translateX(${centro - x}px)` }}>
        <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width="1" height="1"><path d={`M -900 612 L ${eventos.length * ESP + 900} 604`} stroke={COR.tinta} strokeWidth={20} /><path d={`M -900 612 L ${eventos.length * ESP + 900} 604`} stroke={COR.papel} strokeWidth={8} strokeDasharray="90 16 40 16" /></svg>
        {eventos.map((e, i) => <Epoca key={ids[i]} id={ids[i]} e={e} x={i * ESP} ativo={ativo === ids[i]} />)}
      </div>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} />
    </Camera>
  );
}

function Epoca({ id, e, x, ativo }) {
  const p = useEntrada(id, { mola: 'assenta', dur: 8, atraso: 1 });
  const quando = String(e.quando ?? '');
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x - 230, top: 150, width: 460, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ fontFamily: DISPLAY, fontSize: quando.length > 6 ? 84 : 124, lineHeight: 1.14, height: 142, whiteSpace: 'nowrap', ...estiloContorno(13, ativo ? COR.impacto : COR.giz), opacity: p > 0 ? (ativo ? 1 : 0.8) : 0.3 }}>{quando}</div>
      {temVisual(e) && <Revela id={id} tamanho={264} ativo={ativo} apagado={!ativo}><Visual item={e} tamanho={264} /></Revela>}
      <div style={{ marginTop: temVisual(e) ? -8 : 60, opacity: p > 0 ? 1 : 0 }}><Placa texto={e.rotulo} p={p} ativo={ativo} mudo={!ativo} /></div>
    </Alvo>
  );
}

// 6. Zoom com lupa: objetos num quadro; a câmera aproxima do alvo citado, aparece o aro da lupa e o resto apaga.
export function CenaZoom({ p }) {
  const frame = useCurrentFrame();
  const dur = useDurCena();
  const { entradas, reduz } = useCena();
  const blocos = lista(p.blocos);
  const focos = lista(p.focos);
  const ids = focos.map((f, i) => idItem(f, 'foco', i));
  const ativo = useAtivo(ids);
  const focoAtivo = focos[ids.indexOf(ativo)];
  const a = { x0: MARGEM, x1: LARGURA - MARGEM, y0: 60, y1: ALTURA - 60 };
  const alvoDe = (f) => {
    const b = blocos.find((x) => x.id === f.alvo);
    if (b) return { x: (Number(b.x) || 0) + (Number(b.w) || 0) / 2, y: (Number(b.y) || 0) + (Number(b.h) || 0) / 2 };
    return { x: Number(f.alvo?.x ?? f.x ?? 0.5), y: Number(f.alvo?.y ?? f.y ?? 0.5) };
  };
  let est = { s: 1, x: 0.5, y: 0.5 };
  ids.forEach((id, i) => {
    const q = entradas?.[id]; if (q == null || frame < q - 6) return;
    const al = alvoDe(focos[i]); const s = Number(focos[i].escala) || 1.8;
    const k = reduz ? 1 : prog(frame, q - 6, Q.zoom, 'pan');
    est = { s: est.s + (s - est.s) * k, x: est.x + (al.x - est.x) * k, y: est.y + (al.y - est.y) * k };
  });
  let volta = 0;
  if (p.voltar_no_fim !== false && ids.length) {
    volta = reduz ? (frame >= dur - 8 ? 1 : 0) : prog(frame, dur - Q.zoomVolta - 8, Q.zoomVolta, 'pan');
    est = { s: est.s + (1 - est.s) * volta, x: est.x + (0.5 - est.x) * volta, y: est.y + (0.5 - est.y) * volta };
  }
  const W = a.x1 - a.x0, H = a.y1 - a.y0;
  const tx = W * (0.5 - est.x * est.s), ty = H * (0.5 - est.y * est.s);
  const lente = useEntrada(ativo || '__', { mola: 'pop', dur: 14, atraso: 8 }) * (1 - volta);
  const rotulo = useEntrada(ativo || '__', { mola: 'pop', dur: 14, atraso: 12 }) * (1 - volta);
  return (
    <Camera cenario={p.cenario || 'mesa'} entrada="nenhuma">
      <Alvo id="base" style={{ position: 'absolute', left: a.x0, top: a.y0, width: W, height: H, transform: `translate(${tx}px, ${ty}px) scale(${est.s})`, transformOrigin: '0 0' }}>
        {p.imagem && <div style={{ position: 'absolute', inset: 0 }}><Visual item={{ imagem: p.imagem }} tamanho="100%" /></div>}
        {blocos.map((b) => {
          const alvo = focoAtivo && focoAtivo.alvo === b.id;
          const fundo = b.cor ? (COR[b.cor] || b.cor) : COR.papel;
          return (
            <Alvo key={b.id} id={b.id ? String(b.id) : undefined} style={{ position: 'absolute', left: (Number(b.x) || 0) * W, top: (Number(b.y) || 0) * H, width: (Number(b.w) || 0.2) * W, height: (Number(b.h) || 0.2) * H,
              boxSizing: 'border-box', background: fundo, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 3, boxShadow: `6px 9px 0 ${COR.tinta}`,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, filter: !focoAtivo || alvo || volta > 0.5 ? undefined : 'brightness(.6) saturate(.4)' }}>
              {(b.desenho || b.icone || b.imagem) && <Visual item={b} tamanho={110} />}
              <div style={{ fontFamily: DISPLAY, fontSize: TXT.tira, lineHeight: 1.18, textTransform: 'uppercase', color: COR.tinta }}>{b.rotulo}</div>
            </Alvo>
          );
        })}
        {focos.map((f, i) => {
          const b = blocos.find((x) => x.id === f.alvo);
          if (!b) return null;
          return <div key={ids[i]} data-alvo={ids[i]} style={{ position: 'absolute', left: (Number(b.x) || 0) * W, top: (Number(b.y) || 0) * H, width: (Number(b.w) || 0.2) * W, height: (Number(b.h) || 0.2) * H, pointerEvents: 'none' }} />;
        })}
      </Alvo>
      {lente > 0 && (
        <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', opacity: Math.min(1, lente) }} width="1280" height="720">
          <g transform={`translate(640 360) scale(${0.7 + 0.3 * lente})`}>
            <line x1={210} y1={210} x2={330} y2={330} stroke={COR.tinta} strokeWidth={56} strokeLinecap="round" />
            <line x1={214} y1={214} x2={326} y2={326} stroke={COR.alerta} strokeWidth={36} strokeLinecap="round" />
            <circle r={290} fill="none" stroke={COR.tinta} strokeWidth={42} />
            <circle r={290} fill="none" stroke={COR.papel} strokeWidth={24} />
            <path d="M -230 -120 A 260 260 0 0 1 -110 -236" fill="none" stroke={COR.giz} strokeWidth={14} strokeLinecap="round" opacity={0.5} />
          </g>
        </svg>
      )}
      {focoAtivo?.rotulo && (
        <Balao x={MARGEM} y={560} w={640} p={rotulo} tamanho={TXT.corpo}>{focoAtivo.rotulo}</Balao>
      )}
    </Camera>
  );
}

// 7. Metáfora: a coisa do dia a dia (esquerda) vira o conceito (direita).
// Um par grande por vez; os pares já vistos descem para uma fila de tiras no pé da cena.
export function CenaMetafora({ p }) {
  if (p.layout === 'distancia') return <MetaforaDistancia p={p} />;
  return <MetaforaPar p={p} />;
}

function MetaforaPar({ p }) {
  const frame = useCurrentFrame();
  const { entradas } = useCena();
  const pares = lista(p.pares).slice(0, 3);
  const ids = pares.map((x, i) => idItem(x, 'par', i));
  const todos = [...ids, ...ids.map((id) => `${id}.conceito`)];
  const ativo = useAtivo(todos);
  const linhaAtiva = ativo ? ativo.replace(/\.conceito$/, '') : null;
  const k = Math.max(0, ids.indexOf(linhaAtiva));
  const par = pares[k] || {};
  const idA = ids[k];
  const qCoisa = entradas?.[idA] ?? Infinity, qConc = entradas?.[`${idA}.conceito`] ?? Infinity;
  const mostraConceito = frame >= qConc;
  const vistos = ids.map((id, i) => ({ id, i })).filter(({ id, i }) => i !== k && Number.isFinite(entradas?.[id]) && frame >= entradas[id]);
  return (
    <Camera cenario={p.cenario || 'cozinha'}>
      {Number.isFinite(qCoisa) && frame >= qCoisa && (mostraConceito
        ? <Manchete key={`c${k}`} kicker={p.titulo_direita} palavra={par.conceito?.rotulo} cor="impacto" id="manchete" q={qConc} tamanho={tamManchete(par.conceito?.rotulo) + 6} />
        : <Manchete key={`a${k}`} kicker={p.titulo_esquerda} palavra={par.coisa?.rotulo} id="manchete" q={qCoisa} tamanho={tamManchete(par.coisa?.rotulo) + 6} />)}
      {idA && <ParGrande key={idA} id={idA} par={par} mostraConceito={mostraConceito} />}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 628, display: 'flex', justifyContent: 'center', gap: 22 }}>
        {vistos.map(({ id, i }) => (
          <div key={id} style={{ display: 'flex', alignItems: 'center' }}>
            <Alvo id={id} style={{ display: 'flex', alignItems: 'center' }}><Visual item={pares[i].coisa} tamanho={74} /><Tira texto={pares[i].coisa?.rotulo} tamanho={38} /></Alvo>
            <Alvo id={`${id}.conceito`} style={{ marginLeft: -6 }}><Tira texto={Number.isFinite(entradas?.[`${id}.conceito`]) && frame >= entradas[`${id}.conceito`] ? `= ${pares[i].conceito?.rotulo}` : '= ?'} tamanho={38} estado="atual" /></Alvo>
          </div>
        ))}
      </div>
    </Camera>
  );
}

function ParGrande({ id, par, mostraConceito }) {
  const c = useEntrada(`${id}.conceito`, { mola: 'assenta', dur: 8 });
  const seta = useEntrada(`${id}.conceito`, { mola: 'saida', dur: Q.seta, atraso: -8 });
  const conceito = par.conceito || {}, idC = `${id}.conceito`;
  return (
    <>
      <Alvo id={id} style={{ position: 'absolute', left: 110, top: 214 }}><Revela id={id} tamanho={390} ativo={!mostraConceito} apagado={false}><Visual item={par.coisa} tamanho={390} /></Revela></Alvo>
      <SetaFluxo x1={530} y1={420} x2={724} y2={420} p={seta} grossura={26} curvaY={-60} cor={COR.papel} />
      <Alvo id={idC} style={{ position: 'absolute', left: 760, top: 214, width: 410, height: 390, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {temVisual(conceito) ? <Revela id={idC} tamanho={390} ativo={mostraConceito}><Visual item={conceito} tamanho={390} /></Revela>
          : c > 0 && <Tira texto={conceito.rotulo} p={c} tamanho={104} giro={-3} estado="atual" />}
      </Alvo>
    </>
  );
}

// ---------- metáfora "perto -> longe" (layout: 'distancia') ----------
// Uma escada espacial num lugar só: o 1º par é o que fica na mão, o 2º um pouco mais longe, o 3º lá longe.
// - coisa.ancora {x, y, w, h} (0..1 do quadro): a coisa JÁ está no fundo (ex.: a bancada e a geladeira da cozinha);
//   ao ser dita, ganha contorno amarelo, placa e a câmera vai até ela (o resto escurece).
// - coisa.lugar 'fora': mora lá fora. Um quadro de mangá se abre na parede e mostra a coisa pequena no fim da rua.
// - sem ancora: desenho em degraus (grande na frente, menor atrás).
// Quando os conceitos entram, a câmera abre o plano e cada coisa ganha a sua placa "= conceito" no lugar dela:
// o mapa fica espacial (perto = rápido, longe = lento) e não vira uma fila de chips.
const DEGRAUS = [{ cx: 330, base: 660, t: 300 }, { cx: 820, base: 560, t: 210 }, { cx: 1110, base: 470, t: 130 }];
const PORTA = { x: 70, y: 214, w: 330, h: 446 };
function foraDaPorta() {
  const { x, y, w, h } = PORTA;
  const ix = x + 18, iy = y + 18, iw = w - 36, ih = h - 18;
  return { ix, iy, iw, ih, hz: iy + ih * 0.46, meio: ix + iw / 2 };
}

function caixaDoPar(par, i) {
  const c = par.coisa || {};
  if (c.ancora) return { x: c.ancora.x * LARGURA, y: c.ancora.y * ALTURA, w: c.ancora.w * LARGURA, h: c.ancora.h * ALTURA };
  if (c.lugar === 'fora') { const f = foraDaPorta(); return { x: f.meio - 48, y: f.hz - 84, w: 96, h: 96 }; }
  const d = DEGRAUS[i] || DEGRAUS[2];
  return { x: d.cx - d.t / 2, y: d.base - d.t, w: d.t, h: d.t };
}

function MetaforaDistancia({ p }) {
  const frame = useCurrentFrame();
  const { entradas, reduz } = useCena();
  const pares = lista(p.pares).slice(0, 3);
  const ids = pares.map((x, i) => idItem(x, 'par', i));
  const caixas = pares.map(caixaDoPar);
  const qs = ids.map((id) => entradas?.[id] ?? Infinity);
  const qcs = ids.map((id) => entradas?.[`${id}.conceito`] ?? Infinity);
  const qConc = Math.min(...qcs);
  const ativo = useAtivo(ids);
  const k = Math.max(0, ids.indexOf(ativo));
  const emConceito = frame >= qConc;
  const ativoC = useAtivo(ids.map((id) => `${id}.conceito`));
  const kc = ativoC ? ids.indexOf(ativoC.replace(/\.conceito$/, '')) : -1;
  const { cena } = useCena();
  const fundo = urlDoFundo(p.fundo || p.lugar_fundo || cena?.def?.fundo || '') || null;
  const temFora = pares.some((x) => x.coisa?.lugar === 'fora');
  // câmera: vai até a coisa que acabou de entrar; abre o plano na hora dos conceitos
  const planos = [{ q: 0, s: 1, x: 640, y: 380 }];
  caixas.forEach((c, i) => planos.push({ q: qs[i], s: pares[i].coisa?.lugar === 'fora' ? 1.12 : 1.1, x: c.x + c.w / 2, y: Math.min(560, c.y + c.h / 2) }));
  planos.push({ q: qConc, s: 1, x: 640, y: 380 });
  const plano = usePlano(planos);
  const resumo = frame >= qConc;
  const focoIdx = resumo ? kc : (ativo ? k : -1);
  const algum = Number.isFinite(qs[0]) && frame >= qs[0];
  const par = pares[k] || {};
  // com todas as placas na tela (fim da cena, ou "Revendo"), a manchete resume o mapa em vez de ficar no último conceito
  const qFechou = Math.max(...qcs); // o último conceito já entra com a manchete de resumo (sem trocar de novo meio segundo depois)
  const fechou = Number.isFinite(qFechou) && frame >= qFechou;
  const resumoPalavra = p.kicker || p.titulo || [p.titulo_esquerda, p.titulo_direita].filter(Boolean).join(' e ');
  const resumoKicker = p.kicker || p.titulo ? [p.titulo_esquerda, p.titulo_direita].filter(Boolean).join(' = ') : '';
  const hud = (
    <>
      {!algum && <Manchete key="m0" palavra={p.titulo_esquerda || p.titulo} id="manchete" alinhar="left" x={MARGEM} w={760} topo={34} tamanho={92} />}
      {algum && !emConceito && <Manchete key={`a${k}`} kicker={p.titulo_esquerda} palavra={par.coisa?.rotulo} id="manchete" q={qs[k]} alinhar="left" x={MARGEM} w={760} topo={34} tamanho={104} />}
      {emConceito && !fechou && <Manchete key={`c${kc}`} kicker={p.titulo_direita} palavra={(pares[kc] || pares[0]).conceito?.rotulo} cor="impacto" id="manchete" q={qcs[kc] ?? qConc} alinhar="left" x={MARGEM} w={760} topo={34} tamanho={104} />}
      {fechou && <Manchete key="resumo" kicker={resumoKicker} palavra={resumoPalavra} cor="impacto" id="manchete" q={qFechou} alinhar="left" x={MARGEM} w={760} topo={34} tamanho={tamManchete(resumoPalavra) + 6} />}
    </>
  );
  return (
    <Camera cenario={p.cenario || 'cozinha'} punch={1} plano={plano} hud={hud}>
      {fundo && <Img src={fundo} style={{ position: 'absolute', left: 0, top: 0, width: LARGURA, height: ALTURA, objectFit: 'cover' }} />}
      {fundo && <TratamentoFundo />}
      {temFora && (() => { const i = pares.findIndex((x) => x.coisa?.lugar === 'fora'); return <Porta par={pares[i]} id={ids[i]} q={qs[i]} />; })()}
      {pares.map((x, i) => !x.coisa?.ancora && x.coisa?.lugar !== 'fora' && (
        <Degrau key={ids[i]} id={ids[i]} item={x.coisa} d={DEGRAUS[i] || DEGRAUS[2]} />
      ))}
      <Holofote caixas={caixas} foco={focoIdx} p={algum ? (reduz ? 1 : prog(frame, qs[0], 10)) : 0} fraco={resumo} />
      {pares.map((x, i) => (
        <MarcaDoPar key={`m${ids[i]}`} id={ids[i]} par={x} c={caixas[i]} ativo={focoIdx === i} ancorado={!!x.coisa?.ancora || x.coisa?.lugar === 'fora'} />
      ))}
    </Camera>
  );
}

// Escurece tudo fora da coisa em foco (sinalização), com o recorte arredondado em volta dela.
function Holofote({ caixas, foco, p, fraco }) {
  if (p <= 0 || foco < 0) return null;
  const c = caixas[foco];
  if (!c) return null;
  const m = 18, r = 4;
  const x = c.x - m, y = c.y - m, w = c.w + 2 * m, h = c.h + 2 * m;
  const buraco = `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width={LARGURA} height={ALTURA}>
      <path d={`M -200 -200 H ${LARGURA + 200} V ${ALTURA + 200} H -200 Z ${buraco}`} fill={COR.tinta} fillRule="evenodd" opacity={(fraco ? 0.3 : 0.5) * p} />
    </svg>
  );
}

// Contorno amarelo desenhado em volta da coisa + placa com o nome; o conceito encaixa na placa ("= CACHE").
function MarcaDoPar({ id, par, c, ativo, ancorado }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const e = useEntrada(id, { mola: 'pop', dur: 14 });
  const ce = useEntrada(`${id}.conceito`, { mola: 'pop', dur: 14 });
  const qc = useQuadro(`${id}.conceito`);
  const traco = !Number.isFinite(q) || frame < q ? 0 : reduz ? 1 : prog(frame, q, 12);
  const m = 14, r = 3;
  const per = 2 * (c.w + c.h + 4 * m);
  const placaY = c.y - 84 < 200 && c.h > 300 ? c.y + 24 : c.y - 84;
  const centro = c.x + c.w / 2;
  // placa presa à coisa, sem sair do quadro: à esquerda cresce para a direita, à direita cresce para a esquerda
  const pos = centro < 380 ? { left: Math.max(30, c.x - 60), tx: '0%', o: '0% 100%' }
    : centro > 900 ? { left: Math.min(LARGURA - 30, c.x + c.w), tx: '-100%', o: '100% 100%' } : { left: centro, tx: '-50%', o: '50% 100%' };
  return (
    <>
      <Alvo id={id} style={{ position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, pointerEvents: 'none' }} />
      {ancorado && ativo && traco > 0 && (
        <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} width="1" height="1">
          {[[COR.tinta, 14], [COR.impacto, 7]].map(([cor, w], i) => (
            <rect key={i} x={c.x - m} y={c.y - m} width={c.w + 2 * m} height={c.h + 2 * m} rx={r} fill="none" stroke={cor} strokeWidth={w}
              strokeDasharray={per} strokeDashoffset={per * (1 - traco)} strokeLinecap="round" />
          ))}
        </svg>
      )}
      <div style={{ position: 'absolute', left: pos.left, top: placaY, transform: `translateX(${pos.tx}) scale(${0.6 + 0.4 * Math.min(1.05, e)})`, opacity: Math.min(1, e * 1.5),
        display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap', transformOrigin: pos.o }}>
        <Placa texto={par.coisa?.rotulo} ativo={ativo} />
        <Alvo id={`${id}.conceito`} style={{ opacity: Number.isFinite(qc) && frame >= qc ? 1 : 0, transform: `translateX(${((1 - Math.min(1, ce)) * -40).toFixed(1)}px)`, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: DISPLAY, fontSize: 58, ...estiloContorno(8, COR.impacto), lineHeight: 1.1 }}>=</span>
          <Placa texto={par.conceito?.rotulo} ativo tamanho={TXT.tira + 4} />
        </Alvo>
      </div>
    </>
  );
}

// Coisa num degrau (sem âncora no fundo): grande na frente, menor atrás.
function Degrau({ id, item, d }) {
  return <div style={{ position: 'absolute', left: d.cx - d.t / 2, top: d.base - d.t }}><Revela id={id} tamanho={d.t}><Visual item={item} tamanho={d.t} /></Revela></div>;
}

// Quadro na parede: abre quando a coisa de fora é dita e mostra a rua com a coisa pequena lá no fim.
function Porta({ par, id, q }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const abre = !Number.isFinite(q) || frame < q - 6 ? 0 : reduz ? 1 : prog(frame, q - 6, 10, 'corte');
  if (abre <= 0) return null;
  const { x, y, w, h } = PORTA, { meio, hz } = foraDaPorta(), rua = urlDoFundo('rua-cidade');
  const poli = (m) => `polygon(${24 + m}px ${m}px, ${w - m}px ${m}px, ${w - 24 - m}px ${h - m}px, ${m}px ${h - m}px)`;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, pointerEvents: 'none', clipPath: `inset(${((1 - abre) * 50).toFixed(1)}% -10%)` }}>
      <div style={{ position: 'absolute', inset: 0, background: COR.tinta, clipPath: poli(0) }} /><div style={{ position: 'absolute', inset: 0, background: COR.papel, clipPath: poli(5) }} />
      <div style={{ position: 'absolute', inset: 0, background: COR.tinta, clipPath: poli(14) }} />
      <div style={{ position: 'absolute', inset: 0, clipPath: poli(18), overflow: 'hidden' }}>{rua && <Img src={rua} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '52% 50%' }} />}</div>
      <div style={{ position: 'absolute', left: meio - x - 48, top: hz - y - 84 }}><Revela id={id} tamanho={96}><Visual item={par.coisa} tamanho={96} /></Revela></div>
    </div>
  );
}
