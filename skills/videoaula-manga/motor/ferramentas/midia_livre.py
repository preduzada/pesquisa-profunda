"""Busca e baixa mídia real de licença livre no Wikimedia Commons, em série, guardando crédito.
uso: midia_livre.py buscar "texto" [n]   |   midia_livre.py baixar "File:Nome.ext" destino [largura]"""
import json,sys,time,urllib.parse,urllib.request,urllib.error,re,os
UA={"User-Agent":"AulaColagem/1.0 (generic educational video tool) python-urllib"}
LIVRE=re.compile(r"^(public domain|pd|cc0|cc by( |-|$)(?!nc|nd)|cc by-sa|no restrictions)",re.I)
def pega(u,t=60):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t).read()
        except urllib.error.HTTPError as e:
            if e.code not in(429,503): raise
            time.sleep(min(20,int(e.headers.get("retry-after") or 4)+k*3))
    raise SystemExit("bloqueado: tente depois")
def api(**k):
    u="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(dict(k,action="query",format="json",prop="imageinfo",iiprop="url|size|extmetadata"))
    for n in range(5):
        r=json.loads(pega(u))
        if "error" not in r: return r
        time.sleep(4+n*5) # "too busy" vem com HTTP 200: não é busca vazia
    raise SystemExit("Commons recusou: "+r["error"].get("info","")+" (não é falta de resultado; tente depois)")
def linha(p):
    i=p["imageinfo"][0];m=i.get("extmetadata",{});g=lambda c:re.sub("<[^>]+>","",m.get(c,{}).get("value","")).strip()
    return dict(titulo=p["title"],w=i["width"],h=i["height"],licenca=g("LicenseShortName"),autor=g("Artist")[:90],data=g("DateTimeOriginal")[:40],url=i["url"].split("?")[0],pagina=i["descriptionurl"])
if __name__=="__main__":
    if sys.argv[1]=="buscar":
        d=api(generator="search",gsrnamespace=6,gsrlimit=int(sys.argv[3]) if len(sys.argv)>3 else 8,gsrsearch=sys.argv[2]).get("query",{}).get("pages",{})
        if not d: print("nada encontrado: tente menos palavras, em inglês ou o nome científico")
        for p in sorted(d.values(),key=lambda x:x["index"]):
            l=linha(p);print("LIVRE" if LIVRE.match(l["licenca"]) else "NAO  ",l["w"],l["h"],l["licenca"],"|",l["titulo"],"|",l["autor"][:40],"|",l["data"][:10])
    else:
        t,dest=sys.argv[2],sys.argv[3];k=dict(titles=t)
        if len(sys.argv)>4:k["iiurlwidth"]=sys.argv[4]
        p=list(api(**k)["query"]["pages"].values())[0];l=linha(p)
        if not LIVRE.match(l["licenca"]): raise SystemExit("licença não livre: "+l["licenca"])
        u=p["imageinfo"][0].get("thumburl") or l["url"]
        b=pega(u.split("?")[0],120)
        if b[:15].lower().startswith(b"<!doctype"): raise SystemExit("veio página, não mídia")
        open(dest,"wb").write(b);c=os.path.join(os.path.dirname(dest) or ".","CREDITOS.json");x=json.load(open(c,encoding="utf-8")) if os.path.exists(c) else {}
        x[os.path.basename(dest)]=l;json.dump(x,open(c,"w",encoding="utf-8"),ensure_ascii=False,indent=1);print("ok",dest,len(b),"| crédito:",l["autor"][:60],"·",l["data"][:10],"·",l["licenca"])
