// Cenário de cada cena: um dos 29 lugares em traço de anime (sophia/presets/fundos), vivo (../fundo-vivo.js), ou uma
// imagem da pasta da aula. O lugar é escolhido pelo assunto; nunca é enfeite.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Img, useVideoConfig } from 'remotion';
import { COR } from '../tokens.js';
import { desenharFundo, prepararFundo } from '../fundo-vivo.js';
import presets from '../../../sophia/presets/presets.json';

// Nomes curtos antigos do campo "cenario" -> fundo
export const CENARIOS = { ceu: 'colina', noite: 'espaco', cozinha: 'cozinha', mesa: 'mesa-noite', placa: 'dentro-pc', quadro: 'papel-quadriculado', estrada: 'rua-cidade' };
export const NOMES_CENARIOS = Object.keys(CENARIOS);

let BASE_PRESETS = '';
// Quem conhece a pasta do app chama registrarFundos(presets.fundos, base).
export function registrarFundos(mapa, base = '') { if (base) BASE_PRESETS = base; return Object.keys(mapa || {}).length; }
export function urlDoPreset(arquivo) {
  if (!arquivo || !BASE_PRESETS) return null;
  try { return new URL(arquivo, BASE_PRESETS).href; } catch { return null; }
}
export const nomeDoFundo = (nome) => (presets.fundos?.[nome] ? nome : CENARIOS[nome] || null);
export const urlDoFundo = (nome) => urlDoPreset(presets.fundos?.[nomeDoFundo(nome)]?.arquivo);
export const NOMES_ICONES = Object.keys(presets.icones || {});
export const urlDoIcone = (nome) => urlDoPreset(presets.icones?.[nome]?.arquivo);
export const molduraPorNome = (nome) => presets.molduras?.[nome] || null;
export const proporcaoDoIcone = (nome) => { const ic = presets.icones?.[nome]; return ic ? ic.w / ic.h : 1; };

// Letra clara lê em cima; o pé escuro segura as tiras. Discreto de propósito: o cenário já vem com luz e sombra.
export function TratamentoFundo({ calma = 0 }) {
  return (<>
    <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(to bottom, rgba(10,14,26,.46) 0%, rgba(10,14,26,.12) 28%, rgba(10,14,26,0) 46%, rgba(10,14,26,.2) 100%)` }} />
    {calma > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(10,14,26,${(0.13 * calma).toFixed(3)})` }} />}
  </>);
}

function Vivo({ url, prof, vivo, frame, fps, k, entrada, calma, semente }) {
  const ref = useRef(null);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    let vale = true;
    if (prepararFundo(url, prof, () => vale && setPronto((n) => n || Date.now()))) setPronto((n) => n || Date.now());
    return () => { vale = false; };
  }, [url, prof]);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    // a textura pode ter saído da memória (só 5 lugares ficam): pede de novo e redesenha quando chegar
    const ok = prepararFundo(url, prof, () => setPronto(Date.now())) && desenharFundo(c.getContext('2d'), url, { t: frame / fps, k, entrada, calma, vivo, semente });
    if (ok) c.style.visibility = 'visible';
  }, [url, prof, vivo, frame, fps, k, entrada, calma, semente, pronto]);
  return <canvas ref={ref} width={1600} height={900} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', visibility: 'hidden' }} />;
}

// nome: "cenario" da cena; fundo: nome de preset ou URL de imagem. t = 0..1 na cena; frame = quadro da cena;
// calma 0..1: o lugar sai de foco e escurece enquanto algo é mostrado na frente.
export function Cenario({ nome = 'ceu', fundo = null, t = 0, frame = 0, entrada = 1, calma = 0, semente = 0, reduz = false }) {
  const { fps } = useVideoConfig();
  const n = nomeDoFundo(fundo) || (fundo && /[./\\]/.test(String(fundo)) ? null : nomeDoFundo(nome));
  const p = n ? presets.fundos[n] : null;
  const url = p ? urlDoPreset(p.arquivo) : fundo ? String(fundo) : null;
  const zoom = 1.03 + (reduz ? 0 : 0.05 * t + 0.08 * (1 - entrada));
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: p?.cor_media || COR.noite }}>
      {url && <Img src={url} onError={() => {}} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />}
      {p && url && <Vivo url={url} prof={url.replace(/\.jpg$/, '.prof.jpg')} vivo={reduz ? { forca: 0, camera: 0 } : p.vivo} frame={reduz ? 0 : frame} fps={fps} k={reduz ? 0.5 : t} entrada={reduz ? 1 : entrada} calma={calma} semente={semente} />}
      <TratamentoFundo calma={calma} />
    </div>
  );
}
