// As funções do Live e a validação local antes de avisar a tela. A rota de texto (conversa.js) passa pela mesma validação.
// Índices de cena e fala começam em 0. "frase" (nome do modelo) = "fala" (nome da tela): a saída leva os dois.
'use strict';
const { TIPOS, DUVIDAS, validarMarca } = require('./marcas');
const { alvosDaCena } = require('./aula-formato');

const DECLARACOES = [
  { name: 'retomar_aula', behavior: 'NON_BLOCKING',
    description: 'Chame SOMENTE depois que o aluno confirmou claramente que a dúvida foi sanada. Escolhe onde a aula recomeça.',
    parameters: { type: 'object', properties: {
      cena: { type: 'integer', description: 'índice da cena' },
      frase: { type: 'integer', description: 'índice da frase dentro da cena' },
      modo: { type: 'string', enum: ['mesmo_ponto', 'voltar_trecho', 'pular_adiante'] },
      aviso_falado: { type: 'string', description: 'uma frase curta já dita ao aluno explicando para onde vai' } },
    required: ['cena', 'frase', 'modo'] } },
  { name: 'voltar_cena', behavior: 'NON_BLOCKING',
    description: 'Abre parada uma cena JÁ VISTA da aula, só quando a resposta depende de um elemento de lá. Avise antes, em uma frase. Máximo 1 por resposta. A aula continua guardada no mesmo ponto.',
    parameters: { type: 'object', properties: {
      cena: { type: 'integer', description: 'índice da cena' },
      motivo: { type: 'string', description: 'por que falar não basta, até 12 palavras' } },
    required: ['cena', 'motivo'] } },
  { name: 'destacar', behavior: 'NON_BLOCKING',
    description: 'Desenha UMA marca à mão sobre um elemento da cena que está na tela. Só quando a dúvida tem um lugar na tela e a voz não bastaria. Use a marca mais leve que resolve.',
    parameters: { type: 'object', properties: {
      tipo: { type: 'string', enum: TIPOS },
      alvo: { type: 'string', description: 'id do elemento, da lista ELEMENTOS DA TELA' },
      duvida: { type: 'string', enum: Object.keys(DUVIDAS), description: 'o que travou' },
      motivo: { type: 'string', description: 'por que falar não basta, até 12 palavras' },
      para: { type: 'string', description: 'segundo elemento: ponta da seta, ou o outro lado ao isolar dois' },
      texto: { type: 'string', description: 'etiqueta escrita ao lado, até 4 palavras' },
      gatilho: { type: 'string', description: 'palavra da sua fala em que a marca deve aparecer' } },
    required: ['tipo', 'alvo', 'duvida', 'motivo'] } },
  { name: 'limpar_marcas', behavior: 'NON_BLOCKING', description: 'Apaga as marcas da tela. Use quando ele pedir ou quando o desenho não ajudou.',
    parameters: { type: 'object', properties: {} } },
  { name: 'marcar_duvida', behavior: 'NON_BLOCKING',
    description: 'Registra a dúvida do aluno e se foi sanada; use também para dúvida sobre assunto futuro (anotar para depois).',
    parameters: { type: 'object', properties: {
      resumo: { type: 'string' }, conceito: { type: 'string' }, sanada: { type: 'boolean' }, adiada: { type: 'boolean' } },
    required: ['resumo', 'sanada'] } },
  { name: 'encerrar_conversa', behavior: 'NON_BLOCKING',
    description: 'O aluno quer parar a aula. Não apaga nada; o app pergunta se guarda ou apaga.',
    parameters: { type: 'object', properties: { motivo: { type: 'string' } } } },
];
const NOMES = new Set(DECLARACOES.map((d) => d.name));
const MODOS = new Set(['mesmo_ponto', 'voltar_trecho', 'pular_adiante']);

