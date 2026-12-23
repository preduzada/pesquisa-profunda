import './ponte-web.js'; // antes de tudo: no navegador, cria window.voz
// Entrada da tela do painel da S✰phia. Junta: legenda karaokê + tocador (portados do ui/app.js antigo),
// avatar (ui-src/avatar), palco (ui-src/palco), máquina da aula, barra, fila, caixa, balão, sons e guarda-roupa.
import { createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { criarAvatar } from './avatar/index.js';
import { Palco } from './palco/index.jsx';
import { criarSessao } from './aula/sessao.js';
import { decidirTroca } from './aula/guarda-roupa.js';
import { criarLegenda } from './ui/legenda.js';
import { criarBocaSintetica } from './ui/boca.js';
import { criarBalao } from './ui/balao.js';
import { criarEfeitos } from './ui/efeitos.js';
import { criarDialogo } from './ui/dialogo.js';
import { criarCaixa } from './ui/caixa.js';
import { criarFila } from './ui/fila.js';
import { criarBarraAula } from './ui/barra.js';
import { som, configurarSons, preCarregarSons } from './ui/sons.js';
import { T } from './ui/textos.js';
import guardaRoupa from '../sophia/guarda-roupa.json';
import presets from '../sophia/presets/presets.json';
import { registrarFundos } from './palco/cenas/cenario.jsx';

// fundos prontos do Higgsfield (campo "fundo" da cena): nome -> sophia/presets/<arquivo>
registrarFundos(presets.fundos || {}, new URL('../sophia/presets/', location.href).href);

const $ = (s) => document.querySelector(s);
const mqMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const reduzMovimento = mqMovimento.matches;
document.body.dataset.movimento = reduzMovimento ? 'reduzido' : 'normal';
// px da legenda: P 18, M 22, G 26. Configs antigas guardavam 14/16 (P/M da escala velha) e viram 18/22.
const LEGENDA_PX = { 14: 18, 16: 22, 18: 18, 22: 22, 26: 26 };

let E = null;        // último estado do main
let vozes = [];
let prefs = { sons: true, crt: false };

// ---------- avatar ----------
let avatar = null;
const boca = criarBocaSintetica();
function av(m, ...a) { try { return avatar?.[m]?.(...a); } catch (e) { console.warn('avatar', m, e); } }
async function montarAvatar() {
  const el = $('#avatar');
  try {
    // o canvas cobre o corpo inteiro e a caixinha é a moldura: assim ela pode sair por cima do palco.
    // O próprio avatar acompanha o tamanho dos dois elementos.
    avatar = await criarAvatar(el, {
      manifestUrl: new URL('../sophia/sprites/manifest.json', location.href).href,
      reduzMovimento, enquadramento: 'busto', moldura: $('#cantinho'),
    });
    window.__avatar = { estado: () => avatar?.estado?.(), chamar: (m, ...a) => av(m, ...a) }; // para o teste do app
    av('conectarAudio', boca.analyser);
  } catch (e) { console.warn('avatar não montou', e); }
}

// ---------- palco (React) ----------
function montarPalco(preparada, cenaIdx) {
  const el = $('#palco');
  return new Promise((resolve) => {
    const root = createRoot(el);
    const ref = createRef();
    let pronto = false;
    const fim = () => { if (pronto || !ref.current) return; pronto = true; resolve({ ref: ref.current, desmontar: () => root.unmount() }); };
    root.render(<Palco ref={ref} preparada={preparada} cenaIdx={cenaIdx} reduzMovimento={reduzMovimento} onPronto={fim}
      onTag={(t) => { if (/^(impacto|fita)$/.test(typeof t === 'string' ? t : t?.tag)) som('impacto'); }}
      onResposta={({ certa, pulou }) => { if (certa) { som('estrelinha'); av('comemorar'); } else if (!pulou) som('erro'); }} />);
    // reserva: se o Palco não avisar em 5 s, segue com a ref que tiver
    const espera = setInterval(() => { if (ref.current) { clearInterval(espera); setTimeout(fim, 5000); } }, 50);
  });
}

// ---------- peças da tela ----------
const legenda = criarLegenda($('#legenda'));
const balao = criarBalao($('#balao'), { reduzMovimento });
const efeitos = criarEfeitos($('#efeitos'), { reduzMovimento });
const dialogo = criarDialogo($('#dialogo'));
let sessao = null;
const caixa = criarCaixa($('#caixa'), { onEnviar: (t) => sessao?.textoEnviado(t), onFechar: () => sessao?.fechouCaixa() });
const barra = criarBarraAula($('#barraAula'), { enviar: (ev) => sessao?.enviar(ev) });
const fila = criarFila($('#fila'), { onAbrir: (it) => sessao?.abrirAula(it) });

const progresso = {
  mostrar(feitas, total) {
    const el = $('#progresso');
    el.hidden = false;
    const indef = !total || total <= 1 && !feitas;
    el.classList.toggle('indefinido', indef);
    el.querySelector('.progresso-texto').textContent = indef ? T.preparando(1, '…') : T.preparando(Math.min(feitas + 1, total), total);
    el.querySelector('.blocos').style.width = indef ? '' : `${Math.round((feitas / total) * 100)}%`;
    el.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', indef ? '0' : String(Math.round((feitas / total) * 100)));
  },
  esconder() { $('#progresso').hidden = true; },
};

sessao = criarSessao({
  montarPalco, avatar: () => avatar, boca, balao, dialogo, caixa, barra, efeitos,
  ui: { marcador: $('#marcador'), balaoEl: $('#balao'), progresso, palcoEl: $('#palco'), legendaEl: $('#legenda'), cantinho: $('#cantinho'), semMic: () => !E?.gemini },
  onEstado: (nome) => { barra.atualizar(nome); presenca(nome); render(); if (nome === 'OCIOSO') verRoupa(false); },
  volume: () => volume(),
});

// Ela chega perto da câmera e estende a mão para passar a palavra (clipe da_a_palavra, se a roupa tiver),
// e volta para a caixinha quando o aluno começa a falar.
let estadoAnterior = null;
function presenca(nome) {
  if (nome === estadoAnterior) return;
  estadoAnterior = nome;
  if (nome === 'DANDO_PALAVRA') Promise.resolve(av('sair', 'aluno')).then(() => { if (estadoAnterior === 'DANDO_PALAVRA') av('gesto', 'da_a_palavra'); });
  else if (nome !== 'APRESENTANDO') av('voltar'); // apresentando, quem manda são as tags da aula
}

const volume = () => (E?.cfg.volume ?? 90) / 100;
window.voz.on('aviso', (t) => aviso(t));
window.voz.on('estado', (d) => { E = d; sessao.setVolume(volume()); render(); });

// aula nova: abre direto (foi pedida agora) ou, se já houver uma aberta, avisa e fica em Aulas
function aulaNova(d) {
  if (!d?.id) return;
  if (sessao.emAula()) { balao.mostrar(T.naFila(d.titulo)); return; }
  if (d.abrir) { sessao.abrirAula({ id: d.id, estado: 'nova' }); return; }
  som('aviso'); av('setExpressao', 'feliz'); av('gesto', 'aceno');
  balao.mostrar(T.aulaNova(d.titulo), { botoes: [{ rotulo: T.comecar, valor: 'ir', prim: true }, { rotulo: T.depois, valor: null }] })
    .then((v) => { if (v === 'ir') sessao.abrirAula({ id: d.id, estado: 'nova' }); });
}
let telaPronta = false;
const buscarPendente = async () => { if (telaPronta) aulaNova(await window.voz.aula.pendente()); };
window.voz.on('aula:nova', buscarPendente);

// ---------- aviso curto ----------
function aviso(t) {
  const a = $('#aviso'); a.textContent = t; a.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.hidden = true), 6000);
}

