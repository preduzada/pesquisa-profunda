// Cenas de estrutura: diagrama (objetos ligados por setas de fluxo com pacote correndo), mapa_mental,
// linha_tempo (cartões de calendário numa estrada, câmera que anda), zoom (lupa de vidro) e metafora
// (a coisa do dia a dia em cima da bancada vira o conceito na tela do PC).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { Img, interpolate, useCurrentFrame } from 'remotion';
import { ALTURA, COR, LARGURA, MARGEM, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Balao, Brilhos, Camera, Fantasma, Manchete, Placa, SetaFluxo, estiloContorno, lista, prog, useAtivo, useCena, useDurCena, useEntrada,
  useFlutua, usePlano, useQuadro, useResumo } from '../comum.jsx';
import { urlDoFundo } from './cenario.jsx';
import { idItem } from '../elementos.js';
import { Rotulo, Visual } from './texto.jsx';

const temManchete = (p) => !!(p.titulo || p.kicker);
const tamManchete = (t) => (String(t || '').length > 18 ? 56 : String(t || '').length > 12 ? 68 : 84);

// Corta a linha entre dois centros na borda dos objetos (meia-largura hw, meia-altura hh).
function bordas(a, b, hw, hh) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy)), 0.45);
  return { x1: a.x + dx * t, y1: a.y + dy * t, x2: b.x - dx * t, y2: b.y - dy * t };
}

// 1. Diagrama vivo: cada nó é um objeto grande num pedestal, com placa; setas gordas se desenham
// e um pacote amarelo corre por elas; o nó atual cresce, os outros ficam a 55% (no fim, todos a 100%).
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
  const D = nos.length > 4 ? 120 : 165;
  return (
    <Camera cenario={p.cenario || 'placa'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} />
      {setas.map((s, i) => P[s.de] && P[s.para] && (
        <SetaDiagrama key={idsSetas[i]} id={idsSetas[i]} s={s} a={P[s.de]} b={P[s.para]} hw={D / 2 + 26} hh={D / 2 + 30} ativo={resumo || ativo === idsSetas[i]} frame={frame} reduz={reduz} />
      ))}
      {nos.map((n, i) => <Fantasma key={`f${i}`} id={idsNos[i]} x={P[idsNos[i]].x - D * 0.45} y={P[idsNos[i]].y - D / 2} w={D * 0.9} h={D * 0.9} raio={D} />)}
      {nos.map((n, i) => <No key={idsNos[i]} id={idsNos[i]} n={n} c={P[idsNos[i]]} d={D} brilha={brilha(idsNos[i])} apagado={!resumo && ativo && !brilha(idsNos[i])} fase={i * 17} />)}
    </Camera>
  );
}

function No({ id, n, c, d, brilha, apagado, fase }) {
  const e = useEntrada(id, { mola: 'pop', dur: 14 });
  const flu = useFlutua(brilha ? 5 : 0, 60, fase);
  const tem = n.desenho || n.icone || n.imagem;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: c.x - 130, top: c.y - d / 2 - 10, width: 260, display: 'flex', flexDirection: 'column', alignItems: 'center',
      opacity: Math.min(1, e * 1.5) * (apagado ? 0.55 : 1), transform: `translateY(${flu}px) scale(${(0.5 + 0.5 * e) * (brilha ? 1.08 : 1)})`, transformOrigin: '50% 60%' }}>
      {tem && (
        <div style={{ position: 'relative', width: d + 40, height: d + 20, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', left: 10, right: 10, bottom: -6, height: 30, borderRadius: '50%', background: brilha ? COR.impacto : COR.tinta, opacity: brilha ? 0.9 : 0.35,
            border: brilha ? `${TRACO_GROSSO}px solid ${COR.tinta}` : 'none' }} />
          <div style={{ position: 'relative' }}><Visual item={n} tamanho={d} /></div>
        </div>
      )}
      <Placa texto={n.rotulo} ativo={brilha} cor={n.cor ? (COR[n.cor] || n.cor) : COR.tinta} style={{ marginTop: tem ? 14 : 0 }} tamanho={tem ? TXT.rotulo : TXT.corpo + 4} />
    </Alvo>
  );
}

