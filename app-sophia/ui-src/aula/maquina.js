// Máquina de estados da aula (pura: sem DOM, sem window.voz).
// transicao(estado, evento) -> { estado, efeitos }. Quem executa os efeitos é o controlador (ui-src/aula/sessao.js).
import { lerComando, normalizar } from './comandos.js';
// as mesmas regras de marca que o main usa (lib/marcas.js): a tela aplica os limites de novo, com memória entre respostas
import { TIPOS, validarMarca, novoSaldo, novaResposta, fecharDuvida, cobrar, cobrarVolta } from '../../lib/marcas.js';
import { classificarResposta } from '../../lib/backchannel.js';
import { atrasoDoGatilho, gatilhoDito } from './marcas-tela.js';

export const E = Object.freeze({
  OCIOSO: 'OCIOSO',
  APRESENTANDO: 'APRESENTANDO',
  MAO_LEVANTADA: 'MAO_LEVANTADA',
  DANDO_PALAVRA: 'DANDO_PALAVRA',
  OUVINDO: 'OUVINDO',
  RESPONDENDO: 'RESPONDENDO',
  CHECANDO: 'CHECANDO',
  RETOMANDO: 'RETOMANDO',
  PAUSADO: 'PAUSADO',
  CANCELADO: 'CANCELADO',
});

// estados em que a aula está aberta (tudo menos OCIOSO)
const DE_AULA = new Set(Object.values(E).filter((n) => n !== E.OCIOSO));
// estados em que a palavra é do aluno ou a conversa está rolando
const CONVERSA = new Set([E.DANDO_PALAVRA, E.OUVINDO, E.RESPONDENDO, E.CHECANDO]);
// mão levantada (sophia/cerebro/didatica.md, 5.1): quem acha o fim da frase é o palco (planoDaMao);
// a máquina só guarda o teto de segurança e o respiro antes do "Pode falar"
export const MAO_TETO_MS = 12000;
export const MAO_SEGURANCA_MS = MAO_TETO_MS + 1500; // o palco não respondeu: dá a palavra assim mesmo
export const MAO_RESPIRO_MS = 250;
export const FRASE_COMPRIDA = 'Essa frase ficou comprida. Fala você, depois eu repito ela.';
export const MARCA_RESERVA_MS = 2500; // marca com gatilho no Live: se a palavra não aparecer na transcrição, entra assim mesmo
export const MAX_REEXPLICACOES = 2;
export const POSE_MAO_MS = 1500;     // a mão fica levantada só um instante ao dar a palavra
export const VIGIA_RESPOSTA_MS = 15000; // RESPONDENDO sem áudio nem texto por 15 s = Live caiu
// Rota de texto: o main tenta até 3 modelos com prazo de 20 s cada e mais 15 s de voz (lib/conversa.js) e
// sempre devolve algo (nem que seja o aviso de conexão). Com o vigia de 15 s, a resposta chegava depois de a
// tela já ter caído em "Sua vez" e o retomar dela se perdia. Aqui o vigia só pega o pedido que nunca volta.
export const VIGIA_TEXTO_MS = 90000;
// tempo de leitura do balão quando a resposta veio sem voz
export const tempoLeitura = (texto) => Math.max(2500, Math.min(12000, 1500 + String(texto || '').length * 60));
// dúvidas sempre como lista (o main pode mandar outra coisa em aulas antigas)
export const listaDuvidas = (d) => (Array.isArray(d) ? d.filter((x) => x && typeof x === 'object') : []);

export function estadoInicial() {
  return {
    nome: E.OCIOSO,
    aulaId: null,
    pos: { cena: 0, fala: 0 },   // fala atual (ou a última que começou)
    anterior: null,              // de onde veio o PAUSADO / CANCELADO
    canal: 'voz',                // 'voz' (Live) | 'texto' (flash + TTS)
    gravando: false,             // push-to-talk apertado
    liveAberto: false,
    voltas: 0,                   // re-explicações nesta dúvida
    duvidas: [],                 // [{t, texto, sanada, adiada, conceito}]
    destino: null,               // para onde retomar {cena, fala, modo}
    acaoPendente: null,          // ação do modelo que espera a fala dela acabar
    retomarEm: null,             // {cena, fala, quadro}: a mão parou aqui; a aula volta deste quadro (próxima frase não dita)
    quadroParado: null,          // quadro onde a aula parou para a conversa
    perguntaPendente: null,      // texto enviado enquanto ela terminava a frase
    confirmou: false,            // a última fala dele foi "entendi" depois da checagem
    ultimaFalaSophia: '',
    falhou: false,
    aula: null,                  // roteiro (para validar marcas); opcional
    marcas: [],                  // marcas na tela agora
    marcasEsperando: [],         // marcas do Live esperando a palavra-gatilho aparecer na transcrição
    saldo: novoSaldo(),          // limites de marca (lib/marcas.js)
    naTela: null,                // cena mostrada, se ela voltou a uma anterior
    checou: false,               // a resposta em curso responde a uma checagem dela
    pedido: 0,                   // nº do último pedido da rota de texto (resposta de pedido velho é ignorada)
    respostaGuardada: null,      // resposta da rota de texto que chegou com a aula pausada
  };
}

export const emAula = (s) => DE_AULA.has(s.nome);
export const emConversa = (s) => CONVERSA.has(s.nome);
// guarda-roupa: só troca fora de aula e de resposta
export const podeTrocarRoupa = (s) => s.nome === E.OCIOSO;

const ef = (tipo, dados = {}) => ({ tipo, ...dados });

// fecha tudo que é da conversa (mic, live, timers, mão esperando)
function fecharConversa(s) {
  const out = [];
  if (s.gravando) out.push(ef('mic_desligar'));
  if (s.liveAberto) out.push(ef('live_fechar'));
  if (s.nome === E.MAO_LEVANTADA) out.push(ef('mao_cancelar'), ef('sinal_mao', { ligado: false }));
  out.push(...cancelarTimers('mao', 'respiro', 'vigia', 'leitura', 'pose', 'marca_reserva'));
  return out;
}
// posição mandada para a conversa: inclui a cena na tela, se ela voltou a uma anterior
const posConversa = (s) => (Number.isInteger(s.naTela) ? { ...s.pos, naTela: s.naTela } : { ...s.pos });
// log no main (window.voz.aula.registrar). O tipo da marca vai em "marca" para não brigar com o tipo do efeito.
const registrar = ({ tipo, ...dados }) => ({ ...dados, ...(tipo ? { marca: tipo } : {}), tipo: 'registrar' });
const cancelarTimers = (...nomes) => nomes.map((nome) => ef('cancelar_timer', { nome }));

