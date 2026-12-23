// Formato "sophia-aula/1": validação estrutural e separação de cada fala em
// texto para o TTS (tags <...> do Gemini, no máx. 2), palavras (para os tempos) e tags {..} do avatar/palco.
'use strict';

const FORMATO = 'sophia-aula/1';
const TIPOS_CENA = new Set(['titulo', 'diagrama', 'versus', 'linha_tempo', 'numero', 'codigo', 'zoom', 'metafora', 'lista', 'mapa_mental', 'passos', 'palavra', 'pergunta', 'recap']);
const POSES = new Set(['explicando', 'apontando', 'mao']);
const TAGS_AVATAR = new Set(['feliz', 'surpresa', 'pensando', 'timida', 'preocupada', 'brava_fofa', 'sacada', 'neutra',
  'animada', 'rindo', 'triste', 'chorosa', 'desconfiada', 'brincalhona', 'convencida', 'encantada', 'confusa', 'emburrada', 'nervosa', 'envergonhada', 'aponta', 'mao', 'explica',
  'olha:aluno', 'olha:palco', 'estrelinhas', 'gota', 'glitch',
  'sai', 'volta', 'comemora', 'aceno', 'da_a_palavra']);
// {gesto:<nome>}: clipe animado do avatar (ui-src/avatar/logica.js, GESTOS_CLIPE)
const GESTOS_CLIPE = new Set(['comemora', 'aceno', 'pensando', 'surpresa', 'aponta', 'da_a_palavra', 'giro', 'explica_com_as_maos', 'concorda', 'discorda', 'risada', 'ideia', 'escreve_no_ar']);
// tags do palco que não são {mostra}: {chamada} = quebra de padrão (zoom rápido + linhas de foco) para puxar a atenção de volta
const TAGS_PALCO = new Set(['chamada', 'confete', 'fita', 'impacto']);
// tags de expressão do Gemini TTS (mesma lista do main.js)
const TAGS_TTS = ['laugh', 'laughter', 'laughs', 'chuckle', 'chuckles', 'giggle', 'snicker', 'sigh', 'sighs', 'breath', 'heavy breath',
  'exhales', 'gasp', 'cough', 'throat-clearing', 'yawn', 'tsk', 'pff', 'phew', 'cheer', 'whispers', 'whispering', 'groan', 'hmm',
  'short pause', 'long pause'];
const RE_TTS = new RegExp(`^<\\s*(${TAGS_TTS.map((t) => t.replace(/[-\s]/g, '[-\\s]')).join('|')})\\s*>$`, 'i');
const MAX_TAGS_TTS = 2;
const limparId = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);

