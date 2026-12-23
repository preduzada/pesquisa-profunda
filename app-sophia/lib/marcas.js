// Marcas didáticas sobre o palco: o que o modelo pode pedir, e os limites que o app impõe.
// Puro (sem Node, sem DOM): o main valida (funcoes.js, live.js, conversa.js) e a tela aplica de novo (ui-src/aula/maquina.js).
// Regras: sophia/cerebro/didatica.md, seção 3.
'use strict';
const { alvosDaCena } = require('./aula-formato');

const TIPOS = ['apontar', 'isolar', 'circular', 'sublinhar', 'marca_texto', 'seta', 'escrever', 'numerar', 'zoom'];
const APELIDOS = { marca: 'marca_texto', 'marca-texto': 'marca_texto', grifar: 'marca_texto', setas: 'seta' };
// tipo de dúvida -> marcas que servem, da preferida para a menos (opinião, emoção, fora do tema e sim/não não têm marca)
const DUVIDAS = {
  onde: ['apontar', 'isolar', 'circular'],
  o_que_e: ['isolar', 'circular', 'escrever'],
  ligacao: ['seta', 'isolar'],
  diferenca: ['isolar', 'circular'],
  ordem: ['numerar', 'seta'],
  por_que: ['seta', 'circular', 'isolar', 'escrever'],
  termo: ['sublinhar', 'marca_texto', 'isolar', 'escrever'],
  detalhe: ['zoom', 'circular', 'isolar'],
  erro: ['circular', 'isolar', 'escrever'],
  perdido: ['isolar'],
};
const LIMITES = Object.freeze({ marcas: 2, numeradas: 3, textos: 1, voltas: 1, palavrasTexto: 4, letrasTexto: 32, palavrasMotivo: 12, seguidas: 3 });
const DUVIDAS_SEMPRE = new Set(['onde', 'ordem', 'ligacao']); // marcam mesmo depois de 3 respostas seguidas com marca

