// Estado da S✰phia em ~/.claude/sophia/sophia-estado.json: variante (roupa) atual, últimas 3 e próxima troca.
// Regras de sophia/guarda-roupa.json: troca ao abrir e a cada 45–90 min, sem repetir as últimas 3.
// Quem decide QUANDO trocar é a tela (só em OCIOSO); o main só guarda e sugere.
'use strict';
const path = require('path');

function criarSophia(ctx) {
  const ARQ = path.join(ctx.VOZ, 'sophia-estado.json');
  const guarda = () => ctx.lerJson(path.join(ctx.dirApp, 'sophia', 'guarda-roupa.json'), { variantes: [], regra_de_troca: {} });
  const desdeAbertura = { trocou: false };
  const faixa = () => { const f = guarda().regra_de_troca?.periodica_minutos; return Array.isArray(f) && f.length === 2 ? f : [45, 90]; };
  const proximaTroca = (agora = Date.now()) => { const [a, b] = faixa(); return new Date(agora + (a + Math.random() * (b - a)) * 60000).toISOString(); };

  function sortear(e, ids) {
    const evitar = new Set([e.variante, ...(e.ultimas || [])].filter(Boolean));
    let opcoes = ids.filter((id) => !evitar.has(id));
    if (!opcoes.length) opcoes = ids.filter((id) => id !== e.variante);
    if (!opcoes.length) opcoes = ids;
    return opcoes[Math.floor(Math.random() * opcoes.length)] || null;
  }

  // proxima_troca chega como número (ms, a tela usa Date.now()+...) ou ISO; guarda sempre ISO
  const paraIso = (v) => {
    const t = typeof v === 'number' ? v : typeof v === 'string' ? (/^\d+$/.test(v.trim()) ? Number(v) : Date.parse(v)) : NaN;
    return Number.isFinite(t) && t > 0 ? new Date(t).toISOString() : null;
  };
  // preferências da tela: só {sons, crt} booleanos
  const PREFS = ['sons', 'crt'];
  const lerPrefs = (p) => { const o = {}; if (p && typeof p === 'object') for (const k of PREFS) if (typeof p[k] === 'boolean') o[k] = p[k]; return o; };

  function estado() {
    const ids = (guarda().variantes || []).map((v) => v.id);
    const e = ctx.lerJson(ARQ, {});
    const iso = paraIso(e.proxima_troca);
    const venceu = !iso || Date.parse(iso) <= Date.now();
    return {
      variante: ids.includes(e.variante) ? e.variante : null,
      ultimas: (e.ultimas || []).filter((x) => ids.includes(x)).slice(0, 3),
      proxima_troca: iso,
      atualizado: e.atualizado || null,
      preferencias: lerPrefs(e.preferencias),
      variantes: ids,
      // sugestão para a tela: trocar ao abrir (uma vez por execução) ou quando passou da hora
      trocar_agora: !desdeAbertura.trocou || venceu || !ids.includes(e.variante),
      sugestao: sortear(e, ids),
    };
  }

  // patch: {variante?, ultimas?, proxima_troca?, preferencias?}
  // trocar a variante empurra a anterior para "últimas" e agenda a próxima troca; se a tela mandar 'ultimas' e
  // 'proxima_troca' (número em ms ou ISO), valem as dela.
  function gravar(patch = {}) {
    const ids = (guarda().variantes || []).map((v) => v.id);
    const e = ctx.lerJson(ARQ, {});
    const novo = { ...e };
    if (patch.variante != null) {
      if (!ids.includes(patch.variante)) return { ok: false, erro: `variante desconhecida: ${patch.variante}` };
      if (patch.variante !== e.variante) {
        novo.ultimas = [e.variante, ...(e.ultimas || [])].filter((x) => x && x !== patch.variante).slice(0, 3);
        novo.variante = patch.variante;
      }
      novo.proxima_troca = proximaTroca();
      desdeAbertura.trocou = true;
    }
    if (patch.ultimas != null) {
      if (!Array.isArray(patch.ultimas)) return { ok: false, erro: 'ultimas precisa ser lista' };
      novo.ultimas = [...new Set(patch.ultimas.filter((x) => typeof x === 'string' && ids.includes(x)))].slice(-3);
    }
    if (patch.proxima_troca != null) {
      const iso = paraIso(patch.proxima_troca);
      if (!iso) return { ok: false, erro: 'proxima_troca inválida' };
      novo.proxima_troca = iso;
    }
    if (patch.preferencias != null) {
      if (typeof patch.preferencias !== 'object' || Array.isArray(patch.preferencias)) return { ok: false, erro: 'preferencias inválidas' };
      novo.preferencias = { ...lerPrefs(e.preferencias), ...lerPrefs(patch.preferencias) };
    }
    novo.atualizado = new Date().toISOString();
    ctx.gravarAtomico(ARQ, JSON.stringify(novo, null, 2));
    return { ok: true, ...estado() };
  }

  return { estado, gravar };
}

module.exports = { criarSophia };
