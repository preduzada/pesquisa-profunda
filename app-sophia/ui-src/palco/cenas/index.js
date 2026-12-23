// Tipo de cena -> componente. Os 13 do "Kit da S✰phia" + titulo.
import { CenaLista, CenaPalavra, CenaPassos, CenaRecap, CenaTitulo } from './texto.jsx';
import { CenaDiagrama, CenaLinhaTempo, CenaMapaMental, CenaMetafora, CenaZoom } from './estrutura.jsx';
import { CenaCodigo, CenaNumero, CenaPergunta, CenaVersus } from './dados.jsx';

export const CENAS = {
  titulo: CenaTitulo,
  diagrama: CenaDiagrama,
  versus: CenaVersus,
  linha_tempo: CenaLinhaTempo,
  numero: CenaNumero,
  codigo: CenaCodigo,
  zoom: CenaZoom,
  metafora: CenaMetafora,
  lista: CenaLista,
  mapa_mental: CenaMapaMental,
  passos: CenaPassos,
  palavra: CenaPalavra,
  pergunta: CenaPergunta,
  recap: CenaRecap,
};