const inteiro = (v) => (typeof v === 'number' ? Math.trunc(v) : typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? parseInt(v, 10) : NaN);
const existe = (aula, c, f) => Number.isInteger(c) && c >= 0 && c < aula.cenas.length && Number.isInteger(f) && f >= 0 && f < Math.max(1, aula.cenas[c].falas.length);
const comparar = (a, b) => (a.cena - b.cena) || (a.fala - b.fala);
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// pos: {cena, fala} atual da aula. Devolve {ok, erro, args, resposta}.
function validar(nome, argsBrutos, aula, pos) {
  const a = argsBrutos && typeof argsBrutos === 'object' ? argsBrutos : {};
  const atual = { cena: Math.max(0, Math.min(aula.cenas.length - 1, pos?.cena | 0)), fala: Math.max(0, pos?.fala | 0) };
  if (!existe(aula, atual.cena, atual.fala)) atual.fala = 0;
  const reserva = { cena: atual.cena, frase: atual.fala, fala: atual.fala, modo: 'mesmo_ponto' };
  if (nome === 'mostrar_cena') nome = 'voltar_cena'; // nome antigo
  if (!NOMES.has(nome)) return { ok: false, erro: `função desconhecida: ${nome}`, args: {}, resposta: { erro: 'função desconhecida' } };

  if (nome === 'limpar_marcas') return { ok: true, args: {}, resposta: { ok: true } };
  if (nome === 'destacar') {
    // pos.naTela: cena mostrada agora, se ela voltou a uma anterior
    const v = validarMarca(a, aula, Number.isInteger(pos?.naTela) ? pos.naTela : atual.cena);
    return v.ok ? { ok: true, args: v.marca, avisos: v.avisos, resposta: { ok: true, ...(v.avisos.length ? { avisos: v.avisos } : {}) } }
      : { ok: false, erro: v.erro, args: {}, resposta: { erro: v.erro, faca: 'siga só com a voz' } };
  }
  if (nome === 'voltar_cena') {
    const cena = inteiro(a.cena), motivo = texto(a.motivo, 160).split(/\s+/).filter(Boolean).slice(0, 12).join(' ');
    const erro = !existe(aula, cena, 0) ? `cena ${a.cena} não existe (a aula tem ${aula.cenas.length} cenas, índices a partir de 0)`
      : cena > atual.cena ? `a cena ${cena} ainda não foi mostrada` : !motivo ? 'sem motivo: fique na cena atual' : null;
    if (erro) return { ok: false, erro, args: {}, resposta: { erro } };
    return { ok: true, args: { cena, motivo }, resposta: { ok: true, elementos: alvosDaCena(aula.cenas[cena]).slice(0, 20) } };
  }
  if (nome === 'retomar_aula') {
    const cena = inteiro(a.cena), frase = inteiro(a.frase ?? a.fala);
    if (!existe(aula, cena, frase)) {
      const erro = `cena ${a.cena} / frase ${a.frase} não existe (a aula tem ${aula.cenas.length} cenas, índices a partir de 0)`;
      // a tela recebe ok:true com o destino corrigido: o modelo ouviu "usado: início da fala atual" e a aula volta mesmo
      return { ok: true, corrigida: erro, erro: null, args: { ...reserva, corrigida: erro, aviso_falado: texto(a.aviso_falado, 200) }, resposta: { ok: true, corrigida: erro, usado: 'início da fala atual' } };
    }
    const modo = MODOS.has(a.modo) ? a.modo : null;
    const alvo = { cena, fala: frase }, cmp = comparar(alvo, atual);
    let erro = null;
    if (!modo) erro = `modo inválido: ${a.modo}`;
    else if (modo === 'mesmo_ponto' && cmp !== 0) erro = 'mesmo_ponto precisa da posição atual';
    else if (modo === 'voltar_trecho' && cmp >= 0) erro = 'voltar_trecho precisa de um ponto antes do atual';
    else if (modo === 'pular_adiante' && cmp <= 0) erro = 'pular_adiante precisa de um ponto depois do atual';
    else if (modo === 'pular_adiante') {
      // não pula pergunta de checagem da própria aula
      for (let c = atual.cena; c < cena; c++) if (aula.cenas[c].tipo === 'pergunta' && c !== atual.cena) { erro = `pular_adiante passaria pela pergunta da cena ${c}`; break; }
    }
    if (erro) return { ok: true, corrigida: erro, erro: null, args: { ...reserva, corrigida: erro, aviso_falado: texto(a.aviso_falado, 200) }, resposta: { ok: true, corrigida: erro, usado: 'início da fala atual' } };
    return { ok: true, args: { cena, frase, fala: frase, modo, aviso_falado: texto(a.aviso_falado, 200) }, resposta: { ok: true } };
  }
  if (nome === 'marcar_duvida') {
    const resumo = texto(a.resumo, 400);
    if (!resumo || typeof a.sanada !== 'boolean') return { ok: false, erro: 'marcar_duvida precisa de resumo e sanada', args: {}, resposta: { erro: 'faltou resumo ou sanada' } };
    return { ok: true, args: { resumo, conceito: texto(a.conceito, 80), sanada: a.sanada, adiada: a.adiada === true }, resposta: { ok: true } };
  }
  return { ok: true, args: { motivo: texto(a.motivo, 200) }, resposta: { ok: true } }; // encerrar_conversa
}

module.exports = { DECLARACOES, validar };
