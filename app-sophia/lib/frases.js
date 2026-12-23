// Frases curtas pré-gravadas da S✰phia ('pode_falar' | 'retomando' | 'checando'), 4 variações cada.
// Geradas uma vez por tipo, numa chamada só de TTS (as variações são cortadas pelos silêncios) e guardadas em
// ~/.claude/sophia/sophia/frases/<tipo>-<n>.wav. Se o texto ou a voz mudarem, o hash muda e gera de novo.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { wavDe, cortarPorSilencios } = require('./audio');

const FRASES = {
  // curtas (até 1,5 s): o sinal de "vi sua mão" já apareceu na tela antes
  pode_falar: ['Pode falar.', 'Diz aí.', 'Fala, tô te ouvindo.', 'Sua vez, manda a dúvida.'],
  retomando: ['Beleza, voltando pra aula.', 'Então, de volta de onde eu parei.', 'Fechou. Bora continuar.', 'Certo, retomando daqui.'],
  // transição neutra antes da pergunta de checagem concreta (quem pergunta é a resposta da conversa, não esta frase)
  checando: ['Deixa eu ver se ficou claro.', 'Vamos conferir rapidinho.', 'Antes de seguir, uma conferida.', 'Só pra garantir que encaixou.'],
};
const TIPOS = Object.keys(FRASES);

function criarFrases(ctx, { tts, estilo }) {
  const DIR = path.join(ctx.VOZ, 'sophia', 'frases');
  const IDX = path.join(DIR, 'frases.json');
  fs.mkdirSync(DIR, { recursive: true });
  const ultima = {};
  const gerando = new Map();
  const melhorando = new Set();
  const hashDe = (tipo) => crypto.createHash('sha1').update(JSON.stringify({ v: 2, t: FRASES[tipo], voz: ctx.cfg().voz, estilo })).digest('hex').slice(0, 12);

  function prontas(tipo) {
    const idx = ctx.lerJson(IDX, {});
    const e = idx[tipo];
    if (!e || e.hash !== hashDe(tipo)) return null;
    const arqs = (e.arquivos || []).map((a) => path.join(DIR, path.basename(a))).filter((a) => fs.existsSync(a));
    return arqs.length ? arqs : null;
  }

  async function gerar(tipo) {
    const textos = FRASES[tipo], arquivos = [];
    const salvarPcm = (pcm, n) => { const a = path.join(DIR, `${tipo}-${n}.wav`); fs.writeFileSync(a, wavDe(pcm)); arquivos.push(a); };
    let motor = null;
    // 1) expressiva: todas as variações numa chamada, separadas por pausa longa
    try {
      const partes = [];
      const r = await tts.expressiva(textos.join(' <long pause> '), (b) => partes.push(b), undefined, { estilo });
      motor = r.motor;
      const cortes = cortarPorSilencios(Buffer.concat(partes), textos.length);
      if (cortes) cortes.forEach((c, n) => salvarPcm(c.pcm, n));
      else { salvarPcm(Buffer.concat(partes), 0); ctx.log({ ev: 'frases_corte_falhou', tipo }); } // pelo menos uma
    } catch (e) {
      ctx.log({ ev: 'frases_expressiva_falhou', tipo, msg: ctx.sigilo(e.message).slice(0, 120) });
      // 2) Live leitora (sem cota diária), uma por variação; 3) edge
      for (let n = 0; n < textos.length; n++) {
        try {
          const partes = [];
          await tts.live(textos[n], (b) => partes.push(b), undefined, { estilo });
          salvarPcm(Buffer.concat(partes), n); motor = 'rapida';
        } catch {
          try { const a = path.join(DIR, `${tipo}-${n}.mp3`); await tts.edge(textos[n], a); arquivos.push(a); motor = 'edge'; } catch {}
        }
      }
    }
    if (!arquivos.length) throw new Error(`não consegui gravar as frases de ${tipo}`);
    const idx = ctx.lerJson(IDX, {});
    idx[tipo] = { hash: hashDe(tipo), motor, arquivos: arquivos.map((a) => path.basename(a)), textos, em: new Date().toISOString() };
    ctx.gravarAtomico(IDX, JSON.stringify(idx, null, 2));
    ctx.log({ ev: 'frases_gravadas', tipo, motor, n: arquivos.length });
    return arquivos;
  }

  // -> url file:// de uma variação (sorteada, sem repetir a anterior). Gera na 1ª vez.
  async function frase(tipo) {
    if (!TIPOS.includes(tipo)) throw new Error(`tipo de frase desconhecido: ${tipo}`);
    let arqs = prontas(tipo);
    // gravadas no motor de reserva (cota do Flash TTS tinha acabado): soam com outra voz. Usa agora e tenta
    // regravar na voz certa por trás, uma vez por abertura do app.
    if (arqs && !melhorando.has(tipo) && (ctx.lerJson(IDX, {})[tipo]?.motor || 'expressiva') !== 'expressiva') {
      melhorando.add(tipo);
      gerar(tipo).catch(() => {});
    }
    if (!arqs) {
      if (!gerando.has(tipo)) gerando.set(tipo, gerar(tipo).finally(() => gerando.delete(tipo)));
      arqs = await gerando.get(tipo);
    }
    const opcoes = arqs.length > 1 ? arqs.filter((a) => a !== ultima[tipo]) : arqs;
    const a = opcoes[Math.floor(Math.random() * opcoes.length)];
    ultima[tipo] = a;
    return pathToFileURL(a).href;
  }

  return { frase, TIPOS, FRASES };
}

module.exports = { criarFrases, FRASES };