// Uma fala -> {tts, leitura, palavras: [w], tags: [{i, tag}], descartadas: [..]}
// i = índice da palavra em que a tag entra (palavras.length = no fim da fala).
function separarFala(texto) {
  const partes = String(texto || '').split(/(\{[^{}]{1,60}\}|<[^<>]{1,30}>)/);
  const palavras = [], tags = [], descartadas = [];
  let tts = '', nTts = 0;
  for (const p of partes) {
    if (!p) continue;
    if (p.startsWith('{') && p.endsWith('}')) {
      const t = p.slice(1, -1).trim().toLowerCase();
      const mostra = /^mostra:[a-z0-9_.-]{1,60}$/i.test(t);
      const gesto = /^gesto:/.test(t) && GESTOS_CLIPE.has(t.slice(6).trim());
      if (gesto) tags.push({ i: palavras.length, tag: `gesto:${t.slice(6).trim()}` });
      else if (TAGS_AVATAR.has(t) || TAGS_PALCO.has(t) || mostra) tags.push({ i: palavras.length, tag: mostra ? `mostra:${p.slice(1, -1).trim().slice(7)}` : t });
      else descartadas.push(p);
      tts += ' ';
      continue;
    }
    if (p.startsWith('<') && p.endsWith('>')) {
      if (RE_TTS.test(p) && nTts < MAX_TAGS_TTS) { tts += ` ${p.toLowerCase().replace(/\s+/g, ' ')} `; nTts++; } else descartadas.push(p);
      continue;
    }
    tts += p;
    for (const w of p.split(/\s+/)) if (w && /[\p{L}\p{N}]/u.test(w)) palavras.push(w);
  }
  tts = tts.replace(/\s+/g, ' ').replace(/\s+([,.!?;:…])/g, '$1').trim();
  // leitura: sem tags (Live leitora e edge não entendem as tags)
  const leitura = tts.replace(/<[^<>]+>/g, (m) => (/long/i.test(m) ? '. ' : /short/i.test(m) ? ', ' : ' '))
    .replace(/([.!?…,;:])(\s*[.,])+/g, '$1').replace(/^\s*[.,]\s*/, '').replace(/\s+([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  return { tts, leitura, palavras, tags, descartadas };
}

// ---------- elementos que dá para mirar (marcas da S✰phia) ----------
const itens = (v, max = 99) => (Array.isArray(v) ? v.slice(0, max) : []);
const idDe = (x, prefixo, i) => String((x && typeof x === 'object' && x.id) || `${prefixo}-${i}`); // igual ao idItem do palco
const curto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 70);

// [{id, rotulo}] de uma cena: os mesmos ids que as cenas do palco põem na tela (data-alvo).
// Tabela em docs/aula-formato.md; o teste confere com ui-src/palco/elementos.js.
function alvosDaCena(c) {
  const p = c?.props || {}, out = [], vistos = new Set();
  const por = (id, rotulo) => { if (id && !vistos.has(id)) { vistos.add(id); out.push({ id, rotulo: curto(rotulo) }); } };
  switch (c?.tipo) {
    case 'titulo':
      por('titulo', p.titulo); if (p.objetivo) por('objetivo', p.objetivo);
      itens(p.termos).forEach((t, i) => por(idDe(t, 'termo', i), t?.texto)); break;
    case 'diagrama': {
      const nome = Object.fromEntries(itens(p.nos).map((n, i) => [idDe(n, 'no', i), n?.rotulo]));
      itens(p.nos).forEach((n, i) => por(idDe(n, 'no', i), n?.rotulo));
      itens(p.setas).forEach((s, i) => { if (nome[s?.de] != null && nome[s?.para] != null) por(idDe(s, 'seta', i), `seta de ${nome[s.de]} para ${nome[s.para]}${s.rotulo ? ` (${s.rotulo})` : ''}`); });
      break;
    }
    case 'versus':
      por('esquerda', p.esquerda?.titulo); por('direita', p.direita?.titulo);
      if (p.direita?.destaque && p.destacar !== false) por('destaque', p.direita.destaque);
      break;
    case 'linha_tempo': itens(p.eventos).forEach((e, i) => por(idDe(e, 'evento', i), `${e?.quando ?? ''} ${e?.rotulo ?? ''}`)); break;
    case 'numero': por('valor', `${p.prefixo || ''}${p.valor ?? ''}${p.sufixo || ''}`); if (p.rotulo) por('rotulo', p.rotulo); break;
    case 'codigo':
      por('janela', p.arquivo || 'janela do código');
      itens(p.linhas, 12).forEach((l, i) => por(`linha-${i + 1}`, l));
      itens(p.destaques).forEach((d, i) => por(idDe(d, 'linha', d?.linha ?? i), itens(p.linhas, 12)[Number(d?.linha) - 1]));
      break;
    case 'zoom': {
      const b = itens(p.blocos).filter((x) => x?.id);
      b.forEach((x) => por(String(x.id), x.rotulo));
      itens(p.focos).forEach((f, i) => { const al = b.find((x) => x.id === f?.alvo); if (al) por(idDe(f, 'foco', i), f.rotulo || al.rotulo); });
      por('base', 'desenho inteiro'); break;
    }
    case 'metafora': itens(p.pares, 3).forEach((x, i) => { const id = idDe(x, 'par', i); por(id, x?.coisa?.rotulo); por(`${id}.conceito`, x?.conceito?.rotulo); }); break;
    case 'lista': itens(p.itens).forEach((x, i) => por(idDe(x, 'item', i), x?.texto)); break;
    case 'mapa_mental': por('centro', p.centro?.rotulo || p.centro); itens(p.ramos, 6).forEach((r, i) => por(idDe(r, 'ramo', i), r?.rotulo)); break;
    case 'passos': itens(p.passos, 5).forEach((x, i) => por(idDe(x, 'passo', i), x?.texto)); break;
    case 'palavra': itens(p.palavras).forEach((x, i) => por(idDe(x, 'palavra', i), x?.texto)); if (p.definicao) por('definicao', p.definicao); break;
    case 'pergunta': por('pergunta', p.pergunta); itens(p.opcoes, 4).forEach((o, i) => por(`opcao-${i}`, o)); por('opcoes', 'as opções'); break;
    case 'recap': itens(p.cartoes, 4).forEach((x, i) => por(idDe(x, 'cartao', i), x?.titulo)); break;
    default:
  }
  itens(p.real, 3).forEach((r, i) => por(idDe(r, 'real', i), r?.etiqueta || 'foto real'));
  if (p.titulo) por('titulo', p.titulo);
  return out;
}

// frases faladas de um texto: [[palavras]]
const FIM_DE_FRASE = /[.!?…]["'”’)\]]*$/;
function frasesDe(palavras) {
  const out = []; let atual = [];
  for (const w of palavras) { atual.push(w); if (FIM_DE_FRASE.test(w)) { out.push(atual); atual = []; } }
  if (atual.length) out.push(atual);
  return out;
}
const MAX_PALAVRAS_FRASE = 18; // acima disso a mão levantada espera demais

// Nomes de preset citados na cena: [campo, nome, existe?]. Caminho de imagem da aula não entra aqui.
const APELIDOS = require('./apelidos.json');
// nome do desenho de um item: texto, {icone} ou {desenho}; apelido e nome novo contam como o mesmo desenho
const nomeVisual = (x) => { const n = typeof x === 'string' ? x : x?.icone || x?.desenho; return typeof n === 'string' && n ? APELIDOS[n] || n : null; };
let PRESETS = null;
function presetsUsados(c) {
  if (!PRESETS) { try { PRESETS = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'sophia', 'presets', 'presets.json'), 'utf8')); } catch { PRESETS = {}; } }
  if (!PRESETS.fundos) return [];
  const tem = (sec, n) => Object.prototype.hasOwnProperty.call(PRESETS[sec] || {}, n), out = [];
  for (const f of [c.fundo, c.props?.fundo]) if (f && !/[./\\]/.test(String(f))) out.push(['fundo', f, tem('fundos', f)]);
  if (c.transicao) out.push(['transição', c.transicao, tem('transicoes', c.transicao)]);
  const anda = (x) => {
    if (Array.isArray(x)) return x.forEach(anda);
    if (!x || typeof x !== 'object') return;
    if (typeof x.icone === 'string') out.push(['ícone', x.icone, tem('icones', APELIDOS[x.icone] || x.icone)]);
    if (typeof x.desenho === 'string') out.push(['desenho', x.desenho, tem('icones', APELIDOS[x.desenho] || x.desenho)]);
    if (typeof x.moldura === 'string') out.push(['moldura', x.moldura, tem('molduras', x.moldura)]);
    Object.values(x).forEach(anda);
  };
  anda(c.props);
  for (const d of itens(c.props?.opcoes_desenho, 4)) if (typeof d === 'string') out.push(['desenho', d, tem('icones', APELIDOS[d] || d)]);
  return out;
}

