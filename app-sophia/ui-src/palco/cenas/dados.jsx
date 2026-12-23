// Cenas de dados e checagem: numero (o número vira objeto: cilindros que enchem, medidor, cartão de calendário
// ou contador gigante), versus (mito em vermelho x fato em verde, com carimbo X), codigo (Bloco de Notas com
// balão de quadrinho na linha citada) e pergunta (programa de auditório com botões grandes).
// Todo elemento mirável leva data-alvo com os ids de lib/aula-formato.js (alvosDaCena).
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COR, FONTE_MONO, LARGURA, MARGEM, MOLAS, Q, TRACO_GROSSO, TXT } from '../tokens.js';
import { Alvo, Balao, Brilhos, Camera, Manchete, Marcador, clamp, estiloContorno, lista, prog, useAtivo, useCena, useEntrada, useFlutua,
  useQuadro } from '../comum.jsx';
import { idItem } from '../elementos.js';
import { Rotulo, Visual } from './texto.jsx';
import { transicaoPorNome, urlDoPreset } from './cenario.jsx';

const fmt = (v, casas) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// 4. Número que vira objeto. A contagem TERMINA na palavra do valor (3 q antes); dígito final com overshoot.
// objeto: 'contador' (padrão), 'cilindros' (base x valor enchendo), 'medidor' (ponteiro) ou 'calendario' (cartão).
export function CenaNumero({ p }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { reduz } = useCena();
  const fimContagem = useQuadro('valor') + Q.antecipa;
  const ini = fimContagem - Q.contagem;
  const valor = Number(p.valor) || 0;
  const casas = Number.isInteger(p.casas) ? p.casas : (Number.isInteger(valor) ? 0 : 1);
  const r = useEntrada('rotulo', { mola: 'pop', dur: 14 });
  const objeto = p.objeto || 'contador';
  // cilindros: a manchete está completa desde o quadro 0 (kicker + número na base, "1×"); a contagem só sobe
  const desdeInicio = objeto === 'cilindros';
  const comecou = desdeInicio || (Number.isFinite(ini) && frame >= (reduz ? fimContagem - Q.antecipa : ini));
  const k = !Number.isFinite(ini) || frame < (reduz ? fimContagem - Q.antecipa : ini) ? 0 : reduz ? 1 : prog(frame, ini, Q.contagem, 'saida');
  const pop = reduz || frame < fimContagem ? 1 : 1 + 0.1 * (1 - spring({ frame: frame - fimContagem, fps, config: MOLAS.pop, durationInFrames: Q.entradaCurta }))
    * interpolate(frame - fimContagem, [0, 2], [0, 1], clamp);
  const v0 = desdeInicio ? Number(p.base?.valor) || 0 : 0;
  const texto = `${p.prefixo || ''}${fmt(v0 + (valor - v0) * k, casas)}${p.sufixo || ''}`;
  const cor = COR[p.cor] || p.cor || COR.impacto;
  // a faixa ocupa a largura para centralizar; o data-alvo fica só no número (caixa justa para as marcas)
  const numeroEm = (style, tam) => (
    <div style={{ position: 'absolute', textAlign: 'center', whiteSpace: 'nowrap', fontWeight: 900, lineHeight: 1, fontSize: tam, fontVariantNumeric: 'tabular-nums',
      ...estiloContorno(Math.round(tam / 9), cor), opacity: comecou ? 1 : 0, ...style }}>
      <Alvo id="valor" style={{ display: 'inline-block', transform: `scale(${pop})` }}>{texto}</Alvo>
    </div>
  );
  return (
    <Camera cenario={p.cenario || 'noite'}>
      {objeto === 'cilindros' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={42} />}
        {numeroEm({ left: 0, width: LARGURA, top: 88 }, 112)}
        <Cilindros p={p} k={k} valor={valor} />
      </>}
      {objeto === 'medidor' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={30} />}
        <Medidor k={k} />
        {numeroEm({ left: 0, width: LARGURA, top: 420 }, 120)}
      </>}
      {objeto === 'calendario' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={30} />}
        <div style={{ position: 'absolute', left: 340, top: 120, width: 600, height: 380, boxSizing: 'border-box', background: COR.papel, border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
          borderRadius: 24, boxShadow: `0 12px 0 ${COR.tinta}`, overflow: 'hidden', opacity: comecou ? 1 : 0, transform: `rotate(${(1 - k) * -6}deg) scale(${0.7 + 0.3 * k})` }}>
          <div style={{ height: 90, background: COR.azulClaro, borderBottom: `${TRACO_GROSSO + 2}px solid ${COR.tinta}` }} />
        </div>
        {numeroEm({ left: 340, width: 600, top: 270, ...estiloContorno(0, COR.tinta), textShadow: 'none' }, 150)}
      </>}
      {objeto === 'contador' && <>
        {p.kicker && <Manchete kicker={p.kicker} id="kicker" topo={60} />}
        {numeroEm({ left: 0, width: LARGURA, top: 160 }, 220)}
        <Brilhos x={LARGURA / 2} y={270} raio={360} n={6} p={k} />
      </>}
      {p.rotulo && (
        <div style={{ position: 'absolute', left: MARGEM, right: MARGEM, top: objeto === 'cilindros' ? 208 : objeto === 'contador' ? 470 : 560, textAlign: 'center',
          opacity: Math.min(1, r * 1.5), transform: `scale(${0.7 + 0.3 * r})` }}>
          <Alvo id="rotulo" style={{ display: 'inline-block' }}>
            <Rotulo tamanho={objeto === 'contador' ? 56 : 44}>{p.rotulo}</Rotulo>
          </Alvo>
        </div>
      )}
      {p.fonte && <div style={{ position: 'absolute', right: MARGEM, bottom: 30, fontSize: TXT.minimo, fontWeight: 700, ...estiloContorno(4, COR.giz), opacity: r }}>{p.fonte}</div>}
    </Camera>
  );
}

