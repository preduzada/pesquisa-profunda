// Conversa por texto durante a aula: gemini-3.8-flash com saída JSON + voz (TTS).
// Também é o plano B quando o Live cai. A ação sugerida pelo modelo passa pela mesma validação das funções do Live.
// ctx: {VOZ, chave(), log, sigilo, cfg(), cota:{resumo}}
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { wavDe, silencios, duracaoMp3Edge } = require('./audio');
const { separarFala } = require('./aula-formato');
const { roteiroTexto, posicaoTexto, marcasTexto, REGRAS_DIALOGO, LIMITES } = require('./persona');
const { validar } = require('./funcoes');
const { TIPOS, DUVIDAS, novoSaldo, cobrar } = require('./marcas');
const { classificarResposta } = require('./backchannel');
const { perguntar } = require('./claude');

const CLASSES = ['CONFIRMA', 'NAO_ENTENDEU', 'NOVA_DUVIDA', 'AMBIGUA'];
const ACOES = ['retomar', 'voltar_cena', 'marcar_duvida', 'encerrar', 'nenhuma'];
const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    fala: { type: 'STRING', description: 'o que a S✰phia diz agora: resposta em até 2 frases + 1 pergunta de checagem concreta' },
    classificacao: { type: 'STRING', enum: CLASSES },
    acao: { type: 'OBJECT', properties: {
      tipo: { type: 'STRING', enum: ACOES },
      cena: { type: 'INTEGER' }, fala: { type: 'INTEGER' },
      modo: { type: 'STRING', enum: ['mesmo_ponto', 'voltar_trecho', 'pular_adiante'] },
      motivo: { type: 'STRING', description: 'só em voltar_cena: por que falar não basta, até 12 palavras' },
      resumo_duvida: { type: 'STRING' }, sanada: { type: 'BOOLEAN' }, adiada: { type: 'BOOLEAN' } },
    required: ['tipo'] },
    marcas: { type: 'ARRAY', maxItems: '3', description: 'marcas na tela; quase sempre vazio', items: { type: 'OBJECT', properties: {
      tipo: { type: 'STRING', enum: TIPOS }, alvo: { type: 'STRING' }, duvida: { type: 'STRING', enum: Object.keys(DUVIDAS) }, motivo: { type: 'STRING' },
      para: { type: 'STRING' }, texto: { type: 'STRING' }, gatilho: { type: 'STRING' } },
    required: ['tipo', 'alvo', 'duvida', 'motivo'] } },
  },
  required: ['fala', 'classificacao', 'acao'],
};
const MAX_RESPOSTAS = 30;
// sem ninguém para responder: a pergunta não se perde, vai para a lista que o Claude lê no chat
const ERRO_LOGIN = 'Não consegui responder daqui: o login do Claude venceu. Anotei sua pergunta. No chat, pede pra ele conectar a Sofia de novo.';
const ERRO_CONEXAO = 'Minha conexão travou aqui. Manda de novo?';
// edge não aceita sinal: corre contra o prazo
const comPrazo = (p, sinal) => new Promise((ok, falha) => {
  if (sinal.aborted) return falha(new Error('prazo'));
  const f = () => falha(new Error('prazo'));
  sinal.addEventListener('abort', f, { once: true });
  p.then((v) => { sinal.removeEventListener('abort', f); ok(v); }, (e) => { sinal.removeEventListener('abort', f); falha(e); });
});
const LIMPA_TTS = /<[^<>]{1,30}>/g;