function ir(s, nome, extra = {}) { return { ...s, nome, ...extra }; }

// valida um destino de retomada vindo do modelo; senão usa o início da fala atual
export function validarDestino(destino, pos, mapa) {
  const fallback = { cena: pos.cena, fala: pos.fala, modo: 'mesmo_ponto' };
  if (!destino || !mapa) return fallback;
  const c = Number(destino.cena), f = Number(destino.fala ?? destino.frase ?? 0);
  if (!Number.isInteger(c) || !Number.isInteger(f)) return fallback;
  if (c < 0 || c >= mapa.length || f < 0 || f >= mapa[c]) return fallback;
  const modo = ['mesmo_ponto', 'voltar_trecho', 'pular_adiante'].includes(destino.modo) ? destino.modo : null;
  // o modo precisa bater com a direção do salto
  const antes = c < pos.cena || (c === pos.cena && f < pos.fala);
  const depois = c > pos.cena || (c === pos.cena && f > pos.fala);
  if (modo === 'voltar_trecho' && !antes) return fallback;
  if (modo === 'pular_adiante' && !depois) return fallback;
  if (modo === 'mesmo_ponto' && (antes || depois)) return fallback;
  return { cena: c, fala: f, modo: modo || (antes ? 'voltar_trecho' : depois ? 'pular_adiante' : 'mesmo_ponto') };
}

// começa a retomada: marcas somem, ponte curta pré-gravada, depois seek e play.
// Mesmo ponto depois da mão: volta do quadro da próxima frase não dita (ou do começo da frase cortada), não da fala inteira.
function retomar(s, destino) {
  const d = validarDestino(destino, s.pos, s.mapa);
  const r = s.retomarEm;
  const quadro = r && d.modo === 'mesmo_ponto' && r.cena === d.cena && r.fala === d.fala && Number.isFinite(r.quadro) ? r.quadro : null;
  return {
    estado: ir(s, E.RETOMANDO, { destino: d, gravando: false, liveAberto: false, voltas: 0, acaoPendente: null, canal: 'voz',
      retomarEm: null, quadroParado: null, perguntaPendente: null, confirmou: false, checou: false, respostaGuardada: null, marcas: [], marcasEsperando: [], naTela: null, saldo: fecharDuvida(s.saldo || novoSaldo()) }),
    efeitos: [...fecharConversa(s), ef('fechar_caixa'), ef('limpar_marcas'), ef('fim_revendo'),
      ef('seek', { cena: d.cena, fala: d.fala, ...(quadro != null ? { quadro } : {}) }), ef('tocar_frase', { frase: 'retomando' })],
  };
}

// dá a palavra: a aula já parou (fim de frase, pausa ou pergunta do quiz)
function darPalavra(s, canal) {
  return {
    estado: ir(s, E.DANDO_PALAVRA, { canal, voltas: 0, checou: false, confirmou: false, ultimaFalaSophia: '' }),
    efeitos: [...cancelarTimers('mao', 'respiro'), ef('sinal_mao', { ligado: false }), ef('pause'), ef('marcador', { pos: s.pos }), ef('tocar_frase', { frase: 'pode_falar' }),
      ef('avatar', { pose: 'mao', olhar: 'aluno', expressao: 'feliz' }), ef('timer', { nome: 'pose', ms: POSE_MAO_MS })],
  };
}

// mão (ou escrever) com a aula tocando: sinal na hora, a palavra só no fim da frase (o palco acha o ponto)
function levantarMao(s, canal) {
  return {
    estado: ir(s, E.MAO_LEVANTADA, { canal, perguntaPendente: null, retomarEm: null, quadroParado: null }),
    efeitos: [ef('sinal_mao', { ligado: true }), ef('avatar', { olhar: 'aluno' }), ...(canal === 'texto' ? [ef('abrir_caixa')] : []),
      ef('mao_esperar'), ef('timer', { nome: 'mao', ms: MAO_SEGURANCA_MS })],
  };
}

// texto mandado enquanto ela terminava a frase: responde sem "Pode falar"
function responderPendente(s) {
  const texto = s.perguntaPendente;
  const pedido = (s.pedido || 0) + 1;
  return {
    estado: ir(s, E.RESPONDENDO, { canal: 'texto', checou: false, confirmou: false, ultimaPergunta: texto, perguntaPendente: null, anterior: null, pedido, respondido: false, saldo: novaResposta(s.saldo || novoSaldo()) }),
    efeitos: [...cancelarTimers('mao', 'respiro'), ef('sinal_mao', { ligado: false }), ef('pause'), ef('marcador', { pos: s.pos }),
      ef('conversa_texto', { pergunta: texto, aulaId: s.aulaId, posicao: posConversa(s), pedido }), ef('avatar', { pose: 'explicando', olhar: 'aluno', expressao: 'pensando' }),
      ef('timer', { nome: 'vigia', ms: VIGIA_TEXTO_MS })],
  };
}

// comandos que fazem sentido no meio da conversa (o resto vira pergunta para ela)
// Antes de ela responder qualquer coisa (acabou de dar a palavra), "repete" ainda é sobre a aula.
function comandoValeNaConversa(s, cmd, texto) {
  const jaRespondeu = !(s.nome === E.DANDO_PALAVRA || (s.nome === E.OUVINDO && !s.ultimaFalaSophia));
  if (!jaRespondeu) return true;
  if (cmd === 'repete') return false;
  if (cmd !== 'continua') return true;
  const n = normalizar(texto);
  return /^(?:ok|beleza|entendi|ta|pronto) /.test(n) || /\b(?:volta|voltar|aula|pode seguir|pode continuar|pode ir)\b/.test(n);
}

function aplicarComando(s, cmd) {
  switch (cmd) {
    case 'pausa': return transicao(s, { tipo: 'pausa' });
    case 'continua': return transicao(s, { tipo: 'continuar' });
    case 'voltar_trecho': {
      const f = Math.max(0, s.pos.fala - 1);
      const cena = s.pos.fala === 0 && s.pos.cena > 0 ? s.pos.cena - 1 : s.pos.cena;
      const fala = s.pos.fala === 0 && s.pos.cena > 0 ? Math.max(0, (s.mapa?.[cena] || 1) - 1) : f;
      return retomar(s, { cena, fala, modo: 'voltar_trecho' });
    }
    case 'repete': return retomar({ ...s, retomarEm: null }, { cena: s.pos.cena, fala: s.pos.fala, modo: 'mesmo_ponto' });
    case 'limpar': return limparMarcas(s);
    case 'guardar': return transicao(s, { tipo: 'cancelar_escolha', escolha: 'guardar' });
    default: return null;
  }
}

