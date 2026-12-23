// Fila de aulas guardadas (janela Luna com lista). Abrir chama onAbrir(item); apagar pede confirmação no próprio botão.
import { T } from './textos.js';
import { som } from './sons.js';

export function criarFila(dlg, { onAbrir }) {
  const lista = dlg.querySelector('.fila-lista');
  const xFechar = dlg.querySelector('.fechar-x');
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });
  xFechar?.addEventListener('click', () => fechar());

  function fechar() { if (dlg.open) { dlg.close(); som('fechar'); } }

  function linhaVazia(txt) {
    const li = document.createElement('li'); li.className = 'vazio'; li.textContent = txt; return li;
  }

  function quando(t) {
    try { return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); } catch { return ''; }
  }

  async function carregar() {
    lista.replaceChildren(linhaVazia(T.filaCarregando));
    let itens;
    try { itens = await window.voz.aula.listar(); } catch { lista.replaceChildren(linhaVazia(T.filaErro)); return; }
    lista.replaceChildren();
    if (!itens?.length) { lista.appendChild(linhaVazia(T.filaVazia)); return; }
    // guardadas primeiro (são as que ficaram no meio), depois novas, depois vistas
    const ordem = { guardada: 0, nova: 1, vista: 2 };
    itens.sort((a, b) => (ordem[a.estado] ?? 3) - (ordem[b.estado] ?? 3) || String(b.atualizada || '').localeCompare(String(a.atualizada || '')));
    for (const it of itens) {
      const li = document.createElement('li');
      const tit = document.createElement('span'); tit.className = 'txt'; tit.textContent = it.titulo || it.id; tit.title = tit.textContent;
      const meta = document.createElement('span'); meta.className = 'meta';
      meta.textContent = [T.filaEstado[it.estado] || it.estado, quando(it.atualizada)].filter(Boolean).join(' · ');
      const abrir = document.createElement('button'); abrir.type = 'button'; abrir.className = 'prim';
      abrir.textContent = T.filaAbrir[it.estado] || T.comecar;
      abrir.addEventListener('click', () => { fechar(); onAbrir(it); });
      const apagar = document.createElement('button'); apagar.type = 'button'; apagar.textContent = T.filaApagar;
      apagar.addEventListener('click', async () => {
        if (apagar.dataset.certeza !== '1') { apagar.dataset.certeza = '1'; apagar.textContent = T.filaApagarCerteza; apagar.classList.add('perigo'); return; }
        try { await window.voz.aula.apagar(it.id); som('clique'); } catch { som('erro'); }
        carregar();
      });
      apagar.addEventListener('blur', () => { apagar.dataset.certeza = ''; apagar.textContent = T.filaApagar; apagar.classList.remove('perigo'); });
      li.append(tit, meta, abrir, apagar);
      lista.appendChild(li);
    }
  }

  async function abrir() { dlg.showModal(); som('abrir'); await carregar(); lista.querySelector('button')?.focus(); }
  return { abrir, fechar, carregar, get aberta() { return dlg.open; } };
}
