// Linha do tempo da aula preparada (saída de window.voz.aula.preparar).
// O Palco é o relógio; aqui só convertemos segundos globais <-> {cena, fala}.

// início de cada cena em segundos globais, alinhado a quadros como o Palco faz
// (Sequence por quadros; cena tem no mínimo 1 s, igual a palco/sincronia.js)
export function inicios(preparada, fps = 30) {
  const out = []; let q = 0;
  for (const c of preparada?.cenas || []) { out.push(q / fps); q += Math.max(fps, Math.ceil((Number(c.duracao) || 0) * fps)); }
  out.push(q / fps); // fim
  return out;
}

// nº de falas por cena (para validar destinos)
export const mapaFalas = (preparada) => (preparada?.cenas || []).map((c) => Math.max(1, (c.falas || []).length));

// onde estamos: {cena, fala, seg (dentro da cena), dentro (dentro de uma fala?)}
export function localizar(preparada, segGlobal, fps = 30, ini = inicios(preparada, fps)) {
  const cenas = preparada?.cenas || [];
  if (!cenas.length) return null;
  let c = 0;
  while (c < cenas.length - 1 && segGlobal >= ini[c + 1]) c++;
  const seg = Math.max(0, segGlobal - ini[c]);
  const falas = cenas[c].falas || [];
  let f = 0;
  for (let i = 0; i < falas.length; i++) if (seg >= (falas[i].t0 ?? 0) - 0.02) f = i;
  const fa = falas[f];
  const dentro = !!fa && seg >= (fa.t0 ?? 0) && seg < (fa.t1 ?? Infinity);
  return { cena: c, fala: f, seg, dentro };
}

// segundo global de uma posição
export function segundoDe(preparada, cena, fala = 0, fps = 30, ini = inicios(preparada, fps)) {
  const c = preparada?.cenas?.[cena];
  if (!c) return 0;
  return ini[cena] + (c.falas?.[fala]?.t0 ?? 0);
}

// a fala da aula original (texto, parada) para a posição
export function falaDaAula(preparada, cena, fala) {
  return preparada?.aula?.cenas?.[cena]?.falas?.[fala] || null;
}

// inícios lidos da linha do tempo do próprio Palco (ref.linhaDoTempo(), extra do PALCO), se houver
export function iniciosDoPalco(tl, fps = 30) {
  if (!tl || !Array.isArray(tl.cenas) || !tl.cenas.length) return null;
  const out = tl.cenas.map((c) => (Number(c.inicio) || 0) / fps);
  const u = tl.cenas[tl.cenas.length - 1];
  out.push(((Number(u.inicio) || 0) + (Number(u.dur) || 0)) / fps);
  return out;
}

// detector de passagem: chama onInicio/onFim quando a posição cruza o início/fim de uma fala
export function criarDetector(preparada, fps, { onInicio, onFim, onCena, ini: iniDado }) {
  const ini = iniDado || inicios(preparada, fps);
  let ult = null; // {cena, fala, fimAvisado}
  return {
    inicios: ini,
    reset() { ult = null; },
    passo(segGlobal) {
      const p = localizar(preparada, segGlobal, fps, ini);
      if (!p) return null;
      const mudouCena = !ult || ult.cena !== p.cena;
      if (mudouCena && onCena) onCena(p.cena, p.seg);
      if (!ult || ult.cena !== p.cena || ult.fala !== p.fala) {
        // fim da fala anterior se pulou sem avisar (fala seguida de fala)
        if (ult && !ult.fimAvisado && onFim) onFim(ult.cena, ult.fala);
        ult = { cena: p.cena, fala: p.fala, fimAvisado: false };
        if (onInicio) onInicio(p.cena, p.fala);
      }
      const fa = preparada.cenas[p.cena].falas?.[p.fala];
      // 50 ms antes do fim conta como fim (o relógio anda em quadros de 33 ms)
      if (fa && !ult.fimAvisado && p.seg >= (fa.t1 ?? Infinity) - 0.05) { ult.fimAvisado = true; if (onFim) onFim(p.cena, p.fala); }
      return p;
    },
  };
}
