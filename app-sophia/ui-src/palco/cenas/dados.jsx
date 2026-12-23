// Cenas de dados e checagem: numero (o número vira objeto: pilhas do próprio objeto, figuras que acendem, cartão de calendário
// ou número gigante), versus (mito em vermelho x fato em verde, com X de pincel), codigo (janela com balão na linha
// citada) e pergunta (tira grande e respostas em papel).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COR, DISPLAY, FONTE_MONO, LARGURA, MARGEM, MOLAS, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Balao, Camera, Manchete, clamp, estiloContorno, lista, prog, useAtivo, useCena, useEntrada, useQuadro } from '../comum.jsx';
import { idItem } from '../elementos.js';
import { EstadoVisual } from '../desenhos.jsx';
import { LinhasAcao, PapelPicado, Revela, Tira, acaso, reticula } from '../manga.jsx';
import { Rotulo, Visual, temVisual } from './texto.jsx';

const fmt = (v, casas) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// 4. Número que vira objeto. A contagem TERMINA na palavra do valor (3 q antes); dígito final com overshoot.
// objeto: 'contador' (padrão), 'pilhas' (o objeto da base se repete até dar o valor; 'cilindros' é o nome antigo), 'medidor' (ponteiro) ou 'calendario' (cartão).
export function CenaNumero({ p }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const fimContagem = useQuadro('valor') + Q.antecipa;
  const ini = fimContagem - Q.contagem;
  const valor = Number(p.valor) || 0;
  const casas = Number.isInteger(p.casas) ? p.casas : (Number.isInteger(valor) ? 0 : 1);
  const r = useEntrada('rotulo', { mola: 'pop', dur: 14 });
  const objeto = p.objeto === 'cilindros' ? 'pilhas' : p.objeto || 'contador';
  // pilhas: a manchete está completa desde o quadro 0 (kicker + número na base, "1×"); a contagem só sobe
  const desdeInicio = objeto === 'pilhas';
  const comecou = desdeInicio || (Number.isFinite(ini) && frame >= (reduz ? fimContagem - Q.antecipa : ini));
  const k = !Number.isFinite(ini) || frame < (reduz ? fimContagem - Q.antecipa : ini) ? 0 : reduz ? 1 : prog(frame, ini, Q.contagem, 'crava');
  const pop = reduz || frame < fimContagem ? 1 : 1 + 0.1 * (1 - spring({ frame: frame - fimContagem, fps, config: MOLAS.pop, durationInFrames: Q.entradaCurta }))
    * interpolate(frame - fimContagem, [0, 2], [0, 1], clamp);
  const v0 = desdeInicio ? Number(p.base?.valor) || 0 : 0;
  const texto = `${p.prefixo || ''}${fmt(v0 + (valor - v0) * k, casas)}${p.sufixo || ''}`;
  const cor = COR[p.cor] || p.cor || COR.impacto;
  // a faixa ocupa a largura para centralizar; o data-alvo fica só no número (caixa justa para as marcas)
  const numeroEm = (style, tam) => (
    <div style={{ position: 'absolute', textAlign: 'center', whiteSpace: 'nowrap', fontFamily: DISPLAY, lineHeight: 1.16, fontSize: tam, fontVariantNumeric: 'tabular-nums',
      ...estiloContorno(Math.round(tam / 11), cor), opacity: comecou ? 1 : 0, ...style }}>
      <Alvo id="valor" style={{ display: 'inline-block', transform: `scale(${pop})` }}>{texto}</Alvo>
    </div>
  );
  return (
    <Camera cenario={p.cenario || 'noite'}>
      {objeto === 'pilhas' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={42} />}
        {numeroEm({ left: 0, width: LARGURA, top: 92 }, 150)}
        <Pilhas p={p} k={k} valor={valor} />
      </>}
      {objeto === 'medidor' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={42} />}
        <Medidor k={k} parte={valor / (Number(p.maximo) || 100)} item={temVisual({ icone: p.icone_valor, desenho: p.desenho_valor }) ? { icone: p.icone_valor, desenho: p.desenho_valor } : { icone: 'rosto-feliz' }} />
        {numeroEm({ left: 0, width: LARGURA, top: 92 }, 150)}
      </>}
      {objeto === 'calendario' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={30} />}
        <div style={{ position: 'absolute', left: 340, top: 120, width: 600, height: 380, boxSizing: 'border-box', background: COR.papel, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
          borderRadius: 3, boxShadow: `8px 12px 0 ${COR.tinta}`, overflow: 'hidden', opacity: comecou ? 1 : 0, transform: `rotate(${(1 - k) * -6}deg) scale(${0.7 + 0.3 * k})` }}>
          <div style={{ height: 90, background: COR.alerta, borderBottom: `${TRACO_GROSSO + 2}px solid ${COR.tinta}` }} />
        </div>
        {numeroEm({ left: 340, width: 600, top: 270, ...estiloContorno(0, COR.tinta), textShadow: 'none' }, 150)}
      </>}
      {objeto === 'contador' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={60} />}
        <LinhasAcao x={LARGURA / 2} y={310} raio={430} n={26} achata={0.55} p={reduz || frame < fimContagem ? 0 : Math.min(1, (frame - fimContagem + 0.5) / 10)} />
        {numeroEm({ left: 0, width: LARGURA, top: 150 }, 280)}
      </>}
      {p.rotulo && (
        <div style={{ position: 'absolute', left: MARGEM, right: MARGEM, top: objeto === 'pilhas' || objeto === 'medidor' ? 272 : objeto === 'contador' ? 500 : 570, textAlign: 'center', opacity: r > 0 ? 1 : 0 }}>
          <Alvo id="rotulo" style={{ display: 'inline-block' }}>
            <Tira texto={p.rotulo} p={Math.min(1, r)} tamanho={objeto === 'contador' ? 62 : 46} />
          </Alvo>
        </div>
      )}
      {p.fonte && <div style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', top: 276, fontSize: TXT.minimo, fontWeight: 700, ...estiloContorno(4, COR.giz), opacity: r }}>{p.fonte}</div>}
    </Camera>
  );
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
// O objeto da base se repete até somar o valor: 1 pilha vira 3,3 pilhas. Contar com os olhos vale mais que ler o número.
// Razão fora de 1 a 10: um objeto só de cada lado, com o tamanho (área) na proporção.
function Pilhas({ p, k, valor }) {
  const { reduz } = useCena();
  const b = p.base || {}, v0 = Number(b.valor) || 1, razao = valor / v0;
  const itemB = temVisual(b) ? b : { icone: 'moedas' }, itemV = temVisual({ icone: p.icone_valor, desenho: p.desenho_valor }) ? { icone: p.icone_valor, desenho: p.desenho_valor } : itemB;
  const unidades = razao >= 1 && razao <= 10;
  const n = Math.max(1, Math.ceil(razao - 0.001)), larga = n <= 4 ? n : Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2);
  const chao = 606, un = Math.min(196, 690 / (larga * 0.94));
  const tamB = unidades ? un : 300 * Math.min(1, Math.sqrt(1 / razao)), tamV = 300 * Math.min(1, Math.sqrt(razao));
  // de baixo para cima, cada fileira com um a menos; a sobra (0,3 de pilha) é o mesmo objeto menor, no fim
  const lugares = [];
  if (unidades) for (let f = larga, y = 0, falta = n; falta > 0 && f > 0; f--) { const q = Math.min(f, falta); for (let i = 0; i < q; i++) lugares.push([(i - (q - 1) / 2) * un * 0.94, y]); falta -= q; y += un * 0.72; }
  const atual = v0 + (valor - v0) * k;
  const nome = (texto, x, forte) => texto && <div style={{ position: 'absolute', left: x - 220, width: 440, top: chao + 4, textAlign: 'center' }}><Tira texto={texto} estado={forte ? 'atual' : 'normal'} /></div>;
  return (<>
    <div style={{ position: 'absolute', left: 290 - tamB / 2, top: chao - tamB }}><Visual item={itemB} tamanho={tamB} /></div>
    {unidades ? lugares.map(([dx, dy], i) => {
      const fim = Math.min(1, razao - i), t = un * (fim < 0.97 ? Math.max(0.42, Math.sqrt(fim)) : 1), parte = clamp01((atual / v0 - i) / fim);
      if (k <= 0 || parte <= 0.02) return null;
      const cai = reduz ? 1 : clamp01(parte * 2.2);
      return <div key={i} style={{ position: 'absolute', left: 860 + dx - un / 2, top: chao - t - dy, zIndex: 20 - i, transform: `translateY(${(-120 * (1 - cai) * (1 - cai)).toFixed(1)}px) rotate(${((acaso(i) - 0.5) * 7).toFixed(1)}deg)` }}><Visual item={itemB} tamanho={t} /></div>;
    }) : <div style={{ position: 'absolute', left: 870 - tamV / 2, top: chao - tamV, transform: `scale(${0.3 + 0.7 * k})`, transformOrigin: '50% 100%', opacity: k > 0 ? 1 : 0 }}><Visual item={itemV} tamanho={tamV} /></div>}
    {nome(b.rotulo, 290, false)}
    {k > 0.9 && nome(p.rotulo_valor, 860, true)}
    {k <= 0 && <div style={{ position: 'absolute', left: 860 - 110, top: chao - 230, width: 220, textAlign: 'center', fontFamily: DISPLAY, fontSize: 190, lineHeight: 1.1, ...estiloContorno(14, COR.papel) }}>?</div>}
  </>);
}

