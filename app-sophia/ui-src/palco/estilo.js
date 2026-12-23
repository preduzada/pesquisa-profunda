// CSS do palco ("Paint do Windows XP"), injetado uma vez num <style> (a CSP permite style inline).
// Medidas Luna escaladas para letra de 16 px (agente-design.md); pele Luna com a luz baixa (tokens.js).
import { COR, FONTE, LEGENDA } from './tokens.js';

const CSS = `
.palco{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;box-sizing:border-box;
  font-family:${FONTE};font-size:16px;color:${COR.tinta};background:${COR.face}}
.palco--moldura{border:3px solid ${COR.luna};border-top:0;border-radius:8px 8px 0 0;box-shadow:0 0 0 1px ${COR.bordaLuna},0 8px 24px rgba(6,24,52,.45),0 2px 4px rgba(6,24,52,.35);overflow:hidden}
.palco-titulo{flex:none;height:32px;display:flex;align-items:center;gap:8px;padding:0 8px;color:${COR.claro};font-weight:700;font-size:16px;
  background:linear-gradient(${COR.lunaTopo} 0,#0a59de 8%,${COR.luna} 40%,${COR.lunaCorte} 86%,${COR.lunaBase});text-shadow:1px 1px 0 #001c66;
  box-shadow:inset 0 1px 0 rgba(150,195,250,.55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.palco-corpo{flex:1;display:flex;min-height:0;border-top:1px solid ${COR.bordaLuna}}
.palco-ferramentas{flex:none;width:52px;padding:8px 6px;display:grid;grid-template-columns:1fr;align-content:start;gap:4px;
  border-right:1px solid ${COR.biselEscuro};box-shadow:inset -1px 0 0 ${COR.biselClaro}}
.palco-ferramenta{width:38px;height:34px;display:flex;align-items:center;justify-content:center;border:1px solid transparent}
.palco-ferramenta--ativa{border-color:${COR.biselEscuro} ${COR.biselClaro} ${COR.biselClaro} ${COR.biselEscuro};background:${COR.tela}}
.palco-area{position:relative;flex:1;min-width:0;min-height:0;background:${COR.area};display:flex;flex-direction:column;
  align-items:flex-start;padding:12px;gap:10px;overflow:hidden}
.palco-tela{position:relative;flex:none;background:${COR.tela};box-shadow:1px 1px 0 #22364b,0 3px 8px rgba(6,24,52,.35)}
.palco-alca{position:absolute;width:6px;height:6px;background:${COR.azul};border:1px solid ${COR.tela}}
.palco-crt{position:absolute;inset:0;pointer-events:none;z-index:3;
  background:repeating-linear-gradient(to bottom,rgba(10,23,40,.10) 0 1px,transparent 1px 3px),
  radial-gradient(ellipse at center,transparent 70%,rgba(10,23,40,.22) 100%);mix-blend-mode:multiply}
.palco-faixa{position:relative;flex:none;max-width:100%}
.palco-legenda{flex:none;max-width:100%;box-sizing:border-box;min-height:44px;padding:6px 14px;background:${COR.noite};border:2px solid ${COR.tinta};border-radius:6px;
  box-shadow:0 3px 0 ${COR.tinta};font-size:${LEGENDA.tamanho}px;line-height:1.3;font-weight:900;display:block;word-spacing:.14em;text-align:center}
.palco-legenda:empty{visibility:hidden}
/* futura: #B8C6D6 sobre a noite (> 8:1); dita: giz; ativa: giz com sublinhado giz e leve aumento; chave: amarelo cheio */
.palco-palavra{color:#B8C6D6;display:inline-block;transform-origin:50% 70%;transition:color 167ms cubic-bezier(0,0,0,1),transform 120ms cubic-bezier(0,0,0,1)}
.palco-palavra--dita{color:${COR.giz}}
.palco-palavra--ativa{color:${COR.giz};transform:scale(1.05);text-decoration:underline;text-decoration-color:${COR.giz};text-decoration-thickness:3px;text-underline-offset:5px}
.palco-palavra--chave{font-size:${LEGENDA.chave}px;font-weight:900;color:${COR.impacto};text-transform:uppercase;letter-spacing:.01em}
.palco-palavra--chave.palco-palavra--ativa{color:${COR.impacto}}
.palco-rodape{flex:none;display:flex;align-items:center;gap:12px;padding:6px 10px;border-top:1px solid ${COR.biselClaro};box-shadow:0 -1px 0 ${COR.biselEscuro}}
.palco-cores{display:flex;gap:2px;align-items:center}
.palco-cor{width:18px;height:18px;border:1px solid;border-color:${COR.biselEscuro} ${COR.biselClaro} ${COR.biselClaro} ${COR.biselEscuro}}
.palco-cor-atual{width:30px;height:30px;margin-right:6px;border:1px solid;border-color:${COR.biselEscuro} ${COR.biselClaro} ${COR.biselClaro} ${COR.biselEscuro};position:relative;background:${COR.tela}}
.palco-status{margin-left:auto;display:flex;gap:0;font-size:16px}
.palco-status>span{padding:2px 12px;border:1px solid;border-color:${COR.biselEscuro} ${COR.biselClaro} ${COR.biselClaro} ${COR.biselEscuro};min-width:80px;text-align:center;color:${COR.tintaSuave}}
.palco-erro{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:18px;padding:24px;text-align:center;background:${COR.tela}}
/* palco cheio: só a barra de título fina do Paint; o status (cena e tempo) mora nela, à direita */
.palco--cheio .palco-titulo{height:30px;padding-right:6px}
.palco-titulo-nome{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.palco--cheio .palco-status{margin-left:8px;flex:none}
.palco--cheio .palco-status>span{border:0;border-left:1px solid rgba(214,230,242,.35);color:${COR.claro};font-weight:600;min-width:0;padding:0 10px;text-shadow:1px 1px 0 #001c66}
.palco--cheio .palco-area{padding:10px 12px 10px 12px;gap:8px}
@media (prefers-reduced-motion: reduce){.palco-palavra{transition:none}.palco-palavra--ativa{transform:none}.palco-crt{display:none}}
.palco--reduz .palco-palavra{transition:none}
.palco--reduz .palco-palavra--ativa{transform:none}
`;

export function injetarEstilo() {
  if (typeof document === 'undefined' || document.getElementById('palco-estilo')) return;
  const el = document.createElement('style');
  el.id = 'palco-estilo';
  el.textContent = CSS;
  document.head.appendChild(el);
}
