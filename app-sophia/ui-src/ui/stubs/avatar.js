// STUB TEMPORÁRIO do AVATAR (contrato, Interface 1). Só entra no build se ui-src/avatar/index.js faltar
// ou com --stubs. Apagar quando o AVATAR existir. Desenha uma silhueta e registra as chamadas.
export async function criarAvatar(pai, { reduzMovimento } = {}) {
  const el = document.createElement('div');
  el.className = 'avatar-stub';
  el.style.cssText = 'position:absolute;left:18%;right:18%;bottom:6%;height:78%;border-radius:40% 40% 8% 8%;background:#0b1b33;opacity:.82;transition:transform 100ms';
  const boca = document.createElement('div');
  boca.style.cssText = 'position:absolute;left:42%;width:16%;top:22%;height:2%;background:#ffb3c1;border-radius:4px';
  el.appendChild(boca); pai.appendChild(el);
  let an = null, raf = 0, buf = null;
  const log = (...a) => console.debug('[avatar-stub]', ...a);
  function laco() {
    if (an) { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; const rms = Math.sqrt(s / buf.length); boca.style.height = `${2 + Math.min(8, rms * 20)}%`; }
    raf = requestAnimationFrame(laco);
  }
  laco();
  return {
    setVariante: (id) => log('variante', id), trocarRoupa: (id) => log('roupa', id),
    setPose: (n) => log('pose', n), setExpressao: (n) => log('expressão', n),
    conectarAudio(a) { an = a; buf = new Float32Array(a.fftSize); }, desconectarAudio() { an = null; },
    falarInicio() { if (!reduzMovimento) { el.style.transform = 'translateY(-6px)'; setTimeout(() => (el.style.transform = ''), 100); } },
    falarFim() {}, agendarTags: (t) => log('tags', t), olhar: (a) => log('olhar', a), efeito: (n) => log('efeito', n),
    tamanho() {}, destruir() { cancelAnimationFrame(raf); el.remove(); },
  };
}