// Avisos que não bloqueiam: frase comprida, {mostra:x} sem elemento, id repetido ou com espaço.
function avisosDaAula(aula) {
  const avisos = [];
  // o lugar tem de ter a ver com a fala: cena sem fundo fica com um cenário genérico
  const semFundo = aula.cenas.filter((c) => !(c.fundo || c.props?.fundo)).map((c) => c.id);
  if (semFundo.length) avisos.push(`sem "fundo": ${semFundo.join(', ')}; escolha o lugar que combina com a fala ('sophia.py presets <assunto>')`);
  const lugares = new Set(aula.cenas.map((c) => c.fundo || c.props?.fundo).filter(Boolean));
  if (aula.cenas.length > 4 && !semFundo.length && lugares.size < 3) avisos.push(`só ${lugares.size} lugar(es) na aula toda; troque de lugar quando o assunto troca`);
  let reais = 0;
  aula.cenas.forEach((c) => itens(c.props?.real).forEach((r, i) => {
    const onde = `${c.id}, real ${i}`, id = idDe(r, 'real', i); reais++;
    if (!/^real\/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp|mp4|webm)$/.test(String(r?.arquivo || ''))) avisos.push(`${onde}: "arquivo" deve ser real/<nome>.jpg, .png, .webp, .mp4 ou .webm (baixe com midia.py)`);
    if (!String(r?.credito || '').trim()) avisos.push(`${onde}: falta "credito" (o midia.py entrega pronto)`);
    if (!c.falas.some((f) => String(f.texto).includes(`{mostra:${id}}`))) avisos.push(`${onde}: ponha {mostra:${id}} na palavra que nomeia o que aparece`);
    if (c.tipo === 'pergunta') avisos.push(`${onde}: não use mídia real em pergunta; ela cobre as respostas`);
  }));
  if (reais > 4) avisos.push(`${reais} mídias reais na aula; até 4 ainda são surpresa, mais que isso vira apresentação de slides`);
  aula.cenas.forEach((c) => {
    const p = c.props || {}, ids = new Set(alvosDaCena(c).map((a) => a.id));
    for (const [campo, nome, ok] of presetsUsados(c)) if (!ok) avisos.push(`${c.id}: ${campo} "${String(nome).slice(0, 40)}" não existe na biblioteca; veja 'sophia.py presets <assunto>'`);
    if (c.tipo === 'versus') { ids.add('risco'); ids.add('destaque'); }
    if (c.tipo === 'zoom') itens(p.focos).forEach((f, i) => ids.add(idDe(f, 'foco', i)));
    const dados = ['termos', 'nos', 'setas', 'eventos', 'destaques', 'blocos', 'focos', 'pares', 'itens', 'ramos', 'passos', 'palavras', 'cartoes']
      .flatMap((k) => itens(p[k])).filter((x) => x && typeof x === 'object' && x.id != null).map((x) => String(x.id));
    for (const id of new Set(dados)) {
      if (dados.filter((x) => x === id).length > 1) avisos.push(`${c.id}: id "${id}" repetido na cena; a marca pode cair no elemento errado`);
      if (!/^[A-Za-z0-9_.-]{1,60}$/.test(id)) avisos.push(`${c.id}: id "${id.slice(0, 60)}" só pode ter letras, números, ponto, _ e -`);
    }
    c.falas.forEach((f, i) => {
      const s = separarFala(f.texto);
      for (const t of s.tags) if (t.tag.startsWith('mostra:') && !ids.has(t.tag.slice(7))) avisos.push(`${c.id}, fala ${i}: {${t.tag}} não tem elemento na cena`);
      for (const fr of frasesDe(s.palavras)) if (fr.length > MAX_PALAVRAS_FRASE) avisos.push(`${c.id}, fala ${i}: frase de ${fr.length} palavras (o máximo é ${MAX_PALAVRAS_FRASE}): "${fr.slice(0, 6).join(' ')}..."`);
    });
  });
  return avisos;
}

