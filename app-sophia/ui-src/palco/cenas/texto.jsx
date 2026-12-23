// Cenas de texto: titulo (abertura), palavra (quadros de mangá que se abrem), lista (objetos recortados),
// passos (trilha) e recap (fotos presas na parede).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { Img, interpolate, useCurrentFrame } from 'remotion';
import { COR, DISPLAY, LARGURA, MARGEM, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Camera, ImagemAula, Manchete, SetaFluxo, clamp, estiloContorno, lista, prog, useAtivo, useCena, useEntrada, useQuadro, useQuadroDaPalavra, useResumo } from '../comum.jsx';
import { idItem } from '../elementos.js';
import { Icone } from '../desenhos.jsx';
import { LinhasAcao, Revela, Tira, acaso, reticula } from '../manga.jsx';
import { molduraPorNome, urlDoPreset } from './cenario.jsx';

const temVisual = (x) => !!(x && (x.desenho || x.icone || x.imagem));

// Visual de um item: imagem da pasta da aula, ícone pronto (presets) ou desenho embutido.
// moldura (presets.molduras): o visual entra na área útil da moldura (monitor, polaroid, post-it, prancheta...).
export function Visual({ item, tamanho = 120 }) {
  const m = item?.moldura ? molduraPorNome(item.moldura) : null;
  const url = m && urlDoPreset(m.arquivo);
  if (!url) return <Miolo item={item} tamanho={tamanho} />;
  const k = tamanho / Math.max(m.w, m.h), w = m.w * k, h = m.h * k, a = m.area_util;
  return (
    <div style={{ position: 'relative', width: tamanho, height: tamanho }}>
      <div style={{ position: 'absolute', left: (tamanho - w) / 2, top: (tamanho - h) / 2, width: w, height: h }}>
        <Img src={url} alt="" style={{ width: '100%', height: '100%' }} />
        <div style={{ position: 'absolute', left: a.x * w, top: a.y * h, width: a.w * w, height: a.h * h, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Miolo item={item} tamanho={Math.min(a.w * w, a.h * h) * 0.86} />
        </div>
      </div>
    </div>
  );
}
function Miolo({ item, tamanho }) {
  if (item?.imagem) return <ImagemAula arquivo={item.imagem} w={tamanho} h={tamanho} alt={item.rotulo || ''} />;
  // vezes: o mesmo objeto repetido em leque ("mais sementes", "várias contas")
  const v = Math.min(5, Math.round(Number(item?.vezes) || 1));
  if (v > 1 && (item?.icone || item?.desenho)) {
    const t = tamanho * (v > 3 ? 0.56 : 0.64);
    return (
      <div style={{ position: 'relative', width: tamanho, height: tamanho }}>
        {Array.from({ length: v }, (_, i) => { const k = v === 1 ? 0 : i / (v - 1) - 0.5, frente = Math.abs(k) < 0.3; return <div key={i} style={{ position: 'absolute', left: (tamanho - t) / 2 + k * (tamanho - t) * 1.25, top: tamanho - t - (frente ? 0 : tamanho * 0.3) , zIndex: frente ? 2 : 1, transform: `rotate(${(k * 16).toFixed(1)}deg)` }}><Icone nome={item.icone || item.desenho} tamanho={t} reserva={item.desenho} /></div>; })}
      </div>
    );
  }
  if (item?.icone || item?.desenho) return <Icone nome={item.icone || item.desenho} tamanho={tamanho} reserva={item.desenho} />;
  return null;
}

// Texto de apoio com contorno (rótulo sobre o cenário).
export function Rotulo({ children, tamanho = TXT.rotulo + 2, cor = COR.giz, style }) {
  return <div style={{ fontFamily: DISPLAY, fontSize: tamanho * 1.2, lineHeight: 1.18, textTransform: 'uppercase', letterSpacing: '0.01em', ...estiloContorno(7, cor), ...style }}>{children}</div>;
}

// 0. Abertura: manchete à esquerda, objeto herói enorme à direita, objetivo e termos em tiras de papel.
export function CenaTitulo({ p }) {
  const o = useEntrada('objetivo', { mola: 'assenta', dur: 9 });
  const termos = lista(p.termos);
  const tam = String(p.titulo || '').length > 14 ? 96 : String(p.titulo || '').length > 10 ? 110 : 140;
  // onde a manchete acaba (quebra por palavra; a Anton tem uns 0,47 em por letra)
  let linhas = 1, cabe = 0;
  for (const pal of String(p.titulo || '').split(/\s+/)) { const w = (pal.length + 1) * 0.47 * tam * 1.22; if (cabe && cabe + w > (p.gancho ? 650 : 690)) { linhas++; cabe = 0; } cabe += w; }
  const alto = linhas * tam * 1.22 * 1.16 + (p.kicker ? 66 : 0), y0 = Math.max(56, Math.min(150, 690 - alto - (p.objetivo ? 100 : 0) - (termos.length ? 90 : 0))), yB = y0 + alto + 26;
  return (
    <Camera cenario={p.cenario || 'ceu'} calma={0.4}>
      {p.gancho ? <Gancho g={p.gancho} /> : temVisual(p) && (
        <div style={{ position: 'absolute', left: 740, top: 120 }}><Revela id="titulo" tamanho={470} ativo><Visual item={p} tamanho={470} /></Revela></div>
      )}
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor || 'giz'} alinhar="left" x={MARGEM + 10} w={p.gancho ? 650 : 690} topo={y0} tamanho={tam} />
      {p.objetivo && o > 0 && (
        <Alvo id="objetivo" style={{ position: 'absolute', left: MARGEM + 10, top: yB, width: 660 }}><Tira texto={p.objetivo} p={o} tamanho={44} giro={-1.4} /></Alvo>
      )}
      <div style={{ position: 'absolute', left: MARGEM + 10, top: yB + (p.objetivo ? 96 : 8), display: 'flex', gap: 22, flexWrap: 'wrap' }}>
        {termos.map((x, i) => <Termo key={i} id={idItem(x, 'termo', i)} texto={x.texto} />)}
      </div>
    </Camera>
  );
}

// Gancho da abertura: o MESMO site em duas janelas. Na 1ª vez a barra anda devagar (ampulheta girando);
// na palavra do gatilho (padrão "segunda") a 2ª janela abre de uma vez, com o cronômetro.
// g = {lento: "1ª vez", rapido: "2ª vez", gatilho: "segunda"}. Está na tela desde o quadro 0.
function Gancho({ g }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const qG = useQuadroDaPalavra(g.gatilho || 'segunda');
  const qTrig = Number.isFinite(qG) ? qG : 60;
  // a 1ª vez anda devagar e só termina bem depois da 2ª
  const lento = Math.min(1, interpolate(frame, [0, qTrig + 90], [0.04, 1], clamp) ** 1.6);
  const abriu = frame >= qTrig;
  const giro = reduz ? 0 : (frame * 4) % 360;
  const flash = reduz || !abriu ? 0 : Math.max(0, 1 - (frame - qTrig) / 10);
  return (<>
    <JanelaSite x={740} y={70} carregou={lento} rotulo={abriu && g.lento_fim ? `${g.lento || '1ª vez'}: ${g.lento_fim}` : g.lento || '1ª vez'} giro={giro} lento />
    <JanelaSite x={740} y={350} carregou={abriu ? 1 : 0} rotulo={abriu && g.rapido_fim ? `${g.rapido || '2ª vez'}: ${g.rapido_fim}` : g.rapido || '2ª vez'} flash={flash} />
    <LinhasAcao x={975} y={460} raio={280} p={abriu && !reduz ? Math.min(1, (frame - qTrig + 0.5) / 9) : 0} />
  </>);
}

function JanelaSite({ x, y, carregou, rotulo, giro = 0, lento = false, flash = 0 }) {
  const W = 470, H = 236, barra = 46;
  const cheio = carregou >= 1;
  const linha = (w, top) => <div style={{ position: 'absolute', left: 196, top, width: w, height: 16, borderRadius: 8, background: cheio ? COR.tinta : COR.biselClaro, opacity: cheio ? 0.85 : 0.7 }} />;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: W, height: H, boxSizing: 'border-box', border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 4,
      background: COR.papel, boxShadow: `0 9px 0 ${COR.tinta}${flash > 0 ? `, 0 0 0 ${Math.round(14 * flash)}px ${COR.impacto}` : ''}`, overflow: 'hidden',
      transform: lento ? 'rotate(-1.5deg)' : `rotate(1.5deg) scale(${1 + 0.06 * flash})` }}>
      <div style={{ height: barra, background: COR.tintaSuave, borderBottom: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`,
        display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px' }}>
        {[COR.alerta, COR.impacto, COR.certo].map((c, i) => <div key={i} style={{ width: 16, height: 16, borderRadius: 8, background: c, border: `3px solid ${COR.tinta}` }} />)}
        <div style={{ flex: 1, height: 22, marginLeft: 8, borderRadius: 11, background: COR.papel, border: `3px solid ${COR.tinta}`, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round(carregou * 100)}%`, background: cheio ? COR.certo : COR.ambar }} />
        </div>
      </div>
      {/* página: foto e linhas (cinza enquanto carrega) */}
      <div style={{ position: 'absolute', left: 22, top: barra + 16, width: 152, height: 96, borderRadius: 10, border: `4px solid ${COR.tinta}`, boxSizing: 'border-box', overflow: 'hidden',
        background: cheio ? COR.ceu : COR.biselClaro, opacity: cheio ? 1 : 0.7 }}>
        {cheio && <svg width="152" height="96" viewBox="0 0 152 96"><path d="M0 96 L44 44 L76 74 L104 52 L152 96 Z" fill={COR.grama} stroke={COR.tinta} strokeWidth="4" /><circle cx="112" cy="34" r="14" fill={COR.impacto} stroke={COR.tinta} strokeWidth="4" /></svg>}
      </div>
      {linha(140, barra + 22)}{linha(110, barra + 52)}{linha(130, barra + 82)}
      <div style={{ position: 'absolute', right: 12, top: barra + 10, transform: lento ? `rotate(${giro > 180 ? 180 : 0}deg)` : undefined, transition: 'none' }}>
        <Icone nome={lento ? 'ampulheta' : 'rapido'} tamanho={96} reserva={lento ? 'relogio' : 'raio'} />
      </div>
      <div style={{ position: 'absolute', left: 14, bottom: 10 }}>
        <Tira texto={rotulo} estado={lento ? 'normal' : 'atual'} />
      </div>
    </div>
  );
}

