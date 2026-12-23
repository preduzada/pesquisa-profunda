// Motores de voz (copiados do main.js do painel): expressiva (Flash TTS em SSE), Live como leitora e edge-tts.
// ctx: {cfg(), chave(), log, cota: {usar, disponiveis}, EST}
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const PRAZO_INICIO_MS = 30000;   // expressiva: até 30 s para começar a mandar
const PRAZO_SILENCIO_MS = 12000; // e no máximo 12 s sem chunk; passou disso, quem chamou cai para o próximo motor

// "Fale como uma jovem carioca, descontraída..." -> "jovem carioca, descontraída...": o campo style descreve a fala,
// não dá ordem (ordem no estilo é o que os modelos tendem a ler em voz alta)
function estiloDe(s) {
  return String(s || '').replace(/^\s*(fale|leia|diga|speak|say|read)\s+(como|com|like|as|in)?\s*(uma|um|a|an)?\s*/i, '').replace(/[:.\s]+$/, '').slice(0, 300);
}
// eventos SSE do /interactions: step.delta com delta {type:'audio', data}; aceita também o formato antigo (candidates)
function audiosDe(j) {
  const out = [];
  const d = j?.delta;
  if (d && d.type === 'audio' && d.data) out.push(d.data);
  for (const c of j?.step?.content || j?.content || []) if (c?.type === 'audio' && c.data) out.push(c.data);
  for (const p of j?.candidates?.[0]?.content?.parts || []) if (p.inlineData?.data) out.push(p.inlineData.data);
  return out;
}
function fimDe(j) {
  const ev = String(j?.event_type || '');
  return /complete|done|finished|stop$/i.test(ev) || j?.status === 'completed' || j?.candidates?.[0]?.finishReason === 'STOP';
}

