// Fundo vivo: o cenário de anime ganha profundidade (mapa .prof.jpg), clima do próprio lugar e partes que balançam.
// Um único contexto WebGL2 para o app inteiro (o Remotion monta várias cenas ao mesmo tempo); cada cena copia o
// resultado para a sua tela 2D. Sem WebGL2 ou sem o mapa, quem chama fica com a imagem parada (mesmo enquadramento).
// Movimento: câmera contínua (30/s); clima e balanço "em 2" (12 desenhos por segundo), como no anime de TV.
const L = 1600, A = 900;
export const CLIMAS = { nada: 0, poeira: 1, chuva: 2, folhas: 3, bolhas: 4, vapor: 5, brasa: 6, estrelas: 7, celulas: 8, borrifo: 9 };

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; uv.y = 1.-uv.y; gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 cor;
uniform sampler2D img, prof;
uniform float t, forca, calma, empurra;
uniform int clima;
uniform vec2 cam;
uniform vec4 reg;             // região do clima (x0,y0,x1,y1)
uniform vec4 bal[3]; uniform float balA[3];
uniform vec4 luz[3];          // x, y, raio, quanto pulsa
const float R = ${(L / A).toFixed(5)};
float h1(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
vec2 h2(vec2 p){ float n = h1(p); return vec2(n, h1(p+n+7.1)); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
float borda(vec2 u, vec4 r, float s){ vec2 a = smoothstep(r.xy, r.xy+s, u)*(1.-smoothstep(r.zw-s, r.zw, u)); return a.x*a.y; }
mat2 gira(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
// partícula em grade: devolve a posição local (em alturas de tela) dentro da célula e um número por célula
vec3 cel(vec2 p, float n, vec2 vel, float s){ p = p*n + vel*t; vec2 i = floor(p); vec2 o = h2(i+s)*.6+.2; return vec3((fract(p)-o)/n, h1(i+s*3.7)); }
void main(){
  float T = floor(t*12.)/12.;                         // tempo "em 2"
  vec2 u = uv;
  // câmera: o que está perto anda e cresce mais que o fundo
  float d = texture(prof, u).r;
  for(int i=0;i<4;i++){ float z = empurra*(.35+d); vec2 c = vec2(.5,.52); u = c+(uv-c)/(1.03+z) + cam*(d-.35); d = texture(prof, u).r; }
  // balanço de capim, folha e cortina: vento passa em onda, preso embaixo
  for(int i=0;i<3;i++) if(balA[i] != 0.){
    float m = borda(u, bal[i], .035); float on = ruido(vec2(u.x*5.-T*.9, u.y*3.+float(i)*9.))-.5;
    float v = smoothstep(bal[i].y, bal[i].w, u.y), f = m*(balA[i] > 0. ? 1.-.85*v : .1+.9*v), a = abs(balA[i]); // > 0 preso embaixo (capim); < 0 preso em cima (cortina)
    u.x += on*a*f; u.y += on*a*.25*f; }
  if(clima==4) u += vec2(sin(u.y*22.+T*1.5), cos(u.x*17.+T*1.2))*.0011*(1.-d);
  // foco: quando ela mostra algo, o fundo sai de foco e perde um pouco de cor
  float lod = calma*(1.6+1.2*abs(d-.25));
  vec3 c = calma < .01 ? texture(img,u).rgb : ((textureLod(img,u+vec2(.0016,.0009)*calma*2.,lod).rgb + textureLod(img,u-vec2(.0016,.0009)*calma*2.,lod).rgb
    + textureLod(img,u+vec2(-.0009,.0016)*calma*2.,lod).rgb + textureLod(img,u-vec2(-.0009,.0016)*calma*2.,lod).rgb)*.25);
  float lum = dot(c, vec3(.3,.59,.11));
  for(int i=0;i<3;i++) if(luz[i].z > 0.){ vec2 q=(u-luz[i].xy)*vec2(R,1.); float g=1.-smoothstep(0.,luz[i].z,length(q));
    c *= 1.+g*luz[i].w*(ruido(vec2(T*2.3,float(i)*5.))-.45); }
  vec2 s = vec2(u.x*R, u.y); float m = borda(u, reg, .08)*forca;
  vec3 k = c; 
  if(clima==1) for(int i=0;i<3;i++){ float f=float(i); vec3 q=cel(s, 5.+f*3., vec2(.10+.05*f, -.07-.03*f)*(1.+f*.3), f*11.); float r=.0016+.0022*q.z;
    r *= 1.4-f*.3; float on=.5+.5*sin(t*1.3+q.z*40.); k = mix(k, k+vec3(1.,.86,.6)*.55, step(length(q.xy), r)*on*step(.35,q.z)*m*smoothstep(.10,.45,lum)); }
  if(clima==2) for(int i=0;i<3;i++){ float f=float(i); vec2 p = gira(.12)*vec2(uv.x*R, uv.y); vec2 g=vec2(38.+f*16., 3.+f); vec2 e=p*g; e.y -= T*(9.+f*3.); float col=floor(e.x); e.y += h1(vec2(col,f))*9.; float n=h1(vec2(col,floor(e.y)+f*7.));
    float x=abs(fract(e.x)-.5), y=fract(e.y); float traco=step(x,.07*y)*step(.62,n)*step(y,.75); k = mix(k, vec3(.72,.82,.95), traco*.55*step(d,.75-f*.2)*m); }
  if(clima==3) for(int i=0;i<2;i++){ float f=float(i); vec3 q=cel(s, 2.6+f*1.8, vec2(-.22-.1*f, -.14-.05*f), f*17.); if(q.z>.45){ vec2 v=gira(T*(1.2+q.z*2.)+q.z*6.)*q.xy; v.y*=1.6+1.4*sin(T*3.+q.z*20.)*.5; float r=.011-.003*f;
    float a=length(v-vec2(0.,r*.75)), b=length(v+vec2(0.,r*.75)); float w=max(a,b)-r*1.15; vec3 fc = q.z>.72? vec3(.80,.36,.12): vec3(.55,.62,.16);
    k = mix(k, vec3(.05,.07,.10), step(w,.0014)*m); k = mix(k, fc*(v.x>0.?1.:.72), step(w,-.0008)*m); } }
  if(clima==4) for(int i=0;i<2;i++){ float f=float(i); vec3 q=cel(s, 3.4+f*2.5, vec2(sin(t*.5+f)*.05, .30+.14*f), f*23.); if(q.z>.5){ float r=.006+.010*(q.z-.5); vec2 v=q.xy; v.x+=.003*sin(T*4.+q.z*30.); float e=length(v);
    k = mix(k, vec3(.70,.92,.97), (step(e,r)*.22+step(abs(e-r),.0011)*.75)*m); k = mix(k, vec3(.95), step(length(v-vec2(-r*.35,-r*.4)), r*.2)*m); } }
  if(clima==5){ vec2 p=s*vec2(3.2,2.4)+vec2(T*.10, T*.30); float n=ruido(p+ruido(p*1.7)*1.4); float a=smoothstep(.52,.60,n)*.5+smoothstep(.66,.70,n)*.4; k = mix(k, vec3(.90,.92,.95), a*.34*m); }
  if(clima==6) for(int i=0;i<3;i++){ float f=float(i); vec3 q=cel(s, 5.+f*3.5, vec2(sin(t*.8+f*2.)*.12, .42+.2*f), f*31.); vec2 v=q.xy*vec2(1.,.55); float r=.0016+.0016*q.z; k = mix(k, mix(vec3(1.,.42,.08),vec3(1.,.86,.4),q.z), step(length(v),r)*step(.55,q.z)*step(.25,h1(vec2(floor(T*8.),q.z)))*m); }
  if(clima==7){ vec2 p=s*46.; vec2 i=floor(p); float n=h1(i); vec2 v=(fract(p)-.5)/46.; float pisca=.5+.5*sin(T*(2.+n*3.)+n*50.); k += vec3(.8,.9,1.)*step(.965,n)*step(length(v),.0009+.0011*pisca)*step(lum,.12)*m; }
  if(clima==8) for(int i=0;i<2;i++){ float f=float(i); vec2 cc=vec2(.5*R,.58); vec2 dir=s-cc; float raio=length(dir); float an=atan(dir.y,dir.x); vec2 g=vec2(an*2.2, log(raio+.02)*2.2 - t*(.34+.14*f)); vec2 ii=floor(g+f*3.3); vec2 v=fract(g+f*3.3)-.5; float n=h1(ii+f*9.);
    v=gira(n*6.+T*.5)*v; v.y*=1.7; float e=length(v); float tam=.20+.10*n; if(n>.62){ k=mix(k, vec3(.22,.0,.03), step(e,tam+.03)*m); k=mix(k, mix(vec3(.86,.10,.12),vec3(.58,.03,.07),step(tam*.5,e)), step(e,tam)*m); } }
  if(clima==9) for(int i=0;i<3;i++){ float f=float(i); vec3 q=cel(s, 7.+f*5., vec2(.5+.2*f, .05-.25*f), f*13.); k = mix(k, vec3(.92,.97,1.), step(length(q.xy*vec2(.6,1.)),.0013+.0024*q.z)*step(.6,q.z)*m); }
  float cz = dot(k, vec3(.3,.59,.11)); k = mix(k, vec3(cz), .1*calma); k *= 1.-.1*calma;
  cor = vec4(k,1.);
}`;

let gl = null, tela = null, U = null, morto = false;
const texs = new Map(); // url -> {tex, prof, pronto, falhou, uso}
let relogio = 0;
function iniciar() {
  if (gl || morto) return gl;
  try {
    tela = document.createElement('canvas'); tela.width = L; tela.height = A;
    gl = tela.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('sem webgl2');
    const sh = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = Object.fromEntries(['img', 'prof', 't', 'forca', 'calma', 'empurra', 'clima', 'cam', 'reg', 'bal', 'balA', 'luz'].map((n) => [n, gl.getUniformLocation(pr, n)]));
    tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; texs.clear(); });
  } catch (e) { console.warn('[fundo vivo] desligado:', e.message); gl = null; morto = true; }
  return gl;
}
async function textura(url, mips) {
  const r = await fetch(url); if (!r.ok && r.status !== 0) throw new Error(`${r.status} ${url}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
  if (!gl) return null;
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); bmp.close();
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
  return tx;
}
// Carrega (uma vez) e avisa quando dá para desenhar. Guarda no máximo 5 cenários na memória de vídeo.
export function prepararFundo(url, urlProf, aoPronto) {
  if (!iniciar()) return false;
  let x = texs.get(url);
  if (!x) {
    x = { espera: [], uso: ++relogio }; texs.set(url, x);
    Promise.all([textura(url, true), textura(urlProf, false)]).then(([a, b]) => { x.tex = a; x.prof = b; x.pronto = !!(a && b); x.espera.splice(0).forEach((f) => f()); })
      .catch((e) => { x.falhou = true; x.espera = []; console.warn('[fundo vivo]', e.message); });
    if (texs.size > 5) { const [k, v] = [...texs].filter(([, v]) => v.pronto).sort((p, q) => p[1].uso - q[1].uso)[0] || []; if (v && gl) { gl.deleteTexture(v.tex); gl.deleteTexture(v.prof); texs.delete(k); } }
  }
  if (x.pronto) return true;
  if (!x.falhou && aoPronto) x.espera.push(aoPronto);
  return false;
}
const plano = (l, n) => { const o = new Float32Array(3 * n); (l || []).slice(0, 3).forEach((v, i) => { for (let k = 0; k < n; k++) o[i * n + k] = Number(v[k]) || 0; }); return o; };
// Desenha o cenário no ctx 2D. t em segundos; k = 0..1 ao longo da cena; calma 0..1; vivo = presets.fundos[nome].vivo
export function desenharFundo(ctx, url, { t = 0, k = 0, entrada = 1, calma = 0, vivo = {}, semente = 0 }) {
  const x = texs.get(url);
  if (!gl || !x?.pronto) return false;
  x.uso = ++relogio;
  const amp = (vivo.camera ?? 1) * 0.012, lado = semente % 2 ? -1 : 1;
  gl.viewport(0, 0, L, A);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.tex); gl.uniform1i(U.img, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, x.prof); gl.uniform1i(U.prof, 1);
  gl.uniform1f(U.t, t); gl.uniform1f(U.calma, calma); gl.uniform1f(U.forca, (vivo.forca ?? 1) * (1 - 0.25 * calma)); gl.uniform1i(U.clima, CLIMAS[vivo.clima] || 0);
  gl.uniform2f(U.cam, lado * amp * (1.6 * k - 0.8) + amp * 0.25 * Math.sin(t * 0.7), amp * 0.35 * Math.sin(t * 0.45 + 1));
  gl.uniform1f(U.empurra, 0.02 + 0.055 * k + 0.10 * (1 - entrada));
  gl.uniform4fv(U.reg, new Float32Array(vivo.regiao || [-1, -1, 2, 2]));
  gl.uniform4fv(U.bal, plano(vivo.balanca, 4)); gl.uniform1fv(U.balA, plano((vivo.balanca || []).map((v) => [v[4] ?? 0.006]), 1));
  gl.uniform4fv(U.luz, plano(vivo.luzes, 4));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(tela, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return true;
}