// ---------- render do estado do main ----------
function render() {
  if (!E) return;
  document.documentElement.style.setProperty('--legenda-px', `${LEGENDA_PX[E.cfg.legenda_px] || 22}px`);
  const est = $('#estado');
  if (sessao.emAula()) {
    const n = sessao.estado.nome;
    est.dataset.fase = n.toLowerCase(); est.textContent = T.estado[n] || n;
  } else {
    est.dataset.fase = 'pronta'; est.textContent = T.estado.pronta;
  }
  $('#motor').textContent = E.gemini ? T.cota(E.cota.restantes, E.cota.total) : T.semGemini;
  $('#volume').value = E.cfg.volume;
  if (document.activeElement !== $('#cVoz') && vozes.length) $('#cVoz').value = E.cfg.voz;
  $('#cVoz').disabled = !E.gemini; barra.setSemMic(!E.gemini);
  $('#cSons').checked = prefs.sons; $('#cCrt').checked = prefs.crt;
  document.querySelectorAll('.tam').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.px) === (LEGENDA_PX[E.cfg.legenda_px] || 22))));
  const vd = vozes.find((v) => v.id === E.cfg.voz); $('#vozDesc').textContent = vd ? vd.desc : '';
  if (!sessao.emAula() && !legendaFeita) { legendaFeita = true; legenda.montar('inicio', T.inicio(E.cfg.nome), null); legenda.inteira(); }
}
let legendaFeita = false;
async function atualizar() { E = await window.voz.estado(); render(); }