// Dois cilindros de vidro: o da base enche até base.valor/valor, o do valor enche até o topo (amarelo).
function Cilindros({ p, k, valor }) {
  const b = p.base || { rotulo: '', valor: 1 };
  const v0 = Number(b.valor) || 0;
  const fr = valor ? Math.max(0.03, Math.min(1, v0 / valor)) : 0;
  const atual = v0 + (valor - v0) * k;
  const encheValor = valor ? Math.max(fr, Math.min(1, atual / valor)) : 0;
  const top = 272;
  const cil = (x, enche, cor, rot) => (
    <div style={{ position: 'absolute', left: x, top, width: 200, height: 340 }}>
      <svg width="200" height="340" viewBox="0 0 200 340" style={{ overflow: 'visible' }}>
        <path d="M10 30 L10 310 A90 22 0 0 0 190 310 L190 30" fill={COR.tintaSuave} fillOpacity={0.55} stroke={COR.tinta} strokeWidth={TRACO_GROSSO} />
        {enche > 0 && <>
          <path d={`M14 ${310 - 280 * enche} L14 310 A86 20 0 0 0 186 310 L186 ${310 - 280 * enche}`} fill={cor} />
          <ellipse cx="100" cy={310 - 280 * enche} rx="86" ry="18" fill={cor} stroke={COR.tinta} strokeWidth={3} />
          <ellipse cx="100" cy={310 - 280 * enche} rx="86" ry="18" fill={COR.giz} opacity={0.25} />
        </>}
        <ellipse cx="100" cy="30" rx="90" ry="22" fill={COR.fluxo} fillOpacity={0.25} stroke={COR.tinta} strokeWidth={TRACO_GROSSO} />
        <rect x="30" y="60" width="18" height="220" rx="9" fill={COR.giz} opacity={0.3} />
      </svg>
      <div style={{ position: 'absolute', left: -80, right: -80, top: 250, textAlign: 'center' }}>
        <Rotulo tamanho={TXT.minimo + 2}>{rot}</Rotulo>
      </div>
    </div>
  );
  // a analogia ao lado de cada cilindro (ex.: bancada = cache, geladeira = RAM): a mesma da aula toda
  const ao = (item, x) => item && (item.desenho || item.icone || item.imagem) && (
    <div style={{ position: 'absolute', left: x, top: top + 150, width: 170, height: 170 }}><Visual item={item} tamanho={170} /></div>
  );
  const itemValor = p.desenho_valor || p.icone_valor ? { desenho: p.desenho_valor, icone: p.icone_valor } : null;
  return (<>
    {ao(b, 84)}
    {ao(itemValor, 1060)}
    {cil(330, fr, COR.certo, `${b.rotulo || ''}: ${fmt(v0, 0)}`)}
    {cil(750, encheValor, COR.impacto, `${p.rotulo_valor || ''}: ${fmt(atual, 0)}`)}
  </>);
}

