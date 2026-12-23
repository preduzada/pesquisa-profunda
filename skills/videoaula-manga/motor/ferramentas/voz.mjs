// node voz.mjs <aula.json> <saida.wav> [voz] [modelo]: narração com a voz da S✰phia (concierge-6), a mesma dos demonstrativos
import fs from 'fs';import os from 'os';import path from 'path';import {pathToFileURL} from 'url';
const [,,arq,out,vozArg,modelo]=process.argv;const A=JSON.parse(fs.readFileSync(arq,'utf8')),voz=vozArg||A.voz||'pt-br-concierge-6';let dita=voz;
let k=process.env.GEMINI_API_KEY;const c=path.join(os.homedir(),'.claude/voz/chave.mjs');if(!k&&fs.existsSync(c))k=await (await import(pathToFileURL(c).href)).chaveGemini();if(!k){try{k=JSON.parse(fs.readFileSync(path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'estudo-chaves.json'),'utf8').replace(/^\uFEFF/,'')).GEMINI_API_KEY}catch{}}
if(!k){console.error('sem chave do Gemini: ligue a conta grátis (instalar.py contas gemini) ou defina GEMINI_API_KEY');process.exit(2)}
const base=A.voz_estilo||'jovem carioca, descontraída e calorosa, com sorriso na voz e ritmo de conversa entre amigos';
const F=A.cenas.filter(x=>x.fala),pal=s=>s.replace(/<[^>]+>/g,' ').trim().split(/\s+/).length,n=F.reduce((q,x)=>q+pal(x.fala),0);
// até 240 palavras vão num pedido só; aula longa vira blocos cortados entre cenas, porque depois disso o timbre começa a mudar
const LIM=+process.env.VIDEOAULA_BLOCO||240,nb=Math.ceil(n/LIM),B=[[]];let soma=0;for(const x of F){if(B.length<nb&&soma>=n/nb*B.length-pal(x.fala)/2)B.push([]);B.at(-1).push(x);soma+=pal(x.fala)}
const pede=(voz,m,f)=>fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',headers:{'x-goog-api-key':k,'Content-Type':'application/json'},body:JSON.stringify({model:m,input:[{type:'user_input',content:f.map(x=>({type:'text',text:x.fala,annotations:[{type:'speech_metadata',style:base+(x.jeito?'; '+x.jeito:'')}]}))}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:voz}]}})});
const todos=async(voz,m)=>{const o=[];for(const f of B){const r=await pede(voz,m,f),j=await r.json();if(!r.ok)return{r,j};o.push(j)}return{ok:o}};
// cota do dia no modelo principal acabou: a narração INTEIRA vai para o segundo modelo, com a mesma voz. Limite por minuto: espera e repete.
const doDia=z=>/per day/i.test(JSON.stringify(z.j)),dorme=s=>new Promise(r=>setTimeout(r,s*1000));let usado,z;
const tenta=async v=>{for(const m of modelo?[modelo]:['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts']){usado=m;z=await todos(v,m);if(!z.ok&&z.r.status===429&&!doDia(z)){console.warn('limite por minuto; espero 60 s');await dorme(+process.env.VIDEOAULA_ESPERA||60);z=await todos(v,m)}if(z.ok||![429,503].includes(z.r.status))return}};
await tenta(voz);if(!z.ok&&[400,403,404].includes(z.r.status)&&voz!=='Leda'&&!/API key/i.test(JSON.stringify(z.j))){console.warn('AVISO: voz',voz,'indisponível nesta chave; usando a voz pronta Leda');dita='Leda';await tenta('Leda')}
if(!z.ok){console.error(z.r.status,JSON.stringify(z.j).slice(0,300));process.exit(z.r.status===429?3:1)}
const W=z.ok.map(j=>{const a=(j.steps||[]).flatMap(s=>s.content||[]).filter(c=>c.type==='audio').pop();if(!a){console.error('sem áudio');process.exit(1)}return Buffer.from(a.data,'base64')});
if(W.length===1)fs.writeFileSync(out,W[0]);else{ // junta os blocos com um respiro e iguala só o volume entre eles
const le=b=>{let p=12,f;while(p<b.length-8){const id=b.toString('ascii',p,p+4),s=Math.min(b.readUInt32LE(p+4),b.length-p-8);if(id==='fmt ')f={ca:b.readUInt16LE(p+10),r:b.readUInt32LE(p+12),bits:b.readUInt16LE(p+22)};if(id==='data')return{...f,x:new Int16Array(b.buffer.slice(b.byteOffset+p+8,b.byteOffset+p+8+(s&~1)))};p+=8+s+(s&1)}throw Error('áudio sem dados')};
const P=W.map(le);if(P.some(q=>q.bits!==16||q.r!==P[0].r||q.ca!==P[0].ca))throw Error('formato de áudio inesperado');
const rms=x=>{let s=0,c=0;for(const v of x)if(Math.abs(v)>650){s+=v*v;c++}return Math.sqrt(s/Math.max(c,1))},alvo=rms(P[0].x),sil=new Int16Array(Math.round(P[0].r*.35)*P[0].ca);
const L=P.flatMap((q,i)=>{const g=Math.min(2,alvo/rms(q.x));return[...(i?[sil]:[]),i?q.x.map(v=>Math.max(-32768,Math.min(32767,v*g))):q.x]}),d=Buffer.concat(L.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))),c=Buffer.alloc(44);
c.write('RIFF');c.writeUInt32LE(36+d.length,4);c.write('WAVEfmt ',8);c.writeUInt32LE(16,16);c.writeUInt16LE(1,20);c.writeUInt16LE(P[0].ca,22);c.writeUInt32LE(P[0].r,24);c.writeUInt32LE(P[0].r*P[0].ca*2,28);c.writeUInt16LE(P[0].ca*2,32);c.writeUInt16LE(16,34);c.write('data',36);c.writeUInt32LE(d.length,40);fs.writeFileSync(out,Buffer.concat([c,d]))}
fs.writeFileSync(out.replace(/\.wav$/,'.txt'),`sintética, Gemini TTS (${dita})`);console.log('ok',out,n,'palavras',B.length,'pedido(s)',usado);
