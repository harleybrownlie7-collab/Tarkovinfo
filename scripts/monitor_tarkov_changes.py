#!/usr/bin/env python3
"""Poll public Tarkov.dev datasets and publish a compact automatic change log."""
import gzip, hashlib, json, os, time, urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"; DATA.mkdir(exist_ok=True)
STATE=DATA/"tarkov-game-baseline.json.gz"
FEED=DATA/"tarkov-game-changes.json"
API="https://json.tarkov.dev/"
MODES=("pve","regular","pvp-season")
SOURCES=("maps","tasks","items","traders")
UA="TarkovInfoChangeMonitor/1.0 (public game-data comparison)"

def get_json(url):
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=90) as response:
        return json.load(response)

def records(payload):
    if isinstance(payload,list): return payload
    if isinstance(payload,dict):
        for key in ("maps","tasks","items","traders","data"):
            if isinstance(payload.get(key),list): return payload[key]
        if isinstance(payload.get("data"),dict): return records(payload["data"])
        return [dict({"id":k},**v) if isinstance(v,dict) else {"id":k,"value":v} for k,v in payload.items()]
    return []

def canonical(obj):
    return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False)

def record_key(obj):
    if isinstance(obj,dict):
        for key in ("id","uid","bsgId","name","normalizedName"):
            if obj.get(key) is not None: return str(obj[key])
    return hashlib.sha256(canonical(obj).encode()).hexdigest()[:24]

def compact_value(v):
    s=canonical(v)
    return s if len(s)<=700 else s[:697]+"..."

def main():
    previous={}
    if STATE.exists():
        with gzip.open(STATE,"rt",encoding="utf-8") as f: previous=json.load(f)
    current={}; detected=[]; now=int(time.time())
    for mode in MODES:
        current[mode]={}
        for source in SOURCES:
            payload=get_json(API+mode+"/"+source)
            items=records(payload.get("data") if isinstance(payload,dict) and "data" in payload else payload)
            indexed={record_key(x):x for x in items}
            current[mode][source]={k:hashlib.sha256(canonical(v).encode()).hexdigest() for k,v in indexed.items()}
            old=previous.get(mode,{}).get(source)
            if old is None: continue
            for key,obj in indexed.items():
                if key not in old:
                    detected.append({"time":now,"mode":mode,"source":source,"kind":"ADDED","id":key,"name":str(obj.get("name",key)) if isinstance(obj,dict) else key,"details":compact_value(obj)})
                elif old[key] != current[mode][source][key]:
                    detected.append({"time":now,"mode":mode,"source":source,"kind":"MODIFIED","id":key,"name":str(obj.get("name",key)) if isinstance(obj,dict) else key,"details":compact_value(obj)})
            for key in old.keys()-indexed.keys():
                detected.append({"time":now,"mode":mode,"source":source,"kind":"REMOVED","id":key,"name":key,"details":"Record no longer appears in the public feed."})
            print(f"{mode}/{source}: {len(indexed)} records; compared")
    # Preserve a rolling public history; first run intentionally establishes baseline only.
    history=[]
    if FEED.exists():
        try: history=json.loads(FEED.read_text(encoding="utf-8")).get("changes",[])
        except Exception: history=[]
    if detected: history=detected+history
    history=history[:1000]
    with gzip.open(STATE,"wt",encoding="utf-8",compresslevel=9) as f: json.dump(current,f,separators=(",",":"))
    out={"checked_at":now,"source":"Tarkov.dev public JSON feeds","modes":list(MODES),"sources":list(SOURCES),"baseline_ready":bool(previous),"last_scan_changes":len(detected),"changes":history}
    FEED.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    print(f"Published {len(detected)} changes; history contains {len(history)} records.")

if __name__=="__main__": main()
