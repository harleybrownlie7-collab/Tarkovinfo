#!/usr/bin/env python3
"""Poll public Tarkov.dev datasets and publish human-readable data changes."""
import gzip, hashlib, json, re, time, urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"; DATA.mkdir(exist_ok=True)
STATE=DATA/"tarkov-game-baseline.json.gz"
FEED=DATA/"tarkov-game-changes.json"
API="https://json.tarkov.dev/"
MODES=("pve","regular","pvp-season")
SOURCES=("maps","tasks","items","traders")
UA="TarkovInfoChangeMonitor/2.1"
IGNORED_FIELDS={"updated","updatedat","lastupdated","lastupdatedat","timestamp","lastmodified","lastmodifiedat","createdat","created","modifiedat","syncedat","lastseen","lastseenat","avg24hprice","changelast48h","changelast48hpercent","lastscan","lastlowprice","lastoffercount","low24hprice","high24hprice","avgprice","fleaoffers","offerscount","change48h","change48hpercent","resettime","nickname"}

def get_json(url):
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=90) as response: return json.load(response)

def canonical(obj): return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False)
def digest(obj): return hashlib.sha256(canonical(obj).encode()).hexdigest()
def nice(value):
    if value is None: return "None"
    if isinstance(value,bool): return "Yes" if value else "No"
    if isinstance(value,(dict,list)): return f"{len(value)} entries"
    s=str(value)
    return s if len(s)<100 else s[:97]+"..."

def title(value):
    text=str(value).replace("_"," ").replace("-"," ")
    text=re.sub(r"([a-z0-9])([A-Z])",r"\1 \2",text)
    return text.strip().title()

def normalise(payload, source):
    # API feeds may wrap records in source/data keys or return dictionaries keyed by IDs.
    obj=payload
    for _ in range(4):
        if isinstance(obj,dict) and source in obj and isinstance(obj[source],(dict,list)):
            obj=obj[source]; continue
        if isinstance(obj,dict) and "data" in obj and isinstance(obj["data"],(dict,list)):
            obj=obj["data"]; continue
        break
    if isinstance(obj,list):
        return {str(x.get("id") or x.get("uid") or x.get("name") or i):x for i,x in enumerate(obj) if isinstance(x,dict)}
    if not isinstance(obj,dict): return {}
    # A keyed catalogue (most commonly items) is a set of individual records.
    if obj and all(isinstance(v,dict) for v in obj.values()):
        return {str(v.get("id") or v.get("uid") or k):v for k,v in obj.items()}
    return {str(k):v for k,v in obj.items()}

TRADER_NAMES={"54cb50c76803fa8b248b4571":"Prapor","54cb57776803fa99248b456e":"Therapist","579dc571d53a0658a154fbec":"Fence","58330581ace78e27b8b10cee":"Skier","5935c25fb3acc3127c3d8cd9":"Peacekeeper","5a7c2eca46aef81a7ca2145d":"Mechanic","5ac3b934156ae10c4430e83c":"Ragman","5c0647fdd443bc2504c2d371":"Jaeger"}

def display_name(source,key,obj,translations=None):
    if source=="traders" and str(key) in TRADER_NAMES: return TRADER_NAMES[str(key)]
    if isinstance(obj,dict):
        for field in ("name","shortName","nickname","mapName","title"):
            value=obj.get(field)
            if value and str(value).strip().lower() not in {"name","nickname","unknown","null","none"}:
                if translations and isinstance(value,str) and value in translations:
                    return str(translations[value])
                return str(value)
        if translations:
            for suffix in ("Name","ShortName"):
                translated=translations.get(str(key)+" "+suffix)
                if translated: return str(translated)
    prefix={"maps":"Map data","tasks":"Quest","items":"Item","traders":"Trader data"}.get(source,"Game data")
    if source=="traders": return prefix
    short=str(key)
    return f"{prefix} · {short[:8]}…" if len(short)>12 else f"{prefix} · {short}"

