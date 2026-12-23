// Sessão Live (gemini-3.8-live) para a dúvida falada na aula. Abre quando o aluno levanta a mão e fecha ao retomar.
// Trechos testados em outro projeto: VAD manual (activityStart/End), sessionResumption (handle),
// contextWindowCompression, transcrição de entrada pt-BR com vocabulário, sendToolResponse.
// Quedas (1011/1008), silêncio do servidor ou erro viram 'live:erro' e a tela cai para a rota de texto.
// ctx: {cfg(), chave(), log, sigilo} ; enviar(canal, dado) manda para a tela
'use strict';
const { DECLARACOES, validar } = require('./funcoes');
const { roteiroTexto, posicaoTexto, marcasTexto, REGRAS_DIALOGO, LIMITES } = require('./persona');
const { novoSaldo, novaResposta, cobrar, cobrarVolta } = require('./marcas');
const { ehBackchannel, classificarResposta } = require('./backchannel');

const MODELO_PADRAO = 'gemini-3.8-live';
const SEM_RESPOSTA_MS = 12000;      // depois do activityEnd/texto, sem nada do servidor = falha
const OCIO_MS = 100000;             // o servidor fecha sem entrada em ~120 s: fecha antes
const MAX_AUDIO_TURNO_S = 45;       // "áudio fantasma" (relato do 3.8-live): corta o excesso
const MAX_CHUNK = 64 * 1024;
const semTags = (t) => t.replace(/<[^<>]{1,30}>/g, ' ').replace(/\s{2,}/g, ' ').trim(); // o modelo às vezes escreve <chuckle>