// ---------- controles fora da aula ----------
$('#bAulas2').onclick = () => { som('clique'); fila.abrir(); };
$('#volume').oninput = (e) => { const v = Number(e.target.value) / 100; sessao.setVolume(v); configurarSons({ volume: v }); };
$('#volume').onchange = (e) => window.voz.ctl({ acao: 'config', volume: Number(e.target.value) });
$('#cVoz').onchange = (e) => window.voz.ctl({ acao: 'config', voz: e.target.value });
$('#cSons').onchange = (e) => { prefs.sons = e.target.checked; configurarSons({ ligado: prefs.sons }); salvarPrefs(); som('clique'); };
$('#cCrt').onchange = (e) => { prefs.crt = e.target.checked; efeitos.crt($('#palco'), prefs.crt); salvarPrefs(); };
document.querySelectorAll('.tam').forEach((b) => (b.onclick = () => window.voz.ctl({ acao: 'config', legenda_px: Number(b.dataset.px) })));
$('#bAjustes').onclick = () => {
  const s = $('#ajustes'); s.hidden = !s.hidden; $('#bAjustes').setAttribute('aria-expanded', String(!s.hidden));
  document.body.classList.toggle('ajustes-abertos', !s.hidden); som(s.hidden ? 'fechar' : 'abrir');
};
$('#bAulas').onclick = () => fila.abrir();
$('#marcador').addEventListener('click', () => {}); // só informativo
mqMovimento.addEventListener?.('change', (e) => { document.body.dataset.movimento = e.matches ? 'reduzido' : 'normal'; });

// ---------- preferências da tela (em ~/.claude/voz/sophia-estado.json via main) ----------
function salvarPrefs() { try { window.voz.sophia.gravar({ preferencias: { ...prefs } }); } catch {} }

// ---------- guarda-roupa ----------
const IDS = (guardaRoupa.variantes || []).map((v) => v.id);
// só as roupas que já têm sprite no manifesto (o avatar diz quais); sem essa info, usa a lista toda
function idsComSprite() {
  let tem = null;
  try { tem = avatar?.estado?.()?.variantes; } catch {}
  if (!Array.isArray(tem) || !tem.length) return IDS;
  const ok = IDS.filter((id) => tem.includes(id));
  return ok.length ? ok : tem;
}
async function verRoupa(abrindo) {
  const ocioso = !sessao.emAula();
  let salvo = {};
  try { salvo = (await window.voz.sophia.estado()) || {}; } catch {}
  const patch = decidirTroca({ ids: idsComSprite(), salvo, agora: Date.now(), abrindo, ocioso });
  if (!patch) return;
  if (abrindo) av('setVariante', patch.variante);
  else { av('trocarRoupa', patch.variante); efeitos.estrelinhas($('#cantinho')); } // troca automática: sem som
  try { await window.voz.sophia.gravar(patch); } catch {}
}

// ---------- início ----------
(async () => {
  try {
    const st = await window.voz.sophia?.estado?.();
    if (st?.preferencias) prefs = { ...prefs, ...st.preferencias };
  } catch {}
  configurarSons({ ligado: prefs.sons });
  preCarregarSons();
  efeitos.crt($('#palco'), prefs.crt);
  vozes = await window.voz.vozes();
  const sel = $('#cVoz');
  for (const v of vozes) { const o = document.createElement('option'); o.value = v.id; o.textContent = v.nome; sel.appendChild(o); }
  await atualizar();
  configurarSons({ volume: volume() });
  sessao.setVolume(volume());
  await montarAvatar();
  await verRoupa(true);
  setInterval(() => verRoupa(false), 60_000);
  telaPronta = true;
  await buscarPendente(); // a aula que abriu o programa
})();
