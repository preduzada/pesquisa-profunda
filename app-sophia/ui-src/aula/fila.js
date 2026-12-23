// Efeitos de entrada e saída (microfone e Live) numa fila própria, fora da fila de eventos da aula.
// Antes a fila de eventos esperava o Live abrir (até 12 s) e o microfone ligar: Pausar e Cancelar só agiam depois.
// Agora o evento só enfileira esses efeitos e segue; a ordem entre eles continua a mesma.
// Quem executa (sessao.js) só espera o microfone (ligar e esvaziar o buffer); as chamadas ao Live saem na ordem
// da fila e não são esperadas: o main (lib/live.js) já segura falaInicio/falaFim/texto até a sessão abrir.

export const DE_ES = new Set(['live_abrir', 'live_fala_inicio', 'live_fala_fim', 'live_texto', 'live_fechar', 'mic_ligar', 'mic_desligar']);

// fila serial: cada tarefa começa quando a anterior acabou; um erro não para a fila
export function criarFilaES(aoErrar = (e) => console.warn('e/s', e)) {
  let cauda = Promise.resolve();
  const rodar = (fn) => {
    const p = cauda.then(fn).catch(aoErrar);
    cauda = p;
    return p;
  };
  rodar.vazia = () => cauda;
  return rodar;
}

// Executa os efeitos de um evento: os da tela em ordem (com await); os de entrada e saída só entram na fila deles.
export async function executarEfeitos(efeitos, executar, filaES) {
  for (const e of efeitos) {
    if (DE_ES.has(e.tipo)) { filaES(() => executar(e)); continue; }
    try { await executar(e); } catch (err) { console.warn('efeito', e.tipo, err); }
  }
}
