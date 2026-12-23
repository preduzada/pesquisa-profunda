"""Comando único da videoaula. uso: python faz.py preparar [pasta] | opcoes <pasta do estudo> | conferir <slug> | juntar <serie> [formato] | trilhas | buscar "termo" | baixar <slug> "File:X" nome.jpg [largura] | voz <slug> [reserva] | montar|provas|render <slug> [16:9|4:3|1:1|9:16]"""
import sys,os,subprocess,shutil,json,estudo
os.environ['PYTHONIOENCODING']='utf-8'
for z in (sys.stdout,sys.stderr): z.reconfigure(encoding='utf-8',errors='replace')
AQUI=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));A=sys.argv[1:] or ['ajuda'];WIN=os.name=='nt'
def roda(c,**k):
    r=subprocess.run(c,cwd=AQUI,**k)
    if r.returncode: sys.exit(r.returncode)
def py(): 
    p=os.path.join(AQUI,'.venv','Scripts' if WIN else 'bin','python'+('.exe' if WIN else ''))
    return p if os.path.exists(p) else sys.exit('rode antes: faz.py preparar')
def acha(): # Node e ffmpeg podem vir do instalador do /estudo ou do ambiente da videoaula, sem estar no PATH
    cc=os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~/.claude');P=[]
    try: n=json.load(open(f'{cc}/estudo/estado.json',encoding='utf-8-sig')).get('node');P+=[os.path.dirname(n)] if n and os.path.exists(n) else []
    except (OSError,ValueError,AttributeError): pass
    if WIN and os.path.exists(f'{cc}/estudo/repo/instalador/instalar.py'): # rede de empresa: mesmo proxy e certificados do instalador
        import urllib.request;px=urllib.request.getproxies();p=px.get('https') or px.get('http');E=os.environ;E.setdefault('NODE_USE_SYSTEM_CA','1');pem=f'{cc}/estudo/certificados.pem'
        if p:
            for k in ('HTTPS_PROXY','HTTP_PROXY'): E.setdefault(k,p)
            E.setdefault('NO_PROXY','localhost,127.0.0.1');E.setdefault('NODE_USE_ENV_PROXY','1')
        if os.path.exists(pem):
            for k in ('SSL_CERT_FILE','REQUESTS_CA_BUNDLE','PIP_CERT'): E.setdefault(k,pem)
    b=os.path.dirname(os.path.join(AQUI,'.venv','Scripts' if WIN else 'bin','x'))
    if not shutil.which('ffmpeg') and os.path.isdir(b): P.append(b)
    if P: os.environ['PATH']=os.pathsep.join(P+[os.environ.get('PATH','')])
acha()
PIP=['numpy==2.5.5','scipy==1.18.1','soundfile==0.14.0','pillow==13.0.0','faster-whisper==1.2.1','ctranslate2==4.9.4','av==19.1.0','imageio-ffmpeg==0.8.2','edge-tts==7.4.2']
COMP={'16:9':'Aula','4:3':'Aula43','1:1':'Aula11','9:16':'Aula916'}
c=A[0]
def usa(s): # copia a aula pedida para o motor e segura a trava: duas sessões não se misturam
    import atexit,time;f=f'{AQUI}/aulas/{s}/pronta.json';t=f'{AQUI}/out/_trava'
    if not os.path.exists(f): sys.exit(f'aula não montada; rode: faz.py montar {s}')
    os.makedirs(f'{AQUI}/out',exist_ok=True)
    if os.path.exists(t) and time.time()-os.path.getmtime(t)>1800: os.remove(t)
    try: os.close(os.open(t,os.O_CREAT|os.O_EXCL))
    except FileExistsError: sys.exit('outra aula está em provas ou render; espere terminar (ou apague out/_trava se nada estiver rodando)')
    atexit.register(lambda:os.path.exists(t) and os.remove(t));shutil.copyfile(f,f'{AQUI}/src/aula/pronta.json');return json.load(open(f,encoding='utf8'))
def musica(A0):
    C=json.load(open(f'{AQUI}/public/som/musica/catalogo.json',encoding='utf8'));z=C.get(A0.get('trilha','samba-isobel') or '')
    return [f"- Música: \"{z['titulo']}\", {z['autor']} · {z['licenca']} · {z['mudanca']}"] if z else []