// ---------- coerência da analogia (avisos para quem gera a aula) ----------
// Para quem tem TDAH a imagem fica mais que a fala: o desenho de um termo e a analogia não podem ensinar
// uma coisa e a pergunta cobrar outra.
const sem = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function coerenciaDaAnalogia(aula) {
  const avisos = [];
  // 1) âncora fixa: cada objeto da metáfora tem um papel só na aula inteira
  const papel = new Map(); // coisa -> conceito (texto sem acento)
  const par = new Map();   // desenho da coisa <-> desenho do conceito
  for (const c of aula.cenas) {
    if (c.tipo !== 'metafora') continue;
    for (const x of itens(c.props?.pares, 3)) {
      const coisa = sem(x?.coisa?.rotulo), conceito = sem(x?.conceito?.rotulo);
      if (!coisa || !conceito) continue;
      if (papel.has(coisa) && papel.get(coisa) !== conceito) avisos.push(`${c.id}: "${x.coisa.rotulo}" já era ${papel.get(coisa)} e aqui vira ${conceito}; um objeto da analogia tem um papel só`);
      else papel.set(coisa, conceito);
      const dc = nomeVisual(x?.coisa), dk = nomeVisual(x?.conceito);
      if (dc && dk) { par.set(dc, dk); par.set(dk, dc); }
    }
  }
  if (papel.size) {
    const textos = [];
    for (const c of aula.cenas) {
      c.falas.forEach((f, i) => textos.push([`${c.id}, fala ${i}`, separarFala(f.texto).leitura]));
      const p = c.props || {};
      if (c.tipo === 'pergunta') for (const k of ['pergunta', 'feedback_certo', 'feedback_errado']) if (p[k]) textos.push([`${c.id}, ${k}`, p[k]]);
    }
    for (const [onde, t] of textos) {
      const n = sem(t);
      for (const [coisa, conceito] of papel) {
        // "o mercado (agora) é a internet": a coisa ganhou outro papel
        const m = new RegExp(`\\b${reEsc(coisa)} (?:agora )?(?:e|vira|virou|passa a ser|passou a ser) (?:o |a |os |as |um |uma )?([a-z0-9]+)`).exec(n);
        if (m && !conceito.split(' ').includes(m[1]) && !coisa.split(' ').includes(m[1]) && !/^(mais|menos|bem|muito|onde|quem|que|igual|tipo|como|longe|perto|lento|rapido|pequen\w*|grande)$/.test(m[1])) {
          avisos.push(`${onde}: "${coisa}" é ${conceito} na analogia e aqui vira "${m[1]}"; use um objeto novo para a ideia nova`);
        }
      }
    }
  }
  // 2) o desenho de um termo (palavra, cartão do resumo) não pode ser o de uma opção ERRADA
  //    numa pergunta que cobra esse termo (o feedback ou a pergunta falam dele)
  const termos = [];
  for (const c of aula.cenas) {
    const p = c.props || {};
    if (c.tipo === 'palavra') itens(p.palavras).forEach((x) => termos.push({ onde: c.id, texto: x?.texto, desenho: nomeVisual(x), escrito: x?.icone || x?.desenho }));
    if (c.tipo === 'recap') itens(p.cartoes, 4).forEach((x, i) => termos.push({ onde: `${c.id} ${idDe(x, 'cartao', i)}`, texto: x?.titulo, desenho: nomeVisual(x), escrito: x?.icone || x?.desenho }));
  }
  for (const q of aula.cenas) {
    const p = q.props || {};
    if (q.tipo !== 'pergunta' || !Array.isArray(p.opcoes_desenho) || !Number.isInteger(p.certa)) continue;
    const fala = sem([p.pergunta, p.feedback_certo, p.feedback_errado].join(' '));
    for (const t of termos) {
      const raiz = sem(t.texto).slice(0, 5);
      if (!t.desenho || raiz.length < 4 || !new RegExp(`\\b${reEsc(raiz)}`).test(fala)) continue;
      const iguais = new Set([t.desenho, par.get(t.desenho)].filter(Boolean));
      p.opcoes_desenho.forEach((d, i) => {
        if (i !== p.certa && iguais.has(nomeVisual(d))) avisos.push(`${t.onde}: o desenho de "${t.texto}" (${t.escrito}) é o da opção errada "${p.opcoes[i]}" da ${q.id}; desenhe o que o feedback certo ensina`);
      });
    }
  }
  return avisos;
}

