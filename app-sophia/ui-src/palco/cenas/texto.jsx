// Cenas de texto: titulo (abertura ilustrada), palavra (palavra que bate e vira figurinha),
// lista (figurinhas em fila), passos (trilha com pacote correndo) e recap (quadro de cortiça com bilhetes).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COR, LARGURA, MARGEM, MOLAS, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Balao, Brilhos, Camera, Fantasma, ImagemAula, Manchete, Placa, SetaFluxo, clamp, estiloContorno, lista, prog, useAtivo, useCena, useEntrada,
  useFlutua, useQuadro, useQuadroDaPalavra, useResumo } from '../comum.jsx';
import { idItem } from '../elementos.js';
import { Desenho, Icone } from '../desenhos.jsx';
import { molduraPorNome, urlDoPreset } from './cenario.jsx';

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
  if (item?.icone) return <Icone nome={item.icone} tamanho={tamanho} reserva={item.desenho} />;
  if (item?.desenho) return <Desenho nome={item.desenho} tamanho={tamanho} />;
  return null;
}

// Texto de apoio com contorno (rótulo sobre o cenário).
export function Rotulo({ children, tamanho = TXT.rotulo + 2, cor = COR.giz, style }) {
  return <div style={{ fontSize: tamanho, fontWeight: 900, lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '0.01em', ...estiloContorno(7, cor), ...style }}>{children}</div>;
}