function SetaDiagrama({ id, s, a, b, hw, hh, ativo, frame, reduz }) {
  const q = useQuadro(id);
  const p = useEntrada(id, { mola: 'saida', dur: Q.seta });
  const l = bordas(a, b, hw, hh);
  const bola = reduz || !Number.isFinite(q) ? null : interpolate(frame, [q + 8, q + 34], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const vertical = Math.abs(l.y2 - l.y1) > Math.abs(l.x2 - l.x1);
  return <SetaFluxo alvo={id} {...l} p={p} rotulo={s.rotulo} curvaY={s.curva || 0} cor={ativo ? COR.fluxo : COR.ceuClaro} opacidade={ativo ? 1 : 0.75}
    rotuloY={vertical ? -18 : -78} bola={bola} grossura={20} />;
}

// 9. Mapa mental: centro herói (sol amarelo), ramos como setas gordas, rótulos em placas e folhas com contorno.
export function CenaMapaMental({ p }) {
  const ramos = lista(p.ramos).slice(0, 6);
  const ids = ramos.map((r, i) => idItem(r, 'ramo', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const c = { x: LARGURA / 2, y: temManchete(p) ? 420 : 380 };
  const ec = useEntrada('centro', { mola: 'pop', dur: 14 });
  const rx = 580, ry = 250;
  const pts = ramos.map((_, i) => { const ang = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, ramos.length) + (ramos.length === 4 ? Math.PI / 4 : 0); return { x: Math.max(MARGEM + 150, Math.min(LARGURA - MARGEM - 150, c.x + rx * Math.cos(ang))), y: c.y + ry * Math.sin(ang) }; });
  const centro = typeof p.centro === 'object' ? p.centro : { rotulo: p.centro };
  return (
    <Camera cenario={p.cenario || 'noite'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} topo={20} />
      {ramos.map((r, i) => <Ramo key={ids[i]} id={ids[i]} r={r} c={c} pt={pts[i]} ativo={resumo || !ativo || ativo === ids[i]} />)}
      <Alvo id="centro" style={{ position: 'absolute', left: c.x - 125, top: c.y - 125, width: 250, height: 250, borderRadius: '50%', boxSizing: 'border-box',
        background: COR.impacto, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`, boxShadow: `0 10px 0 ${COR.tinta}`, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 4, opacity: Math.min(1, ec * 1.5), transform: `scale(${ec})` }}>
        {(centro.desenho || centro.icone || centro.imagem) && <Visual item={centro} tamanho={110} />}
        <div style={{ fontSize: String(centro.rotulo || '').length > 9 ? 34 : 46, fontWeight: 900, textTransform: 'uppercase', color: COR.tinta, lineHeight: 1 }}>{centro.rotulo || ''}</div>
      </Alvo>
      <Brilhos x={c.x} y={c.y} raio={160} p={ec} />
    </Camera>
  );
}

function Ramo({ id, r, c, pt, ativo }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const p = useEntrada(id, { mola: 'saida', dur: Q.seta });
  // da borda do sol até a borda da placa do ramo
  const dx = pt.x - c.x, dy = pt.y - c.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const tPlaca = Math.min(150 / Math.max(1e-6, Math.abs(dx)), 46 / Math.max(1e-6, Math.abs(dy)));
  const l = { x1: c.x + ux * 150, y1: c.y + uy * 150, x2: pt.x - dx * tPlaca - ux * 18, y2: pt.y - dy * tPlaca - uy * 18 };
  const folhas = lista(r.folhas).slice(0, 3);
  const acima = pt.y < c.y - 40;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: ativo ? 1 : 0.5 }}>
      <SetaFluxo {...l} p={p} grossura={18} />
      <Alvo id={id} style={{ position: 'absolute', left: pt.x - 150, top: pt.y - 30 - ((r.desenho || r.icone || r.imagem) ? 88 : 0) - (acima && folhas.length ? 44 : 0), width: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
        opacity: p > 0 ? Math.min(1, p * 1.6) : 0, transform: `scale(${0.6 + 0.4 * Math.min(1, p * 1.3)})` }}>
        {(r.desenho || r.icone || r.imagem) && <Visual item={r} tamanho={80} />}
        <Placa texto={r.rotulo} cor={COR.azulClaro} ativo={false} />
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', order: acima ? -1 : 1 }}>
          {folhas.map((f, k) => {
            const e = reduz ? (frame >= q + 6 ? 1 : 0) : prog(frame, q + 8 + k * Q.stagger, 12);
            return <span key={k} style={{ fontSize: TXT.minimo, fontWeight: 900, ...estiloContorno(6, COR.giz), opacity: e, transform: `rotate(${(k % 2 ? 1 : -1) * 3 * e}deg)` }}>{typeof f === 'string' ? f : f.texto}</span>;
          })}
        </div>
      </Alvo>
    </div>
  );
}

// 3. Linha do tempo: cartões de calendário em postes ao longo de uma estrada; a câmera anda até o evento citado.
export function CenaLinhaTempo({ p }) {
  const frame = useCurrentFrame();
  const { entradas, reduz } = useCena();
  const eventos = lista(p.eventos);
  const ids = eventos.map((e, i) => idItem(e, 'evento', i));
  const ativo = useAtivo(ids);
  const ESP = 420, centro = LARGURA / 2;
  let x = 0;
  ids.forEach((id, i) => { const q = entradas?.[id]; if (q != null && frame >= q - 24) x = reduz ? (frame >= q ? i * ESP : x) : interpolate(prog(frame, q - 24, 24, 'pan'), [0, 1], [x, i * ESP]); });
  return (
    <Camera cenario={p.cenario || 'estrada'} entrada="desliza">
      <div style={{ position: 'absolute', inset: 0, transform: `translateX(${centro - x}px)` }}>
        {eventos.map((e, i) => <Calendario key={ids[i]} id={ids[i]} e={e} x={i * ESP} ativo={ativo === ids[i]} />)}
      </div>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={tamManchete(p.titulo)} />
    </Camera>
  );
}

function Calendario({ id, e, x, ativo }) {
  const pp = useEntrada(id, { mola: 'pop', dur: 14 });
  const flu = useFlutua(ativo ? 4 : 0, 70);
  const quando = String(e.quando ?? '');
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x - 150, top: 210, width: 300, display: 'flex', flexDirection: 'column', alignItems: 'center',
      opacity: pp > 0 ? Math.min(1, pp * 1.5) * (ativo ? 1 : 0.7) : 0.25 }}>
      <div style={{ width: 280, boxSizing: 'border-box', border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 14, background: COR.papel, overflow: 'hidden',
        boxShadow: `0 10px 0 ${COR.tinta}${ativo ? `, 0 0 0 8px ${COR.impacto}` : ''}`, transform: `translateY(${flu}px) scale(${0.55 + 0.45 * Math.min(1.06, pp)})`, transformOrigin: '50% 100%' }}>
        <div style={{ height: 40, background: COR.azulClaro, borderBottom: `${TRACO_GROSSO}px solid ${COR.tinta}`, display: 'flex', justifyContent: 'space-around', alignItems: 'center' }}>
          {[0, 1, 2].map((k) => <div key={k} style={{ width: 14, height: 14, borderRadius: '50%', background: COR.tinta }} />)}
        </div>
        <div style={{ padding: '10px 8px 14px', textAlign: 'center', fontSize: quando.length > 5 ? 56 : 80, fontWeight: 900, color: COR.tinta, lineHeight: 1 }}>{quando}</div>
      </div>
      <div style={{ width: 16, height: 120, background: COR.madeiraEscura, border: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`, marginTop: -2 }} />
      <Rotulo style={{ position: 'absolute', top: 236, width: 400, textAlign: 'center', opacity: pp > 0 ? 1 : 0, fontSize: TXT.corpo }}>{e.rotulo}</Rotulo>
      {(e.desenho || e.icone || e.imagem) && <div style={{ position: 'absolute', top: -96, right: -30 }}><Visual item={e} tamanho={110} /></div>}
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
              boxSizing: 'border-box', background: fundo, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 16, boxShadow: `0 8px 0 ${COR.tinta}`,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: !focoAtivo || alvo || volta > 0.5 ? 1 : 0.4 }}>
              {(b.desenho || b.icone || b.imagem) && <Visual item={b} tamanho={110} />}
              <div style={{ fontSize: TXT.rotulo + 4, fontWeight: 900, textTransform: 'uppercase', color: COR.tinta }}>{b.rotulo}</div>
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
            <line x1={214} y1={214} x2={326} y2={326} stroke={COR.madeira} strokeWidth={36} strokeLinecap="round" />
            <circle r={290} fill="none" stroke={COR.tinta} strokeWidth={42} />
            <circle r={290} fill="none" stroke={COR.fluxoEscuro} strokeWidth={26} />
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

// 7. Metáfora: a coisa do dia a dia em cima da bancada (esquerda) vira o conceito na tela do PC (direita).
// Um par grande por vez; os pares já vistos descem para a fila de figurinhas no pé da cena.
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
          <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 14px 4px 6px', background: COR.tinta, border: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`, borderRadius: 40,
            boxShadow: `0 4px 0 ${COR.tinta}` }}>
            <Alvo id={id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Visual item={pares[i].coisa} tamanho={52} />
              <span style={{ fontSize: TXT.minimo, fontWeight: 900, color: COR.giz, textTransform: 'uppercase' }}>{pares[i].coisa?.rotulo}</span>
            </Alvo>
            <span style={{ fontSize: TXT.minimo, fontWeight: 900, color: COR.impacto }}>=</span>
            {/* conceito ainda não dito: "?" em giz legível (nada de texto a 30% de opacidade, que ninguém lê) */}
            {Number.isFinite(entradas?.[`${id}.conceito`]) && frame >= entradas[`${id}.conceito`]
              ? <Alvo id={`${id}.conceito`} style={{ fontSize: TXT.minimo, fontWeight: 900, color: COR.impacto, textTransform: 'uppercase' }}>{pares[i].conceito?.rotulo}</Alvo>
              : <Alvo id={`${id}.conceito`} style={{ fontSize: TXT.minimo, fontWeight: 900, color: COR.giz, opacity: 0.75 }}>?</Alvo>}
          </div>
        ))}
      </div>
    </Camera>
  );
}

