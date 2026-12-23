// Microfone push-to-talk: getUserMedia -> AudioWorklet (16 kHz Int16, 30 ms) -> window.voz.live.mic.
// Só abre quando a Sophia está calada (estado OUVINDO), então não há eco dela no mic.

let ctx = null, stream = null, no = null, fonte = null, ligado = false;
let carregado = null;
let esperando = null;

async function preparar() {
  if (ctx) return;
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  ctx = new AudioContext({ latencyHint: 'interactive' });
  carregado = carregado || ctx.audioWorklet.addModule(new URL('dist/mic-worklet.js', location.href).href);
  await carregado;
  fonte = ctx.createMediaStreamSource(stream);
  no = new AudioWorkletNode(ctx, 'mic-16k', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1 });
  // ligado ao destino por ganho zero: garante que o Chromium processe o nó sem tocar o mic no alto-falante
  const mudo = ctx.createGain(); mudo.gain.value = 0; no.connect(mudo).connect(ctx.destination);
  no.port.onmessage = (e) => {
    const d = e.data;
    if (d instanceof ArrayBuffer) { if (ligado) window.voz.live.mic(d); return; }
    // fim da fala: manda o resto e libera quem espera
    if (d && d.fim) { if (d.resto && d.resto.byteLength) window.voz.live.mic(d.resto); const r = esperando; esperando = null; r?.(); }
  };
  fonte.connect(no);
}

// liga a captação; lança erro se o Windows ou o usuário negar
export async function ligarMic() {
  await preparar();
  if (ctx.state === 'suspended') await ctx.resume();
  ligado = true;
}

// desliga e solta o finalzinho que ficou no buffer; resolve depois que ele foi mandado
export function desligarMic() {
  if (!ligado) return Promise.resolve();
  ligado = false;
  const p = new Promise((res) => { esperando = res; setTimeout(res, 300); });
  try { no?.port.postMessage('esvaziar'); } catch { esperando?.(); }
  return p.then(() => { if (!ligado && ctx) ctx.suspend().catch(() => {}); });
}

export function fecharMic() {
  ligado = false;
  try { no?.port.postMessage('parar'); fonte?.disconnect(); } catch {}
  stream?.getTracks().forEach((t) => t.stop());
  ctx?.close().catch(() => {});
  ctx = stream = no = fonte = null; carregado = null;
}

export const micLigado = () => ligado;