/**
 * Eventos aceitos (tipo + dados):
 *  iniciar {aulaId, pos?, mapa}   mapa = [nº de falas por cena]
 *  fala_inicio {cena, fala} | fala_fim {cena, fala, parada} | aula_fim
 *  reiniciar                      volta ao começo da aula, de qualquer estado (menos com a pergunta de cancelar aberta)
 *  entendi                        botão da checagem: volta para a aula na hora
 *  pausa | continuar | mao | escrever | cancelar | cancelar_escolha {escolha:'guardar'|'apagar'|'voltar'}
 *  frase_fim {frase}              fim da frase pré-gravada ('pode_falar' | 'retomando' | 'checando')
 *  timer {nome}
 *  ptt_apertou | ptt_soltou       push-to-talk
 *  texto_enviado {texto} | transcricao {quem, texto}
 *  resposta {fala, audio, classificacao, acao}   rota de texto
 *  sophia_falando | resposta_fim  áudio de resposta (Live ou texto) começou / acabou
 *  funcao {name, args}            função do Live já validada pelo main (retomar_aula, voltar_cena, destacar, limpar_marcas, marcar_duvida, encerrar_conversa)
 *  live_aberto | live_erro | live_fim
 *  mao_parou {cena, fala, frame, plano, cancelada?}  o palco parou no fim da frase (plano: planoDaMao de palco/sincronia.js)
 *  cancelar_mao                   "Deixa, pode seguir" ou Esc com a mão esperando
 *  limpar_marcas                  Esc com marca na tela (o palco já limpou)
 */
