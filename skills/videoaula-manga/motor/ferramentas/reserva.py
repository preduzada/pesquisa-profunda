"""Voz reserva da S✰phia (Microsoft, sem conta), com o mesmo guia de conversa da voz original: jeito de cada cena, riso, suspiro e pausa.
Uso: python reserva.py <aula.json> <saida.wav>"""
import array,asyncio,io,json,os,re,shutil,subprocess,sys
if os.path.exists(os.environ.get('SSL_CERT_FILE') or ''):
    import certifi;_p=os.environ['SSL_CERT_FILE'];certifi.where=lambda:_p
import edge_tts
VOZ='pt-BR-ThalitaMultilingualNeural';SR=24000;PROXY=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or None
# jeito da cena -> (ritmo %, tom Hz); passos pequenos: a voz tem de soar a mesma pessoa
SERIO=r'(?<!sem falar )(?<!nada )(?<!pouco )\bs[ée]ri[ao]\b|respeit|trist|\bluto|solen|s[óo]bri|pesar|pesaros|sem sorri|sem rir|como[çv]'
JEITO=[(SERIO,(-6,-8)),(r'mist[ée]ri|suspense|baixinho',(-4,-3)),(r'surpres|espant|chocad|impression',(2,8)),(r'calma|explica|did[aá]t',(-3,0)),(r'fofoc|segredo|c[uú]mplice',(1,3)),(r'encantad|fofo|carinh|fascinad',(-2,6)),(r'curios|intrigad',(0,5)),(r'animad|empolg|revel|rindo|brinc|divert',(3,8))]
# o que a voz original faz com a tag, esta faz com interjeição falada ou silêncio
RISO={'laugh':'Hahaha, ai ai.','chuckle':'Haha!','sigh':'Ah...'};PAUSA={'breath':.25,'short pause':.45,'long pause':.9}
def grave(j): return bool(re.search(SERIO,(j or '').lower()))
def prosodia(j):
    if grave(j): return JEITO[0][1]
    a=[v for r,v in JEITO if re.search(r,(j or '').lower())][:2]
    return tuple(round(sum(x[i] for x in a)/len(a)) for i in (0,1)) if a else (0,0)
def partes(fala,serio):
    """fala com tags -> [(texto, silêncio depois)]"""
    P=[];t=''
    for z in re.split(r'(<[^>]+>)',fala):
        n=z.strip('<>').strip().lower() if z.startswith('<') else None
        if n is None: t+=z
        elif n in PAUSA:
            if t.strip(): P.append((t,PAUSA[n]))
            elif P: P[-1]=(P[-1][0],max(P[-1][1],PAUSA[n]))
            t=''
        elif n in RISO and not serio: t+=' '+RISO[n]+' '
        elif n=='sigh' and t.strip(): P.append((t,.45));t='' # tema sério: o suspiro vira silêncio
    if t.strip(): P.append((t,0))
    return [(re.sub(r'\s+',' ',x).strip(),s) for x,s in P if re.search(r'\w',x)]
def apara(b):
    a=array.array('h',b);n=240;e=[max(map(abs,a[i:i+n]),default=0) for i in range(0,len(a),n)];v=[i for i,x in enumerate(e) if x>250]
    return a[max(0,v[0]-4)*n:(v[-1]+9)*n] if v else a
async def grava(t,r,p):
    for k in range(3):
        try:
            b=io.BytesIO()
            async for c in edge_tts.Communicate(t,VOZ,rate=f'{r:+d}%',pitch=f'{p:+d}Hz',proxy=PROXY).stream():
                if c['type']=='audio': b.write(c['data'])
            return b.getvalue()
        except Exception as e:
            if k==2: raise RuntimeError(f'a voz reserva não respondeu ({type(e).__name__}); confira a internet e rode de novo')
            await asyncio.sleep(1.5*(k+1))
async def main(arq,sai):
    A=json.load(open(arq,encoding='utf-8-sig'));cs=[c for c in A['cenas'] if c.get('fala')]
    L=[]
    for c in cs:
        e=A.get('voz_estilo') or '';serio=grave(c.get('jeito')) or grave(e) or bool(c.get('silencio'));r,p=JEITO[0][1] if serio else prosodia(c.get('jeito') or e);ps=partes(c['fala'],serio)
        for k,(t,s) in enumerate(ps): L.append((t,r,p,s if k<len(ps)-1 else max(s,.32)))
    if not L: sys.exit('nenhuma fala para gravar')
    if not shutil.which('ffmpeg'): sys.exit('falta o ffmpeg: rode faz.py preparar')
    sem=asyncio.Semaphore(3)
    async def um(x):
        async with sem: return await grava(x[0],x[1],x[2])
    M=await asyncio.gather(*map(um,L));o=array.array('h')
    for m,x in zip(M,L):
        w=subprocess.run(['ffmpeg','-nostdin','-v','error','-i','-','-f','s16le','-ar',str(SR),'-ac','1','-'],input=m,capture_output=True,check=True).stdout
        o+=apara(w);o+=array.array('h',bytes(2*int(SR*x[3])))
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-f','s16le','-ar',str(SR),'-ac','1','-i','-',sai],input=o.tobytes(),check=True)
    print(f'ok {sai} {len(o)/SR:.1f} s, {len(L)} trechos')
if __name__=='__main__':
    try: asyncio.run(main(*sys.argv[1:3]))
    except RuntimeError as e: sys.exit(str(e))