function criarConversa(ctx, { tts, aulas, persona, tempos = {} }) {
  const DIR = path.join(ctx.VOZ, 'sophia', 'respostas');
  fs.mkdirSync(DIR, { recursive: true });

  function sistema(aula, pos) {
    return [
      'Você é a S✰phia (fala-se "Sofia"), tutora que mora no PC do aluno. Persona abaixo; siga o jeito e os limites dela.',
      LIMITES,
      persona.texto.slice(0, 9000),
      REGRAS_DIALOGO,
      `[SAÍDA] Responda só o JSON do esquema.
- fala: o que você diz agora, em pt-BR, no seu jeito: resposta em até 2 frases + 1 pergunta de checagem concreta (nunca só "entendeu?"). Ao retomar, troque a pergunta pela ponte de volta. Pode usar no máximo 2 destas tags de voz: <chuckle> <laugh> <sigh> <breath> <short pause>. Nada de {chaves}, markdown ou emoji.
- classificacao: a última mensagem do aluno, em relação à sua última pergunta de checagem: CONFIRMA (entendeu), NAO_ENTENDEU, NOVA_DUVIDA (pergunta ou assunto novo) ou AMBIGUA ("aham" solto, resposta vaga). Primeira mensagem dele (a dúvida em si) = NOVA_DUVIDA.
- acao.tipo: "retomar" SÓ se classificacao = CONFIRMA (informe cena, fala e modo; a fala deve trazer a ponte de volta); "voltar_cena" para abrir uma cena já vista (cena e motivo; a fala avisa antes); "marcar_duvida" para anotar dúvida adiada (resumo_duvida, sanada, adiada); "encerrar" se ele quer parar a aula; senão "nenhuma".
- marcas: lista de marcas na tela, conforme [MARCAR A TELA]. Vazia na maioria das respostas. alvo = id da cena que vai estar na tela; gatilho = palavra que aparece na sua fala.
- Índices de cena e fala começam em 0, como no roteiro.`,
      marcasTexto(persona, aula, pos),
      `[ROTEIRO]\n${roteiroTexto(aula)}`,
      `[POSIÇÃO ATUAL DA AULA] ${posicaoTexto(aula, pos)}`,
    ].join('\n\n');
  }

  // Ordem e prazo dos modelos, medidos no log real de 16 e 19/12 (12 perguntas): o gemini-3.8-flash não respondeu
  // nenhuma vez em 20 s (prazo ou 503); o gemini-3.5-flash-lite respondeu todas em 1,1 a 5,5 s. A 1ª resposta
  // escrita levava 25 a 45 s. Agora:
  // - corrida: o primeiro da ordem sai na hora; sem resposta em REFORCO_MS (ou se ele falhar), o segundo sai junto.
  //   Vale a primeira resposta boa; a outra é cancelada.
  // - saúde: o modelo que falhou ou perdeu a corrida vai para o fim da ordem por SAUDE_MS.
  // - se os dois da corrida falharem: mais uma volta na ordem, um por vez, depois de 1,5 s.
  // tempos: só os testes mudam
  const { prazo: PRAZO_MS = 12000, reforco: REFORCO_MS = 2500, saude: SAUDE_MS = 10 * 60 * 1000, folga: FOLGA_MS = 1500 } = tempos;
  const lentoAte = new Map(); // modelo -> até quando ele fica no fim da fila

  function ordemDosModelos() {
    const cfg = ctx.cfg();
    // não existe 3.8-flash-lite (lista de modelos de 16/12); gemini-2.5-flash saiu (404 "no longer available", 19/12)
    const principal = cfg.modelo_texto || 'gemini-3.8-flash';
    const reservas = [...new Set([cfg.modelo_texto_reserva || 'gemini-3.5-flash-lite', ...(Array.isArray(cfg.modelos_texto_reserva) ? cfg.modelos_texto_reserva : [])]
      .filter((m) => typeof m === 'string' && /^[a-z0-9.-]{3,60}$/.test(m) && m !== principal))];
    const todos = [principal, ...reservas], agora = Date.now();
    const bons = todos.filter((m) => !(lentoAte.get(m) > agora)), lentos = todos.filter((m) => lentoAte.get(m) > agora);
    return { principal, ordem: [...bons, ...lentos] };
  }

  // uma chamada; prazo próprio; erro com .fatal quando o pedido é que está errado (não adianta outro modelo)
  async function chamarModelo(modelo, corpo, principal, sinal) {
    const t0 = Date.now();
    const prazo = AbortSignal.timeout(PRAZO_MS), sinalT = AbortSignal.any([sinal, prazo]);
    // reserva pode ser de geração sem thinkingLevel: manda sem thinkingConfig
    const corpoM = modelo !== principal && corpo.generationConfig?.thinkingConfig ? { ...corpo, generationConfig: { ...corpo.generationConfig, thinkingConfig: undefined } } : corpo;
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST', signal: sinalT, headers: { 'x-goog-api-key': await ctx.chave(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpoM) });
    } catch (e) {
      const status = prazo.aborted ? 'prazo' : sinal.aborted ? 'cancelado' : 'rede';
      if (status !== 'cancelado') ctx.log({ ev: 'flash_erro', modelo, status, ms: Date.now() - t0 });
      const err = new Error(`flash ${status}`); err.status = status; throw err;
    }
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      ctx.log({ ev: 'flash_erro', modelo, status: r.status, ms: Date.now() - t0 });
      const err = new Error(`flash ${r.status}: ${ctx.sigilo(txt).slice(0, 160)}`); err.status = r.status;
      // 400 do principal = pedido errado (reserva pode recusar o thinkingConfig, aí tenta outra)
      err.fatal = !(r.status >= 500 || r.status === 429 || r.status === 404 || r.status === 400 && modelo !== principal);
      throw err;
    }
    const j = await r.json();
    const txt = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
    const obj = JSON.parse(txt.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    ctx.log({ ev: 'flash', modelo, ms: Date.now() - t0, tokens: j.usageMetadata?.totalTokenCount });
    return obj;
  }

  // corrida entre os dois primeiros da ordem; resolve {obj, modelo} ou rejeita com o último erro
  function corrida(ordem, corpo, principal, sinal) {
    return new Promise((resolver, rejeitar) => {
      const ctrls = [], erros = [];
      let vivos = 0, fim = false, timer = null;
      const fechar = () => { fim = true; clearTimeout(timer); sinal?.removeEventListener?.('abort', cancelar); };
      const cancelar = () => { if (fim) return; fechar(); ctrls.forEach((c) => c?.abort()); const e = new Error('cancelado'); e.fatal = true; rejeitar(e); };
      sinal?.addEventListener?.('abort', cancelar, { once: true });
      const lancar = (i) => {
        if (fim || i >= Math.min(2, ordem.length) || ctrls[i]) return;
        const c = ctrls[i] = new AbortController(); vivos++;
        chamarModelo(ordem[i], corpo, principal, c.signal).then((obj) => {
          if (fim) return;
          fechar();
          // quem ficou para trás é cancelado e vai para o fim da fila por um tempo
          ctrls.forEach((x, k) => { if (k !== i && x) { x.abort(); lentoAte.set(ordem[k], Date.now() + SAUDE_MS); ctx.log({ ev: 'flash_perdeu_corrida', modelo: ordem[k] }); } });
          lentoAte.delete(ordem[i]);
          resolver({ obj, modelo: ordem[i] });
        }, (e) => {
          vivos--; erros.push(e);
          if (fim) return;
          if (e.status === 'prazo' || e.status >= 500 || e.status === 429 || e.status === 404) lentoAte.set(ordem[i], Date.now() + SAUDE_MS);
          if (e.fatal || sinal?.aborted) { fechar(); ctrls.forEach((x) => x?.abort()); rejeitar(e); return; }
          lancar(i + 1);
          if (!vivos) { fechar(); rejeitar(e); }
        });
      };
      if (sinal?.aborted) { cancelar(); return; }
      lancar(0);
      timer = setTimeout(() => lancar(1), REFORCO_MS);
    });
  }

  // sem Gemini, ou com ele fora do ar: responde o Claude da própria pessoa
  async function chamarModelos(corpo, sinal) {
    const claude = () => perguntar(ctx, { sistema: corpo.systemInstruction.parts[0].text, contents: corpo.contents, esquema: ESQUEMA, sinal });
    if (ctx.temGemini && !ctx.temGemini()) return claude();
    try { return await chamarFlash(corpo, sinal); } catch (e) {
      if (!ctx.temGemini || sinal?.aborted) throw e;
      ctx.log({ ev: 'flash_para_claude', msg: ctx.sigilo(e.message).slice(0, 120) }); return claude();
    }
  }

  async function chamarFlash(corpo, sinal) {
    const { principal, ordem } = ordemDosModelos();
    const s = sinal || new AbortController().signal;
    let ultimo = null;
    try { return (await corrida(ordem, corpo, principal, s)).obj; } catch (e) { if (e.fatal) throw e; ultimo = e; }
    // os dois da corrida falharam (fila cheia no Google): uma volta na ordem, um por vez, com folga
    await new Promise((r) => setTimeout(r, FOLGA_MS));
    for (const modelo of ordem) {
      if (s.aborted) break;
      try { return await chamarModelo(modelo, corpo, principal, s); } catch (e) { if (e.fatal) throw e; ultimo = e; }
    }
    throw ultimo || new Error('flash falhou');
  }

  // voz da resposta: expressiva só se sobrar cota para as aulas; senão Live leitora; senão edge
  // prazo total de 15 s: passou disso, devolve só o texto (a tela mostra sem voz)
  const PRAZO_VOZ_MS = 15000, PRIMEIRO_SOM_MS = 6000, SILENCIO_MS = 4000;
  // Voz em pedaços: devolve assim que o 1º pedaço sai (a tela já toca) e segue mandando o resto por aoVoz({pcm} | {fim}).
  // null = nenhum motor falou; aí vale o caminho do arquivo.
  async function vozEmPedacos(textoTts, leitura, aoVoz, sinal) {
    const teto = Math.round((leitura.length / 9 + 3) * 48000); // a leitora do Live às vezes fala além do texto
    for (const motor of (ctx.cota.resumo().restantes >= 6 ? ['expressiva'] : []).concat(ctx.temGemini && !ctx.temGemini() ? [] : ['rapida'])) {
      const corta = new AbortController(), s = sinal ? AbortSignal.any([corta.signal, sinal]) : corta.signal;
      let bytes = 0, primeiro, espera, caiu = false;
      const comecou = new Promise((r) => { primeiro = r; });
      let fechado = false;
      const acabou = () => {
        clearTimeout(limite); clearTimeout(espera);
        if (bytes && !fechado) { if (caiu) ctx.log({ ev: 'conversa_voz_parcial', motor, bytes }); aoVoz({ fim: true }); }
        fechado = true; primeiro(bytes > 0);
      };
      const pedaco = (b) => { if (fechado || s.aborted || bytes >= teto) return; bytes += b.length; clearTimeout(espera); espera = setTimeout(() => { caiu = true; corta.abort(); acabou(); }, SILENCIO_MS); aoVoz({ pcm: new Uint8Array(b) }); primeiro(true); if (bytes >= teto) corta.abort(); };
      const limite = setTimeout(() => { if (!bytes) corta.abort(); primeiro(bytes > 0); }, PRIMEIRO_SOM_MS);
      const toda = motor === 'expressiva' ? tts.expressiva(textoTts, pedaco, s, { estilo: persona.estilo }) : tts.live(leitura, pedaco, s, { estilo: persona.estilo });
      Promise.resolve(toda).catch((e) => { caiu = caiu || !corta.signal.aborted; if (!corta.signal.aborted) ctx.log({ ev: 'conversa_voz_falhou', motor, msg: ctx.sigilo(e?.message || e).slice(0, 120) }); })
        .then(acabou);
      if (await comecou) return motor;
    }
    return null;
  }
  async function voz(textoTts, leitura, soEdge = false) {
    const nome = `r-${Date.now()}`;
    const prazo = AbortSignal.timeout(PRAZO_VOZ_MS);
    const ordem = soEdge ? ['edge'] : (ctx.cota.resumo().restantes >= 6 ? ['expressiva'] : []).concat(['rapida', 'edge']);
    for (const motor of ordem) {
      try {
        const partes = [];
        if (prazo.aborted) break;
        if (motor === 'expressiva') await tts.expressiva(textoTts, (b) => partes.push(b), prazo, { estilo: persona.estilo });
        else if (motor === 'rapida') await tts.live(leitura, (b) => partes.push(b), prazo, { estilo: persona.estilo });
        else { const a = path.join(DIR, `${nome}.mp3`); const r = await comPrazo(tts.edge(leitura, a), prazo); const d = duracaoMp3Edge(r.bytes); return { arquivo: a, motor, analise: { duracao: d, silencios: [], inicio: 0.1, fim: d } }; }
        if (!partes.length) continue;
        const pcm = Buffer.concat(partes), a = path.join(DIR, `${nome}.wav`);
        fs.writeFileSync(a, wavDe(pcm));
        return { arquivo: a, motor, analise: silencios(pcm) };
      } catch (e) { ctx.log({ ev: 'conversa_voz_falhou', motor, msg: ctx.sigilo(e?.message || e).slice(0, 120), prazo: prazo.aborted || undefined }); }
    }
    if (prazo.aborted) ctx.log({ ev: 'conversa_voz_prazo', ms: PRAZO_VOZ_MS });
    return null;
  }
  function podar() {
    try {
      const arqs = fs.readdirSync(DIR).filter((a) => /^r-\d+\.(wav|mp3)$/.test(a)).sort();
      for (const a of arqs.slice(0, Math.max(0, arqs.length - MAX_RESPOSTAS))) fs.unlinkSync(path.join(DIR, a));
    } catch {}
  }

  // {aulaId, posicao, pergunta, historico:[{quem:'aluno'|'sophia', texto}]} -> resposta do contrato
  // onTexto({fala, classificacao, acao, marcas}): a resposta escrita sai antes da voz (a tela mostra no balão na hora)
  async function texto(o = {}, { semVoz = false, sinal, onTexto, aoVoz } = {}) {
    const aula = aulas.carregar(o.aulaId);
    const pergunta = String(o.pergunta || '').trim().slice(0, 2000);
    if (!aula) return { fala: 'Não achei essa aula aqui. Ela foi apagada?', audio: null, classificacao: 'AMBIGUA', acao: { tipo: 'nenhuma' }, erro: 'aula não existe' };
    if (!pergunta) return { fala: '', audio: null, classificacao: 'AMBIGUA', acao: { tipo: 'nenhuma' }, erro: 'pergunta vazia' };
    const pos = { cena: o.posicao?.cena | 0, fala: o.posicao?.fala | 0 };
    if (Number.isInteger(o.posicao?.naTela) && aula.cenas[o.posicao.naTela]) pos.naTela = o.posicao.naTela; // ela já tinha voltado a uma cena
    const hist = (Array.isArray(o.historico) ? o.historico : []).slice(-10)
      .map((h) => ({ role: h?.quem === 'sophia' ? 'model' : 'user', parts: [{ text: String(h?.texto || '').slice(0, 1500) }] }))
      .filter((h) => h.parts[0].text.trim());
    // o Gemini exige alternância: funde turnos seguidos do mesmo papel
    const contents = [];
    for (const h of [...hist, { role: 'user', parts: [{ text: pergunta }] }]) {
      const u = contents[contents.length - 1];
      if (u && u.role === h.role) u.parts[0].text += '\n' + h.parts[0].text; else contents.push({ role: h.role, parts: [{ text: h.parts[0].text }] });
    }
    if (contents[0]?.role === 'model') contents.unshift({ role: 'user', parts: [{ text: '(levantei a mão)' }] });
    const corpo = { systemInstruction: { parts: [{ text: sistema(aula, pos) }] }, contents,
      // pensamento baixo: resposta curta precisa chegar rápido (com o padrão passou de 20 s)
      generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA, temperature: 0.7, maxOutputTokens: 1200, thinkingConfig: { thinkingLevel: 'low' } } };

    let j;
    try { j = await chamarModelos(corpo, sinal); } catch (e) {
      ctx.log({ ev: 'conversa_erro', msg: ctx.sigilo(e.message).slice(0, 200) });
      const semLogin = /authenticat|login|sign in|não encontrado/i.test(e.message);
      if (semLogin) ctx.deixarDuvida?.(pergunta, aula?.id);
      return { fala: semLogin ? ERRO_LOGIN : ERRO_CONEXAO, audio: null, classificacao: classificarResposta(pergunta), acao: { tipo: 'nenhuma' }, marcas: [], erro: 'flash falhou' };
    }
    // limpa e valida
    const sep = separarFala(String(j.fala || '').replace(/\{[^{}]*\}/g, ' '));
    let classificacao = CLASSES.includes(j.classificacao) ? j.classificacao : classificarResposta(pergunta);
    const a = j.acao && typeof j.acao === 'object' ? { ...j.acao } : {};
    if (a.tipo === 'mostrar_cena') a.tipo = 'voltar_cena'; // nome antigo
    let acao = { tipo: ACOES.includes(a.tipo) ? a.tipo : 'nenhuma' };
    if (acao.tipo === 'retomar' && classificacao !== 'CONFIRMA') acao = { tipo: 'nenhuma' }; // só volta com confirmação
    // confirmou e o modelo não disse para onde: retoma do início da fala atual (a validação abaixo preenche)
    // com CONFIRMA, qualquer ação que não seja retomar ou encerrar vira retomar (marcar_duvida sanada fica anotada antes)
    if (classificacao === 'CONFIRMA' && acao.tipo !== 'retomar' && acao.tipo !== 'encerrar') {
      if (acao.tipo === 'marcar_duvida') {
        const v = validar('marcar_duvida', { resumo: pergunta, sanada: true, adiada: false }, aula, pos);
        if (v.ok) aulas.anotarDuvida(aula.id, { ...v.args, origem: 'texto' });
      }
      acao = { tipo: 'retomar' }; a.cena = pos.cena; a.fala = pos.fala; a.modo = 'mesmo_ponto';
    }
    if (acao.tipo === 'retomar' || acao.tipo === 'voltar_cena') {
      const v = validar(acao.tipo === 'retomar' ? 'retomar_aula' : 'voltar_cena', { cena: a.cena, frase: a.fala, modo: a.modo, motivo: a.motivo }, aula, pos);
      if (acao.tipo === 'retomar') acao = { tipo: 'retomar', cena: v.args.cena, fala: v.args.fala, modo: v.args.modo, ...(v.corrigida || !v.ok ? { corrigida: v.corrigida || v.erro } : {}) };
      else {
        ctx.log({ ev: v.ok ? 'volta_cena' : 'volta_descartada', cena: a.cena, motivo: v.args.motivo, erro: v.erro });
        acao = v.ok ? { tipo: 'voltar_cena', cena: v.args.cena, motivo: v.args.motivo } : { tipo: 'nenhuma' };
      }
    } else if (acao.tipo === 'marcar_duvida') {
      // o que fica anotado (e pode ir para o Claude) é a fala do aluno, nunca o resumo escrito pelo modelo
      const v = validar('marcar_duvida', { resumo: pergunta, sanada: a.sanada === true, adiada: a.adiada === true }, aula, pos);
      if (v.ok) { aulas.anotarDuvida(aula.id, { ...v.args, origem: 'texto' }); acao = { tipo: 'marcar_duvida', ...v.args }; } else acao = { tipo: 'nenhuma' };
    }
    // marcas: valida uma a uma e desconta do limite; quem confirmou ou deu resposta vaga não ganha marca nova
    const marcas = []; let saldo = novoSaldo();
    const posMarcas = { ...pos, naTela: acao.tipo === 'voltar_cena' ? acao.cena : pos.naTela ?? pos.cena };
    for (const m of classificacao === 'CONFIRMA' || classificacao === 'AMBIGUA' || !Array.isArray(j.marcas) ? [] : j.marcas.slice(0, 6)) {
      const v = validar('destacar', m, aula, posMarcas), c = v.ok ? cobrar(saldo, v.args) : { ok: false, erro: v.erro };
      if (c.ok) { saldo = c.saldo; marcas.push(v.args); }
      ctx.log({ ev: c.ok ? 'marca' : 'marca_descartada', tipo: v.args?.tipo, alvo: v.args?.alvo, duvida: v.args?.duvida, motivo: v.args?.motivo, erro: c.erro || undefined });
    }
    let audio = null, analise = null, motor = null;
    // o texto vai antes da voz, para ele já ir lendo
    if (onTexto && sep.leitura) { try { onTexto({ fala: sep.leitura, classificacao, acao, marcas }); } catch {} }
    if (!semVoz && sep.leitura) {
      const t0Voz = Date.now();
      motor = aoVoz ? await vozEmPedacos(sep.tts, sep.leitura, aoVoz, sinal) : null;
      const r = motor ? null : await voz(sep.tts, sep.leitura, Date.now() - t0Voz > 4000); // Gemini lento: direto para a voz reserva; queda rápida: tenta a mesma voz de novo
      if (motor) audio = 'fluxo'; else if (r) { audio = pathToFileURL(r.arquivo).href; analise = r.analise; motor = r.motor; }
      podar();
    }
    ctx.log({ ev: 'conversa_texto', aulaId: aula.id, classificacao, acao: acao.tipo, marcas: marcas.length, motor, chars: sep.leitura.length });
    return { fala: sep.leitura, audio, classificacao, acao, marcas, analise, motor };
  }

  return { texto, sistema };
}

module.exports = { criarConversa, ESQUEMA, ERRO_CONEXAO };
