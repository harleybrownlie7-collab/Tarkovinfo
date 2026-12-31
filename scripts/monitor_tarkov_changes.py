#!/usr/bin/env python3
"""Poll public Tarkov.dev datasets and publish human-readable data changes."""
import gzip, hashlib, html, json, re, time, urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"; DATA.mkdir(exist_ok=True)
STATE=DATA/"tarkov-game-baseline.json.gz"
FEED=DATA/"tarkov-game-changes.json"
API="https://json.tarkov.dev/"
MODES=("pve","regular","pvp-season")
SOURCES=("maps","tasks","items","traders","barters","crafts","hideout","season")
UA="TarkovInfoChangeMonitor/2.1"
IGNORED_FIELDS={"updated","updatedat","lastupdated","lastupdatedat","timestamp","lastmodified","lastmodifiedat","createdat","created","modifiedat","syncedat","lastseen","lastseenat","avg24hprice","changelast48h","changelast48hpercent","lastscan","lastlowprice","lastoffercount","low24hprice","high24hprice","avgprice","fleaoffers","offerscount","change48h","change48hpercent","resettime","restockamount","restockquantity","stockamount","availableamount","nickname","buyfromtrader","sellfromtrader","selltoflea","traderoffers","barteroffers","taskimagelink","imagelink","image512pxlink","iconlink","gridimagelink","wikilink","taskunlock","questunlock"}

def get_json(url):
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=90) as response: return json.load(response)

def canonical(obj): return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False)
def digest(obj): return hashlib.sha256(canonical(obj).encode()).hexdigest()
def nice(value):
    if value is None: return "None"
    if isinstance(value,bool): return "Yes" if value else "No"
    if isinstance(value,(dict,list)): return str(len(value))+" entries"
    s=str(value)
    return s if len(s)<100 else s[:97]+"..."

def detail_value(value):
    if isinstance(value,dict):
        for k in ("name","Name","shortName","short_name","nickname","bossName","boss_name","bossTypeName","boss","Boss","mob","type","Type","zone","Zone","normalizedName"):
            v=value.get(k)
            if v not in (None,"","Name") and not isinstance(v,(dict,list)):
                return BOSS_NAMES.get(str(v),str(v))
        raw_id=value.get("id") or value.get("Id")
        if raw_id:
            raw_id=str(raw_id)
            if raw_id in MAP_NAMES: return MAP_NAMES[raw_id]
            if re.fullmatch(r"[a-f0-9]{20,}",raw_id,re.I): return "Game record (name unavailable)"
            return raw_id
        return ", ".join(str(k)+"="+str(v) for k,v in list(value.items())[:5] if not isinstance(v,(dict,list))) or "Structured record"
    text=str(value)
    if re.fullmatch(r"[a-f0-9]{20,}",text,re.I):
        return MAP_NAMES.get(text,"Game record (name unavailable)")
    return text

def exact_diff(before,after,path="",limit=50000):
    out=[]
    def walk(old,new,p):
        if len(out)>=limit: return
        if isinstance(old,dict) and isinstance(new,dict):
            for key in sorted(set(old)|set(new)):
                if str(key).replace("_","").replace("-","").lower() in IGNORED_FIELDS: continue
                q=f"{p}.{key}" if p else str(key)
                if key not in old: out.append({"path":q,"kind":"added","before":None,"after":detail_value(new[key])})
                elif key not in new: out.append({"path":q,"kind":"removed","before":detail_value(old[key]),"after":None})
                else: walk(old[key],new[key],q)
                if len(out)>=limit: break
        elif isinstance(old,list) and isinstance(new,list):
            def ident(item,index):
                if isinstance(item,dict):
                    # Prefer stable gameplay identity over list position. Boss records
                    # are keyed by mob; enemy rosters often contain primitive IDs.
                    for key in ("name","shortName","bossName","boss_name","bossTypeName","type","zone","position","boss","mob","id","uid"):
                        if item.get(key) not in (None,""): return key+":"+canonical(item[key])
                # Primitive roster values (e.g. bossKilla) are identities, not slots.
                if isinstance(item,(str,int,float,bool)) or item is None:
                    return "value:"+canonical(item)
                return "index:"+str(index)
            oi={ident(v,i):v for i,v in enumerate(old)}; ni={ident(v,i):v for i,v in enumerate(new)}
            for key in sorted(set(oi)|set(ni)):
                q=f"{p}[{key}]"
                if key not in oi: out.append({"path":q,"kind":"added","before":None,"after":detail_value(ni[key])})
                elif key not in ni: out.append({"path":q,"kind":"removed","before":detail_value(oi[key]),"after":None})
                else:
                    start=len(out)
                    walk(oi[key],ni[key],q)
                    # Preserve seller/currency metadata for nested trader price edits.
                    if "selltotrader" in p.lower() or "buyfromtrader" in p.lower():
                        old_entry=oi[key] if isinstance(oi[key],dict) else {}
                        new_entry=ni[key] if isinstance(ni[key],dict) else {}
                        context={}
                        for field in ("trader","traderId","trader_id","vendor","vendorId","vendor_id","currency","currencyItem","priceRUB","source","requirements","minTraderLevel","taskUnlock"):
                            value=new_entry.get(field,old_entry.get(field))
                            if value not in (None,"",[],{}): context[field]=detail_value(value)
                        for row in out[start:]:
                            if context: row["context"]=context
                if len(out)>=limit: break
        elif canonical(old)!=canonical(new):
            out.append({"path":p,"kind":"modified","before":nice(old),"after":nice(new)})
    walk(before,after,path)
    return out
def list_diff(before,after):
    return exact_diff(before,after)


def boss_id_from_path(path):
    """Extract a stable Tarkov boss ID from a nested boss-array diff path."""
    match=re.search(r'bosses\[mob:"([^"]+)"\]',str(path))
    if match: return match.group(1)
    match=re.search(r'bosses\[(?:name|bossName):"([^"]+)"\]',str(path))
    return match.group(1) if match else ""


def boss_change_summary(map_name, details):
    """Turn nested boss diffs into specific, correctly classified alerts."""
    summaries=[]
    for detail in details if isinstance(details,list) else []:
        path=str(detail.get("path",""))
        boss_id=boss_id_from_path(path)
        if not boss_id: continue
        boss=BOSS_NAMES.get(boss_id,boss_id)
        leaf=path.rsplit(".",1)[-1].lower().replace("_","").replace("-","")
        kind=detail.get("kind")
        if re.search(r"^bosses\[",path) and kind in {"added","removed"}:
            action="added to" if kind=="added" else "removed from"
            summaries.append(f"{boss} {action} {map_name}")
            continue
        if leaf in {"spawnchance","spawnrate","spawnprobability","probability","chance"}:
            before=detail.get("before"); after=detail.get("after")
            try:
                old=float(before); new=float(after)
                # Tarkov.dev spawnChance is represented as a percentage in the
                # map boss dataset. Preserve the raw numeric value as percentage.
                summaries.append(f"{boss} spawn chance on {map_name}: {old:g}% → {new:g}%")
            except (TypeError,ValueError):
                summaries.append(f"{boss} spawn chance on {map_name} changed: {before} → {after}")
        elif leaf in {"spawntime","spawninterval","time"}:
            summaries.append(f"{boss} spawn timing on {map_name} changed: {detail.get('before')} → {detail.get('after')} (not a spawn-rate change)")
        elif leaf in {"spawnmode","difficulty","players","zone","zonename","spawnconditions","conditions"}:
            summaries.append(f"{boss} spawn conditions on {map_name} changed ({title(leaf)}): {detail.get('before')} → {detail.get('after')}")
        else:
            summaries.append(f"{boss} data on {map_name} changed ({title(leaf)}): {detail.get('before')} → {detail.get('after')}")
    return summaries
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

