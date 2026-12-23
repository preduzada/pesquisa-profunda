// Tokens de motion e visual do palco. Nenhum número solto nas cenas: tudo sai daqui.
// Fontes: agente-motion.md ("Kit da S✰phia", Parte 4) e agente-design.md (guia de estilo).

export const FPS = 30;

// Tamanho da composição (16:9). O Player escala para caber na área do palco.
export const LARGURA = 1280;
export const ALTURA = 720;

// Curvas cubic-bezier (x1, y1, x2, y2). 3 curvas + 1 expressiva.
export const CURVAS = {
  saida: [0.16, 1, 0.3, 1],        // entrada de elementos (ease-out)
  entrada: [0.6, 0, 0.9, 0.35],    // saída acelerando (ease-in)
  pop: [0.18, 1.28, 0.32, 1],      // pop com overshoot 8–15%
  pan: [0.42, 0, 0.18, 1],         // câmera lenta / zoom
  corte: [0.55, 0, 0.25, 1],       // corte diagonal e pincelada: arranca e freia seco
  assenta: [0, 0, 0.2, 1],         // entrada em corte seco, já em movimento
  sair: [0.4, 0, 1, 1],
  crava: [0.6, 0, 0.95, 0.55],     // contagem: arranca devagar e bate no valor junto com a palavra
};

// Molas do Remotion.
export const MOLAS = {
  calma: { damping: 200 },                          // sem quique
  pop: { damping: 14, stiffness: 140, mass: 0.8 },  // cartão que salta
};

// Durações em quadros (30 fps).
export const Q = {
  entrada: 14,      // nó, painel, item
  entradaCurta: 10, // bolinha, número final
  saida: 7,         // metade da entrada
  stagger: 4,
  seta: 15,         // traço da seta (stroke-dashoffset)
  destaque: 10,     // marcador, risco
  contagem: 15,     // count-up do número
  zoom: 39,         // câmera de lupa
  zoomVolta: 20,
  antecipa: 3,      // o elemento chega 3 quadros ANTES da palavra
  tagAntes: 3,      // tag do avatar dispara ~100 ms antes
  cenaFade: 6,      // entrada da cena inteira
  reduz: 3,         // 83 ms: único movimento com prefers-reduced-motion
  minimoCena: 30,   // cena sem áudio dura pelo menos 1 s
  derivaFim: 1.04,  // câmera: escala 1,00 -> 1,04 ao longo da cena
  batida: 10,       // punch-in da câmera a cada {mostra} (mola curta)
  batidaMax: 105,   // 3,5 s sem nada novo: a câmera muda de plano sozinha (nenhum intervalo > 4 s parado)
};

// Punch-in da câmera: plano fechado (1,08) quando um elemento entra, plano aberto (1,00) na fala seguinte.
export const PUNCH = 1.08; // origem no meio: conteúdo entre y 27 e 693 e x 60 e 1220 continua no quadro (com o pan de ±14 px)

// Opacidade dos elementos já explicados (sinalização: o atual em 100%).
export const APAGADO = 0.45;
export const APAGADO_DIAGRAMA = 0.55;

// Paleta Frutiger Aero / Luna com a luz baixa (mesma pele de ui/app.css). Nada de branco puro, nada de roxo.
// - tela/tinta: folha do Paint em azul-acinzentado médio (luminância 0,43) e tinta azul-noite.
// - azul, gramaSombra, perigo: tons fundos. Servem de texto sobre a tela e de faixa com COR.tela por cima.
// - ceuClaro, gramaLuz, ambarClaro, ambar, face: superfícies médias, com COR.tinta por cima.
// - ceu, agua, grama, castanho: preenchimento de desenho, sempre com contorno em tinta.
// Contraste conferido em ui-src/ui/ui.test.mjs.
export const COR = {
  tela: '#9FB2C4',       // folha de desenho do Paint
  tinta: '#0A1728',      // contorno e texto
  tintaSuave: '#23354C',
  azul: '#0A3A94',       // acento: azul Luna fundo
  azulClaro: '#1650A8',
  azulBase: '#08307C',
  ceu: '#4F86B8',
  ceuClaro: '#7FA8CC',
  agua: '#3E93AB',
  grama: '#4F8C30',
  gramaLuz: '#7FA65A',   // resposta certa
  gramaSombra: '#184C10',// verde de texto e de faixa
  ambar: '#D89A2B',      // destaque
  ambarClaro: '#C2A263', // linha marcada, aviso
  marca: 'rgba(226, 160, 40, .62)', // traço do marcador atrás da tinta
  perigo: '#82190E',     // risco, erro
  face: '#8BA0B5',       // face da janela do Paint
  bordaLuna: '#002E5C',  // contorno das janelas
  castanho: '#7A573A',
  area: '#5C7388',       // área de trabalho do Paint (atrás da folha)
  claro: '#E6EEF6',      // texto sobre a barra Luna
  // barra de título Luna (igual à do app, ui/app.css)
  lunaTopo: '#1F6AE0',
  luna: '#0054E3',
  lunaCorte: '#004FD4',
  lunaBase: '#003FAE',
  biselClaro: '#B4C6D6', // lado iluminado do relevo do Paint
  biselEscuro: '#4A6076',// lado na sombra
  // --- redesenho das cenas (vídeos de referência do aluno, 19/12) ---
  noite: '#12233A',      // fundo de cena-impacto (céu da noite, azul fundo; nunca preto)
  noiteLuz: '#1E3A5C',   // brilho no centro da noite
  giz: '#E8EEF4',        // letra clara das manchetes e legendas (não é branco puro)
  impacto: '#FFC93C',    // amarelo de impacto: palavra-chave, kicker, número herói
  alerta: '#F0553B',     // vermelho de impacto em manchete (perigo, mito, falta)
  certo: '#6CCB4A',      // verde de impacto em manchete (acerto, fato)
  fluxo: '#7EC8F0',      // setas de fluxo (azul-céu claro com contorno em tinta)
  fluxoEscuro: '#1F5F94',
  pele: '#F2C9A0',       // pele dos bonequinhos
  cozinhaParede: '#5E8A9E',
  cozinhaAzulejo: '#6F9AAE',
  madeira: '#A8743F',
  madeiraEscura: '#7A5230',
  placa: '#2F6B4A',      // placa de circuito
  placaLuz: '#3F8A60',
  cortica: '#B08556',
  papel: '#F3E6C9',      // papel de mangá: tira, borda dos recortes, balão (creme, não branco)
};

