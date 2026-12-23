// Dúvidas deixadas na aula vão para estado/duvidas-pendentes.json ([{t, aulaId, texto}]).
// `sophia.py duvidas` (skill aula) mostra ao Claude e esvazia a fila.
'use strict';
const path = require('path');

// A dúvida vai parar no prompt do Claude Code (pelo sophia.py): só texto corrido, sem cara de comando.
// Tira caracteres de controle, crases, sinais de tag e de bloco, e linhas que começam como comando de shell ou de chat.
function limparDuvida(texto) {
  return String(texto || '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[`<>{}\[\]|$\\]/g, ' ')
    .replace(/(^|\s)[\/!#]+(?=\w)/g, '$1')
    .replace(/\s+/g, ' ').trim().slice(0, 400);
}

function criarDuvidas(ctx) {
  const ARQ = path.join(ctx.EST, 'duvidas-pendentes.json');
  function deixar(texto, aulaId) {
    const t = limparDuvida(texto);
    if (!t) return { ok: false, erro: 'dúvida vazia' };
    const lista = ctx.lerJson(ARQ, []);
    const fila = Array.isArray(lista) ? lista : [];
    fila.push({ t: new Date().toISOString(), aulaId: aulaId ? String(aulaId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) : null, texto: t });
    ctx.gravarAtomico(ARQ, JSON.stringify(fila.slice(-20), null, 2));
    ctx.log({ ev: 'duvida_para_claude', aulaId: aulaId || null, chars: t.length });
    return { ok: true, pendentes: Math.min(fila.length, 20) };
  }
  const pendentes = () => { const l = ctx.lerJson(ARQ, []); return Array.isArray(l) ? l : []; };
  return { deixar, pendentes, ARQ };
}

module.exports = { criarDuvidas, limparDuvida };
