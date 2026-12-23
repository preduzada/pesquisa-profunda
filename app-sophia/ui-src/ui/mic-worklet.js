// AudioWorklet do microfone: reamostra para 16 kHz Int16 e manda pedaços de 30 ms à tela.
// Empacotado à parte em ui/dist/mic-worklet.js (script-src 'self').
import { Reamostrador } from './reamostrador.js';

class Mic16k extends AudioWorkletProcessor {
  constructor() {
    super();
    // sampleRate é global no escopo do worklet
    this.r = new Reamostrador(sampleRate, { taxaSaida: 16000, amostrasPorPedaco: 480 });
    this.ligado = true;
    this.port.onmessage = (e) => {
      if (e.data === 'esvaziar') {
        let resto = null;
        this.r.esvaziar((b) => { resto = b; });
        this.port.postMessage({ fim: true, resto });
      }
      if (e.data === 'parar') this.ligado = false;
    };
  }
  process(entradas) {
    const ch = entradas[0]?.[0];
    if (ch && ch.length) this.r.empurrar(ch, (b) => this.port.postMessage(b, [b]));
    return this.ligado;
  }
}
registerProcessor('mic-16k', Mic16k);
