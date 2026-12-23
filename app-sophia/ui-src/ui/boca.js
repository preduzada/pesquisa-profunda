// "Boca sintética": um AnalyserNode alimentado por um sinal que só existe enquanto há palavra sendo dita.
// Serve quando não dá para ler o áudio real (áudio do Palco, arquivo file:// sem acesso ao sinal).
// O avatar lê o RMS daqui igual leria do áudio de verdade.

const GRAVE = 320, AGUDO = 2600; // Hz, um de cada lado de BOCA.centroideO
const vogalFechada = (w) => /^[^aeiouáéíóúâêôãõ]*[ouóúôõ]/i.test(String(w));

export function criarBocaSintetica() {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  // Tom com volume que sobe e desce ~4,6 vezes por segundo (uma sílaba): a boca abre, fica a meio e quase fecha.
  // O tom muda com a vogal da palavra: grave = boca em "o", agudo = boca aberta (o avatar lê o centróide).
  const osc = ctx.createOscillator(); osc.frequency.value = AGUDO;
  const silaba = ctx.createGain(); silaba.gain.value = 0.5;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 4.6;
  const lfoGanho = ctx.createGain(); lfoGanho.gain.value = 0.5;
  const env = ctx.createGain(); env.gain.value = 0;
  const analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.2;
  const mudo = ctx.createGain(); mudo.gain.value = 0;
  lfo.connect(lfoGanho).connect(silaba.gain); osc.connect(silaba).connect(env);
  env.connect(analyser).connect(mudo).connect(ctx.destination);
  osc.start(); lfo.start();
  let falando = false, dita = null;
  return {
    ctx, analyser,
    // 0.1: com a suavização do avatar, metade do tempo aberta e metade a meio (0.2 deixava sempre aberta)
    // liga/desliga a "voz"; a subida e a descida ficam por conta do avatar (0.6 / 0.85)
    falar(sim, palavra = null) {
      if (sim && palavra && palavra !== dita) { dita = palavra; osc.frequency.setTargetAtTime(vogalFechada(palavra) ? GRAVE : AGUDO, ctx.currentTime, 0.01); }
      if (sim === falando) return;
      falando = sim;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      env.gain.setTargetAtTime(sim ? 0.1 : 0, ctx.currentTime, sim ? 0.015 : 0.02);
    },
    destruir() { try { ctx.close(); } catch {} },
  };
}