// ---------- ritmo e texto na tela (retenção) ----------
// Regras em docs/aula-formato.md, "Ritmo e texto na tela". Base: Mayer (redundância, coerência, sinalização,
// contiguidade temporal), Guo et al. 2014 (vídeo curto segura mais) e a prática de retenção do YouTube
// (gancho nos primeiros segundos, algo novo na tela a cada poucos segundos, re-gancho a cada minuto).
const PALAVRAS_POR_S = 2.6;
const RITMO = {
  semVisual: 18,      // palavras (~7 s) sem nada novo na tela dentro de uma cena
  chamadaS: 75,       // segundos sem {chamada} nem pergunta
  chamadaMinS: 30,    // intervalo mínimo entre duas {chamada}
  maxS: 240,          // aula de 2 a 4 min
  ganchoPalavras: 16, // a 1ª pergunta ou surpresa tem que vir nas primeiras ~6 s
  telaCena: 14,       // palavras escritas na cena inteira (fora pergunta)
};
const VAZIAS = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pra pro para com sem e ou mas que se ao aos '
  + 'num numa seu sua meu minha te me lhe nem ja nao sim tem vai so mais menos muito bem isso esse essa este esta aqui ali la eh e').split(' '));
const raizes = (t) => sem(t).split(' ').filter((w) => w.length >= 3 && !VAZIAS.has(w) && !/^\d+$/.test(w));
const raiz = (w) => (w.length > 4 ? w.replace(/(os|as|o|a|s)$/, '') : w).slice(0, 5);
const nPal = (t) => sem(t).split(' ').filter(Boolean).length;
// [{onde, texto, max}] de tudo o que a cena ESCREVE na tela (rótulos, manchetes, cartões)
function textosNaTela(c) {
  const p = c?.props || {}, out = [];
  const t = (onde, texto, max) => { if (texto != null && String(texto).trim()) out.push({ onde, texto: String(texto), max }); };
  t('kicker', p.kicker, 3);
  if (c.tipo !== 'titulo') t('titulo', p.titulo, 4);
  switch (c.tipo) {
    case 'titulo': t('titulo', p.titulo, 3); if (p.gancho) for (const k of ['lento', 'rapido', 'lento_fim', 'rapido_fim']) t(`gancho ${k}`, p.gancho[k], 2); t('objetivo', p.objetivo, 7); itens(p.termos).forEach((x, i) => t(`termo ${i}`, x?.texto, 2)); break;
    case 'metafora': t('titulo_esquerda', p.titulo_esquerda, 3); t('titulo_direita', p.titulo_direita, 3);
      itens(p.pares, 3).forEach((x, i) => { t(`par ${i}`, x?.coisa?.rotulo, 2); t(`par ${i} conceito`, x?.conceito?.rotulo, 2); }); break;
    case 'diagrama': itens(p.nos).forEach((n, i) => t(`nó ${i}`, n?.rotulo, 2)); itens(p.setas).forEach((s, i) => t(`seta ${i}`, s?.rotulo, 3)); break;
    case 'numero': t('rotulo', p.rotulo, 4); t('fonte', p.fonte, 4); t('base', p.base?.rotulo, 2); t('rotulo_valor', p.rotulo_valor, 2); break;
    case 'versus': t('esquerda título', p.esquerda?.titulo, 2); t('direita título', p.direita?.titulo, 2); t('esquerda', p.esquerda?.texto, 5); t('direita', p.direita?.texto, 5); t('destaque', p.direita?.destaque, 5); break;
    case 'passos': itens(p.passos, 5).forEach((x, i) => t(`passo ${i}`, x?.texto, 4)); break;
    case 'lista': itens(p.itens).forEach((x, i) => t(`item ${i}`, x?.texto, 4)); break;
    case 'linha_tempo': itens(p.eventos).forEach((x, i) => t(`evento ${i}`, x?.rotulo, 3)); break;
    case 'mapa_mental': t('centro', p.centro?.rotulo || p.centro, 2); itens(p.ramos, 6).forEach((r, i) => t(`ramo ${i}`, r?.rotulo, 2)); break;
    case 'zoom': itens(p.blocos).forEach((x, i) => t(`bloco ${i}`, x?.rotulo, 2)); itens(p.focos).forEach((x, i) => t(`foco ${i}`, x?.rotulo, 3)); break;
    case 'palavra': itens(p.palavras).forEach((x, i) => t(`palavra ${i}`, x?.texto, 2)); t('definicao', p.definicao, 8); break;
    case 'recap': itens(p.cartoes, 4).forEach((x, i) => { t(`cartão ${i} título`, x?.titulo, 2); t(`cartão ${i} texto`, x?.texto, 3); }); break;
    default:
  }
  return out;
}
// tags que mudam o que se vê (expressão sozinha não conta: é sutil demais para quebrar o padrão)
const MUDA_TELA = (tag) => /^(mostra:|gesto:)/.test(tag) || ['chamada', 'confete', 'fita', 'impacto', 'aponta', 'mao', 'explica', 'sai', 'volta', 'comemora', 'aceno', 'da_a_palavra', 'estrelinhas', 'glitch'].includes(tag);
function ritmoDaAula(aula) {
  const avisos = [];
  let desdeChamada = 0, total = 0, ultChamada = null;
  aula.cenas.forEach((c, k) => {
    const falas = c.falas.map((f) => separarFala(f.texto));
    const falado = new Set(raizes(falas.map((s) => s.leitura).join(' ')).map(raiz));
    // 1) texto na tela: curto e só com palavras que ela diz na cena
    if (c.tipo !== 'pergunta' && c.tipo !== 'codigo') {
      let soma = 0;
      for (const x of textosNaTela(c)) {
        const n = nPal(x.texto); soma += n;
        if (n > x.max) avisos.push(`${c.id}: ${x.onde} tem ${n} palavras na tela (máx. ${x.max}); troque por desenho ou corte: "${curto(x.texto)}"`);
        const fora = raizes(x.texto).filter((w) => !falado.has(raiz(w)));
        if (fora.length && fora.length >= Math.ceil(raizes(x.texto).length / 2)) avisos.push(`${c.id}: ${x.onde} escreve o que ela não fala ("${fora.slice(0, 3).join(', ')}"); ler e ouvir coisas diferentes divide a atenção`);
      }
      if (soma > RITMO.telaCena) avisos.push(`${c.id}: ${soma} palavras escritas na cena (máx. ${RITMO.telaCena}); a imagem explica, o texto só rotula`);
    }
    // 2) algo novo na tela a cada poucos segundos (a troca de cena conta como novidade)
    let corrido = 0, avisado = false;
    falas.forEach((s, i) => {
      const ev = [...new Set(s.tags.filter((tg) => MUDA_TELA(tg.tag)).map((tg) => tg.i))].sort((a, b) => a - b);
      let pos = 0;
      for (const e of [...ev, null]) {
        const fim = e == null ? s.palavras.length : e;
        corrido += fim - pos; pos = fim;
        if (corrido > RITMO.semVisual && !avisado) { avisos.push(`${c.id}, fala ${i}: ~${Math.round(corrido / PALAVRAS_POR_S)} s sem nada novo na tela; ponha um {mostra}, gesto ou {chamada}`); avisado = true; }
        if (e != null) corrido = 0;
      }
    });
    // 3) re-gancho: {chamada} ou pergunta pelo menos a cada RITMO.chamadaS
    const pal = falas.reduce((a, s) => a + s.palavras.length, 0);
    const nCham = falas.reduce((n, s) => n + s.tags.filter((tg) => tg.tag === 'chamada').length, 0), temChamada = nCham > 0;
    if (nCham > 1) avisos.push(`${c.id}: ${nCham} {chamada} na mesma cena; no máximo 1 (chamada demais vira ruído)`);
    if (temChamada && ultChamada != null && (total - ultChamada) / PALAVRAS_POR_S < RITMO.chamadaMinS) avisos.push(`${c.id}: {chamada} a ~${Math.round((total - ultChamada) / PALAVRAS_POR_S)} s da anterior; deixe pelo menos ${RITMO.chamadaMinS} s`);
    if (temChamada) ultChamada = total;
    total += pal; desdeChamada += pal;
    if (c.tipo === 'pergunta' || temChamada) desdeChamada = 0;
    else if (desdeChamada / PALAVRAS_POR_S > RITMO.chamadaS) { avisos.push(`${c.id}: ~${Math.round(desdeChamada / PALAVRAS_POR_S)} s sem {chamada} nem pergunta; puxe a atenção de volta (re-gancho)`); desdeChamada = 0; }
    // 4) gancho: pergunta ou surpresa logo no começo
    if (k === 0) {
      let ws = falas.flatMap((s) => s.palavras);
      const fr1 = frasesDe(ws)[0] || [];
      if (fr1.length <= 3 && /^(oi|ola|e ai|eai|fala|bom dia|boa tarde|boa noite)\b/.test(sem(fr1.join(' ')))) ws = ws.slice(fr1.length); // "Oi!" não é gancho
      ws = ws.slice(0, RITMO.ganchoPalavras);
      if (!ws.some((w) => /\?|!/.test(w))) avisos.push(`${c.id}: sem gancho nos primeiros ~6 s; abra com uma pergunta ou surpresa que a aula responde no fim`);
    }
  });
  if (total / PALAVRAS_POR_S > RITMO.maxS) avisos.push(`aula com ~${Math.round(total / PALAVRAS_POR_S)} s de fala (máx. ${RITMO.maxS}); assunto maior vira duas aulas`);
  return avisos;
}