// Parte de um todo: 20 figuras, cada uma vale 5%. As contadas acendem em cor; o resto fica em silhueta.
function Medidor({ k, item, parte }) {
  const cheias = Math.round(20 * Math.max(0, Math.min(1, parte)) ), acesas = cheias * k, t = 118;
  return Array.from({ length: 20 }, (_, i) => {
    const acende = i < acesas - 0.001, col = i % 10, lin = Math.floor(i / 10), novo = acende && i > acesas - 1.2 && k < 1;
    return (
      <div key={i} style={{ position: 'absolute', left: 60 + col * 116, top: 366 + lin * 138, zIndex: lin, transform: `translateY(${novo ? -16 : 0}px) rotate(${((acaso(i) - 0.5) * 5).toFixed(1)}deg)` }}>
        <EstadoVisual.Provider value={{ modo: acende ? 'cor' : 'silhueta', mudo: 0 }}><Visual item={item} tamanho={t} /></EstadoVisual.Provider>
      </div>
    );
  });
}

// 2. Versus / mito x fato: tela dividida na diagonal; o mito em vermelho leva um risco no texto e um carimbo X
// em cima do desenho; o fato em verde ganha um bilhete amarelo com o destaque.
export function CenaVersus({ p }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const esq = useEntrada('esquerda', { mola: 'saida', dur: Q.entrada });
  const dir = useEntrada('direita', { mola: 'saida', dur: Q.entrada });
  const risco = useEntrada('risco', { mola: 'pop', dur: 12 });
  const qRisco = useQuadro('risco');
  const traco = Number.isFinite(qRisco) && frame >= qRisco ? (reduz ? 1 : prog(frame, qRisco, 8)) : 0;
  const dest = useEntrada('destaque', { mola: 'assenta', dur: 8 });
  const ativo = useAtivo(['esquerda', 'risco', 'direita', 'destaque']);
  const L = p.esquerda || {}, R = p.direita || {};
  const esqAtiva = ativo === 'esquerda' || ativo === 'risco';
  const topo = p.titulo ? 70 : 0;
  const mudo = (id) => !!ativo && (id === 'esquerda' ? !esqAtiva : esqAtiva && dir > 0);
  const lado = (d, id, x, e, risca) => (
    <div style={{ position: 'absolute', left: x, top: 150 + topo, width: 520, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {temVisual(d) && <Revela id={id} tamanho={300} ativo={ativo === id} apagado={mudo(id)}><Visual item={d} tamanho={300} /></Revela>}
      {d.texto && e > 0 && (
        <div style={{ position: 'relative', marginTop: 6 }}>
          <Tira texto={d.texto} p={Math.min(1, e)} estado={mudo(id) ? 'mudo' : 'normal'} />
          {risca > 0 && <svg style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible' }} viewBox="0 0 100 40" preserveAspectRatio="none"><path d={`M2 24 Q ${50 * risca} 14 ${2 + 96 * risca} 20`} fill="none" stroke={COR.alerta} strokeWidth="10" vectorEffect="non-scaling-stroke" strokeLinecap="round" /></svg>}
        </div>
      )}
    </div>
  );
  return (
    <Camera cenario={p.cenario || 'noite'} entrada="nenhuma">
      <svg style={{ position: 'absolute', left: 0, top: 0 }} width="1280" height="720">
        {/* os dois lados já estão na tela no quadro 0 (fracos); cada um acende quando é dito */}
        <polygon points="-10,-10 706,-10 580,730 -10,730" fill="#8E1F1B" opacity={0.42 + 0.34 * Math.min(1, esq) * (esqAtiva || !ativo ? 1 : 0.4)} />
        <polygon points="706,-10 1290,-10 1290,730 580,730" fill="#1E5A4A" opacity={0.42 + 0.34 * Math.min(1, dir)} />
        <polygon points="692,-10 726,-10 600,730 566,730" fill={COR.tinta} /><polygon points="702,-10 716,-10 590,730 576,730" fill={COR.papel} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, ...reticula('rgba(10,14,26,.34)', 12, 2.4), WebkitMaskImage: 'linear-gradient(to top, #000, transparent 60%)' }} />
      {[[L, 30, COR.papel, esq], [R, 730, COR.papel, dir]].map(([d, x, cor, e], i) => (
        <div key={i} style={{ position: 'absolute', left: x, top: 26 + topo, width: 520, textAlign: 'center', fontFamily: DISPLAY, fontSize: Math.min(104, 1050 / Math.max(4, String(d.titulo || '').length)), textTransform: 'uppercase', whiteSpace: 'nowrap', height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1.16,
          ...estiloContorno(12, cor), opacity: 0.6 + 0.4 * Math.min(1, e) }}>{d.titulo}</div>
      ))}
      {p.titulo && <Manchete palavra={p.titulo} tamanho={52} topo={8} />}
      <Alvo id="esquerda" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{lado(L, 'esquerda', 30, esq, traco)}</Alvo>
      <Alvo id="risco" style={{ position: 'absolute', left: 150, top: 180 + topo, width: 280, height: 240, opacity: risco > 0 ? 1 : 0, pointerEvents: 'none' }}>
        <svg width="280" height="240" viewBox="0 0 280 240" style={{ overflow: 'visible' }}>
          {[['M34 26 Q 120 100 250 216', 0], ['M246 22 Q 160 96 26 220', 0.45]].map(([d, at], i) => { const k = Math.max(0, Math.min(1, (traco - at) / 0.55)); return [[COR.tinta, 40], [COR.alerta, 24]].map(([c, w]) => <path key={`${i}${c}`} d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - k} opacity={k > 0 ? 1 : 0} />); })}
        </svg>
      </Alvo>
      <Alvo id="direita" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{lado(R, 'direita', 730, dir, 0)}</Alvo>
      {R.destaque && dest > 0 && (
        <Alvo id="destaque" style={{ position: 'absolute', left: 700, top: (temVisual(R) ? 580 : 440) + topo * 0.4, width: 560, textAlign: 'center' }}><Tira texto={R.destaque} p={dest} estado="atual" tamanho={54} giro={-2.4} /></Alvo>
      )}
    </Camera>
  );
}