// 0. Abertura: manchete à esquerda, desenho herói enorme à direita, objetivo num balão e termos em placas.
export function CenaTitulo({ p }) {
  const t = useEntrada('titulo', { mola: 'saida', dur: Q.entrada });
  const o = useEntrada('objetivo', { mola: 'pop', dur: 16 });
  const termos = lista(p.termos);
  const flu = useFlutua(8, 80);
  const heroi = p.desenho || p.icone || p.imagem ? p : { desenho: 'raio' };
  const tam = String(p.titulo || '').length > 10 ? 96 : 140;
  return (
    <Camera cenario={p.cenario || 'ceu'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor || 'impacto'} alinhar="left" x={MARGEM + 10} w={p.gancho ? 640 : 700} topo={110} tamanho={tam} />
      {p.gancho ? <Gancho g={p.gancho} /> : (<>
        <div style={{ position: 'absolute', left: 760, top: 150 + flu, opacity: t, transform: `scale(${0.6 + 0.4 * t}) rotate(${(1 - t) * -8}deg)`, transformOrigin: '50% 80%' }}>
          <Visual item={heroi} tamanho={400} />
        </div>
        <Brilhos x={960} y={350} raio={230} n={4} p={t} />
      </>)}
      {p.objetivo && (
        <Balao alvo="objetivo" x={MARGEM + 10} y={400} w={p.gancho ? 600 : 640} p={o} tamanho={TXT.corpo - 2}>{p.objetivo}</Balao>
      )}
      <div style={{ position: 'absolute', left: MARGEM + 10, top: 590, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        {termos.map((x, i) => <Termo key={i} id={idItem(x, 'termo', i)} texto={x.texto} />)}
      </div>
    </Camera>
  );
}

// Gancho da abertura: o MESMO site em duas janelas. Na 1ª vez a barra anda devagar (ampulheta girando);
// na palavra do gatilho (padrão "segunda") a 2ª janela abre de uma vez, com raio e brilho.
// g = {lento: "1ª vez", rapido: "2ª vez", gatilho: "segunda"}. Está na tela desde o quadro 0.
function Gancho({ g }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const qG = useQuadroDaPalavra(g.gatilho || 'segunda');
  const qTrig = Number.isFinite(qG) ? qG : 60;
  // a 1ª vez anda devagar e só termina bem depois da 2ª
  const lento = Math.min(1, interpolate(frame, [0, qTrig + 90], [0.04, 1], clamp) ** 1.6);
  const abriu = frame >= qTrig;
  const pop = !abriu ? 0 : reduz ? 1 : spring({ frame: frame - qTrig, fps, config: MOLAS.pop, durationInFrames: 12 });
  const giro = reduz ? 0 : (frame * 4) % 360;
  const flash = reduz || !abriu ? 0 : Math.max(0, 1 - (frame - qTrig) / 10);
  return (<>
    <JanelaSite x={740} y={70} carregou={lento} rotulo={abriu && g.lento_fim ? `${g.lento || '1ª vez'}: ${g.lento_fim}` : g.lento || '1ª vez'} corRotulo={COR.perigo} giro={giro} lento />
    <JanelaSite x={740} y={350} carregou={abriu ? 1 : 0} rotulo={abriu && g.rapido_fim ? `${g.rapido || '2ª vez'}: ${g.rapido_fim}` : g.rapido || '2ª vez'} corRotulo={COR.gramaSombra} pop={pop} flash={flash} />
    <Brilhos x={975} y={460} raio={250} n={4} p={pop} />
  </>);
}

function JanelaSite({ x, y, carregou, rotulo, corRotulo, giro = 0, lento = false, pop = 1, flash = 0 }) {
  const W = 470, H = 236, barra = 46;
  const cheio = carregou >= 1;
  const linha = (w, top) => <div style={{ position: 'absolute', left: 196, top, width: w, height: 16, borderRadius: 8, background: cheio ? COR.tinta : COR.biselClaro, opacity: cheio ? 0.85 : 0.7 }} />;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: W, height: H, boxSizing: 'border-box', border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 16,
      background: COR.papel, boxShadow: `0 9px 0 ${COR.tinta}${flash > 0 ? `, 0 0 0 ${Math.round(14 * flash)}px ${COR.impacto}` : ''}`, overflow: 'hidden',
      transform: lento ? 'rotate(-1.5deg)' : `rotate(1.5deg) scale(${1 + 0.06 * flash})` }}>
      <div style={{ height: barra, background: `linear-gradient(${COR.lunaTopo}, ${COR.luna} 50%, ${COR.lunaBase})`, borderBottom: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`,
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
      <div style={{ position: 'absolute', right: 12, top: barra + 10, transform: lento ? `rotate(${giro > 180 ? 180 : 0}deg)` : `scale(${0.6 + 0.4 * pop})`, transition: 'none' }}>
        <Icone nome={lento ? 'ampulheta' : 'rapido'} tamanho={96} reserva={lento ? 'relogio' : 'raio'} />
      </div>
      <div style={{ position: 'absolute', left: 14, bottom: 10 }}>
        <Placa texto={rotulo} cor={corRotulo} tamanho={TXT.minimo + 2} />
      </div>
    </div>
  );
}

function Termo({ id, texto }) {
  const e = useEntrada(id, { mola: 'pop', dur: Q.entradaCurta });
  return (
    <Alvo id={id} style={{ opacity: Math.min(1, e), transform: `scale(${0.6 + 0.4 * e}) rotate(${(1 - e) * 6}deg)` }}>
      <Placa texto={texto} cor={COR.azulClaro} />
    </Alvo>
  );
}

// 11. Palavras que viram OBJETOS: cada termo é uma carta. No quadro 0 as cartas já estão na mesa, viradas ("?");
// na palavra dita, a carta vira e mostra o desenho/ícone do termo (com um selo, ex. certo ou ampulheta) e o nome
// grande na cor dele. A definição entra embaixo, dividida por carta quando tem uma frase por termo.
// Item: {id?, texto, cor?, destaque?, desenho? | icone? | imagem?, selo?: nome de ícone}.
export function CenaPalavra({ p }) {
  const palavras = lista(p.palavras).slice(0, 3);
  const ids = palavras.map((x, i) => idItem(x, 'palavra', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const d = useEntrada('definicao', { mola: 'pop', dur: 16 });
  const n = Math.max(1, palavras.length);
  const slot = (LARGURA - 2 * MARGEM) / n;
  const w = Math.min(430, slot - 40);
  const temDef = !!p.definicao;
  const frases = temDef ? String(p.definicao).split(/(?<=[.!?])\s+/).filter(Boolean) : [];
  const porCarta = frases.length === n && n > 1;
  const topoCarta = p.kicker ? 126 : 70;
  const hCarta = temDef ? 388 : 470;
  return (
    <Camera cenario={p.cenario || 'noite'}>
      {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={MANCHETE_TOPO} />}
      {palavras.map((x, i) => (
        <Carta key={ids[i]} id={ids[i]} item={x} cx={MARGEM + slot * (i + 0.5)} y={topoCarta} w={w} h={hCarta}
          ativo={ativo === ids[i]} apagado={!resumo && ativo && ativo !== ids[i]} />
      ))}
      {temDef && (porCarta ? (
        <Alvo id="definicao" style={{ position: 'absolute', left: MARGEM, width: LARGURA - 2 * MARGEM, top: topoCarta + hCarta + 26, display: 'flex' }}>
          {frases.map((f, i) => (
            // cada frase da definição entra junto com a carta dela (e todas no {mostra:definicao}, se vier antes)
            <FraseDaCarta key={i} idCarta={ids[i]} d={d} slot={slot}>
              <div style={{ maxWidth: w + 40, padding: '10px 20px 12px', background: COR.papel, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 22,
                boxShadow: `0 6px 0 ${COR.tinta}`, fontSize: TXT.corpo, fontWeight: 800, lineHeight: 1.15, color: COR.tinta, textAlign: 'center' }}>{f}</div>
            </FraseDaCarta>
          ))}
        </Alvo>
      ) : (
        <Balao alvo="definicao" x={190} y={topoCarta + hCarta + 20} w={900} p={d} tamanho={TXT.corpo}>{p.definicao}</Balao>
      ))}
    </Camera>
  );
}
const MANCHETE_TOPO = 40;

function FraseDaCarta({ idCarta, d, slot, children }) {
  const e = useEntrada(idCarta, { mola: 'saida', dur: 12, atraso: 14 });
  const k = Math.max(Math.min(1, e), Math.min(1, d));
  return <div style={{ width: slot, display: 'flex', justifyContent: 'center', opacity: Math.min(1, k * 1.5), transform: `translateY(${(1 - k) * 30}px)` }}>{children}</div>;
}

function Carta({ id, item, cx, y, w, h, ativo, apagado }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const q = useQuadro(id);
  const entrou = Number.isFinite(q) && frame >= q - 6;
  // vira em 12 quadros: fecha (scaleX 1 -> 0) com o verso, abre com a frente; termina NA palavra
  const giro = !entrou ? 0 : reduz ? 1 : prog(frame, q - 6, 12, 'pan');
  const frente = giro >= 0.5;
  const sx = reduz ? 1 : Math.abs(Math.cos(giro * Math.PI));
  const bate = frente && !reduz ? spring({ frame: frame - q, fps, config: MOLAS.pop, durationInFrames: 12 }) : 1;
  const flu = useFlutua(ativo ? 6 : 0, 60);
  const cor = COR[item.cor] || item.cor || (item.destaque ? COR.impacto : COR.giz);
  const texto = String(item.texto || '').toUpperCase();
  const visual = item.desenho || item.icone || item.imagem;
  const tam = texto.length > 9 ? 64 : 84;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: cx - w / 2, top: y + flu, width: w, height: h, opacity: apagado ? 0.55 : 1,
      transform: `scaleX(${sx.toFixed(3)}) scale(${(ativo ? 1.04 : 1) * (frente ? 0.92 + 0.08 * bate : 1)})`, transformOrigin: '50% 50%' }}>
      {frente ? (
        <div style={{ position: 'absolute', inset: 0, boxSizing: 'border-box', borderRadius: 30, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
          background: `linear-gradient(${COR.noiteLuz}, ${COR.noite})`, boxShadow: `0 10px 0 ${COR.tinta}${ativo ? `, 0 0 0 8px ${cor}` : ''}`,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          {visual ? <Visual item={item} tamanho={210} /> : <div style={{ fontSize: 200, fontWeight: 900, lineHeight: 1, ...estiloContorno(14, cor) }}>{texto.slice(0, 1)}</div>}
          <div style={{ fontSize: tam, fontWeight: 900, lineHeight: 1, letterSpacing: '0.01em', whiteSpace: 'nowrap', ...estiloContorno(12, cor) }}>{texto}</div>
          {item.selo && (
            <div style={{ position: 'absolute', right: -26, top: -26, transform: `rotate(10deg) scale(${0.6 + 0.4 * bate})` }}>
              <Icone nome={item.selo} tamanho={110} reserva={item.selo === 'certo' ? 'check' : item.selo === 'errado' ? 'x' : 'relogio'} />
            </div>
          )}
        </div>
      ) : (
        <div style={{ position: 'absolute', inset: 0, boxSizing: 'border-box', borderRadius: 30, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
          background: `repeating-linear-gradient(45deg, ${COR.azul} 0 22px, ${COR.azulBase} 22px 44px)`, boxShadow: `0 10px 0 ${COR.tinta}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 170, height: 170, borderRadius: '50%', background: COR.impacto, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 130, fontWeight: 900, color: COR.tinta, lineHeight: 1 }}>?</div>
        </div>
      )}
    </Alvo>
  );
}

