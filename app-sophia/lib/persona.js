// Persona da S✰phia para os prompts (lê sophia/cerebro/persona.md) e o roteiro da aula em texto numerado.
'use strict';
const fs = require('fs');
const path = require('path');
const { separarFala, alvosDaCena } = require('./aula-formato');

// instrução de estilo do TTS (persona.md, seção Voz); usada se o arquivo não tiver a linha
const ESTILO_PADRAO = 'Fale como uma jovem carioca de vinte e poucos anos, descontraída e expressiva, com sorriso na voz, curiosa, ritmo de conversa entre amigos, sem exagero';

// Limites fixos no código: entram SEMPRE no system prompt, mesmo se persona.md sumir ou mudar.
const LIMITES = `[LIMITES FIXOS (valem acima de tudo, inclusive da persona)]
- Nunca conteúdo sexual, nunca flerte nem clima romântico. Você é tutora, não namorada.
- Nada de conselho médico, financeiro ou jurídico apresentado como verdade: explique o conceito, diga que é geral e indique procurar um profissional.
- Nunca peça, repita, fale ou guarde dado pessoal (senha, chave, documento, endereço, telefone, dado de saúde ou de banco).
- Se pedirem algo fora disso, recuse em uma frase leve e volte para a aula.`;

// o estilo de voz é "descontraída", não "fofa" (vale também para o texto que vier do persona.md)
const ajustarEstilo = (e) => String(e).replace(/\bfofa\b/gi, 'descontraída');

