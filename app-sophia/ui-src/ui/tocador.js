// Tocador de voz: PCM em streaming (Web Audio, com AnalyserNode real para a boca) ou arquivo (<audio>).
// Portado do ui/app.js antigo. Um tocador para as falas do Claude, outro para a conversa da aula.

export function criarTocador({ onFim, onPrimeiroSom, fimPorSilencioMs = 0 } = {}) {
  const P = { modo: null, ctx: null, ganho: null, analyser: null, segs: [], proximo: 0, audio: null, fimStream: false, seq: 0, timerFim: 0, timerSil: 0, volume: 1, velocidade: 1, ouviu: false };

  function limpar() {
    clearTimeout(P.timerFim); clearTimeout(P.timerSil);
    if (P.ctx) { try { P.ctx.close(); } catch {} }
    if (P.audio) { const a = P.audio; P.audio = null; a.onended = a.onerror = a.onloadedmetadata = null; a.pause(); a.removeAttribute('src'); a.load(); }
    Object.assign(P, { modo: null, ctx: null, ganho: null, analyser: null, segs: [], proximo: 0, audio: null, fimStream: false, timerFim: 0, timerSil: 0, ouviu: false });
  }
  function acabou() {
    if (!P.modo) return;
    const seq = P.seq; limpar();
    onFim?.(seq);
  }
  function vigiarSilencio() {
    if (!fimPorSilencioMs || P.comFim) return;
    clearTimeout(P.timerSil);
    // Live não avisa fim de turno no contrato: fim = fila vazia + nada novo por um tempo
    const falta = Math.max(0, P.proximo - P.ctx.currentTime) * 1000 + fimPorSilencioMs;
    P.timerSil = setTimeout(() => { if (P.modo === 'stream' && P.ctx && P.ctx.currentTime >= P.proximo) acabou(); else vigiarSilencio(); }, falta);
  }

  return {
    get modo() { return P.modo; },
    get seq() { return P.seq; },
    get ctx() { return P.ctx; },
    get analyser() { return P.analyser; },
    tocando: () => !!P.modo,

    // comFim: quem manda o áudio avisa o fim (fimStream); uma pausa no meio não encerra
    iniciarStream({ taxa = 24000, seq = 0, comFim = false } = {}) {
      limpar();
      P.modo = 'stream'; P.seq = seq; P.comFim = comFim;
      P.ctx = new AudioContext({ sampleRate: taxa });
      P.ganho = P.ctx.createGain(); P.ganho.gain.value = P.volume;
      P.analyser = P.ctx.createAnalyser(); P.analyser.fftSize = 1024;
      P.ganho.connect(P.analyser).connect(P.ctx.destination);
      P.proximo = P.ctx.currentTime + 0.15; // folga contra picote
    },

    // pcm: Uint8Array/ArrayBuffer de Int16 LE
    pcm(pcm, seq = P.seq) {
      if (P.modo !== 'stream' || seq !== P.seq) return 0;
      const u8 = pcm instanceof Uint8Array ? pcm : new Uint8Array(pcm);
      const n = Math.floor(u8.byteLength / 2); if (!n) return 0;
      const dv = new DataView(u8.buffer, u8.byteOffset, n * 2);
      const buf = P.ctx.createBuffer(1, n, P.ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
      const src = P.ctx.createBufferSource(); src.buffer = buf; src.connect(P.ganho);
      const t0 = Math.max(P.proximo, P.ctx.currentTime + 0.02);
      const ult = P.segs[P.segs.length - 1];
      const off = ult ? ult.off + ult.dur : 0;
      src.start(t0); P.segs.push({ t0, off, dur: buf.duration }); P.proximo = t0 + buf.duration;
      if (!P.ouviu) { P.ouviu = true; onPrimeiroSom?.(P.seq); }
      vigiarSilencio();
      return off + buf.duration; // duração já recebida
    },

    // main avisou que o stream acabou
    fimStream(seq = P.seq) {
      if (P.modo !== 'stream' || seq !== P.seq) return;
      P.fimStream = true;
      // relógio de reserva: com a janela escondida o requestAnimationFrame para
      const falta = Math.max(0, P.proximo - P.ctx.currentTime) + 0.3;
      P.timerFim = setTimeout(() => { if (P.seq === seq) acabou(); }, falta * 1000);
    },

    tocarArquivo({ url, seq = 0, velocidade = P.velocidade, onDuracao } = {}) {
      limpar();
      P.modo = 'arquivo'; P.seq = seq;
      const a = new Audio(url); a.preservesPitch = true; a.playbackRate = velocidade; a.volume = P.volume;
      a.onended = () => acabou();
      a.onerror = () => { if (P.audio === a) { limpar(); onFim?.(seq, 'erro'); } };
      a.onloadedmetadata = () => { if (isFinite(a.duration)) onDuracao?.(a.duration); };
      a.onplaying = () => { if (!P.ouviu) { P.ouviu = true; onPrimeiroSom?.(seq); } };
      P.audio = a;
      return a.play().then(() => true).catch(() => { if (P.audio === a) { limpar(); onFim?.(seq, 'erro'); } return false; });
    },

    // segundos tocados até agora
    posicao() {
      if (P.modo === 'arquivo' && P.audio) return P.audio.currentTime;
      if (P.modo === 'stream' && P.ctx) {
        const agora = P.ctx.currentTime - (P.ctx.outputLatency || 0);
        let pos = 0; for (const s of P.segs) { if (agora < s.t0) break; pos = s.off + Math.min(agora - s.t0, s.dur); }
        return pos;
      }
      return 0;
    },
    // o stream já esgotou o que recebeu e o main já disse que acabou?
    streamTerminou: () => P.modo === 'stream' && P.fimStream && P.ctx && P.ctx.currentTime > P.proximo + 0.2,

    parar() { limpar(); },
    setVolume(v) { P.volume = v; if (P.ganho) P.ganho.gain.value = v; if (P.audio) P.audio.volume = v; },
    setVelocidade(v) { P.velocidade = v; if (P.audio) P.audio.playbackRate = v; },
  };
}