const limpo = (v, max) => (typeof v === 'string' ? v.replace(/[<>{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const norma = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// id exato; senão, o rótulo igual ao de um único elemento
function acharAlvo(cena, alvo) {
  const quer = limpo(alvo, 80);
  if (!quer) return null;
  const todos = alvosDaCena(cena);
  const exato = todos.find((a) => a.id === quer);
  if (exato) return exato.id;
  const porNome = todos.filter((a) => norma(a.rotulo) && norma(a.rotulo) === norma(quer));
  return porNome.length === 1 ? porNome[0].id : null;
}

// a marca pedida serve para essa dúvida? Se não, troca pela preferida que dá para fazer com os dados que vieram
function tipoPara(duvida, tipo, { para, texto }) {
  const servem = DUVIDAS[duvida];
  if (servem.includes(tipo)) return tipo;
  return servem.find((t) => (t !== 'seta' || para) && (t !== 'escrever' || texto)) || servem[0];
}

// bruta: {tipo, alvo, duvida, motivo, para?, texto?, gatilho?, cena?, escala?}. naTela = cena mostrada agora.
// Devolve {ok, erro, avisos, marca}. Nunca aceita coordenada: o alvo é sempre um id da aula.
function validarMarca(bruta, aula, naTela) {
  const a = bruta && typeof bruta === 'object' ? bruta : {};
  const nao = (erro) => ({ ok: false, erro, avisos: [], marca: null });
  const pedido = limpo(a.tipo, 20).toLowerCase();
  const tipo0 = APELIDOS[pedido] || pedido;
  if (!TIPOS.includes(tipo0)) return nao(`tipo de marca desconhecido: ${pedido || '(vazio)'}`);
  const motivo = limpo(a.motivo, 160).split(' ').filter(Boolean).slice(0, LIMITES.palavrasMotivo).join(' ');
  if (!motivo) return nao('sem motivo: marca descartada');
  const duvida = limpo(a.duvida, 20).toLowerCase();
  if (!DUVIDAS[duvida]) return nao('sem tipo de dúvida que peça marca: responda só com voz');

  const cena = Number.isInteger(a.cena) ? a.cena : naTela;
  const c = aula?.cenas?.[cena];
  if (!c) return nao(`cena ${cena} não existe`);
  const alvo = acharAlvo(c, a.alvo);
  if (!alvo) {
    const outra = aula.cenas.findIndex((x, i) => i !== cena && acharAlvo(x, a.alvo));
    return nao(outra >= 0 ? `"${limpo(a.alvo, 60)}" está na cena ${outra}; chame voltar_cena antes` : `"${limpo(a.alvo, 60)}" não é um elemento da cena ${cena}`);
  }
  if (cena !== naTela) return nao(`a cena ${cena} não está na tela; chame voltar_cena antes`);
  const para = a.para ? acharAlvo(c, a.para) : null;
  if (a.para && (!para || para === alvo)) return nao(`"${limpo(a.para, 60)}" não serve como segundo elemento`);

  const avisos = [];
  let texto = limpo(a.texto, 80);
  if (texto && (texto.split(' ').length > LIMITES.palavrasTexto || texto.length > LIMITES.letrasTexto)) { avisos.push('texto com mais de 4 palavras: ficou de fora'); texto = ''; }
  const tipo = tipoPara(duvida, tipo0, { para, texto });
  if (tipo !== tipo0) avisos.push(`${tipo0} não combina com a dúvida "${duvida}": virou ${tipo}`);
  if (tipo === 'seta' && !para) return nao('seta precisa de "para" (de um elemento até outro)');
  if (tipo === 'escrever' && !texto) return nao('escrever precisa de texto de até 4 palavras');

  const marca = { tipo, cena, alvo, duvida, motivo };
  if (para && (tipo === 'seta' || tipo === 'isolar')) marca.para = para;
  if (texto) marca.texto = texto;
  const gatilho = limpo(a.gatilho, 40);
  if (gatilho) marca.gatilho = gatilho;
  if (tipo === 'zoom') marca.escala = Math.max(1.5, Math.min(2, Number(a.escala) || 1.75));
  return { ok: true, erro: null, avisos, marca };
}

// ---------- limites por resposta ----------
// feitas = marcas desta resposta; anteriores = as que já apareceram nesta dúvida e não resolveram
function novoSaldo(seguidas = 0) {
  return { feitas: [], grupos: 0, grupo: null, numeradas: 0, textos: 0, voltas: 0, anteriores: [], cenasUsadas: [], cenasAgora: [], seguidas, aberta: false };
}
// o aluno falou de novo: zera o gasto e guarda o que já foi tentado
function novaResposta(s) {
  return { ...novoSaldo(s.aberta ? (s.feitas.length ? s.seguidas + 1 : 0) : s.seguidas), aberta: true,
    anteriores: [...s.anteriores, ...s.feitas].slice(-20), cenasUsadas: [...new Set([...s.cenasUsadas, ...s.cenasAgora])] };
}
// dúvida nova (ou aula retomada): o que foi tentado antes deixa de contar
const novaDuvida = (s) => ({ ...s, anteriores: [], cenasUsadas: [] });
const fecharDuvida = (s) => ({ ...novaDuvida(novaResposta(s)), aberta: false });

const chave = (m) => [m.tipo, m.cena, m.alvo, m.para || ''].join('|');
const abre = (t) => t === 'isolar' || t === 'zoom';

// Desconta uma marca. Devolve {ok, erro, saldo, marca} (a marca sai com grupo e, se numerada, o número).
function cobrar(s, marca) {
  const nao = (erro) => ({ ok: false, erro, saldo: s, marca: null });
  const k = chave(marca);
  if (s.feitas.includes(k)) return nao('essa marca já está na tela');
  if (s.anteriores.includes(k) && marca.duvida !== 'onde') return nao('essa marca já não resolveu: mude o jeito de explicar');
  if (s.seguidas >= LIMITES.seguidas && !DUVIDAS_SEMPRE.has(marca.duvida)) return nao('três respostas seguidas com marca: esta vai só com voz');
  const g = s.grupo;
  // isolar (ou zoom) + uma marca no mesmo alvo conta como uma só
  const junto = !!g && !g.cheio && g.cena === marca.cena && (marca.alvo === g.alvo || marca.alvo === g.para) && (abre(g.tipo) !== abre(marca.tipo));
  const soNumeros = marca.tipo === 'numerar' && s.numeradas === s.grupos;
  if (!junto && s.grupos >= (soNumeros ? LIMITES.numeradas : LIMITES.marcas)) return nao('limite de marcas desta resposta');
  const m = { ...marca };
  let textos = s.textos;
  if (m.texto) {
    if (textos >= LIMITES.textos) { if (m.tipo === 'escrever') return nao('só um texto escrito por resposta'); delete m.texto; } else textos++;
  }
  const grupos = junto ? s.grupos : s.grupos + 1;
  m.grupo = grupos;
  const numeradas = s.numeradas + (m.tipo === 'numerar' ? 1 : 0);
  if (m.tipo === 'numerar') m.numero = numeradas;
  return { ok: true, erro: null, marca: m, saldo: { ...s, feitas: [...s.feitas, k], grupos, numeradas, textos,
    grupo: junto ? { ...g, cheio: true } : { cena: m.cena, alvo: m.alvo, para: m.para, tipo: m.tipo, cheio: false } } };
}

// Voltar a uma cena: 1 por resposta, e nunca à que já foi usada nesta dúvida
function cobrarVolta(s, cena) {
  const nao = (erro) => ({ ok: false, erro, saldo: s });
  if (s.voltas >= LIMITES.voltas) return nao('já voltou uma vez nesta resposta');
  if (s.cenasUsadas.includes(cena)) return nao('essa cena já foi usada nesta dúvida: mude o exemplo');
  return { ok: true, erro: null, saldo: { ...s, voltas: s.voltas + 1, cenasAgora: [...s.cenasAgora, cena] } };
}

module.exports = { TIPOS, DUVIDAS, LIMITES, validarMarca, novoSaldo, novaResposta, novaDuvida, fecharDuvida, cobrar, cobrarVolta };