TRADER_NAMES={"54cb50c76803fa8b248b4571":"Prapor","54cb57776803fa99248b456e":"Therapist","579dc571d53a0658a154fbec":"Fence","58330581ace78e27b8b10cee":"Skier","5935c25fb3acc3127c3d8cd9":"Peacekeeper","5a7c2eca46aef81a7ca2145d":"Mechanic","5ac3b934156ae10c4430e83c":"Ragman","5c0647fdd443bc2504c2d371":"Jaeger","6617beeaa9cfa777ca915b7c":"Ref"}
BOSS_NAMES={"bossBully":"Reshala","bossKilla":"Killa","bossGluhar":"Glukhar","bossSanitar":"Sanitar","bossTagilla":"Tagilla","bossKojaniy":"Shturman","bossZryachiy":"Zryachiy","bossKnight":"Knight","bossBoar":"Kaban","bossKolontay":"Kolontay","bossPartisan":"Partisan","bossPovodyr":"Povodyr","povodyr":"Povodyr","followerPovodyr":"Povodyr Follower","bossCultistPriest":"Cultist Priest","sectantPriest":"Cultist Priest","sectantWarrior":"Cultist Warrior","followerBully":"Reshala Guard","followerGluharAssault":"Glukhar Guard","followerGluharScout":"Glukhar Scout","followerGluharSecurity":"Glukhar Security","followerSanitar":"Sanitar Guard","followerTagilla":"Tagilla","followerZryachiy":"Zryachiy Guard","followerBigPipe":"Big Pipe","followerBirdEye":"Birdeye","followerKnight":"Knight","followerKolontayAssault":"Kolontay Guard","followerKolontaySecurity":"Kolontay Security","pmcBot":"PMC","assault":"Scav"}
MAP_NAMES={"56f40101d2720b2a4d8b45d6":"Customs","55f2d3fd4bdc2d5f408b4567":"Factory","59fc81d786f774390775787e":"Factory (Night)","5704e3c2d2720bac5b8b4567":"Woods","5704e4dad2720bb55b8b4567":"Lighthouse","5704e554d2720bac5b8b456e":"Shoreline","5704e5fad2720bc05b8b4567":"Reserve","5714dbc024597771384a510d":"Interchange","5714dc692459777137212e12":"Streets of Tarkov","5b0fc42d86f7744a585f9105":"The Lab","653e6760052c01c1c805532f":"Ground Zero","65b8d6f5cdde2479cb2a3125":"Ground Zero 21+","65cc8f81a9aac3e77d0cfd3e":"Icebreaker","6733700029c367a3d40b02af":"The Labyrinth","69af492a4819ea4ba10a69c5":"Terminal"}

def barter_context(key,obj,translations=None):
    """Resolve barter item and trader labels from nested API records.

    Barter records contain ContainedItem objects (item + count). The previous
    implementation only inspected the outer count and missed the nested item.id.
    """
    translations=translations or {}
    items=[]; traders=[]
    def add_item(raw):
        if raw in (None,""): return
        raw=str(raw).strip()
        name=translations.get(raw) or translations.get(raw+" Name") or raw
        if name.lower() not in {"name","unknown","none","null"} and name not in items:
            items.append(name)
    def add_trader(raw):
        if raw in (None,""): return
        raw=str(raw).strip()
        raw=re.sub(r"\s+Nickname$", "", raw, flags=re.I).strip()
        name=TRADER_NAMES.get(raw)
        if not name and not re.fullmatch(r"[a-f0-9]{20,}",raw,re.I):
            name=translations.get(raw) or raw
        if not name: return
        if name.lower() not in {"name","unknown","none","null"} and name not in traders:
            traders.append(name)
    def walk(value,path=(),depth=0):
        if depth>8: return
        if isinstance(value,dict):
            lower_path=[str(x).lower() for x in path]
            item_context=any(x in {"item","items","requireditems","rewarditems","reward","output","containeditem"} for x in lower_path)
            trader_context=any(x in {"trader","traders","vendor","source"} for x in lower_path)
            for k,v in value.items():
                key_name=str(k).lower()
                if isinstance(v,(dict,list)):
                    walk(v,path+(key_name,),depth+1)
                elif isinstance(v,str) and v.strip():
                    if key_name=="name" and trader_context:
                        add_trader(v)
                    elif key_name in {"name","shortname","basename","itemname","rewardname","requireditemname"} and (item_context or key_name!="name"):
                        add_item(v)
                    elif key_name in {"itemid","item_id","rewardid","reward_id","templateid","template_id","requireditemid","required_item_id"}:
                        add_item(v)
                    elif key_name in {"item","requireditem","required_item","reward","output","produceditem"}:
                        add_item(v)
                    elif key_name=="id":
                        if trader_context: add_trader(v)
                        elif item_context: add_item(v)
                    elif key_name in {"traderid","trader_id","vendorid","vendor_id","trader","vendor","vendorname","tradername"}:
                        add_trader(v)
    walk(obj)
    # Some compact records key translations directly by the barter record ID.
    if not items:
        translated=translations.get(str(key)+" Name") or translations.get(str(key))
        if translated and str(translated).strip().lower() not in {"name","unknown","none","null"}:
            items.append(str(translated))
    return {"items":items[:8],"traders":traders[:4]}

def object_context(source,key,obj,translations=None):
    translations=translations or {}; context={"sourceKey":str(key)}
    if isinstance(obj,dict):
        for field in ("id","uid","shortName","baseName","name","Name","title","nickname","traderId","trader_id","traderName","trader","vendorId","vendor_id","vendorName","vendor","stationName","craftName","bossName","mob"):
            value=obj.get(field)
            if value not in (None,"",[],{}): context[field]=value
        for field in ("item","reward","output","producedItem"):
            value=obj.get(field)
            if isinstance(value,dict):
                for sub in ("name","shortName","id","templateId"):
                    if value.get(sub) not in (None,""): context[field+sub.title()]=value[sub]
        for field in ("requiredItems","inputs","ingredients","items","requirements"):
            value=obj.get(field)
            if isinstance(value,list):
                context[field]=[{k:e[k] for k in ("name","shortName","id","itemId","item_id","templateId","template_id","count","quantity","item") if e.get(k) not in (None,"")} for e in value[:20] if isinstance(e,dict)]
    translated=translations.get(str(key)+" Name") or translations.get(str(key))
    if translated and str(translated).strip().lower() not in {"name","unknown","none","null"}: context["translatedName"]=str(translated)
    return context