// Luminância relativa e contraste (WCAG 2.x) de cores #rrggbb.
export function luminancia(hex) {
  const n = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!n) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(n[1].slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
  const x = luminancia(a), y = luminancia(b);
  if (x == null || y == null) return null;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// Cor de texto que dá para ler sobre o fundo: a preferida, se passar de 4,5:1; senão a melhor entre tinta e claro.
export function textoSobre(fundo, preferida = COR.tinta) {
  const c = contraste(preferida, fundo);
  if (c == null || c >= 4.5) return preferida;
  return contraste(COR.tinta, fundo) >= contraste(COR.claro, fundo) ? COR.tinta : COR.claro;
}

// As 8 cores mostradas na caixa de cores do Paint (é a paleta real da aula).
export const CAIXA_DE_CORES = [COR.tinta, COR.tela, COR.azul, COR.ceu, COR.agua, COR.grama, COR.ambar, COR.perigo];

export const FONTE = '"Nunito Sans", Hind, "Segoe UI", Tahoma, sans-serif';
// Letra de capa e de rótulo: condensada e pesada, como manchete de jornal e capa de mangá (OFL, em ui/fontes).
export const DISPLAY = 'Anton, "Nunito Sans", Impact, "Arial Narrow", sans-serif';
export const FONTE_MONO = '"JetBrains Mono", Consolas, "Courier New", monospace';

// Tipografia dentro da composição (px da composição 1280×720). O piso vale na TELA: tamanho × escala do palco ≥ 16 px.
// No palco cheio a tela tem ~700 px de largura (escala ~0,55): 34 vira ~19 px. Nada abaixo de TXT.minimo.
export const TXT = {
  heroi: 96,
  titulo: 64,
  secao: 46,
  corpo: 38,
  rotulo: 36,
  tira: 46,      // rótulo em tira de papel (Anton é estreita: 46 ocupa a largura de 36 da fonte comum)
  minimo: 34,
};

// Manchete em dois níveis (vídeos de referência): kicker pequeno em caixa alta + palavra-chave enorme e pesada.
export const MANCHETE = {
  kicker: 44,        // ~40% da palavra (≥ 20 px na tela)
  palavra: 128,      // palavra-chave (1 a 3 palavras)
  palavraLonga: 100,  // quando passa de ~12 letras
  contorno: 12,      // contorno escuro da palavra (px da composição, metade fica por fora)
  contornoKicker: 7,
  peso: 400,
  topo: 46,          // distância do topo da composição
};

// Traço "cartoon chapado" (contorno grosso dos desenhos e objetos).
export const TRACO_GROSSO = 6;

// Ponte entre cenas (corte diagonal de quadro de mangá). Só quando há silêncio antes do corte.
export const PONTE = 9;

// Legenda (DOM, fora da escala do Player): tamanho real em px de tela.
export const LEGENDA = {
  tamanho: 28,        // poucas palavras por vez: letra maior, como nos vídeos curtos
  chave: 32,         // palavra-chave da fala (conceitos)
  maxPalavras: 4,     // estilo dos vídeos curtos: 2 a 4 palavras por vez (redundância de Mayer: texto na tela não repete a fala inteira)
  alvoPalavras: 3,
  quebraSilencioMs: 300,
};

export const MARGEM = 60;    // margem segura da composição
export const TRACO = 4;      // espessura do contorno "Paint"

// Pausa na mão levantada: no máximo ~6 s até a próxima parada.
export const MAO_MAX_S = 6;
