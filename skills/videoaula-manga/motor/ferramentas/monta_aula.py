"""aula.json (roteiro) + narração -> src/aula/pronta.json, public/aulas/<slug>/som.wav e legenda.srt
uso: python monta_aula.py <slug>   (lê aulas/<slug>/aula.json, voz.wav e voz.json)
Cada cena tem "fala". O corte cai no silêncio antes da fala da cena seguinte: a voz nunca é esticada."""
import sys,json,re,unicodedata,difflib,numpy as np,soundfile as sf
from scipy.signal import resample_poly
from scipy.ndimage import uniform_filter1d
from PIL import Image
import os
L=sys.argv[1];D=f'aulas/{L}/';A=json.load(open(D+'aula.json',encoding='utf8'));x,r=sf.read(D+'voz.wav');x=x if x.ndim==1 else x.mean(1);w=json.load(open(D+'voz.json',encoding='utf8'))
def nz(s): s=unicodedata.normalize('NFD',s.lower());return re.sub(r'[^a-z0-9]','',''.join(c for c in s if not unicodedata.combining(c)))
lim=lambda s:re.sub(r'<[^>]+>',' ',s)
# números: o transcritor escreve "1.500 km" ou "5%"; a fala escreve por extenso. Os dois lados viram palavras.
U='zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split();DZ='x x vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split();CT='x cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split()
def ext(n):
    if n<20: return [U[n]]
    if n<100: return [DZ[n//10]]+(['e',U[n%10]] if n%10 else [])
    if n<1000: return ['cem'] if n==100 else [CT[n//100]]+(['e']+ext(n%100) if n%100 else [])
    if n<10**6: m,r=divmod(n,1000);return ([] if m==1 else ext(m))+['mil']+((['e'] if r<100 or r%100==0 else [])+ext(r) if r else [])
    return [str(n)]
SIG={'km':['quilometros'],'%':['por','cento'],'kg':['quilos'],'m':['metros'],'cm':['centimetros']}
def palavras(s):
    s=re.sub(r'(?<=\d)[.\s](?=\d{3}(\D|$))','',s);o=[]
    for z in re.findall(r'\d+|%|[^\W\d_]+',s):
        o+= [nz(k) for k in ext(int(z))] if z.isdigit() else SIG.get(z.lower(),[nz(z)]) if (z=='%' or (z.lower() in SIG and o and re.search(r'\d\s*'+z,s))) else [nz(z)]
    return [k for k in o if k]
def junta(w): # une "1" + ".500" e reparte o tempo entre as palavras do número
    g=[]
    for b,e,t in w:
        t=t.strip()
        if g and re.search(r'\d$',g[-1][2]) and (re.match(r'^[.,]\d',t) or t.lower().strip('.,;:!?') in SIG): g[-1]=[g[-1][0],e,g[-1][2]+(' ' if t[0].isalpha() else '')+t]
        else: g.append([b,e,t])
    o=[]
    for b,e,t in g:
        p=palavras(t);n=len(p);o+=[(k,b+(e-b)*i/n,b+(e-b)*(i+1)/n) for i,k in enumerate(p)]
    return o
ref=[(p,i) for i,c in enumerate(A['cenas']) for p in palavras(lim(c.get('fala','')))];hip=junta(w)
mp={i+k:j+k for i,j,n in difflib.SequenceMatcher(None,[q[0] for q in ref],[q[0] for q in hip],autojunk=False).get_matching_blocks() for k in range(n)}
mq=dict(mp) # só para as marcas: palavra ouvida com outra grafia ("figa do" = fígado) usa a palavra vizinha no mesmo trecho
for op,a1,a2,b1,b2 in difflib.SequenceMatcher(None,[q[0] for q in ref],[q[0] for q in hip],autojunk=False).get_opcodes():
    if op=='replace':
        for k in range(a2-a1): mq.setdefault(a1+k,b1+k*(b2-b1)//(a2-a1))
R=48000;y=resample_poly(x,R,r);h=int(.01*r);E=20*np.log10(np.sqrt(np.add.reduceat(x**2,np.arange(0,len(x),h))/h)+1e-6);S=E<-42
def cauda(e):
    e=int(e*100)
    while e<len(S)-1 and not S[e]: e+=1
    return e/100
def cabeca(b):
    b=int(b*100)
    while b<len(S)-1 and S[b]: b+=1
    while b>0 and not S[b]: b-=1
    return b/100
for c in [z for k in A['cenas'] for z in [k]+k.get('planos',[])]:
    for a in ('img','fundo'):
        if c.get(a) and 'proporcao' not in c: w0,h0=Image.open('public/'+c[a]).size;c['proporcao']=round(w0/h0,4)
    if c.get('paginas') and 'proporcao' not in c: w0,h0=Image.open('public/'+c['paginas'][-1]).size;c['proporcao']=round(w0/h0,4)
falta=[]
# 1) onde cada fala começa e termina na gravação
q=0
for i,c in enumerate(A['cenas']):
    tot=[k for k,z in enumerate(ref) if z[1]==i]
    if tot and sum(k in mp for k in tot)/len(tot)<.8: falta.append((i,c['fala'][:40]))
    ks=[mp[k] for k in tot if k in mp];c['_ks']=ks
    if ks: c['_b']=max(0,cabeca(hip[min(ks)][1])-.03);c['_e']=cauda(hip[max(ks)][2])+.08
V=[c for c in A['cenas'] if c['_ks']]
for a,b in zip(V,V[1:]): a['_prox']=b['_b']
if V: V[-1]['_prox']=min(len(x)/r,V[-1]['_e']+(2.8 if V[-1]['fala'].rstrip(' .!').endswith(('<laugh>','<chuckle>','<sigh>')) else 1.2)) # riso final inteiro
# 2) cenas vizinhas com fala seguem a pausa natural da gravação (respiro, risada e suspiro ficam); "antes", "depois" ou "min" só acrescentam silêncio
for i,c in enumerate(A['cenas']):
    ks=c.pop('_ks');viz=i+1<len(A['cenas']) and '_b' in A['cenas'][i+1];c0=i>0 and 'voz' in A['cenas'][i-1]
    if ks:
        b,e=c['_b'],c['_prox'] if c['_prox']-c['_e']<2.5 else c['_e']
        antes=c.get('antes',0 if c0 else 8);depois=c.get('depois',0 if viz else 12);d=int(round((e-b)*30))
        c['voz']=[b,e,q+antes]
        for m in c.get('marcas',[]): # {"campo":"palavraEm","palavra":"sangue"} -> quadro local em que a palavra é dita
            a=[hip[mq[k]][1] for k,z in enumerate(ref) if z[1]==i and k in mq and z[0]==palavras(m['palavra'])[0]]
            if a:
                f=int((a[0]-b)*30)+antes+m.get('soma',0);alvo=c
                if 'bloco' in m: alvo=c['blocos'][m['bloco']]
                if 'ponto' in m: alvo=c['pontos'][m['ponto']]
                if 'plano' in m: alvo=c['planos'][m['plano']]
                if 'som' in m: alvo=c['sons'][m['som']]
                if m['campo'].startswith('tinge.'): alvo=alvo['tinge'];m={**m,'campo':'em'}
                alvo[m['campo']]=f
            else: print('AVISO: palavra não achada na cena',i,m['palavra'])
        dur=antes+d+depois
    else: dur=0;antes=0
    for k in ('_b','_e','_prox'): c.pop(k,None)
    c['de']=q;c['dur']=max(c.get('min',0 if ks else 45),dur);q+=c['dur']
N=int(q/30*R)+1;voz=np.zeros(N)
gv=.115/np.sqrt((y[np.abs(y)>.02]**2).mean()) # um ganho só: a dinâmica da atuação fica como foi gravada
for c in A['cenas']:
    if 'voz' in c:
        b,e,f=c['voz'];s=y[int(b*R):int(e*R)].copy()*gv;k=int(.006*R);s[:k]*=np.linspace(0,1,k);s[-k:]*=np.linspace(1,0,k);i=int(f/30*R);voz[i:i+len(s)]+=s[:N-i]
g=R//30;env=np.array([np.sqrt((voz[i*g:(i+1)*g]**2).mean()) for i in range(q)]);env=np.clip(env/np.percentile(env[env>.01],92),0,1)
A['env']=[round(float(v),3) for v in env];A['dur']=q;A['audio']=f'aulas/{L}/som.wav'
for op,a1,a2,b1,b2 in difflib.SequenceMatcher(None,[k[0] for k in ref],[k[0] for k in hip],autojunk=False).get_opcodes():
    if op!='equal': print('CONFIRA de ouvido: escrito "%s", ouvido "%s" (%.1f s da voz)'%(' '.join(k[0] for k in ref[a1:a2]),' '.join(k[0] for k in hip[b1:b2]),hip[min(b1,len(hip)-1)][1]))
if falta: print('PARE: a voz não disse o que está escrito nas cenas',falta,'-> ouça e regrave')
# efeitos: só no contato, sincronizados com o quadro
fx=np.zeros((N,2));rng=np.random.default_rng(3)
def poe(n,f,db):
    p=f'public/som/fx/{n}.wav'
    if not os.path.exists(p): return
    z,_=sf.read(p);z=z if z.ndim==2 else np.stack([z,z],1);i=int(f/30*R)
    if 0<=i<N: z=z[:N-i];fx[i:i+len(z)]+=z*10**(db/20)
for i,c in enumerate(A['cenas']):
    a=c['de']
    for z in c.get('sons',[]): # {"som":"taiko","em":12,"db":-12}
        if not os.path.exists(f"public/som/fx/{z['som']}.wav"): print('AVISO: efeito inexistente',z['som'])
        poe(z['som'],a+z.get('em',0),z.get('db',-12))
    if i and c.get('entrada')=='tinta' and c['tipo']!='pergunta' and A['cenas'][i-1]['tipo']!='pergunta': poe('pingo',a-11,-13)
    if c['tipo']=='pergunta':
        e=c.get('digitaEm',16)
        for k in range(len(c['texto'])): poe(f'tecla{rng.integers(5)}',a+e+k*1.35,-15)
        poe('enter',a+e+len(c['texto'])*1.4+6,-9)
    if c['tipo']=='paginas':
        for k in range(1,len(c['paginas'])): poe(f'pagina{k%4}',a+k*c['dur']*.78/len(c['paginas']),-12)
    if c['tipo']=='narradora' and c.get('palavra'): poe('grave',a+c.get('palavraEm',10),-8)
    if c['tipo']=='documento':
        for b in c['blocos']:
            if b.get('grifo') and 'grifoEm' in b: poe('marcador',a+b['grifoEm'],-13)
mus=np.zeros((N,2));T=A.get('trilha','samba-isobel')
if T and '/' not in T: T=f'som/musica/{T}.mp3'
if T and not os.path.exists('public/'+T): sys.exit(f'trilha {T} não existe; veja public/som/musica/catalogo.json')
if T:
    import subprocess;t=f'out/_{L}_trilha.wav';os.makedirs('out',exist_ok=True);subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i','public/'+T,'-ar',str(R),'-ac','2',t],check=True);m,_=sf.read(t);os.remove(t);f=int(1.5*R)
    ini=int(4*R);m=m[ini:]if len(m)<N*1.02 else m;p=0
    while p<N:
        z=m.copy();z[:f]*=np.linspace(0,1,f)[:,None];z[-f:]*=np.linspace(1,0,f)[:,None];z=z[:N-p];mus[p:p+len(z)]+=z;p+=len(m)-f
    mus*=.050/np.sqrt((mus**2).mean());k=uniform_filter1d(np.repeat(env,g),int(.25*R),mode='constant');k=np.pad(k,(0,max(0,N-len(k))))[:N];mus*=(1.4-.8*np.clip(k*2.2,0,1))[:,None]
    gm=np.ones(N) # a trilha para seco na pergunta e some com calma na cena de silêncio
    for c in A['cenas']:
        i,j=int(c['de']/30*R),int((c['de']+c['dur'])/30*R)
        if c['tipo']=='pergunta': gm[i:j]=0
        elif c.get('silencio'): gm[i:j]=.0;k=min(int(1.*R),i);gm[i-k:i]=np.minimum(gm[i-k:i],np.linspace(1,0,k))
    mus*=uniform_filter1d(gm,int(.03*R))[:,None]
m=(voz[:,None]+fx*.55+mus)*1.55;m[-int(.6*R):]*=np.linspace(1,0,int(.6*R))[:,None];os.makedirs(f'public/aulas/{L}',exist_ok=True)
def limita(m,teto,R): # limitador só de volume: abaixa o ganho em volta do pico, sem saturar nem mudar timbre
    from scipy.ndimage import minimum_filter1d,uniform_filter1d
    p=np.abs(m).max(1) if m.ndim==2 else np.abs(m);n=int(.006*R)|1
    g=uniform_filter1d(minimum_filter1d(np.minimum(1,teto/np.maximum(p,1e-9)),2*n+1),n);return m*(g[:,None] if m.ndim==2 else g)
sf.write(f'public/aulas/{L}/som.wav',limita(m,.77,R),R)
hms=lambda f:f'{int(f//108000):02d}:{int(f//1800%60):02d}:{int(f//30%60):02d},{int(f%30/30*1000):03d}'
o=[]
for ic,c in enumerate(A['cenas']):
    if 'voz' not in c: continue
    pos=[k for k,z in enumerate(ref) if z[1]==ic];ip=0
    fr=[p.strip() for p in re.findall(r'[^.!?]+[.!?]+|[^.!?]+$',lim(c['fala'])) if p.strip()];fm=lambda s:c['voz'][2]+(s-c['voz'][0])*30;p=c['voz'][2]
    for z in fr: # tempo real das palavras, não proporção de letras
        n=len(palavras(z));ks=[mp[k] for k in pos[ip:ip+n] if k in mp];ip+=n
        a=max(p,fm(hip[ks[0]][1])-1) if ks else p;e=max(a+12,fm(hip[ks[-1]][2])+3) if ks else a+30;o.append((a,e,z));p=e
open(D+'legenda.srt','w',encoding='utf8').write('\n'.join(f'{i+1}\n{hms(a)} --> {hms(b)}\n{z}\n' for i,(a,b,z) in enumerate(o)))
json.dump(A,open(D+'pronta.json','w',encoding='utf8'),ensure_ascii=False);print('aula',round(q/30,1),'s;',[(c['tipo'],c['de'],c['dur']) for c in A['cenas']])
sys.exit(4 if falta else 0)