function ParGrande({ id, par, mostraConceito }) {
  const e = useEntrada(id, { mola: 'pop', dur: 16 });
  const c = useEntrada(`${id}.conceito`, { mola: 'pop', dur: 16 });
  const seta = useEntrada(`${id}.conceito`, { mola: 'saida', dur: Q.seta, atraso: -6 });
  const flu = useFlutua(e >= 1 ? 5 : 0, 64);
  const conceito = par.conceito || {};
  return (
    <>
      <Alvo id={id} style={{ position: 'absolute', left: 150, top: 230 + flu, width: 320, height: 330, display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        opacity: Math.min(1, e * 1.5), transform: `translateY(${(1 - Math.min(1, e)) * 160}px) scale(${0.6 + 0.4 * e})`, transformOrigin: '50% 100%' }}>
        <Visual item={par.coisa} tamanho={310} />
      </Alvo>
      <SetaFluxo x1={500} y1={380} x2={700} y2={380} p={seta} grossura={30} curvaY={-50} cor={COR.impacto} />
      <Alvo id={`${id}.conceito`} style={{ position: 'absolute', left: 740, top: 190, width: 420, height: 340, opacity: mostraConceito ? Math.min(1, c * 1.5) : 0,
        transform: `scale(${0.5 + 0.5 * c}) rotate(${(1 - Math.min(1, c)) * 8}deg)`, transformOrigin: '50% 60%' }}>
        <Monitor>
          {conceito.desenho || conceito.icone || conceito.imagem
            ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><Visual item={conceito} tamanho={150} /><span style={{ fontSize: 40, fontWeight: 900, color: COR.impacto, textTransform: 'uppercase' }}>{conceito.rotulo}</span></div>
            : <span style={{ fontSize: String(conceito.rotulo || '').length > 9 ? 56 : 76, fontWeight: 900, textTransform: 'uppercase', lineHeight: 1, textAlign: 'center', ...estiloContorno(10, COR.impacto) }}>{conceito.rotulo}</span>}
        </Monitor>
      </Alvo>
      {mostraConceito && <Brilhos x={950} y={340} raio={240} p={c} />}
    </>
  );
}

