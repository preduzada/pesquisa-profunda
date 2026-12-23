"""Liga a videoaula ao estudo (pasta criada pela skill /estudo) e cuida dos capítulos.
opcoes(estudo): o que dá para fazer com o que o estudo confirmou · confere(slug): cada fala com prova no estudo · fontes(aula): fontes usadas · juntar(serie): capítulos num vídeo só"""
import json,os,re,sys,subprocess,math
AQUI=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));BONS={'verified','supported','single-source'}
TAM={'rapida':(30,45),'padrao':(75,100),'longa':(120,180)}
PPM=140;BLOCO=240;COTA=10;MAXCAP=6 # palavras por minuto; palavras por pedido de voz; pedidos grátis por dia e modelo; capítulos por série
def linhas(p): return [json.loads(l) for l in open(p,encoding='utf-8-sig') if l.strip()] if os.path.exists(p) else []
def abre(E):
    E=os.path.expanduser(E);m=f'{E}/manifest.json'
    if not os.path.exists(m): sys.exit(f'PARE: não achei um estudo em {E}')
    if json.load(open(m,encoding='utf-8-sig')).get('status')!='concluido': sys.exit('PARE: o estudo ainda não terminou (manifest.json sem status concluido); feche a Fase 7 e o portão antes')
    return {c['id']:c for c in linhas(f'{E}/claims.jsonl')},{s['id']:s for s in linhas(f'{E}/sources.jsonl')}
def limpa(s): return re.sub(r'<[^>]+>',' ',s or '')
def custo(cap,seg):
    pal=round(seg*PPM/60);ped=cap*math.ceil(pal/BLOCO);return pal,ped,round(cap*seg/60*5),round(cap*seg*1.9)
def opcoes(E):
    C,_=abre(E);b=[c for c in C.values() if c['status'] in BONS];t={}
    for c in b:
        for k in (c.get('tags') or ['sem tema'])[:1]: t.setdefault(k,[]).append(c['id'])
    fortes=[k for k,v in t.items() if len(v)>=3];cap=min(MAXCAP,len(fortes))
    print(f'{len(b)} afirmações confirmadas de {len(C)}. Por parte do estudo: '+', '.join(f'{k}={len(v)}' for k,v in sorted(t.items())))
    if not b: print('nada confirmado: não dá para fazer videoaula deste estudo');return
    L=[('rapida',1,40)]+([('padrao',1,90)] if len(b)>=4 else [])+([('longa',1,150)] if len(b)>=8 else [])+([('capitulos',cap,90)] if cap>=2 else [])
    for n,k,s in L:
        p,ped,m,mb=custo(k,s);print(f'- {n}: {k} vídeo(s) de ~{s} s | {p} palavras cada | {ped} pedido(s) de voz | ~{m} min de máquina para montar | ~{mb} MB')
    print('capítulos: '+(f'cabem até {cap}, um por parte com 3 ou mais afirmações confirmadas' if cap>=2 else 'este estudo não tem matéria para mais de um vídeo; para ter, aprofunde o estudo'))
    print(f'voz grátis: cerca de {COTA} pedidos por dia por modelo, contando regravação; passou disso, a série continua no dia seguinte')
def confere(s):
    A=json.load(open(f'{AQUI}/aulas/{s}/aula.json',encoding='utf8'));E=A.get('estudo')
    if not E:
        if A.get('sem_estudo'): print('AVISO: aula sem estudo, confira cada fato à mão:',A['sem_estudo'])
        else: sys.exit('PARE: a videoaula nasce de um estudo. Ponha "estudo": "<pasta do estudo>" no aula.json (ou "sem_estudo": "motivo", só com material trazido pela pessoa)')
    C,S=abre(E) if E else ({},{});ruim=[];falas=prova=0;pal=0
    for i,c in enumerate(A['cenas']):
        if not c.get('fala') and c['tipo'] not in ('dado','documento','percurso'): continue
        pal+=len(limpa(c.get('fala')).split());p=c.get('prova');falas+=1
        if not E: prova+=1;continue
        if c.get('aberto'): # o que o estudo não resolveu: vale mostrar, desde que dito como dúvida
            for k in ([c['aberto']] if isinstance(c['aberto'],str) else c['aberto']):
                z=C.get(k)
                if re.fullmatch(r'C\d+',k) and (not z or z['status']=='refuted'): ruim.append(f'cena {i}: {k} '+('não existe no estudo' if not z else 'foi refutada; não apresente nem como dúvida'))
                else: print(f'cena {i} EM ABERTO: {limpa(c.get("fala"))[:160]}\n    {k}: {(z or {}).get("text","ponto do Não resolvido do report.md")[:230]}  << a fala tem de dizer que não se sabe ou que há disputa')
            prova+=1
            if not p: continue
        if p=='ponte': print(f'cena {i} ponte: {limpa(c.get("fala"))[:110]}');continue
        if not isinstance(p,list) or not p: ruim.append(f'cena {i} sem "prova" (ids do estudo, "aberto" se é dúvida do estudo, ou "ponte" se a frase não afirma nada)');continue
        prova+=1;print(f'cena {i}: {limpa(c.get("fala"))[:160]}')
        for k in p:
            z=C.get(k)
            if not z: ruim.append(f'cena {i}: {k} não existe no estudo')
            elif z['status'] not in BONS: ruim.append(f'cena {i}: {k} está "{z["status"]}" no estudo; não pode ser ensinada como certa')
            else: print(f'    {k} ({z["status"]}): {z.get("text","")[:230]}'+('  << fonte única: diga de quem é' if z['status']=='single-source' else ''))
    if falas and prova<falas/2: ruim.append(f'só {prova} de {falas} cenas trazem conteúdo do estudo')
    t=A.get('tamanho','padrao')
    if t not in TAM: ruim.append(f'tamanho "{t}" não existe; use {", ".join(TAM)}')
    else:
        a,b=(round(x*PPM/60) for x in TAM[t]);print(f'{pal} palavras; {t} pede de {a} a {b}')
        if pal>b*1.15: ruim.append(f'texto passa do tamanho escolhido ({pal} palavras, limite {b}); corte ou vire capítulo')
        if pal<a*.8: ruim.append(f'texto curto demais para o tamanho escolhido ({pal} palavras, mínimo {a}); use um tamanho menor')
    if A.get('apresentadora','sophia')=='sophia' and not any(c['tipo']=='narradora' or c.get('personagem') for c in A['cenas']): ruim.append('a S✰phia apresenta a aula: ponha-a em ao menos uma cena ("personagem" ou "narradora"). Só saia do padrão a pedido da pessoa ("apresentadora": "nenhuma")')
    k=A.get('capitulo')
    if k and not (1<=k.get('n',0)<=k.get('de',0)<=MAXCAP and k.get('serie') and k.get('titulo')): ruim.append(f'"capitulo" precisa de serie, titulo, n e de (até {MAXCAP})')
    if ruim: sys.exit('PARE:\n- '+'\n- '.join(ruim))
    print('ok: tamanho e apresentação certos' if not E else 'ok: toda fala tem prova no estudo. Leia os pares acima: a fala diz o MESMO que a afirmação, sem exagerar?')