export function transicao(s, ev) {
  const t = ev.tipo;
  const nada = { estado: s, efeitos: [] };

  // ---- comandos de voz/texto, valem em qualquer estado de aula ----
  if ((t === 'texto_enviado' || (t === 'transcricao' && ev.quem === 'aluno' && ev.final !== false)) && emAula(s)) {
    let cmd = lerComando(ev.texto);
    // na conversa, "de novo", "repete" e "continua" solto são o jeito mais comum de dizer "não entendi, explica de novo":
    // vão para o modelo (NAO_ENTENDEU), não voltam a aula. "volta", "pode seguir" ou "ok, continua" seguem valendo.
    if (cmd && emConversa(s) && !comandoValeNaConversa(s, cmd, ev.texto)) cmd = null;
    if (cmd) { const r = aplicarComando(s, cmd); if (r) return { estado: r.estado, efeitos: [ef('comando', { comando: cmd }), ...r.efeitos] }; }
  }

  // ---- globais ----
  if (t === 'iniciar') {
    const pos = ev.pos && Number.isInteger(ev.pos.cena) ? { cena: ev.pos.cena, fala: ev.pos.fala || 0 } : { cena: 0, fala: 0 };
    const base = { ...estadoInicial(), aulaId: ev.aulaId, mapa: ev.mapa || null, duvidas: listaDuvidas(ev.duvidas), aula: ev.aula && Array.isArray(ev.aula.cenas) ? ev.aula : null };
    return { estado: ir(base, E.APRESENTANDO, { pos }), efeitos: [ef('janela', { modo: 'palco' }), ef('seek', pos), ef('play')] };
  }
  // posição só anda com a aula rodando (mostrar_cena e seek de retomada não mexem nela)
  if (t === 'fala_inicio' && (s.nome === E.APRESENTANDO || s.nome === E.MAO_LEVANTADA)) return { estado: { ...s, pos: { cena: ev.cena, fala: ev.fala } }, efeitos: [] };
  // a mão levantada ao dar a palavra dura só um instante; depois volta a explicar (na aula rodando quem manda é a cena)
  if (t === 'timer' && ev.nome === 'pose') {
    if (!emAula(s) || s.nome === E.APRESENTANDO || s.nome === E.RETOMANDO || s.nome === E.MAO_LEVANTADA) return nada;
    return { estado: s, efeitos: [ef('avatar', { pose: 'explicando' })] };
  }
  // marcas: Esc no palco, marca do Live cuja palavra não apareceu
  if (t === 'limpar_marcas' && emAula(s)) return { estado: { ...s, marcas: [], marcasEsperando: [] }, efeitos: [] };
  if (t === 'timer' && ev.nome === 'marca_reserva') {
    if (!emConversa(s) || !s.marcasEsperando?.length) return nada;
    return { estado: { ...s, marcasEsperando: [] }, efeitos: s.marcasEsperando.map((m) => ef('marcar', { marca: m, atrasoMs: 0 })) };
  }
  // um "mao_parou" atrasado (pausa ou cancelamento chegaram antes) não faz nada
  if (t === 'mao_parou' && s.nome !== E.MAO_LEVANTADA) return nada;

  if (t === 'cancelar' && emAula(s) && s.nome !== E.CANCELADO) {
    return {
      estado: ir(s, E.CANCELADO, { anterior: s.nome === E.PAUSADO ? s.anterior : s.nome, gravando: false, liveAberto: false }),
      efeitos: [...fecharConversa(s), ef('pause'), ef('parar_resposta'), ef('fechar_caixa'), ef('perguntar_cancelar')],
    };
  }
  if (t === 'cancelar_escolha' && emAula(s)) {
    if (ev.escolha === 'voltar' && s.nome === E.CANCELADO) {
      // "Voltar à aula" no meio de uma conversa (ou com uma cena revista e marcas na tela): fecha a conversa,
      // tira as marcas e o "Revendo", e volta ao ponto em que a aula parou
      if (CONVERSA.has(s.anterior) || s.anterior === E.MAO_LEVANTADA || Number.isInteger(s.naTela) || s.marcas?.length) {
        const r = retomar({ ...s, anterior: null }, null);
        return { estado: r.estado, efeitos: [ef('fechar_pergunta'), ...r.efeitos] };
      }
      return { estado: ir(s, E.PAUSADO, { anterior: E.APRESENTANDO }), efeitos: [ef('fechar_pergunta')] };
    }
    const fim = ev.escolha === 'apagar' ? ef('apagar', { aulaId: s.aulaId }) : ef('guardar', { aulaId: s.aulaId, posicao: s.pos, duvidas: listaDuvidas(s.duvidas) });
    return {
      estado: { ...estadoInicial() },
      efeitos: [...fecharConversa(s), ef('pause'), ef('parar_resposta'), ef('fechar_pergunta'), ef('fechar_caixa'), fim, ef('encerrar_palco'), ef('janela', { modo: 'compacta' })],
    };
  }
  if (t === 'aula_fim' && emAula(s)) {
    return {
      estado: { ...estadoInicial() },
      efeitos: [...fecharConversa(s), ef('concluida', { aulaId: s.aulaId, duvidas: listaDuvidas(s.duvidas) }), ef('encerrar_palco'), ef('janela', { modo: 'compacta' })],
    };
  }

  // ---- reiniciar: do começo, com as perguntas sem resposta; as dúvidas anotadas ficam ----
  if (t === 'reiniciar') {
    if (!emAula(s) || s.nome === E.CANCELADO) return nada;
    // o nº do pedido continua subindo: a resposta de uma pergunta de antes não entra na aula reiniciada
    const base = { ...estadoInicial(), aulaId: s.aulaId, mapa: s.mapa, aula: s.aula, duvidas: listaDuvidas(s.duvidas), pedido: s.pedido };
    return {
      estado: ir(base, E.APRESENTANDO),
      efeitos: [...fecharConversa(s), ef('pause'), ef('parar_resposta'), ef('fechar_caixa'), ef('limpar_marcas'), ef('fim_revendo'),
        ef('reiniciar_palco'), ef('seek', { cena: 0, fala: 0 }), ef('avatar', { pose: 'cena', olhar: 'palco', expressao: 'neutra' }), ef('play')],
    };
  }

  // ---- pausa: imediata, de qualquer estado de aula ----
  if (t === 'pausa') {
    if (s.nome === E.PAUSADO) return transicao(s, { tipo: 'continuar' });
    if (!emAula(s) || s.nome === E.CANCELADO) return nada;
    return {
      estado: ir(s, E.PAUSADO, { anterior: s.nome, gravando: false }),
      efeitos: [ef('pause'), ef('parar_resposta'), ...(s.gravando ? [ef('mic_desligar'), ef('live_fala_fim')] : []),
        ...(s.nome === E.MAO_LEVANTADA ? [ef('mao_cancelar'), ef('sinal_mao', { ligado: false }), ef('fechar_caixa')] : []),
        ...cancelarTimers('mao', 'respiro', 'vigia', 'leitura', 'pose'), ef('avatar', { pose: 'explicando', expressao: 'neutra' })],
    };
  }
  // botão "Entendi": a resposta já é certa, volta na hora (sem perguntar ao modelo nem gravar voz)
  if (t === 'entendi') return s.nome === E.CHECANDO ? retomar(s, null) : { estado: s, efeitos: [] };

  if (t === 'continuar') {
    if (s.nome === E.PAUSADO) {
      if (CONVERSA.has(s.anterior)) {
        // ela ia voltar pra aula (ou encerrar) quando a pausa chegou: a ação não se perde no "Continuar"
        if (s.acaoPendente?.tipo === 'retomar') return retomar({ ...s, anterior: null }, s.acaoPendente);
        if (s.acaoPendente?.tipo === 'encerrar') return transicao({ ...s, acaoPendente: null }, { tipo: 'cancelar' });
        // a resposta escrita chegou com a aula pausada: ela responde agora
        if (s.anterior === E.RESPONDENDO && s.respostaGuardada) {
          const g = s.respostaGuardada;
          return responder(ir(s, E.RESPONDENDO, { anterior: null, respostaGuardada: null }), g);
        }
        // pediu pela rota de texto e a resposta ainda não chegou: continua esperando por ela
        if (s.anterior === E.RESPONDENDO && s.canal === 'texto' && s.pedido && !s.respondido) {
          return { estado: ir(s, E.RESPONDENDO, { anterior: null }), efeitos: [ef('avatar', { pose: 'explicando', olhar: 'aluno', expressao: 'pensando' }), ef('timer', { nome: 'vigia', ms: VIGIA_TEXTO_MS })] };
        }
        // a pausa cortou a resposta ou a checagem: a palavra volta para ele valendo como resposta à checagem
        const volta = s.anterior === E.CHECANDO || s.anterior === E.RESPONDENDO ? E.CHECANDO : E.OUVINDO;
        return { estado: ir(s, volta, { anterior: null }), efeitos: [ef('avatar', { pose: 'explicando', olhar: 'aluno' }), ...(volta === E.CHECANDO ? [ef('checagem', { fala: s.ultimaFalaSophia || '' })] : [])] };
      }
      // mão levantada com a pergunta já escrita: responde em vez de seguir a aula
      if (s.anterior === E.MAO_LEVANTADA && s.perguntaPendente) return responderPendente({ ...s, anterior: null });
      return { estado: ir(s, E.APRESENTANDO, { anterior: null, perguntaPendente: null }), efeitos: [ef('avatar', { pose: 'cena', olhar: 'palco' }), ef('play')] };
    }
    // "volta" no meio da conversa = já entendi, pode seguir
    if (emConversa(s)) return retomar(s, null);
    return nada;
  }

  switch (s.nome) {
    case E.APRESENTANDO:
    case E.RETOMANDO: {
      if (t === 'frase_fim' && s.nome === E.RETOMANDO && ev.frase === 'retomando') {
        return { estado: ir(s, E.APRESENTANDO, { pos: { cena: s.destino.cena, fala: s.destino.fala }, destino: null }), efeitos: [ef('avatar', { pose: 'cena', olhar: 'palco' }), ef('play')] };
      }
      // na ponte de retomada ela está calada: dá a palavra já
      if (s.nome === E.RETOMANDO && (t === 'mao' || t === 'ptt_apertou' || t === 'escrever')) {
        // o palco já foi para o destino: a posição (e a volta depois da conversa) passa a ser ele
        const d = s.destino || s.pos;
        return darPalavra({ ...s, pos: { cena: d.cena, fala: d.fala }, destino: null, retomarEm: null, quadroParado: null }, t === 'escrever' ? 'texto' : 'voz');
      }
      if (t === 'mao' || t === 'ptt_apertou') return levantarMao(s, 'voz');
      // escrever: a caixa abre na hora e ela termina a frase enquanto ele digita
      if (t === 'escrever') return levantarMao(s, 'texto');
      return nada;
    }

    case E.MAO_LEVANTADA: {
      // o palco parou no fim da frase: respiro de 250 ms e então a palavra
      if (t === 'mao_parou') {
        if (ev.cancelada) return nada;
        const p = ev.plano || {};
        const pos = Number.isInteger(ev.cena) ? { cena: ev.cena, fala: Number.isInteger(ev.fala) ? ev.fala : 0 } : s.pos;
        const retomarEm = Number.isFinite(p.retomarQuadro) ? { cena: pos.cena, fala: pos.fala, quadro: p.retomarQuadro } : null;
        const efeitos = [ef('cancelar_timer', { nome: 'mao' }),
          registrar({ que: 'mao', motivo: p.motivo || 'sem_plano', espera: Number.isFinite(p.esperaS) ? +p.esperaS.toFixed(2) : undefined, cena: pos.cena, fala: pos.fala })];
        // passou do teto de 12 s: ela avisa (é defeito do roteiro, fica no log) e repete a frase ao voltar
        if (p.motivo === 'comprida') efeitos.push(ef('balao', { texto: FRASE_COMPRIDA }));
        efeitos.push(ef('timer', { nome: 'respiro', ms: MAO_RESPIRO_MS }));
        return { estado: { ...s, pos, retomarEm, quadroParado: Number.isFinite(ev.frame) ? ev.frame : null }, efeitos };
      }
      if (t === 'timer' && ev.nome === 'respiro') {
        if (s.perguntaPendente) return responderPendente(s);
        // escrevendo: a caixa já está aberta; a palavra é dele sem "Pode falar"
        if (s.canal === 'texto') {
          return { estado: ir(s, E.OUVINDO, { voltas: 0 }), efeitos: [ef('sinal_mao', { ligado: false }), ef('pause'), ef('marcador', { pos: s.pos }), ef('avatar', { pose: 'explicando', olhar: 'aluno' })] };
        }
        return darPalavra(s, s.canal);
      }
      // o palco não respondeu a tempo: para onde estiver, sem esperar mais
      if (t === 'timer' && ev.nome === 'mao') {
        const r = darPalavra(s, s.canal);
        r.efeitos.unshift(ef('corte_suave'), ef('mao_cancelar'), registrar({ que: 'mao', motivo: 'seguranca', erro: 'o palco não achou o fim da frase' }));
        return r;
      }
      // segundo clique: antecipa para o próximo fim de oração (nunca corta seco)
      if (t === 'mao' || t === 'ptt_apertou') return { estado: s, efeitos: [ef('mao_antecipar')] };
      if (t === 'cancelar_mao') {
        return {
          estado: ir(s, E.APRESENTANDO, { perguntaPendente: null, retomarEm: null, quadroParado: null }),
          efeitos: [ef('mao_cancelar'), ef('sinal_mao', { ligado: false }), ...cancelarTimers('mao', 'respiro'), ef('fechar_caixa'),
            ef('avatar', { olhar: 'palco' }), ...(s.quadroParado != null ? [ef('play')] : [])],
        };
      }
      if (t === 'escrever') return { estado: { ...s, canal: 'texto' }, efeitos: [ef('abrir_caixa')] };
      if (t === 'texto_enviado' && String(ev.texto || '').trim()) {
        const texto = String(ev.texto).trim();
        const r = { estado: { ...s, perguntaPendente: texto, canal: 'texto' }, efeitos: [ef('historico', { quem: 'aluno', texto }), ef('fechar_caixa')] };
        // ela já parou (no respiro): responde agora
        if (s.quadroParado != null) { const p = responderPendente(r.estado); return { estado: p.estado, efeitos: [...r.efeitos, ...p.efeitos] }; }
        return r;
      }
      return nada;
    }

    case E.DANDO_PALAVRA: {
      if (t === 'frase_fim' && ev.frase === 'pode_falar') {
        const efeitos = [ef('avatar', { pose: 'explicando', olhar: 'aluno', expressao: 'neutra' })];
        if (s.canal === 'texto') efeitos.push(ef('abrir_caixa'));
        else if (!s.liveAberto) efeitos.push(ef('live_abrir', { aulaId: s.aulaId, posicao: s.pos }));
        return { estado: ir(s, E.OUVINDO, { liveAberto: s.canal === 'voz' ? true : s.liveAberto }), efeitos };
      }
      if (t === 'escrever') return { estado: ir(s, E.DANDO_PALAVRA, { canal: 'texto' }), efeitos: [ef('abrir_caixa')] };
      if (t === 'ptt_apertou') return ouvir(ir(s, E.OUVINDO), ev);
      // o aluno não espera a frase: texto mandado antes dela acabar vale como pergunta
      if (t === 'texto_enviado') return ouvir(ir(s, E.OUVINDO, { canal: 'texto' }), ev);
      return nada;
    }

    case E.OUVINDO:
    case E.CHECANDO:
      return ouvir(s, ev);

    case E.RESPONDENDO:
      return responder(s, ev);

    case E.PAUSADO:
      // a resposta da rota de texto chegou com a aula pausada: guarda para o "Continuar"
      if (t === 'resposta' && s.anterior === E.RESPONDENDO && respostaValida(s, ev)) return { estado: { ...s, respostaGuardada: ev, respondido: true }, efeitos: [ef('cancelar_timer', { nome: 'vigia' })] };
      if (t === 'mao' || t === 'escrever') return darPalavra({ ...s, anterior: null }, t === 'escrever' ? 'texto' : 'voz');
      // o Live caiu com a aula pausada: na volta a conversa segue por texto
      if ((t === 'live_erro' || t === 'live_fim') && s.liveAberto) return { estado: { ...s, liveAberto: false, canal: 'texto' }, efeitos: [] };
      return nada;

    default:
      return nada;
  }
}