// Valida e normaliza. Devolve {ok, erros, avisos, aula}. Avisos não bloqueiam.
function validarAula(a) {
  const erros = [];
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { ok: false, erros: ['aula não é um objeto'], avisos: [] };
  if (a.formato !== FORMATO) erros.push(`formato deve ser "${FORMATO}"`);
  const id = limparId(a.id);
  if (!id) erros.push('id vazio ou inválido (use letras, números, _ e -)');
  if (typeof a.titulo !== 'string' || !a.titulo.trim()) erros.push('titulo obrigatório');
  if (!Array.isArray(a.cenas) || !a.cenas.length) erros.push('cenas deve ser uma lista com pelo menos 1 cena');
  else if (a.cenas.length > 80) erros.push('no máximo 80 cenas');
  const ids = new Set();
  (Array.isArray(a.cenas) ? a.cenas : []).forEach((c, k) => {
    const onde = `cenas[${k}]`;
    if (!c || typeof c !== 'object') { erros.push(`${onde} não é objeto`); return; }
    const cid = limparId(c.id);
    if (!cid) erros.push(`${onde}.id inválido`);
    else if (ids.has(cid)) erros.push(`${onde}.id repetido: ${cid}`);
    ids.add(cid);
    if (!TIPOS_CENA.has(c.tipo)) erros.push(`${onde}.tipo desconhecido: ${c.tipo}`);
    if (c.pose != null && !POSES.has(c.pose)) erros.push(`${onde}.pose desconhecida: ${c.pose}`);
    if (c.props != null && (typeof c.props !== 'object' || Array.isArray(c.props))) erros.push(`${onde}.props deve ser objeto`);
    if (!Array.isArray(c.falas)) { erros.push(`${onde}.falas deve ser lista`); return; }
    if (c.falas.length > 40) erros.push(`${onde}: no máximo 40 falas`);
    c.falas.forEach((f, i) => {
      if (!f || typeof f.texto !== 'string' || !f.texto.trim()) erros.push(`${onde}.falas[${i}].texto vazio`);
      else if (f.texto.length > 1500) erros.push(`${onde}.falas[${i}].texto passa de 1500 caracteres`);
      else if (!separarFala(f.texto).palavras.length) erros.push(`${onde}.falas[${i}] não tem palavras faladas`);
      if (f && f.conceitos != null && !Array.isArray(f.conceitos)) erros.push(`${onde}.falas[${i}].conceitos deve ser lista`);
    });
    if (c.tipo === 'pergunta') {
      const p = c.props || {};
      if (!Array.isArray(p.opcoes) || p.opcoes.length < 2) erros.push(`${onde}: pergunta precisa de props.opcoes (2 ou mais)`);
      else if (!Number.isInteger(p.certa) || p.certa < 0 || p.certa >= p.opcoes.length) erros.push(`${onde}: props.certa fora das opções`);
    }
  });
  if (erros.length) return { ok: false, erros, avisos: [] };
  // normaliza: ids limpos, parada padrão true
  const aula = { ...a, id, cenas: a.cenas.map((c) => ({ ...c, id: limparId(c.id), props: c.props || {},
    falas: c.falas.map((f) => ({ ...f, conceitos: Array.isArray(f.conceitos) ? f.conceitos.map(String).slice(0, 20) : [], parada: f.parada !== false })) })) };
  return { ok: true, erros: [], avisos: [...avisosDaAula(aula), ...coerenciaDaAnalogia(aula), ...ritmoDaAula(aula)], aula };
}

module.exports = { FORMATO, TIPOS_CENA, TAGS_AVATAR, separarFala, validarAula, alvosDaCena, frasesDe, limparId, coerenciaDaAnalogia, ritmoDaAula, textosNaTela, TAGS_PALCO };
