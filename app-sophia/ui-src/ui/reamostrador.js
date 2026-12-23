// Reamostrador de microfone: Float32 na taxa do AudioContext -> Int16 16 kHz em pedaços fixos.
// Passa-baixa FIR (sinc janelado) antes da decimação para não dobrar agudo; interpolação linear no fracionário.
// Puro: roda no AudioWorklet e no node (teste).

function filtroPassaBaixa(taxaEntrada, corte, taps = 31) {
  const fc = corte / taxaEntrada, h = new Float32Array(taps), m = (taps - 1) / 2;
  let soma = 0;
  for (let i = 0; i < taps; i++) {
    const x = i - m;
    const sinc = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x);
    const janela = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / (taps - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (taps - 1)); // Blackman
    h[i] = sinc * janela; soma += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= soma;
  return h;
}

export class Reamostrador {
  constructor(taxaEntrada, { taxaSaida = 16000, amostrasPorPedaco = 480 } = {}) {
    this.razao = taxaEntrada / taxaSaida;
    this.h = this.razao > 1 ? filtroPassaBaixa(taxaEntrada, taxaSaida * 0.45) : Float32Array.of(1);
    this.hist = new Float32Array(this.h.length);  // linha de atraso do FIR
    this.hi = 0;
    this.ant = 0;          // última amostra filtrada (para interpolar)
    this.fase = 0;         // posição fracionária da próxima saída, em amostras de entrada
    this.n = amostrasPorPedaco;
    this.saida = new Int16Array(this.n);
    this.k = 0;
  }

  // empurra um bloco Float32; chama emitir(ArrayBuffer Int16) a cada pedaço pronto
  empurrar(bloco, emitir) {
    const h = this.h, L = h.length, hist = this.hist;
    for (let i = 0; i < bloco.length; i++) {
      hist[this.hi] = bloco[i];
      this.hi = (this.hi + 1) % L;
      let y = 0;
      for (let j = 0, p = this.hi; j < L; j++) { y += h[j] * hist[p]; p = p + 1 === L ? 0 : p + 1; }
      // gera todas as saídas que caem entre a amostra anterior (0) e esta (1)
      while (this.fase <= 1) {
        const v = this.ant + (y - this.ant) * this.fase;
        const s = Math.max(-1, Math.min(1, v));
        this.saida[this.k++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.k === this.n) { emitir(this.saida.slice().buffer); this.k = 0; }
        this.fase += this.razao;
      }
      this.fase -= 1;
      this.ant = y;
    }
  }

  // solta o que sobrou (fim da fala)
  esvaziar(emitir) {
    if (this.k > 0) { emitir(this.saida.slice(0, this.k).buffer); this.k = 0; }
  }
}