def changed_fields(before,after,prefix=""):
    if isinstance(before,dict) and isinstance(after,dict):
        out=[]
        for k in sorted(set(before)|set(after)):
            # API bookkeeping timestamps change on refresh and are not gameplay changes.
            if str(k).replace("_","").replace("-","").lower() in IGNORED_FIELDS:
                continue
            p=f"{prefix}.{k}" if prefix else str(k)
            if k not in before: out.append((p,None,after[k],"added"))
            elif k not in after: out.append((p,before[k],None,"removed"))
            else: out.extend(changed_fields(before[k],after[k],p))
            if len(out)>=8: break
        return out
    if canonical(before)!=canonical(after): return [(prefix,before,after,"modified")]
    return []

def summarise_field(path,before,after,kind):
    leaf=path.split(".")[-1]
    label=title(leaf)
    if kind=="added": return f"{label} added: {nice(after)}"
    if kind=="removed": return f"{label} removed (was {nice(before)})"
    return f"{label} changed from {nice(before)} to {nice(after)}"

def main():
    previous={}
    if STATE.exists():
        try:
            with gzip.open(STATE,"rt",encoding="utf-8") as f: saved=json.load(f)
            if saved.get("_format")==2: previous=saved.get("records",{})
        except Exception: previous={}
    current={}; detected=[]; now=int(time.time())
    translations={}
    try:
        raw_translations=get_json(API+"regular/items_en")
        if isinstance(raw_translations,dict): translations=raw_translations.get("data",raw_translations)
    except Exception as exc:
        print(f"Could not load English item names: {exc}")
    for mode in MODES:
        current[mode]={}
        for source in SOURCES:
            payload=get_json(API+mode+"/"+source)
            indexed=normalise(payload,source)
            current[mode][source]=indexed
            old=previous.get(mode,{}).get(source)
            if old is None: continue
            for key,obj in indexed.items():
                name=display_name(source,key,obj,translations if source=="items" else None)
                if key not in old:
                    detected.append({"time":now,"mode":mode,"source":source,"kind":"ADDED","name":name,"summary":f"New {source[:-1] if source.endswith('s') else source} record added.","field":"New record"})
                else:
                    fields=changed_fields(old[key],obj)
                    if source=="items":
                        fields=[x for x in fields if x[0].split(".")[-1].replace("_","").replace("-","").lower() not in IGNORED_FIELDS]
                    for path,before,after,kind in fields:
                        detected.append({"time":now,"mode":mode,"source":source,"kind":"MODIFIED" if kind=="modified" else kind.upper(),"name":name,"field":title(path),"summary":summarise_field(path,before,after,kind),"before":nice(before),"after":nice(after)})
            for key,obj in old.items():
                if key not in indexed:
                    detected.append({"time":now,"mode":mode,"source":source,"kind":"REMOVED","name":display_name(source,key,obj,translations if source=="items" else None),"field":"Record","summary":f"{display_name(source,key,obj)} no longer appears in the public feed."})
            print(f"{mode}/{source}: {len(indexed)} records; compared")
    history=[]
    if FEED.exists():
        try:
            history=json.loads(FEED.read_text(encoding="utf-8")).get("changes",[])
            # Drop legacy whole-feed dumps and metadata-only noise from the old monitor.
            history=[x for x in history if x.get("summary") and x.get("source") not in {"items","traders"} and x.get("field","").replace("_","").replace("-","").lower() not in IGNORED_FIELDS]
        except Exception: history=[]
    if detected: history=detected+history
    history=history[:1500]
    with gzip.open(STATE,"wt",encoding="utf-8",compresslevel=9) as f: json.dump({"_format":2,"records":current},f,separators=(",",":"),ensure_ascii=False)
    out={"checked_at":now,"source":"Tarkov.dev public JSON feeds","modes":list(MODES),"sources":list(SOURCES),"baseline_ready":True,"last_scan_changes":len(detected),"changes":history}
    FEED.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    print(f"Published {len(detected)} readable field changes; history contains {len(history)} records.")

if __name__=="__main__": main()