def creditos(s):
    D0=f'{AQUI}/aulas/{s}';a=open(f'{D0}/aula.json',encoding='utf8').read();j=f'{AQUI}/public/aulas/{s}/CREDITOS.json';x=json.load(open(j,encoding='utf8')) if os.path.exists(j) else {};A0=json.loads(a);A0['fontes']=list(dict.fromkeys(A0.get('fontes',[])+estudo.fontes(A0)))
    L=[f"# Créditos: {A0.get('titulo',s)}",'','## Imagens e vídeos']+[f"- {k}: {z['titulo']} · {z['autor']} · {z['data']} · {z['licenca']} · {z['pagina']}" for k,z in x.items() if k in a]+(['- S✰phia: ilustração feita com IA'] if '"personagem"' in a or '"narradora"' in a else [])+(['- Aviso: há imagem CC BY-SA; ao publicar, use a mesma licença no vídeo ou troque a imagem'] if any(k in a and 'BY-SA' in str(z['licenca']).upper().replace(' SA','-SA') for k,z in x.items()) else [])+musica(A0)+['- Voz: '+(open(f'{D0}/voz.txt',encoding='utf8').read().strip() if os.path.exists(f'{D0}/voz.txt') else 'confira e escreva quem gravou'),'','## Fontes dos fatos']+[f'- {z}' for z in A0.get('fontes',[])]
    if not A0.get('fontes') and not A0.get('estudo'): print('AVISO: aula.json sem "fontes"; liste os endereços que provam cada fato')
    open(f'{D0}/CREDITOS.md','w',encoding='utf8').write('\n'.join(L)+'\n')
if c=='preparar':
    d=os.path.abspath(os.path.expanduser(A[1] if len(A)>1 else '~/videoaulas'));falta=[p for p in ('node','npm') if not shutil.which(p)]
    if falta: sys.exit('instale antes: '+', '.join(falta))
    import platform
    if WIN and 'ARM' in platform.machine().upper(): sys.exit('a videoaula ainda não funciona em Windows ARM; use a skill aula')
    if os.path.isdir(d) and os.listdir(d) and not os.path.exists(f'{d}/ferramentas/faz.py'): sys.exit(f'{d} já existe com outras coisas; escolha outra pasta: faz.py preparar <pasta>')
    os.makedirs(d,exist_ok=True)
    if not os.path.exists(f'{d}/node_modules/.pronto') and shutil.disk_usage(d).free<4*10**9: sys.exit('faltam uns 4 GB livres neste disco; libere espaço ou escolha outra pasta: faz.py preparar <pasta>')
    if d!=AQUI: shutil.copytree(AQUI,d,dirs_exist_ok=True,ignore=shutil.ignore_patterns('node_modules','.venv','out'))
    AQUI=d;m=f'{d}/node_modules/.pronto';h=open(f'{d}/package-lock.json',encoding='utf8').read() # repetir é rápido: só baixa quando as peças mudam
    if not os.path.exists(m) or open(m,encoding='utf8').read()!=h:
        roda([shutil.which('npm'),'ci','--no-fund','--no-audit','--loglevel=error']);open(m,'w',encoding='utf8').write(h)
    p=os.path.join(d,'.venv','Scripts' if WIN else 'bin','python'+('.exe' if WIN else ''))
    if not os.path.exists(p) or subprocess.run([p,'-m','pip','--version'],capture_output=True).returncode: # ausente, pela metade ou sem o Python de origem: refaz
        shutil.rmtree(os.path.join(d,'.venv'),ignore_errors=True);roda([sys.executable,'-m','venv','.venv'])
    roda([py(),'-m','pip','install','-q',*PIP]);acha()
    if not shutil.which('ffmpeg'):
        roda([py(),'-c',"import imageio_ffmpeg,shutil,sys,os;shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(),os.path.join(os.path.dirname(sys.executable),'ffmpeg'+('.exe' if os.name=='nt' else '')))"]);acha()
    print('pronto:',d);sys.exit()
if c=='trilhas':
    for k,z in json.load(open(f'{AQUI}/public/som/musica/catalogo.json',encoding='utf8')).items(): print(f"{k:20} {z['bpm']:>4} bpm | {z['humor']} | {z['use']}")
    print('efeitos:',' '.join(sorted(f[:-4] for f in os.listdir(f'{AQUI}/public/som/fx'))));sys.exit()
if c=='buscar': roda([sys.executable,'ferramentas/midia_livre.py','buscar',*A[1:]]);sys.exit()
if c in ('opcoes','conferir','juntar') and len(A)>1:
    {'opcoes':estudo.opcoes,'conferir':estudo.confere,'juntar':estudo.juntar}[c](*A[1:3 if c=='juntar' else 2]);sys.exit()