def translation_value(translations,*keys):
    """Resolve translation keys case-insensitively across API naming variants."""
    if not isinstance(translations,dict): return None
    for key in keys:
        if key in translations and translations[key] not in (None,""): return translations[key]
        folded=str(key).casefold()
        for candidate,value in translations.items():
            if str(candidate).casefold()==folded and value not in (None,""): return value
    return None


def display_name(source,key,obj,translations=None):
    key_text=str(key).strip()
    # Map and quest feeds are translation dictionaries keyed by "<id> Name".
    map_id_match=re.match(r"^([a-f0-9]{24})\s+name$",key_text,re.I)
    if source=="maps":
        map_id=map_id_match.group(1).lower() if map_id_match else key_text.lower()
        if map_id in MAP_NAMES: return MAP_NAMES[map_id]
        translated=translation_value(translations,key_text,key_text+" Name")
        if translated and str(translated).strip().lower() not in {"name","unknown","null","none"}:
            return str(translated)
    if source=="traders" and key_text in TRADER_NAMES: return TRADER_NAMES[key_text]
    if source=="tasks":
        translated=translation_value(translations,key_text,key_text+" Name")
        if translated and str(translated).strip().lower() not in {"name","unknown","null","none"}:
            return str(translated)
    if source=="barters":
        context=barter_context(key_text,obj,translations)
        if context["items"] and context["traders"]: return " / ".join(context["items"][:3])+" — "+", ".join(context["traders"])
        if context["items"]: return " / ".join(context["items"][:3])+" barter"
        if context["traders"]: return "Barter with "+", ".join(context["traders"])
    if isinstance(obj,dict):
        for field in ("name","Name","shortName","ShortName","nickname","mapName","title","stationName","craftName","bossName"):
            value=obj.get(field)
            if value and str(value).strip().lower() not in {"name","nickname","unknown","null","none"}:
                if translations and isinstance(value,str) and value in translations: return str(translations[value])
                return str(value)
    translated=translation_value(translations,key_text+" Name",key_text)
    if translated and str(translated).strip().lower() not in {"name","unknown","null","none"}: return str(translated)
    return {"maps":"Map, boss and spawn data change","tasks":"Quest, achievement and prestige data change","items":"Item, ammunition and equipment data change","traders":"Trader data change","barters":"Trader barter data change","crafts":"Hideout craft data change","hideout":"Hideout station data change","season":"Season data change"}.get(source,"Game data change")

def nested_label_for_id(value,target):
    if isinstance(value,dict):
        if str(value.get("id") or value.get("uid") or "")==str(target):
            for field in ("name","shortName","normalizedName","description","title","type","label"):
                label=value.get(field)
                if label and not re.fullmatch(r"[a-f0-9]{20,}",str(label),re.I):
                    return str(label)
        for child in value.values():
            found=nested_label_for_id(child,target)
            if found: return found
    elif isinstance(value,list):
        for child in value:
            found=nested_label_for_id(child,target)
            if found: return found
    return ""


def parent_label_for_nested_id(records,target,source,translations):
    for record_key,record in records.items():
        if not isinstance(record,dict): continue
        if str(target) not in canonical(record): continue
        label=display_name(source,record_key,record,translations)
        if label and label not in {"Map, boss and spawn data change","Quest, achievement and prestige data change"} and not re.fullmatch(r"[a-f0-9]{20,}",str(label),re.I):
            return label
    return ""


def changed_fields(before,after,prefix="",limit=8):
    if isinstance(before,dict) and isinstance(after,dict):
        out=[]
        for k in sorted(set(before)|set(after)):
            # API bookkeeping timestamps change on refresh and are not gameplay changes.
            if str(k).replace("_","").replace("-","").lower() in IGNORED_FIELDS:
                continue
            p=f"{prefix}.{k}" if prefix else str(k)
            if k not in before: out.append((p,None,after[k],"added"))
            elif k not in after: out.append((p,before[k],None,"removed"))
            else: out.extend(changed_fields(before[k],after[k],p,limit))
            if len(out)>=limit: break
        return out
    if canonical(before)!=canonical(after): return [(prefix,before,after,"modified")]
    return []

def summarise_field(path,before,after,kind):
    leaf=path.split(".")[-1]
    label=title(leaf)
    if kind=="added": return f"{label} added: {nice(after)}"
    if kind=="removed": return f"{label} removed (was {nice(before)})"
    return f"{label} changed from {nice(before)} to {nice(after)}"



def is_publishable(change):
    source=str(change.get("source","")).lower()
    field=str(change.get("field","")).replace("_","").replace("-","").lower()
    if field in {"taskimagelink","imagelink","image512pxlink","iconlink","gridimagelink","wikilink","taskunlock","questunlock"}:
        return False
    if source=="maps" and "loot" in field:
        return False
    # Older monitor versions compared primitive enemy IDs by array index.
    # Those retained rows are ordering noise, not real roster changes.
    if source=="maps" and field=="enemies":
        details=change.get("details") if isinstance(change.get("details"),list) else []
        if details and all(str(d.get("path","")).startswith("enemies[index:") for d in details):
            return False
    # Ignore tiny floating-point jitter and duplicate quest marker positions.
    if source=="tasks" and field=="objectives":
        details=change.get("details") if isinstance(change.get("details"),list) else []
        meaningful=[]
        for detail in details:
            path=str(detail.get("path",""))
            if "possibleLocations" not in path or "positions[" not in path:
                meaningful.append(detail); continue
            leaf=path.rsplit(".",1)[-1].lower()
            if leaf in {"x","y","z"}:
                try:
                    if abs(float(detail.get("after"))-float(detail.get("before"))) <= 0.05:
                        continue
                except (TypeError,ValueError):
                    pass
            if re.search(r"\.positions\[index:\d+\]$",path):
                match=re.search(r"x=([-+0-9.eE]+).*?z=([-+0-9.eE]+)",str(detail.get("after","")))
                if match:
                    new_x,new_z=map(float,match.groups())
                    prefix=path.split(".positions[",1)[0]
                    nearby_x=nearby_z=False
                    for sibling in details:
                        sibling_path=str(sibling.get("path",""))
                        if not sibling_path.startswith(prefix+".positions[") or sibling_path==path:
                            continue
                        sibling_leaf=sibling_path.rsplit(".",1)[-1].lower()
                        try: value=float(sibling.get("after"))
                        except (TypeError,ValueError): continue
                        if sibling_leaf=="x" and abs(new_x-value)<=0.05: nearby_x=True
                        if sibling_leaf=="z" and abs(new_z-value)<=0.05: nearby_z=True
                    if nearby_x and nearby_z:
                        continue
            meaningful.append(detail)
        if details and not meaningful:
            return False
    return True

def event_fingerprint(change):
    stable={k:change.get(k) for k in ("mode","source","kind","name","field","before","after","summary")}
    return digest(stable)