// aluno com a palavra (OUVINDO) ou respondendo à checagem (CHECANDO)
function ouvir(s, ev) {
  const t = ev.tipo;
  if (t === 'ptt_apertou') {
    const efeitos = [];
    if (!s.liveAberto) efeitos.push(ef('live_abrir', { aulaId: s.aulaId, posicao: s.pos }));
    efeitos.push(...cancelarTimers('leitura', 'vigia'), ef('mic_ligar'), ef('live_fala_inicio'), ef('fechar_caixa'));
    // a pergunta escrita que ainda não voltou perde a vez: a resposta velha cai em 'resposta_velha' (e a prévia também)
    const pedido = (s.pedido || 0) + 1;
    return { estado: { ...s, canal: 'voz', gravando: true, liveAberto: true, confirmou: false, pedido }, efeitos };
  }
  if (t === 'ptt_soltou' && s.gravando) {
    return {
      // confirmou fica: a transcrição final do "entendi" pode chegar antes de ele soltar o botão
      estado: ir(s, E.RESPONDENDO, { gravando: false, checou: s.nome === E.CHECANDO || !!s.checou, saldo: novaResposta(s.saldo || novoSaldo()) }),
      efeitos: [ef('mic_desligar'), ef('live_fala_fim'), ef('avatar', { pose: 'explicando', expressao: 'pensando' }), ef('timer', { nome: 'vigia', ms: VIGIA_RESPOSTA_MS })],
    };
  }
  if (t === 'escrever') return { estado: { ...s, canal: 'texto' }, efeitos: [ef('abrir_caixa')] };
  if (t === 'texto_enviado' && String(ev.texto || '').trim()) {
    const texto = String(ev.texto).trim();
    // com Live aberto o texto vai pela sessão; senão pela rota de texto
    const pedido = (s.pedido || 0) + 1;
    const envio = s.liveAberto && s.canal === 'voz' ? ef('live_texto', { texto }) : ef('conversa_texto', { pergunta: texto, aulaId: s.aulaId, posicao: posConversa(s), pedido });
    const checou = s.nome === E.CHECANDO || !!s.checou;
    return {
      estado: ir(s, E.RESPONDENDO, { checou, ultimaPergunta: texto, confirmou: checou && classificarResposta(texto) === 'CONFIRMA', pedido, respondido: false, saldo: novaResposta(s.saldo || novoSaldo()) }),
      efeitos: [...cancelarTimers('leitura'), ef('historico', { quem: 'aluno', texto }), envio, ef('fechar_caixa'), ef('avatar', { pose: 'explicando', expressao: 'pensando' }), ef('timer', { nome: 'vigia', ms: envio.tipo === 'conversa_texto' ? VIGIA_TEXTO_MS : VIGIA_RESPOSTA_MS })],
    };
  }
  if (t === 'transcricao' && ev.quem === 'aluno') return transcricaoAluno(s, ev);
  // a função do Live pode chegar depois do fim do áudio: a transcrição dela ainda libera marca
  if (t === 'transcricao' && ev.quem === 'sophia') { const lib = liberarMarcas(s, ev.texto); return { estado: { ...lib.estado, ultimaFalaSophia: String(ev.texto || '') }, efeitos: lib.efeitos }; }
  if (t === 'live_erro' || t === 'live_fim') return caiuLive(s);
  // ela começou a responder (Live): a resposta vale como resposta à checagem se havia checagem antes (mesmo depois de uma queda)
  if (t === 'sophia_falando') return { estado: ir(s, E.RESPONDENDO, { checou: s.nome === E.CHECANDO || !!s.checou }), efeitos: [ef('avatar', { pose: 'explicando' })] };
  if (t === 'funcao') return funcao(s, ev);
  return { estado: s, efeitos: [] };
}

