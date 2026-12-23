// "Boca sintética": um AnalyserNode alimentado por um sinal que só existe enquanto há palavra sendo dita.
// Serve quando não dá para ler o áudio real (áudio do Palco, arquivo file:// sem acesso ao sinal).
// O avatar lê o RMS daqui igual leria do áudio de verdade.

export function criarBocaSintetica() {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const base = ctx.createConstantSource(); base.offset.value = 0.55;
  const osc = ctx.createOscillator(); osc.frequency.value = 5.2; // ~5 sílabas por segundo
  const oscGanho = ctx.createGain(); oscGanho.gain.value = 0.45;
  const env = ctx.createGain(); env.gain.value = 0;
  const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  const mudo = ctx.createGain(); mudo.gain.value = 0;
  base.connect(env); osc.connect(oscGanho).connect(env);
  env.connect(analyser).connect(mudo).connect(ctx.destination);
  base.start(); osc.start();
  let falando = false;
  return {
    ctx, analyser,
    // liga/desliga a "voz"; a subida e a descida ficam por conta do avatar (0.6 / 0.85)
    falar(sim) {
      if (sim === falando) return;
      falando = sim;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      env.gain.setTargetAtTime(sim ? 0.5 : 0, ctx.currentTime, sim ? 0.02 : 0.05);
    },
    destruir() { try { ctx.close(); } catch {} },
  };
}
