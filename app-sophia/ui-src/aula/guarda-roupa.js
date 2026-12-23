// Regra do guarda-roupa (sophia/guarda-roupa.json): troca ao abrir e a cada 45–90 min,
// nunca fora de OCIOSO, sem repetir as últimas 3.

export const JANELA_MIN = [45, 90];

// lê o estado salvo sem confiar no formato
export function lerEstadoRoupa(e) {
  const o = e && typeof e === 'object' ? e : {};
  const variante = typeof o.variante === 'string' ? o.variante : typeof o.variante_atual === 'string' ? o.variante_atual : null;
  const ultimas = Array.isArray(o.ultimas) ? o.ultimas.filter((x) => typeof x === 'string') : [];
  const proxima = lerData(o.proxima_troca ?? o.proxima);
  return { variante, ultimas, proxima };
}

// data como ISO (formato gravado) ou ms (estado antigo); inválida = 0 (troca já)
export function lerData(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : 0;
  if (typeof v === 'string' && v.trim()) { const n = /^\d+$/.test(v.trim()) ? Number(v) : Date.parse(v); return Number.isFinite(n) && n > 0 ? n : 0; }
  return 0;
}

export function escolherVariante(ids, ultimas = [], rng = Math.random) {
  const todas = [...new Set(ids)];
  if (!todas.length) return null;
  const recentes = ultimas.slice(-3);
  let opcoes = todas.filter((id) => !recentes.includes(id));
  // poucas roupas: pelo menos não repete a última
  if (!opcoes.length) opcoes = todas.filter((id) => id !== ultimas[ultimas.length - 1]);
  if (!opcoes.length) opcoes = todas;
  return opcoes[Math.floor(rng() * opcoes.length) % opcoes.length];
}

export function proximaTroca(agora, rng = Math.random) {
  const [a, b] = JANELA_MIN;
  return agora + Math.round((a + rng() * (b - a)) * 60_000);
}

// decide se troca agora; devolve o patch a gravar ou null
export function decidirTroca({ ids, salvo, agora, abrindo, ocioso, rng = Math.random }) {
  if (!ocioso) return null;
  const st = lerEstadoRoupa(salvo);
  if (!abrindo && st.proxima && agora < st.proxima) return null;
  const nova = escolherVariante(ids, st.variante ? [...st.ultimas.filter((x) => x !== st.variante), st.variante] : st.ultimas, rng);
  if (!nova) return null;
  const ultimas = [...st.ultimas.filter((x) => x !== nova), nova].slice(-3);
  return { variante: nova, ultimas, proxima_troca: new Date(proximaTroca(agora, rng)).toISOString() };
}