// transcrição do aluno: parcial só atualiza a pergunta; a final entra no histórico.
// "entendi" depois da checagem fica anotado: se o modelo do Live esquecer de chamar retomar_aula, a aula volta assim mesmo.
function transcricaoAluno(s, ev) {
  if (ev.final === false) return { estado: { ...s, ultimaPergunta: ev.texto }, efeitos: [] };
  const checou = s.nome === E.CHECANDO || !!s.checou;
  return { estado: { ...s, ultimaPergunta: ev.texto, confirmou: checou && classificarResposta(ev.texto) === 'CONFIRMA' }, efeitos: [ef('historico', { quem: 'aluno', texto: ev.texto })] };
}

function caiuLive(s) {
  // ela já ia voltar pra aula: a queda do Live não pode prender a aula em "Sua vez"
  if (s.acaoPendente?.tipo === 'retomar') return retomar(s, s.acaoPendente);
  return {
    estado: { ...s, canal: 'texto', liveAberto: false, gravando: false, nome: s.nome === E.RESPONDENDO ? (s.checou ? E.CHECANDO : E.OUVINDO) : s.nome },
    efeitos: [...(s.gravando ? [ef('mic_desligar')] : []), ...cancelarTimers('vigia', 'leitura'), ...(s.nome === E.RESPONDENDO ? [ef('parar_resposta')] : []),
      ef('avatar', { pose: 'explicando', olhar: 'aluno' }), ef('aviso', { chave: 'live_caiu' }), ef('abrir_caixa')],
  };
}

// fim da resposta dela: executa a ação que esperava, ou checa se o aluno entendeu
function fimResposta(s, ev = {}) {
  // fala cortada pelo aluno: as marcas que esperavam a palavra dela não entram mais
  if (ev.interrompida && s.marcasEsperando?.length) {
    const r = fimResposta({ ...s, marcasEsperando: [] });
    return { estado: r.estado, efeitos: [ef('cancelar_timer', { nome: 'marca_reserva' }), ...r.efeitos] };
  }
  // a resposta falhou: não tem o que checar ("Entendi" sobre um aviso de erro não faz sentido); volta a ouvir
  if (s.falhou) {
    return { estado: ir(s, E.OUVINDO, { acaoPendente: null, falhou: false }), efeitos: [...cancelarTimers('vigia', 'leitura'),
      ef('avatar', { pose: 'explicando', olhar: 'aluno', expressao: 'preocupada' })] };
  }
  const p = s.acaoPendente;
  if (p?.tipo === 'retomar') return retomar(s, p);
  if (p?.tipo === 'encerrar') return transicao({ ...s, acaoPendente: null }, { tipo: 'cancelar' });
  // Live: ele confirmou depois da checagem, ela fechou sem pergunta nova e não chamou retomar_aula: retoma do ponto
  if (s.confirmou && s.canal === 'voz' && !/\?\s*$/.test(String(s.ultimaFalaSophia || '').trim())) return retomar(s, null);
  return { estado: ir(s, E.CHECANDO, { acaoPendente: null }), efeitos: [...cancelarTimers('vigia', 'leitura'), ef('avatar', { pose: 'explicando', olhar: 'aluno', expressao: 'neutra' }),
    ef('checagem', { fala: s.ultimaFalaSophia || '' })] };
}

// resposta da rota de texto: vale a do último pedido (sem número = antiga, aceita)
const respostaValida = (s, ev) => !Number.isInteger(ev.pedido) || !s.pedido || ev.pedido === s.pedido;