def create_change_page(change):
    """Create one permanent static detail page for a newly detected change."""
    identity=canonical({k:v for k,v in change.items() if k!="page"})
    token=hashlib.sha256(identity.encode()).hexdigest()[:10]
    slug=re.sub(r"[^a-z0-9]+","-",f'{change.get("mode","change")}-{change.get("name","game-change")}-{change.get("field","update")}'.lower()).strip("-")[:72]
    relative=Path("game-changes")/f'{change.get("time",int(time.time()))}-{slug}-{token}.html'
    target=ROOT/relative
    target.parent.mkdir(parents=True,exist_ok=True)
    esc=html.escape
    mode={"pve":"PvE","regular":"PvP","pvp-season":"PvP Season","local":"Local PC"}.get(change.get("mode"),change.get("mode","Unknown"))
    source={"maps":"Maps, bosses & spawn data","tasks":"Quests, achievements & prestige","items":"Items, ammunition & equipment","traders":"Traders","barters":"Barters","crafts":"Hideout crafts","hideout":"Hideout stations","season":"Season data","local-files":"Local game files"}.get(change.get("source"),change.get("source","Game data"))
    detected=time.strftime("%d %B %Y at %H:%M:%S UTC",time.gmtime(change.get("time",0)))
    detected_local=datetime.fromtimestamp(change.get("time",0),ZoneInfo("Europe/London")).strftime("%d %B %Y at %H:%M:%S %Z")
    values=""
    if "before" in change or "after" in change:
        values='<section class="values"><div><small>BEFORE</small><p>'+esc(change.get("before","—"))+'</p></div><div><small>AFTER</small><p>'+esc(change.get("after","—"))+'</p></div></section>'
    image_url=change.get("image512pxLink") or change.get("imageLink") or change.get("iconLink") or change.get("gridImageLink")
    image_html='<div class="change-image-preview"><img src="'+esc(str(image_url))+'" alt="'+esc(change.get("name","Tarkov item"))+'" loading="lazy" onerror="this.parentElement.remove()"></div>' if source=="Items & equipment" and image_url else ""
    document='''<!doctype html><html lang="en"><head><link rel="manifest" href="/manifest.webmanifest"><script src="/pwa.js" defer></script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080d08"><title>TARKOV INFO | '''+esc(change.get("name","Game change"))+'''</title><link rel="stylesheet" href="/layout-consistency.css?v=change-pages-nav-20261227"><link rel="stylesheet" href="/header-parity.css?v=20261224-final"><style>
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% -20%,#172315 0,#080d08 58%);color:#f5f7f3;font:15px/1.55 "Segoe UI",Arial,sans-serif}.detail-main{max-width:1000px;margin:auto;padding:36px 22px 70px}.back{display:inline-block;color:#d9ffd0;text-decoration:none;border:1px solid #28651c;padding:9px 13px;border-radius:4px;margin-bottom:24px}.eyebrow{color:#65ff35;font-size:11px;letter-spacing:2px;font-weight:850}.panel{margin-top:16px;padding:22px;background:linear-gradient(145deg,#151d14,#0b100b);border:1px solid #286b1d;border-radius:7px}.panel h1{font-size:clamp(27px,4vw,42px);line-height:1.15;margin:8px 0 15px}.summary{font-size:18px;color:#fff;font-weight:650}.meta{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}.tag{padding:5px 9px;border:1px solid #28651c;border-radius:4px;color:#d9ffd0;font-size:11px}.values{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:22px}.values>div{padding:14px;background:#080d08;border:1px solid #1c2b18;border-radius:5px;overflow-wrap:anywhere}.values small{color:#65ff35;font-weight:850;letter-spacing:1px}.values p{margin:8px 0 0;color:#f5f7f3}.foot{color:#aeb7aa;font-size:12px;margin-top:22px}@media(max-width:600px){.values{grid-template-columns:1fr}.detail-main{padding:25px 14px 50px}}
    </style></head><body><header><nav class="nav"><a class="brand" href="/index.html"><span class="brand-title">TARKOV INFO</span><span class="brand-credit">by ClownPrince ↗</span></a><div class="navlinks" id="site-navlinks"><a href="/index.html">Home</a><a href="/news.html">News</a><a href="/patch-notes.html">Patch Notes</a><a href="/changes.html" class="active" aria-current="page">Game Changes</a><a href="/maps.html">Maps</a><a href="/bosses.html">Bosses</a><a href="/extracts.html">Extracts</a><a href="/keys.html">Keys</a><a href="/quests.html">Quests</a><a href="/loot.html">Loot</a><a href="/items.html">Items</a><a href="/ammo.html">Ammo</a><a href="/hideout.html">Hideout</a><a href="/crafts.html">Crafts</a><a href="/barters.html">Barters</a><a href="/flea.html">Flea Market</a><a href="/figurines.html">Figurine Spawns</a><a href="/season-documents.html">Season Documents</a><a href="/main-story.html">Main Story</a><a href="/recipes.html">Recipes</a></div><a class="discord-link" href="https://discord.gg/escapefromclownseft" target="_blank" rel="noopener noreferrer">DISCORD ↗</a><button class="install-app-nav" id="install-app-link" type="button">INSTALL APP ↗</button><a class="support-link" href="https://streamelements.com/clownprinceoftarkov/tip" target="_blank" rel="noopener noreferrer">SUPPORT ↗</a><button class="nav-toggle" type="button" aria-expanded="true" aria-controls="site-navlinks">HIDE MENU −</button></nav></header><div class="refresh-hint" role="note">If something doesn’t load or work, please press the white Refresh tab.</div><main class="detail-main"><a class="back" href="../changes.html">← Back to Game Changes</a><div class="eyebrow">AUTOMATICALLY DETECTED GAME CHANGE</div><section class="panel"><div class="meta"><span class="tag">'''+esc(mode)+'''</span><span class="tag">'''+esc(source)+'''</span><span class="tag">'''+esc(change.get("kind","CHANGED"))+'''</span></div><h1>'''+esc(change.get("name","Game data record"))+'''</h1><div class="summary">'''+esc(summary)+'''</div>'''+image_html+('<p class="foot">Changed field: '+esc(change.get("field","—"))+'</p>' if change.get("field") else '')+values+'''<p class="foot">Detected: '''+esc(detected_local)+''' (UK time)</p><p class="foot">UTC: '''+esc(detected)+'''</p></section></main><script src="/nav-collapse.js?v=nav-runtime-fix-c33a5e5" defer></script></body></html>'''
    target.write_text(document,encoding="utf-8")
    return relative.as_posix()


