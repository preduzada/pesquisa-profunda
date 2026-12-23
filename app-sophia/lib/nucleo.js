// Núcleo da S✰phia, sem Electron: configuração, cota, chave, voz, aulas, conversa e servidor local.
// Dois invólucros usam isto: main.js (janela própria, Electron) e servidor-web.js (Edge ou Chrome, quando a janela é bloqueada).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const { criarTTS } = require('./tts');
const { criarTranscritor } = require('./transcrever');
const { criarAulas } = require('./aulas');
const { criarConversa } = require('./conversa');
const { criarLive } = require('./live');
const { criarFrases } = require('./frases');
const { criarSophia } = require('./sophia');
const { criarDuvidas } = require('./duvidas');
const { lerPersona } = require('./persona');

const VOZ_PADRAO = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'sophia');
const PADRAO = {
  nome: '', // como a S✰phia chama a pessoa; vazio = sem vocativo
  voz: 'pt-br-concierge-6', volume: 90, legenda_px: 22,
  modelos_tts: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], modelo_live: 'gemini-4-live',
  modelo_texto: 'gemini-3.8-flash', modelo_texto_reserva: 'gemini-3.5-flash-lite', modelo_conversa_live: 'gemini-3.8-live',
  estilo_voz: 'Fale como uma jovem carioca, descontraída e calorosa, com sorriso na voz e ritmo de conversa entre amigos',
  voz_edge: 'pt-BR-ThalitaMultilingualNeural', edge_rate: '+5%',
  python: '', claude: '', // caminhos gravados pelo instalador
};

