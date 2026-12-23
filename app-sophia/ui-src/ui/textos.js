// Todos os textos da tela, na voz da S✰phia (persona.md). Conferidos com o humanizar-pt.
export const NOME = 'S✰phia';

// Ctrl+Alt+M faz as duas coisas; a dica é uma só para o botão nos dois modos
const DICA_MAO = 'Levanta a mão e, quando eu te der a palavra, liga o microfone (Ctrl+Alt+M ou segure o botão)';

export const T = {
  // estado no título
  estado: {
    pronta: 'Pronta',
    gerando: 'Gravando a voz',
    tocando: 'Falando',
    OCIOSO: 'Pronta',
    APRESENTANDO: 'Explicando',
    MAO_LEVANTADA: 'Já vi sua mão',
    DANDO_PALAVRA: 'Sua vez',
    OUVINDO: 'Sua vez',
    RESPONDENDO: 'Respondendo',
    CHECANDO: 'Conferindo',
    RETOMANDO: 'Voltando pra aula',
    PAUSADO: 'Pausada',
    CANCELADO: 'Esperando você',
  },
  inicio: (n) => `Oi${n ? `, ${n}` : ''}! Pede uma aula no Claude, tipo "/aula juros compostos", que eu apareço aqui pra te ensinar.`,
  semGemini: 'Sem chave do Gemini: uso a voz reserva da Microsoft, e as perguntas são por escrito.',

  // barra
  pausar: 'Pausar', continuar: 'Continuar',
  mao: 'Levantar a mão', maoAtiva: 'Mão levantada',
  ptt: 'Segure pra falar', pttSolte: 'Solte quando terminar',
  escrever: 'Escrever', cancelar: 'Cancelar',
  aulas: 'Aulas', ajustes: 'Ajustes',
  dicaPausar: 'Para na hora (Ctrl+Alt+P)',
  dicaReiniciar: 'Volta pro começo da aula',
  dicaMao: DICA_MAO,
  dicaPtt: DICA_MAO,
  dicaEscrever: 'Pergunta por escrito (Ctrl+Alt+E)',
  dicaCancelar: 'Sair da aula (Ctrl+Alt+X)',

  // caixa de escrever
  caixaRotulo: 'Sua dúvida',
  caixaDica: 'Escreve aqui. Enter manda, Shift+Enter pula linha.',
  enviar: 'Enviar', fechar: 'Fechar',

  // cancelar
  cancelarPergunta: 'Tranquilo. Apago ou guardo pra depois?',
  guardarDepois: 'Guardar pra depois', apagar: 'Apagar', voltarAula: 'Voltar pra aula',
  guardei: 'Guardei. Tá lá em Aulas quando você quiser.',
  apaguei: 'Apaguei essa aula.',
  terminou: 'Fechou a aula! Dá uma revisada amanhã e de novo daqui a uma semana, que fixa.',

  // aula nova e preparo
  aulaNova: (t) => `Chegou aula nova: ${t}. Bora agora?`,
  naFila: (t) => `Chegou outra aula: ${t}. Deixei em Aulas pra depois dessa.`,
  dicaMaoEscrita: 'Ela termina a frase e você escreve a pergunta. Prefere falar? Aperte Windows + H na caixa.',
  comecar: 'Começar', depois: 'Depois',
  preparando: (f, t) => `Gravando a aula: cena ${f} de ${t}`,
  preparoFalhou: 'Não consegui gravar essa aula agora. Ela ficou guardada em Aulas: tenta de novo daqui a pouco?',

  // fila
  filaTitulo: 'Aulas guardadas',
  filaVazia: 'Nada guardado ainda. Quando você cancelar uma aula e escolher guardar, ela aparece aqui.',
  filaEstado: { nova: 'Nova', guardada: 'Parou no meio', vista: 'Já vista' },
  filaAbrir: { nova: 'Começar', guardada: 'Continuar', vista: 'Rever' },
  filaApagar: 'Apagar', filaApagarCerteza: 'Apagar mesmo?',
  filaCarregando: 'Procurando as aulas…',
  filaErro: 'Não consegui ler a lista de aulas.',

  // marcador do ponto da aula
  paramosAqui: 'Paramos aqui',

  // conversa
  liveCaiu: 'A voz caiu do meu lado. Me escreve que eu respondo.',
  micNegado: 'Não consegui abrir o microfone. Me escreve?',
  conversaFalhou: 'Deu ruim pra responder agora. Quer tentar de novo ou seguir a aula?',
  anotei: 'Anotei essa dúvida. Depois é só pedir pro Claude: "minhas dúvidas da Sophia".',
  ficouClaro: 'Ficou claro?',
  entendi: 'Entendi', explicaDeNovo: 'Explica de novo',
  respostaEntendi: 'entendi', respostaNaoEntendi: 'não entendi, explica de novo',

  // erros gerais
  audioFalhou: 'Não consegui tocar esse áudio.',

  cota: (r, t) => `expressiva ${r}/${t} hoje`,
};