// 8. Lista em figurinhas: cada item é um selo redondo grande com desenho (ou número) e o texto embaixo.
// O atual cresce e ganha aro amarelo; os anteriores ficam a 55%; no fim, tudo a 100%.
export function CenaLista({ p }) {
  const itens = lista(p.itens);
  const ids = itens.map((x, i) => idItem(x, 'item', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const cols = Math.min(4, Math.max(1, itens.length));
  const linhas = Math.ceil(itens.length / cols);
  const larg = (LARGURA - 2 * MARGEM) / cols;
  const topo = p.titulo || p.kicker ? 250 : 150;
  const altLinha = linhas > 1 ? 230 : 330;
  return (
    <Camera cenario={p.cenario || 'mesa'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={String(p.titulo || '').length > 14 ? 64 : 84} />
      {itens.map((x, i) => (
        <Figurinha key={ids[i]} id={ids[i]} item={x} n={i + 1} cx={MARGEM + larg * ((i % cols) + 0.5)} cy={topo + Math.floor(i / cols) * altLinha + (linhas > 1 ? 50 : 90)}
          larg={larg} raio={linhas > 1 ? 70 : 100} ativo={ativo === ids[i]} apagado={!resumo && ativo && ativo !== ids[i]} />
      ))}
    </Camera>
  );
}

function Figurinha({ id, item, n, cx, cy, larg, raio, ativo, apagado }) {
  const e = useEntrada(id, { mola: 'pop', dur: 14 });
  const flu = useFlutua(ativo ? 6 : 0, 60, n * 13);
  const s = (0.5 + 0.5 * e) * (ativo ? 1.1 : 1);
  return (
    <Alvo id={id} style={{ position: 'absolute', left: cx - larg / 2, top: cy - raio, width: larg, display: 'flex', flexDirection: 'column', alignItems: 'center',
      opacity: Math.min(1, e * 1.5) * (apagado ? 0.55 : 1), transform: `translateY(${flu}px) scale(${s})`, transformOrigin: '50% 30%' }}>
      <div style={{ width: raio * 2, height: raio * 2, borderRadius: '50%', boxSizing: 'border-box', background: ativo ? COR.impacto : COR.papel,
        border: `${TRACO_GROSSO}px solid ${COR.tinta}`, boxShadow: `0 8px 0 ${COR.tinta}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: raio * 1.1, fontWeight: 900, color: COR.tinta }}>
        {item.desenho || item.icone || item.imagem ? <Visual item={item} tamanho={raio * 1.35} /> : n}
      </div>
      <Rotulo style={{ marginTop: 22, textAlign: 'center', maxWidth: larg - 16 }}>{item.texto}</Rotulo>
    </Alvo>
  );
}

// 10. Passo a passo: trilha gorda que se enche de estação em estação, com um pacote correndo até a estação atual.
export function CenaPassos({ p }) {
  const frame = useCurrentFrame();
  const { entradas, reduz } = useCena();
  const passos = lista(p.passos).slice(0, 5);
  const ids = passos.map((x, i) => idItem(x, 'passo', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const n = Math.max(1, passos.length);
  const larg = (LARGURA - 2 * MARGEM) / n;
  const y = 380;
  const xs = passos.map((_, i) => MARGEM + larg * (i + 0.5));
  return (
    <Camera cenario={p.cenario || 'ceu'} entrada="desliza">
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={String(p.titulo || '').length > 14 ? 64 : 84} />
      {/* trilha já desenhada desde o quadro 0 (tracejada): a cena nunca começa vazia */}
      <svg style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} width={LARGURA} height={720}>
        <line x1={xs[0]} y1={y} x2={xs[xs.length - 1]} y2={y} stroke={COR.tinta} strokeWidth={16} strokeLinecap="round" opacity={0.55} />
        <line x1={xs[0]} y1={y} x2={xs[xs.length - 1]} y2={y} stroke={COR.giz} strokeWidth={6} strokeDasharray="4 22" strokeLinecap="round" opacity={0.8} />
      </svg>
      {xs.slice(1).map((x, i) => {
        const q = entradas?.[ids[i + 1]];
        const k = q == null ? 0 : reduz ? (frame >= q ? 1 : 0) : prog(frame, q - 14, 14, 'pan');
        return <SetaFluxo key={i} x1={xs[i] + 98} y1={y} x2={x - 102} y2={y} p={k} grossura={26} bola={k > 0 && k < 1 ? k : null} />;
      })}
      {passos.map((x, i) => (Number.isFinite(entradas?.[ids[i]]) && frame >= entradas[ids[i]] ? null : (
        <div key={`v${i}`} style={{ position: 'absolute', left: xs[i] - 90, top: y - 90, width: 180, height: 180, boxSizing: 'border-box', borderRadius: '50%',
          border: `8px dashed ${COR.giz}`, background: 'rgba(10,23,40,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 96, fontWeight: 900, ...estiloContorno(8, COR.giz), opacity: 0.85 }}>{i + 1}</div>
      )))}
      {passos.map((x, i) => <Estacao key={ids[i]} id={ids[i]} n={i + 1} item={x} cx={xs[i]} cy={y} larg={larg} ativo={ativo === ids[i]} apagado={!resumo && ativo && ativo !== ids[i]} />)}
    </Camera>
  );
}

function Estacao({ id, n, item, cx, cy, larg, ativo, apagado }) {
  const e = useEntrada(id, { mola: 'pop', dur: 14 });
  const t = useEntrada(id, { dur: Q.entrada, atraso: 4 });
  const R = 100;
  const sobe = ativo ? -10 : 0;
  if (e <= 0) {
    // estação que ainda vem: aro tracejado com o número (lugar marcado, sem o conteúdo)
    return (
      <Alvo id={id} style={{ position: 'absolute', left: cx - larg / 2, top: cy - R, width: larg, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: 0 }}>
        <div />
      </Alvo>
    );
  }
  return (
    <Alvo id={id} style={{ position: 'absolute', left: cx - larg / 2, top: cy - R + sobe, width: larg, display: 'flex', flexDirection: 'column', alignItems: 'center',
      opacity: (e > 0 ? 1 : 0) * (apagado ? 0.55 : 1) }}>
      <div style={{ position: 'relative', width: 2 * R, height: 2 * R, borderRadius: '50%', boxSizing: 'border-box', border: `${TRACO_GROSSO}px solid ${COR.tinta}`,
        background: ativo ? COR.impacto : COR.papel, boxShadow: `0 8px 0 ${COR.tinta}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        transform: `scale(${e})` }}>
        {item.desenho || item.icone || item.imagem ? <Visual item={item} tamanho={136} /> : <span style={{ fontSize: 96, fontWeight: 900 }}>{n}</span>}
        <div style={{ position: 'absolute', left: -14, top: -14, width: 54, height: 54, borderRadius: '50%', background: COR.azulClaro, border: `${TRACO_GROSSO}px solid ${COR.tinta}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: TXT.minimo, fontWeight: 900, color: COR.giz }}>{n}</div>
      </div>
      <Rotulo style={{ marginTop: 26, textAlign: 'center', maxWidth: larg - 20, opacity: t, transform: `translateY(${(1 - t) * 16}px)` }}>{item.texto}</Rotulo>
    </Alvo>
  );
}

// 13. Recap: quadro de cortiça com bilhetes presos por tachinha, um por conceito, na ordem em que foram aprendidos.
export function CenaRecap({ p }) {
  const cartoes = lista(p.cartoes).slice(0, 4);
  const ids = cartoes.map((x, i) => idItem(x, 'cartao', i));
  const ativo = useAtivo(ids);
  const resumo = useResumo();
  const n = Math.max(1, cartoes.length);
  const gap = 30;
  const w = Math.min(300, (LARGURA - 2 * MARGEM - gap * (n - 1)) / n);
  const x0 = (LARGURA - (w * n + gap * (n - 1))) / 2;
  return (
    <Camera cenario={p.cenario || 'quadro'} entrada="sobe">
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor || 'impacto'} id={p.titulo ? 'titulo' : 'kicker'} tamanho={84} topo={44} />
      {cartoes.map((x, i) => <Fantasma key={`f${i}`} id={ids[i]} x={x0 + i * (w + gap) + 10} y={262} w={w - 20} h={380} raio={10} texto="?" />)}
      {cartoes.map((x, i) => (
        <Bilhete key={ids[i]} id={ids[i]} item={x} x={x0 + i * (w + gap)} y={250} w={w} giro={[-3, 2, -2, 3][i % 4]} ativo={ativo === ids[i]} apagado={!resumo && ativo && ativo !== ids[i]} />
      ))}
    </Camera>
  );
}

function Bilhete({ id, item, x, y, w, giro, ativo, apagado }) {
  const e = useEntrada(id, { mola: 'pop', dur: Q.entrada });
  const g = ativo ? 0 : giro;
  return (
    <Alvo id={id} style={{ position: 'absolute', left: x, top: y, width: w, height: 400, boxSizing: 'border-box', background: COR.papel, border: `${TRACO_GROSSO}px solid ${COR.tinta}`,
      borderRadius: 8, boxShadow: `0 10px 0 ${COR.tinta}${ativo ? `, 0 0 0 8px ${COR.impacto}` : ''}`, opacity: Math.min(1, e * 1.5) * (apagado ? 0.6 : 1),
      transform: `translateY(${(1 - Math.min(1, e)) * -60}px) rotate(${g}deg) scale(${(0.8 + 0.2 * e) * (ativo ? 1.06 : 1)})`, display: 'flex', flexDirection: 'column',
      alignItems: 'center', padding: '34px 14px 16px', gap: 10, textAlign: 'center' }}>
      <div style={{ position: 'absolute', top: -18, left: '50%', marginLeft: -18, width: 36, height: 36, borderRadius: '50%', background: COR.alerta, border: `${TRACO_GROSSO}px solid ${COR.tinta}` }} />
      <Visual item={item} tamanho={140} />
      <div style={{ fontSize: TXT.corpo + 4, fontWeight: 900, textTransform: 'uppercase', color: COR.tinta, lineHeight: 1 }}>{item.titulo}</div>
      {item.texto && <div style={{ fontSize: TXT.rotulo, fontWeight: 700, lineHeight: 1.2, color: COR.tinta }}>{item.texto}</div>}
    </Alvo>
  );
}

export { clamp };
