// Página de prova visual do palco (carregada numa janela escondida pelo render-prova.cjs).
import { createRoot } from 'react-dom/client';
import { useRef, useEffect } from 'react';
import { Palco, prepararSemAudio } from '../index.jsx';
import cache from '../../../aulas/exemplo-cache.json';
import tipos from './aula-todos-tipos.json';
import primeira from '../../../aulas/primeira-aula/aula.json';
import marketing from '../../../aulas/marketing-1.json';
import presets from '../../../sophia/presets/presets.json';
import { registrarFundos } from '../cenas/cenario.jsx';

// fundos prontos: a pasta vem do render-prova (esbuild define); sem ela, só a cor do lugar
// eslint-disable-next-line no-undef
if (typeof __PRESETS_BASE__ !== 'undefined') registrarFundos(presets.fundos || {}, __PRESETS_BASE__);

const aulas = { cache, tipos, primeira, marketing };
// eslint-disable-next-line no-undef
const AULAS = typeof __AULAS_BASE__ !== 'undefined' ? __AULAS_BASE__ : '';
const nome = (location.hash || '#cache').slice(1);
const prep = prepararSemAudio(aulas[nome] || cache, nome === 'primeira' ? `${AULAS}primeira-aula/` : '');

function App() {
  const ref = useRef(null);
  useEffect(() => { window.__palco = ref.current; }, []);
  return (
    <div style={{ width: '100vw', height: '100vh', padding: 12, boxSizing: 'border-box', background: '#5a9bd5' }}>
      <Palco ref={ref} preparada={prep} reduzMovimento={location.search.includes('reduz')} crt={location.search.includes('crt')}
        onPronto={(info) => { window.__info = info; window.__pronto = true; }}
        onTag={(tag) => { (window.__tags ||= []).push(tag); }} />
    </div>
  );
}

createRoot(document.getElementById('raiz')).render(<App />);
