import json,re,pathlib,urllib.request,urllib.parse,io,time,concurrent.futures,unicodedata
from PIL import Image
root=pathlib.Path(".")
catalog=json.loads((root/"poster-catalog.json").read_text())
html=(root/"index.html").read_text()
entries={}
for m in re.finditer(r'\["([^"\n]+)"\s*,\s*"([^"\n]+)"\s*,\s*(19\d\d|20\d\d)\s*,',html):
    title,genre,year=m.groups()
    if len(title)<100 and not title.startswith("http"):
        tail=html[m.end():m.end()+90]
        typ="Series" if re.match(r'\s*"#[0-9a-fA-F]+"\s*,\s*"Series"',tail) else "Movies" if re.match(r'\s*"#[0-9a-fA-F]+"\s*,\s*"Movies"',tail) else "Unknown"
        k=title+"|"+year
        if k not in entries or entries[k][2]=="Unknown": entries[k]=(title,int(year),typ)
for m in re.finditer(r'(?:name|title)\s*:\s*"([^"\n]+)"\s*,\s*year\s*:\s*(19\d\d|20\d\d)',html):
    t,y=m.groups(); entries.setdefault(t+"|"+y,(t,int(y),"Series"))
for k in catalog.get("wikipedia",{}):
    t,y=k.rsplit("|",1);entries[k]=(t,int(y),"Movies")
runtime_path=root/"runtime-catalog.json"
runtime_art={}
if runtime_path.exists():
    for row in json.loads(runtime_path.read_text()):
        k=row["title"]+"|"+str(row["year"])
        entries[k]=(row["title"],row["year"],row["type"])
        if row.get("artwork"):runtime_art[k]=row["artwork"]
def get(url):
    req=urllib.request.Request(url,headers={"User-Agent":"StreamOnePosterCatalog/1.0 (personal media catalog; contact via github.com/chosenmarketingai-blip/Tv-app1)","Accept":"*/*"})
    with urllib.request.urlopen(req,timeout=15) as r:return r.read(12000000)