def create_batch_page(changes, detected_at):
    """Create one permanent detail page containing every change from a single scan."""
    relative=Path("game-changes")/f"batch-{detected_at}.html"
    target=ROOT/relative
    target.parent.mkdir(parents=True,exist_ok=True)
    esc=html.escape
    mode_names={"pve":"PvE","regular":"PvP","pvp-season":"PvP Season","local":"Local PC"}
    source_names={"maps":"Maps, bosses & spawn data","tasks":"Quests, achievements & prestige","items":"Items, ammunition & equipment","traders":"Traders","barters":"Barters","crafts":"Hideout crafts","hideout":"Hideout stations","season":"Season data","local-files":"Local game files"}
    cards=[]
    for change in changes:
        mode=mode_names.get(change.get("mode"),change.get("mode","Unknown"))
        source=source_names.get(change.get("source"),change.get("source","Game data"))
        values=""
        details=change.get("details") if isinstance(change.get("details"),list) else []
        summary=change.get("summary","A game data change was detected.")
        if details:
            detail_rows=[]
            exact=[]
            for detail in details:
                if not isinstance(detail,dict): continue
                path=str(detail.get("path") or change.get("field") or "Changed field")
                path=re.sub(r"\[(?:index:)?(\d+)\]",r" #\1 ",path).replace("."," › ")
                label=" › ".join(human_data_label(part) for part in path.split(" › ") if part.strip())
                context=detail.get("context") if isinstance(detail.get("context"),dict) else {}
                trader=context.get("traderName") or context.get("trader") or context.get("traderId") or context.get("trader_id") or context.get("vendor")
                currency=context.get("currency") or context.get("currencyItem")
                if trader not in (None,"",[],{}): label="Trader: "+str(trader)+" · "+label
                if currency not in (None,"",[],{}): label+=" · Currency: "+str(currency)
                before=detail.get("before")
                after=detail.get("after")
                detail_rows.append('<section class="values"><div><small>'+esc(label+' · BEFORE')+'</small><p>'+esc(str(before if before is not None else "Not present"))+'</p></div><div><small>'+esc(label+' · AFTER')+'</small><p>'+esc(str(after if after is not None else "Removed"))+'</p></div></section>')
                lower_path=str(detail.get("path") or "").lower()
                summary_label="Sell-to-trader price" if "selltotrader" in lower_path else "Trader purchase price" if "buyfromtrader" in lower_path else human_data_label(lower_path.split(".")[-1] or change.get("field","Changed value"))
                exact.append(summary_label+": "+str(detail.get("before","Not present"))+" → "+str(detail.get("after","Removed")))
            values="".join(detail_rows)
            if exact: summary=" · ".join(dict.fromkeys(exact))
        elif "before" in change or "after" in change:
            values='<section class="values"><div><small>BEFORE</small><p>'+esc(str(change.get("before","Not present")) )+'</p></div><div><small>AFTER</small><p>'+esc(str(change.get("after","Removed")) )+'</p></div></section>'
        image_url=change.get("image512pxLink") or change.get("imageLink") or change.get("iconLink") or change.get("gridImageLink")
        image_html='<div class="item-change-image"><img src="'+esc(str(image_url))+'" alt="'+esc(change.get("name","Tarkov item"))+'" loading="lazy" onerror="this.parentElement.remove()"></div>' if source=="Items & equipment" and image_url else ""
        context=change.get("object") if isinstance(change.get("object"),dict) else {}
        context_rows=[]
        for label,field in (("Affected item","translatedName"),("Trader","traderName"),("Boss","bossName"),("Station","stationName"),("Craft","craftName")):
            value=context.get(field) or change.get(field)
            if value not in (None,"",[],{}): context_rows.append('<p class="object-context"><strong>'+esc(label)+':</strong> '+esc(str(value))+'</p>')
        item_labels=change.get("items") or context.get("barterItems") or []
        trader_labels=change.get("traders") or []
        if item_labels: context_rows.append('<p class="object-context"><strong>Barter items:</strong> '+esc(", ".join(map(str,item_labels)))+'</p>')
        if trader_labels and not context.get("traderName"): context_rows.append('<p class="object-context"><strong>Trader:</strong> '+esc(", ".join(map(str,trader_labels)))+'</p>')
        for label,field in (("Output","outputName"),("Reward","rewardName")):
            value=context.get(field)
            if value not in (None,"",[],{}): context_rows.append('<p class="object-context"><strong>'+esc(label)+':</strong> '+esc(str(value))+'</p>')
        context_html=''.join(context_rows)
        cards.append('<article class="change">'+image_html+'<div class="meta"><span class="tag">'+esc(mode)+'</span><span class="tag">'+esc(source)+'</span><span class="tag">'+esc(change.get("kind","CHANGED"))+'</span></div><h2>'+esc(change.get("name","Game data change"))+'</h2>'+context_html+'<p class="summary">'+esc(change.get("summary","A game data change was detected."))+'</p>'+(('<p class="foot">Changed field: '+esc(change.get("field","—"))+'</p>') if change.get("field") else '')+values+'</article>')
    detected_local=datetime.fromtimestamp(detected_at,ZoneInfo("Europe/London")).strftime("%d %B %Y at %H:%M:%S %Z")
    detected_utc=time.strftime("%d %B %Y at %H:%M:%S UTC",time.gmtime(detected_at))
    document='''<!doctype html><html lang="en"><head><link rel="manifest" href="/manifest.webmanifest"><script src="/pwa.js" defer></script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080d08"><title>TARKOV INFO | Detected Game Changes</title><link rel="stylesheet" href="/layout-consistency.css?v=change-pages-nav-20261227"><link rel="stylesheet" href="/header-parity.css?v=20261224-final"><style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% -20%,#172315 0,#080d08 58%);color:#f5f7f3;font:15px/1.55 "Segoe UI",Arial,sans-serif}.detail-main{max-width:1100px;margin:auto;padding:36px 22px 70px}.back{display:inline-block;color:#d9ffd0;text-decoration:none;border:1px solid #28651c;padding:9px 13px;border-radius:4px;margin-bottom:24px}.eyebrow{color:#65ff35;font-size:11px;letter-spacing:2px;font-weight:850}.panel{margin-top:16px;padding:22px;background:linear-gradient(145deg,#151d14,#0b100b);border:1px solid #286b1d;border-radius:7px}.panel h1{font-size:clamp(27px,4vw,42px);line-height:1.15;margin:8px 0 8px}.summary{font-size:16px;color:#fff;font-weight:650}.meta{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.tag{padding:5px 9px;border:1px solid #28651c;border-radius:4px;color:#d9ffd0;font-size:11px}.change{padding:18px 0;border-bottom:1px solid #243322}.change:last-child{border:0}.change h2{font-size:20px;margin:8px 0}.object-context{margin:4px 0;color:#c8d6c3;font-size:13px}.object-context strong{color:#65ff35}.item-change-image img{width:88px;height:88px;object-fit:contain;background:#080d08;border:1px solid #28651c;border-radius:6px;padding:5px}.values{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}.values>div{padding:14px;background:#080d08;border:1px solid #1c2b18;border-radius:5px;overflow-wrap:anywhere}.values small{color:#65ff35;font-weight:850;letter-spacing:1px}.values p{margin:8px 0 0;color:#f5f7f3}.foot{color:#aeb7aa;font-size:12px;margin-top:12px}.batch-meta{color:#aeb7aa;font-size:12px;margin-top:20px}@media(max-width:600px){.values{grid-template-columns:1fr}.detail-main{padding:25px 14px 50px}}</style></head><body><header><nav class="nav"><a class="brand" href="/index.html"><span class="brand-title">TARKOV INFO</span><span class="brand-credit">by ClownPrince ↗</span></a><div class="navlinks" id="site-navlinks"><a href="/index.html">Home</a><a href="/news.html">News</a><a href="/patch-notes.html">Patch Notes</a><a href="/changes.html" class="active" aria-current="page">Game Changes</a><a href="/maps.html">Maps</a><a href="/bosses.html">Bosses</a><a href="/extracts.html">Extracts</a><a href="/keys.html">Keys</a><a href="/quests.html">Quests</a><a href="/loot.html">Loot</a><a href="/items.html">Items</a><a href="/ammo.html">Ammo</a><a href="/hideout.html">Hideout</a><a href="/crafts.html">Crafts</a><a href="/barters.html">Barters</a><a href="/flea.html">Flea Market</a><a href="/figurines.html">Figurine Spawns</a><a href="/season-documents.html">Season Documents</a><a href="/main-story.html">Main Story</a><a href="/recipes.html">Recipes</a></div><a class="discord-link" href="https://discord.gg/escapefromclownseft" target="_blank" rel="noopener noreferrer">DISCORD ↗</a><button class="install-app-nav" id="install-app-link" type="button">INSTALL APP ↗</button><a class="support-link" href="https://streamelements.com/clownprinceoftarkov/tip" target="_blank" rel="noopener noreferrer">SUPPORT ↗</a><button class="nav-toggle" type="button" aria-expanded="true" aria-controls="site-navlinks">HIDE MENU −</button></nav></header><main class="detail-main"><a class="back" href="../changes.html">← Back to Game Changes</a><div class="eyebrow">AUTOMATICALLY DETECTED GAME CHANGE · FULL SCAN REPORT</div><section class="panel"><h1>Detected Data Changes</h1><div class="summary">'''+str(len(changes))+''' changes detected in this scan.</div><p class="batch-meta">Detected: '''+esc(detected_local)+''' (UK time) · '''+esc(detected_utc)+'''</p>'''+''.join(cards)+'''</section></main><script src="/nav-collapse.js?v=nav-runtime-fix-c33a5e5" defer></script></body></html>'''
    target.write_text(document,encoding="utf-8")
    return relative.as_posix()

