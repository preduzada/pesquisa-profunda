// Lista de elementos animáveis de cada tipo de cena, na ordem de entrada.
// Cada elemento: { id, gatilho (texto ou null), fixo (entra no quadro 0), fim (entra no fim da fala) }.
// A entrada real é resolvida em sincronia.js: {mostra:id} > gatilho > distribuição uniforme.

export const TIPOS = ['titulo', 'diagrama', 'versus', 'linha_tempo', 'numero', 'codigo', 'zoom', 'metafora',
  'lista', 'mapa_mental', 'passos', 'palavra', 'pergunta', 'recap'];

const el = (id, gatilho = null, extra = {}) => ({ id: String(id), gatilho: gatilho ? String(gatilho) : null, ...extra });
const lista = (v) => (Array.isArray(v) ? v : []);

// id padrão de um item de lista: o "id" dele ou "<prefixo>-<i>"
export const idItem = (item, prefixo, i) => String((item && item.id) || `${prefixo}-${i}`);

export function elementosDaCena(tipo, props = {}) {
  const p = props || {};
  let els = [];
  switch (tipo) {
    case 'titulo':
      els = [el('titulo', null, { fixo: true }), el('objetivo', p.gatilho_objetivo),
        ...lista(p.termos).map((t, i) => el(idItem(t, 'termo', i), t.gatilho ?? t.texto))];
      break;
    case 'diagrama':
      els = [...lista(p.nos).map((n, i) => el(idItem(n, 'no', i), n.gatilho ?? n.rotulo)),
        ...lista(p.setas).map((s, i) => el(idItem(s, 'seta', i), s.gatilho ?? s.rotulo))];
      break;
    case 'versus':
      els = [el('esquerda', p.esquerda?.gatilho)];
      if (p.riscar) els.push(el('risco', p.gatilho_risco));
      els.push(el('direita', p.direita?.gatilho));
      if (p.destacar !== false) els.push(el('destaque', p.gatilho_destaque));
      break;
    case 'linha_tempo':
      els = lista(p.eventos).map((e, i) => el(idItem(e, 'evento', i), e.gatilho ?? e.quando));
      break;
    case 'numero':
      els = [el('valor', p.gatilho), el('rotulo', p.gatilho_rotulo)];
      break;
    case 'codigo':
      els = [el('janela', null, { fixo: true }),
        ...lista(p.destaques).map((d, i) => el(idItem(d, 'linha', d.linha ?? i), d.gatilho))];
      break;
    case 'zoom':
      els = [el('base', null, { fixo: true }),
        ...lista(p.focos).map((f, i) => el(idItem(f, 'foco', i), f.gatilho ?? f.rotulo))];
      break;
    case 'metafora': {
      const pares = lista(p.pares);
      els = [...pares.map((x, i) => el(idItem(x, 'par', i), x.gatilho ?? x.coisa?.rotulo)),
        ...pares.map((x, i) => el(`${idItem(x, 'par', i)}.conceito`, x.gatilho_conceito ?? x.conceito?.rotulo))];
      break;
    }
    case 'lista':
      els = lista(p.itens).map((x, i) => el(idItem(x, 'item', i), x.gatilho ?? x.texto));
      break;
    case 'mapa_mental':
      els = [el('centro', null, { fixo: true }),
        ...lista(p.ramos).map((r, i) => el(idItem(r, 'ramo', i), r.gatilho ?? r.rotulo))];
      break;
    case 'passos':
      els = lista(p.passos).map((x, i) => el(idItem(x, 'passo', i), x.gatilho));
      break;
    case 'palavra':
      els = lista(p.palavras).map((x, i) => el(idItem(x, 'palavra', i), x.gatilho ?? x.texto));
      if (p.definicao) els.push(el('definicao', p.gatilho_definicao));
      break;
    case 'pergunta':
      els = [el('pergunta', null, { fixo: true }), el('opcoes', p.gatilho_opcoes, { fim: true })];
      break;
    case 'recap':
      els = lista(p.cartoes).map((x, i) => el(idItem(x, 'cartao', i), x.gatilho ?? x.titulo));
      break;
    default:
      els = [];
  }
  // foto ou vídeo real (props.real): entra na palavra de {mostra:<id>}; vale em qualquer cena
  lista(p.real).slice(0, 3).forEach((r, i) => els.push(el(idItem(r, 'real', i), r.gatilho ?? r.etiqueta)));
  // "ordem" (lista de ids) reordena a entrada quando o roteiro pede outra sequência
  if (Array.isArray(p.ordem) && p.ordem.length) {
    const pos = new Map(p.ordem.map((id, i) => [String(id), i]));
    els = els.map((e, i) => ({ e, i })).sort((a, b) => (pos.get(a.e.id) ?? 1e6 + a.i) - (pos.get(b.e.id) ?? 1e6 + b.i)).map((x) => x.e);
  }
  return els;
}