// a Sophia está respondendo (Live ou texto+TTS)
function responder(s, ev) {
  const t = ev.tipo;
  if (t === 'resposta') {
    // resposta de um pedido velho (ele mandou outra coisa depois): ignora
    if (!respostaValida(s, ev)) return { estado: s, efeitos: [registrar({ que: 'resposta_velha', pedido: ev.pedido })] };
    // falhou: a rota de texto não conseguiu resposta (rede, fila do Google); a fala é o aviso "manda de novo"
    s = { ...s, respondido: true, ultimaFalaSophia: String(ev.fala || ''), falhou: !!ev.erro };
    // rota de texto: o main já classificou a mensagem do aluno
    const efeitos = [ef('cancelar_timer', { nome: 'vigia' }), ef('historico', { quem: 'sophia', texto: ev.fala || '' })];
    efeitos.push(ev.audio ? ef('tocar_resposta', { audio: ev.audio, texto: ev.fala }) : ef('balao', { texto: ev.fala }));
    const s2 = classificar({ ...s }, ev.classificacao, ev.acao, ev.marcas, ev.fala, !!ev.audio);
    // sem voz: dá tempo de ler o balão; o timer nomeado some na pausa, no cancelamento e num envio novo
    if (!ev.audio) efeitos.push(ef('timer', { nome: 'leitura', ms: tempoLeitura(ev.fala) }));
    return { estado: s2.estado, efeitos: [...efeitos, ...s2.efeitos] };
  }
  if (t === 'sophia_falando') return { estado: s, efeitos: [ef('cancelar_timer', { nome: 'vigia' })] };
  if (t === 'transcricao' && ev.quem === 'sophia') {
    const lib = liberarMarcas(s, ev.texto);
    const efeitos = [ef('cancelar_timer', { nome: 'vigia' }), ...lib.efeitos];
    if (ev.final !== false) efeitos.push(ef('historico', { quem: 'sophia', texto: ev.texto }));
    return { estado: { ...lib.estado, ultimaFalaSophia: String(ev.texto || '') }, efeitos };
  }
  if (t === 'transcricao' && ev.quem === 'aluno') return transcricaoAluno(s, ev);
  if (t === 'funcao') return funcao(s, ev);
  if (t === 'resposta_fim' || (t === 'timer' && ev.nome === 'leitura')) return fimResposta(s, ev);
  // 15 s sem voz nem texto dela: a conversa por voz travou, segue por texto
  if (t === 'timer' && ev.nome === 'vigia') return caiuLive(s);
  if (t === 'live_erro' || t === 'live_fim') return caiuLive(s);
  // aluno interrompe a resposta: ela para de falar na hora
  if (t === 'ptt_apertou' || t === 'texto_enviado') {
    const r = ouvir(ir(s, E.CHECANDO, { acaoPendente: null, marcasEsperando: [] }), ev);
    return { estado: r.estado, efeitos: [ef('parar_resposta'), ef('cancelar_timer', { nome: 'marca_reserva' }), ...r.efeitos] };
  }
  return { estado: s, efeitos: [] };
}

// classificação da mensagem do aluno (rota de texto), voltar de cena e marcas que vieram com a resposta
function classificar(s0, classe, acao, marcas, fala, comVoz) {
  const efeitos = [];
  let s = s0;
  // volta de cena primeiro: as marcas da resposta miram a cena que vai estar na tela
  if (acao?.tipo === 'voltar_cena' || acao?.tipo === 'mostrar_cena') { const v = voltarCena(s, acao); s = { ...v.estado }; efeitos.push(...v.efeitos); }
  // quem confirmou ou deu resposta vaga não ganha marca nova (o main já filtra; aqui vale de novo)
  if (Array.isArray(marcas) && marcas.length && classe !== 'CONFIRMA' && classe !== 'AMBIGUA') {
    const m = aplicarMarcas(s, marcas, { fala: comVoz ? fala : '' });
    s = { ...m.estado }; efeitos.push(...m.efeitos);
  }
  const tipo = acao?.tipo;
  // "entendi" só vale como confirmação depois da checagem
  const confirma = classe === 'CONFIRMA' && s.checou;
  s.duvidas = listaDuvidas(s.duvidas);
  if (classe === 'NAO_ENTENDEU' || classe === 'NOVA_DUVIDA') s.voltas = (s.voltas || 0) + (classe === 'NAO_ENTENDEU' ? 1 : 0);
  if (s.voltas > MAX_REEXPLICACOES) {
    // terceira volta: anota pra depois e segue a aula
    const d = { t: Date.now(), texto: s.ultimaPergunta || '', sanada: false, adiada: true };
    s.duvidas = [...s.duvidas, d];
    efeitos.push(ef('duvida_adiada', { duvida: d }));
    s.acaoPendente = { tipo: 'retomar', cena: s.pos.cena, fala: s.pos.fala, modo: 'mesmo_ponto' };
    return { estado: s, efeitos };
  }
  if (tipo === 'marcar_duvida') {
    const d = novaDuvidaAnotada(s, acao);
    s.duvidas = [...s.duvidas, d];
    if (d.adiada) efeitos.push(ef('duvida_adiada', { duvida: d }));
  }
  if (tipo === 'encerrar') s.acaoPendente = { tipo: 'encerrar' };
  else if (tipo === 'retomar' && (confirma || acao.forcar)) s.acaoPendente = { tipo: 'retomar', cena: acao.cena, fala: acao.fala, modo: acao.modo };
  // confirmou depois da checagem: volta para a aula, venha a ação que vier junto (marcar_duvida sanada, voltar_cena...)
  else if (confirma && !s.acaoPendente) s.acaoPendente = { tipo: 'retomar', cena: s.pos.cena, fala: s.pos.fala, modo: 'mesmo_ponto' };
  return { estado: s, efeitos };
}