// Tela do PC (monitor cartoon) onde o conceito aparece.
function Monitor({ children }) {
  return (
    <div style={{ position: 'relative', width: 420, height: 340 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: 420, height: 280, boxSizing: 'border-box', background: COR.face, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 18,
        boxShadow: `0 8px 0 ${COR.tinta}`, padding: 16 }}>
        <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', background: COR.noite, border: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`, borderRadius: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{children}</div>
      </div>
      <div style={{ position: 'absolute', left: 180, top: 282, width: 60, height: 34, background: COR.face, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderTop: 0 }} />
      <div style={{ position: 'absolute', left: 120, top: 312, width: 180, height: 24, background: COR.face, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 8 }} />
    </div>
  );
}

// ---------- metáfora "perto -> longe" (layout: 'distancia') ----------
// Uma escada espacial num lugar só: o 1º par é o que fica na mão, o 2º um pouco mais longe, o 3º lá longe.
// - coisa.ancora {x, y, w, h} (0..1 do quadro): a coisa JÁ está no fundo (ex.: a bancada e a geladeira da cozinha);
//   ao ser dita, ganha contorno amarelo, placa e a câmera vai até ela (o resto escurece).
// - coisa.lugar 'fora': mora lá fora. Uma porta na parede abre e mostra a coisa pequena no fim da rua.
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
  const fundo = urlDoFundo(p.fundo || p.lugar_fundo || '') || null;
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
    <Camera cenario={p.cenario || 'cozinha'} semFundo={!!fundo} punch={1} plano={plano} hud={hud}>
      {fundo && <Img src={fundo} style={{ position: 'absolute', left: 0, top: 0, width: LARGURA, height: ALTURA, objectFit: 'cover' }} />}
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
  const m = 18, r = 26;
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
  const m = 14, r = 24;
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
        <Placa texto={par.coisa?.rotulo} ativo={ativo} cor={COR.tinta} tamanho={TXT.rotulo + 2} />
        <Alvo id={`${id}.conceito`} style={{ opacity: Number.isFinite(qc) && frame >= qc ? Math.min(1, ce * 1.5) : 0, transform: `scale(${0.5 + 0.5 * Math.min(1.05, ce)})`,
          transformOrigin: '0% 50%', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 52, fontWeight: 900, ...estiloContorno(8, COR.impacto), lineHeight: 1 }}>=</span>
          <Placa texto={par.conceito?.rotulo} cor={COR.impacto} tamanho={TXT.rotulo + 4} />
        </Alvo>
      </div>
    </>
  );
}

