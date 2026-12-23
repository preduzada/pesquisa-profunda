// Caixa de escrever a dúvida (rota de texto). Enter manda; Shift+Enter pula linha; Esc fecha.
export function criarCaixa(form, { onEnviar, onFechar }) {
  const area = form.querySelector('textarea');
  const fechar = form.querySelector('[data-acao="fechar"]');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = area.value.trim();
    if (!t) { area.focus(); return; }
    area.value = '';
    onEnviar(t);
  });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); esconder(); onFechar?.(); }
  });
  fechar.addEventListener('click', () => { esconder(); onFechar?.(); });

  function mostrar() { form.hidden = false; document.body.classList.add('caixa-aberta'); setTimeout(() => area.focus(), 30); }
  function esconder() { form.hidden = true; document.body.classList.remove('caixa-aberta'); }
  return { mostrar, esconder, get aberta() { return !form.hidden; } };
}