// Dúvida anotada: o texto (que pode ir para o Claude Code) é só a fala do aluno, nunca o resumo escrito pelo modelo.
// Sem fala dele, o resumo fica guardado à parte e a dúvida não vai para o Claude.
function novaDuvidaAnotada(s, a) {
  const texto = String(s.ultimaPergunta || '').trim().slice(0, 400);
  const resumo = String(a?.resumo || a?.resumo_duvida || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { t: Date.now(), texto, ...(texto ? {} : { resumo }), sanada: !!a?.sanada, adiada: !!a?.adiada, conceito: typeof a?.conceito === 'string' ? a.conceito.slice(0, 80) : undefined };
}

// funções do Live (o main já validou cena/fala)
function funcao(s, ev) {
  const a = ev.args || {};
  switch (ev.name) {
    case 'retomar_aula':
      // ela só volta depois de conferir: sem "entendi" à checagem, a função é descartada
      if (!s.confirmou && !a.forcar) return { estado: s, efeitos: [registrar({ que: 'retomar_descartado', erro: 'ele ainda não confirmou depois da checagem' })] };
      // espera a fala dela terminar (WHEN_IDLE) antes de voltar
      if (s.nome === E.RESPONDENDO) return { estado: { ...s, acaoPendente: { tipo: 'retomar', cena: a.cena, fala: a.frase ?? a.fala, modo: a.modo } }, efeitos: [] };
      return retomar(s, { cena: a.cena, fala: a.frase ?? a.fala, modo: a.modo });
    case 'mostrar_cena': // nome antigo
    case 'voltar_cena':
      return voltarCena(s, a);
    case 'destacar':
      return aplicarMarcas(s, [a], { viaLive: true });
    case 'limpar_marcas':
      return limparMarcas(s);
    case 'marcar_duvida': {
      const d = novaDuvidaAnotada(s, a);
      return { estado: { ...s, duvidas: [...listaDuvidas(s.duvidas), d] }, efeitos: d.adiada ? [ef('duvida_adiada', { duvida: d })] : [] };
    }
    case 'encerrar_conversa':
      if (s.nome === E.RESPONDENDO) return { estado: { ...s, acaoPendente: { tipo: 'encerrar' } }, efeitos: [] };
      return transicao(s, { tipo: 'cancelar' });
    default:
      return { estado: s, efeitos: [] };
  }
}

// ---------- marcas na tela (regras: lib/marcas.js e sophia/cerebro/didatica.md, "Marcar a tela") ----------
function limparMarcas(s) {
  return { estado: { ...s, marcas: [], marcasEsperando: [] }, efeitos: [ef('cancelar_timer', { nome: 'marca_reserva' }), ef('limpar_marcas')] };
}

// Valida (se tem o roteiro) e cobra os limites; cada marca aceita vira o efeito 'marcar' na palavra-gatilho.
// fala = o que ela vai dizer (rota de texto com voz): a marca espera a palavra. viaLive: espera a transcrição dela.
function aplicarMarcas(s0, brutas, { fala = '', viaLive = false } = {}) {
  let s = { ...s0, saldo: s0.saldo || novoSaldo(), marcas: s0.marcas || [], marcasEsperando: s0.marcasEsperando || [] };
  const efeitos = [];
  for (const b of brutas) {
    const naTela = Number.isInteger(s.naTela) ? s.naTela : s.pos.cena;
    let m;
    if (s.aula) {
      const v = validarMarca(b, s.aula, naTela);
      if (!v.ok) { efeitos.push(registrar({ que: 'marca_descartada', tipo: b?.tipo, alvo: b?.alvo, motivo: b?.motivo, erro: v.erro })); continue; }
      m = v.marca;
    } else if (b && TIPOS.includes(b.tipo) && typeof b.alvo === 'string' && b.alvo) {
      m = { ...b, cena: Number.isInteger(b.cena) ? b.cena : naTela };
    } else { efeitos.push(registrar({ que: 'marca_descartada', tipo: b?.tipo, alvo: b?.alvo, erro: 'marca sem tipo ou alvo' })); continue; }
    if (m.cena !== naTela) { efeitos.push(registrar({ que: 'marca_descartada', tipo: m.tipo, alvo: m.alvo, erro: `a cena ${m.cena} não está na tela` })); continue; }
    // primeira marca de uma resposta nova: as da resposta anterior saem antes (uma marca ativa por vez)
    if (!s.saldo.feitas.length && s.marcas.length) { efeitos.push(ef('limpar_marcas')); s = { ...s, marcas: [], marcasEsperando: [] }; }
    const c = cobrar(s.saldo, m);
    if (!c.ok) { efeitos.push(registrar({ que: 'marca_descartada', tipo: m.tipo, alvo: m.alvo, motivo: m.motivo, erro: c.erro })); continue; }
    s = { ...s, saldo: c.saldo, marcas: [...s.marcas, c.marca] };
    efeitos.push(registrar({ que: 'marca', tipo: c.marca.tipo, alvo: c.marca.alvo, cena: c.marca.cena, motivo: c.marca.motivo }));
    if (viaLive && c.marca.gatilho) {
      s = { ...s, marcasEsperando: [...s.marcasEsperando, c.marca] };
      efeitos.push(ef('timer', { nome: 'marca_reserva', ms: MARCA_RESERVA_MS }));
    } else efeitos.push(ef('marcar', { marca: c.marca, atrasoMs: fala ? atrasoDoGatilho(fala, c.marca.gatilho) : 0 }));
  }
  return { estado: s, efeitos };
}

// marcas do Live que esperavam a palavra-gatilho: entram quando a transcrição dela chega na palavra
function liberarMarcas(s, texto) {
  if (!s.marcasEsperando?.length) return { estado: s, efeitos: [] };
  const prontas = s.marcasEsperando.filter((m) => gatilhoDito(texto, m.gatilho));
  if (!prontas.length) return { estado: s, efeitos: [] };
  const resto = s.marcasEsperando.filter((m) => !prontas.includes(m));
  return { estado: { ...s, marcasEsperando: resto },
    efeitos: [...prontas.map((m) => ef('marcar', { marca: m, atrasoMs: 0 })), ...(resto.length ? [] : [ef('cancelar_timer', { nome: 'marca_reserva' })])] };
}

// Voltar a uma cena já vista: abre parada com tudo visível; a aula continua guardada no mesmo ponto.
// No máximo 1 volta por resposta e nunca à cena que já não resolveu nesta dúvida (cobrarVolta).
function voltarCena(s, a) {
  const cena = Number(a?.cena), atual = s.pos.cena, naTela = Number.isInteger(s.naTela) ? s.naTela : atual;
  const nao = (erro) => ({ estado: s, efeitos: [registrar({ que: 'volta_descartada', cena: Number.isFinite(cena) ? cena : undefined, motivo: a?.motivo, erro })] });
  if (!Number.isInteger(cena) || cena < 0 || (s.mapa && cena >= s.mapa.length)) return nao('cena não existe');
  if (cena > atual) return nao('cena ainda não mostrada');
  if (cena === naTela) return { estado: s, efeitos: [] };
  let saldo = s.saldo || novoSaldo();
  if (cena !== atual) { const c = cobrarVolta(saldo, cena); if (!c.ok) return nao(c.erro); saldo = c.saldo; }
  const efeitos = [...(s.marcas?.length ? [ef('limpar_marcas')] : []), registrar({ que: 'volta', cena, motivo: a?.motivo })];
  // de volta à cena da aula: mostra o quadro onde parou (nada que ainda não foi explicado)
  if (cena === atual) efeitos.push(ef('fim_revendo'), ef('voltar_cena', { cena, atual: true, pos: s.pos, quadro: s.quadroParado }));
  else efeitos.push(ef('voltar_cena', { cena }), ef('avatar', { olhar: 'palco' }));
  return { estado: { ...s, saldo, naTela: cena === atual ? null : cena, marcas: [], marcasEsperando: [] }, efeitos };
}

// controlador mínimo com assinatura; facilita teste e uso
export function criarMaquina(onMudar) {
  let s = estadoInicial();
  return {
    get estado() { return s; },
    enviar(ev) {
      const antes = s;
      let r;
      // um evento malformado não pode travar a aula: fica no mesmo estado e avisa no console
      try { r = transicao(s, ev); } catch (e) { console.warn('maquina', ev?.tipo, e); r = { estado: s, efeitos: [] }; }
      s = r.estado;
      if (onMudar && (r.efeitos.length || antes !== s)) onMudar(s, r.efeitos, ev, antes);
      return r;
    },
  };
}
