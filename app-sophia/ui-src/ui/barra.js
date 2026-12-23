// Barra da aula: Pausar, Reiniciar, Levantar a mão (vira push-to-talk quando a palavra é do aluno), Escrever, Cancelar.
import { T } from './textos.js';
import { som } from './sons.js';

const PTT = new Set(['OUVINDO', 'CHECANDO', 'RESPONDENDO', 'DANDO_PALAVRA']);

export function criarBarraAula(raiz, { enviar }) {
  const b = (id) => raiz.querySelector(`[data-acao="${id}"]`);
  const bPausa = b('pausa'), bMao = b('mao'), bEscrever = b('escrever'), bCancelar = b('cancelar'), bReiniciar = b('reiniciar');
  const rot = (el) => el.querySelector('.rotulo');
  let estado = 'OCIOSO', segurando = false, semMic = false; // sem Gemini não há quem ouça: a mão abre a caixa de escrever

  bPausa.addEventListener('click', () => { som('clique'); enviar({ tipo: 'pausa' }); });
  bReiniciar.addEventListener('click', () => { som('clique'); enviar({ tipo: 'reiniciar' }); });
  bEscrever.addEventListener('click', () => { som('clique'); enviar({ tipo: 'escrever' }); });
  bCancelar.addEventListener('click', () => { som('clique'); enviar({ tipo: 'cancelar' }); });

  // mão: clique normal; no modo PTT, segurar
  const modoPtt = () => !semMic && PTT.has(estado);
  function apertar() {
    if (segurando) return;
    segurando = true; bMao.classList.add('segurando'); rot(bMao).textContent = T.pttSolte;
    enviar({ tipo: 'ptt_apertou' });
  }
  function soltar() {
    if (!segurando) return;
    segurando = false; bMao.classList.remove('segurando'); atualizar(estado);
    enviar({ tipo: 'ptt_soltou' });
  }
  bMao.addEventListener('pointerdown', (e) => {
    if (!modoPtt() || e.button !== 0) return;
    e.preventDefault(); bMao.setPointerCapture(e.pointerId); apertar();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) bMao.addEventListener(ev, () => soltar());
  bMao.addEventListener('click', () => {
    if (modoPtt()) return; // tratado por pointerdown/up
    som('mao'); enviar({ tipo: semMic ? 'escrever' : 'mao' });
  });
  // teclado: segurar Espaço ou Enter no botão também vale
  bMao.addEventListener('keydown', (e) => {
    if (!modoPtt() || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault(); if (!e.repeat) apertar();
  });
  bMao.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { if (segurando) { e.preventDefault(); soltar(); } } });
  bMao.addEventListener('blur', () => soltar());

  // atalho global Ctrl+Alt+M: não dá para saber quando soltou, então alterna
  function alternarPtt() { if (segurando) soltar(); else if (modoPtt()) apertar(); }

  function atualizar(nome) {
    estado = nome;
    raiz.dataset.estado = nome;
    const pausado = nome === 'PAUSADO';
    rot(bPausa).textContent = pausado ? T.continuar : T.pausar;
    // pausado o botão vira "Continuar": ícone de tocar, não de pausa
    const ico = bPausa.querySelector('.ico');
    if (ico) { ico.classList.toggle('ico-tocar', pausado); ico.classList.toggle('ico-pausa', !pausado); }
    bPausa.setAttribute('aria-pressed', String(pausado));
    bPausa.title = T.dicaPausar;
    if (!segurando) {
      if (modoPtt()) { rot(bMao).textContent = T.ptt; bMao.title = T.dicaPtt; bMao.setAttribute('aria-pressed', 'false'); }
      else if (nome === 'MAO_LEVANTADA') { rot(bMao).textContent = T.maoAtiva; bMao.setAttribute('aria-pressed', 'true'); }
      else { rot(bMao).textContent = T.mao; bMao.title = T.dicaMao; bMao.setAttribute('aria-pressed', 'false'); }
    }
    bMao.classList.toggle('ptt', modoPtt());
    bMao.hidden = semMic && PTT.has(nome); // já está na conversa: basta o Escrever
    if (semMic && !bMao.hidden) bMao.title = T.dicaMaoEscrita;
    const cancelado = nome === 'CANCELADO';
    for (const x of [bPausa, bReiniciar, bMao, bEscrever]) x.disabled = cancelado || nome === 'OCIOSO';
    bPausa.disabled ||= nome === 'RETOMANDO';
  }

  bReiniciar.title = T.dicaReiniciar; bEscrever.title = T.dicaEscrever; bCancelar.title = T.dicaCancelar;
  atualizar('OCIOSO');
  return { atualizar, alternarPtt, soltar, setSemMic: (v) => { if (semMic === !!v) return; semMic = !!v; atualizar(estado); } };
}