def api(base,params):return json.loads(get(base+"?"+urllib.parse.urlencode(params)))
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize("NFKD",str(s)).lower())
def candidates(k,t,y,typ):
    if k in runtime_art:yield runtime_art[k],"Runtime catalog provider artwork"
    if typ!="Movies":
        try:
            for x in api("https://api.tvmaze.com/search/shows",{"q":t}):
                s=x["show"]
                if norm(s["name"])==norm(t) and abs(int((s.get("premiered") or "0000")[:4])-y)<=1:
                    yield (s.get("image") or {}).get("original"),"TVmaze"
        except Exception:pass
    if typ!="Series":
        try:
            for x in api("https://itunes.apple.com/search",{"country":"US","media":"movie","entity":"movie","limit":25,"term":t}).get("results",[]):
                if norm(x.get("trackName"))==norm(t) and abs(int(x.get("releaseDate","0000")[:4])-y)<=1:
                    yield x.get("artworkUrl100","").replace("100x100bb","600x600bb"),"Apple iTunes"
        except Exception:pass
    if k in catalog.get("wikipedia",{}):
        try:
            j=api("https://en.wikipedia.org/w/api.php",{"action":"query","titles":catalog["wikipedia"][k],"redirects":1,"prop":"pageimages","piprop":"thumbnail","pilicense":"any","pithumbsize":500,"format":"json"})
            p=next(iter(j["query"]["pages"].values()));yield p.get("thumbnail",{}).get("source"),"Wikipedia"
        except Exception:pass
    # Wikidata matches film title and publication year; artwork must be a portrait.
    if typ!="Series":
        try:
            query='SELECT ?item ?image ?date WHERE { ?item rdfs:label '+json.dumps(t)+'@en; wdt:P31/wdt:P279* wd:Q11424; wdt:P577 ?date; wdt:P18 ?image. FILTER(YEAR(?date) = '+str(y)+') } LIMIT 8'
            j=api("https://query.wikidata.org/sparql",{"query":query,"format":"json"})
            for row in j.get("results",{}).get("bindings",[]):
                yield row["image"]["value"].replace("http://","https://",1),"Wikidata"
        except Exception:pass
        try:
            pages=[t+" ("+str(y)+" film)",t+" (film)",t]
            if k in catalog.get("wikipedia",{}):pages.insert(0,catalog["wikipedia"][k])
            for title in dict.fromkeys(pages):
                j=api("https://en.wikipedia.org/w/api.php",{"action":"query","titles":title,"redirects":1,"prop":"pageimages|extracts","exintro":1,"explaintext":1,"piprop":"thumbnail","pilicense":"any","pithumbsize":500,"format":"json"})
                p=next(iter(j["query"]["pages"].values()))
                intro=p.get("extract","")
                if str(y) not in intro or not re.search(r'\b(film|movie)\b',intro,re.I):continue
                yield p.get("thumbnail",{}).get("source"),"Wikipedia"
        except Exception:pass
    if typ!="Movies":
        aliases={"Father Brown (1974)":"Father Brown","Bizarre Foods With Andrew Zimmern":"Bizarre Foods with Andrew Zimmern","America's Test Kitchen":"America's Test Kitchen","Anthony Bourdain: A Cook's Tour":"A Cook's Tour"}
        try:
            name=aliases.get(t,t)
            rows=api("https://api.tvmaze.com/search/shows",{"q":name})
            exact=[x["show"] for x in rows if norm(x["show"]["name"])==norm(name) and (x["show"].get("image") or {}).get("original")]
            # Season-year catalog entries may postdate the series premiere.
            if len(exact)==1 and int((exact[0].get("premiered") or "9999")[:4])<=y:
                yield exact[0]["image"]["original"],"TVmaze (unique exact series title)"
        except Exception:pass
    # Existing provider-supplied catalog artwork, validated before saving.
    for m in re.finditer(r'\["([^"\n]+)"\s*,\s*"[^"\n]+"\s*,\s*(19\d\d|20\d\d)\s*,\s*"#[^"]+"\s*,\s*"Movies"\s*,\s*"[^"]+"\s*,\s*"[^"]+"\s*,\s*"(https://[^"]+)"\]',html):
        if m[1]==t and int(m[2])==y:yield m[3],"Existing provider artwork"

out=root/"posters";out.mkdir(exist_ok=True)
posters=catalog.setdefault("posters",{})
sources=catalog.setdefault("sources",{})
def valid(path):
    try:
        with Image.open(path) as im: return im.width>=100 and 1.3<=im.height/im.width<=2.1
    except Exception:return False
def work(item):
    k,(t,y,typ)=item
    old=posters.get(k)
    if old and isinstance(old,str) and old.startswith("posters/") and valid(root/old):return k,old,sources.get(k),None
    for u,source in candidates(k,t,y,typ):
        if not u or not u.startswith("https://"):continue
        try:
            im=Image.open(io.BytesIO(get(u)))
            if im.width<100 or not 1.3<=im.height/im.width<=2.1:continue
            im=im.convert("RGB");im.thumbnail((500,750))
            import hashlib
            file=out/(re.sub(r'[^a-z0-9]+','-',t.lower()).strip('-')[:65]+"-"+str(y)+"-"+hashlib.sha256(k.encode()).hexdigest()[:8]+".jpg")
            im.save(file,quality=88,optimize=True)
            return k,file.as_posix(),{"provider":source,"url":u},None
        except Exception:continue
    return k,None,None,"No validated portrait found"
missing=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    for k,path,source,error in pool.map(work,entries.items()):
        if path:posters[k]=path;sources[k]=source;print("SAVED",k,path,flush=True)
        else:missing.append(k);print("MISSING",k,flush=True)
catalog["missing"]=sorted(missing)
(root/"poster-catalog.json").write_text(json.dumps(catalog,indent=2,ensure_ascii=False)+"\n")
print(f"Stored {len(posters)} posters; {len(missing)} missing; {len(entries)} candidates")
