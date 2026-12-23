import React,{createContext,useContext,useMemo} from 'react';
import {AbsoluteFill,Easing,Img,interpolate,random,staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/fonts';
const sf=f=>staticFile(f);
for(const w of ['500','600','700']) loadFont({family:'Barlow Condensed',url:sf(`fonte/barlow-condensed-latin-${w}-normal.woff2`),weight:w});
loadFont({family:'Shippori',url:sf('fonte/shippori-mincho-b1-latin-600-normal.woff2'),weight:'600'});
loadFont({family:'ShipMan',url:sf('fonte/sm-man.woff2'),weight:'600'});loadFont({family:'ShipGa',url:sf('fonte/sm-ga.woff2'),weight:'600'});
export const ROT="'Barlow Condensed',sans-serif",SERIF="Shippori,ShipMan,ShipGa,serif";
export const COR={fundo:'#0E2A47',azul:'#1F5FA8',papel:'#EFE3C8',verm:'#C8372D',tinta:'#14110F'};
export const CAM=Easing.bezier(.65,0,.35,1),ENTRA=Easing.bezier(.16,1,.3,1),CAI=Easing.bezier(.55,0,1,.45),LIN=x=>x;
export const v=(t,a,b,de,para,e=LIN)=>interpolate(t,[a,b],[de,para],{easing:e,extrapolateLeft:'clamp',extrapolateRight:'clamp'});
export const chaves=(t,ks,vs,e=LIN)=>interpolate(t,ks,vs,{easing:e,extrapolateLeft:'clamp',extrapolateRight:'clamp'});
/** desenho "em 2": arredonda o tempo */
export const em2=t=>Math.floor(t/2)*2;
export const sem=(s,a=0,b=1)=>a+random(s)*(b-a);
const PCtx=createContext(null),TCtx=createContext(null);
/** Palco: tudo mede por M (menor lado) e por pk(larga,quadrada,alta), interpolado: nada salta ao redimensionar */
export const usePalco=()=>{const c=useVideoConfig(),o=useContext(PCtx);const w=o?.w??c.width,h=o?.h??c.height,M=Math.min(w,h),rz=w/h;
 return {w,h,M,rz,pk:(a,b,c2)=>interpolate(rz,[.5625,1,1.7778],[c2,b,a],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}};
export const Palco=({w,h,children,style})=><PCtx.Provider value={{w,h}}><div style={{position:'absolute',width:w,height:h,overflow:'hidden',...style}}>{children}</div></PCtx.Provider>;
export const Tempo=({t,children})=><TCtx.Provider value={t}>{children}</TCtx.Provider>;
export const useT=()=>{const f=useCurrentFrame(),t=useContext(TCtx);return t??f};
export const Fig=({src,style,...p})=><Img src={sf(src)} style={{position:'absolute',maxWidth:'none',...style}} {...p}/>;
/** cobre o palco com foco (fx,fy) de 0 a 1 e escala s; nunca mostra borda */
export const cobre=(w,h,ar,fx,fy,s=1)=>{const iw=Math.max(w,h*ar)*s,ih=iw/ar;const l=Math.min(0,Math.max(w-iw,w/2-fx*iw)),t=Math.min(0,Math.max(h-ih,h/2-fy*ih));return{left:l,top:t,width:iw,height:ih}};
/** Clipe recortado (WebP com alfa, 12 desenhos/s). seg = segundo do clipe */
export const Clipe=({nome,n,seg,lado,x,y,ancora=[.5,1],flip,style,laco})=>{let i=Math.floor(seg*12);i=laco?((i%n)+n)%n:Math.max(0,Math.min(n-1,i));
 return <Fig src={`clipe/${nome}/${String(i).padStart(3,'0')}.webp`} style={{width:lado,height:lado,left:x-lado*ancora[0],top:y-lado*ancora[1],transform:flip?'scaleX(-1)':undefined,...style}}/>};
/** mancha de tinta: contorno irregular fechado */
export const mancha=(cx,cy,R,seed='m',rug=.12,ach=1,n=56)=>{const p=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2,k=1+rug*(Math.sin(a*3+sem(seed+1)*6)*.5+Math.sin(a*7+sem(seed+2)*6)*.32+Math.sin(a*13+sem(seed+3)*6)*.22+(sem(seed+i)-.5)*.35);p.push([cx+Math.cos(a)*R*k,cy+Math.sin(a)*R*k*ach])}
 let d=`M${((p[0][0]+p[n-1][0])/2).toFixed(1)},${((p[0][1]+p[n-1][1])/2).toFixed(1)}`;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];d+=`Q${a[0].toFixed(1)},${a[1].toFixed(1)} ${((a[0]+b[0])/2).toFixed(1)},${((a[1]+b[1])/2).toFixed(1)}`}return d+'Z'};