def fontes(A):
    if not A.get('estudo'): return []
    C,S=abre(A['estudo']);u=[]
    for c in A['cenas']:
        for k in (c.get('prova') if isinstance(c.get('prova'),list) else []): u+=[x for x in C.get(k,{}).get('sources',[]) if x not in u and x in S]
    return [f"{S[x]['title']}: {S[x]['url']}" if S[x].get('title') and not S[x]['title'].startswith('http') else S[x]['url'] for x in u if 'api.crossref.org' not in S[x]['url']]
def tempo(q): return f'{int(q//108000):02d}:{int(q//1800%60):02d}:{int(q//30%60):02d},{int(q%30/30*1000):03d}'
def juntar(serie,formato='16:9'):
    P=[];fim='' if formato=='16:9' else '-'+formato.replace(':','x')
    for d in sorted(os.listdir(f'{AQUI}/aulas')):
        f=f'{AQUI}/aulas/{d}/aula.json'
        if os.path.exists(f):
            k=json.load(open(f,encoding='utf8')).get('capitulo') or {}
            if k.get('serie')==serie:
                if not all(k.get(z) for z in ('n','de','titulo')): sys.exit(f'{d}: "capitulo" incompleto; rode faz.py conferir {d}')
                P.append((k['n'],k['de'],k['titulo'],d))
    P.sort()
    if not P: sys.exit(f'nenhum capítulo da série {serie}')
    if [p[0] for p in P]!=list(range(1,P[0][1]+1)): sys.exit(f'faltam capítulos: tenho {[p[0] for p in P]} de {P[0][1]}')
    falta=[p[3] for p in P if not os.path.exists(f'{AQUI}/out/{p[3]}{fim}.mp4')]
    if falta: sys.exit(f'renderize antes, em {formato}: '+', '.join(falta))
    vz={open(v,encoding='utf8').read().strip() if os.path.exists(v) else '?' for v in (f'{AQUI}/aulas/{p[3]}/voz.txt' for p in P)}
    if len(vz)>1: print('AVISO: capítulos com vozes diferentes:',', '.join(sorted(vz)),'-> regrave para a série ter uma voz só')
    q=0;n=1;srt=[];meta=[';FFMETADATA1'];cred=[f'# Créditos da série: {serie}','']
    for nc,_,t,d in P:
        D=f'{AQUI}/aulas/{d}';dur=json.load(open(f'{D}/pronta.json',encoding='utf8'))['dur'];tt=re.sub(r'([=;#\\])',r'\\\1',t)
        meta+=['[CHAPTER]','TIMEBASE=1/30',f'START={q}',f'END={q+dur}',f'title={tt}']
        def anda(m): h,mi,s,ms=map(int,m.groups());return tempo(q+(h*3600+mi*60+s)*30+round(ms*.03))
        for b in open(f'{D}/legenda.srt',encoding='utf8').read().strip().split('\n\n'):
            l=b.split('\n');srt.append(f'{n}\n'+re.sub(r'(\d+):(\d+):(\d+),(\d+)',anda,l[1])+'\n'+'\n'.join(l[2:]));n+=1
        cred.append(open(f'{D}/CREDITOS.md',encoding='utf8').read().replace('\n## ','\n### ').replace('# Créditos',f'## Capítulo {nc}',1));q+=dur
    o=f'{AQUI}/out/{serie}-completa{fim}';open(o+'.txt','w',encoding='utf8').write(''.join(f"file '{p[3]}{fim}.mp4'\n" for p in P));open(o+'.meta','w',encoding='utf8').write('\n'.join(meta)+'\n')
    r=subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-f','concat','-safe','0','-i',o+'.txt','-i',o+'.meta','-map','0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart',o+'.mp4']).returncode
    os.remove(o+'.txt');os.remove(o+'.meta')
    if r: sys.exit(r)
    open(o+'.srt','w',encoding='utf8').write('\n\n'.join(srt)+'\n');open(o+'-CREDITOS.md','w',encoding='utf8').write('\n'.join(cred));print('ok',o+'.mp4',round(q/30),'s,',len(P),'capítulos (os players mostram a lista)')