// Medidor de ponteiro (velocímetro).
function Medidor({ k }) {
  const ang = -120 + 240 * k;
  return (
    <svg style={{ position: 'absolute', left: 340, top: 110, overflow: 'visible' }} width="600" height="400" viewBox="-300 -300 600 400">
      <circle r="270" fill={COR.papel} stroke={COR.tinta} strokeWidth={TRACO_GROSSO + 4} />
      <path d="M -233 135 A 270 270 0 0 1 233 135" fill="none" stroke={COR.certo} strokeWidth={30} opacity={0.6} />
      {Array.from({ length: 13 }, (_, i) => { const a = ((-120 + i * 20 - 90) * Math.PI) / 180; return <line key={i} x1={230 * Math.cos(a)} y1={230 * Math.sin(a)} x2={(i % 3 ? 205 : 185) * Math.cos(a)} y2={(i % 3 ? 205 : 185) * Math.sin(a)} stroke={COR.tinta} strokeWidth={i % 3 ? 5 : 9} strokeLinecap="round" />; })}
      <g transform={`rotate(${ang})`}><path d="M -14 0 L 0 -220 L 14 0 Z" fill={COR.alerta} stroke={COR.tinta} strokeWidth={5} strokeLinejoin="round" /></g>
      <circle r="30" fill={COR.tinta} />
    </svg>
  );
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
  const qDest = useQuadro('destaque');
  const dest = useEntrada('destaque', { mola: 'pop', dur: 14 });
  const marca = Number.isFinite(qDest) && frame >= qDest ? (reduz ? 1 : prog(frame, qDest + 6, 12)) : 0;
  const ativo = useAtivo(['esquerda', 'risco', 'direita', 'destaque']);
  const L = p.esquerda || {}, R = p.direita || {};
  const esqAtiva = ativo === 'esquerda' || ativo === 'risco';
  const topo = p.titulo ? 70 : 0;
  const flu = useFlutua(5, 60);
  const lado = (d, x, cor, e, dx, risca) => (
    <div style={{ position: 'absolute', left: x, top: 36 + topo, width: 520, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22,
      opacity: Math.min(1, e * 1.5), transform: `translateX(${(1 - e) * dx}px)` }}>
      <div style={{ fontSize: 96, fontWeight: 900, textTransform: 'uppercase', lineHeight: 1, ...estiloContorno(12, cor), visibility: 'hidden' }}>{d.titulo}</div>
      <div style={{ position: 'relative', width: 500 }}>
        <Balao x={0} y={0} w={500} tamanho={TXT.corpo} style={{ position: 'relative' }}>{d.texto}</Balao>
        {risca > 0 && (
          <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} width="500" height="100%" viewBox="0 0 500 100" preserveAspectRatio="none">
            <line x1="24" y1="58" x2={24 + 452 * risca} y2={58 - 14 * risca} stroke={COR.alerta} strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>
      {(d.desenho || d.icone || d.imagem) && <div style={{ transform: `translateY(${flu}px)` }}><Visual item={d} tamanho={210} /></div>}
    </div>
  );
  return (
    <Camera cenario={p.cenario || 'noite'} entrada="nenhuma">
      <svg style={{ position: 'absolute', left: 0, top: 0 }} width="1280" height="720">
        {/* os dois lados já estão na tela no quadro 0 (fracos); cada um acende quando é dito */}
        <polygon points={`-10,-10 700,-10 590,730 -10,730`} fill={COR.perigo} opacity={0.45 + 0.5 * Math.min(1, esq) * (esqAtiva || !ativo ? 1 : 0.6)} />
        <polygon points={`700,-10 1290,-10 1290,730 590,730`} fill={COR.gramaSombra} opacity={0.45 + 0.5 * Math.min(1, dir)} />
        <line x1={700} y1={-10} x2={590} y2={730} stroke={COR.tinta} strokeWidth={18} />
      </svg>
      {[[L, 30, COR.alerta, esq], [R, 700, COR.certo, dir]].map(([d, x, cor, e], i) => (
        <div key={i} style={{ position: 'absolute', left: x, top: 36 + topo, width: 520, textAlign: 'center', fontSize: 96, fontWeight: 900, textTransform: 'uppercase', lineHeight: 1,
          ...estiloContorno(12, cor), opacity: 0.6 + 0.4 * Math.min(1, e), transform: `scale(${0.92 + 0.08 * Math.min(1, e)})` }}>{d.titulo}</div>
      ))}
      {p.titulo && <Manchete palavra={p.titulo} tamanho={52} topo={14} />}
      <Alvo id="esquerda" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {lado(L, 30, COR.alerta, esq, -500, traco)}
      </Alvo>
      <Alvo id="risco" style={{ position: 'absolute', left: 160, top: (L.desenho || L.icone || L.imagem ? 350 : 360) + topo, width: 260, height: 220, opacity: Math.min(1, risco * 1.4), pointerEvents: 'none',
        transform: `scale(${risco > 0 ? 2 - Math.min(1, risco) : 0}) rotate(-8deg)` }}>
        <svg width="260" height="220" viewBox="0 0 260 220" style={{ overflow: 'visible' }}>
          <path d="M30 20 L230 200 M230 20 L30 200" stroke={COR.tinta} strokeWidth={62} strokeLinecap="round" />
          <path d="M30 20 L230 200 M230 20 L30 200" stroke={COR.alerta} strokeWidth={40} strokeLinecap="round" />
        </svg>
      </Alvo>
      <Alvo id="direita" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {lado(R, 700, COR.certo, dir, 500, 0)}
      </Alvo>
      {R.destaque && (
        <Alvo id="destaque" style={{ position: 'absolute', left: 740, top: R.desenho || R.icone || R.imagem ? 556 : 430 + topo, width: 440, padding: '16px 22px', boxSizing: 'border-box', background: COR.impacto,
          border: `${TRACO_GROSSO}px solid ${COR.tinta}`, boxShadow: `0 8px 0 ${COR.tinta}`, fontSize: TXT.corpo - 2, fontWeight: 900, lineHeight: 1.2, color: COR.tinta, textAlign: 'center',
          opacity: Math.min(1, dest * 1.5), transform: `rotate(${-3 + (1 - Math.min(1, dest)) * 10}deg) scale(${0.6 + 0.4 * dest})` }}>
          <Marcador p={marca} cor="rgba(240, 85, 59, .45)">{R.destaque}</Marcador>
        </Alvo>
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
  const x = MARGEM, y = p.titulo || p.kicker ? 170 : 80, w = 760;
  const yLinha = (n) => y + 52 + 14 + (n - 1) * ALT;
  return (
    <Camera cenario={p.cenario || 'mesa'}>
      <Manchete kicker={p.kicker} palavra={p.titulo} cor={p.cor} id={p.titulo ? 'titulo' : 'kicker'} tamanho={64} alinhar="left" x={MARGEM} topo={24} />
      <Alvo id="janela" style={{ position: 'absolute', left: x, top: y, width: w, border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: '10px 10px 4px 4px', background: COR.papel,
        opacity: j, transform: `translateY(${(1 - j) * 40}px)`, boxShadow: `0 10px 0 ${COR.tinta}`, overflow: 'hidden' }}>
        <div style={{ height: 52, background: `linear-gradient(${COR.lunaTopo}, ${COR.luna} 45%, ${COR.lunaBase})`, color: COR.giz, fontSize: TXT.minimo, fontWeight: 800,
          display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: `${TRACO_GROSSO - 2}px solid ${COR.tinta}` }}>{p.arquivo || 'sem título.txt'} - Bloco de Notas</div>
        <div style={{ padding: '14px 0 18px', fontFamily: FONTE_MONO, fontSize: TXT.minimo, position: 'relative' }}>
          {linhas.map((l, i) => {
            const n = i + 1;
            const ent = reduz ? 1 : prog(frame, 6 + i * 3, 10);
            const marcada = dAtivo && Number(dAtivo.linha) === n;
            return (
              <div key={i} data-alvo={`linha-${n}`} style={{ height: ALT, display: 'flex', alignItems: 'center', whiteSpace: 'pre', position: 'relative', color: COR.tinta,
                opacity: ent * (dAtivo && !marcada ? 0.4 : 1) }}>
                {marcada && <div style={{ position: 'absolute', left: 0, top: 2, bottom: 2, width: `${faixa * 100}%`, background: COR.impacto }} />}
                <span style={{ position: 'relative', width: 56, textAlign: 'right', paddingRight: 16, color: COR.tintaSuave }}>{n}</span>
                <span style={{ position: 'relative', fontWeight: marcada ? 800 : 500 }}>{l}</span>
              </div>
            );
          })}
        </div>
      </Alvo>
      {dests.map((d, i) => (d.id && Number(d.linha) >= 1 ? <div key={ids[i]} data-alvo={ids[i]} style={{ position: 'absolute', left: x + TRACO_GROSSO, top: yLinha(Number(d.linha)), width: w - 2 * TRACO_GROSSO, height: ALT, pointerEvents: 'none' }} /> : null))}
      {dAtivo?.nota && (
        <Balao x={x + w + 30} y={Math.max(60, yLinha(Number(dAtivo.linha)) - 150)} w={LARGURA - (x + w + 30) - 30} p={balao} tamanho={TXT.rotulo}
          rabo={{ x: 30, dx: -90, dy: Math.min(150, yLinha(Number(dAtivo.linha)) + ALT / 2 - Math.max(60, yLinha(Number(dAtivo.linha)) - 150) - 100) }}>{dAtivo.nota}</Balao>
      )}
    </Camera>
  );
}

// 12. Pergunta: bolota "?" que balança, a pergunta num balão e botões grandes clicáveis;
// o palco pausa no fim da cena até a resposta (ou "pular"). Resposta = carimbo ISSO! ou NÃO.
export function CenaPergunta({ p }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { cena, respostas, responder, reduz } = useCena();
  const pq = useEntrada('pergunta', { mola: 'pop', dur: 14 });
  const qOp = useQuadro('opcoes');
  const opcoes = lista(p.opcoes).slice(0, 4);
  const resp = cena ? respostas?.[cena.id] : undefined;
  const respondida = resp !== undefined && resp !== null;
  const acertou = respondida && resp === p.certa;
  const balanca = reduz || respondida ? 0 : 6 * Math.sin((frame / 24) * Math.PI);
  const flu = useFlutua(8, 50);
  const fb = respondida ? (resp === -1 ? (p.feedback_pulou || 'Tranquilo, depois a gente volta nela.') : acertou ? p.feedback_certo : p.feedback_errado) : '';
  const carimbo = respondida && resp !== -1;
  const corBotao = [COR.fluxo, COR.impacto, COR.certo, COR.alerta];
  // figuras das opções (opcoes_desenho): enchem a cena enquanto ela pergunta e depois encolhem para dentro dos botões
  const figs = lista(p.opcoes_desenho).slice(0, opcoes.length).map((d) => (typeof d === 'string' ? { desenho: d, icone: d } : d));
  const some = !Number.isFinite(qOp) ? 0 : reduz ? (frame >= qOp ? 1 : 0) : prog(frame, qOp - 4, 10, 'entrada');
  const confete = acertou && !reduz ? urlDoPreset(transicaoPorNome('confete-acerto')?.arquivo) : null; // palco pausado: toca sozinho
  return (
    <Camera cenario={p.cenario || 'noite'} punch={1.05} hud={confete && <video src={confete} autoPlay muted playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />}>
      {figs.length > 0 && some < 1 && (
        <div style={{ position: 'absolute', left: 300, right: MARGEM - 10, top: 290, height: 300, display: 'flex', justifyContent: 'space-around', alignItems: 'center',
          opacity: 1 - some, transform: `scale(${1 - 0.4 * some}) translateY(${some * 40}px)` }}>
          {figs.map((f, i) => {
            const e = entradaSimples(frame, Q.stagger * i + 6, reduz);
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, opacity: e, transform: `translateY(${(1 - e) * 40 + (reduz ? 0 : 6 * Math.sin((frame + i * 20) / 18))}px)` }}>
                <Visual item={f} tamanho={190} />
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: corBotao[i % 4], border: `${TRACO_GROSSO - 1}px solid ${COR.tinta}`, boxShadow: `0 5px 0 ${COR.tinta}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: TXT.rotulo, fontWeight: 900, color: COR.tinta }}>{String.fromCharCode(65 + i)}</div>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ position: 'absolute', left: 50, top: 110 + flu, width: 210, height: 210, borderRadius: '50%', boxSizing: 'border-box', border: `${TRACO_GROSSO + 2}px solid ${COR.tinta}`,
        background: COR.impacto, boxShadow: `0 10px 0 ${COR.tinta}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 170, fontWeight: 900,
        color: COR.tinta, lineHeight: 1, opacity: Math.min(1, pq * 1.5), transform: `scale(${0.5 + 0.5 * pq}) rotate(${balanca}deg)` }}>?</div>
      {/* respondida: o retorno toma o lugar do balão da pergunta (embaixo dos botões ele tapava a última opção) */}
      {fb
        ? <Balao alvo="pergunta" x={300} y={46} w={930} tamanho={TXT.corpo} cor={acertou ? COR.papel : COR.impacto} rabo={{ x: 20, dx: -60, dy: 70 }}>{fb}</Balao>
        : <Balao alvo="pergunta" x={300} y={46} w={930} p={pq} tamanho={TXT.secao - 4} rabo={{ x: 20, dx: -60, dy: 70 }}>{p.pergunta}</Balao>}
      <Alvo id="opcoes" style={{ position: 'absolute', left: 300, right: MARGEM - 10, top: 290, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {opcoes.map((o, i) => {
          const e = !Number.isFinite(qOp) || frame < qOp + i * Q.stagger ? 0 : (reduz ? 1 : spring({ frame: frame - qOp - i * Q.stagger, fps, config: MOLAS.pop, durationInFrames: 12 }));
          const escolhida = respondida && resp === i, certa = respondida && i === p.certa;
          const fundo = certa ? COR.certo : escolhida ? COR.alerta : COR.papel;
          return (
            <button key={i} type="button" data-alvo={`opcao-${i}`} disabled={respondida || e < 0.9} onClick={() => responder && responder(i)}
              style={{ all: 'unset', boxSizing: 'border-box', minHeight: 72, padding: '8px 22px 8px 10px', display: 'flex', alignItems: 'center', gap: 18, cursor: respondida ? 'default' : 'pointer',
                border: `${TRACO_GROSSO}px solid ${COR.tinta}`, borderRadius: 40, fontSize: TXT.corpo + 2, fontWeight: 900, color: COR.tinta, background: fundo, boxShadow: `0 6px 0 ${COR.tinta}`,
                opacity: Math.min(1, e * 1.5) * (respondida && !escolhida && !certa ? 0.5 : 1), transform: `translateX(${(1 - Math.min(1, e)) * 60}px)` }}>
              <span style={{ width: 52, height: 52, flex: 'none', borderRadius: '50%', background: corBotao[i % 4], border: `${TRACO_GROSSO - 2}px solid ${COR.tinta}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: TXT.minimo }}>{String.fromCharCode(65 + i)}</span>
              {figs[i] && <span style={{ flex: 'none', display: 'flex' }}><Visual item={figs[i]} tamanho={46} /></span>}{o}
            </button>
          );
        })}
        {!respondida && Number.isFinite(qOp) && frame >= qOp && (
          <button type="button" onClick={() => responder && responder(-1)}
            style={{ all: 'unset', alignSelf: 'flex-start', cursor: 'pointer', boxSizing: 'border-box', minHeight: 72, display: 'flex', alignItems: 'center',
              fontSize: TXT.rotulo, fontWeight: 900, color: COR.giz, padding: '8px 28px', border: `${TRACO_GROSSO - 2}px solid ${COR.giz}`, borderRadius: 40,
              background: 'rgba(10,23,40,.55)' }}>{p.texto_pular || 'Pular essa'}</button>
        )}
      </Alvo>
      {carimbo && (
        <div style={{ position: 'absolute', left: 30, top: 380, width: 260, textAlign: 'center', fontSize: 64, fontWeight: 900, transform: 'rotate(-10deg)',
          ...estiloContorno(10, acertou ? COR.certo : COR.alerta) }}>{acertou ? 'ISSO!' : 'NÃO'}</div>
      )}
    </Camera>
  );
}
