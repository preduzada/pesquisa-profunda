// Ícones recortados em traço de anime (sophia/presets/icones). O contorno de tinta e a borda de papel já vêm na arte;
// aqui só entram o estado (cor, apagado, silhueta, clarão) e a sombra dura.
// Os nomes antigos de "desenho" (bancada, cpu, check...) continuam valendo: apontam para um ícone.
import { createContext, useContext } from 'react';
import { Img } from 'remotion';
import { COR } from './tokens.js';
import { NOMES_ICONES, proporcaoDoIcone, urlDoIcone } from './cenas/cenario.jsx';

export const APELIDOS = {
  bancada: 'cesta', mercado: 'barraca', cpu: 'chip', cache: 'gaveteiro', ram: 'memoria-ram', ssd: 'disco', navegador: 'notebook', foto: 'camera', check: 'certo', x: 'errado',
  globo: 'globo-terrestre', pacote: 'caixa-papelao', caixa: 'caixa-papelao', carrinho: 'carrinho-compras', boneco: 'pessoa', 'boneco-feliz': 'rosto-feliz', 'boneco-cansado': 'rosto-triste',
  'boneco-surpreso': 'rosto-surpreso', 'boneco-bravo': 'rosto-bravo', 'cerebro-azul': 'cerebro',
};
const TEM = new Set(NOMES_ICONES);
export const iconeDe = (nome) => (TEM.has(nome) ? nome : TEM.has(APELIDOS[nome]) ? APELIDOS[nome] : null);

// Estado do visual, herdado por tudo que estiver dentro: {modo: 'cor'|'silhueta'|'clarao', mudo: 0..1}
export const EstadoVisual = createContext({ modo: 'cor', mudo: 0 });
export function filtroDoEstado({ modo, mudo = 0 }, k = 6) {
  const papel = COR.papel;
  if (modo === 'silhueta') return `brightness(0) drop-shadow(3px 0 0 ${papel}) drop-shadow(-3px 0 0 ${papel}) drop-shadow(0 3px 0 ${papel}) drop-shadow(0 -3px 0 ${papel})`;
  if (modo === 'clarao') return `brightness(0) invert(1) sepia(.25) drop-shadow(0 ${k}px 0 ${COR.tinta})`;
  const cinza = mudo > 0.01 ? `saturate(${(1 - 0.5 * mudo).toFixed(2)}) brightness(${(1 - 0.2 * mudo).toFixed(2)}) ` : '';
  return `${cinza}drop-shadow(${Math.round(k * 0.6)}px ${k}px 0 rgba(10,14,26,.85))`;
}

export function Icone({ nome, tamanho = 160, reserva = null, style }) {
  const estado = useContext(EstadoVisual);
  const n = iconeDe(nome) || iconeDe(reserva) || 'quebra-cabeca';
  const url = urlDoIcone(n);
  if (!url) return <div style={{ width: tamanho, height: tamanho, ...style }} />;
  const r = proporcaoDoIcone(n);
  // objeto comprido (martelo, chave) ganha um pouco mais de largura para pesar igual aos outros
  const cab = tamanho * (r > 1.6 ? 1.18 : 1);
  const w = r >= 1 ? cab : tamanho * r, h = r >= 1 ? cab / r : tamanho;
  return (
    <div style={{ width: tamanho, height: tamanho, display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      <Img src={url} alt="" style={{ width: w, height: h, flex: 'none', objectFit: 'contain', filter: filtroDoEstado(estado, Math.max(2, Math.round(tamanho / 38))) }} />
    </div>
  );
}
export const Desenho = Icone;