def main():
    previous={}
    if STATE.exists():
        try:
            with gzip.open(STATE,"rt",encoding="utf-8") as f: saved=json.load(f)
            if saved.get("_format")==2: previous=saved.get("records",{})
        except Exception: previous={}
    current={}; detected=[]; now=int(time.time())
    translations={}
    for translation_source in ("maps","tasks","items","traders","hideout"):
        try:
            raw_translations=get_json(API+"regular/"+translation_source+"_en")
            if isinstance(raw_translations,dict):
                payload=raw_translations.get("data",raw_translations)
                if isinstance(payload,dict): translations.update(payload)
        except Exception as exc:
            print(f"Could not load English {translation_source} names: {exc}")
    for mode in MODES:
        current[mode]={}
        for source in SOURCES:
            if source=="season" and mode!="pvp-season":
                continue
            payload=get_json(API+mode+"/"+source)
            indexed=normalise(payload,source)
            current[mode][source]=indexed
            if source=="maps":
                # Keep a live ID-to-name lookup for newly added locations.
                for map_key,map_record in indexed.items():
                    if not isinstance(map_record,dict): continue
                    map_id=str(map_record.get("id") or map_key)
                    map_label=(map_record.get("name") or map_record.get("normalizedName")
                               or map_record.get("mapName") or map_record.get("shortName"))
                    if map_label and not re.fullmatch(r"[a-f0-9]{20,}",str(map_label),re.I):
                        MAP_NAMES[map_id]=str(map_label)
            if source=="traders":
                # Build a complete ID-to-display-name map from the live trader catalogue,
                # including seasonal and newly introduced traders.
                for trader_key,trader_record in indexed.items():
                    if not isinstance(trader_record,dict): continue
                    trader_id=str(trader_record.get("id") or trader_key)
                    trader_label=(trader_record.get("name") or trader_record.get("normalizedName")
                                  or trader_record.get("shortName"))
                    if (trader_label and
                        not re.fullmatch(r"[a-f0-9]{20,}",str(trader_label),re.I) and
                        not re.search(r"\s+Nickname$",str(trader_label),re.I)):
                        TRADER_NAMES[trader_id]=str(trader_label)
            old=previous.get(mode,{}).get(source)
            if old is None: continue
            for key,obj in indexed.items():
                name=display_name(source,key,obj,translations)
                if key not in old:
                    event={"time":now,"mode":mode,"source":source,"kind":"ADDED","name":name,"summary":f"New {source[:-1] if source.endswith('s') else source} record added.","field":"New record"}
                    event["object"]=object_context(source,key,obj,translations)
                    if event["object"].get("translatedName"): event["name"]=event["object"]["translatedName"]
                    if source=="items" and isinstance(obj,dict):
                        # Keep useful display metadata with the event so the site can show real item cards.
                        for field in ("id","shortName","baseName","iconLink","imageLink","image512pxLink","gridImageLink","types","weight","width","height","wikiLink"):
                            value=obj.get(field)
                            if value not in (None,"",[],{}):
                                event[field]=value
                    detected.append(event)
                else:
                    fields=changed_fields(old[key],obj,limit=1000 if source=="maps" else 8)
                    # Ignore mass-empty map arrays caused by incomplete source responses.
                    if source=="maps":
                        # Map loot-placement arrays are large static database payloads,
                        # not player-facing gameplay updates. Never publish these as changes.
                        fields=[field for field in fields if not (
                            "loot" in field[0].replace("_","").replace("-","").lower()
                            and isinstance(field[1],list) and isinstance(field[2],list)
                        )]
                    if source=="items":
                        fields=[x for x in fields if x[0].split(".")[-1].replace("_","").replace("-","").lower() not in IGNORED_FIELDS]
                    for path,before,after,kind in fields:
                        event={"time":now,"mode":mode,"source":source,"kind":"MODIFIED" if kind=="modified" else kind.upper(),"name":name,"field":title(path),"summary":summarise_field(path,before,after,kind),"before":nice(before),"after":nice(after),"details":exact_diff(before,after,path) if isinstance(before,(list,dict)) and isinstance(after,(list,dict)) else [],"detail_text":""}
                        event["object"]=object_context(source,key,obj,translations)
                        if event["object"].get("translatedName"): event["name"]=event["object"]["translatedName"]
                        if source=="barters":
                            context=barter_context(key,obj,translations)
                            if context["items"]: event["items"]=context["items"]
                            if context["traders"]: event["traders"]=context["traders"]
                            if context["items"] or context["traders"]:
                                labels=[]
                                if context["items"]: labels.append("Items: "+", ".join(context["items"][:4]))
                                if context["traders"]: labels.append("Trader: "+", ".join(context["traders"][:3]))
                                event["summary"]="; ".join(labels)+" — "+event["summary"]
                        if source=="maps" and path.startswith("bosses"):
                            boss_summaries=boss_change_summary(name,event.get("details",[]))
                            boss_ids=[]
                            for detail in event.get("details",[]):
                                boss_id=boss_id_from_path(detail.get("path",""))
                                if boss_id and boss_id not in boss_ids: boss_ids.append(boss_id)
                            if boss_ids:
                                labels=[BOSS_NAMES.get(boss_id,boss_id) for boss_id in boss_ids]
                                event["subject"]=", ".join(labels[:4])
                                event["object"]["bossName"]=event["subject"]
                            if boss_summaries:
                                event["summary"]="; ".join(boss_summaries[:8])
                                event["field"]="Boss changes"
                            elif boss_ids:
                                event["summary"]=", ".join(BOSS_NAMES.get(boss_id,boss_id) for boss_id in boss_ids)+f" data changed on {name}"
                        if source=="items" and isinstance(obj,dict):
                            event["id"]=str(obj.get("id") or key)
                            for image_field in ("shortName","baseName","iconLink","imageLink","image512pxLink","gridImageLink","types","weight","width","height","wikiLink"):
                                value=obj.get(image_field)
                                if value not in (None,"",[],{}): event[image_field]=value
                        detected.append(event)
            for key,obj in old.items():
                if key not in indexed:
                    detected.append({"time":now,"mode":mode,"source":source,"kind":"REMOVED","name":display_name(source,key,obj,translations),"field":"Record","summary":f"{display_name(source,key,obj)} no longer appears in the public feed."})
            print(f"{mode}/{source}: {len(indexed)} records; compared")
    history=[]
    if FEED.exists():
        try:
            history=json.loads(FEED.read_text(encoding="utf-8")).get("changes",[])
            # Drop test records, legacy whole-feed dumps and metadata-only noise.
            history=[x for x in history if x.get("summary") and not x.get("test") and not str(x.get("name","")).startswith("TEST ONLY") and re.sub(r"[^a-z0-9]","",str(x.get("field","")).lower()) not in IGNORED_FIELDS and is_publishable(x)]
        except Exception: history=[]
    # Repair retained quest records whose old translation key was displayed
    # literally (for example, "<task id> name") instead of the English quest title.
    for event in history:
        if event.get("source")!="tasks": continue
        raw_name=str(event.get("name","")).strip()
        match=re.match(r"^([a-f0-9]{24})\s+name$",raw_name,re.I)
        task_id=(match.group(1) if match else str((event.get("object") or {}).get("id") or (event.get("object") or {}).get("sourceKey") or ""))
        if not re.fullmatch(r"[a-f0-9]{24}",task_id,re.I): continue
        translated=translation_value(translations,task_id+" Name",task_id)
        if translated and str(translated).strip().lower() not in {"name","unknown","null","none"}:
            event["name"]=str(translated).strip()
            if isinstance(event.get("object"),dict): event["object"]["translatedName"]=event["name"]
    repaired_batch_times=set()
    # Upgrade retained boss history to named, map-specific alerts and
    # discard legacy enemy-order noise created by index-based comparisons.
    for event in history:
        if event.get("source")=="maps" and str(event.get("field","")).lower()=="bosses":
            details=event.get("details") if isinstance(event.get("details"),list) else []
            boss_summaries=boss_change_summary(str(event.get("name","Unknown map")),details)
            if boss_summaries:
                event["summary"]="; ".join(boss_summaries[:8])
                event["field"]="Boss changes"
                boss_ids=[]
                for detail in details:
                    boss_id=boss_id_from_path(detail.get("path",""))
                    if boss_id and boss_id not in boss_ids: boss_ids.append(boss_id)
                if boss_ids:
                    event["subject"]=", ".join(BOSS_NAMES.get(x,x) for x in boss_ids[:4])
                    event.setdefault("object",{})["bossName"]=event["subject"]
                repaired_batch_times.add(int(event.get("time") or 0)) if "repaired_batch_times" in locals() else None
    # Remove generic boss-count announcements if the source did not provide
    # enough detail to identify a real boss change. Never publish "28 entries".
    history=[event for event in history if not (
        event.get("source")=="maps"
        and str(event.get("field","")).lower() in {"bosses","boss changes"}
        and re.match(r"^bosses changed from \d+ entries to \d+ entries$",str(event.get("summary","")).strip(),re.I)
    ) and is_publishable(event)]

    # Repair older barter history as well as future detections. Earlier feed
    # versions stored only the barter record ID, so resolve those records again
    # against the current mode-specific barter catalogue before publishing.
    for event in history:
        if event.get("source")!="barters" or not isinstance(event.get("object"),dict):
            continue
        mode=event.get("mode")
        source_key=str(event["object"].get("sourceKey") or event["object"].get("id") or "")
        raw_barter=current.get(mode,{}).get("barters",{}).get(source_key)
        if not isinstance(raw_barter,dict):
            continue
        context=barter_context(source_key,raw_barter,translations)
        if not context["items"] and not context["traders"]:
            continue
        if context["items"]:
            event["items"]=context["items"]
            event["name"]=" / ".join(context["items"][:3])+(" — "+", ".join(context["traders"][:2]) if context["traders"] else " barter")
            event["object"]["barterItems"]=context["items"]
        if context["traders"]:
            event["traders"]=context["traders"]
            event["object"]["traderName"]=", ".join(context["traders"][:2])
        labels=[]
        if context["items"]: labels.append("Items: "+", ".join(context["items"][:4]))
        if context["traders"]: labels.append("Trader: "+", ".join(context["traders"][:3]))
        base_summary=re.sub(r"^(?:Items: .*? — )?(?:Trader: .*? — )?","",str(event.get("summary","")))
        event["summary"]="; ".join(labels)+" — "+base_summary if labels else base_summary
        repaired_batch_times.add(int(event.get("time") or 0))
    if repaired_batch_times:
        grouped={}
        for event in history:
            stamp=int(event.get("time") or 0)
            if stamp in repaired_batch_times:
                grouped.setdefault(stamp,[]).append(event)
        for stamp,batch in grouped.items():
            create_batch_page(batch,stamp)

    # Resolve retained generic map/quest events against the live catalogue.
    for event in history:
        source=event.get("source")
        generic_name={"maps":"Map data change","tasks":"Quest data change"}.get(source)
        if not generic_name or event.get("name")!=generic_name:
            continue
        mode=event.get("mode")
        records=current.get(mode,{}).get(source,{})
        details=event.get("details") if isinstance(event.get("details"),list) else []
        candidate_ids=[]
        for detail in details:
            path_text=str(detail.get("path",""))
            candidate_ids.extend(re.findall(r"[a-f0-9]{20,}",path_text,re.I))
            for field in ("before","after"):
                value=detail.get(field)
                if isinstance(value,str):
                    candidate_ids.extend(re.findall(r"[a-f0-9]{20,}",value,re.I))
        resolved_label=""
        for candidate in candidate_ids:
            resolved_label=parent_label_for_nested_id(records,candidate,source,translations)
            if resolved_label:
                break
        if resolved_label:
            event["name"]=resolved_label
            event["summary"]=resolved_label+": "+str(event.get("summary",""))
            for detail in details:
                path_text=str(detail.get("path",""))
                for candidate in re.findall(r"[a-f0-9]{20,}",path_text,re.I):
                    nested_label=""
                    for record in records.values():
                        nested_label=nested_label_for_id(record,candidate)
                        if nested_label: break
                    if nested_label:
                        detail["path"]=detail["path"].replace(candidate,nested_label)
                for field in ("before","after"):
                    value=detail.get(field)
                    if isinstance(value,str) and value in MAP_NAMES:
                        detail[field]=MAP_NAMES[value]
            repaired_batch_times.add(int(event.get("time") or 0))

    # Backfill item IDs and image URLs for all retained item changes.
    # Some older history rows predate the item ID field, so also resolve by
    # exact translated catalogue name where a stable source key was not saved.
    item_lookups={}
    for mode,mode_data in current.items():
        lookup={}
        for item_key,item_record in mode_data.get("items",{}).items():
            if not isinstance(item_record,dict): continue
            labels=[]
            for name_field in ("name","shortName","baseName"):
                raw_name=item_record.get(name_field)
                if not raw_name: continue
                labels.extend((raw_name,translations.get(raw_name),translations.get(str(raw_name)+" Name")))
            for label in labels:
                if label:
                    lookup[str(label).strip().casefold()]=(item_key,item_record)
        item_lookups[mode]=lookup
    for event in history:
        if event.get("source")!="items": continue
        mode=event.get("mode")
        context=event.get("object") if isinstance(event.get("object"),dict) else {}
        source_key=str(event.get("id") or context.get("sourceKey") or context.get("id") or "")
        item=current.get(mode,{}).get("items",{}).get(source_key)
        if not isinstance(item,dict):
            matched=item_lookups.get(mode,{}).get(str(event.get("name","")).strip().casefold())
            if matched:
                source_key,item=matched
        if not isinstance(item,dict): continue
        event["id"]=str(item.get("id") or source_key)
        context.setdefault("sourceKey",str(source_key))
        context.setdefault("id",event["id"])
        event["object"]=context
        for image_field in ("shortName","baseName","iconLink","imageLink","image512pxLink","gridImageLink","types","weight","width","height","wikiLink"):
            value=item.get(image_field)
            if value not in (None,"",[],{}): event[image_field]=value

    # Replace opaque nested IDs in retained change summaries and detail paths.
    # Build a readable lookup from the current live catalogues across all sources.
    def collect_id_labels(value,labels):
        if isinstance(value,dict):
            record_id=value.get("id") or value.get("uid")
            if record_id:
                label=""
                for field in ("name","shortName","normalizedName","description","title","type","label","nickname"):
                    raw_label=value.get(field)
                    if not raw_label: continue
                    raw_label=str(raw_label).strip()
                    if raw_label in TRADER_NAMES:
                        label=TRADER_NAMES[raw_label]
                    elif not re.fullmatch(r"[a-f0-9]{20,}",raw_label,re.I) and not re.search(r"\s+Nickname$",raw_label,re.I):
                        label=translations.get(raw_label) or translations.get(raw_label+" Name") or raw_label
                        if field=="normalizedName" and label==raw_label:
                            label=title(raw_label)
                    if label: break
                if label:
                    labels[str(record_id)]=str(label)
            for child in value.values():
                collect_id_labels(child,labels)
        elif isinstance(value,list):
            for child in value:
                collect_id_labels(child,labels)

    id_labels_by_mode={}
    for mode,mode_data in current.items():
        labels={}
        for source_records in mode_data.values():
            if isinstance(source_records,dict):
                for record in source_records.values():
                    collect_id_labels(record,labels)
        id_labels_by_mode[mode]=labels

    def replace_opaque_refs(value,labels):
        if not isinstance(value,str): return value
        def replace(match):
            raw=match.group(0)
            return labels.get(raw,"Record reference")
        return re.sub(r"[a-f0-9]{20,}",replace,value,re.I)

    for event in history:
        mode=event.get("mode")
        labels=id_labels_by_mode.get(mode,{})
        changed=False
        for detail in event.get("details",[]) if isinstance(event.get("details"),list) else []:
            path_text=str(detail.get("path",""))
            def path_ref(match):
                raw=match.group(1)
                label=labels.get(raw) or TRADER_NAMES.get(raw)
                return 'name:"'+str(label).replace('"',"'")+'"' if label else "record"
            cleaned=re.sub(r'id:"([a-f0-9]{20,})"',path_ref,path_text,re.I)
            if cleaned!=path_text:
                detail["path"]=cleaned
                changed=True
            for field in ("before","after"):
                value=detail.get(field)
                if isinstance(value,str):
                    cleaned_value=replace_opaque_refs(value,labels)
                    if cleaned_value!=value:
                        detail[field]=cleaned_value
                        changed=True
        for field in ("summary","before","after","detail_text"):
            value=event.get(field)
            if isinstance(value,str):
                cleaned_value=replace_opaque_refs(value,labels)
                if cleaned_value!=value:
                    event[field]=cleaned_value
                    changed=True
        if changed:
            repaired_batch_times.add(int(event.get("time") or 0))

    # Never publish anonymous barter noise as if it were a named offer.
    # Keep records only when the source supplied a resolvable item or trader label.
    def unresolved_generic_change(event):
        source=event.get("source")
        name=str(event.get("name","")).strip().lower()
        if source=="barters":
            if event.get("items") or event.get("traders"): return False
            context=event.get("object") if isinstance(event.get("object"),dict) else {}
            if context.get("barterItems") or context.get("traderName"): return False
            return name=="trader barter data change"
        if source=="maps":
            return name in {"map data change","map, boss and spawn data change"}
        if source=="tasks":
            return name in {"quest data change","quest, achievement and prestige data change"}
        return False
    history=[event for event in history if not unresolved_generic_change(event)]
    detected=[event for event in detected if not unresolved_generic_change(event)]

    # A stable fingerprint prevents the same underlying change from being
    # republished with a new timestamp or detail-page URL on later scans.
    seen={event_fingerprint(x) for x in history}
    unique_detected=[]
    for change in detected:
        key=event_fingerprint(change)
        if key in seen:
            continue
        seen.add(key)
        unique_detected.append(change)
    detected=[event for event in unique_detected if is_publishable(event)]
    if detected:
        batch_page=create_batch_page(detected,now)
        for change in detected:
            change["page"]=batch_page
    if detected: history=detected+history
    history=history[:1500]
    with gzip.open(STATE,"wt",encoding="utf-8",compresslevel=9) as f: json.dump({"_format":2,"records":current},f,separators=(",",":"),ensure_ascii=False)
    out={"checked_at":now,"latest_scan_time":now if detected else (history[0].get("time",now) if history else now),"source":"Tarkov.dev public JSON feeds","modes":list(MODES),"sources":list(SOURCES),"baseline_ready":True,"last_scan_changes":len(detected),"changes":history}
    FEED.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    print(f"Published {len(detected)} readable field changes; history contains {len(history)} records.")

if __name__=="__main__": main()