function Termo({ id, texto }) {
  const e = useEntrada(id, { mola: 'assenta', dur: 7 });
  return <Alvo id={id} style={{ opacity: e > 0 ? 1 : 0 }}><Tira texto={texto} p={e} /></Alvo>;
}

// Quadro de mangá: borda de tinta, calha de papel, lados inclinados. Fechado = retícula com a silhueta; na palavra,
// o quadro se abre em cor com linhas de foco e o nome bate embaixo.
function Quadro({ id, item, x, y, w, h, corte = 26, ativo, apagado, n = 0 }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const abriu = Number.isFinite(q) && frame >= q;
  const e = !abriu ? 0 : reduz ? 1 : prog(frame, q, 8, 'assenta');
  const clar = abriu && !reduz && frame - q < 2;
  const texto = String(item.texto || item.titulo || '');
  const cor = COR[item.cor] || item.cor || (item.destaque ? COR.impacto : null);
  const poli = (m) => `polygon(${corte + m}px ${m}px, ${w - m}px ${m}px, ${w - corte - m}px ${h - m}px, ${m}px ${h - m}px)`;
  const visual = temVisual(item), lado = Math.min(w * 0.8, h * 0.68), tam = Math.min(92, (w * 1.75) / Math.max(5, texto.length));
  const s = Math.floor(frame / 3);
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform: `scale(${(ativo ? 1.03 : 1) * (1 + 0.06 * (abriu ? 1 - e : 0))})`, zIndex: ativo ? 2 : 1 }}>
      <div style={{ position: 'absolute', inset: 0, filter: `drop-shadow(5px 8px 0 ${COR.tinta})` }}><div style={{ position: 'absolute', inset: 0, background: COR.papel, clipPath: poli(0) }} /></div>
      <div style={{ position: 'absolute', inset: 0, background: COR.tinta, clipPath: poli(9) }} />
      <div style={{ position: 'absolute', inset: 0, clipPath: poli(14), background: clar ? COR.papel : abriu ? cor || ['#B9502E', '#2E6A7A', '#8A6A1F'][n % 3] : '#8E8A80', filter: apagado ? 'saturate(.3) brightness(.62)' : undefined, overflow: 'hidden' }}>
        {abriu && !clar && (
          <svg width={w} height={h} style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 30 }, (_, i) => { const a = ((i + acaso(i + (reduz ? 0 : s % 4) * 40)) / 30) * Math.PI * 2, r = w * (0.42 + 0.16 * acaso(i * 3)), g = 0.02 + 0.035 * acaso(i * 5), cx = w / 2, cy = h * 0.42, R = w * 1.6;
              return <polygon key={i} fill={i % 2 ? 'rgba(10,14,26,.55)' : 'rgba(243,230,201,.42)'} points={`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)} ${cx + R * Math.cos(a + g)},${cy + R * Math.sin(a + g)} ${cx + R * Math.cos(a - g)},${cy + R * Math.sin(a - g)}`} />; })}
          </svg>
        )}
        <div style={{ position: 'absolute', inset: 0, ...reticula(abriu ? 'rgba(10,14,26,.28)' : 'rgba(10,14,26,.6)', abriu ? 11 : 9, abriu ? 2 : 2.7), WebkitMaskImage: abriu ? 'linear-gradient(to top, #000 10%, transparent 75%)' : undefined }} />
      </div>
      <div style={{ position: 'absolute', left: (w - lado) / 2, top: h * 0.42 - lado / 2 }}>
        <Revela id={id} tamanho={lado} ativo={ativo} apagado={apagado} fase={n * 20}>
          {visual ? <Visual item={item} tamanho={lado} /> : <div style={{ width: lado, height: lado, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: lado * 0.8, ...estiloContorno(14, COR.giz) }}>{abriu ? texto.slice(0, 1).toUpperCase() : ''}</div>}
        </Revela>
      </div>
      {item.selo && abriu && <div style={{ position: 'absolute', right: -14, top: -22, transform: `rotate(8deg) scale(${1.3 - 0.3 * e})` }}><Icone nome={item.selo} tamanho={104} /></div>}
      <div style={{ position: 'absolute', left: -30, right: -30, bottom: -20, textAlign: 'center' }}>
        {abriu && <Tira texto={texto} tamanho={Math.max(TXT.tira, tam)} p={reduz ? 1 : prog(frame, q + 1, 7, 'assenta')} estado={apagado ? 'mudo' : ativo ? 'atual' : 'normal'} giro={-1.6 + 1.4 * (n % 2)} />}
      </div>
    </Alvo>
  );
}

