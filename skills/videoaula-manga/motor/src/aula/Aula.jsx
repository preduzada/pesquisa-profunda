import React from 'react';
import {useCurrentFrame,staticFile,Sequence} from 'remotion';import {Audio} from '@remotion/media';
import {AbsoluteFill,Marca,Grao,usePalco,v,CAI,mancha,Recorte} from '../kit';
import {CENAS} from '../kit/cenas';
/** aula = aula.json já montada por ferramentas/monta_aula.py: cenas[].de e .dur (quadros), env (energia da voz por quadro) */
const labio=(f,env)=>()=>{const e=env[f]||0,k=Math.floor(f/2);return e<.10?36:e<.32?[49,52][k%2]:e<.6?[47,50][k%2]:[48,46,53][k%3]};
const Uma=({aula,i,f})=>{const px=aula.cenas[i+1],mer=px?.entrada==='mergulho',c0=aula.cenas[i],t=f-c0.de,c=mer?{...c0,rotuloAte:c0.rotuloAte??c0.dur-13,credito:t>=c0.dur-11?null:c0.credito,planos:c0.planos?.map(p=>({...p,credito:t>=c0.dur-11?null:p.credito}))}:c0,C=CENAS[c.tipo];const ant=c.tipo==='pergunta'&&i>0?<Uma aula={aula} i={i-1} f={c.de-1}/>:null;return <C t={t} d={c.dur} c={c} boca={labio(f,aula.env)} anterior={ant}/>};
export const Aula=({aula})=>{const f=useCurrentFrame(),{w,h}=usePalco();let i=aula.cenas.findIndex(c=>f<c.de+c.dur);if(i<0)i=aula.cenas.length-1;const c=aula.cenas[i],px=aula.cenas[i+1],T=11,fim=c.de+c.dur;
 // troca por mancha de tinta (padrão) ou corte seco; a cena seguinte já nasce viva dentro da mancha
 const troca=px&&px.entrada==='tinta'&&px.tipo!=='pergunta'&&c.tipo!=='pergunta'&&f>=fim-T;const R=troca?v(f,fim-T,fim,0,1,CAI)*Math.hypot(w,h)*1.2:0,[ox,oy]=px?.origem||[.5,.5];const mg=px&&px.entrada==='mergulho'&&f>=fim-T?v(f,fim-T,fim,0,1,CAI):0;
 return <AbsoluteFill style={{background:'#07090c',overflow:'hidden'}}><AbsoluteFill style={mg?{transformOrigin:`${ox*100}% ${oy*100}%`,transform:`scale(${Math.exp(mg*Math.log(7))})`}:undefined}><Uma aula={aula} i={i} f={f}/></AbsoluteFill>{mg>.3&&<AbsoluteFill style={{opacity:Math.min(1,(mg-.3)/.6),transform:`scale(${.72+.28*mg})`}}><Uma aula={{...aula,cenas:aula.cenas.map((z,k)=>k===i+1?{...z,de:z.de-T}:z)}} i={i+1} f={f}/></AbsoluteFill>}{troca&&<><Recorte d={mancha(ox*w,oy*h,R*1.06,'a'+i,.10)}><AbsoluteFill style={{background:'#071626'}}/></Recorte><Recorte d={mancha(ox*w,oy*h,R*.97,'b'+i,.10)}><Uma aula={{...aula,cenas:aula.cenas.map((z,k)=>k===i+1?{...z,de:z.de-T}:z)}} i={i+1} f={f}/></Recorte></>}
 <Marca op={.85} sombra/><Grao/>{aula.audio&&<Audio src={staticFile(aula.audio)}/>}</AbsoluteFill>};