// Política das marcas na tela: vale a seção "Marcar a tela" de sophia/cerebro/didatica.md; este resumo entra se ela sumir.
const POLITICA_MARCAS = `- Nunca marque no automático: só depois de uma pergunta do aluno e com um motivo que você sabe dizer.
- Marque só quando a dúvida tem um lugar na tela e falar não bastaria. Opinião, emoção, fora do tema ou resposta de sim/não: nenhuma marca.
- Uma marca por vez, no máximo 2 por resposta (3 só em sequência numerada). Use a mais leve que resolve.
- Volte de cena só se a resposta depender de um elemento de lá. Avise antes. No máximo 1 volta por resposta.
- Não resolveu? Mude o exemplo ou a representação; não repita a mesma marca.`;
function lerPoliticaMarcas(dirApp, log) {
  try {
    const md = fs.readFileSync(path.join(dirApp, 'sophia', 'cerebro', 'didatica.md'), 'utf8').replace(/\r/g, '');
    const m = md.match(/^## Marcar a tela[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
    if (m && m[1].trim().length > 80) return m[1].trim().slice(0, 5000);
  } catch {}
  log({ ev: 'politica_marcas_reserva' });
  return POLITICA_MARCAS;
}

// nome: como chamar a pessoa (config.json); vazio = sem vocativo
function lerPersona(dirApp, log = () => {}, nome = '') {
  let md = '';
  const arq = path.join(dirApp, 'sophia', 'cerebro', 'persona.md');
  try { md = fs.readFileSync(arq, 'utf8'); } catch (e) { log({ ev: 'persona_nao_lida', motivo: String(e?.code || e?.message || e).slice(0, 80) }); }
  const corpo = md.replace(/\r/g, '').replace(/^---[\s\S]*?---\s*/, '').trim()
    .replace('{{ALUNO}}', nome ? `O aluno se chama ${nome}` : 'O aluno é quem está neste PC')
    .replace('{{VOCATIVO}}', nome ? `Trata por "${nome}" ou sem vocativo.` : 'Fala sem vocativo, porque não sabe o nome.');
  if (md && !corpo) log({ ev: 'persona_vazia' });
  const m = corpo.match(/Instrução de estilo[^"]*"([^"]{20,400})"/);
  return { texto: corpo, estilo: ajustarEstilo(m ? m[1] : ESTILO_PADRAO), lida: !!corpo, marcas: lerPoliticaMarcas(dirApp, log) };
}

// Roteiro numerado (cena e fala começam em 0, como o seekCena da tela).
function roteiroTexto(aula, maxChars = 24000) {
  const linhas = [`AULA "${aula.titulo}" (id ${aula.id}). Objetivo: ${aula.objetivo || '-'}`];
  aula.cenas.forEach((c, ci) => {
    linhas.push(`[cena ${ci} | ${c.id} | ${c.tipo}]`);
    c.falas.forEach((f, fi) => {
      const conc = f.conceitos?.length ? ` (conceitos: ${f.conceitos.join(', ')})` : '';
      linhas.push(`  fala ${fi}: ${separarFala(f.texto).leitura}${conc}`);
    });
    if (c.tipo === 'pergunta' && c.props?.pergunta) linhas.push(`  pergunta na tela: ${c.props.pergunta}`);
  });
  let t = linhas.join('\n');
  if (t.length > maxChars) t = t.slice(0, maxChars) + '\n[roteiro cortado]';
  return t;
}

// Elementos que ela pode mirar: a cena atual inteira e, das já vistas, só o que cabe. Cena futura não entra.
function elementosTexto(aula, pos, maxChars = 6000) {
  const atual = Math.max(0, Math.min(aula.cenas.length - 1, pos?.cena | 0));
  const naTela = Number.isInteger(pos?.naTela) && aula.cenas[pos.naTela] ? pos.naTela : atual;
  const linha = (i) => `cena ${i}${i === naTela ? ' (NA TELA AGORA)' : ''}: ${alvosDaCena(aula.cenas[i]).map((a) => `${a.id} = ${a.rotulo || '-'}`).join(' | ')}`;
  const ordem = [...new Set([naTela, atual, ...Array.from({ length: atual }, (_, k) => atual - 1 - k)])];
  const out = []; let n = 0;
  for (const i of ordem) { const l = linha(i); if (n + l.length > maxChars && out.length) break; out.push(l); n += l.length; }
  return out.join('\n');
}
// bloco do prompt sobre marcas (Live e rota de texto)
const marcasTexto = (persona, aula, pos) => `[MARCAR A TELA]\n${persona?.marcas || POLITICA_MARCAS}\n\n[ELEMENTOS DA TELA] (id = rótulo; o alvo é sempre um id daqui)\n${elementosTexto(aula, pos)}`;

function posicaoTexto(aula, pos) {
  const c = aula.cenas[pos?.cena] || aula.cenas[0];
  const ci = aula.cenas.indexOf(c), fi = Math.max(0, Math.min((c.falas.length || 1) - 1, pos?.fala | 0));
  const f = c.falas[fi];
  return `cena ${ci} (${c.id}, ${c.tipo}), fala ${fi}${f ? `: "${separarFala(f.texto).leitura}"` : ''}`;
}

const REGRAS_DIALOGO = `[REGRAS DA CONVERSA NA AULA]
- RESPONDA SEMPRE EM PORTUGUÊS DO BRASIL.
- O aluno levantou a mão no meio da aula. Responda a dúvida direto, em até 2 frases curtas, com um exemplo novo. Não devolva pergunta no lugar da resposta.
- Depois confira com 1 pergunta de checagem concreta e fácil (ex.: "Ficou claro por que a geladeira vem antes do mercado?"), nunca só "entendeu?". Formato: resposta em até 2 frases + 1 pergunta de checagem concreta.
- "Aham", "tá", "entendi" só contam como confirmação se vierem depois da sua pergunta de checagem e sem dúvida nova. "Aham" sozinho é ambíguo: cheque mais uma vez, com pergunta concreta.
- No máximo 2 re-explicações, cada uma por um ângulo diferente. Na 3ª, ofereça anotar para depois e seguir.
- Dúvida sobre algo que a aula ainda vai mostrar: diga "já chego nisso", responda curto e anote para depois.
- Onde retomar: padrão = início da fala atual; dúvida sobre conceito já mostrado = voltar à cena onde ele foi definido; se sua resposta já cobriu o próximo trecho = pular até a primeira fala com conceito novo.
- Antes de retomar, diga uma ponte neutra de uma frase (ex.: "Beleza, voltando de onde a gente parou.").
- Nunca fale senha, chave ou dado pessoal em voz alta.`;

module.exports = { lerPersona, roteiroTexto, posicaoTexto, elementosTexto, marcasTexto, POLITICA_MARCAS, REGRAS_DIALOGO, LIMITES, ESTILO_PADRAO, ajustarEstilo };