function criarTTS(ctx) {
  // estilo: instrução de jeito de falar (vai antes do texto e não é lida); padrão = o do painel
  async function expressiva(texto, aoPcm, sinal, { estilo } = {}) {
    const cfg = ctx.cfg();
    const modelos = ctx.cota.disponiveis();
    if (!modelos.length) throw Object.assign(new Error('cota do TTS expressivo acabou hoje'), { semCota: true });
    let ultimoErro = null;
    for (const modelo of modelos) {
      // O Gemini 3.8 TTS lê o campo de texto palavra por palavra: o estilo vai em speech_metadata.style
      // (endpoint /interactions). Antes ia grudado no texto ("Fale como...:") e era lido em voz alta.
      const corpo = {
        model: modelo, stream: true,
        input: [{ type: 'user_input', content: [{ type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: estiloDe(estilo || cfg.estilo_voz) }] }] }],
        response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
        generation_config: { speech_config: [{ voice: cfg.voz }] },
      };
      // prazo próprio junto com o sinal de quem chamou: 30 s para começar, depois 12 s sem chunk
      const prazo = new AbortController();
      let vigia = null, estourou = false;
      const armar = (ms) => { clearTimeout(vigia); vigia = setTimeout(() => { estourou = true; prazo.abort(new Error('prazo')); }, ms); };
      const sinalT = sinal ? AbortSignal.any([sinal, prazo.signal]) : prazo.signal;
      const erroPrazo = () => Object.assign(new Error(`TTS expressivo sem resposta no prazo (${modelo})`), { prazo: true });
      armar(PRAZO_INICIO_MS);
      let r;
      try {
        r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST', signal: sinalT, headers: { 'x-goog-api-key': await ctx.chave(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      } catch (e) {
        clearTimeout(vigia);
        if (estourou && !sinal?.aborted) { ctx.log({ ev: 'tts_prazo', modelo, fase: 'inicio' }); throw erroPrazo(); }
        throw e;
      }
      if (!r.ok) clearTimeout(vigia);
      if (r.status === 429) {
        // só marca "acabou hoje" quando o limite estourado é o diário; o de minuto passa sozinho
        const corpoErro = await r.text().catch(() => '');
        const diario = /per.?day|PerDay|RPD|daily/i.test(corpoErro);
        if (diario) ctx.cota.usar(modelo, true);
        const seg = Number((/retryDelay"?\s*:\s*"?(\d+(?:\.\d+)?)s/.exec(corpoErro) || [])[1]);
        ctx.log({ ev: 'tts_429', modelo, diario }); ultimoErro = Object.assign(new Error('429'), { porMinuto: !diario, esperaMs: Number.isFinite(seg) ? seg * 1000 : null }); continue;
      }
      if (!r.ok) { ultimoErro = new Error(`TTS ${r.status}`); ctx.log({ ev: 'tts_erro', modelo, status: r.status }); continue; }
      ctx.cota.usar(modelo);
      const dec = new TextDecoder(); let buf = '', bytes = 0, fimOk = false;
      const evento = (ev) => {
        const l = ev.split(/\r?\n/).find((x) => x.startsWith('data:')); if (!l) return;
        let j; try { j = JSON.parse(l.slice(5)); } catch { return; }
        for (const dado of audiosDe(j)) {
          let b = Buffer.from(dado, 'base64');
          if (bytes === 0 && b.subarray(0, 4).toString() === 'RIFF') b = b.subarray(44);
          bytes += b.length; aoPcm(b);
        }
        if (fimDe(j)) fimOk = true;
      };
      try {
        for await (const ch of r.body) {
          armar(PRAZO_SILENCIO_MS);
          buf += dec.decode(ch, { stream: true });
          let i;
          while ((i = buf.search(/\r?\n\r?\n/)) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, ''); evento(ev); }
        }
      } catch (e) {
        if (estourou && !sinal?.aborted) { ctx.log({ ev: 'tts_prazo', modelo, fase: bytes ? 'meio' : 'inicio', bytes }); throw erroPrazo(); }
        throw e;
      } finally { clearTimeout(vigia); }
      buf += dec.decode(); if (buf.trim()) evento(buf); // último evento sem linha em branco no fim
      if (bytes) return { motor: 'expressiva', modelo, parcial: !fimOk };
      ultimoErro = new Error('TTS sem áudio');
    }
    throw ultimoErro || new Error('TTS falhou');
  }

  // Live como leitora (sem limite diário, sem tags): lê o texto exato.
  async function live(texto, aoPcm, sinal, { estilo } = {}) {
    const cfg = ctx.cfg();
    if (sinal?.aborted) throw new Error('parado');
    const { GoogleGenAI, Modality } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: await ctx.chave(), httpOptions: { apiVersion: 'v1beta' } });
    const sistema = `Você é uma leitora em voz alta. Leia EXATAMENTE o texto que receber depois de [LEIA EXATAMENTE], palavra por palavra, sem acrescentar, cortar, responder ou comentar nada. Jeito de falar: ${estilo || cfg.estilo_voz}. Pausa curta entre as partes.`;
    let bytes = 0, completo = false;
    await new Promise((ok, falha) => {
      let sessao = null, fim = false;
      const acabar = (e) => { if (fim) return; fim = true; clearTimeout(limite); try { sessao?.close(); } catch {} e ? falha(e) : ok(); };
      const limite = setTimeout(() => acabar(new Error('tempo esgotado')), 180000);
      if (sinal?.aborted) return acabar(new Error('parado'));
      sinal?.addEventListener('abort', () => acabar(new Error('parado')));
      ai.live.connect({
        model: cfg.modelo_live,
        config: { responseModalities: [Modality.AUDIO], systemInstruction: sistema, temperature: 0.7,
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voz } }, languageCode: 'pt-BR' } },
        callbacks: {
          onmessage: (m) => {
            const sc = m.serverContent; if (!sc) return;
            for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data) { const b = Buffer.from(p.inlineData.data, 'base64'); bytes += b.length; aoPcm(b); }
            // generationComplete chega quando a voz ficou pronta; turnComplete só depois do tempo de tocá-la inteira
            if (sc.generationComplete || sc.turnComplete) { completo = true; setTimeout(() => acabar(), 300); }
          },
          onerror: (e) => acabar(new Error(e?.message || 'erro no Live')),
          onclose: (e) => (bytes ? acabar() : acabar(new Error(`Live fechou: ${e?.code || ''}`))),
        },
      }).then((s) => { sessao = s; if (fim) { try { s.close(); } catch {} return; }
        s.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `[LEIA EXATAMENTE]\n${texto}` }] }], turnComplete: true }); })
        .catch((e) => acabar(e));
    });
    if (!bytes) throw new Error('Live sem áudio');
    return { motor: 'rapida', modelo: cfg.modelo_live, parcial: !completo };
  }

  // edge-tts (reserva sem cota): grava num temporário e só vira `destino` se o MP3 saiu inteiro.
  function edge(texto, destino) {
    const cfg = ctx.cfg();
    return new Promise((ok, falha) => {
      const base = `edge-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const txt = path.join(ctx.EST, `${base}.txt`), tmp = path.join(ctx.EST, `${base}.mp3`);
      fs.writeFileSync(txt, texto);
      execFile(cfg.python || 'python', [path.join(__dirname, '..', 'scripts', 'edge_voz.py'), txt, tmp, cfg.voz_edge, cfg.edge_rate || '+5%'],
        { windowsHide: true, timeout: 90000, maxBuffer: 8e6, encoding: 'utf8' }, (e, saida) => {
          try { fs.unlinkSync(txt); } catch {}
          let tam = 0; try { tam = fs.statSync(tmp).size; } catch {}
          if (e || tam < 2000) { try { fs.unlinkSync(tmp); } catch {} return falha(e || new Error('MP3 vazio')); }
          let palavras = []; try { palavras = JSON.parse(saida); } catch {}
          fs.renameSync(tmp, destino); ok({ motor: 'edge', arquivo: destino, bytes: tam, palavras });
        });
    });
  }

  return { expressiva, live, edge };
}

module.exports = { estiloDe, audiosDe, fimDe, criarTTS };