// Entrada simples por quadro (para listas dentro de um map, sem hook).
function entradaSimples(frame, ini, reduz) {
  if (frame < ini) return 0;
  return reduz ? 1 : interpolate(frame, [ini, ini + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
}

// 5. Código: janela do Bloco de Notas grande, linhas em cascata; a linha citada ganha faixa amarela
// e um balão de quadrinho com a nota; o resto apaga para 40%.
export function CenaCodigo({ p }) {
  const frame = useCurrentFrame();
  const { reduz } = useCena();
  const linhas = lista(p.linhas).slice(0, 12);
  const dests = lista(p.destaques);
  const ids = dests.map((d, i) => idItem(d, 'linha', d.linha ?? i));
  const ativo = useAtivo(ids);
  const dAtivo = dests[ids.indexOf(ativo)];
  const j = useEntrada('janela', { mola: 'saida', dur: Q.entrada });
  const qAtivo = useQuadro(ativo || '__');
  const faixa = dAtivo ? (reduz ? 1 : prog(frame, qAtivo, 8)) : 0;
  const balao = useEntrada(ativo || '__', { mola: 'pop', dur: 14, atraso: 4 });
  const ALT = Math.min(44, 440 / Math.max(1, linhas.length));
  const x = 64, y = p.titulo || p.kicker ? 176 : 80, w = 770;
  const yLinha = (n) => y + 52 + 14 + (n - 1) * ALT;
  return (
    <Camera cenario={p.cenario || 'mesa'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={64} alinhar="left" x={x} />
      <Alvo id="janela" style={{ position: 'absolute', left: x, top: y, width: w, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 3, background: COR.papel,
        opacity: j, transform: `translateY(${(1 - j) * 40}px)`, boxShadow: `8px 12px 0 ${COR.tinta}`, overflow: 'hidden' }}>
        <div style={{ height: 52, background: COR.tintaSuave, color: COR.giz, fontSize: TXT.minimo, fontWeight: 800,
          display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: `${TRACO_GROSSO - 2}px solid ${COR.tinta}` }}>{p.arquivo || 'sem título.txt'}</div>
        <div style={{ padding: '14px 0 18px', fontFamily: FONTE_MONO, fontSize: Math.max(18, Math.min(TXT.minimo, (w - 100) / (0.61 * Math.max(10, ...linhas.map((l) => String(l).length))))), position: 'relative' }}>
          {linhas.map((l, i) => {
            const n = i + 1;
            const ent = reduz ? 1 : prog(frame, 6 + i * 3, 10);
            const marcada = dAtivo && Number(dAtivo.linha) === n;
            return (
              <div key={i} data-alvo={`linha-${n}`} style={{ height: ALT, display: 'flex', alignItems: 'center', whiteSpace: 'pre', position: 'relative', color: COR.tinta,
                opacity: ent * (dAtivo && !marcada ? 0.4 : 1) }}>
                {marcada && <div style={{ position: 'absolute', left: 0, top: 2, bottom: 2, width: `${faixa * 100}%`, background: COR.impacto }} />}
                <span style={{ position: 'relative', flex: 'none', width: 56, textAlign: 'right', paddingRight: 16, color: COR.tintaSuave }}>{n}</span>
                <span style={{ position: 'relative', fontWeight: marcada ? 800 : 500 }}>{l}</span>
              </div>
            );
          })}
        </div>
      </Alvo>
      {dests.map((d, i) => (d.id && Number(d.linha) >= 1 ? <div key={ids[i]} data-alvo={ids[i]} style={{ position: 'absolute', left: x + TRACO_GROSSO, top: yLinha(Number(d.linha)), width: w - 2 * TRACO_GROSSO, height: ALT, pointerEvents: 'none' }} /> : null))}
      {dAtivo?.nota && (
        <Balao x={x + w + 30} y={Math.max(60, yLinha(Number(dAtivo.linha)) - 150)} w={LARGURA - (x + w + 30) - 60} p={balao} tamanho={TXT.rotulo}
          rabo={{ x: 30, dx: -90, dy: Math.min(150, yLinha(Number(dAtivo.linha)) + ALT / 2 - Math.max(60, yLinha(Number(dAtivo.linha)) - 150) - 100) }}>{dAtivo.nota}</Balao>
      )}
    </Camera>
  );
}

// 12. Pergunta: a pergunta numa tira grande, uma figura por opção e respostas em papel, clicáveis;
// o palco pausa no fim da cena até a resposta (ou "pular"). Resposta = carimbo ISSO! ou NÃO.
export function CenaPergunta({ p }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { cena, respostas, responder, reduz } = useCena();
  const pq = useEntrada('pergunta', { mola: 'assenta', dur: 9 });
  const qOp = useQuadro('opcoes');
  const opcoes = lista(p.opcoes).slice(0, 4);
  const resp = cena ? respostas?.[cena.id] : undefined;
  const respondida = resp !== undefined && resp !== null;
  const acertou = respondida && resp === p.certa;
  const fb = respondida ? (resp === -1 ? (p.feedback_pulou || 'Tranquilo, depois a gente volta nela.') : acertou ? p.feedback_certo : p.feedback_errado) : '';
  // o carimbo só entra quando o retorno não começa pela mesma palavra
  const carimbo = respondida && resp !== -1 && !/^\s*(isso|n[ãa]o)\b/i.test(fb || '');
  // figuras das opções (opcoes_desenho): enchem a cena enquanto ela pergunta e depois encolhem para dentro dos botões
  const figs = lista(p.opcoes_desenho).slice(0, opcoes.length).map((d) => (typeof d === 'string' ? { desenho: d, icone: d } : d));
  const some = !Number.isFinite(qOp) ? 0 : reduz ? (frame >= qOp ? 1 : 0) : prog(frame, qOp - 9, 9, 'entrada');
  return (
    <Camera cenario={p.cenario || 'noite'} punch={1.05} calma={0.8}>
      {acertou && !reduz && <PapelPicado sozinho />}
      {figs.length > 0 && some < 1 && (
        <div style={{ position: 'absolute', left: 60, right: 60, top: 270, height: 380, display: 'flex', justifyContent: 'space-around', alignItems: 'center', opacity: 1 - some, transform: `scale(${1 - 0.3 * some})` }}>
          {figs.map((f, i) => {
            const e = entradaSimples(frame, Q.stagger * i + 4, reduz), t = Math.floor(frame / 2) * 2;
            return (
              <div key={i} style={{ position: 'relative', opacity: e > 0 ? 1 : 0, transform: `translateY(${i % 2 ? 22 : -10}px) rotate(${reduz ? 0 : (Math.sin((t + i * 30) / 24) * 1.6).toFixed(2)}deg) scale(${1.24 - 0.24 * e})` }}>
                <Visual item={f} tamanho={Math.min(330, 1080 / figs.length)} />
                <div style={{ position: 'absolute', left: -6, top: -20 }}><Tira texto={String.fromCharCode(65 + i)} tamanho={60} /></div>
              </div>
            );
          })}
        </div>
      )}
      {/* respondida: o retorno toma o lugar da pergunta */}
      <Alvo id="pergunta" style={{ position: 'absolute', left: 50, right: 50, top: 54, textAlign: 'center', opacity: pq > 0 ? 1 : 0 }}>
        <Tira key={fb ? 'r' : 'p'} texto={fb || p.pergunta} p={fb ? 1 : Math.min(1, pq)} tamanho={String(fb || p.pergunta || '').length > 44 ? 52 : 66} giro={-1.2} estado={fb && acertou ? 'atual' : 'normal'} />
      </Alvo>
      <Alvo id="opcoes" style={{ position: 'absolute', left: 170, right: 170, top: 222, display: 'flex', flexDirection: 'column', gap: opcoes.length > 3 ? 12 : 20 }}>
        {opcoes.map((o, i) => {
          const e = !Number.isFinite(qOp) || frame < qOp + i * Q.stagger ? 0 : (reduz ? 1 : spring({ frame: frame - qOp - i * Q.stagger, fps, config: MOLAS.pop, durationInFrames: 12 }));
          const escolhida = respondida && resp === i, certa = respondida && i === p.certa;
          const fundo = certa ? COR.certo : escolhida ? COR.alerta : COR.papel;
          return (
            <button key={i} type="button" data-alvo={`opcao-${i}`} disabled={respondida || e < 0.9} onClick={() => responder && responder(i)}
              style={{ all: 'unset', boxSizing: 'border-box', minHeight: opcoes.length > 3 ? 84 : 98, padding: '4px 26px 4px 14px', display: 'flex', alignItems: 'center', gap: 24, cursor: respondida ? 'default' : 'pointer',
                border: `${TRACO_GROSSO - 1}px solid ${COR.tinta}`, fontFamily: DISPLAY, fontSize: 50, lineHeight: 1.16, textTransform: 'uppercase', color: COR.tinta, background: fundo, boxShadow: `6px 8px 0 ${COR.tinta}`,
                opacity: e > 0 ? 1 : 0, filter: respondida && !escolhida && !certa ? 'brightness(.62) saturate(.4)' : undefined, transform: `translateX(${((1 - Math.min(1, e)) * 90 + (i % 2 ? 14 : -14)).toFixed(1)}px) rotate(${i % 2 ? 0.5 : -0.5}deg)` }}>
              <span style={{ flex: 'none', width: 62, textAlign: 'center', background: COR.tinta, color: COR.papel, fontSize: 46, padding: '2px 0 5px' }}>{String.fromCharCode(65 + i)}</span>
              {figs[i] && <span style={{ flex: 'none', display: 'flex' }}><Visual item={figs[i]} tamanho={opcoes.length > 3 ? 74 : 88} /></span>}{o}
            </button>
          );
        })}
        {!respondida && Number.isFinite(qOp) && frame >= qOp && (
          <button type="button" onClick={() => responder && responder(-1)}
            style={{ all: 'unset', alignSelf: 'flex-start', cursor: 'pointer', boxSizing: 'border-box', minHeight: 72, display: 'flex', alignItems: 'center', fontFamily: DISPLAY, textTransform: 'uppercase',
              fontSize: 38, color: COR.giz, padding: '4px 26px', border: `4px solid ${COR.giz}`, background: 'rgba(10,14,26,.72)' }}>{p.texto_pular || 'Pular essa'}</button>
        )}
      </Alvo>
      {carimbo && (
        <div style={{ position: 'absolute', right: 190, top: 560, textAlign: 'center', fontFamily: DISPLAY, fontSize: 120, lineHeight: 1.16, transform: 'rotate(-8deg)',
          ...estiloContorno(14, acertou ? COR.certo : COR.alerta) }}>{acertou ? 'ISSO!' : 'NÃO'}</div>
      )}
    </Camera>
  );
}
