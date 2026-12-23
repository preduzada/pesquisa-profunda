// Controlador da aula: liga a máquina de estados ao Palco, ao avatar, ao Live, à rota de texto e à tela.
// A máquina decide (pura); aqui só executamos os efeitos, em ordem, um evento por vez.
import { criarMaquina, E, emAula, emConversa, listaDuvidas } from './maquina.js';
import { criarFilaES, executarEfeitos } from './fila.js';
import { criarDetector, mapaFalas, falaDaAula, iniciosDoPalco } from './linha.js';
import { ligarMic, desligarMic, fecharMic } from '../ui/microfone.js';
import { criarTocador } from '../ui/tocador.js';
import { T } from '../ui/textos.js';
import { som } from '../ui/sons.js';

const FPS_PADRAO = 30;
// tags do roteiro que são do avatar (as {mostra:x} são do palco)
const eTagDoAvatar = (tag) => typeof tag === 'string' && !tag.startsWith('mostra:');

export function criarSessao(d) {
  const { montarPalco, avatar, boca, balao, dialogo, caixa, barra, efeitos, ui, fps = FPS_PADRAO, onEstado, volume } = d;
  let preparada = null, palco = null, detector = null, timers = new Map(), historico = [];
  const TEMPO_NA_MARCA = 2200; // ms que ela fica fora da caixinha olhando para a marca
  const timersMarca = new Set(); // marcas esperando a palavra-gatilho (some tudo ao limpar, pausar ou sair)
  let textoResposta = '';         // transcrição da fala dela no Live (vai para o balão)
  let balaoChecagem = false;      // o balão na tela é a pergunta "Ficou claro?" com os dois botões

  // tocador da conversa: Live (stream 24 kHz) e respostas/frases em arquivo
  const conversa = criarTocador({
    fimPorSilencioMs: 700,
    onPrimeiroSom: () => {
      if (conversa.modo === 'stream') { av('conectarAudio', conversa.analyser); enviar({ tipo: 'sophia_falando' }); }
      av('falarInicio');
    },
    onFim: (_seq, erro) => {
      boca.falar(false); av('falarFim');
      av('conectarAudio', boca.analyser);
      const fim = aoTerminarConversa; aoTerminarConversa = null;
      if (erro) som('erro');
      fim?.();
    },
  });
  // segue o slider de volume desde o começo (main.jsx chama setVolume quando ele muda)
  try { const v = volume?.(); if (Number.isFinite(v)) conversa.setVolume(v); } catch {}
  let aoTerminarConversa = null;
  let bocaRaf = 0;

  // chama um método do avatar sem quebrar se ele ainda não existe
  function av(m, ...a) { const x = avatar(); try { return x?.[m]?.(...a); } catch (e) { console.warn('avatar', m, e); } }

  // ---------- fila de eventos: um por vez, efeitos em ordem ----------
  let corrente = Promise.resolve();
  const maquina = criarMaquina();
  function enviar(ev) {
    // try/catch + .catch: um erro aqui nunca pode matar a fila (senão nenhum evento depois anda)
    corrente = corrente.then(async () => {
      try {
        const antes = maquina.estado.nome;
        const r = maquina.enviar(ev);
        // microfone e Live vão para a fila de E/S: Pausar e Cancelar não esperam o Live abrir
        await executarEfeitos(r.efeitos, executar, filaES);
        const agora = maquina.estado.nome;
        if (agora !== antes) {
          // aula andando de novo: some o marcador do ponto e o balão da conversa
          if (agora === E.APRESENTANDO) { ui.marcador.hidden = true; if (antes !== E.PAUSADO || balaoChecagem) balao.esconder(); balaoChecagem = false; }
          // saiu da checagem (falou, escreveu, retomou): a pergunta "Ficou claro?" sai da tela
          else if (antes === E.CHECANDO && balaoChecagem && agora !== E.PAUSADO && agora !== E.CANCELADO) { balaoChecagem = false; balao.esconder(); }
          onEstado?.(agora, maquina.estado);
        }
      } catch (err) { console.warn('evento', ev?.tipo, err); }
    }).catch((err) => console.warn('fila', err));
    return corrente;
  }

  // ---------- Palco ----------
  function seg() { try { return palco?.ref?.segundos?.() ?? 0; } catch { return 0; } }
  function aoQuadro() {
    if (!detector || !preparada) return;
    const p = detector.passo(seg());
    if (!p) return;
    // boca sintética: fala só quando há palavra soando nesta fala
    const fa = preparada.cenas[p.cena]?.falas?.[p.fala];
    const ws = fa?.palavras || [];
    const rodando = maquina.estado.nome === E.APRESENTANDO || maquina.estado.nome === E.MAO_LEVANTADA;
    const w = rodando ? ws.find((x) => p.seg >= x.t0 && p.seg < x.t1 + 0.02) : null;
    if (!conversa.tocando()) boca.falar(!!w || (rodando && !ws.length && !!p.dentro), w && `${w.w ?? w.texto ?? ''}`);
  }
  function ligarPalco(ref) {
    ref.addEventListener?.('frameupdate', aoQuadro);
    ref.addEventListener?.('ended', () => { boca.falar(false); enviar({ tipo: 'aula_fim' }); });
    ref.addEventListener?.('pause', () => boca.falar(false));
    // eventos do próprio palco: "Deixa, pode seguir"/Esc com a mão esperando; Esc com marca; alvo sem data-alvo
    ref.addEventListener?.('cancelar_mao', () => enviar({ tipo: 'cancelar_mao' }));
    ref.addEventListener?.('limpar_marcas', () => { limparTimersMarca(); enviar({ tipo: 'limpar_marcas' }); });
    ref.addEventListener?.('marca_falhou', (d) => registrarNoMain({ que: 'marca_sem_alvo', tipo: d?.marca?.tipo, alvo: d?.marca?.alvo, cena: d?.marca?.cena, erro: d?.motivo }));
  }

  // ---------- mão levantada e marcas (o palco desenha; a máquina decide) ----------
  function registrarNoMain(o) { try { window.voz.aula.registrar?.(o)?.catch?.(() => {}); } catch {} }
  function limparTimersMarca() { for (const t of timersMarca) clearTimeout(t); timersMarca.clear(); }
  // espera a frase acabar sem travar a fila de eventos: o palco resolve a promessa no quadro certo
  function esperarFimDaFrase() {
    const ref = palco?.ref;
    if (!ref?.pausarNaParada) { ref?.pause?.(); enviar({ tipo: 'mao_parou', plano: null }); return; }
    ref.pausarNaParada().then((r) => {
      if (!r || r.cancelada || r.substituida || r.interrompida) return;
      enviar({ tipo: 'mao_parou', cena: r.cena, fala: r.fala, frame: r.frame, plano: r.plano });
    }).catch((err) => { console.warn('mão', err); enviar({ tipo: 'mao_parou', plano: null }); });
  }
  function desenharMarca(m) {
    try { palco?.ref?.marcar?.(m); } catch (err) { console.warn('marca', err); return; }
    // ela sai da caixinha até o que marcou: aponta com o dedo ao lado do alvo (marca apontar) ou dá um passo
    // para o palco e olha para a marca (as outras). Volta sozinha e torna a olhar para o aluno.
    let ret = null;
    try { ret = palco?.ref?.retanguloDoAlvo?.(m.alvo) || null; } catch { ret = null; }
    if (m.tipo === 'apontar') {
      if (ret) av('apontarPara', ret, { duracao: TEMPO_NA_MARCA });
      else av('setPose', 'apontando');
    } else {
      av('sair', 'palco', { duracao: TEMPO_NA_MARCA });
    }
    av('olhar', 'palco');
    const t = setTimeout(() => { timersMarca.delete(t); if (emConversa(maquina.estado)) av('olhar', 'aluno'); }, TEMPO_NA_MARCA);
    timersMarca.add(t);
  }
  function criarDet() {
    let tl = null; try { tl = palco?.ref?.linhaDoTempo?.(); } catch {}
    detector = criarDetector(preparada, fps, {
      ini: iniciosDoPalco(tl, fps) || undefined,
      onCena: (c) => {
        // a pose da cena só vale com a aula rodando; na conversa quem manda é a máquina
        const n = maquina.estado.nome;
        if (n === E.APRESENTANDO || n === E.MAO_LEVANTADA) av('setPose', poseDaCena(c));
      },
      onInicio: (c, f) => {
        enviar({ tipo: 'fala_inicio', cena: c, fala: f });
        // parado (seek de retomada, mostrar_cena): só anda a posição, sem tag nem hop
        const n = maquina.estado.nome;
        if (n !== E.APRESENTANDO && n !== E.MAO_LEVANTADA) return;
        // tags desta fala pelo relógio do AudioContext, a partir de onde estamos
        const fa = preparada.cenas[c]?.falas?.[f];
        const s = seg() - (detector?.inicios?.[c] || 0);
        const tags = (fa?.tags || []).filter((x) => eTagDoAvatar(x.tag) && x.t >= s - 0.05).map((x) => ({ t: x.t, tag: x.tag }));
        if (tags.length) av('agendarTags', tags, boca.ctx, boca.ctx.currentTime - s);
        av('falarInicio');
      },
      onFim: (c, f) => {
        const orig = falaDaAula(preparada, c, f);
        av('falarFim');
        enviar({ tipo: 'fala_fim', cena: c, fala: f, parada: orig?.parada !== false });
      },
    });
  }

  // pose da cena no roteiro ('mao' não vale como pose de cena: a mão é só para dar a palavra)
  function poseDaCena(c) {
    const p = preparada?.aula?.cenas?.[c]?.pose;
    return p === 'apontando' ? 'apontando' : 'explicando';
  }

  // Chamadas ao Live: saem na ordem da fila de E/S e ninguém espera por elas (o main segura falaInicio/falaFim/texto
  // até a sessão abrir). {ok:false} (ou exceção) = cai para a rota de texto, se ainda for a mesma conversa.
  const filaES = criarFilaES();
  let geracaoLive = 0; // sobe a cada abrir/fechar: o erro de uma conversa já fechada não derruba a nova
  function chamarLive(fn, { ignorar = null, limiteMs = 0 } = {}) {
    const g = geracaoLive;
    let p;
    try { p = Promise.resolve(fn()); } catch (err) { p = Promise.resolve({ ok: false, erro: String(err?.message || err) }); }
    if (limiteMs) p = Promise.race([p, new Promise((r) => setTimeout(() => r({ ok: false, erro: 'demorou para abrir' }), limiteMs))]);
    p.catch((err) => ({ ok: false, erro: String(err?.message || err) })).then((r) => {
      if (!r || r.ok !== false || (ignorar && ignorar.test(r.erro || ''))) return;
      console.warn('live', r.erro);
      if (g === geracaoLive) enviar({ tipo: 'live_erro' });
    });
  }
  function pararConversa() {
    aoTerminarConversa = null; conversa.parar(); boca.falar(false); if (fluxo) fluxo.tocando = false;
    av('cancelarTags'); av('falarFim'); av('conectarAudio', boca.analyser);
  }

  // ---------- efeitos ----------
  async function executar(e) {
    switch (e.tipo) {
      case 'janela':
        if (document.body.dataset.modo !== e.modo) { try { await window.voz.janela(e.modo); } catch {} document.body.dataset.modo = e.modo; }
        break;
      case 'seek':
        // retomada depois da mão: volta do quadro da próxima frase não dita
        if (Number.isFinite(e.quadro) && palco?.ref?.seekQuadro) palco.ref.seekQuadro(e.quadro); else palco?.ref?.seekCena?.(e.cena, e.fala || 0);
        detector?.reset(); break;
      case 'play': detector?.reset(); palco?.ref?.play?.(); break; // reset: a fala atual reavisa início (tags e hop)
      case 'pause': palco?.ref?.pause?.(); boca.falar(false); av('cancelarTags'); break;
      case 'reiniciar_palco': balaoChecagem = false; balao.esconder(); historico = []; try { palco?.ref?.reiniciar?.(); } catch {} break;
      case 'sinal_mao': try { palco?.ref?.sinalMao?.(!!e.ligado); } catch {} break;
      case 'mao_esperar': esperarFimDaFrase(); break;
      case 'mao_antecipar': try { palco?.ref?.anteciparMao?.(); } catch {} break;
      case 'mao_cancelar': try { palco?.ref?.cancelarMao?.(); } catch {} break;
      case 'marcar':
        if (e.atrasoMs > 0) { const t = setTimeout(() => { timersMarca.delete(t); if (emConversa(maquina.estado)) desenharMarca(e.marca); }, e.atrasoMs); timersMarca.add(t); }
        else desenharMarca(e.marca);
        break;
      case 'limpar_marcas': limparTimersMarca(); av('voltar'); try { palco?.ref?.limparMarcas?.(); } catch {} break;
      case 'voltar_cena':
        if (e.atual) {
          try { palco?.ref?.fimRevendo?.(); } catch {}
          if (Number.isFinite(e.quadro) && palco?.ref?.seekQuadro) palco.ref.seekQuadro(e.quadro, true); else palco?.ref?.seekCena?.(e.pos?.cena ?? e.cena, e.pos?.fala ?? 0, true);
        } else {
          // a etiqueta usa o título da cena; quando ela marcar um alvo lá, o palco troca para o nome do alvo
          try { palco?.ref?.mostrarCenaCompleta?.(e.cena); } catch {}
        }
        detector?.reset();
        break;
      case 'fim_revendo': try { palco?.ref?.fimRevendo?.(); } catch {} break;
      case 'registrar': { const { tipo: _t, marca, ...resto } = e; registrarNoMain({ ...resto, tipo: marca }); break; }
      case 'corte_suave': palco?.ref?.pause?.(); av('cancelarTags'); break;
      case 'marcador': mostrarMarcador(e.pos); break;
      case 'avatar':
        if (e.pose) av('setPose', e.pose === 'cena' ? poseDaCena(maquina.estado.pos?.cena ?? 0) : e.pose);
        if (e.expressao) av('setExpressao', e.expressao);
        if (e.olhar) av('olhar', e.olhar);
        break;
      case 'timer':
        clearTimeout(timers.get(e.nome));
        timers.set(e.nome, setTimeout(() => enviar({ tipo: 'timer', nome: e.nome }), e.ms));
        break;
      case 'cancelar_timer': clearTimeout(timers.get(e.nome)); timers.delete(e.nome); break;
      case 'tocar_frase': tocarFrase(e.frase); break; // sem await: a frase avisa o fim por evento e a fila segue livre
      case 'abrir_caixa': caixa.mostrar(); break;
      case 'fechar_caixa': caixa.esconder(); break;
      case 'live_abrir':
        // abre de verdade em até 12 s: {ok:false}, erro ou demora = rota de texto
        geracaoLive++;
        chamarLive(() => window.voz.live.abrir({ aulaId: e.aulaId, posicao: e.posicao }), { limiteMs: 12000 });
        break;
      case 'live_fechar': geracaoLive++; try { window.voz.live.fechar(); } catch {} break;
      case 'live_fala_inicio': chamarLive(() => window.voz.live.falaInicio()); break;
      // "não estava falando" não é falha da conversa (ex.: pausa logo depois de um activityStart que não pegou)
      case 'live_fala_fim': chamarLive(() => window.voz.live.falaFim(), { ignorar: /não estava falando/ }); break;
      case 'live_texto': chamarLive(() => window.voz.live.texto(e.texto)); break;
      case 'mic_ligar':
        // o "plim" toca antes de abrir o microfone, para não entrar na gravação
        som('mic-liga');
        try { await ligarMic(); }
        catch { som('erro'); balao.mostrar(T.micNegado); barra.soltar(); enviar({ tipo: 'live_erro' }); }
        break;
      case 'mic_desligar': await desligarMic(); som('mic-desliga'); break;
      case 'conversa_texto': perguntarPorTexto(e); break;
      case 'tocar_resposta':
        if (e.texto) balao.mostrar(e.texto, { ms: 60000 });
        aoTerminarConversa = () => enviar({ tipo: 'resposta_fim' });
        boca.falar(true);
        if (e.audio === 'fluxo') tocarFluxo(); else conversa.tocarArquivo({ url: e.audio });
        break;
      case 'balao': balao.mostrar(e.texto, e.ms ? { ms: e.ms } : undefined); break;
      case 'checagem': mostrarChecagem(e.fala); break;
      case 'parar_resposta': pararConversa(); break;
      case 'historico': historico = [...historico, { quem: e.quem, texto: e.texto }].slice(-12); break;
      case 'perguntar_cancelar': perguntarCancelar(); break;
      case 'fechar_pergunta': if (dialogo.aberto) dialogo.fechar(); break;
      case 'guardar':
        try { await window.voz.aula.guardar({ id: e.aulaId, posicao: e.posicao, duvidas: e.duvidas }); som('guardar'); efeitos.estrelinhas(ui.cantinho); balao.mostrar(T.guardei); }
        catch { som('erro'); balao.mostrar(T.preparoFalhou); }
        break;
      case 'apagar':
        try { await window.voz.aula.apagar(e.aulaId); som('clique'); balao.mostrar(T.apaguei); } catch { som('erro'); }
        break;
      case 'concluida':
        try { await window.voz.aula.guardar({ id: e.aulaId, posicao: { cena: preparada?.cenas?.length || 0, fala: 0 }, duvidas: listaDuvidas(e.duvidas), concluida: true }); } catch {}
        som('estrelinha'); efeitos.estrelinhas(ui.cantinho); av('setExpressao', 'feliz'); balao.mostrar(T.terminou);
        break;
      case 'encerrar_palco': encerrarPalco(); break;
      case 'duvida_adiada':
        if (e.duvida?.texto) { try { await window.voz.claude.duvida(e.duvida.texto); } catch {} }
        balao.mostrar(T.anotei);
        break;
      case 'aviso': if (e.chave === 'live_caiu') { som('aviso'); balao.mostrar(T.liveCaiu); } break;
      case 'comando': som('clique'); break;
      default: break;
    }
  }

  // resposta escrita com voz em pedaços: guarda tudo do pedido atual (a pausa pode adiar o começo) e toca o que já chegou
  let fluxo = null;
  function tocarFluxo() {
    if (!fluxo?.partes.length) { enviar({ tipo: 'resposta_fim' }); return; }
    fluxo.tocando = true;
    conversa.iniciarStream({ taxa: 24000, comFim: true });
    const seq = conversa.seq;
    for (const x of fluxo.partes) conversa.pcm(x);
    if (fluxo.fim) conversa.fimStream(seq);
  }

  async function tocarFrase(frase) {
    let url = null;
    // a 1ª geração de uma frase pode demorar; depois de 2,5 s segue sem ela (o cache fica para a próxima)
    try { url = await Promise.race([window.voz.frase(frase), new Promise((r) => setTimeout(() => r(null), 2500))]); } catch {}
    if (!url) { enviar({ tipo: 'frase_fim', frase }); return; }
    aoTerminarConversa = () => enviar({ tipo: 'frase_fim', frase });
    boca.falar(true);
    conversa.tocarArquivo({ url });
  }

  async function perguntarPorTexto(e) {
    let r;
    fluxo = { pedido: e.pedido, partes: [], fim: false, tocando: false };
    try { r = await window.voz.conversa.texto({ aulaId: e.aulaId, posicao: e.posicao, pergunta: e.pergunta, historico, pedido: e.pedido }); }
    catch { r = { fala: T.conversaFalhou, audio: null, classificacao: 'AMBIGUA', acao: { tipo: 'nenhuma' }, erro: 'ipc' }; }
    // o número do pedido volta junto: a máquina ignora a resposta de uma pergunta já substituída
    enviar({ tipo: 'resposta', pedido: e.pedido, erro: r?.erro || null, fala: r?.fala || '', audio: r?.audio || null, classificacao: r?.classificacao, acao: r?.acao, marcas: Array.isArray(r?.marcas) ? r.marcas : [] });
  }

  // Checagem: a resposta dela continua escrita no balão, com a pergunta e dois botões. Clicar vale como resposta escrita.
  async function mostrarChecagem(fala) {
    const f = String(fala || '').trim();
    const texto = !f ? T.ficouClaro : /\?\s*$/.test(f) ? f : `${f}\n\n${T.ficouClaro}`;
    balaoChecagem = true;
    const v = await balao.mostrar(texto, { botoes: [{ rotulo: T.entendi, valor: 'entendi', prim: true }, { rotulo: T.explicaDeNovo, valor: 'nao' }] });
    if (!v) return;
    balaoChecagem = false;
    if (maquina.estado.nome !== E.CHECANDO) return;
    enviar(v === 'entendi' ? { tipo: 'entendi' } : { tipo: 'texto_enviado', texto: T.respostaNaoEntendi });
  }

  async function perguntarCancelar() {
    av('setExpressao', 'preocupada');
    const v = await dialogo.perguntar({
      titulo: T.cancelar, texto: T.cancelarPergunta,
      botoes: [
        { rotulo: T.guardarDepois, valor: 'guardar', prim: true },
        { rotulo: T.apagar, valor: 'apagar', perigo: true },
        { rotulo: T.voltarAula, valor: 'voltar' },
      ],
    });
    if (maquina.estado.nome === E.CANCELADO) enviar({ tipo: 'cancelar_escolha', escolha: v || 'voltar' });
  }

  function mostrarMarcador(pos) {
    const f = falaDaAula(preparada, pos.cena, pos.fala);
    const trecho = String(f?.texto || '').replace(/<[^>]+>|\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 8).join(' ');
    ui.marcador.querySelector('.marcador-texto').textContent = trecho ? `${T.paramosAqui}: “${trecho}…”` : T.paramosAqui;
    ancorarMarcador();
    ui.marcador.hidden = false;
    // a caixa de texto abre e fecha e o palco muda de tamanho (o Player se ajusta um quadro depois):
    // enquanto o marcador está na tela, ele segue a faixa da legenda
    if (!vigiaMarcador) {
      vigiaMarcador = setInterval(() => {
        if (ui.marcador.hidden || !preparada) { clearInterval(vigiaMarcador); vigiaMarcador = null; return; }
        ancorarMarcador();
      }, 150);
    }
  }
  let vigiaMarcador = null;

  // O marcador cobre a faixa da legenda do palco: com a aula parada a legenda só repete a frase em que parou,
  // e assim o desenho fica livre para as marcas (em cima do desenho ele tapava a manchete e o que ela circulava).
  // Sem a faixa, fica no canto de cima da área de desenho.
  function ancorarMarcador() {
    const m = ui.marcador, pai = m.offsetParent || m.parentElement;
    const faixa = ui.palcoEl?.querySelector?.('.palco-legenda');
    const area = ui.palcoEl?.querySelector?.('.palco-area');
    m.style.minHeight = '';
    if (!pai || ui.palcoEl.hidden || (!faixa && !area)) { m.style.top = m.style.left = m.style.maxWidth = m.style.width = ''; return; }
    const p = pai.getBoundingClientRect();
    // Com o balão da conversa aberto, ele é a legenda daquele momento e fica por cima da faixa (que some pelo CSS).
    // O marcador vira uma plaquinha pousada na borda de cima do balão, à direita (a do nome fica à esquerda):
    // nada do que ele diz fica coberto.
    const b = ui.balaoEl, rb = b && !b.hidden && b.classList.contains('visivel') ? b.getBoundingClientRect() : null;
    if (rb && rb.width > 0 && rb.height > 0) {
      const larg = Math.max(160, Math.round(rb.width - 150));
      m.style.width = 'max-content';
      m.style.maxWidth = `${larg}px`;
      const w = Math.min(larg, m.offsetWidth || larg), h = m.offsetHeight || 36;
      m.style.top = `${Math.round(rb.top - p.top - h - 2)}px`;
      m.style.left = `${Math.round(rb.right - p.left - w - 16)}px`;
      return;
    }
    const f = faixa?.getBoundingClientRect();
    if (f && f.width > 0 && f.height > 0) {
      m.style.top = `${Math.round(f.top - p.top)}px`;
      m.style.left = `${Math.round(f.left - p.left)}px`;
      m.style.width = m.style.maxWidth = `${Math.round(f.width)}px`;
      m.style.minHeight = `${Math.round(f.height)}px`;
      m.style.boxSizing = 'border-box';
      return;
    }
    const a = area.getBoundingClientRect();
    if (!a.width || !a.height) return;
    m.style.width = '';
    m.style.top = `${Math.round(a.top - p.top + 12)}px`;
    m.style.left = `${Math.round(a.left - p.left + 12)}px`;
    m.style.maxWidth = `${Math.max(160, Math.round(a.width - 24))}px`;
  }

  function encerrarPalco() {
    try { palco?.desmontar?.(); } catch {}
    palco = null; preparada = null; detector = null; historico = [];
    ui.marcador.hidden = true; ui.palcoEl.hidden = true; ui.legendaEl.hidden = false; ui.progresso.esconder();
    boca.falar(false); conversa.parar(); fecharMic();
    for (const t of timers.values()) clearTimeout(t); timers.clear(); limparTimersMarca();
    document.body.dataset.aula = 'nao';
    avisarAtiva(false);
  }

  // o main precisa saber se há aula aberta (atalhos, falas do Claude, troca de roupa)
  function avisarAtiva(sim) { try { window.voz.aula.ativa?.(sim)?.catch?.(() => {}); } catch {} }

  // ---------- abrir uma aula ----------
  let abrindo = false;
  async function abrirAula(item) {
    if (abrindo || emAula(maquina.estado)) return;
    abrindo = true;
    try {
      ui.progresso.mostrar(0, 1);
      let prep;
      try { prep = await window.voz.aula.preparar(item.id); }
      catch { som('erro'); balao.mostrar(T.preparoFalhou); return; }
      finally { ui.progresso.esconder(); }
      if (!prep?.cenas?.length) { som('erro'); balao.mostrar(T.preparoFalhou); return; }
      preparada = prep;
      // aquece as frases curtas em segundo plano, para a mão levantada não esperar a 1ª geração
      for (const f of ['pode_falar', 'checando', 'retomando']) window.voz.frase(f).catch(() => {});
      // retomar uma guardada: volta uma fala antes para re-ancorar
      let pos = { cena: 0, fala: 0 };
      if (item.estado === 'guardada' && item.posicao && Number.isInteger(item.posicao.cena) && item.posicao.cena < prep.cenas.length) {
        pos = { cena: item.posicao.cena, fala: Math.max(0, (item.posicao.fala || 0) - 1) };
      }
      document.body.dataset.aula = 'sim';
      avisarAtiva(true);
      try { await window.voz.janela('palco'); } catch {}
      document.body.dataset.modo = 'palco';
      ui.legendaEl.hidden = true; ui.palcoEl.hidden = false;
      som('abrir');
      try { palco = await montarPalco(prep, pos.cena); }
      catch (err) {
        console.warn('palco não montou', err);
        som('erro'); encerrarPalco();
        try { await window.voz.janela('compacta'); } catch {}
        document.body.dataset.modo = 'compacta';
        balao.mostrar(T.preparoFalhou);
        return;
      }
      ligarPalco(palco.ref);
      criarDet();
      av('conectarAudio', boca.analyser);
      av('enquadrar', 'busto');
      av('olhar', 'aluno');
      enviar({ tipo: 'iniciar', aulaId: item.id, pos, mapa: mapaFalas(prep), duvidas: listaDuvidas(item.duvidas), aula: prep.aula });
    } finally { abrindo = false; }
  }

  // ---------- eventos do main (Live) ----------
  window.voz.on('live:audio', (d) => {
    // com o aluno falando (PTT apertado) o que ainda chega da resposta antiga é descartado
    if (!emConversa(maquina.estado) || maquina.estado.gravando) return;
    if (conversa.modo !== 'stream') {
      conversa.iniciarStream({ taxa: 24000 });
      textoResposta = '';
      // fim do turno dela (fila de áudio vazia): devolve a palavra e tira o balão depois de um tempinho
      aoTerminarConversa = () => enviar({ tipo: 'resposta_fim' });
    }
    conversa.pcm(d?.pcm);
  });
  window.voz.on('live:transcricao', (d) => {
    if (!d?.texto) return;
    // o main manda o turno acumulado (parcial e final), então o balão mostra o texto como veio
    if (d.quem === 'sophia' && emConversa(maquina.estado) && !maquina.estado.gravando) {
      if (d.texto !== textoResposta) { textoResposta = d.texto; balao.mostrar(textoResposta, { ms: 60000 }); }
    }
    enviar({ tipo: 'transcricao', quem: d.quem, texto: d.texto, final: d.final });
  });
  // o Live cortou a fala dela (o aluno começou a falar): esvazia o tocador na hora
  window.voz.on('live:interrompido', () => {
    if (conversa.modo !== 'stream') return;
    pararConversa(); textoResposta = '';
    if (maquina.estado.nome === E.RESPONDENDO && !maquina.estado.gravando) enviar({ tipo: 'resposta_fim', interrompida: true });
  });
  // rota de texto: a resposta escrita chega antes da voz; mostra já no balão se ainda é a pergunta em curso
  window.voz.on('conversa:previa', (d) => {
    const s = maquina.estado;
    if (!d?.fala || s.nome !== E.RESPONDENDO || s.respondido || s.canal !== 'texto' || (Number.isInteger(d.pedido) && d.pedido !== s.pedido)) return;
    balao.mostrar(d.fala, { ms: 60000 });
  });
  window.voz.on('conversa:voz', (d) => {
    if (!fluxo || d?.pedido !== fluxo.pedido || !d.pcm) return;
    fluxo.partes.push(d.pcm);
    if (fluxo.tocando && conversa.modo === 'stream') conversa.pcm(d.pcm);
  });
  window.voz.on('conversa:voz_fim', (d) => {
    if (!fluxo || d?.pedido !== fluxo.pedido) return;
    fluxo.fim = true;
    if (fluxo.tocando && conversa.modo === 'stream') conversa.fimStream();
  });
  window.voz.on('live:funcao', (d) => { if (d?.ok !== false) enviar({ tipo: 'funcao', name: d.name, args: d.args || {} }); });
  window.voz.on('live:erro', () => { if (emAula(maquina.estado)) enviar({ tipo: 'live_erro' }); });
  window.voz.on('live:fim', () => { if (emConversa(maquina.estado) && maquina.estado.liveAberto) enviar({ tipo: 'live_fim' }); });
  // a gravação das cenas seguintes continua com a aula já tocando: quando a última fica pronta a barra sai
  // (antes ficava 'cena 10 de 10' na tela a aula inteira, roubando altura do palco)
  window.voz.on('aula:progresso', (d) => { if (!d || !d.total) return; if (d.feitas >= d.total) ui.progresso.esconder(); else ui.progresso.mostrar(d.feitas, d.total); });

  // atalhos globais
  window.voz.on('atalho', (d) => {
    const a = d?.acao;
    if (!emAula(maquina.estado)) return;
    if (a === 'pausa') enviar({ tipo: 'pausa' });
    else if (a === 'mao') {
      const n = maquina.estado.nome;
      if ([E.OUVINDO, E.CHECANDO, E.RESPONDENDO, E.DANDO_PALAVRA].includes(n)) barra.alternarPtt();
      else { som('mao'); enviar({ tipo: ui.semMic?.() ? 'escrever' : 'mao' }); }
    } else if (a === 'escrever') enviar({ tipo: 'escrever' });
    else if (a === 'cancelar') enviar({ tipo: 'cancelar' });
  });

  // ---------- chamada por distração ----------
  // Janela sem foco com a aula andando: aos 20 s toca o aviso (um chamado que funciona sem olhar a tela);
  // aos 60 s pausa, para ele não perder nada. Ao voltar, o marcador "Paramos aqui" mostra o ponto e a barra
  // mostra Continuar. Ouvir sem olhar por até 1 min segue valendo. O teste do app desliga com window.__semAtencao.
  const ATENCAO = { avisoMs: 20000, pausaMs: 60000 };
  let timersFoco = [];
  const limparFoco = () => { timersFoco.forEach(clearTimeout); timersFoco = []; };
  const andando = () => maquina.estado.nome === E.APRESENTANDO && !document.hasFocus() && !window.__semAtencao;
  window.addEventListener('blur', () => {
    limparFoco();
    if (maquina.estado.nome !== E.APRESENTANDO || window.__semAtencao) return;
    timersFoco.push(setTimeout(() => { if (andando()) som('aviso'); }, ATENCAO.avisoMs));
    timersFoco.push(setTimeout(() => { if (andando()) { som('aviso'); enviar({ tipo: 'pausa' }); } }, ATENCAO.pausaMs));
  });
  window.addEventListener('focus', limparFoco);

  return {
    enviar, abrirAula,
    setVolume: (v) => { if (Number.isFinite(v)) conversa.setVolume(Math.max(0, Math.min(1, v))); },
    get estado() { return maquina.estado; },
    emAula: () => emAula(maquina.estado),
    textoEnviado: (t) => enviar({ tipo: 'texto_enviado', texto: t }),
    fechouCaixa: () => { /* caixa fechada sem mandar: a palavra continua com o aluno */ },
  };
}
