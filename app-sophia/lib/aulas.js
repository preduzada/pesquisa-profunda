// Aulas da S✰phia: recebe (HTTP do hook), guarda em ~/.claude/sophia/aulas/<id>/, prepara o áudio por cena
// (uma chamada de TTS por CENA, cache por hash do texto), calcula tempos de fala/palavra e mantém a fila.
// ctx: {VOZ, EST, log, sigilo, lerJson, gravarAtomico, cfg(), cota:{resumo}}
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { validarAula, separarFala, limparId } = require('./aula-formato');
const { wavDe, lerWav, silencios, duracaoMp3Edge, passouDoTexto, sobraDeFala, cortarPcm } = require('./audio');
const { estimarCena, alinhar, tagsComTempo } = require('./tempos');

const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif']);
const REAL_EXT = new Set(['.jpg', '.png', '.webp', '.mp4', '.webm', '.json']); // real/: foto, vídeo e creditos.json (midia.py)
const MAX_PASTA_BYTES = 160 * 1024 * 1024, MAX_PASTA_ARQS = 300;
const VERSAO_CACHE = 2; // 2: estilo em speech_metadata (antes ele era lido em voz alta)
const SEPARADOR_FALAS = ' <long pause> ';

function criarAulas(ctx, { tts, transcritor, estilo }) {
  const AULAS = path.join(ctx.VOZ, 'aulas');
  fs.mkdirSync(AULAS, { recursive: true });
  const dirDe = (id) => path.join(AULAS, limparId(id));
  const lerEstado = (id) => ctx.lerJson(path.join(dirDe(id), 'estado.json'), null);
  const gravarEstado = (id, e) => ctx.gravarAtomico(path.join(dirDe(id), 'estado.json'), JSON.stringify(e, null, 2));
  let ultimaAulaId = null;

  function carregar(id) {
    let a = ctx.lerJson(path.join(dirDe(id), 'aula.json'), null);
    if (!a) return null;
    // {{nome}} no roteiro vira o nome da pessoa (ou some, com a vírgula)
    const nome = ctx.aluno?.() || '';
    a = JSON.parse(JSON.stringify(a).replace(/,?\s*\{\{nome\}\}/g, nome ? `, ${nome}` : ''));
    const v = validarAula(a);
    return v.ok ? v.aula : null;
  }

  // grava a aula validada; mantém o estado anterior se o roteiro não mudou
  function instalar(aula) {
    const dir = dirDe(aula.id);
    fs.mkdirSync(dir, { recursive: true });
    const txt = JSON.stringify(aula, null, 2);
    const hash = crypto.createHash('sha1').update(txt).digest('hex').slice(0, 12);
    ctx.gravarAtomico(path.join(dir, 'aula.json'), txt);
    const antes = lerEstado(aula.id);
    const agora = new Date().toISOString();
    if (!antes || antes.hash !== hash) gravarEstado(aula.id, { estado: 'nova', posicao: { cena: 0, fala: 0 }, duvidas: antes?.duvidas || [], hash, criada: antes?.criada || agora, atualizada: agora });
    return { ok: true, id: aula.id, titulo: aula.titulo };
  }

  // copia img/** e real/** de uma pasta (só mídia, sem atalhos nem pasta oculta, com limite de tamanho)
  function copiarPasta(origem, destino) {
    let bytes = 0, arqs = 0;
    const copiar = (de, para, exts) => {
      fs.mkdirSync(para, { recursive: true });
      for (const e of fs.readdirSync(de, { withFileTypes: true })) {
        const a = path.join(de, e.name), b = path.join(para, e.name);
        const st = fs.lstatSync(a);
        if (st.isSymbolicLink() || e.name.startsWith('.')) continue;
        if (st.isDirectory()) { copiar(a, b, exts); continue; }
        if (!exts.has(path.extname(e.name).toLowerCase())) continue;
        bytes += st.size; arqs++;
        if (bytes > MAX_PASTA_BYTES || arqs > MAX_PASTA_ARQS) throw new Error('pasta de imagens grande demais');
        fs.copyFileSync(a, b);
      }
    };
    for (const [sub, exts] of [['img', IMG_EXT], ['real', REAL_EXT]]) {
      const p = path.join(origem, sub);
      if (fs.existsSync(p) && fs.lstatSync(p).isDirectory()) copiar(p, path.join(destino, sub), exts);
    }
  }

  // corpo do HTTP: {tipo:'aula', aula:{...}} ou {tipo:'aula', pasta:'C:/...'}
  function receber(d) {
    let bruto = d.aula, pasta = null;
    if (!bruto && typeof d.pasta === 'string') {
      pasta = path.resolve(d.pasta);
      if (/^\\\\/.test(pasta)) return { ok: false, erro: 'caminho de rede não é aceito' };
      const arq = path.join(pasta, 'aula.json');
      if (!fs.existsSync(arq)) return { ok: false, erro: 'pasta sem aula.json' };
      try { bruto = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return { ok: false, erro: `aula.json inválido: ${String(e.message).slice(0, 80)}` }; }
    }
    const v = validarAula(bruto);
    if (!v.ok) return { ok: false, erro: 'aula inválida', erros: v.erros.slice(0, 20) };
    if (pasta) {
      try { copiarPasta(pasta, dirDe(v.aula.id)); } catch (e) { return { ok: false, erro: String(e.message).slice(0, 100) }; }
    }
    const r = instalar(v.aula);
    ctx.log({ ev: 'aula_recebida', id: r.id, cenas: v.aula.cenas.length, pasta: !!pasta, avisos: v.avisos.length });
    return { ...r, avisos: v.avisos.slice(0, 20) };
  }

  // dúvida guardada: só campos conhecidos e com tamanho limitado (nada de cortar JSON no meio)
  const txt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  function limparDuvida(x) {
    if (typeof x === 'string') { const texto = txt(x, 400); return texto ? { texto } : null; }
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    const d = {};
    const texto = txt(x.texto, 400), resumo = txt(x.resumo, 400), conceito = txt(x.conceito, 80);
    if (texto) d.texto = texto;
    if (resumo) d.resumo = resumo;
    if (conceito) d.conceito = conceito;
    if (!d.texto && !d.resumo) return null;
    if (typeof x.sanada === 'boolean') d.sanada = x.sanada;
    if (typeof x.adiada === 'boolean') d.adiada = x.adiada;
    const t = typeof x.t === 'number' ? x.t : typeof x.t === 'string' ? Date.parse(x.t) : NaN;
    if (Number.isFinite(t)) d.t = typeof x.t === 'string' ? new Date(t).toISOString() : t;
    const origem = txt(x.origem, 20); if (origem) d.origem = origem;
    return d;
  }

  function listar() {
    let dirs = [];
    try { dirs = fs.readdirSync(AULAS, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name); } catch {}
    const out = [];
    for (const id of dirs) {
      if (limparId(id) !== id) continue;
      const a = ctx.lerJson(path.join(AULAS, id, 'aula.json'), null);
      if (!a || typeof a.titulo !== 'string') continue;
      const e = lerEstado(id) || {};
      const duvs = (Array.isArray(e.duvidas) ? e.duvidas : []).map(limparDuvida).filter(Boolean);
      out.push({ id, titulo: a.titulo.slice(0, 120), estado: ['nova', 'guardada', 'vista'].includes(e.estado) ? e.estado : 'nova',
        posicao: e.posicao || { cena: 0, fala: 0 }, atualizada: e.atualizada || null, duvidas: duvs, nDuvidas: duvs.length });
    }
    return out.sort((x, y) => String(y.atualizada || '').localeCompare(String(x.atualizada || '')));
  }

  function guardar(o = {}) {
    const id = limparId(o.id); const a = carregar(id);
    if (!a) return { ok: false, erro: 'aula não existe' };
    const e = lerEstado(id) || {};
    // concluida (a tela manda ao terminar) = vista, e volta ao começo para rever
    const vista = o.vista === true || o.concluida === true;
    let c = 0, f = 0;
    if (o.concluida !== true) {
      c = Math.max(0, Math.min(a.cenas.length - 1, o.posicao?.cena | 0));
      f = Math.max(0, Math.min(Math.max(0, a.cenas[c].falas.length - 1), o.posicao?.fala | 0));
    }
    const duvidas = Array.isArray(o.duvidas) ? o.duvidas.slice(-50).map(limparDuvida).filter(Boolean) : (e.duvidas || []);
    const novo = { ...e, estado: vista ? 'vista' : 'guardada', posicao: { cena: c, fala: f }, duvidas, atualizada: new Date().toISOString() };
    gravarEstado(id, novo); ultimaAulaId = id;
    return { ok: true, estado: novo.estado, posicao: novo.posicao };
  }

  // acrescenta uma dúvida (marcar_duvida do Live/flash) sem mexer no resto
  function anotarDuvida(id, d) {
    const e = lerEstado(id); if (!e) return;
    e.duvidas = [...(e.duvidas || []), { t: new Date().toISOString(), ...d }].slice(-50);
    gravarEstado(id, e);
  }

  function apagar(id) {
    const dir = dirDe(id);
    if (!limparId(id) || !fs.existsSync(dir)) return { ok: false, erro: 'aula não existe' };
    fs.rmSync(dir, { recursive: true, force: true });
    ctx.log({ ev: 'aula_apagada', id: limparId(id) });
    return { ok: true };
  }

  // ---------- preparar ----------
  // Uma por vez (fila), e duas chamadas para a mesma aula dividem o mesmo trabalho.
  let fila = Promise.resolve();
  const emAndamento = new Map();
  function preparar(id, { progresso = () => {}, forcarEstimativa = false } = {}) {
    id = limparId(id);
    if (emAndamento.has(id)) return emAndamento.get(id);
    const p = (fila = fila.catch(() => {}).then(() => prepararAgora(id, progresso, forcarEstimativa)));
    emAndamento.set(id, p);
    p.finally(() => emAndamento.delete(id)).catch(() => {});
    return p;
  }

  // Uma aula tem UMA voz: cada motor (Flash TTS, Live, edge) soa diferente, e trocar de motor no meio da aula
  // é trocar de voz.
  // Limite por minuto: espera e tenta de novo na mesma voz. Só a cota do dia acabada troca de motor, e aí a
  // aula inteira é refeita no motor novo (prepararAgora, 2ª passada).
  const ESPERA_429_MS = 20000, TENTATIVAS_429 = 5;
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  async function gerarAudio(textoTts, leitura, destinoSemExt, motorFixo = null) {
    const partes = [];
    const tentativas = [];
    // 1º expressiva (com tags e o estilo da persona); 2º Live leitora; 3º edge
    const ordem = motorFixo ? [motorFixo] : ['expressiva', 'rapida', 'edge'];
    for (const motor of ordem) {
      try {
        if (motor === 'expressiva') {
          for (let k = 1; ; k++) {
            partes.length = 0;
            try {
              const r = await tts.expressiva(textoTts, (b) => partes.push(b), undefined, { estilo });
              return { ...r, pcm: Buffer.concat(partes) };
            } catch (e) {
              if (!e.porMinuto || partes.length || k >= TENTATIVAS_429) throw e;
              const ms = Math.min(60000, Math.max(5000, e.esperaMs || ESPERA_429_MS)) + 500;
              ctx.log({ ev: 'tts_espera_minuto', ms, tentativa: k });
              await dormir(ms);
            }
          }
        }
        if (motor === 'rapida') {
          partes.length = 0;
          const r = await tts.live(leitura, (b) => partes.push(b), undefined, { estilo });
          return { ...r, pcm: Buffer.concat(partes) };
        }
        const r = await tts.edge(leitura, `${destinoSemExt}.mp3`);
        return { ...r, pcm: null };
      } catch (e) {
        tentativas.push(`${motor}: ${ctx.sigilo(e.message).slice(0, 100)}`);
        if (motor === 'expressiva' && partes.length) return { motor: 'expressiva', parcial: true, pcm: Buffer.concat(partes) };
      }
    }
    throw new Error(`sem voz para a cena (${tentativas.join(' | ')})`);
  }

  async function prepararAgora(id, progresso, forcarEstimativa) {
    const aula = carregar(id);
    if (!aula) throw new Error('aula não existe ou está inválida');
    ultimaAulaId = id;
    const dir = dirDe(id), dirAudio = path.join(dir, 'audio');
    fs.mkdirSync(dirAudio, { recursive: true });
    const cfg = ctx.cfg();
    const total = aula.cenas.length; let feitas = 0;
    progresso({ id, feitas, total });
    const vocab = [...new Set(aula.cenas.flatMap((c) => c.falas.flatMap((f) => f.conceitos || [])))].slice(0, 100);
    const cenas = [];
    const prepararCena = async (c, motorFixo = null) => {
      const sep = c.falas.map((f) => separarFala(f.texto));
      if (!sep.length) { // cena sem fala (só visual)
        const dur = Math.max(1, Math.min(60, Number(c.props?.duracao_s) || 3));
        return { id: c.id, audio: null, duracao: dur, falas: [], motor: null, tempos: null };
      }
      const textoTts = sep.map((s) => s.tts).join(SEPARADOR_FALAS);
      const leitura = sep.map((s) => s.leitura).join('\n\n');
      const hash = crypto.createHash('sha1').update(JSON.stringify({ v: VERSAO_CACHE, textoTts, voz: cfg.voz, estilo })).digest('hex').slice(0, 16);
      const base = path.join(dirAudio, c.id), arqMeta = `${base}.json`;
      let meta = ctx.lerJson(arqMeta, null);
      const arqAudio = meta && (fs.existsSync(`${base}.wav`) ? `${base}.wav` : fs.existsSync(`${base}.mp3`) ? `${base}.mp3` : null);
      if (!(meta && meta.hash === hash && !meta.parcial && arqAudio && (!forcarEstimativa || meta.tempos === 'estimativa') && (!motorFixo || meta.motor === motorFixo))) {
        let pcm = null, motor = null, parcial = false, duracao = 0, analise = null, ditas = null;
        if (meta && meta.hash === hash && arqAudio && arqAudio.endsWith('.wav') && !meta.parcial && (!motorFixo || meta.motor === motorFixo)) {
          // só recalcula tempos (áudio já está bom)
          pcm = lerWav(arqAudio).pcm; motor = meta.motor;
        } else {
          for (const ext of ['wav', 'mp3']) try { fs.unlinkSync(`${base}.${ext}`); } catch {}
          let r = await gerarAudio(textoTts, leitura, base, motorFixo);
          // a voz do Live às vezes continua falando depois do texto: duração muito acima do esperado = lê de novo
          for (let k = 1; k < 3 && r.motor === 'rapida' && r.pcm && passouDoTexto(silencios(r.pcm).duracao, leitura); k++) {
            ctx.log({ ev: 'voz_passou_do_texto', id, cena: c.id, tentativa: k });
            try {
              const outra = await gerarAudio(textoTts, leitura, base, 'rapida'), d = silencios(outra.pcm).duracao;
              if (!outra.parcial && d > leitura.length / 20 && d < silencios(r.pcm).duracao) r = outra; // fica a mais curta que ainda leu tudo
            } catch (e) { ctx.log({ ev: 'releitura_falhou', id, cena: c.id, msg: ctx.sigilo(e?.message || e).slice(0, 120) }); break; } // a 1ª leitura continua valendo
          }
          motor = r.motor; parcial = !!r.parcial; pcm = r.pcm; ditas = r.palavras;
          if (pcm) fs.writeFileSync(`${base}.wav`, wavDe(pcm));
        }
        if (pcm) { analise = silencios(pcm); duracao = analise.duracao; } else {
          duracao = duracaoMp3Edge(fs.statSync(`${base}.mp3`).size);
          analise = { duracao, silencios: [], inicio: 0.1, fim: duracao };
        }
        // tempos: transcrição por palavra se der; senão estimativa ancorada nos silêncios
        const falasPalavras = sep.map((s) => s.palavras);
        let tempos = null, fonte = 'estimativa';
        if (pcm && !forcarEstimativa && transcritor.podeUsar()) {
          try {
            const ws = await transcritor.palavras(wavDe(pcm), { vocab });
            tempos = alinhar(falasPalavras, ws, duracao);
            const corte = tempos && motor === 'rapida' ? sobraDeFala(tempos, ws, duracao) : null;
            if (corte) {
              // o que ela disse fora do roteiro (antes ou depois) sai do áudio
              pcm = cortarPcm(pcm, corte.de, corte.ate);
              fs.writeFileSync(`${base}.wav`, wavDe(pcm));
              analise = silencios(pcm); duracao = analise.duracao;
              ctx.log({ ev: 'voz_sobra_cortada', id, cena: c.id, de: corte.de, ate: corte.ate });
              tempos = alinhar(falasPalavras, ws.filter((w) => w.t0 >= corte.de - 0.01 && w.t1 <= corte.ate + 0.01).map((w) => ({ ...w, t0: w.t0 - corte.de, t1: w.t1 - corte.de })), duracao);
            }
            if (tempos) fonte = 'transcricao'; else ctx.log({ ev: 'transcricao_nao_casou', id, cena: c.id, palavras: ws.length });
          } catch (e) { ctx.log({ ev: 'transcricao_falhou', id, cena: c.id, msg: ctx.sigilo(e.message).slice(0, 160) }); }
        }
        // a voz reserva já diz o tempo de cada palavra
        if (!tempos && ditas?.length) { tempos = alinhar(falasPalavras, ditas, duracao); if (tempos) fonte = 'transcricao'; }
        if (!tempos) tempos = estimarCena(falasPalavras, analise);
        meta = { v: VERSAO_CACHE, hash, motor, parcial, duracao, tempos: fonte, cobertura: tempos.cobertura, silencios: analise.silencios,
          falas: tempos.map((f, i) => ({ i, t0: f.t0, t1: f.t1, palavras: f.palavras, tags: tagsComTempo(sep[i].tags, f) })) };
        ctx.gravarAtomico(arqMeta, JSON.stringify(meta));
        ctx.log({ ev: 'aula_cena_pronta', id, cena: c.id, motor, parcial, duracao, tempos: fonte, chars: textoTts.length });
      }
      const audio = fs.existsSync(`${base}.wav`) ? `${base}.wav` : `${base}.mp3`;
      // pausas reais do áudio: a mão levantada para dentro delas. Cena gravada antes disso existir: mede agora
      if (!Array.isArray(meta.silencios)) {
        try { meta.silencios = audio.endsWith('.wav') ? silencios(lerWav(audio).pcm).silencios : []; ctx.gravarAtomico(arqMeta, JSON.stringify(meta)); } catch { meta.silencios = []; }
      }
      // as tags saem do roteiro atual (o cache guarda só áudio e tempos)
      const falas = meta.falas.map((f, i) => ({ ...f, tags: tagsComTempo(sep[i]?.tags, f) }));
      return { id: c.id, audio: pathToFileURL(audio).href, duracao: meta.duracao, falas, silencios: meta.silencios, motor: meta.motor, tempos: meta.tempos };
    };
    // com Gemini, uma cena por vez (limite por minuto); só com a voz reserva, quatro juntas
    const juntas = ctx.temGemini && !ctx.temGemini() ? 4 : 1;
    let proxima = 0;
    await Promise.all(Array.from({ length: juntas }, async () => {
      while (proxima < total) { const k = proxima++; cenas[k] = await prepararCena(aula.cenas[k], juntas > 1 ? 'edge' : null); progresso({ id, feitas: ++feitas, total }); }
    }));
    // 2ª passada: uma voz só. Cena em outro motor (inclusive cache antigo) tenta de novo no Flash TTS;
    // se não der, a aula inteira vai para o motor de reserva que já apareceu.
    const motores = () => new Set(cenas.map((x) => x.motor).filter(Boolean));
    if (motores().size > 1) {
      ctx.log({ ev: 'aula_voz_misturada', id, motores: [...motores()] });
      try {
        for (let k = 0; k < aula.cenas.length; k++) if (cenas[k].motor && cenas[k].motor !== 'expressiva') cenas[k] = await prepararCena(aula.cenas[k], 'expressiva');
      } catch (e) {
        const alvo = motores().has('rapida') ? 'rapida' : 'edge';
        ctx.log({ ev: 'aula_voz_unica', id, motor: alvo, msg: ctx.sigilo(e.message).slice(0, 120) });
        for (let k = 0; k < aula.cenas.length; k++) if (cenas[k].motor && cenas[k].motor !== alvo) cenas[k] = await prepararCena(aula.cenas[k], alvo);
      }
    }
    // limpa áudio de cenas que saíram do roteiro
    const vivas = new Set(aula.cenas.map((c) => c.id));
    for (const a of fs.readdirSync(dirAudio)) if (!vivas.has(a.replace(/\.(wav|mp3|json)$/, ''))) try { fs.unlinkSync(path.join(dirAudio, a)); } catch {}
    return { aula, base: pathToFileURL(dir).href + '/', cenas };
  }

  return { receber, listar, guardar, apagar, preparar, carregar, anotarDuvida, ultima: () => ultimaAulaId, AULAS };
}

module.exports = { criarAulas };