// Coisa desenhada num degrau (sem âncora no fundo): grande na frente, menor atrás.
function Degrau({ id, item, d }) {
  const e = useEntrada(id, { mola: 'pop', dur: 16 });
  return (
    <div style={{ position: 'absolute', left: d.cx - d.t / 2, top: d.base - d.t, width: d.t, height: d.t, opacity: Math.min(1, e * 1.5),
      transform: `translateY(${(1 - Math.min(1, e)) * 80}px) scale(${0.6 + 0.4 * e})`, transformOrigin: '50% 100%' }}>
      <Visual item={item} tamanho={d.t} />
    </div>
  );
}

// Porta na parede: fechada até a coisa de fora ser dita; abre e mostra a rua de noite com a coisa pequenininha no fim.
function Porta({ par, id, q }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const abre = !Number.isFinite(q) || frame < q - 6 ? 0 : reduz ? 1 : prog(frame, q - 6, 14, 'saida');
  const e = useEntrada(id, { mola: 'pop', dur: 16 });
  const { x, y, w, h } = PORTA;
  const { ix, iy, iw, ih, hz, meio } = foraDaPorta(); // hz = horizonte
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: LARGURA, height: ALTURA, pointerEvents: 'none' }}>
      <svg style={{ position: 'absolute', left: 0, top: 0 }} width={LARGURA} height={ALTURA}>
        <defs>
          <linearGradient id="porta-ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0B1C33" /><stop offset="1" stopColor="#24507F" /></linearGradient>
          <clipPath id="porta-vao"><rect x={ix} y={iy} width={iw} height={ih} /></clipPath>
        </defs>
        <g clipPath="url(#porta-vao)">
          <rect x={ix} y={iy} width={iw} height={ih} fill="url(#porta-ceu)" />
          {[[ix + 40, iy + 40], [ix + 200, iy + 70], [ix + 250, iy + 30], [ix + 110, iy + 110]].map(([sx, sy], i) => <circle key={i} cx={sx} cy={sy} r={3} fill={COR.impacto} opacity={0.8} />)}
          <path d={`M ${ix} ${hz + 6} Q ${ix + 80} ${hz - 40} ${ix + 160} ${hz} Q ${ix + 230} ${hz - 30} ${ix + iw} ${hz + 4} L ${ix + iw} ${iy + ih} L ${ix} ${iy + ih} Z`} fill="#1E4A2A" stroke={COR.tinta} strokeWidth={5} />
          <path d={`M ${meio - 8} ${hz + 2} L ${meio + 8} ${hz + 2} L ${meio + 120} ${iy + ih} L ${meio - 120} ${iy + ih} Z`} fill="#3B4A5A" stroke={COR.tinta} strokeWidth={5} />
          {[0, 1, 2, 3].map((i) => { const t0 = 0.15 + i * 0.22, t1 = t0 + 0.1; const yy = (t) => hz + 2 + (iy + ih - hz) * t; return <path key={i} d={`M ${meio - 1 - 3 * t0} ${yy(t0)} L ${meio + 1 + 3 * t0} ${yy(t0)} L ${meio + 2 + 6 * t1} ${yy(t1)} L ${meio - 2 - 6 * t1} ${yy(t1)} Z`} fill={COR.impacto} opacity={0.85} />; })}
          <circle cx={meio} cy={hz - 34} r={56} fill={COR.impacto} opacity={0.18 * Math.min(1, e)} />
        </g>
        {/* batente de madeira */}
        <path d={`M ${x} ${y + h} V ${y} H ${x + w} V ${y + h}`} fill="none" stroke={COR.tinta} strokeWidth={34} strokeLinejoin="round" />
        <path d={`M ${x} ${y + h} V ${y} H ${x + w} V ${y + h}`} fill="none" stroke={COR.madeira} strokeWidth={22} strokeLinejoin="round" />
        {/* folha da porta: gira na dobradiça da esquerda */}
        <g transform={`translate(${ix} 0) scale(${1 - 0.86 * abre} 1) translate(${-ix} 0)`}>
          <rect x={ix} y={iy} width={iw} height={ih} fill={COR.madeiraEscura} stroke={COR.tinta} strokeWidth={6} />
          <rect x={ix + 30} y={iy + 34} width={iw - 60} height={ih * 0.36} rx={8} fill="none" stroke={COR.tinta} strokeWidth={5} opacity={0.7} />
          <rect x={ix + 30} y={iy + ih * 0.5} width={iw - 60} height={ih * 0.4} rx={8} fill="none" stroke={COR.tinta} strokeWidth={5} opacity={0.7} />
          <circle cx={ix + iw - 34} cy={iy + ih * 0.47} r={11} fill={COR.impacto} stroke={COR.tinta} strokeWidth={4} />
        </g>
      </svg>
      {/* a coisa lá longe, no fim da rua (pequena de propósito) */}
      <div style={{ position: 'absolute', left: meio - 48, top: hz - 84, width: 96, height: 96, opacity: Math.min(1, e * 1.5) * (abre > 0.5 ? 1 : 0),
        transform: `scale(${0.5 + 0.5 * Math.min(1, e)})`, transformOrigin: '50% 100%' }}>
        <Visual item={par.coisa} tamanho={96} />
      </div>
    </div>
  );
}