export const Recorte=({d,children,style})=><AbsoluteFill style={{clipPath:`path('${d}')`,...style}}>{children}</AbsoluteFill>;
export const Grao=({op=.07})=>{const f=useCurrentFrame(),k=Math.floor(f/2);return <AbsoluteFill style={{backgroundImage:`url(${sf('p/grao.png')})`,backgroundPosition:`${Math.floor(sem('gx'+k)*512)}px ${Math.floor(sem('gy'+k)*512)}px`,opacity:op,mixBlendMode:'overlay',pointerEvents:'none'}}/>};
export const Marca=({cor=COR.papel,op=.7,sombra})=>{const{M,w}=usePalco();return <div style={{position:'absolute',left:M*.06,top:M*.05,font:`600 ${M*.034}px ${ROT}`,color:cor,opacity:op,letterSpacing:'.02em',textShadow:sombra?`0 0 ${M*.012}px rgba(8,6,4,.85),0 0 ${M*.004}px rgba(8,6,4,.6)`:'none'}}>S✰phia</div>};
/** crédito obrigatório de toda mídia real */
export const Credito=({t,a,b,children,cor=COR.papel,lado='right'})=>{const{M}=usePalco();if(t<a||t>b)return null;return <div style={{position:'absolute',[lado]:M*.06,bottom:M*.042,maxWidth:'86%',textAlign:lado,font:`500 ${Math.max(11,M*.0255)}px/1.25 ${ROT}`,color:cor,opacity:Math.min(v(t,a,a+6,0,1),v(t,b-6,b,1,0))*.92,letterSpacing:'.015em',background:cor===COR.papel?'rgba(12,18,28,.72)':'rgba(239,227,200,.95)',padding:`${M*.005}px ${M*.013}px`}}>{children}</div>};
/** rótulo revelado por máscara reta */
export const Rotulo=({t,a,b,x,y,children,sub,cor=COR.papel,tam=.09,align='left'})=>{const{w,h,M}=usePalco();if(t<a||t>b)return null;const p=v(t,a,a+10,0,1,ENTRA),q=v(t,b-6,b,0,1,CAI);
 return <div style={{position:'absolute',left:align==='left'?x*w:undefined,right:align==='right'?(1-x)*w:undefined,top:y*h,textAlign:align,color:cor}}><div style={{overflow:'hidden'}}><div style={{font:`700 ${M*tam}px/1 ${ROT}`,letterSpacing:'.01em',transform:`translateY(${(1-p)*105-q*105}%)`,whiteSpace:'nowrap'}}>{children}</div></div>
 {sub&&<div style={{font:`500 ${M*.036}px/1.3 ${ROT}`,marginTop:M*.008,opacity:v(t,a+8,a+14,0,1)*(1-q),whiteSpace:'nowrap'}}>{sub}</div>}</div>};
/** o único campo de pergunta do filme: linha de tinta e cursor em pincelada */
export const Campo=({texto='',y=.82,op=1,cor=COR.papel,t=0,pisca=true,parado,cur=1,larg,x,tam=.066})=>{const{w,h,M}=usePalco();const W=larg??Math.min(w*.88,M*1.34),fs=Math.min(M*tam,W/(Math.max(texto.length,30)*.435)),x0=x??(w-W)/2,on=!pisca||Math.floor(t/15)%2===0||!parado;
 return <div style={{position:'absolute',left:x0,top:y*h-fs*1.25,width:W,opacity:op,color:cor}}><div style={{font:`600 ${fs}px/1.2 ${ROT}`,whiteSpace:'pre',display:'flex',alignItems:'center'}}>{texto}<svg width={fs*.34} height={fs*1.02} viewBox="0 0 34 100" style={{marginLeft:fs*.07,opacity:on?cur:0,overflow:'visible'}}><path d="M9 3C14 0 25 1 27 6 28 30 24 66 25 94 20 101 10 99 7 95 9 66 6 32 9 3Z" fill={cor}/></svg></div>
 <svg width={W} height={M*.014} viewBox="0 0 1000 14" preserveAspectRatio="none" style={{display:'block',marginTop:fs*.06}}><path d="M0 6C120 3 260 5 420 4 640 2 820 6 1000 5L1000 8C860 11 700 8 520 10 340 11 140 9 0 9Z" fill={cor}/></svg></div>};
export const digita=(txt,t,a,cpq=1.4,seed='d')=>{let q=a,i=0;while(i<txt.length&&q<=t){q+=cpq*(.6+sem(seed+i)*.8);i++}return txt.slice(0,t<a?0:i)};
/** homografia: quadrado unitário W×H -> 4 cantos (TL,TR,BR,BL) em px => matrix3d */
export const homo=(W,H,[a,b,c,d])=>{const[x0,y0]=a,[x1,y1]=b,[x2,y2]=c,[x3,y3]=d,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/D,k=(dx1*dy3-dx3*dy1)/D;
 const m=[x1-x0+g*x1,x3-x0+k*x3,x0,y1-y0+g*y1,y3-y0+k*y3,y0,g,k];return{css:`matrix3d(${[m[0]/W,m[3]/W,0,m[6]/W,m[1]/H,m[4]/H,0,m[7]/H,0,0,1,0,m[2],m[5],0,1].map(z=>+z.toFixed(8)).join(',')})`,pt:(u,q)=>{const z=m[6]*u+m[7]*q+1;return[(m[0]*u+m[1]*q+m[2])/z,(m[3]*u+m[4]*q+m[5])/z]}}};
export {AbsoluteFill,sf,random};
