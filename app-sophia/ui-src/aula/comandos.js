// Comandos de voz/texto durante a aula: "pausa", "volta", "repete", "guarda pra depois", "limpa".
// Só vale fala curta (até 6 palavras), para não disparar no meio de uma pergunta de verdade.

export function normalizar(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ordem importa: o mais específico primeiro
const REGRAS = [
  // marcas na tela: "limpa", "tira isso" (Esc faz o mesmo)
  ['limpar', /^(?:(?:ok|beleza|pode) )?(?:limpa|limpar|tira|apaga)(?: (?:isso|isso ai|a tela|as marcas|os riscos|o desenho|o risco|a marca))?(?: (?:por favor|pf|pfv))?$/],
  ['guardar', /^(?:(?:entao|ah|ok|beleza) )?(?:guarda|guardar|deixa)(?: (?:isso|a aula|essa aula|ai))? (?:pra|para) depois(?: (?:por favor|pf|pfv))?$/],
  ['guardar', /^guarda (?:a aula|essa aula)$/],
  ['voltar_trecho', /^(?:volta|voltar|volta ai) (?:um pouco|um pouquinho|um trecho|uma|um|atras|la atras|pra tras|a ultima|a ultima parte)$/],
  ['repete', /^(?:repete|repetir|repete ai|repete isso|repete essa|repete essa parte|fala de novo|de novo|mais uma vez)(?: (?:por favor|pf|pfv))?$/],
  ['pausa', /^(?:pausa|pausar|pausa ai|pera|pera ai|perai|espera|espera ai|para ai|segura ai)(?: (?:um pouco|um pouquinho|por favor|pf))?$/],
  ['continua', /^(?:(?:ok|beleza|entendi|ta|pronto) )?(?:volta|pode voltar|voltar|continua|continuar|pode continuar|segue|pode seguir|bora|vai|pode ir)(?: (?:pra aula|a aula|por favor|pf))?$/],
];

export function lerComando(texto) {
  const n = normalizar(texto);
  if (!n || n.split(' ').length > 6) return null;
  for (const [cmd, re] of REGRAS) if (re.test(n)) return cmd;
  return null;
}
