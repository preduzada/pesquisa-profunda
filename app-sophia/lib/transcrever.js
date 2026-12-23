// gemini-transcribe-1: palavras com tempo (start/end offset) de um WAV. Grátis: 300 por dia, 30 por minuto.
// ctx: {chave(), log, cfg()} ; contador diário próprio em estado/cota-transcricao.json
'use strict';
const path = require('path');

const MODELO = 'gemini-transcribe-1';
const LIMITE_DIA = 280; // folga abaixo dos 300

// "1.230s" | {seconds, nanos} | número -> segundos
function segundos(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') { const x = parseFloat(v.replace(/s$/, '')); return Number.isFinite(x) ? x : null; }
  if (typeof v === 'object') return Number(v.seconds || 0) + Number(v.nanos || 0) / 1e9;
  return null;
}

// Procura palavras com tempo em qualquer lugar da resposta (o formato exato ainda é novo e pode mudar).
function extrairPalavras(j) {
  const achadas = [];
  const visitar = (o, prof) => {
    if (!o || typeof o !== 'object' || prof > 12) return;
    if (Array.isArray(o)) { for (const x of o) visitar(x, prof + 1); return; }
    const w = o.word ?? o.text;
    const t0 = segundos(o.startOffset ?? o.start_offset ?? o.startTime ?? o.start_time);
    const t1 = segundos(o.endOffset ?? o.end_offset ?? o.endTime ?? o.end_time);
    if (typeof w === 'string' && w.trim() && t0 != null && t1 != null && !/\s/.test(w.trim())) { achadas.push({ w: w.trim(), t0, t1 }); return; }
    for (const k of Object.keys(o)) visitar(o[k], prof + 1);
  };
  visitar(j, 0);
  achadas.sort((a, b) => a.t0 - b.t0);
  return achadas;
}

function criarTranscritor(ctx) {
  const arqCota = path.join(ctx.EST, 'cota-transcricao.json');
  const cota = () => { const c = ctx.lerJson(arqCota, {}); return c.dia === ctx.hoje() ? c : { dia: ctx.hoje(), usos: 0 }; };
  const podeUsar = () => cota().usos < LIMITE_DIA && !cota().esgotado;

  // wav: Buffer de um WAV inteiro. vocab: termos raros (até 100). Devolve [{w, t0, t1}] ou lança erro.
  async function palavras(wav, { vocab = [], sinal } = {}) {
    if (!podeUsar()) throw Object.assign(new Error('cota da transcrição acabou hoje'), { semCota: true });
    const cfgT = { languageCodes: ['pt-BR'], wordTimestamp: true, ...(vocab.length ? { customVocabulary: vocab.slice(0, 100) } : {}) };
    const corpo = { contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } }] }], generationConfig: { audioTranscriptionConfig: cfgT } };
    const t0 = Date.now();
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
      method: 'POST', signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000),
      headers: { 'x-goog-api-key': await ctx.chave(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const c = cota();
    if (r.status === 429) { c.esgotado = /per.?day|PerDay|RPD|daily/i.test(await r.text().catch(() => '')); ctx.gravarAtomico(arqCota, JSON.stringify(c)); throw new Error('transcrição 429'); }
    c.usos++; ctx.gravarAtomico(arqCota, JSON.stringify(c));
    if (!r.ok) { const txt = await r.text().catch(() => ''); throw new Error(`transcrição ${r.status}: ${ctx.sigilo(txt).slice(0, 160)}`); }
    const j = await r.json();
    const ws = extrairPalavras(j);
    ctx.log({ ev: 'transcricao', modelo: MODELO, ms: Date.now() - t0, palavras: ws.length, kb: Math.round(wav.length / 1024) });
    if (!ws.length) {
      const chaves = JSON.stringify(j).slice(0, 300);
      throw new Error(`transcrição sem tempos por palavra (${ctx.sigilo(chaves)})`);
    }
    return ws;
  }
  return { palavras, podeUsar };
}

module.exports = { criarTranscritor, extrairPalavras, segundos };