if c not in ('baixar','voz','montar','provas','render') or len(A)<2: sys.exit(__doc__)
s=A[1];D=f'aulas/{s}'
if c=='baixar': os.makedirs(f'{AQUI}/public/aulas/{s}',exist_ok=True);roda([sys.executable,'ferramentas/midia_livre.py','baixar',A[2],f'public/aulas/{s}/{A[3]}',*(A[4:5])])
elif c=='voz':
    estudo.confere(s) # sem prova no estudo não se gasta voz
    if A[2:3]==['reserva']: # sem Gemini, e só com o sim da pessoa: voz neutra da Microsoft, sem risada nem suspiro
        import re;T=' '.join(re.sub(r'<[^>]+>',' ',z['fala']) for z in json.load(open(f'{AQUI}/{D}/aula.json',encoding='utf8'))['cenas'] if z.get('fala'));open(f'{AQUI}/{D}/voz.tmp','w',encoding='utf8').write(re.sub(r'\s+',' ',T))
        roda([py(),'-c',"import os,sys,certifi;p=os.environ.get('SSL_CERT_FILE');certifi.where=(lambda:p) if p else certifi.where;import edge_tts;edge_tts.Communicate(open(sys.argv[1],encoding='utf8').read(),'pt-BR-ThalitaMultilingualNeural').save_sync(sys.argv[2])",f'{D}/voz.tmp',f'{D}/voz.mp3'])
        roda(['ffmpeg','-nostdin','-y','-v','error','-i',f'{D}/voz.mp3','-ar','24000','-ac','1',f'{D}/voz.wav']);os.remove(f'{AQUI}/{D}/voz.tmp');os.remove(f'{AQUI}/{D}/voz.mp3')
        open(f'{AQUI}/{D}/voz.txt','w',encoding='utf8').write('sintética, Microsoft Edge (Thalita), voz reserva');print('ok voz reserva: avise que ela é mais neutra que a da S✰phia');sys.exit()
    roda([shutil.which('node'),'ferramentas/voz.mjs',f'{D}/aula.json',f'{D}/voz.wav',*A[2:]])
elif c=='montar':
    estudo.confere(s)
    v=f'{AQUI}/{D}/voz';e=dict(os.environ,PYTHONIOENCODING='utf-8',PISTA=json.load(open(f'{AQUI}/{D}/aula.json',encoding='utf8')).get('titulo',''))
    if not os.path.exists(v+'.json') or os.path.getmtime(v+'.json')<os.path.getmtime(v+'.wav'): roda([py(),'ferramentas/ouve.py',f'{D}/voz.wav'],env=e)
    roda([py(),'ferramentas/monta_aula.py',s],env=e)
elif c=='provas':
    P=usa(s);q=sorted({int(z['de']+z['dur']*k) for z in P['cenas'] for k in (.12,.4,.7)}|{z['de']+z['dur']-5 for z in P['cenas']}|{P['dur']-1});os.makedirs(f'{AQUI}/out',exist_ok=True)
    env=dict(os.environ,PATH=os.path.dirname(py())+os.pathsep+os.environ['PATH'])
    for k,(comp,l) in {'16x9':('Aula',480),'1x1':('Aula11',300),'9x16':('Aula916',230)}.items(): roda([shutil.which('node'),'ferramentas/quadros.mjs',comp,f'out/{s}-{k}.jpg',str(l),*map(str,q)],env=env)
elif c=='render':
    comp=COMP[A[2] if len(A)>2 else '16:9'];n=usa(s);cli='node_modules/@remotion/cli/remotion-cli.js';pac='out/pacote';o=f"out/{s}{'-'+A[2].replace(':','x') if len(A)>2 else ''}.mp4"
    shutil.rmtree(f'{AQUI}/{pac}',ignore_errors=True);roda([shutil.which('node'),cli,'bundle','src/index.jsx',f'--out-dir={pac}','--log=error'])
    k=3;lim=[round(i*n['dur']/k) for i in range(k+1)];ps=[subprocess.Popen([shutil.which('node'),cli,'render',pac,comp,f'out/_{s}_{i}.mp4',f'--frames={lim[i]}-{lim[i+1]-1}','--image-format=png','--color-space=bt709','--muted','--log=error','--concurrency=3','--crf=17'],cwd=AQUI) for i in range(k)]
    ruim=any([p.wait() for p in ps]);shutil.rmtree(f'{AQUI}/{pac}',ignore_errors=True)
    if ruim: sys.exit('render falhou (confira o espaço livre no disco)')
    open(f'{AQUI}/out/_l.txt','w').write(''.join(f"file '_{s}_{i}.mp4'\n" for i in range(k)))
    roda(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i','out/_l.txt','-i',f'public/aulas/{s}/som.wav','-c:v','copy','-c:a','aac','-b:a','224k','-shortest','-movflags','+faststart',o])
    for i in range(k): os.remove(f'{AQUI}/out/_{s}_{i}.mp4')
    os.remove(f'{AQUI}/out/_l.txt');creditos(s);roda(['ffmpeg','-y','-v','error','-i',o,'-vf',f"fps=1,scale=384:-1,tile=6x{-(-(n['dur']//30+1)//6)}",'-frames:v','1','-q:v','3',o[:-4]+'-filme.jpg']);print('ok',o,'| confira a folha do filme pronto:',o[:-4]+'-filme.jpg')