// sdk (opcional): substituto do módulo @google/genai, para teste
function criarLive(ctx, { aulas, persona, enviar, sdk: sdkInjetado = null }) {
  let sdk = sdkInjetado;
  let sessao = null, handle = null, fechando = false;
  // transicao: promessa da abertura/reconexão em curso (falaInicio/falaFim/texto esperam por ela).
  // geracao: sobe a cada abrir/fechar; uma conexão que termina depois de um fechar() é descartada (sem sessão órfã).
  let transicao = null, geracao = 0;
  let filaMic = [];                 // PCM que chegou enquanto a sessão ainda abria (máx. ~3 s)
  let falaPendente = false;
  let aula = null, pos = { cena: 0, fala: 0 };
  let naTela = 0, saldo = novoSaldo(); // cena mostrada agora e gasto de marcas desta resposta
  let atividade = false, atividadeEm = null;
  let vigia = null, ocio = null, renovar = false, reconexoes = 0;
  let turno = { bytes: 0, cortado: false, entrada: '', saida: '' };
  let ultimaSophiaPerguntou = false;
  let ultimaEntrada = '';           // última fala transcrita do aluno (o turno zera no fim da resposta dela)

  const carregarSdk = async () => (sdk ||= await import('@google/genai'));
  const log = (o) => ctx.log({ fonte: 'live', ...o });

  function sistema() {
    return [
      'Você é a S✰phia (fala-se "Sofia"), tutora que mora no PC do aluno. Persona abaixo; siga o jeito e os limites dela.',
      LIMITES,
      persona.texto.slice(0, 9000),
      REGRAS_DIALOGO,
      `[MODO VOZ] Você está numa conversa por voz no meio da aula. Fale curto, natural, frases de até 15 palavras: resposta em até 2 frases + 1 pergunta de checagem concreta. Aqui NÃO existem tags: nunca escreva nem fale <chuckle>, <laugh>, <short pause> ou qualquer coisa entre < >; ria e pause direto na voz. RESPOND IN pt-BR.
Use as funções: retomar_aula só depois que ele confirmar que entendeu (diga a ponte antes); destacar, voltar_cena e limpar_marcas conforme [MARCAR A TELA]; marcar_duvida para registrar a dúvida (sanada ou adiada); encerrar_conversa se ele quiser parar a aula. Nunca fale em voz alta o nome de uma função, de um id ou da marca. Índices de cena e frase começam em 0.`,
      marcasTexto(persona, aula, { ...pos, naTela }),
      `[ROTEIRO]\n${roteiroTexto(aula)}`,
      `[POSIÇÃO ATUAL DA AULA] ${posicaoTexto(aula, pos)}. O aluno acabou de levantar a mão aqui.`,
    ].join('\n\n');
  }

  function armarVigia() {
    clearTimeout(vigia);
    vigia = setTimeout(() => falhar('o Live não respondeu'), SEM_RESPOSTA_MS);
  }
  function armarOcio() {
    clearTimeout(ocio);
    ocio = setTimeout(() => { if (sessao && !atividade) { log({ ev: 'live_ocio' }); fechar('ocio'); } else armarOcio(); }, OCIO_MS);
  }
  function falhar(msg) {
    const limpa = ctx.sigilo(String(msg?.message || msg)).slice(0, 160);
    log({ ev: 'live_falhou', msg: limpa });
    enviar('live:erro', { msg: limpa });
    if (!fechar('erro').fechou) enviar('live:fim', { motivo: 'erro' });
  }

  function aoToolCall(tc, s) {
    const respostas = [];
    for (const fc of tc.functionCalls || []) {
      let v = validar(fc.name, fc.args || {}, aula, { ...pos, naTela });
      // limites por resposta: quem aplica é o app, não o modelo
      if (v.ok && (fc.name === 'destacar' || v.args.cena !== naTela && /^(voltar|mostrar)_cena$/.test(fc.name))) {
        const c = fc.name === 'destacar' ? cobrar(saldo, v.args) : v.args.cena === pos.cena ? { ok: true, saldo } : cobrarVolta(saldo, v.args.cena);
        if (c.ok) { saldo = c.saldo; if (fc.name !== 'destacar') naTela = v.args.cena; }
        else v = { ok: false, erro: c.erro, args: {}, resposta: { erro: c.erro, faca: 'siga só com a voz' } };
      }
      // retomar só depois da checagem: a última fala dele tem de ser uma confirmação a uma pergunta dela
      if (fc.name === 'retomar_aula' && v.ok) {
        const entrada = turno.entrada.trim() || ultimaEntrada;
        if (!(ultimaSophiaPerguntou && classificarResposta(entrada) === 'CONFIRMA')) {
          const erro = 'ele ainda não confirmou que entendeu';
          v = { ok: false, erro, args: {}, resposta: { erro, faca: 'faça a checagem com uma pergunta concreta e espere ele confirmar' } };
        }
      }
      log({ ev: 'live_funcao', nome: fc.name, ok: v.ok, erro: v.erro, corrigida: v.corrigida || undefined, args: JSON.stringify(fc.args || {}).slice(0, 160) });
      // o que fica anotado é a fala do aluno; o resumo do modelo só entra se não houver fala transcrita
      if (fc.name === 'marcar_duvida' && v.ok) aulas.anotarDuvida(aula.id, { ...v.args, resumo: (turno.entrada.trim() || ultimaEntrada || v.args.resumo).slice(0, 400), origem: 'voz' });
      enviar('live:funcao', { name: fc.name, args: v.args, ok: v.ok, erro: v.erro || null });
      respostas.push({ id: fc.id, name: fc.name, response: v.resposta, 
        // marca, volta e dúvida não pedem nova fala dela: a explicação já está saindo
        scheduling: /^(retomar_aula|encerrar_conversa)$/.test(fc.name) ? 'WHEN_IDLE' : 'SILENT' });
    }
    if (respostas.length && s === sessao) {
      try { s.sendToolResponse({ functionResponses: respostas }); } catch (e) { log({ ev: 'live_tool_envio_falhou', msg: ctx.sigilo(e?.message || e).slice(0, 120) }); }
    }
  }

  function aoMensagem(m, s) {
    if (s !== sessao) return;
    clearTimeout(vigia);
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) handle = m.sessionResumptionUpdate.newHandle;
    if (m.goAway) { renovar = true; log({ ev: 'live_goaway', resta: m.goAway.timeLeft }); }
    if (m.toolCall) { aoToolCall(m.toolCall, s); return; }
    if (m.toolCallCancellation) { log({ ev: 'live_tool_cancelada', ids: m.toolCallCancellation.ids }); return; }
    const sc = m.serverContent; if (!sc) return;
    if (sc.inputTranscription?.text || sc.inputTranscription?.finished) {
      turno.entrada += sc.inputTranscription.text || '';
      // final: true só quando o SDK marca a transcrição como terminada (finished) ou no turnComplete; a tela só age no final
      const final = sc.inputTranscription.finished === true;
      if (turno.entrada.trim() && !turno.entradaFinal) {
        enviar('live:transcricao', { quem: 'aluno', texto: turno.entrada.trim(), final, backchannel: ehBackchannel(turno.entrada, { perguntou: ultimaSophiaPerguntou }) });
        if (final) turno.entradaFinal = true;
      }
    }
    if (sc.interrupted) { turno.bytes = 0; turno.cortado = false; enviar('live:interrompido', {}); }
    for (const p of sc.modelTurn?.parts || []) {
      if (!p.inlineData?.data || turno.cortado) continue;
      const b = Buffer.from(p.inlineData.data, 'base64');
      turno.bytes += b.length;
      if (turno.bytes > MAX_AUDIO_TURNO_S * 48000) { turno.cortado = true; log({ ev: 'live_audio_longo_cortado' }); continue; }
      enviar('live:audio', { pcm: new Uint8Array(b) });
    }
    if (sc.outputTranscription?.text) {
      turno.saida += sc.outputTranscription.text;
      enviar('live:transcricao', { quem: 'sophia', texto: semTags(turno.saida), final: false });
    }
    if (sc.turnComplete) {
      if (turno.entrada.trim()) ultimaEntrada = turno.entrada.trim();
      if (turno.entrada.trim() && !turno.entradaFinal) enviar('live:transcricao', { quem: 'aluno', texto: turno.entrada.trim(), final: true, backchannel: ehBackchannel(turno.entrada, { perguntou: ultimaSophiaPerguntou }) });
      if (turno.saida.trim()) { enviar('live:transcricao', { quem: 'sophia', texto: semTags(turno.saida), final: true }); ultimaSophiaPerguntou = /\?\s*$/.test(turno.saida.trim()); }
      turno = { bytes: 0, cortado: false, entrada: '', saida: '' };
      armarOcio();
      if (renovar && !atividade) { renovar = false; reconectar('goaway'); }
    }
  }

  async function aoFechar(e, s) {
    if (s !== sessao) return; // socket antigo fechado de propósito
    sessao = null; clearTimeout(vigia);
    if (fechando) return;
    log({ ev: 'live_caiu', codigo: e?.code, motivo: ctx.sigilo(e?.reason || '').slice(0, 120) });
    if (handle && reconexoes < 2) { reconectar(`queda ${e?.code || ''}`); return; }
    enviar('live:erro', { msg: ctx.sigilo(`a conversa por voz caiu (${e?.code || 'sem código'})`).slice(0, 160) });
    enviar('live:fim', { motivo: 'queda' });
  }

  async function conectar(comHandle) {
    const { GoogleGenAI, Modality } = await carregarSdk();
    const cfg = ctx.cfg();
    const ai = new GoogleGenAI({ apiKey: await ctx.chave(), httpOptions: { apiVersion: 'v1beta' } });
    const vocab = [...new Set(aula.cenas.flatMap((c) => c.falas.flatMap((f) => f.conceitos || [])))].concat(['Sophia', ctx.aluno?.()]).filter(Boolean).slice(0, 100);
    const config = {
      responseModalities: [Modality.AUDIO],
      systemInstruction: sistema(),
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voz } }, languageCode: 'pt-BR' },
      inputAudioTranscription: { languageCodes: ['pt-BR'], customVocabulary: vocab },
      outputAudioTranscription: {},
      // VAD manual: o botão de falar (push-to-talk) manda activityStart/End; falar por cima corta a resposta dela
      realtimeInputConfig: { automaticActivityDetection: { disabled: true }, activityHandling: 'START_OF_ACTIVITY_INTERRUPTS' },
      contextWindowCompression: { triggerTokens: '24000', slidingWindow: { targetTokens: '12000' } },
      sessionResumption: comHandle && handle ? { handle } : {},
      tools: [{ functionDeclarations: DECLARACOES }],
    };
    let abriu; const pronto = new Promise((r) => { abriu = r; });
    let dono = null;
    const s = await ai.live.connect({
      model: cfg.modelo_conversa_live || MODELO_PADRAO, config,
      callbacks: {
        onopen: () => abriu(),
        onmessage: (m) => aoMensagem(m, dono),
        onerror: (e) => log({ ev: 'live_erro_socket', msg: ctx.sigilo(e?.message || e).slice(0, 160) }),
        onclose: (e) => aoFechar(e, dono),
      },
    });
    dono = s;
    await Promise.race([pronto, new Promise((r) => setTimeout(r, 5000))]);
    return s;
  }

  function reconectar(motivo) {
    reconexoes++;
    const g = geracao;
    const velha = sessao; sessao = null;
    fechando = true; try { velha?.close(); } catch {} fechando = false;
    const p = (async () => {
      let nova;
      try { nova = await conectar(true); } catch (e) { if (g === geracao) falhar(`não consegui reconectar: ${e?.message || e}`); return; }
      if (g !== geracao) { fechando = true; try { nova.close(); } catch {} fechando = false; log({ ev: 'live_descartou', motivo: 'fechada durante a reconexão' }); return; }
      sessao = nova;
      log({ ev: 'live_retomou', motivo });
      if (atividade) { try { sessao.sendRealtimeInput({ activityStart: {} }); atividadeEm = sessao; } catch (e) { falhar(e?.message || e); } } // estava falando: reabre a atividade
    })();
    const t = transicao = p.finally(() => { if (transicao === t) transicao = null; });
    return p;
  }
  // espera a abertura/reconexão em curso terminar (sem propagar erro)
  async function esperarTransicao() { while (transicao) { const t = transicao; await t.catch(() => {}); if (transicao === t) break; } }

  // ---------- API para o IPC ----------
  async function abrir({ aulaId, posicao } = {}) {
    if (sessao || transicao) fechar('reaberta'); // sobe a geração: a abertura antiga, se terminar, é descartada
    const a = aulas.carregar(aulaId);
    if (!a) return { ok: false, erro: 'aula não existe' };
    const g = ++geracao;
    aula = a;
    const c = Math.max(0, Math.min(a.cenas.length - 1, posicao?.cena | 0));
    pos = { cena: c, fala: Math.max(0, Math.min(Math.max(0, a.cenas[c].falas.length - 1), posicao?.fala | 0)) };
    naTela = Number.isInteger(posicao?.naTela) && a.cenas[posicao.naTela] ? posicao.naTela : c; saldo = novoSaldo();
    handle = null; renovar = false; reconexoes = 0; atividade = false; atividadeEm = null; ultimaSophiaPerguntou = false; ultimaEntrada = '';
    falaPendente = false; filaMic = [];
    turno = { bytes: 0, cortado: false, entrada: '', saida: '' };
    const t0 = Date.now();
    const p = (async () => {
      let nova;
      try { nova = await conectar(false); } catch (e) {
        log({ ev: 'live_nao_abriu', msg: ctx.sigilo(e?.message || e).slice(0, 160) });
        return { ok: false, erro: 'não consegui abrir a conversa por voz' };
      }
      if (g !== geracao) { // fechar() ou outro abrir() chegou durante o connect: não deixa sessão órfã
        fechando = true; try { nova.close(); } catch {} fechando = false;
        log({ ev: 'live_descartou', motivo: 'fechada durante a abertura' });
        return { ok: false, erro: 'conversa fechada durante a abertura' };
      }
      sessao = nova;
      log({ ev: 'live_abriu', aulaId: a.id, ms: Date.now() - t0 });
      armarOcio();
      return { ok: true };
    })();
    const t = transicao = p.finally(() => { if (transicao === t) transicao = null; });
    return p;
  }

  async function falaInicio() {
    if (transicao) {
      falaPendente = true; filaMic = []; // o microfone já pode mandar: guarda até a sessão abrir
      await esperarTransicao();
      if (!falaPendente) return { ok: false, erro: 'fala cancelada durante a abertura' }; // falaFim/fechar chegou antes
    }
    falaPendente = false;
    if (!sessao) { filaMic = []; return { ok: false, erro: 'sem sessão' }; }
    clearTimeout(vigia);
    atividade = true; saldo = novaResposta(saldo); turno.entrada = ''; turno.entradaFinal = false;
    try { sessao.sendRealtimeInput({ activityStart: {} }); atividadeEm = sessao; } catch (e) { filaMic = []; falhar(e?.message || e); return { ok: false }; }
    const fila = filaMic; filaMic = [];
    for (const b of fila) mic(b);
    return { ok: true };
  }
  async function falaFim() {
    if (falaPendente) {
      // soltou o botão antes de a sessão abrir: espera abrir, abre e fecha a atividade com o áudio guardado
      falaPendente = false;
      const fila = filaMic; filaMic = [];
      await esperarTransicao();
      if (!sessao) return { ok: false, erro: 'sem sessão' };
      if (!fila.length) return { ok: false, erro: 'não estava falando' };
      falaPendente = true; filaMic = fila;
      const r = await falaInicio();
      if (!r.ok) return r;
    } else if (transicao) await esperarTransicao();
    if (!atividade) return { ok: false, erro: 'não estava falando' };
    atividade = false;
    if (!sessao) return { ok: false, erro: 'sem sessão' };
    try { if (atividadeEm === sessao) sessao.sendRealtimeInput({ activityEnd: {} }); } catch (e) { falhar(e?.message || e); return { ok: false }; }
    atividadeEm = null; armarVigia(); armarOcio();
    return { ok: true };
  }
  // pcm: PCM 16-bit 16 kHz mono (ArrayBuffer | Uint8Array | Buffer), pedaços de 20–40 ms
  function mic(pcm) {
    if (!pcm) return false;
    const b = Buffer.isBuffer(pcm) ? pcm : pcm instanceof ArrayBuffer ? Buffer.from(pcm) : ArrayBuffer.isView(pcm) ? Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength) : null;
    if (!b || !b.length || b.length > MAX_CHUNK) return false;
    if (falaPendente) { if (filaMic.length < 150) filaMic.push(Buffer.from(b)); return true; } // ~3 s em pedaços de 20 ms
    if (!sessao || !atividade || atividadeEm !== sessao) return false;
    try { sessao.sendRealtimeInput({ audio: { data: b.toString('base64'), mimeType: 'audio/pcm;rate=16000' } }); } catch { return false; }
    return true;
  }
  async function texto(t) {
    const msg = String(t || '').trim().slice(0, 2000);
    if (msg && transicao) await esperarTransicao();
    if (!sessao || !msg) return { ok: false, erro: sessao ? 'texto vazio' : 'sem sessão' };
    saldo = novaResposta(saldo);
    // texto escrito não tem transcrição: ele vale como a última fala do aluno (retomar_aula confere o "entendi" escrito)
    ultimaEntrada = msg; turno.entrada = '';
    try { sessao.sendClientContent({ turns: [{ role: 'user', parts: [{ text: msg }] }], turnComplete: true }); }
    catch { try { sessao.sendRealtimeInput({ text: msg }); } catch (e) { falhar(e?.message || e); return { ok: false }; } }
    armarVigia(); armarOcio();
    return { ok: true };
  }
  function fechar(motivo = 'tela') {
    geracao++; // abertura/reconexão em curso será descartada quando terminar
    clearTimeout(vigia); clearTimeout(ocio);
    falaPendente = false; filaMic = [];
    const s = sessao; sessao = null; atividade = false; atividadeEm = null;
    if (s) { fechando = true; try { s.close(); } catch {} fechando = false; log({ ev: 'live_fechou', motivo }); enviar('live:fim', { motivo }); }
    return { ok: true, fechou: !!s };
  }

  return { abrir, falaInicio, falaFim, mic, texto, fechar, aberta: () => !!sessao, abrindo: () => !!transicao };
}

module.exports = { criarLive };
