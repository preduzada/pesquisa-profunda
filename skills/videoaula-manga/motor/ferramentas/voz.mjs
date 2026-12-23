// node voz.mjs <aula.json> <saida.wav> [voz] [modelo]: narração inteira num pedido (até ~250 palavras; acima disso divida, o timbre pode mudar perto da palavra 300)
import fs from 'fs';import os from 'os';import path from 'path';import {pathToFileURL} from 'url';
const [,,arq,out,voz=process.env.VIDEOAULA_VOZ||'pt-br-concierge-6',modelo]=process.argv;const A=JSON.parse(fs.readFileSync(arq,'utf8'));
let k=process.env.GEMINI_API_KEY;const c=path.join(os.homedir(),'.claude/voz/chave.mjs');if(!k&&fs.existsSync(c))k=await (await import(pathToFileURL(c).href)).chaveGemini();if(!k){try{k=JSON.parse(fs.readFileSync(path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'estudo-chaves.json'),'utf8').replace(/^\uFEFF/,'')).GEMINI_API_KEY}catch{}}
if(!k){console.error('sem chave do Gemini: ligue a conta grátis (instalar.py contas gemini) ou defina GEMINI_API_KEY');process.exit(2)}
const base=A.voz_estilo||'jovem carioca, descontraída e calorosa, com sorriso na voz e ritmo de conversa entre amigos';
const F=A.cenas.filter(x=>x.fala);const n=F.map(x=>x.fala).join(' ').split(/\s+/).length;if(n>260)console.warn('AVISO:',n,'palavras; acima de ~260 o timbre pode mudar');
const content=F.map(x=>({type:'text',text:x.fala,annotations:[{type:'speech_metadata',style:base+(x.jeito?'; '+x.jeito:'')}]}));
const pede=(voz,m)=>fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',headers:{'x-goog-api-key':k,'Content-Type':'application/json'},body:JSON.stringify({model:m,input:[{type:'user_input',content}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:voz}]}})});
// cota do modelo principal acabou: a narração INTEIRA vai para o segundo modelo, com a mesma voz
let usado=modelo||'gemini-3.8-flash-tts',r=await pede(voz,usado);if([429,503].includes(r.status)&&!modelo){usado='gemini-3.8-flash-lite-tts';r=await pede(voz,usado)}
if([400,403,404].includes(r.status)&&voz!=='Leda'){console.warn('AVISO: voz',voz,'indisponível nesta chave; usando a voz pronta Leda');r=await pede('Leda',usado)}
const j=await r.json();
if(!r.ok){console.error(r.status,JSON.stringify(j).slice(0,300));process.exit(r.status===429?3:1)}
const a=(j.steps||[]).flatMap(s=>s.content||[]).filter(c=>c.type==='audio').pop();if(!a){console.error('sem áudio');process.exit(1)}fs.writeFileSync(out,Buffer.from(a.data,'base64'));console.log('ok',out,n,'palavras',usado);