// 11. Palavras que viram OBJETOS: cada termo é um quadro de mangá com a silhueta; na palavra dita, abre.
// Item: {id?, texto, cor?, destaque?, desenho? | icone? | imagem?, selo?: nome de ícone}.
export function CenaPalavra({ p }) {
  const palavras = lista(p.palavras).slice(0, 3);
  const ids = palavras.map((x, i) => idItem(x, 'palavra', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const d = useEntrada('definicao', { mola: 'assenta', dur: 9 });
  const n = Math.max(1, palavras.length);
  const w = n === 1 ? 760 : n === 2 ? 540 : 380, corte = 40, gap = -22;
  const x0 = (LARGURA - (w * n + gap * (n - 1))) / 2;
  const topo = p.kicker ? 116 : 60, h = p.definicao ? 410 : 510;
  return (
    <Camera cenario={p.cenario || 'noite'}>
      {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={34} />}
      {palavras.map((x, i) => (
        <Quadro key={ids[i]} id={ids[i]} item={x} n={i} x={x0 + i * (w + gap)} y={topo} w={w} h={h} corte={corte} ativo={ativo === ids[i]} apagado={!resumo && !!ativo && ativo !== ids[i]} />
      ))}
      {p.definicao && d > 0 && (
        <Alvo id="definicao" style={{ position: 'absolute', left: 140, right: 140, top: topo + h + 54, textAlign: 'center' }}><Tira texto={p.definicao} p={d} tamanho={46} giro={0.6} /></Alvo>
      )}
    </Camera>
  );
}

// 8. Lista: cada item é um objeto grande recortado, com o nome numa tira de papel. Alturas alternadas: a fila respira.
export function CenaLista({ p }) {
  const itens = lista(p.itens);
  const ids = itens.map((x, i) => idItem(x, 'item', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const cols = itens.length > 4 ? Math.ceil(itens.length / 2) : Math.max(1, itens.length);
  const linhas = Math.ceil(itens.length / cols);
  const larg = (LARGURA - 2 * 40) / cols;
  const manchete = p.titulo || p.kicker;
  const tam = linhas > 1 ? 170 : [0, 420, 370, 310, 255][cols];
  const y0 = linhas > 1 ? (manchete ? 170 : 60) : (manchete ? 400 : 330) - tam / 2;
  return (
    <Camera cenario={p.cenario || 'mesa'}>
      {itens.map((x, i) => {
        const col = i % cols, lin = Math.floor(i / cols), sobe = linhas > 1 ? 0 : (col % 2 ? 16 : -12);
        return <Item key={ids[i]} id={ids[i]} item={x} n={i + 1} cx={40 + larg * (col + 0.5)} y={y0 + lin * 270 + sobe} larg={larg} tam={tam} ativo={ativo === ids[i]} apagado={!resumo && !!ativo && ativo !== ids[i]} />;
      })}
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={String(p.titulo || '').length > 14 ? 72 : 88} />
    </Camera>
  );
}

function Item({ id, item, n, cx, y, larg, tam, ativo, apagado, numero = false }) {
  const e = useEntrada(id, { mola: 'assenta', dur: 7, atraso: 1 });
  // escala: o tamanho também conta a história (semente 0.6, árvore 1.2). O chão fica na mesma linha.
  const cheio = tam, esc = Math.max(0.5, Math.min(1.3, Number(item.escala) || 1)); tam = Math.round(tam * esc); y += cheio - tam;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: cx - larg / 2, top: y, width: larg, display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: ativo ? 2 : 1 }}>
      <Revela id={id} tamanho={tam} ativo={ativo} apagado={apagado} fase={n * 23}>
        {temVisual(item) ? <Visual item={item} tamanho={tam} /> : <Numeral n={n} tam={tam} />}
      </Revela>
      <div style={{ marginTop: -Math.round(tam * 0.07), maxWidth: larg + 10, opacity: e > 0 ? 1 : 0, position: 'relative' }}>
        <Tira texto={item.texto} p={e} estado={apagado ? 'mudo' : ativo ? 'atual' : 'normal'} />
        {numero && temVisual(item) && <div style={{ position: 'absolute', left: -34, top: -26, fontFamily: DISPLAY, fontSize: 58, lineHeight: 1.1, ...estiloContorno(9, ativo ? COR.impacto : COR.giz) }}>{n}</div>}
      </div>
    </Alvo>
  );
}
const Numeral = ({ n, tam }) => <div style={{ width: tam, height: tam, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: tam * 0.86, lineHeight: 1, ...estiloContorno(14, COR.giz) }}>{n}</div>;

// 10. Passo a passo: objetos em ziguezague ligados por setas que se desenham quando o próximo passo é dito.
export function CenaPassos({ p }) {
  const frame = useCurrentFrame();
  const { entradas, reduz } = useCena();
  const passos = lista(p.passos).slice(0, 5);
  const ids = passos.map((x, i) => idItem(x, 'passo', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const n = Math.max(1, passos.length);
  const larg = (LARGURA - 2 * 40) / n;
  const tam = [0, 400, 330, 280, 226, 184][n];
  const base = p.titulo || p.kicker ? 392 : 340;
  const xs = passos.map((_, i) => 40 + larg * (i + 0.5)), ys = passos.map((_, i) => base + (i % 2 ? 34 : -22));
  return (
    <Camera cenario={p.cenario || 'ceu'} entrada="desliza">
      {xs.slice(1).map((x, i) => {
        const q = entradas?.[ids[i + 1]];
        const k = q == null ? 0 : reduz ? (frame >= q ? 1 : 0) : prog(frame, q - 10, 10, 'pan');
        const vao = tam * 0.46;
        return <SetaFluxo key={i} x1={xs[i] + vao} y1={ys[i] - 30} x2={x - vao - 6} y2={ys[i + 1] - 30} p={k} curvaY={-46} grossura={20} cor={COR.papel} />;
      })}
      {passos.map((x, i) => <Item key={ids[i]} id={ids[i]} item={x} n={i + 1} numero cx={xs[i]} y={ys[i] - tam / 2} larg={larg} tam={tam} ativo={ativo === ids[i]} apagado={!resumo && !!ativo && ativo !== ids[i]} />)}
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={String(p.titulo || '').length > 14 ? 72 : 88} />
    </Camera>
  );
}

// 13. Recap: fotos presas na parede, uma por conceito, na ordem em que foram aprendidas.
export function CenaRecap({ p }) {
  const cartoes = lista(p.cartoes).slice(0, 4);
  const ids = cartoes.map((x, i) => idItem(x, 'cartao', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const n = Math.max(1, cartoes.length), gap = n > 3 ? 14 : 34;
  const w = Math.min(330, (LARGURA - 100 - gap * (n - 1)) / n), x0 = (LARGURA - (w * n + gap * (n - 1))) / 2;
  const topo = p.titulo || p.kicker ? 196 : 120;
  return (
    <Camera cenario={p.cenario || 'quadro'} entrada="sobe">
      {cartoes.map((x, i) => <Foto key={ids[i]} id={ids[i]} item={x} n={i} x={x0 + i * (w + gap)} y={topo + (i % 2 ? 22 : 0)} w={w} giro={[-2.6, 1.8, -1.4, 2.4][i % 4]} ativo={ativo === ids[i]} apagado={!resumo && !!ativo && ativo !== ids[i]} />)}
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor || 'giz'} id={p.titulo ? 'titulo' : 'kicker'} tamanho={84} />
    </Camera>
  );
}

function Foto({ id, item, n, x, y, w, giro, ativo, apagado }) {
  const e = useEntrada(id, { mola: 'assenta', dur: 7, atraso: 2 });
  const H = 440;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x, top: y, width: w, height: H, boxSizing: 'border-box', background: `linear-gradient(170deg, #FBF1DA, ${COR.papel} 55%, #DCC9A2)`, border: `${TRACO_GROSSO - 1}px solid ${COR.tinta}`,
      boxShadow: `7px 11px 0 ${COR.tinta}`, transform: `rotate(${ativo ? giro * 0.3 : giro}deg) scale(${ativo ? 1.05 : 1})`, zIndex: ativo ? 2 : 1, filter: apagado ? 'brightness(.7) saturate(.5)' : undefined }}>
      <div style={{ position: 'absolute', left: 14, right: 14, top: 14, height: 268, background: '#6E7F86', border: `4px solid ${COR.tinta}`, overflow: 'hidden' }}><div style={{ position: 'absolute', inset: 0, ...reticula('rgba(10,14,26,.4)', 10, 2.3) }} /></div>
      <div style={{ position: 'absolute', left: (w - 236) / 2 - 5, top: 22 }}><Revela id={id} tamanho={236} ativo={ativo} fase={n * 19}>{temVisual(item) ? <Visual item={item} tamanho={236} /> : <Numeral n={n + 1} tam={236} />}</Revela></div>
      <div style={{ position: 'absolute', left: 6, right: 6, top: 298, textAlign: 'center', color: COR.tinta, opacity: e > 0 ? 1 : 0, clipPath: `inset(0 ${((1 - e) * 100).toFixed(1)}% 0 0)` }}>
        <div style={{ fontFamily: DISPLAY, fontSize: Math.min(54, (w * 1.7) / Math.max(5, String(item.titulo || '').length)), textTransform: 'uppercase', lineHeight: 1.18 }}>{item.titulo}</div>
        {item.texto && <div style={{ fontSize: TXT.minimo, fontWeight: 800, lineHeight: 1.1 }}>{item.texto}</div>}
      </div>
    </Alvo>
  );
}

export { clamp, temVisual };