function criarNucleo({ dirApp, enviar, VOZ = process.env.VOZ_DIR || VOZ_PADRAO }) {
  const EST = path.join(VOZ, 'estado'), CFG = path.join(VOZ, 'config.json'), APPJ = path.join(EST, 'app.json');
  const COTA = path.join(EST, 'cota-tts.json'), LOG = path.join(VOZ, 'log.jsonl');
  const CHAVES = process.env.ESTUDO_CHAVES || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'estudo-chaves.json');
  for (const d of [EST, path.join(VOZ, 'aulas'), path.join(VOZ, 'sophia')]) fs.mkdirSync(d, { recursive: true });

  const lerJson = (f, pad) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return pad; } };
  const gravarAtomico = (f, txt) => { const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, txt); fs.renameSync(t, f); };
  // nunca deixa chave ou token chegar ao log
  const sigilo = (s) => String(s).replace(/([?&](key|access_token)=)[^&\s"]+/gi, '$1[oculto]').replace(/\b(AIza|AQ\.)[0-9A-Za-z_-]{20,}/g, '[chave]');
  const log = (o) => { try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 3e6) fs.renameSync(LOG, `${LOG}.1`);
    fs.appendFileSync(LOG, sigilo(JSON.stringify({ t: new Date().toISOString(), ...o })) + '\n'); } catch {} };
  const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Los_Angeles' }); // a cota do Gemini vira à meia-noite do Pacífico

  let cfg = { ...PADRAO, ...lerJson(CFG, {}) };
  function gravarConfig(patch) { const atual = lerJson(CFG, {}); cfg = { ...PADRAO, ...atual, ...patch }; gravarAtomico(CFG, JSON.stringify({ ...atual, ...patch }, null, 2)); }

  // chave do Gemini: variável de ambiente ou o arquivo gravado pela Central de contas (fica só neste PC)
  const chaveOuNada = () => process.env.GEMINI_API_KEY || lerJson(CHAVES, {}).GEMINI_API_KEY || '';
  async function chave() { const k = chaveOuNada(); if (!k) throw Object.assign(new Error('sem chave do Gemini'), { semChave: true }); return k; }

  const LIMITE_DIA = 10;
  const cota = () => { const c = lerJson(COTA, {}); return c.dia === hoje() ? c : { dia: hoje(), usos: {}, esgotado: {} }; };
  const usar = (m, acabou) => { const c = cota(); if (acabou) c.esgotado[m] = true; else c.usos[m] = (c.usos[m] || 0) + 1; gravarAtomico(COTA, JSON.stringify(c)); };
  const disponiveis = () => { if (!chaveOuNada()) return []; const c = cota(); return cfg.modelos_tts.filter((m) => !c.esgotado[m]); };
  const resumo = () => { const c = cota(); let usadas = 0; const total = cfg.modelos_tts.length * LIMITE_DIA;
    for (const m of cfg.modelos_tts) usadas += c.esgotado[m] ? LIMITE_DIA : Math.min(LIMITE_DIA, c.usos[m] || 0);
    return { usadas, total, restantes: chaveOuNada() ? total - usadas : 0 }; };

  const aluno = () => String(cfg.nome || '').replace(/[^\p{L}\p{M} .'-]/gu, '').trim().slice(0, 40);
  const ctx = { VOZ, EST, dirApp, log, sigilo, lerJson, gravarAtomico, hoje, cfg: () => cfg, chave, temGemini: () => !!chaveOuNada(), aluno,
    cota: { usar, disponiveis, resumo } };
  const tts = criarTTS(ctx);
  const persona = lerPersona(dirApp, log, aluno());
  const aulas = criarAulas(ctx, { tts, transcritor: criarTranscritor(ctx), estilo: persona.estilo });
  const conversa = criarConversa(ctx, { tts, aulas, persona });
  const live = criarLive(ctx, { aulas, persona, enviar });
  const frases = criarFrases(ctx, { tts, estilo: persona.estilo });
  const sophia = criarSophia(ctx);
  const duvidas = criarDuvidas(ctx);
  ctx.deixarDuvida = (texto, aulaId) => duvidas.deixar(texto, aulaId);

  const estado = () => ({ cfg: { nome: aluno(), voz: cfg.voz, volume: cfg.volume, legenda_px: cfg.legenda_px }, cota: resumo(), gemini: !!chaveOuNada() });
  const publicar = () => enviar('estado', estado());
  const erroLimpo = (e) => new Error(sigilo(e?.message || e).slice(0, 200));

  // canais da tela. `quem.enviar` responde só a quem pediu (previa da conversa)
  let pendente = null; // aula que chegou antes de a tela ficar pronta
  const canais = {
    estado, vozes: () => lerJson(path.join(dirApp, 'ui', 'vozes.json'), []),
    ctl: (o = {}) => {
      if (o.acao === 'config') {
        const ok = {};
        if (typeof o.voz === 'string' && /^[a-z0-9-]{3,40}$/i.test(o.voz)) ok.voz = o.voz;
        if (Number.isFinite(o.volume)) ok.volume = Math.max(0, Math.min(100, Math.round(o.volume)));
        if ([18, 22, 26].includes(o.legenda_px)) ok.legenda_px = o.legenda_px;
        gravarConfig(ok);
      }
      publicar(); return estado();
    },
    'aula:pendente': () => { const p = pendente; pendente = null; return p; },
    'aula:listar': () => aulas.listar(),
    'aula:preparar': async (id) => { try { return await aulas.preparar(String(id || ''), { progresso: (p) => enviar('aula:progresso', p) }); }
      catch (e) { log({ ev: 'aula_preparar_falhou', id: String(id).slice(0, 80), msg: sigilo(e.message).slice(0, 200) }); throw erroLimpo(e); } },
    'aula:guardar': (o) => aulas.guardar(o || {}),
    'aula:ativa': (ativa) => ({ ok: true, ativa: ativa === true }),
    'aula:registrar': (o) => {
      const t = (v, max) => (typeof v === 'string' ? sigilo(v).slice(0, max) : Number.isFinite(v) ? v : undefined);
      log({ ev: 'aula_registro', que: t(o?.que, 30), tipo: t(o?.tipo, 20), alvo: t(o?.alvo, 60), cena: t(o?.cena), fala: t(o?.fala), motivo: t(o?.motivo, 160), erro: t(o?.erro, 160), espera: t(o?.espera) });
      return { ok: true };
    },
    'aula:apagar': (id) => aulas.apagar(String(id || '')),
    'conversa:texto': (o) => {
      const pedido = Number.isInteger(o?.pedido) ? o.pedido : null;
      return conversa.texto(o || {}, { onTexto: (r) => enviar('conversa:previa', { pedido, fala: String(r.fala || '').slice(0, 2000) }),
        aoVoz: pedido == null ? undefined : (v) => (v.pcm ? enviar('conversa:voz', { pedido, pcm: v.pcm }) : enviar('conversa:voz_fim', { pedido })) });
    },
    'live:abrir': (o) => (chaveOuNada() ? live.abrir(o || {}) : { ok: false, erro: 'sem chave do Gemini' }),
    'live:falaInicio': () => live.falaInicio(), 'live:falaFim': () => live.falaFim(),
    'live:texto': (t) => live.texto(t), 'live:fechar': () => live.fechar('tela'),
    frase: async (tipo) => { try { return await frases.frase(String(tipo)); } catch (e) { throw erroLimpo(e); } },
    'sophia:estado': () => sophia.estado(), 'sophia:gravar': (p) => sophia.gravar(p || {}),
    'claude:duvida': (texto, aulaId) => duvidas.deixar(texto, aulaId || aulas.ultima()),
  };

  // ---------- porta de entrada do Claude (HTTP local com token) ----------
  const token = crypto.randomBytes(24).toString('hex');
  const mesmo = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(b); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  function evento(d, aoMostrar) {
    if (d?.tipo === 'ping') return { ok: true, app: 'sophia', pid: process.pid };
    if (d?.tipo === 'encerrar') { setTimeout(() => process.emit('sophia:encerrar'), 200); return { ok: true }; }
    if (d?.tipo === 'mostrar') { aoMostrar?.(); return { ok: true }; }
    if (d?.tipo === 'aula') {
      const r = aulas.receber(d);
      if (r.ok) { const p = { id: r.id, titulo: r.titulo, abrir: d.abrir !== false }; pendente = p; enviar('aula:nova', p); if (p.abrir) aoMostrar?.(); }
      return r;
    }
    return { ok: false, erro: 'tipo desconhecido' };
  }
  function lerCorpo(req, max) {
    return new Promise((ok, falha) => {
      const partes = []; let n = 0;
      req.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); falha(new Error('corpo grande demais')); } else partes.push(c); });
      req.on('end', () => ok(Buffer.concat(partes))); req.on('error', falha);
    });
  }
  // extra(req, res, porta): rotas do modo navegador; devolve true se tratou
  function servir({ aoMostrar, extra = null, modo }) {
    return new Promise((ok, falha) => {
      const srv = http.createServer(async (req, res) => {
        const porta = srv.address().port;
        const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
        try {
          if (req.headers.host !== `127.0.0.1:${porta}`) return json(403, { ok: false });
          if (req.method === 'POST' && req.url === '/v1/evento') {
            if (!/^application\/json/.test(req.headers['content-type'] || '') || !mesmo(req.headers['x-voz-token'] || '', token)) return json(401, { ok: false });
            return json(200, evento(JSON.parse((await lerCorpo(req, 512 * 1024)).toString('utf8')), aoMostrar));
          }
          if (extra && await extra(req, res, porta)) return undefined;
          return json(404, { ok: false });
        } catch (e) { log({ ev: 'http_erro', msg: sigilo(e?.message || e).slice(0, 160) }); if (!res.headersSent) json(400, { ok: false, erro: sigilo(e?.message || e).slice(0, 120) }); return undefined; }
      });
      srv.once('error', falha);
      srv.listen(0, '127.0.0.1', () => {
        gravarAtomico(APPJ, JSON.stringify({ porta: srv.address().port, token, pid: process.pid, modo, desde: new Date().toISOString() }));
        ok(srv);
      });
    });
  }
  function encerrar() { try { live.fechar('saindo'); } catch {} try { if (lerJson(APPJ, {}).pid === process.pid) fs.unlinkSync(APPJ); } catch {} }

  return { VOZ, EST, APPJ, canais, live, estado, publicar, servir, encerrar, log, sigilo, lerJson, gravarAtomico, token, mesmo, lerCorpo, ctx };
}

module.exports = { criarNucleo, VOZ_PADRAO };
