(() => {
"use strict";
const mapNameToKey={"Customs":"customs","Woods":"woods","Factory":"factory","Interchange":"interchange","Shoreline":"shoreline","Reserve":"reserve","Lighthouse":"lighthouse","Streets of Tarkov":"streets-of-tarkov","Ground Zero":"ground-zero","The Lab":"the-lab","Terminal":"terminal","Icebreaker":"icebreaker","The Labyrinth":"the-labyrinth"};
let mapConfig=null,tacticalMap=null,currentFocusMarker=null,currentFloorOverlayLayers={};
const TASK_PROGRESS_KEY="tarkovIntelQuestProgress.v1";
let completedTasks={pve:new Set(),regular:new Set(),"pvp-season":new Set()};
function loadQuestProgress(){
 try{const raw=JSON.parse(localStorage.getItem(TASK_PROGRESS_KEY)||"{}");completedTasks={pve:new Set(raw.pve||[]),regular:new Set(raw.regular||[]),"pvp-season":new Set(raw.pvpSeason||raw["pvp-season"]||[])}}
 catch(error){completedTasks={pve:new Set(),regular:new Set(),"pvp-season":new Set()}}
}
function questId(task){return String(task.id||task.normalizedName||task.name)}
function taskIsComplete(task){return completedTasks[live.mode]?.has(questId(task))||false}
function saveQuestProgress(){
 try{localStorage.setItem(TASK_PROGRESS_KEY,JSON.stringify({pve:[...completedTasks.pve],regular:[...completedTasks.regular],pvpSeason:[...completedTasks["pvp-season"]]}))}
 catch(error){console.warn("Quest progress could not be saved in this browser",error)}
}
function setQuestProgress(id,done){
 const set=completedTasks[live.mode]||(completedTasks[live.mode]=new Set());
 if(done)set.add(id);else set.delete(id);
 saveQuestProgress();
}
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pointFor=p=>{
 if(!p||typeof p!=="object"||p.x===null||p.x===undefined||p.z===null||p.z===undefined||p.x===""||p.z==="")return null;
 const x=Number(p.x),z=Number(p.z);
 return Number.isFinite(x)&&Number.isFinite(z)?[z,x]:null;
};
const boundsFor=b=>L.latLngBounds([b[0][1],b[0][0]],[b[1][1],b[1][0]]);
const rotate=(p,d)=>{if(!p.lng&&!p.lat)return L.latLng(0,0);if(!d)return p;const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=p.lng,y=p.lat;return L.latLng(x*s+y*c,x*c-y*s)};
const crsFor=c=>{const t=c.transform||[1,0,1,0],d=c.coordinateRotation??180;return L.extend({},L.CRS.Simple,{transformation:new L.Transformation(t[0],t[1],t[2]*-1,t[3]),projection:L.extend({},L.Projection.LonLat,{project:p=>L.Projection.LonLat.project(rotate(p,d)),unproject:p=>rotate(L.Projection.LonLat.unproject(p),-d)})})};
function message(h,m){$("mapMessage").style.display="grid";$("mapMessage").innerHTML="<div><b>"+esc(h)+"</b>"+esc(m)+"</div>"}
const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OBJECT_ID_PATTERN=/^[0-9a-f]{24}$/i;
function isOpaqueIdentifier(value){
 const text=String(value??"").trim();
 return UUID_PATTERN.test(text)||OBJECT_ID_PATTERN.test(text)||/^[0-9a-f]{32}$/i.test(text);
}
function readableMapLabel(values,fallback=""){
 for(const value of values){
  if(value===null||value===undefined)continue;
  const label=typeof value==="object"?(value.displayName||value.name||value.shortName||value.description||value.label||""):value;
  const text=String(label??"").trim();
  if(text&&!isOpaqueIdentifier(text))return text;
 }
 return fallback;
}
function popupText(value,fallback){
 let text=String(value??"").trim();
 if(!text)return fallback;
 text=text.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/ig,"");
 text=text.replace(/\b[0-9a-f]{24}\b/ig,"").replace(/\b[0-9a-f]{32}\b/ig,"");
 text=text.replace(/\s*[·|,]\s*/g," · ").replace(/^(?:\s*[·|,]\s*)+|(?:\s*[·|,]\s*)+$/g,"").trim();
 return text||fallback;
}
function popupMarker(layer,p,color,title,detail,radius,options={}){
 const ll=pointFor(p);
 if(!ll)return null;
 const x=Number(p.x),z=Number(p.z);
 const coords=Number.isFinite(x)&&Number.isFinite(z)?'<small class="intel-popup-coords">MAP COORDINATES · X '+x.toFixed(1)+' / Z '+z.toFixed(1)+'</small>':"";
 const heading=popupText(title,"Map marker");
 const detailLines=Array.isArray(detail)?detail.map(value=>popupText(value,"")).filter(Boolean):[popupText(detail,"Location details are not supplied by the game data.")];
 const description=detailLines.map(value=>'<div class="intel-popup-detail">'+esc(value)+'</div>').join("");
 const html='<div class="intel-popup"><strong>'+esc(heading)+'</strong>'+description+coords+'</div>';
 const marker=L.circleMarker(ll,{pane:"intelMarkerPane",radius:radius||7,color:color,weight:2,fillColor:color,fillOpacity:.95});
 if(options.hover){
  // Boss spawn-rate markers show their details on hover only.
  const hoverHtml=options.hoverHtml||html;
  marker.bindTooltip(hoverHtml,{className:"intel-boss-tooltip",direction:"top",opacity:1,sticky:true,offset:[0,-8]});
 }else{
  marker.bindPopup(html,{maxWidth:320,minWidth:220,closeButton:true,autoPan:true});
 }
 marker.addTo(layer);
 return marker;
}
function bossChanceLabel(value){
 if(value===null||value===undefined||value==="")return "Not published";
 const number=Number(value);
 if(!Number.isFinite(number))return String(value);
 const percent=number<=1?number*100:number;
 return (Number.isInteger(percent)?percent:Math.round(percent*10)/10)+"%";
}
// PvE-only fallback from the latest verified game-data snapshot.
const PVE_CULTIST_RATES={customs:30,woods:20,shoreline:17,nightfactory:12,groundzero21plus:2};
function bossRaidChance(boss,mapKey){
 const supplied=boss?.spawnChance??boss?.BossChance;
 if(supplied!==null&&supplied!==undefined&&supplied!=="")return supplied;
 const id=mapDataToken(bossIdFor(boss)),name=mapDataToken(bossDisplayName(boss));
 if(live.mode!=="pve"||!(id.includes("cultist")||id.includes("sectant")||name.includes("cultist")))return null;
 const key=mapDataToken(mapKey||"");
 return Object.prototype.hasOwnProperty.call(PVE_CULTIST_RATES,key)?PVE_CULTIST_RATES[key]:null;
}
function bossHoverDetails(entries){
 return entries.map(entry=>{
  const parts=[entry.name+" · "+bossChanceLabel(entry.raidChance),entry.location||"Area not listed"];
  if(entry.locationShare!==null&&entry.locationShare!==undefined&&entry.locationShare!=="")parts.push("Area "+bossChanceLabel(entry.locationShare));
  return parts.join(" · ");
 });
}
function bossHoverHtml(entries,title){
 const rows=bossHoverDetails(entries).map(value=>'<div class="intel-boss-compact-row">'+esc(value)+'</div>').join("");
 return '<div class="intel-boss-compact"><strong>'+esc(title||"Boss spawn")+'</strong>'+rows+'</div>';
}
let staticBossSpawnDataPromise=null;
function loadStaticBossSpawnData(){
 if(!staticBossSpawnDataPromise)staticBossSpawnDataPromise=fetch("data/boss-spawn-markers.json",{cache:"no-cache"}).then(response=>{
  if(!response.ok)throw new Error("Boss spawn marker data returned "+response.status);
  return response.json();
 }).catch(error=>{console.warn("Static boss marker fallback unavailable",error);return {maps:{}}});
 return staticBossSpawnDataPromise;
}
function staticBossMapKey(key){
 return ({"the-lab":"thelab","streets-of-tarkov":"streetsoftarkov","ground-zero":"groundzero"}[key]||key).replace(/-/g,"");
}
function makeGroup(){return L.layerGroup()}
function recordsOf(value){
 if(Array.isArray(value))return value.filter(Boolean);
 if(value&&typeof value==="object")return Object.values(value).filter(Boolean);
 return [];
}
function mapDataToken(value){
 return String(value||"").toLowerCase().replace(/[^a-z0-9]/g,"");
}
const LIVE_MAP_ALIASES={
 factory:["factory","nightfactory","infectedfactory"],
 "ground-zero":["groundzero","groundzero21","groundzero21plus"],
 "the-lab":["thelab","lab","thelabdark"],
 "the-labyrinth":["thelabyrinth","labyrinth"]
};
let activeMapVariantToken="";
function mapVariantRecords(key){
 const wantedToken=mapDataToken(key);
 const accepted=new Set(LIVE_MAP_ALIASES[String(key||"").toLowerCase()]||[wantedToken]);
 return recordsOf(live.maps).filter(map=>
  [map?.normalizedName,map?.name].some(value=>accepted.has(mapDataToken(value)))
 );
}
function renderMapVariantControl(key){
 let tools=$("tacticalMapVariantTools");
 if(!tools){
  const toolbar=document.querySelector(".viewer-top .tools");
  if(!toolbar)return;
  tools=document.createElement("span");
  tools.id="tacticalMapVariantTools";
  tools.style.cssText="display:none;align-items:center;gap:6px";
  toolbar.prepend(tools);
 }
 const candidates=mapVariantRecords(key);
 const unique=[...new Map(candidates.map(map=>[mapDataToken(map.name||map.normalizedName),map])).values()];
 if(unique.length<2){tools.style.display="none";tools.replaceChildren();activeMapVariantToken="";return;}
 const wanted=mapDataToken(key);
 if(!unique.some(map=>mapDataToken(map.name||map.normalizedName)===activeMapVariantToken)){
  activeMapVariantToken=unique.some(map=>mapDataToken(map.name||map.normalizedName)===wanted)?wanted:mapDataToken(unique[0].name||unique[0].normalizedName);
 }
 tools.style.display="inline-flex";
 tools.innerHTML='<label for="tacticalMapVariant" style="font-size:10px;color:#a3b18a;letter-spacing:.08em">VARIANT</label><select id="tacticalMapVariant" class="tool" aria-label="Select map variant">'+unique.map(map=>{
  const value=mapDataToken(map.name||map.normalizedName);
  const label=String(map.name||map.normalizedName||"Map variant");
  return '<option value="'+esc(value)+'"'+(value===activeMapVariantToken?' selected':'')+'>'+esc(label)+'</option>';
 }).join("")+'</select>';
 $("tacticalMapVariant").addEventListener("change",event=>{
  activeMapVariantToken=event.target.value;
  renderMap(active);
 });
}
function liveMapDataForViewer(key){
 const wantedToken=mapDataToken(key);
 const accepted=new Set(LIVE_MAP_ALIASES[String(key||"").toLowerCase()]||[wantedToken]);
 const allCandidates=mapVariantRecords(key);
 let candidates=allCandidates;
 if(candidates.length>1&&activeMapVariantToken){
  const selected=candidates.filter(map=>[map?.normalizedName,map?.name].some(value=>mapDataToken(value)===activeMapVariantToken));
  if(selected.length)candidates=selected;
 }
 if(!candidates.length)return null;
 const primary=candidates.find(map=>
  [map?.normalizedName,map?.name].some(value=>mapDataToken(value)===wantedToken)
 )||candidates[0];
 // Put the selected map first so duplicate markers keep its label and details.
 const ordered=[primary,...candidates.filter(map=>map!==primary)];
 const mapVariantNames=[...new Set(ordered.map(map=>String(map.name||map.normalizedName||"")).filter(Boolean))];
 const extractName=extract=>readableMapLabel([extract.name,extract.shortName,extract.label,extract.normalizedName],"");
 const extractPositionKey=position=>{
  const p=position||{};
  const parts=["x","y","z"].map(axis=>{
   const value=Number(p[axis]);
   return Number.isFinite(value)?(Math.round(value*10)/10).toFixed(1):"";
  });
  return parts.every(Boolean)?parts.join(":"):"no-position";
 };
 const extractMatchKey=extract=>mapDataToken(extractName(extract))+"|"+extractPositionKey(extract.position);
 // Some API snapshots leave Night Factory's factions blank. Recover those
 // only from a matching daytime exit at the same name and map position.
 const primaryExtractFactions=new Map();
 // Some API variants (notably Night Factory and Ground Zero 21+) omit
 // faction values. Recover only exact name + XYZ matches from sibling variants;
 // never borrow a faction for a differently positioned exit.
 for(const variant of allCandidates){
  const siblingExtracts=recordsOf(variant.extracts).length?recordsOf(variant.extracts):recordsOf(variant.extractions);
  for(const extract of siblingExtracts){
   const faction=String(extract.faction||"").trim().toLowerCase();
   if(!faction)continue;
   const matchKey=extractMatchKey(extract);
   if(!primaryExtractFactions.has(matchKey))primaryExtractFactions.set(matchKey,faction);
  }
 }
 const mergedBosses=[],seenBosses=new Set();
 const mergedSpawns=[],seenSpawns=new Set();
 const mergedExtracts=[],extractIndexBySignature=new Map();
 const mergedTransits=[],seenTransits=new Set();
 for(const map of ordered){
  const mapVariantName=String(map.name||map.normalizedName||primary.name||key);
  const bossRecords=recordsOf(map.bosses).length?recordsOf(map.bosses):recordsOf(map.bossSpawns||map.BossLocationSpawn);
  for(const boss of bossRecords){
   const id=bossIdFor(boss);
   const locations=recordsOf(boss.spawnLocations||boss.locations).map(location=>
    [location.spawnKey||location.zoneName||location.name,String(location.chance??"")].join(":")
   ).sort().join(",");
   const signature=[id,boss.spawnChance??boss.BossChance??"",locations,String(boss.spawnTrigger||boss.TriggerName||"")].join("|");
   if(seenBosses.has(signature))continue;
   seenBosses.add(signature);
   mergedBosses.push({...boss,mapVariantName,mapVariantNames:[mapVariantName]});
  }
  const spawnRecords=recordsOf(map.spawns).length?recordsOf(map.spawns):recordsOf(map.spawnLocations);
  for(const spawn of spawnRecords){
   const p=spawn.position||{};
   const signature=[spawn.zoneName||spawn.spawnKey,p.x,p.y,p.z,recordsOf(spawn.categories).join(","),recordsOf(spawn.sides).join(",")].join("|");
   if(seenSpawns.has(signature))continue;
   seenSpawns.add(signature);
   mergedSpawns.push({...spawn,mapVariantName,mapVariantNames:[mapVariantName]});
  }
  const extractRecords=recordsOf(map.extracts).length?recordsOf(map.extracts):recordsOf(map.extractions);
  for(const extract of extractRecords){
   const p=extract.position||{};
   const name=extractName(extract);
   const matchKey=extractMatchKey(extract);
   let faction=String(extract.faction||"").trim().toLowerCase();
   if(!faction)faction=primaryExtractFactions.get(matchKey)||"";
   const signature=[mapDataToken(name),faction||"unknown",extractPositionKey(p)].join("|");
   const existingIndex=extractIndexBySignature.get(signature);
   if(existingIndex!==undefined){
    const existing=mergedExtracts[existingIndex];
    if(!existing.faction&&faction)existing.faction=faction;
    if(!existing.mapVariantNames.includes(mapVariantName))existing.mapVariantNames.push(mapVariantName);
    continue;
   }
   extractIndexBySignature.set(signature,mergedExtracts.length);
   mergedExtracts.push({...extract,faction,mapVariantName,mapVariantNames:[mapVariantName]});
  }
  for(const transit of recordsOf(map.transits)){
   const p=transit.position||{};
   const name=readableMapLabel([transit.description,transit.name,transit.label,transit.destination],"");
   const signature=[mapDataToken(name),p.x,p.y,p.z,String(transit.conditions||"")].join("|");
   if(seenTransits.has(signature))continue;
   seenTransits.add(signature);
   mergedTransits.push({...transit,mapVariantName,mapVariantNames:[mapVariantName]});
  }
 }
 // Variant aliases (Factory/Night Factory and Ground Zero/21+) share artwork,
 // but distinct records remain tagged with their originating map variant.
 return {...primary,mapVariantNames,bosses:mergedBosses,spawns:mergedSpawns,extracts:mergedExtracts,transits:mergedTransits};
}
const BOSS_NAME_ALIASES={
 bosstagilla:"Tagilla",
 bossbully:"Reshala",
 bossgluhar:"Glukhar",
 bosskilla:"Killa",
 bosssanitar:"Sanitar",
 bosskojaniy:"Shturman",
 bosskolontay:"Kollontay",
 bossboar:"Kaban",
 bossknight:"The Goons",
 exusecfree:"Rogues",
 bossbirdeye:"Birdeye",
 bossbigpipe:"Big Pipe",
 bosspartisan:"Partisan",
 bosszryachiy:"Zryachiy",
 bosscultistpriest:"Cultist Priest",
 cultistpriest:"Cultist Priest"
};
function bossIdFor(boss){
 const info=boss?.boss||boss?.mobInfo||null;
 // MobInfo.id is an opaque UUID. Prefer normalizedName so boss aliases
 // and zone filtering use a stable readable identifier from the API.
 const mob=typeof info==="object"&&info?info:null;
 const value=typeof info==="string"?info:
  (mob?.normalizedName||boss?.normalizedName||mob?.name||boss?.name||boss?.BossName||boss?.mob||mob?.id||boss?.id||"");
 return String(value??"").trim();
}
function mobRecordFor(id){
 const source=live.mobs||{};
 if(Array.isArray(source))return source.find(m=>m&&String(m.id||m.normalizedName||"").toLowerCase()===String(id).toLowerCase())||null;
 if(source&&typeof source==="object"){
  if(source[id])return source[id];
  return Object.values(source).find(m=>m&&typeof m==="object"&&String(m.id||m.normalizedName||"").toLowerCase()===String(id).toLowerCase())||null;
 }
 return null;
}
function humanizeBossId(id){
 const raw=String(id||"").trim();
 if(!raw||isOpaqueIdentifier(raw))return "";
 const compact=raw.toLowerCase().replace(/[^a-z0-9]/g,"");
 if(BOSS_NAME_ALIASES[compact])return BOSS_NAME_ALIASES[compact];
 let label=raw.replace(/^boss/i,"").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[_-]+/g," ").trim();
 if(!label)return "";
 return label.replace(/\b[a-z]/g,letter=>letter.toUpperCase());
}
function bossDisplayName(boss){
 const info=boss?.boss||boss?.mobInfo||null;
 const id=bossIdFor(boss),mob=mobRecordFor(id);
 const compact=id.toLowerCase().replace(/[^a-z0-9]/g,"");
 if(compact==="bossknight"||compact==="knight")return "The Goons";
 return readableMapLabel([
  info&&typeof info==="object"?info.name:"",
  boss?.name,
  mob?.name,
  info&&typeof info==="object"?info.normalizedName:"",
  boss?.normalizedName,
  boss?.BossName,
  typeof info==="string"?info:""
 ],humanizeBossId(id)||"Unknown boss");
}
function isDisplayableBossEntry(boss){
 if(!boss||typeof boss!=="object")return false;
 const id=bossIdFor(boss),compact=id.toLowerCase().replace(/[^a-z0-9]/g,"");
 if(!compact||isOpaqueIdentifier(id))return false;
 // Match Tarkov.dev's exclusions, but retain exUsecFree/Rogue groups that
 // the upstream map data explicitly publishes as boss spawn records.
 if(/^(follower|assault|assaulttutorial|tagillahelperagro|bosskillagro|civilian|pmcusec|pmcbear|gifterhelper)/i.test(compact))return false;
 const locations=recordsOf(boss.spawnLocations||boss.locations);
 const legacyZones=String(boss.BossZone||boss.bossZone||"").split(",").map(value=>value.trim()).filter(Boolean);
 const hasLocation=locations.some(location=>location&&typeof location==="object"&&String(location.spawnKey||location.zoneName||"").trim());
 if(!hasLocation&&!legacyZones.length)return false;
 const rawChance=boss.spawnChance??boss.BossChance;
 const chance=Number(rawChance);
 if(rawChance!==null&&rawChance!==undefined&&rawChance!==""&&Number.isFinite(chance)&&chance<=0&&!/partisan/i.test(compact))return false;
 return true;
}
function spawnZoneKey(value){
 return String(value??"").trim().toLowerCase();
}
function spawnZoneKeyVariants(value){
 const key=String(value??"").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
 if(!key)return [];
 const variants=[key];
 if(key.startsWith("zone")&&key.length>4)variants.push(key.slice(4));
 else variants.push("zone"+key);
 return [...new Set(variants)];
}
function isAnyScavSpawnKey(value){
 const key=String(value??"").toLowerCase().replace(/[^a-z0-9]/g,"");
 return key==="anyscavspawn"||key==="anyscavspawns"||key==="anyscavspawnlocation"||key==="anyscav";
}
function spawnZonesMatch(a,b){
 const keys=new Set(spawnZoneKeyVariants(a));
 return spawnZoneKeyVariants(b).some(key=>keys.has(key));
}
function isCustomsStrongholdZone(value){
 return spawnZoneKeyVariants(value).some(key=>key==="scavbase"||key==="zonescavbase");
}
function isCustomsStrongholdBoss(entry){
 const identity=String(entry?.id||"")+" "+String(entry?.name||"");
 const compact=identity.toLowerCase().replace(/[^a-z0-9]/g,"");
 return /cultist|goon|knight|bigpipe|birdeye/.test(compact);
}
function bossMarkerFloorName(record,position,entries){
 const mapKey=mapDataToken(record?.normalizedName||record?.name);
 const y=Number(position?.y);
 const locations=entries.map(entry=>String(entry.location||"").toLowerCase());
 if(mapKey==="interchange"&&Number.isFinite(y)){
  if(y>=34)return "3rd Floor";
  if(y>=25)return "2nd Floor";
 }
 if(mapKey==="icebreaker"&&Number.isFinite(y)){
  const bands=[
   ["Bridge Roof",43.8,Infinity],["Bridge",40.7,43.8],["Stairs (blocked)",37.6,40.7],
   ["Officers' Deck",34.5,37.6],["Accommodation (upper)",31.4,34.5],
   ["Accommodation (mid)",28.3,31.4],["Accommodation (lower)",25.3,28.3],
   ["Gym/Canteen",22.2,25.3],["Helipad",19.57,22.2],["Storage/Security",15,18.92],
   ["Fuel Pumps",11.9,15],["Fuel Pumps (lower)",8.8,11.9],
   ["Engine Room (upper)",5.7,8.8],["Engine Room",3.6,5.7],["Control Room",-Infinity,3.6]
  ];
  const band=bands.find(item=>y>=item[1]&&y<item[2]);
  if(band)return band[0];
 }
 if(mapKey==="reserve"&&locations.some(value=>value.includes("command bunker")||value==="bunkers"))return "Bunkers";
 if(mapKey==="thelab"||mapKey==="lab"){
  if(locations.some(value=>value.includes("second floor")||value==="second level"))return "Second Level";
  if(locations.some(value=>value.includes("basement")||value.includes("technical")))return "Technical";
 }
 return "";
}
function mapMarkerPositionKey(position){
 const ll=pointFor(position);if(!ll)return "";
 const vertical=position.y===null||position.y===undefined||position.y===""?"unknown":Number.isFinite(Number(position.y))?Number(position.y).toFixed(2):"unknown";
 return ll[0].toFixed(3)+":"+ll[1].toFixed(3)+":"+vertical;
}
function mapMarkerFloorName(record,position,mapConfigRecord,entries=[],type=""){
 const x=Number(position?.x),z=Number(position?.z),y=Number(position?.y);
 if(Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(y)){
  const candidates=[];
  recordsOf(mapConfigRecord?.layers).forEach((layer,layerIndex)=>{
   recordsOf(layer.extents).forEach((extent,extentIndex)=>{
    const height=extent.height;
    if(!Array.isArray(height)||height.length<2||y<Number(height[0])||y>=Number(height[1]))return;
    const bounds=recordsOf(extent.bounds);
    const matchesBounds=!bounds.length||bounds.some(box=>{
     if(!Array.isArray(box)||!Array.isArray(box[0])||!Array.isArray(box[1]))return false;
     const a=box[0],b=box[1];
     return x>=Math.min(Number(a[0]),Number(b[0]))&&x<=Math.max(Number(a[0]),Number(b[0]))&&
      z>=Math.min(Number(a[1]),Number(b[1]))&&z<=Math.max(Number(a[1]),Number(b[1]));
    });
    if(matchesBounds)candidates.push({name:layer.name,minHeight:Number(height[0]),layerIndex,extentIndex});
   });
  });
  candidates.sort((a,b)=>b.minHeight-a.minHeight||a.layerIndex-b.layerIndex||a.extentIndex-b.extentIndex);
  if(candidates.length)return candidates[0].name;
 }
 return type==="boss"?bossMarkerFloorName(record,position,entries):"";
}
function addLiveMarkers(record,overlays,mapConfigRecord,staticBossMarkers=[]){
 const groups={boss:makeGroup(),spawn:makeGroup(),extract:makeGroup(),lock:makeGroup(),loot:makeGroup(),quest:makeGroup(),hazard:makeGroup(),switch:makeGroup(),transit:makeGroup(),btr:makeGroup(),weapon:makeGroup(),place:makeGroup()};
 const isWithinMarkerArea=position=>{
  const point=pointFor(position),bounds=mapConfigRecord?.bounds;
  if(!point||!Array.isArray(bounds)||!Array.isArray(bounds[0])||!Array.isArray(bounds[1]))return !!point;
  const x=Number(position.x),z=Number(position.z);
  const minX=Math.min(Number(bounds[0][0]),Number(bounds[1][0]));
  const maxX=Math.max(Number(bounds[0][0]),Number(bounds[1][0]));
  const minZ=Math.min(Number(bounds[0][1]),Number(bounds[1][1]));
  const maxZ=Math.max(Number(bounds[0][1]),Number(bounds[1][1]));
  const padX=(maxX-minX)*.55,padZ=(maxZ-minZ)*.55;
  return x>=minX-padX&&x<=maxX+padX&&z>=minZ-padZ&&z<=maxZ+padZ;
 };
 const rawSpawns=recordsOf(record.spawns||record.spawnLocations);
 const spawns=rawSpawns.filter(spawn=>isWithinMarkerArea(spawn?.position));
 const skippedSpawnRecords=rawSpawns.length-spawns.length;
 const bossPoints=new Map();
 const roamingBossNotices=new Set();
 const unmappedBossNotices=new Set();
 const floorMarkerGroups=new Map();
 const positionKey=mapMarkerPositionKey;
 const mapName=String(record.normalizedName||record.name||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-");
 const isCustoms=mapName==="customs";
 const variantLabel=item=>{
  const variants=recordsOf(item?.mapVariantNames).map(value=>String(value||"")).filter(Boolean);
  if(variants.length>1)return variants.join(" / ");
  const variant=String(item?.mapVariantName||variants[0]||"");
  const parentVariants=recordsOf(record?.mapVariantNames);
  if(parentVariants.length>1&&variant)return variant+" only";
  return variant&&mapDataToken(variant)!==mapDataToken(record.name||record.normalizedName)?variant:"";
 };

 const getFloorGroups=floorName=>{
  if(!floorMarkerGroups.has(floorName)){
   floorMarkerGroups.set(floorName,{boss:makeGroup(),spawn:makeGroup(),extract:makeGroup(),transit:makeGroup()});
  }
  return floorMarkerGroups.get(floorName);
 };
 const markerGroup=(type,position,entries=[])=>{
  // Keep extraction points visible across every floor. Floor-specific map
  // overlays are optional and hidden by default; grouping exits with those
  // overlays made valid exits look missing until a user opened that floor.
  if(type==="extract")return groups.extract;
  const floorName=mapMarkerFloorName(record,position,mapConfigRecord,entries,type);
  if(!floorName)return groups[type];
  return getFloorGroups(floorName)[type]||groups[type];
 };

 const addBossPoint=(position,entry,spawnKey)=>{
  if(!position||!isWithinMarkerArea(position))return;
  // One pin per named spawn area, not one pin per raw coordinate.
  const areaKey=spawnZoneKey(spawnKey)||positionKey(position);
  if(!bossPoints.has(areaKey))bossPoints.set(areaKey,{position,spawnKey:spawnKey||"",entries:[]});
  const area=bossPoints.get(areaKey),entries=area.entries;
  const identity=[entry.id,entry.name,entry.location,String(entry.locationShare??"")+"|"+String(entry.raidChance??"")].join("|");
  if(!entries.some(existing=>existing.identity===identity))entries.push({...entry,identity});
 };

 // Index boss records by their exact spawn-zone keys. This follows the
 // Tarkov.dev marker logic and avoids assigning one boss to unrelated zones.
 const bossZones=new Map();
 const addBossZoneEntry=(spawnKey,entry)=>{
  for(const key of spawnZoneKeyVariants(spawnKey)){
   if(!bossZones.has(key))bossZones.set(key,{entries:[],hasPosition:false,spawnKey});
   const zone=bossZones.get(key);
   if(!zone.entries.some(existing=>existing.identity===entry.identity))zone.entries.push(entry);
  }
 };
 for(const boss of recordsOf(record.bosses||record.bossSpawns||record.BossLocationSpawn)){
  if(!isDisplayableBossEntry(boss)){
   const id=String(bossIdFor(boss)||"");
   const compactBossId=id.toLowerCase().replace(/[^a-z0-9]/g,"");
   const displayName=bossDisplayName(boss);
   const rawLocations=recordsOf(boss.spawnLocations||boss.locations);
   const locationText=[
    ...rawLocations.flatMap(location=>[location?.name,location?.locationName,location?.spawnName,location?.label,location?.spawnKey,location?.zoneName]),
    boss.spawnTrigger,boss.TriggerName
   ].filter(value=>typeof value==="string").join(" ");
   const excludedHelper=/^(follower|assault|assaulttutorial|tagillahelperagro|bosskillagro|civilian|pmcusec|pmcbear|gifterhelper)/i.test(compactBossId);
   // A roaming boss has no honest fixed pin. Other named bosses with no
   // source location should be disclosed as unpinned rather than hidden.
   if(!excludedHelper&&!isOpaqueIdentifier(id)&&displayName!=="Unknown boss"){
    if(compactBossId==="bosspartisan"||compactBossId==="partisan"||mapDataToken(displayName)==="partisan"||/\b(roam|roaming|anywhere|random|entire map|whole map)\b/i.test(locationText)){
     roamingBossNotices.add(displayName);
    }else{
     unmappedBossNotices.add(displayName+" (no fixed location supplied)");
    }
   }
   continue;
  }
  const bossName=bossDisplayName(boss),bossId=bossIdFor(boss);
  const locations=recordsOf(boss.spawnLocations||boss.locations);
  const legacyZones=String(boss.BossZone||boss.bossZone||"").split(",").map(value=>value.trim()).filter(Boolean);
  const locationRecords=locations.length?locations:legacyZones.map(spawnKey=>({spawnKey,name:spawnKey,chance:boss.spawnChance??boss.BossChance}));
  for(const location of locationRecords){
   if(!location||typeof location!=="object")continue;
   const spawnKey=location.spawnKey||location.zoneName;
   if(!spawnZoneKey(spawnKey))continue;
   const entry={
    id:bossId,
    name:bossName,
    location:[readableMapLabel([location.name,location.locationName,location.spawnName,location.label],"Boss spawn area"),variantLabel(boss)?"Map variant: "+variantLabel(boss):""].filter(Boolean).join(" · "),
    // BossSpawnLocation.chance is the share of this boss's possible
    // locations, not the boss's overall raid spawn probability.
    locationShare:location.chance??location.spawnChance??null,
    raidChance:bossRaidChance(boss,mapName)
   };
   // Customs Stronghold is reserved for Cultists and the complete Goons group.
   if(isCustoms&&isCustomsStrongholdZone(spawnKey)&&!isCustomsStrongholdBoss(entry))continue;
   const identity=[entry.id,entry.name,entry.location,String(entry.locationShare??"")+"|"+String(entry.raidChance??"")].join("|");
   entry.identity=identity;
   addBossZoneEntry(spawnKey,entry);
   // BossSpawnLocation has no coordinates in the API schema.
   // Exact boss pins are sourced from MapSpawn records categorised "boss".
  }
 }

 // Only MapSpawn records explicitly categorised as boss may create boss pins.
 // Never substitute a generic player, Scav or AI spawn for a boss coordinate.
 for(const spawn of spawns){
  if(!spawn||typeof spawn!=="object")continue;
  const categories=(Array.isArray(spawn.categories)?spawn.categories:(spawn.category?[spawn.category]:[])).map(value=>String(value).toLowerCase());
  if(!categories.includes("boss"))continue;
  const spawnKey=spawn.zoneName||spawn.spawnKey;
  const zoneKeys=spawnZoneKeyVariants(spawnKey);
  const entries=[];
  for(const key of zoneKeys){
   for(const entry of bossZones.get(key)?.entries||[]){
    if(!entries.some(existing=>existing.identity===entry.identity))entries.push(entry);
   }
  }
  // Some bosses (notably Tagilla on Factory) are published with the
  // special location "Any scav spawn", not a concrete zone key. Match that
  // entry to each explicitly boss-tagged MapSpawn that is a Scav spawn.
  const spawnSides=(Array.isArray(spawn.sides)?spawn.sides:[]).map(value=>String(value).toLowerCase());
  if(spawnSides.includes("scav")){
   for(const zone of bossZones.values()){
    if(!isAnyScavSpawnKey(zone.spawnKey))continue;
    for(const entry of zone.entries){
     if(!entries.some(existing=>existing.identity===entry.identity))entries.push(entry);
    }
   }
  }
  if(entries.length){
   for(const entry of entries)addBossPoint(spawn.position,entry,spawnKey);
   for(const key of zoneKeys){const zone=bossZones.get(key);if(zone)zone.hasPosition=true;}
  }
 }
 for(const [zoneKey,zone] of bossZones){
  if(zone.hasPosition)continue;
  // Never borrow a generic PMC/Scav spawn as a boss pin. A boss location
  // without explicit coordinates or a boss-category spawn stays unpinned.
  const names=[...new Set(zone.entries.map(entry=>entry.name).filter(Boolean))];
  const readableNames=names.length?names.join(" / "):"Unknown boss";
  unmappedBossNotices.add(readableNames+" ("+zone.spawnKey+" · exact boss coordinates not supplied)");
 }

 // Render one boss marker per distinct map position, retaining all matching
 // boss names and chances in its popup.
 for(const point of bossPoints.values()){
  const entries=point.entries;
  const names=[...new Set(entries.map(entry=>entry.name))];
  const details=bossHoverDetails(entries);
  popupMarker(markerGroup("boss",point.position,entries),point.position,"#ff4d6d",names.join(" / "),details,10,{hover:true,hoverHtml:bossHoverHtml(entries,names.join(" / "))});
 }
 // Supplement live boss joins with verified MapSpawn coordinates. This fills
 // gaps where the API publishes a boss zone but omits its matching boss-tagged
 // spawn record. No coordinates are estimated or invented.
 const staticBossPoints=new Map();
 for(const marker of recordsOf(staticBossMarkers)){
  const position={x:marker.x,y:marker.y,z:marker.z};
  if(!pointFor(position)||!isWithinMarkerArea(position))continue;
  const key=positionKey(position);
  if(!key||[...bossPoints.values()].some(point=>positionKey(point.position)===key))continue;
  if(!staticBossPoints.has(key))staticBossPoints.set(key,{position,entries:[]});
  const point=staticBossPoints.get(key);
  const identity=[marker.bossName,marker.locationName,marker.zoneName].join("|");
  if(!point.entries.some(entry=>entry.identity===identity))point.entries.push({name:marker.bossName||"Boss",location:marker.locationName||marker.zoneName||"Spawn area",identity});
 }
 for(const point of staticBossPoints.values()){
  const names=[...new Set(point.entries.map(entry=>entry.name))];
  const details=point.entries.map(entry=>entry.name+" · "+entry.location);
  popupMarker(markerGroup("boss",point.position,point.entries),point.position,"#ff4d6d",names.join(" / "),details,10,{hover:true,hoverHtml:bossHoverHtml(point.entries,names.join(" / "))});
 }

 // Customs area markers explicitly requested by the site owner.
 // Use the named map-area anchors from map-config.json so these requested
 // boss areas remain visible even when the upstream feed omits boss-category
 // coordinates for a spawn zone.
 if(isCustoms){
  const customsBossAreas=[
   {x:200,z:150,area:"Dorms",bosses:["Reshala"]},
   {x:404,z:31,area:"New Gas Station",bosses:["Reshala"]},
   {x:201,z:-127,area:"Fortress",bosses:["Reshala","The Goons","Cultists"]},
   {x:333,z:-67,area:"Warehouse 4",bosses:["The Goons","Cultists"]},
   {x:83,z:-153,area:"Crackhouse",bosses:["The Goons","Cultists"]}
  ];
  const bossRateForName=name=>{
   const matches=recordsOf(record.bosses||record.bossSpawns||record.BossLocationSpawn)
    .filter(boss=>isDisplayableBossEntry(boss)&&(mapDataToken(bossDisplayName(boss))===mapDataToken(name)||(mapDataToken(name)==="cultists"&&mapDataToken(bossDisplayName(boss)).includes("cultist"))));
   const values=[...new Set(matches.map(boss=>bossRaidChance(boss,mapName))
    .filter(value=>value!==null&&value!==undefined&&value!=="")
    .map(value=>{
     const n=Number(value);
     return Number.isFinite(n)?Math.round(n*(n<=1?100:1))+"%":String(value);
    }))];
   return values.length?values.join(" / "):"Rate unavailable";
  };
  for(const area of customsBossAreas){
   const position={x:area.x,z:area.z};
   const details=[
    "Spawn area: "+area.area,
    ...area.bosses.map(name=>name+" — Raid spawn chance: "+bossRateForName(name))
   ];
   popupMarker(groups.boss,position,"#ff4d6d",area.bosses.join(" + "),details,11,{hover:true,hoverHtml:'<div class="intel-boss-compact"><strong>'+esc(area.area)+'</strong>'+area.bosses.map(name=>'<div class="intel-boss-compact-row">'+esc(name+' · '+bossRateForName(name))+'</div>').join("")+'</div>'});
  }
 }

 // Ordinary PMC, Scav, sniper and special spawn markers. A boss marker
 // replaces only the same coordinate; a shared zone does not hide other pins.
 // Compare ordinary spawn coordinates against the actual boss-pin positions.
 // bossPoints is indexed by zone name, not by coordinate.
 const bossPositionKeys=new Set([...bossPoints.values()].map(point=>positionKey(point.position)).filter(Boolean));
 for(const point of staticBossPoints.values())bossPositionKeys.add(positionKey(point.position));
 const ordinarySpawnPoints=new Set();
 for(const spawn of spawns){
  if(!spawn||typeof spawn!=="object")continue;
  const categories=(Array.isArray(spawn.categories)?spawn.categories:(spawn.category?[spawn.category]:[])).map(value=>String(value).toLowerCase());
  // Boss-category MapSpawn records are handled only by the exact boss-zone
  // join above. Unmatched special spawns are not boss pins and are omitted.
  if(categories.includes("boss"))continue;
  const sides=(Array.isArray(spawn.sides)?spawn.sides:[]).map(value=>String(value).toLowerCase());
  const key=positionKey(spawn.position);
  const zone=readableMapLabel([spawn.zoneName,spawn.name,spawn.spawnName,spawn.locationName,spawn.label,spawn.description],"Spawn location");
  if(!key)continue;
  if(bossPositionKeys.has(key))continue;

  const bossTagged=categories.includes("boss");
  const bossEntries=(bossZones.get(spawnZoneKeyVariants(spawn.zoneName||spawn.spawnKey)[0])?.entries)||[];
  if(bossTagged&&bossEntries.length){
   for(const entry of bossEntries)addBossPoint(spawn.position,entry);
   continue;
  }

  let type="",title="",color="";
  const sharedSides=sides.includes("all")||(sides.includes("pmc")&&sides.includes("scav"));
  if(bossTagged){
   // Keep unmatched special/boss points visible rather than silently dropping them.
   type="boss";title="Unmapped boss / special spawn";color="#ff4d6d";
  }else if(categories.includes("sniper")){
   type="spawn";title="Sniper Scav spawn";color="#eab308";
  }else if(sharedSides&&categories.includes("player")){
   // A spawn available to both factions must not be coloured as PMC or Scav.
   type="spawn";title="Shared spawn";color="#94a3b8";
  }else if(sides.includes("pmc")&&categories.includes("player")){
   type="spawn";title="PMC spawn";color="#3b82f6";
  }else if(sides.includes("scav")){
   if(categories.includes("player")){
    type="spawn";title="Scav spawn";color="#22c55e";
   }else if(categories.includes("bot")){
    type="spawn";title="Scav AI spawn";color="#16a34a";
   }
  }else if(sharedSides){
   type="spawn";title="Shared spawn";color="#94a3b8";
  }else if(sides.includes("none")||categories.includes("player")||categories.includes("bot")||categories.includes("botpmc")){
   type="spawn";title="Unclassified spawn";color="#94a3b8";
  }
  if(!type)continue;
  const markerKey=key+"|"+title;
  if(ordinarySpawnPoints.has(markerKey))continue;
  ordinarySpawnPoints.add(markerKey);
  const variant=variantLabel(spawn);
  const spawnDetail=zone+(sides.length?" · "+sides.join(", "):" · faction not supplied")+(variant?" · MAP VARIANT: "+variant:"");
  popupMarker(markerGroup(type,spawn.position),spawn.position,color,title,spawnDetail,8);
 }

 for(const extract of recordsOf(record.extracts||record.extractions)){
  // Do not discard a game-data extraction solely because its coordinates
  // fall outside the artwork bounds. Some valid exits sit beyond the map image.
  if(!pointFor(extract.position))continue;
  const rawFaction=String(extract.faction||"").trim().toLowerCase();
  const faction=["pmc","scav","shared"].includes(rawFaction)?rawFaction:"unknown";
  const color=faction==="pmc"?"#2dd4bf":faction==="scav"?"#f59e0b":faction==="shared"?"#ec4899":"#94a3b8";
  const switches=recordsOf(extract.switches);
  const extractName=readableMapLabel([extract.name,extract.shortName,extract.description,extract.label,extract.normalizedName],"Extract");
  const switchNames=switches.map(item=>readableMapLabel([item?.name,item?.shortName,item?.label,item?.id],"")).filter(Boolean);
  const locationName=readableMapLabel([extract.zoneName,extract.locationName,extract.area?.name,extract.zone?.name,extract.description],"");
  const transfer=extract.transferItem;const transferName=typeof transfer?.item==="string"?transfer.item:(transfer?.item?.name||transfer?.item?.shortName||"");const requirements=recordsOf(extract.requirements).map(item=>typeof item==="string"?item:(item?.description||item?.name||item?.type||"")).filter(Boolean);const detail=[faction==="unknown"?"FACTION NOT PROVIDED":faction.toUpperCase(),locationName,switchNames.length?"Switch: "+switchNames.join(", "):"",transfer?"Required item"+(transferName?": "+transferName:"")+(transfer.count>1?" ×"+transfer.count:""):"",extract.needsPower?"Power required":"",...requirements,variantLabel(extract)?"MAP VARIANT: "+variantLabel(extract):""].filter(Boolean).join(" · ");
  popupMarker(markerGroup("extract",extract.position),extract.position,color,extractName,detail,9);
 }

 for(const lock of recordsOf(record.locks)){
  const id=typeof lock.key==="string"?lock.key:lock.key?.id,keyItem=live.items?.[id];
  popupMarker(groups.lock,lock.position,"#39f000",keyItem?.name||"Locked door",keyItem?.name?"Key required":"Key information not loaded",7);
 }
 for(const item of recordsOf(record.lootContainers)){
  const ref=item.lootContainer,id=typeof ref==="object"?ref?.id:ref;
  const name=(typeof ref==="object"?ref?.name:null)||live.lootContainers?.[id]?.name||item.name||"Loot container";
  popupMarker(groups.loot,item.position,"#facc15",name,"Container location",7);
 }
 for(const item of recordsOf(record.lootLoose))popupMarker(groups.loot,item.position,"#d6a84f","Loose loot","Lootable item location",5);

 const mapId=String(record.id);
 for(const task of recordsOf(live.tasks))for(const objective of recordsOf(task.objectives)){
  for(const location of recordsOf(objective.possibleLocations)){
   if(String(location.map?.id||location.map||"")!==mapId)continue;
   for(const position of recordsOf(location.positions))popupMarker(groups.quest,position,taskIsComplete(task)?"#94a3b8":"#65ff35",task.name||"Quest objective",(taskIsComplete(task)?"COMPLETED · ":"")+(objective.description||""),7);
  }
  for(const zone of recordsOf(objective.zones)){
   if(String(zone.map?.id||zone.map||"")===mapId)popupMarker(groups.quest,zone.position,taskIsComplete(task)?"#7e8b79":"#f0e66a",task.name||"Quest objective",(taskIsComplete(task)?"COMPLETED · ":"")+(objective.description||zone.name||""),8);
  }
 }
 const addOutline=(group,item,color,title,detail)=>{
  const points=recordsOf(item.outline).map(pointFor).filter(Boolean);
  if(points.length>=3)L.polygon(points,{pane:"intelMarkerPane",color,weight:2,fillColor:color,fillOpacity:.14,dashArray:"5 4"}).bindPopup("<strong>"+esc(title)+"</strong><div>"+esc(detail||"")+"</div>").addTo(group);
 };
 // Streets already has dedicated site-owned mine markers. Suppress the upstream
 // red/orange hazard overlays there so they do not duplicate or obscure our markers.
 const isStreetsMap=[record.normalizedName,record.name,mapConfigRecord?.key,mapConfigRecord?.name].some(value=>["streetsoftarkov","streets","streetsmap"].includes(mapDataToken(value)));
 if(!isStreetsMap){
  for(const hazard of recordsOf(record.hazards)){
   const name=hazard.name||hazard.hazardType||"Hazard";
   addOutline(groups.hazard,hazard,"#f97316",name,hazard.hazardType||"Danger zone");
   popupMarker(groups.hazard,hazard.position,"#f97316",name,hazard.hazardType||"Hazard zone",8);
  }
  for(const hazard of recordsOf(record.artillery?.zones)){
   addOutline(groups.hazard,hazard,"#ea580c","Mortar / artillery zone","Artillery danger area");
   popupMarker(groups.hazard,hazard.position,"#ea580c","Mortar / artillery zone","Danger area",8);
  }
 }
 // Site-owned Lighthouse bridge mine zone. Coordinates follow the bridge section
 // in the Lighthouse SVG (the short crossing to Lightkeeper Island).
 if(mapDataToken(record.normalizedName||record.name)==="lighthouse"){
  const bridgeMineOutline=[
   {x:62,z:-988},{x:-144,z:-986},{x:-144,z:-956},{x:62,z:-958}
  ].map(pointFor).filter(Boolean);
  if(bridgeMineOutline.length===4){
   L.polygon(bridgeMineOutline,{pane:"intelMarkerPane",color:"#f97316",weight:2,fillColor:"#f97316",fillOpacity:.22,dashArray:"6 4"})
    .bindPopup("<strong>Mines</strong><div>Mine hazard on the bridge to Lightkeeper Island.</div>")
    .addTo(groups.hazard);
   popupMarker(groups.hazard,{x:-41,z:-972},"#f97316","Mines","Mine hazard on the bridge to Lightkeeper Island.",9);
  }
 }
 for(const sw of recordsOf(record.switches))popupMarker(groups.switch,sw.position,"#06b6d4",sw.name||"Switch",sw.switchType||"Usable switch",8);
 for(const transit of recordsOf(record.transits)){
  if(!isWithinMarkerArea(transit.position))continue;
  addOutline(groups.transit,transit,"#fb923c",transit.description||"Transit",transit.conditions||"Transit point");
  const transitDetail=[transit.conditions||"Transit point",variantLabel(transit)?"MAP VARIANT: "+variantLabel(transit):""].filter(Boolean).join(" · ");
  popupMarker(markerGroup("transit",transit.position),transit.position,"#fb923c",transit.description||"Transit",transitDetail,9);
 }
 for(const stop of recordsOf(record.btrStops))popupMarker(groups.btr,stop,"#a3e635",stop.name||"BTR stop","Armoured vehicle stop",9);
 for(const weapon of recordsOf(record.stationaryWeapons)){
  const ref=weapon.stationaryWeapon,name=typeof ref==="object"?(ref?.name||ref?.shortName):ref||"Stationary weapon";
  popupMarker(groups.weapon,weapon.position,"#cbd5e1",name,"Stationary weapon position",8);
 }
 for(const label of recordsOf(mapConfigRecord?.labels)){
  const p=label.position;if(!Array.isArray(p)||p.length<2)continue;
  const icon=L.divIcon({className:"map-place-label",html:"<span>"+esc(label.text||"")+"</span>",iconSize:null});
  L.marker([Number(p[1]),Number(p[0])],{pane:"intelMarkerPane",icon,interactive:false,keyboard:false}).addTo(groups.place);
 }

 const names={boss:"Boss locations",spawn:"PMC / Scav / special spawns",extract:"Extraction points",lock:"Locked doors / keys",loot:"Loot containers",quest:"Quest objectives",hazard:"Hazards / artillery",switch:"Switches",transit:"Transits",btr:"BTR stops",weapon:"Stationary weapons",place:"Place names"};
 const defaultVisible=new Set(["boss","spawn","extract"]);
 const counts={};
 for(const [key,group] of Object.entries(groups)){
  const count=group.getLayers().length;
  counts[key]=count;
  // Keep every marker category available on every map. Empty groups
  // remain harmless but ensure the layer menu is consistent across maps.
  overlays[names[key]]=group;
  if(count&&defaultVisible.has(key))group.addTo(tacticalMap);
 }
 const markerFloorLayers=new Map();
 for(const [floorName,typeGroups] of floorMarkerGroups){
  const floorGroups=Object.values(typeGroups).filter(group=>group.getLayers().length);
  if(!floorGroups.length)continue;
  for(const type of ["boss","spawn","extract","transit"])counts[type]+=(typeGroups[type]?.getLayers().length||0);
  markerFloorLayers.set(floorName,L.layerGroup(floorGroups));
 }
 Object.defineProperty(overlays,"__markerFloorLayers",{value:markerFloorLayers,enumerable:false,configurable:true});
 Object.defineProperty(counts,"__roamingBossNotices",{value:[...roamingBossNotices],enumerable:false});
 Object.defineProperty(counts,"__unmappedBossNotices",{value:[...unmappedBossNotices],enumerable:false});
 if(skippedSpawnRecords)console.warn("Ignored "+skippedSpawnRecords+" spawn records outside the configured map area:",record.name||record.normalizedName||record.id);
 console.info("Tarkov Intel map marker counts:",record.name||record.normalizedName||record.id,counts);
 return counts;
}
function clearMap(){if(tacticalMap){tacticalMap.remove();tacticalMap=null}img=null;window.currentLeaflet=null;$("mapWrap").innerHTML="";currentFocusMarker=null}
function svgForFloor(svgText, layerId, suppressRedHazards=false) {
 const ns="http://www.w3.org/2000/svg";
 const outer=document.createElementNS(ns,"svg");
 outer.setAttribute("xmlns",ns);
 outer.innerHTML=svgText;
 const inner=outer.children[0];
 if(!inner) throw new Error("SVG map did not contain a root element");
 const viewBox=inner.getAttribute("viewBox");
 if(viewBox) outer.setAttribute("viewBox",viewBox);
 const groups=[...inner.children].filter(node=>node.nodeName.toLowerCase()==="g"&&node.id);
 for(const group of groups){
  const visible=group.id===layerId||group.dataset.keepWithGroup===layerId;
  group.style.display=visible?"":"none";
 }
 if(suppressRedHazards){
  const red=value=>{
   const color=String(value||"").replace(/\s/g,"").toLowerCase();
   if(["red","#f00","#ff0000","#e60000"].includes(color))return true;
   const hex=color.match(/^#([0-9a-f]{6})$/i);
   if(hex){const n=parseInt(hex[1],16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;return r>=180&&r>g*1.45&&r>b*1.35&&g<110&&b<110;}
   const rgb=color.match(/^rgba?\((\d+),(\d+),(\d+)/);
   if(rgb){const r=+rgb[1],g=+rgb[2],b=+rgb[3];return r>=180&&r>g*1.45&&r>b*1.35&&g<110&&b<110;}
   return false;
  };
  const dashed=value=>!!value&&!/^(none|0|0px)$/i.test(String(value).trim());
  const styleValue=(style,name)=>{
   const declaration=String(style||"").split(";").map(part=>part.trim()).find(part=>part.toLowerCase().startsWith(name+":"));
   return declaration?declaration.slice(declaration.indexOf(":")+1).trim():"";
  };
  const walk=(node,inheritedStroke,inheritedFill,inheritedDash)=>{
   for(const child of [...node.children]){
    const style=child.getAttribute("style")||"";
    const stroke=child.getAttribute("stroke")||styleValue(style,"stroke")||inheritedStroke;
    const fill=child.getAttribute("fill")||styleValue(style,"fill")||inheritedFill;
    const dash=child.getAttribute("stroke-dasharray")||styleValue(style,"stroke-dasharray")||inheritedDash;
    const shape=/^(path|polygon|polyline|line|rect|ellipse)$/i.test(child.localName||"");
    if(shape&&dashed(dash)&&(red(stroke)||red(fill))){child.remove();continue;}
    walk(child,stroke,fill,dash);
   }
  };
  walk(inner,"","","");
 }
 return outer;
}
async function renderMap(index){
 const markerLegend=$("mapLegend");if(markerLegend){markerLegend.style.display="block";markerLegend.style.visibility="visible";markerLegend.style.zIndex="2000";}
 const selected=maps[index];if(!selected)return;active=index;list($("filter").value);
 $("mapTitle").textContent=selected.name.toUpperCase();
 $("mapSub").textContent="BOSS LOCATIONS · EXTRACTS · PMC / SCAV SPAWNS";

 $("credit").textContent="Boss, extract and spawn markers are visible by default. Use the layers button (top-right) to switch other map information on or off.";
 message("LOADING "+selected.name.toUpperCase(),"Preparing map artwork, floors and location markers…");clearMap();
 if(selected.name==="End of the Line"){
  $("mapSub").textContent="END OF THE LINE · FLOOR OVERVIEW & 6 DETAILED PLANS";
  $("credit").textContent="TarkovInfo original vector artwork · floor geometry is schematic and should not be used as an exact route guide yet.";
  const floors=[
   {name:"Underground Depot",file:"underground-depot.svg",sub:"Cargo tunnel · Depot hall · Parking"},
   {name:"Depot Upper Level",file:"depot-upper-level.svg",sub:"Control room"},
   {name:"TerraGroup Floor",file:"terragroup-floor.svg",sub:"Laboratory · Reactor hall"},
   {name:"Residential Floor",file:"residential-floor.svg",sub:"Helix · Radio room · Dining room"},
   {name:"Medical Floor",file:"medical-floor.svg",sub:"Helix · Technical room · Morgue"},
   {name:"Upper Floor",file:"upper-floor.svg",sub:"Helix upper level"}
  ];
  const base="maps/end-of-the-line/";
  const version="20261230-original-art-v4";
  const host=document.createElement("div");
  host.id="eolNativeMap";
  host.style.cssText="position:absolute;inset:0;background:#080d08;display:flex;flex-direction:column;min-height:520px;color:#e9eee6";
  const toolbar=document.createElement("div");
  toolbar.style.cssText="display:flex;gap:0;flex-wrap:wrap;align-items:center;padding:8px 10px;background:#080d08;border-bottom:1px solid #bba66b;z-index:3";
  const floorLabel=document.createElement("span");
  floorLabel.textContent="FLOOR";
  floorLabel.style.cssText="padding:0 10px;color:#bba66b;font-size:10px;font-weight:900;letter-spacing:1.5px";
  toolbar.appendChild(floorLabel);
  const viewport=document.createElement("div");
  viewport.style.cssText="position:relative;flex:1;min-height:420px;overflow:hidden;background:#080d08";
  const overview=document.createElement("div");
  overview.style.cssText="position:absolute;inset:0;overflow:auto;padding:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));grid-auto-rows:minmax(190px,28vh);gap:12px;align-content:start";
  const focus=document.createElement("div");
  focus.style.cssText="position:absolute;inset:0;display:none;align-items:center;justify-content:center;overflow:hidden;touch-action:none;background:#080d08";
  const img=document.createElement("img");
  img.alt="End of the Line floor plan";
  img.draggable=false;
  img.style.cssText="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;transform-origin:center center;user-select:none;pointer-events:none;filter:brightness(1) saturate(.92) contrast(1.12)";
  focus.appendChild(img);
  const status=document.createElement("div");
  status.style.cssText="position:absolute;left:10px;bottom:10px;padding:6px 9px;background:#080d08dd;color:#c7b476;font-size:10px;letter-spacing:.5px;z-index:1";
  status.textContent="FLOOR OVERVIEW";
  focus.appendChild(status);
  const mapStatus=document.createElement("div");
  mapStatus.style.cssText="position:absolute;right:10px;bottom:10px;padding:6px 9px;background:#080d08dd;color:#a8b5a5;font-size:10px;z-index:1";
  mapStatus.textContent="SCROLL TO ZOOM · DRAG TO PAN";
  focus.appendChild(mapStatus);
  viewport.append(overview,focus);
  let zoom=1,dx=0,dy=0,dragging=false,lastX=0,lastY=0,requestToken=0,activeFloor=floors[0];
  const applyTransform=()=>{img.style.transform="translate("+dx+"px,"+dy+"px) scale("+zoom+")"};
  const floorButtons=[];
  const setMode=mode=>{
   const isOverview=mode==="overview";
   overview.style.display=isOverview?"grid":"none";
   focus.style.display=isOverview?"none":"flex";
   status.textContent=isOverview?"FLOOR OVERVIEW":activeFloor.name.toUpperCase()+" · TARKOVINFO ORIGINAL ARTWORK";
   overviewButton.setAttribute("aria-pressed",String(isOverview));
   floorButtons.forEach(button=>{
    const selected=!isOverview&&button.dataset.floor===activeFloor.name;
    button.style.background=selected?"#cbb16a":"#101810";
    button.style.color=selected?"#080d08":"#e9eee6";
    button.style.borderColor=selected?"#cbb16a":"#303a30";
    button.setAttribute("aria-pressed",String(selected));
   });
  };
  const drawFloor=floor=>{
   activeFloor=floor;
   const token=++requestToken;
   setMode("focus");
   status.textContent="LOADING "+floor.name.toUpperCase()+"…";
   zoom=1;dx=0;dy=0;applyTransform();
   img.onload=()=>{if(token===requestToken)status.textContent=floor.name.toUpperCase()+" · TARKOVINFO ORIGINAL ARTWORK"};
   img.onerror=()=>{if(token===requestToken)status.textContent="LOCAL FLOOR ARTWORK FAILED TO LOAD"};
   img.src=base+floor.file+"?v="+version;
   setMode("focus");
  };
  floors.forEach(floor=>{
   const card=document.createElement("button");
   card.type="button";
   card.style.cssText="min-width:0;min-height:0;display:flex;flex-direction:column;gap:5px;padding:8px;background:#0d130e;border:1px solid #394438;color:#e9eee6;text-align:left;cursor:pointer;overflow:hidden";
   const heading=document.createElement("span");
   heading.textContent=floor.name.toUpperCase();
   heading.style.cssText="color:#c7b476;font-size:11px;font-weight:900;letter-spacing:.7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
   const preview=document.createElement("img");
   preview.alt="";
   preview.loading="lazy";
   preview.src=base+floor.file+"?v="+version;
   preview.style.cssText="width:100%;height:clamp(105px,20vh,220px);object-fit:contain;min-height:0;flex:1;filter:brightness(1) contrast(1.08)";
   const caption=document.createElement("span");
   caption.textContent=floor.sub;
   caption.style.cssText="color:#9da99a;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
   card.append(heading,preview,caption);
   card.addEventListener("click",()=>drawFloor(floor));
   overview.appendChild(card);
  });
  const overviewButton=document.createElement("button");
  overviewButton.type="button";overviewButton.textContent="ALL FLOORS";
  overviewButton.style.cssText="border:1px solid #bba66b;border-radius:0;padding:8px 11px;background:#cbb16a;color:#080d08;font-size:11px;font-weight:900;cursor:pointer";
  overviewButton.addEventListener("click",()=>setMode("overview"));
  toolbar.appendChild(overviewButton);
  floors.forEach(floor=>{
   const button=document.createElement("button");
   button.type="button";button.dataset.floor=floor.name;button.textContent=floor.name;
   button.style.cssText="border:1px solid #303a30;border-radius:0;padding:8px 11px;background:#101810;color:#e9eee6;font-size:11px;font-weight:800;cursor:pointer";
   button.addEventListener("click",()=>drawFloor(floor));
   toolbar.appendChild(button);floorButtons.push(button);
  });
  const actionButton=(label,action)=>{const button=document.createElement("button");button.type="button";button.textContent=label;button.style.cssText="border:1px solid #303a30;border-radius:0;padding:8px 10px;background:#101810;color:#e9eee6;font-size:11px;font-weight:900;cursor:pointer";button.addEventListener("click",action);toolbar.appendChild(button);return button};
  actionButton("−",()=>{zoom=Math.max(.6,zoom/1.25);applyTransform()});
  actionButton("+",()=>{zoom=Math.min(5,zoom*1.25);applyTransform()});
  actionButton("RESET",()=>{zoom=1;dx=0;dy=0;applyTransform()});
  focus.addEventListener("wheel",event=>{event.preventDefault();zoom=Math.max(.6,Math.min(5,zoom*(event.deltaY<0?1.12:.89)));applyTransform()},{passive:false});
  focus.addEventListener("pointerdown",event=>{if(event.target!==img&&event.target!==focus)return;dragging=true;lastX=event.clientX;lastY=event.clientY;focus.setPointerCapture(event.pointerId)});
  focus.addEventListener("pointermove",event=>{if(!dragging)return;dx+=event.clientX-lastX;dy+=event.clientY-lastY;lastX=event.clientX;lastY=event.clientY;applyTransform()});
  ["pointerup","pointercancel","lostpointercapture"].forEach(name=>focus.addEventListener(name,()=>dragging=false));
  host.append(toolbar,viewport);
  $("mapWrap").appendChild(host);
  setMode("overview");
  return;
 }
 const key=mapNameToKey[selected.name],cfg=mapConfig?.maps?.[key];
 renderMapVariantControl(key);
 if(!cfg||!cfg.bounds){message("MAP DATA NOT FOUND","No coordinate configuration is available for this map.");return}
 const div=document.createElement("div");div.id="tacticalLeaflet";div.style.cssText="width:100%;height:100%;background:#0b120d";$("mapWrap").appendChild(div);
 const bounds=boundsFor(cfg.bounds);
 const map=L.map(div,{crs:crsFor(cfg),minZoom:cfg.minZoom??1,maxZoom:Math.max(7,cfg.maxZoom??6),zoomControl:true,attributionControl:false,scrollWheelZoom:true,maxBounds:bounds.pad(1.5),maxBoundsViscosity:.72});
 // Keep live intelligence above vector artwork and floor overlays. Leaflet's
 // default SVG overlay pane is below subsequently-added artwork in some cases.
 map.createPane("intelMarkerPane");
 map.getPane("intelMarkerPane").style.zIndex="680";
 map.getPane("intelMarkerPane").style.pointerEvents="auto";
 // Keep hover cards above the marker layer so nearby pins cannot cover the text.
 map.getPane("tooltipPane").style.zIndex="760";
 tacticalMap=map;window.currentLeaflet=map;
 const bases={};let svgText=null;let svgError=null;
 if(cfg.svgPath){
  try{const response=await fetch(cfg.svgPath,{cache:"no-cache"});if(!response.ok)throw new Error("SVG returned "+response.status);svgText=await response.text()}
  catch(error){svgError=error;console.warn("Vector map unavailable",error)}
 }
 if(cfg.svgPath&&svgText){
  try{bases["Vector map · "+(cfg.svgLayer||"Ground level")]=L.svgOverlay(svgForFloor(svgText,cfg.svgLayer,key==="streets-of-tarkov"),boundsFor(cfg.svgBounds||cfg.bounds),{opacity:1,interactive:false}).addTo(map)}
  catch(error){console.warn("Vector floor could not be prepared",error)}
 }
 if(cfg.tilePath){
  bases["Detailed map"]=L.tileLayer(cfg.tilePath,{tileSize:cfg.tileSize||256,minZoom:cfg.minZoom??1,maxZoom:Math.max(7,cfg.maxZoom??6),maxNativeZoom:cfg.maxZoom??6,noWrap:true,keepBuffer:4});
  // SVG artwork is the default where it loaded successfully. If a map has
  // no usable SVG (for example The Lab, Icebreaker or The Labyrinth), make
  // its detailed tile layer the visible base instead of leaving markers on
  // an empty background.
  if(!Object.keys(bases).some(name=>name.startsWith("Vector map ·"))) bases["Detailed map"].addTo(map);
 }
 const overlays={},record=liveMapDataForViewer(key);currentFloorOverlayLayers={};
 let markerCounts=null;
 const staticBossData=await loadStaticBossSpawnData();
 const liveBossTokens=new Set(recordsOf(record?.bosses||record?.bossSpawns||record?.BossLocationSpawn).map(boss=>{
  const id=mapDataToken(bossIdFor(boss));
  const name=mapDataToken(bossDisplayName(boss));
  return [id,name].filter(Boolean);
 }).flat());
 const staticBossMarkers=(staticBossData.maps?.[staticBossMapKey(key)]||[]).filter(marker=>{
  const variant=mapDataToken(record?.name||record?.normalizedName||"");
  const boss=mapDataToken(marker.normalizedName||marker.bossName||"");
  // Static coordinates are only a fallback for a boss the live selected-mode
  // feed still lists on this map. This prevents expired event spawns from
  // surviving in the marker layer after the event has ended.
  if(!liveBossTokens.has(boss)&&!liveBossTokens.has(mapDataToken(marker.bossName||"")))return false;
  if(key==="factory"){
   if(variant==="factory")return boss!=="cultistpriest";
   if(variant==="nightfactory")return boss!=="";
  }
  if(key==="ground-zero"){
   if(variant==="groundzero")return false;
   if(variant==="groundzero21"||variant==="groundzero21plus")return boss.includes("cultist");
  }
  return true;
 });
 markerCounts=addLiveMarkers(record||{name:selected.name,normalizedName:key,spawns:[],bosses:[],extracts:[],transits:[],lootContainers:[],locks:[],quests:[],hazards:[],switches:[],btrStops:[],stationaryWeapons:[]},overlays,cfg,staticBossMarkers);
 const markerFloorLayers=overlays.__markerFloorLayers||new Map();
 if(markerCounts){
  const total=Object.values(markerCounts).reduce((sum,count)=>sum+count,0);
  const roamingNotice=markerCounts.__roamingBossNotices?.length?" · ROAMING BOSS: "+markerCounts.__roamingBossNotices.join(", "):"";
  const unmappedNotice=markerCounts.__unmappedBossNotices?.length?" · BOSS ZONE NOT PINNED: "+markerCounts.__unmappedBossNotices.join("; "):"";
  $( "mapSub" ).textContent="LIVE INTEL · "+markerCounts.boss+" BOSS · "+markerCounts.extract+" EXTRACTS · "+markerCounts.spawn+" SPAWNS"+roamingNotice+unmappedNotice;
  if(!total)$( "mapSub" ).textContent="LIVE INTEL · NO FIXED MARKER POSITIONS RETURNED FOR THIS MAP"+roamingNotice+unmappedNotice;
 }else{
  $("mapSub").textContent="LIVE INTEL · MAP RECORD NOT MATCHED";
  console.warn("No live Tarkov map record matched the selected map key:",key,"Available maps:",(live.maps||[]).map(map=>({name:map?.name,normalizedName:map?.normalizedName})));
 }
 const handledMarkerFloors=new Set();
 for(const floor of cfg.layers||[]){
  let floorLayer=null;
  if(floor.svgLayer&&svgText){
   try{
    floorLayer=L.svgOverlay(svgForFloor(svgText,floor.svgLayer),boundsFor(cfg.svgBounds||cfg.bounds),{opacity:1,interactive:false});
   }catch(error){console.warn("Could not prepare SVG floor "+floor.name,error)}
  }else if(floor.tilePath){
   floorLayer=L.tileLayer(floor.tilePath,{tileSize:cfg.tileSize||256,maxZoom:Math.max(7,cfg.maxZoom??6),maxNativeZoom:cfg.maxZoom??6,noWrap:true,opacity:1,keepBuffer:4});
  }
  // Floor artwork stays optional; its marker intelligence must not be
  // hidden merely because a spawn belongs to a non-default floor.
  if(floorLayer){
   overlays[floor.name]=floorLayer;
   currentFloorOverlayLayers[floor.name]=floorLayer;
   if(floor.show)floorLayer.addTo(map);
  }
  const markerLayer=markerFloorLayers.get(floor.name);
  if(markerLayer){
   handledMarkerFloors.add(floor.name);
   overlays["Markers · "+floor.name]=markerLayer;
   markerLayer.addTo(map);
  }
 }
 for(const [floorName,markerLayer] of markerFloorLayers){
  if(!handledMarkerFloors.has(floorName)){
   overlays["Markers · "+floorName]=markerLayer;
   markerLayer.addTo(map);
  }
 }
 const markerSelector=L.control.layers(bases,overlays,{collapsed:false,position:"topright",autoZIndex:true,hideSingleBase:true});markerSelector.addTo(map);
 L.control.scale({imperial:false,position:"bottomleft"}).addTo(map);
 // Keep the artwork's true bounds intact, but include valid edge markers in
 // the initial view so exits just beyond the SVG/tile edge are not clipped.
 const viewBounds=L.latLngBounds(bounds.getSouthWest(),bounds.getNorthEast());
 const allowedMarkerView=bounds.pad(.55);
 const extendViewForPosition=position=>{
  const point=pointFor(position);
  if(point&&allowedMarkerView.contains(point))viewBounds.extend(point);
 };
 for(const spawn of recordsOf(record?.spawns||record?.spawnLocations))extendViewForPosition(spawn.position);
 const viewExtracts=recordsOf(record?.extracts).length?recordsOf(record?.extracts):recordsOf(record?.extractions);
 for(const extract of viewExtracts){const point=pointFor(extract.position);if(point)viewBounds.extend(point)}
 for(const transit of recordsOf(record?.transits))extendViewForPosition(transit.position);
 for(const boss of recordsOf(record?.bosses||record?.bossSpawns||record?.BossLocationSpawn)){
  for(const location of recordsOf(boss.spawnLocations||boss.locations)){
   extendViewForPosition(location.position);
   for(const position of recordsOf(location.positions))extendViewForPosition(position);
  }
 }
 map.fitBounds(viewBounds.pad(.02));
 map.whenReady(()=>{$("mapMessage").style.display="none";setTimeout(()=>map.invalidateSize(),100)});
 if(cfg.svgPath&&!svgText&&cfg.tilePath)console.warn("Using tile map fallback for "+selected.name,svgError);
}
async function waitLeaflet(){if(window.L)return;await new Promise((resolve,reject)=>{const s=document.querySelector('script[src*="leaflet.js"]');if(s){s.addEventListener("load",resolve,{once:true});s.addEventListener("error",reject,{once:true})}else{const n=document.createElement("script");n.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";n.onload=resolve;n.onerror=reject;document.head.appendChild(n)}})}
async function loadConfig(){const r=await fetch("map-config.json",{cache:"no-cache"});if(!r.ok)throw new Error("map-config.json could not be loaded");mapConfig=await r.json();for(const m of maps){const c=mapConfig.maps[mapNameToKey[m.name]];if(c){m.normalizedName=mapNameToKey[m.name];m.config=c;m.author=c.author||m.author}}}
function posLabel(p){const a=pointFor(p);return a?"X "+Number(p.x).toFixed(1)+" · Z "+Number(p.z).toFixed(1):"Map position not supplied"}
function jumpButton(key,p,label){const a=pointFor(p),coords=a?' data-x="'+Number(p.x)+'" data-z="'+Number(p.z)+'"':"";return '<button class="map-jump" type="button" data-jump="1" data-map="'+esc(key)+'"'+coords+' data-label="'+esc(label)+'">VIEW ON MAP</button>'}
function firstBossPos(m,b){
 const locations=listValues(b.spawnLocations||b.locations||[]);
 const keys=new Set(locations.map(s=>s.spawnKey||s.zoneName||s.name).filter(Boolean));
 const s=(m.spawns||[]).find(x=>(x.categories||[]).includes("boss")&&keys.has(x.zoneName));
 return s?.position||locations.find(x=>x.position)?.position||b.position||null;
}
function bossLocationRates(boss){
 const locations=listValues(boss.spawnLocations||boss.locations||[]);
 return locations.map(location=>({
  name:location.name||location.spawnName||location.spawnKey||location.zoneName||"Spawn area",
  chance:location.chance??location.spawnChance??location.BossChance
 }));
}
function bossEscortRates(boss){
 return listValues(boss.escorts||[]).flatMap(escort=>{
  const name=escort.boss?.name||escort.name||escort.boss?.normalizedName||"Escort";
  return listValues(escort.amount||[]).map(amount=>({name,count:amount.count,chance:amount.chance}));
 });
}
function bossImageCandidates(boss){
 const info=boss?.boss||boss?.mobInfo||null;
 const id=bossIdFor(boss);
 const mob=mobRecordFor(id)||{};
 const valid=url=>typeof url==="string"&&/^https?:\/\//i.test(url)&&!/(unknown-npc-(portrait|poster))/i.test(url);
 const candidates=[];
 const add=url=>{if(valid(url)&&!candidates.includes(url))candidates.push(url)};
 // Prefer the game's supplied images, with poster art as a fallback when no portrait exists.
 for(const url of [
  info&&typeof info==="object"?info.imagePortraitLink:null,
  boss?.imagePortraitLink,
  mob.imagePortraitLink,
  info&&typeof info==="object"?info.imagePosterLink:null,
  boss?.imagePosterLink,
  mob.imagePosterLink
 ])add(url);
 // Some boss records only have an image filename in the mob catalogue.
 const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g,"-").replace(/[^a-z0-9-]/g,"").replace(/-{2,}/g,"-");
 const slugs=[mob.normalizedName,info&&typeof info==="object"?info.normalizedName:null,boss?.normalizedName,id,bossDisplayName(boss)]
  .map(normalize).filter(Boolean).flatMap(slug=>[slug,slug.replace(/^boss-?/,"")]);
 for(const slug of slugs){
  for(const type of ["portrait","poster"]){
   for(const ext of ["webp","png","jpg"])add("https://assets.tarkov.dev/"+slug+"-"+type+"."+ext);
  }
 }
 return candidates;
}
function nextBossImage(image){
 let candidates=[];
 try{candidates=JSON.parse(image.dataset.fallbacks||"[]")}catch(_){}
 const index=Number(image.dataset.fallbackIndex||0);
 if(index<candidates.length){
  image.dataset.fallbackIndex=String(index+1);
  image.src=candidates[index];
 }else{
  image.onerror=null;
  image.classList.add("boss-portrait-failed");
 }
}
function renderBossLinks(){
 const q=$("bossSearch").value.toLowerCase(),filter=$("bossMap").value,groups=[];
 for(const m of live.maps){
  if(filter&&String(m.id)!==filter)continue;
  const bosses=[];
  for(const b of bossRecordsForMap(m)){
   const name=getBossName(b),zone=getZones(b),chance=b.spawnChance??b.BossChance??b.chance;
   const locations=bossLocationRates(b),escorts=bossEscortRates(b),trigger=b.spawnTrigger||b.TriggerName||"";
   const searchable=[name,m.name,zone,trigger,...locations.map(x=>x.name),...escorts.map(x=>x.name)].join(" ").toLowerCase();
   if(!searchable.includes(q))continue;
   bosses.push({m,b,name,zone,chance,locations,escorts,p:firstBossPos(m,b)});
  }
  if(bosses.length){
   bosses.sort((a,b)=>a.name.localeCompare(b.name));
   groups.push({map:m,bosses});
  }
 }
 const total=groups.reduce((sum,group)=>sum+group.bosses.length,0);
 const locationTotal=groups.reduce((sum,group)=>sum+group.bosses.reduce((n,row)=>n+row.locations.length,0),0);
 const escortTotal=groups.reduce((sum,group)=>sum+group.bosses.reduce((n,row)=>n+row.escorts.length,0),0);
 $("bossCount").textContent=total+" boss/map entries across "+groups.length+" maps · "+locationTotal+" location rates · "+escortTotal+" escort rates";
 $("bossRows").innerHTML=total?groups.map(group=>{
  const entries=group.bosses.map(x=>{
   const time=x.b.spawnTime!=null?Math.floor(x.b.spawnTime/60)+" min":(x.b.Time!=null&&x.b.Time>=0?Math.floor(x.b.Time/60)+" min":"");
   const detail=[time,x.b.spawnTrigger||x.b.TriggerName||"",x.b.spawnTimeRandom?"Random spawn time":""].filter(Boolean).join(" · ");
   const locationRates=x.locations.length?'<div class="boss-rate-subhead">SPAWN LOCATION CHANCES</div><div class="boss-location-rates">'+x.locations.map(location=>'<span class="boss-location-rate"><span>'+esc(location.name)+'</span><strong>'+percent(location.chance)+'</strong></span>').join("")+'</div>':'<div class="data-detail">No individual spawn-location rates supplied</div>';
   const escortRates=x.escorts.length?'<div class="boss-rate-subhead">ESCORT GROUP CHANCES</div><div class="boss-location-rates">'+x.escorts.map(escort=>'<span class="boss-location-rate"><span>'+esc(escort.name)+' · '+esc(escort.count)+' guards</span><strong>'+percent(escort.chance)+'</strong></span>').join("")+'</div>':'';
   const imageCandidates=bossImageCandidates(x.b);
   const imageHtml=imageCandidates.length?'<img class="boss-portrait" src="'+esc(imageCandidates[0])+'" data-fallbacks="'+esc(JSON.stringify(imageCandidates.slice(1)))+'" data-fallback-index="0" alt="'+esc(x.name)+' portrait" loading="lazy" decoding="async" onerror="nextBossImage(this)">':'';
   return '<article class="boss-rate-row"><div class="boss-rate-main"><div class="boss-name-wrap">'+imageHtml+'<div class="boss-name-copy"><strong>'+esc(x.name)+'</strong><div class="data-detail">'+esc(detail||"Spawn details")+'</div></div></div><div class="boss-overall-rate"><small>OVERALL SPAWN</small><strong>'+percent(x.chance)+'</strong>'+jumpButton(x.m.normalizedName,x.p,x.name)+'</div></div>'+locationRates+escortRates+'</article>';
  }).join("");
  return '<section class="boss-map-group"><header class="boss-map-heading"><h4>'+esc(group.map.name)+'</h4><span>'+group.bosses.length+' boss'+(group.bosses.length===1?'':'es')+'</span></header>'+entries+'</section>';
 }).join(""):'<div class="data-empty">No boss spawn records were returned for this mode and filter. Refresh the database or check the game-mode feed.</div>';
}
function renderExtractLinks(){
 const q=$("extractSearch").value.toLowerCase(),filter=$("extractMap").value,rows=[];
 for(const m of live.maps){if(filter&&String(m.id)!==filter)continue;for(const e of (Array.isArray(m.extracts)?m.extracts:(m.extractions||[]))){const faction=e.faction||"Shared",detail=getExtractRequirements(e,m);if((e.name+" "+m.name+" "+faction+" "+detail).toLowerCase().includes(q))rows.push({m,e,faction,detail})}}
 rows.sort((a,b)=>a.m.name.localeCompare(b.m.name)||a.e.name.localeCompare(b.e.name));$("extractCount").textContent=rows.length+" extraction entries";
 $("extractRows").innerHTML=rows.length?rows.map(x=>'<div class="data-row jump-row"><div><strong>'+esc(x.e.name||"Unnamed extract")+'</strong><div class="data-detail">'+esc(x.detail)+' · '+esc(posLabel(x.e.position))+'</div></div><div class="muted">'+esc(x.m.name)+'</div><div class="right"><span class="pilltag">'+esc(x.faction.toUpperCase())+'</span>'+jumpButton(x.m.normalizedName,x.e.position,x.e.name||"Extract")+'</div></div>').join(""):'<div class="data-empty">No extraction entries match that search.</div>';
}
const keyThumbNodes=new Map();
function renderKeyLinks(){
 if(!live.keysLoaded||!live.items){$("keyRows").innerHTML='<div class="data-empty">Press LOAD KEYS to retrieve the current key catalogue and match it to map locks.</div>';return}
 const q=$("keySearch").value.toLowerCase(),type=$("keyFilter").value,locks=buildLocks(),keyed=new Map();
 for(const r of locks){if(!r.key)continue;const id=r.key.id||r.keyId;if(!keyed.has(id))keyed.set(id,{key:r.key,maps:new Map(),locks:[]});keyed.get(id).maps.set(r.m.normalizedName,r.m.name);keyed.get(id).locks.push({l:r.l,m:r.m})}
 let records=[];
 if(type==="marked"){for(const item of Object.values(live.items)){const n=(item.name||"").toLowerCase(),slug=(item.normalizedName||"").toLowerCase();if((n.includes("marked")||slug.includes("marked"))&&(n.includes("key")||n.includes("keycard")||slug.includes("key")||slug.includes("keycard"))&&!n.includes("dogtag")&&!slug.includes("dogtag")){const v=keyed.get(item.id);records.push({key:item,maps:v?[...v.maps.entries()]:[],locks:v?.locks||[]})}}}
 else for(const v of keyed.values())records.push({key:v.key,maps:[...v.maps.entries()],locks:v.locks});
 const mapSelect=$("keyMap"),selectedMap=mapSelect.value;
 const availableMaps=Object.entries(mapNameToKey).map(([name,key])=>[key,name]).sort((a,b)=>a[1].localeCompare(b[1]));
 mapSelect.innerHTML='<option value="">All maps</option>'+availableMaps.map(([key,name])=>'<option value="'+esc(key)+'">'+esc(name)+'</option>').join("");
 if(availableMaps.some(([key])=>key===selectedMap))mapSelect.value=selectedMap;
 const activeMap=mapSelect.value;
 records=records.filter(r=>!isDogtagItem(r.key)&&(!activeMap||r.maps.some(([key])=>key===activeMap))&&((r.key.name||"")+" "+r.maps.map(x=>x[1]).join(" ")+" "+(r.key.normalizedName||"")).toLowerCase().includes(q)).sort((a,b)=>(a.key.name||"").localeCompare(b.key.name||""));
 $("keyCount").textContent=records.length+(type==="marked"?" marked keys":" keyed locks / keys");
 $("keyRows").innerHTML=records.length?records.map(r=>{
  const uses=r.key.properties?.uses??r.key.uses;
  const buttons=r.locks.slice(0,5).map((l,i)=>jumpButton(l.m.normalizedName,l.l.position,l.m.name+" · "+r.key.name+" · Lock "+(i+1))).join("");
  const positions=r.locks.length?r.locks.map(l=>l.m.name+" ("+posLabel(l.l.position)+")").join(" · "):"No mapped lock coordinate found";
  const imageKey=String(r.key.id||r.key.normalizedName||r.key.name||"");
  const candidates=[r.key.iconLink,r.key.iconLinkFallback,r.key.gridImageLink,r.key.imageLink,r.key.imageLinkFallback,r.key.image8xLink,r.key.image512pxLink,r.key.baseImageLink].filter((v,i,a)=>typeof v==="string"&&/^https?:\/\//i.test(v)&&a.indexOf(v)===i);
  const thumb='<div class="key-thumb-slot" data-key-image-id="'+esc(imageKey)+'"></div>';
  return '<div class="data-row jump-row key-image-row">'+thumb+'<div><strong>'+esc(r.key.name||"Unknown key")+'</strong>'+(type==="marked"?' <span class="pilltag">MARKED</span>':'')+'<div class="data-detail">'+esc(r.locks.length+" lock location(s)")+'</div><div class="data-detail">'+esc(positions)+'</div></div><div class="muted">'+esc(r.maps.map(x=>x[1]).join(", ")||"No lock coordinate in current map data")+'</div><div class="right">'+(uses?'<span class="chance">'+esc(uses)+' uses</span>':"")+buttons+'</div></div>';
 }).join(""):'<div class="data-empty">No keys matched. Try All mapped key locks or a shorter search.</div>';
 $("keyRows").querySelectorAll(".key-thumb-slot").forEach(slot=>{
  const key=slot.dataset.keyImageId;
  let node=keyThumbNodes.get(key);
  if(!node){
   const row=records.find(x=>String(x.key.id||x.key.normalizedName||x.key.name||"")===key);
   const item=row?.key;
   const urls=[item?.iconLink,item?.iconLinkFallback,item?.gridImageLink,item?.imageLink,item?.imageLinkFallback,item?.image8xLink,item?.image512pxLink,item?.baseImageLink].filter((v,i,a)=>typeof v==="string"&&/^https?:\/\//i.test(v)&&a.indexOf(v)===i);
   if(urls.length){
    node=document.createElement("img");node.className="key-thumb";node.alt=item?.name||"Key";node.loading="eager";node.decoding="async";
    let next=0;node.onerror=()=>{if(next<urls.length)node.src=urls[next++];else node.style.visibility="hidden"};
    node.src=urls[next++];
   }else{node=document.createElement("div");node.className="key-thumb key-thumb-empty";node.setAttribute("aria-hidden","true");node.textContent="KEY"}
   keyThumbNodes.set(key,node);
  }
  slot.replaceWith(node);
 });
}
function taskLocations(task){
 const out=[],add=(id,p,label)=>{if(!id||!pointFor(p))return;const m=live.maps.find(x=>String(x.id)===String(id));if(m)out.push({m,p,label})};
 for(const obj of task.objectives||[]){for(const l of obj.possibleLocations||[]){const id=typeof l.map==="object"?l.map.id:l.map;for(const p of l.positions||[])add(id,p,obj.description||task.name)}for(const z of obj.zones||[]){const id=typeof z.map==="object"?z.map.id:z.map;add(id,z.position,obj.description||z.name||task.name)}}
 return out;
}
const ammoCategoryId="5485a8684bdc2da71d8b4567";
const caliberNames={Caliber366TKM:".366",Caliber556x45NATO:"5.56x45 mm",Caliber1143x23ACP:".45 ACP",Caliber127x55:"12.7x55 mm",Caliber127x99:".50 BMG",Caliber23x75:"23x75 mm",Caliber46x30:"4.6x30 mm",Caliber545x39:"5.45x39 mm",Caliber57x28:"5.7x28 mm",Caliber762x25TT:"7.62x25 mm TT",Caliber762x35:".300 Blackout",Caliber762x39:"7.62x39 mm",Caliber762x51:"7.62x51 mm",Caliber762x54R:"7.62x54R",Caliber86x70:".338 Lapua Magnum",Caliber9x18PM:"9x18 mm",Caliber9x19PARA:"9x19 mm",Caliber9x21:"9x21 mm",Caliber9x39:"9x39 mm",Caliber20g:"20 Gauge",Caliber12g:"12 Gauge",Caliber9x33R:".357 Magnum",Caliber68x51:"6.8x51 mm",Caliber127x33:".50 AE",Caliber93x64:"9.3x64 mm"};
function ammoCaliberName(p){let name=caliberNames[p.caliber]||String(p.caliber||"Unknown calibre").replace("Caliber","");if((name==="12 Gauge"||name==="20 Gauge")&&p.ammoType)name+=" "+(p.ammoType==="bullet"?"Slug":"Shot");return name}
function getAmmoItems(){
 return Object.values(live.items||{}).filter(item=>{
  const categories=item.categoryIds||item.categories||[];
  const inAmmo=categories.some(c=>(typeof c==="string"?c:c?.id)===ammoCategoryId);
  return inAmmo&&item.properties?.caliber;
 });
}
function hideoutItemName(requirement){
 const ref=requirement.item,id=typeof ref==="string"?ref:ref?.id;
 return live.items?.[id]?.name||(typeof ref==="object"?ref.name:null)||id||"Unknown item";
}
function craftItemName(ref){
 const id=typeof ref==="string"?ref:ref?.id;
 return live.items?.[id]?.name||(typeof ref==="object"?ref.name:null)||id||"Unknown item";
}
function formatCraftTime(seconds){
 const n=Number(seconds||0);if(!n)return "Time not listed";
 const h=Math.floor(n/3600),m=Math.floor((n%3600)/60),s=Math.floor(n%60);
 return [h?h+"h":"",m?m+"m":"",(!h&&!m&&s)?s+"s":""].filter(Boolean).join(" ")||"0s";
}
const TRADER_NAMES={
 "54cb50c76803fa8b248b4571":"Prapor",
 "54cb57776803fa99248b456e":"Therapist",
 "579dc571d53a0658a154fbec":"Fence",
 "58330581ace78e27b8b10cee":"Skier",
 "5935c25fb3acc3127c3d8cd9":"Peacekeeper",
 "5a7c2eca46aef81a7ca2145d":"Mechanic",
 "5ac3b934156ae10c4430e83c":"Ragman",
 "5c0647fdd443bc2504c2d371":"Jaeger",
 "638f541a29ffd1183d187f57":"Lightkeeper",
 "6617beeaa9cfa777ca915b7c":"Ref"
};
function referenceId(ref){
 if(ref===null||ref===undefined||ref==="")return "";
 if(typeof ref==="string"||typeof ref==="number")return String(ref);
 if(typeof ref==="object"){
  const direct=ref.id??ref._id??ref.itemId??ref.itemID??ref.item_id??ref.baseItemId??ref.normalizedName??ref.name;
  if(direct!==undefined&&direct!==null&&direct!=="")return typeof direct==="object"?referenceId(direct):String(direct);
  if(ref.item!==undefined)return referenceId(ref.item);
 }
 return "";
}
function barterItemRecord(ref){
 const id=referenceId(ref),items=live.items||{};
 if(ref&&typeof ref==="object"&&(ref.name||ref.shortName||ref.normalizedName||ref.iconLink||ref.iconLinkFallback||ref.imageLink))return ref;
 if(!id)return null;
 if(Array.isArray(items))return items.find(item=>[item?.id,item?._id,item?.itemId,item?.normalizedName].some(value=>String(value||"")===id))||null;
 return items[id]||Object.values(items).find(item=>[item?.id,item?._id,item?.itemId,item?.normalizedName].some(value=>String(value||"")===id))||null;
}
function readableBarterItemName(value){
 const candidates=[value?.name,value?.shortName,value?.normalizedName,value?.id,value?._id];
 for(const candidate of candidates){
  if(candidate===null||candidate===undefined||candidate==="")continue;
  const text=String(candidate).trim();
  if(/^[a-f0-9]{24}(?:\\s+name)?$/i.test(text)||/^[a-f0-9]{32}$/i.test(text))continue;
  if(candidate===value?.normalizedName)return text.replace(/[-_]+/g," ").replace(/\\b[a-z]/g,ch=>ch.toUpperCase());
  return text;
 }
 return "Unknown item";
}
function barterItemName(ref){
 const item=barterItemRecord(ref);
 return readableBarterItemName(item||ref);
}
function barterItemImage(ref){
 const item=barterItemRecord(ref)||{};
 return item.iconLink||item.iconLinkFallback||item.gridImageLink||item.imageLink||item.imageLinkFallback||item.image8xLink||item.image512pxLink||item.baseImageLink||"";
}
function itemThumbHtml(ref,label,extraClass=""){
 const item=barterItemRecord(ref)||{};
 const image=barterItemImage(item)||barterItemImage(ref);
 const alt=label||item.name||item.shortName||"Item";
 return image?'<img class="tarkov-item-thumb '+esc(extraClass)+'" loading="lazy" decoding="async" src="'+esc(image)+'" alt="'+esc(alt)+'" onerror="this.style.display=\'none\'">':'<span class="tarkov-item-thumb tarkov-item-thumb-empty '+esc(extraClass)+'" aria-hidden="true">?</span>';
}
function itemChipHtml(ref,label,count=1){
 const name=label||barterItemName(ref);
 return '<span class="tarkov-item-chip">'+itemThumbHtml(ref,name)+'<span>'+esc(name)+'</span>'+(count>1?'<b>×'+esc(count)+'</b>':"")+'</span>';
}
function traderLabel(ref){
 const id=referenceId(ref);
 const directName=ref&&typeof ref==="object"?(ref.name||ref.normalizedName):"";
 const records=listValues(live.traders).flatMap(value=>Array.isArray(value)?value:[value]).filter(Boolean);
 const trader=(id&&(live.traders?.[id]||records.find(t=>String(t?.id||t?.normalizedName||"")===id)))||null;
 const label=directName||trader?.name||trader?.normalizedName||TRADER_NAMES[id]||"";
 if(label)return label;
 return id&&!/^[a-f0-9]{24}$/i.test(id)?id:"Unknown trader";
}
function renderBarterLinks(){
 if(!live.bartersLoaded){$("barterCount").textContent="Load barter data to begin";$("barterRows").innerHTML='<div class="data-empty">Press LOAD TRADER BARTERS to retrieve current exchanges.</div>';return}
 const q=$("barterSearch").value.toLowerCase(),traderFilter=$("barterTrader").value,rows=[];
 for(const barter of live.barters||[]){
  if(!barter||typeof barter!=="object")continue;
  const traderId=referenceId(barter.trader);
  const trader=traderLabel(barter.trader);
  if(traderFilter&&String(traderId)!==traderFilter)continue;
  const required=(Array.isArray(barter.requiredItems)?barter.requiredItems:[]).filter(req=>req!==null&&req!==undefined).map(req=>({name:barterItemName(req?.item??req),ref:req?.item??req,count:req?.count??req?.quantity??1}));
  const rewardRefs=Array.isArray(barter.rewardItems)?barter.rewardItems:(barter.offeredItem?[barter.offeredItem]:[]);
  const rewards=rewardRefs.filter(req=>req!==null&&req!==undefined).map(req=>({name:barterItemName(req?.item??req),count:req?.count??req?.quantity??1}));
  const taskRef=barter.taskUnlock;
  const taskId=referenceId(taskRef);
  const task=(live.tasks||[]).find(t=>t&&String(t.id||"")===String(taskId))||null;
  const taskName=task?.name||(taskRef&&typeof taskRef==="object"?taskRef.name:"");
  const requiredText=required.map(x=>x.name+" ×"+x.count).join(" · ");
  const rewardText=rewards.map(x=>x.name+" ×"+x.count).join(" · ");
  const level=barter.minTraderLevel??barter.level??"—";
  const details=[requiredText,taskName?"Quest: "+taskName:""].filter(Boolean).join(" · ");
  if(!(trader+" "+requiredText+" "+rewardText+" "+level+" "+taskName).toLowerCase().includes(q))continue;
  rows.push({barter,trader,required,rewards,details,level,rewardText});
 }
 rows.sort((a,b)=>a.trader.localeCompare(b.trader)||a.rewardText.localeCompare(b.rewardText));
 $("barterCount").textContent=rows.length+" trader exchanges";
 $("barterRows").innerHTML=rows.length?rows.slice(0,300).map(row=>{
  const rewardHtml=row.rewards.map(item=>{
   const image=barterItemImage(item.ref||item.name);
   return '<span class="barter-item-chip">'+(image?'<img class="barter-item-icon" loading="lazy" src="'+esc(image)+'" alt="" onerror="this.style.display=\'none\'">':'')+'<strong>'+esc(item.name)+'</strong><span>×'+esc(item.count)+'</span></span>';
  }).join("");
  const requirements=row.required.map(item=>itemChipHtml(item.ref,item.name,item.count)).join("")||"No required items listed";
  const quest=row.barter.taskUnlock?' · Quest locked':"";
  return '<div class="data-row barter-data-row"><div class="barter-reward-cell"><div class="barter-reward-list">'+(rewardHtml||'<strong>Unknown reward</strong>')+'</div><div class="data-detail"><span class="barter-detail-label">REQUIRES</span> '+requirements+(row.details.includes("Quest:")?'<div class="data-detail">'+esc(row.details.slice(row.details.indexOf("Quest:")))+'</div>':"")+'</div></div><div class="muted barter-trader">'+esc(row.trader)+quest+'</div><div class="right barter-level"><span class="chance">LL '+esc(row.level)+'</span></div></div>';
 }).join("")+(rows.length>300?'<div class="data-note">Showing first 300 exchanges. Narrow the search or trader filter.</div>':""):'<div class="data-empty">No trader exchanges match that search.</div>';
}
let barterLoadPromise=null;
async function loadBarterData(){
 if(barterLoadPromise)return barterLoadPromise;
 const button=$("loadBarters");
 if(button){button.disabled=true;button.textContent="LOADING…"}
 $("barterRows").innerHTML='<div class="data-loading">Loading trader exchanges and matching item names…</div>';
 $("barterCount").textContent="Connecting to live barter and item feeds…";
 const requestedMode=live.mode;
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const retry=async(operation,label)=>{
  let lastError;
  for(let attempt=0;attempt<3;attempt++){
   try{return await operation()}
   catch(error){
    lastError=error;
    console.warn(label+" attempt "+(attempt+1)+" failed:",error);
    if(attempt<2)await pause(500*(attempt+1));
   }
  }
  throw lastError||new Error(label+" failed");
 };
 barterLoadPromise=(async()=>{
  try{
   // Fetch the barter feed and its item catalogue together. Previously the
   // page waited for the barter response and only then began item resolution,
   // leaving the list temporarily full of raw IDs and making manual retries
   // appear to be necessary.
   const [barterResult,itemResult]=await Promise.allSettled([
    retry(()=>apiData(requestedMode+"/barters"),"Trader barter feed"),
    live.keysLoaded&&live.items?Promise.resolve(true):retry(()=>ensureItemsData(),"Item catalogue")
   ]);
   if(requestedMode!==live.mode)return;
   if(barterResult.status!=="fulfilled")throw barterResult.reason||new Error("Trader barter feed unavailable");
   const response=barterResult.value;
   const payload=response.data?.barters??response.data?.data?.barters??response.data;
   live.barters=listValues(payload).filter(entry=>entry&&typeof entry==="object");
   live.bartersLoaded=true;
   const traders=[...new Set(live.barters.map(barter=>referenceId(barter?.trader)).filter(Boolean))]
    .sort((a,b)=>traderLabel(a).localeCompare(traderLabel(b)));
   const select=$("barterTrader"),old=select.value;
   select.innerHTML='<option value="">All traders</option>'+traders.map(id=>'<option value="'+esc(id)+'">'+esc(traderLabel(id))+'</option>').join("");
   if(traders.includes(old))select.value=old;
   renderBarterLinks();
   if(itemResult.status!=="fulfilled"){
    console.warn("Barters loaded, but item-name lookup failed after automatic retries:",itemResult.reason);
    $("barterRows").insertAdjacentHTML("afterbegin",'<div class="data-note">Trader exchanges loaded. Some item names may temporarily appear as IDs because the item catalogue is unavailable; it will retry on the next database refresh.</div>');
   }else{
    // The catalogue may have completed after the first barter render.
    renderBarterLinks();
   }
   if(!live.barters.length)$("barterRows").innerHTML='<div class="data-empty">The barter feed returned successfully but contained no offers for '+esc(getModeName())+'.</div>';
   $("barterCount").textContent=live.barters.length+" trader exchanges";
  }catch(error){
   console.error("Trader barter loading failed:",error);
   if(requestedMode===live.mode){
    live.bartersLoaded=false;
    $("barterCount").textContent="Barter data unavailable";
    $("barterRows").innerHTML='<div class="data-empty">Could not load trader barters after automatic retries: '+esc(error.message||"Network request failed")+'. Press REFRESH TRADER BARTERS to try again.</div>';
   }
  }finally{
   if(button){button.disabled=false;button.textContent="REFRESH TRADER BARTERS"}
   barterLoadPromise=null;
  }
 })();
 return barterLoadPromise;
}
function renderCraftLinks(){
 if(!live.craftsLoaded){$("craftCount").textContent="Load craft data to begin";$("craftRows").innerHTML='<div class="data-empty">Press LOAD CRAFT RECIPES to retrieve station craft recipes.</div>';return}
 const q=$("craftSearch").value.toLowerCase(),filter=$("craftStation").value,stationById=Object.fromEntries((live.hideout||[]).map(s=>[s.id,s])),taskById=Object.fromEntries((live.tasks||[]).map(t=>[t.id,t]));
 const rows=[];
 for(const craft of live.crafts||[]){
  const stationId=typeof craft.station==="object"?craft.station.id:craft.station;
  const station=stationById[stationId],stationName=station?.name||craft.station?.name||stationId||"Unknown station";
  if(filter&&String(stationId)!==filter)continue;
  const required=(craft.requiredItems||[]).map(req=>({name:craftItemName(req.item),ref:req.item,count:req.count??req.quantity??1}));
  const rewards=(craft.rewardItems|| (craft.productItem?[craft.productItem]:[])).map(req=>({name:craftItemName(req.item||req),ref:req.item||req,count:req.count??req.quantity??1}));
  const taskId=typeof craft.taskUnlock==="object"?craft.taskUnlock.id:craft.taskUnlock;
  const task=taskById[taskId];
  const requiredQuest=(craft.requiredQuestItems||[]).map(x=>x.name||x.shortName||x.id).filter(Boolean);
  const materialText=required.map(x=>x.name+" x"+x.count).join(" · ");
  const rewardText=rewards.map(x=>x.name+" x"+x.count).join(" · ");
  const detail=[materialText,requiredQuest.length?"Quest items: "+requiredQuest.join(", "):"",task?"Unlock: "+task.name:""].filter(Boolean).join(" · ");
  const searchable=[stationName,craft.level,rewardText,detail].join(" ").toLowerCase();
  if(q&&!searchable.includes(q))continue;
  rows.push({craft,stationId,stationName,required,rewards,task,detail,rewardText});
 }
 rows.sort((a,b)=>a.stationName.localeCompare(b.stationName)||Number(a.craft.level)-Number(b.craft.level)||a.rewardText.localeCompare(b.rewardText));
 $("craftCount").textContent=rows.length+" craft recipes";
 $("craftRows").innerHTML=rows.length?rows.slice(0,300).map(row=>{
  const rewardsHtml=row.rewards.map(item=>itemChipHtml(item.ref,item.name,item.count)).join("");
  const requiredHtml=row.required.map(item=>itemChipHtml(item.ref,item.name,item.count)).join("");
  return '<div class="data-row craft-image-row"><div><div class="tarkov-item-chip-list">'+(rewardsHtml||'<strong>Unknown reward</strong>')+'</div><div class="data-detail"><b>REQUIRES</b><div class="tarkov-item-chip-list">'+(requiredHtml||"No material requirements listed")+'</div></div></div><div class="muted">'+esc(row.stationName)+' · Level '+esc(row.craft.level??"—")+'<div class="data-detail">'+esc(row.required.length+" material types")+'</div></div><div class="right chance">'+esc(formatCraftTime(row.craft.duration))+'</div></div>';
 }).join("")+(rows.length>300?'<div class="data-note">Showing first 300 recipes. Narrow by station or search term.</div>':""):'<div class="data-empty">No craft recipes match those filters.</div>';
}
let craftLoadPromise=null;
async function loadCraftData(){
 if(craftLoadPromise)return craftLoadPromise;
 const button=$("loadCrafts");button.disabled=true;button.textContent="LOADING…";
 $("craftRows").innerHTML='<div class="data-loading">Loading craft recipes, station names and item details…</div>';
 $("craftCount").textContent="Connecting to craft and item feeds…";
 const requestedMode=live.mode;
 const retry=async(operation,label)=>{
  let lastError;
  for(let attempt=0;attempt<3;attempt++){
   try{return await operation()}
   catch(error){lastError=error;console.warn(label+" attempt "+(attempt+1)+" failed:",error);if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))}
  }
  throw lastError||new Error(label+" failed");
 };
 craftLoadPromise=(async()=>{
  try{
   const [craftResult,itemResult,hideoutResult]=await Promise.allSettled([
    retry(()=>apiData(requestedMode+"/crafts"),"Craft recipe feed"),
    ensureItemsData(),
    live.hideoutLoaded?Promise.resolve(true):loadHideoutData()
   ]);
   if(requestedMode!==live.mode)return;
   if(craftResult.status!=="fulfilled")throw craftResult.reason||new Error("Craft recipe feed unavailable");
   const payload=craftResult.value.data?.crafts??craftResult.value.data?.data?.crafts??craftResult.value.data;
   live.crafts=listValues(payload).filter(entry=>entry&&typeof entry==="object");
   live.craftsLoaded=true;
   const stationNames=Object.fromEntries((live.hideout||[]).map(station=>[station.id,station.name]));
   const choices=[...new Set(live.crafts.map(craft=>typeof craft.station==="object"?craft.station.id:craft.station).filter(Boolean))].sort((x,y)=>(stationNames[x]||x).localeCompare(stationNames[y]||y));
   const select=$("craftStation"),old=select.value;
   select.innerHTML='<option value="">All stations</option>'+choices.map(id=>'<option value="'+esc(id)+'">'+esc(stationNames[id]||id)+'</option>').join("");
   if(choices.includes(old))select.value=old;
   renderCraftLinks();
   const warnings=[];
   if(itemResult.status!=="fulfilled")warnings.push("item names may be incomplete");
   if(hideoutResult.status!=="fulfilled"||!live.hideoutLoaded)warnings.push("some station names may be unavailable");
   $("craftCount").textContent=live.crafts.length+" craft recipes"+(warnings.length?" · "+warnings.join(" · "):"");
   if(warnings.length)$("craftRows").insertAdjacentHTML("afterbegin",'<div class="data-note">Recipes loaded with partial reference data: '+esc(warnings.join("; "))+'. The missing feed will retry when refreshed.</div>');
  }catch(error){
   console.error("Craft recipe loading failed:",error);
   if(requestedMode===live.mode){live.craftsLoaded=false;$("craftCount").textContent="Craft data unavailable";$("craftRows").innerHTML='<div class="data-empty">Could not load craft recipes after automatic retries: '+esc(error.message||"Network request failed")+'. Press REFRESH CRAFT RECIPES to try again.</div>'}
  }finally{button.disabled=false;button.textContent="REFRESH CRAFT RECIPES";craftLoadPromise=null}
 })();
 return craftLoadPromise;
}
function renderHideoutLinks(){
 if(!live.hideoutLoaded){$("hideoutCount").textContent="Load hideout data to begin";$("hideoutRows").innerHTML='<div class="data-empty">Press LOAD HIDEOUT DATA to retrieve station upgrade requirements.</div>';return}
 const stationFilter=$("hideoutStation").value,levelFilter=$("hideoutLevel").value,q=$("hideoutSearch").value.toLowerCase(),stations=live.hideout||[];
 const stationById=Object.fromEntries(stations.map(s=>[s.id,s])),traders=live.traders||{},rows=[];
 for(const station of stations){
  if(stationFilter&&station.normalizedName!==stationFilter)continue;
  for(const level of station.levels||[]){
   if(levelFilter&&String(level.level)!==levelFilter)continue;
   const items=(level.itemRequirements||[]).map(req=>({name:hideoutItemName(req),ref:req.item,count:req.count??req.quantity??1,raw:req}));
   const stationReqs=(level.stationLevelRequirements||[]).map(req=>{const id=typeof req.station==="object"?req.station.id:req.station,needed=req.level??req.value??1;return (stationById[id]?.name||req.station?.name||id||"Station")+" L"+needed});
   const traderReqs=(level.traderRequirements||[]).map(req=>{const id=typeof req.trader==="object"?req.trader.id:req.trader,needed=req.level??req.value??1;return (traders[id]?.name||req.trader?.name||id||"Trader")+" L"+needed});
   const skills=(level.skillRequirements||[]).map(req=>(req.skill?.name||req.skill||"Skill")+" L"+(req.level??req.value??1));
   const itemText=items.map(x=>x.name+" x"+x.count).join(" ");
   const requirementText=[...stationReqs,...traderReqs,...skills].join(" ");
   const allText=[station.name,level.level,itemText,requirementText].join(" ").toLowerCase();
   if(q&&!allText.includes(q))continue;
   rows.push({station,level,items,stationReqs,traderReqs,skills,itemText,requirementText});
  }
 }
 rows.sort((a,b)=>a.station.name.localeCompare(b.station.name)||Number(a.level.level)-Number(b.level.level));
 $("hideoutCount").textContent=rows.length+" station upgrade levels";
 $("hideoutRows").innerHTML=rows.length?rows.map(row=>{
  const requirements=[...row.stationReqs,...row.traderReqs,...row.skills];
  const itemRequirements=row.items.map(item=>itemChipHtml(item.ref,item.name,item.count)).join("");
  return '<div class="data-row hideout-image-row"><div><strong>'+esc(row.station.name)+' · Level '+esc(row.level.level)+'</strong><div class="tarkov-item-chip-list">'+(itemRequirements||"No item requirements listed")+'</div></div><div class="muted">'+esc(requirements.join(" · ")||"No additional requirements listed")+'</div><div class="right">'+(row.station.imageLink?'<img loading="lazy" alt="" src="'+esc(row.station.imageLink)+'" style="width:34px;height:34px;object-fit:contain">':"")+'</div></div>';
 }).join(""):'<div class="data-empty">No hideout levels match those filters.</div>';
}
let hideoutLoadPromise=null;
async function loadHideoutData(){
 if(hideoutLoadPromise)return hideoutLoadPromise;
 const button=$("loadHideout");button.disabled=true;button.textContent="LOADING…";
 $("hideoutRows").innerHTML='<div class="data-loading">Loading hideout upgrades and matching item names…</div>';
 $("hideoutCount").textContent="Connecting to hideout and item feeds…";
 const requestedMode=live.mode;
 const retry=async(operation,label)=>{
  let lastError;
  for(let attempt=0;attempt<3;attempt++){
   try{return await operation()}
   catch(error){lastError=error;console.warn(label+" attempt "+(attempt+1)+" failed:",error);if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))}
  }
  throw lastError||new Error(label+" failed");
 };
 hideoutLoadPromise=(async()=>{
  try{
   const [hideoutResult,itemResult]=await Promise.allSettled([
    retry(()=>apiData(requestedMode+"/hideout"),"Hideout upgrade feed"),
    ensureItemsData()
   ]);
   if(requestedMode!==live.mode)return;
   if(hideoutResult.status!=="fulfilled")throw hideoutResult.reason||new Error("Hideout feed unavailable");
   const payload=hideoutResult.value.data?.hideout??hideoutResult.value.data?.data?.hideout??hideoutResult.value.data;
   live.hideout=listValues(payload).filter(station=>station&&typeof station==="object").sort((x,y)=>(x.name||"").localeCompare(y.name||""));
   live.hideoutLoaded=true;
   const station=$("hideoutStation"),oldStation=station.value;
   station.innerHTML='<option value="">All stations</option>'+live.hideout.map(item=>'<option value="'+esc(item.normalizedName)+'">'+esc(item.name)+'</option>').join("");
   if(live.hideout.some(item=>item.normalizedName===oldStation))station.value=oldStation;
   const levels=[...new Set(live.hideout.flatMap(item=>(item.levels||[]).map(level=>String(level.level))))].sort((x,y)=>Number(x)-Number(y));
   const level=$("hideoutLevel"),oldLevel=level.value;
   level.innerHTML='<option value="">All levels</option>'+levels.map(value=>'<option value="'+esc(value)+'">Level '+esc(value)+'</option>').join("");
   if(levels.includes(oldLevel))level.value=oldLevel;
   renderHideoutLinks();
   if(itemResult.status!=="fulfilled"){
    console.warn("Hideout loaded, but item-name lookup failed after automatic retries:",itemResult.reason);
    $("hideoutRows").insertAdjacentHTML("afterbegin",'<div class="data-note">Hideout upgrades loaded. Some item names may temporarily appear as IDs because the item catalogue is unavailable.</div>');
   }
   $("hideoutCount").textContent=live.hideout.reduce((total,station)=>total+(station.levels||[]).length,0)+" station upgrade levels";
  }catch(error){
   console.error("Hideout loading failed:",error);
   if(requestedMode===live.mode){live.hideoutLoaded=false;$("hideoutCount").textContent="Hideout data unavailable";$("hideoutRows").innerHTML='<div class="data-empty">Could not load hideout data after automatic retries: '+esc(error.message||"Network request failed")+'. Press REFRESH HIDEOUT DATA to try again.</div>'}
  }finally{button.disabled=false;button.textContent="REFRESH HIDEOUT DATA";hideoutLoadPromise=null}
 })();
 return hideoutLoadPromise;
}
function itemCategoryNames(item){
 const raw=item.categories||item.categoryIds||[];
 return [...new Set(raw.map(ref=>{
  const id=typeof ref==="object"?(ref.id||ref.normalizedName):ref;
  return (typeof ref==="object"?ref.name:null)||live.itemCategories?.[id]?.name||live.itemCategories?.[id]?.normalizedName||id||"Other";
 }).filter(Boolean))];
}
function renderItemLinks(){
 if(!live.keysLoaded||!live.items){$("itemCount").textContent="Load item data to begin";$("itemRows").innerHTML='<div class="data-empty">Press LOAD ITEM DATABASE to retrieve current items.</div>';return}
 const items=Object.values(live.items),q=$("itemSearch").value.toLowerCase(),category=$("itemCategory").value,sort=$("itemSort").value;
 const categories=[...new Set(items.flatMap(itemCategoryNames))].sort((a,b)=>a.localeCompare(b));
 const select=$("itemCategory"),previous=select.value;
 if(select.dataset.options!==categories.join("|")){select.innerHTML='<option value="">All categories</option>'+categories.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");select.dataset.options=categories.join("|");if(categories.includes(previous))select.value=previous}
 let rows=items.filter(item=>{
  const cats=itemCategoryNames(item),types=item.types||[],name=item.name||item.shortName||"";
  return (!q||(name+" "+cats.join(" ")+" "+types.join(" ")).toLowerCase().includes(q))&&(!category||cats.includes(category));
 });
 rows.sort((a,b)=>{
  if(sort==="price")return Number(b.avg24hPrice||b.lastLowPrice||0)-Number(a.avg24hPrice||a.lastLowPrice||0);
  if(sort==="base")return Number(b.basePrice||0)-Number(a.basePrice||0);
  if(sort==="weight")return Number(a.properties?.weight||a.weight||0)-Number(b.properties?.weight||b.weight||0);
  return (a.name||"").localeCompare(b.name||"");
 });
 $("itemCount").textContent=rows.length.toLocaleString()+" items · "+categories.length+" categories";
 $("itemRows").innerHTML=rows.length?rows.slice(0,300).map(item=>{
  const cats=itemCategoryNames(item),types=(item.types||[]).slice(0,3).join(", "),price=item.avg24hPrice??item.lastLowPrice,base=item.basePrice,weight=item.properties?.weight??item.weight,slots=item.width&&item.height?item.width*item.height:null,img=item.iconLink||item.baseImageLink||item.image512pxLink||"";
  const imgHtml=img?'<img loading="lazy" alt="" src="'+esc(img)+'" style="width:34px;height:34px;object-fit:contain;vertical-align:middle;margin-right:8px">':"";
  const stats=[weight!=null?Number(weight).toFixed(2)+" kg":"",slots!=null?slots+" slots":"",types].filter(Boolean).join(" · ");
  return '<div class="data-row"><div>'+imgHtml+'<strong>'+esc(item.name||item.shortName||"Unknown item")+'</strong><div class="data-detail">'+esc(cats.slice(0,2).join(" · ")||"Uncategorised")+' · '+esc(stats)+'</div></div><div class="muted">Flea '+(price!=null?Number(price).toLocaleString("en-GB")+" ₽":"—")+'<div class="data-detail">Base '+(base!=null?Number(base).toLocaleString("en-GB")+" ₽":"—")+'</div></div><div class="right chance">'+(item.properties?.uses??"")+'</div></div>';
 }).join("")+(rows.length>300?'<div class="data-note">Showing first 300 matches. Narrow by name or category to find the item you need.</div>':""):'<div class="data-empty">No items match those filters.</div>';
}
async function loadItemDatabase(){
 const button=$("loadItems");button.disabled=true;button.textContent="LOADING…";
 $("itemRows").innerHTML='<div class="data-loading">Loading item catalogue…</div>';
 try{await ensureItemsData(true);renderItemLinks()}
 catch(error){console.error(error);$("itemRows").innerHTML='<div class="data-empty">Could not load items: '+esc(error.message)+'</div>'}
 finally{button.disabled=false;button.textContent="REFRESH ITEM DATABASE"}
}
async function loadAmmoDatabase(){
 const button=$("loadAmmoData");button.disabled=true;button.textContent="LOADING…";
 $("ammoRows").innerHTML='<div class="data-loading">Loading ammunition catalogue…</div>';
 try{await ensureItemsData(true);renderAmmoLinks()}
 catch(error){console.error(error);$("ammoRows").innerHTML='<div class="data-empty">Could not load ammunition: '+esc(error.message)+'</div>'}
 finally{button.disabled=false;button.textContent="REFRESH AMMUNITION DATA"}
}
function renderAmmoLinks(){
 if(!live.keysLoaded||!live.items){$("ammoCount").textContent="Load item data to begin";$("ammoRows").innerHTML='<div class="data-empty">Load the item catalogue from the Marked Keys panel to unlock ammunition search.</div>';return}
 const all=getAmmoItems(),search=$("ammoSearch").value.toLowerCase(),caliber=$("ammoCaliber").value,minPen=Number($("ammoMinPen").value)||0,minDamage=Number($("ammoMinDamage").value)||0,sort=$("ammoSort").value;
 const calibers=[...new Set(all.map(item=>ammoCaliberName(item.properties)))].sort((a,b)=>a.localeCompare(b));
 const selector=$("ammoCaliber"),previous=selector.value;
 if(selector.dataset.options!==calibers.join("|")){selector.innerHTML='<option value="">All calibres</option>'+calibers.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");selector.dataset.options=calibers.join("|");if(calibers.includes(previous))selector.value=previous}
 let rows=all.filter(item=>{
  const p=item.properties||{},name=item.name||item.shortName||"";
  return (!search||(name+" "+ammoCaliberName(p)+" "+(p.ammoType||"")).toLowerCase().includes(search))&&(!caliber||ammoCaliberName(p)===caliber)&&Number(p.penetrationPower||0)>=minPen&&Number(p.damage||0)>=minDamage;
 });
 rows.sort((a,b)=>sort==="name"?(a.name||"").localeCompare(b.name||""):sort==="damage"?Number(b.properties.damage||0)-Number(a.properties.damage||0):Number(b.properties.penetrationPower||0)-Number(a.properties.penetrationPower||0));
 $("ammoCount").textContent=rows.length+" ammunition types · "+calibers.length+" calibres";
 $("ammoRows").innerHTML=rows.length?rows.slice(0,350).map(item=>{
  const p=item.properties||{},frag=Math.round(Number(p.fragmentationChance||0)*100),proj=Number(p.projectileCount||1),damage=Number(p.damage||0)*(p.ammoType==="buckshot"&&proj>1?proj:1),tracer=p.tracer?' <span class="pilltag">TRACER</span>':"";
  const image=item.iconLink||item.baseImageLink||item.image512pxLink||"";
  const thumb=image?'<img class="ammo-thumb" loading="lazy" decoding="async" src="'+esc(image)+'" alt="'+esc(item.name||item.shortName||"Ammunition")+'" onerror="this.style.display=\'none\'">':'<span class="ammo-thumb ammo-thumb-empty" aria-hidden="true">—</span>';
  return '<div class="data-row ammo-data-row"><div class="ammo-name-cell">'+thumb+'<div class="ammo-name-text"><strong>'+esc(item.name||item.shortName||"Unknown round")+'</strong>'+tracer+'<div class="data-detail">'+esc(ammoCaliberName(p))+' · '+esc(p.ammoType||"Ammo")+(proj>1?" · "+proj+" projectiles":"")+'</div></div></div><div class="muted">Damage '+damage+' · Armour '+esc(p.armorDamage??"—")+'<div class="data-detail">Frag '+frag+'% · Pen chance '+Math.round(Number(p.penetrationChance||0)*100)+'%</div></div><div class="right"><span class="chance">'+esc(p.penetrationPower??"—")+' PEN</span></div></div>';
 }).join("")+(rows.length>350?'<div class="data-note">Showing first 350 rounds. Narrow by calibre or minimum stats for the full filtered list.</div>':""):'<div class="data-empty">No ammunition matches those filters.</div>';
}
function renderQuestLinks(){
 const q=$("questSearch").value.toLowerCase(),filter=$("questMap").value,map=live.maps.find(m=>String(m.id)===filter),status=$("questStatus")?.value||"all";
 let tasks=live.tasks.filter(t=>{
  const ms=questMaps(t);if(map&&!ms.includes(map.name))return false;
  const tr=traderName(t.trader),obj=(t.objectives||[]).map(x=>x.description||x.type||"").join(" ");
  if(!(t.name+" "+tr+" "+ms.join(" ")+" "+obj).toLowerCase().includes(q))return false;
  const done=taskIsComplete(t);return status==="all"||(status==="done"&&done)||(status==="todo"&&!done)||(status==="kappa"&&t.kappaRequired)||(status==="lightkeeper"&&t.lightkeeperRequired);
 });
 tasks.sort((a,b)=>(a.minPlayerLevel||0)-(b.minPlayerLevel||0)||a.name.localeCompare(b.name));
 const completed=live.tasks.filter(taskIsComplete).length;
 const kappaTasks=live.tasks.filter(task=>task.kappaRequired),kappaDone=kappaTasks.filter(taskIsComplete).length;
 const lightkeeperTasks=live.tasks.filter(task=>task.lightkeeperRequired),lightkeeperDone=lightkeeperTasks.filter(taskIsComplete).length;
 $("questCount").textContent=tasks.length+" shown · "+completed+"/"+live.tasks.length+" completed";
 const progressCard=(label,done,total)=>{const percent=total?Math.round(done/total*100):0;return '<div class="quest-progress-item"><div class="quest-progress-top"><span>'+esc(label)+'</span><strong>'+done+'/'+total+' · '+percent+'%</strong></div><div class="quest-progress-track"><span class="quest-progress-fill" style="width:'+percent+'%"></span></div></div>'};
 $("questProgress").innerHTML=progressCard("ALL QUESTS",completed,live.tasks.length)+progressCard("KAPPA REQUIRED",kappaDone,kappaTasks.length)+progressCard("LIGHTKEEPER REQUIRED",lightkeeperDone,lightkeeperTasks.length);
 $("questRows").innerHTML=tasks.length?tasks.slice(0,180).map(t=>{
  const ms=questMaps(t),tr=traderName(t.trader),objectives=(t.objectives||[]).map(o=>o.description).filter(Boolean),loc=taskLocations(t)[0],rawMapId=typeof t.map==="object"?t.map.id:t.map,mapRecord=live.maps.find(m=>String(m.id)===String(rawMapId)),jump=loc?jumpButton(loc.m.normalizedName,loc.p,t.name):(mapRecord?jumpButton(mapRecord.normalizedName,null,t.name):"");
  const id=questId(t),done=taskIsComplete(t);
  const checkbox='<label class="task-check"><input type="checkbox" data-task-progress="'+esc(id)+'" '+(done?"checked":"")+'><span>Done</span></label>';
  const badges=(t.kappaRequired?' <span class="pilltag">KAPPA</span>':"")+(t.lightkeeperRequired?' <span class="pilltag">LIGHTKEEPER</span>':"");
  return '<div class="data-row jump-row"><div><div class="'+(done?"task-done":"")+'"><strong>'+esc(t.name)+'</strong>'+badges+'</div><div class="data-detail">'+esc(tr||"Trader not listed")+' · '+esc(objectives.slice(0,2).join(" / ")||"Objective details unavailable")+'</div></div><div class="muted">'+esc(ms.join(", ")||"No map specified")+' · Lvl '+esc(t.minPlayerLevel??"—")+'</div><div class="right">'+checkbox+jump+'</div></div>';
 }).join("")+(tasks.length>180?'<div class="data-note">Showing first 180 matches. Narrow the search to see more.</div>':""):'<div class="data-empty">No quests match this filter.</div>';
}
function renderLootLinks(){
 const q=$("lootSearch").value.toLowerCase(),filter=$("lootMap").value,rows=[];
 for(const m of live.maps){
  if(filter&&String(m.id)!==filter)continue;
  for(const container of m.lootContainers||[]){
   const ref=container.lootContainer,id=typeof ref==="object"?ref.id:ref;
   const name=(typeof ref==="object"?ref.name:undefined)||live.lootContainers?.[id]?.name||container.name||"Loot container";
   if((m.name+" "+name+" container").toLowerCase().includes(q))rows.push({m,name,type:"CONTAINER",position:container.position,detail:"Container location"});
  }
  for(const loose of m.lootLoose||[]){
   const refs=loose.items||[];
   const names=refs.map(ref=>{const id=typeof ref==="object"?ref.id:ref;return live.items?.[id]?.name||live.items?.[id]?.shortName||""}).filter(Boolean);
   const name=names.length?names.join(", "):"Loose loot";
   if((m.name+" "+name+" loose loot").toLowerCase().includes(q))rows.push({m,name,type:"LOOSE LOOT",refs,position:loose.position,detail:refs.length?refs.length+" item reference(s)":"Item details not supplied"});
  }
 }
 rows.sort((a,b)=>a.m.name.localeCompare(b.m.name)||a.name.localeCompare(b.name));
 $("lootCount").textContent=rows.length+" individual loot locations";
 $("lootRows").innerHTML=rows.length?rows.slice(0,300).map(row=>{
  const itemImages=row.type==="LOOSE LOOT"?(row.refs||[]).map(ref=>{const item=barterItemRecord(ref);return item?itemChipHtml(item,item.name||item.shortName||"Item"):itemChipHtml(ref,barterItemName(ref))}).join(""):"";
  return '<div class="data-row jump-row"><div><strong>'+esc(row.type==="LOOSE LOOT"?"Loose loot":row.name)+'</strong>'+(itemImages?'<div class="tarkov-item-chip-list">'+itemImages+'</div>':'')+'<div class="data-detail">'+esc(row.type)+' · '+esc(row.detail)+' · '+esc(posLabel(row.position))+'</div></div><div class="muted">'+esc(row.m.name)+'</div><div class="right">'+jumpButton(row.m.normalizedName,row.position,row.name)+'</div></div>';
 }).join("")+(rows.length>300?'<div class="data-note">Showing first 300 loot locations. Use the search box or map filter to narrow the list.</div>':""):'<div class="data-empty">No loot locations match that search.</div>';
}
function install(){
 renderBosses=renderBossLinks;renderExtracts=renderExtractLinks;renderKeys=renderKeyLinks;renderQuests=renderQuestLinks;renderLoot=renderLootLinks;renderItems=renderItemLinks;renderAmmo=renderAmmoLinks;renderHideout=renderHideoutLinks;renderCrafts=renderCraftLinks;renderBarters=renderBarterLinks;select=renderMap;
 loadQuestProgress();
 $("questStatus")?.addEventListener("change",renderQuestLinks);
 for(const id of ["ammoSearch","ammoCaliber","ammoMinPen","ammoMinDamage","ammoSort"])$(id).addEventListener(id==="ammoSearch"?"input":"change",renderAmmoLinks);
 $("hideoutSearch").addEventListener("input",renderHideoutLinks);
 $("hideoutStation").addEventListener("change",renderHideoutLinks);
 $("hideoutLevel").addEventListener("change",renderHideoutLinks);
 $("loadHideout").addEventListener("click",loadHideoutData);
 
 $("itemSearch").addEventListener("input",renderItemLinks);
 $("itemCategory").addEventListener("change",renderItemLinks);
 $("itemSort").addEventListener("change",renderItemLinks);
 $("loadItems").addEventListener("click",loadItemDatabase);
 $("loadAmmoData").addEventListener("click",loadAmmoDatabase);
$("craftSearch").addEventListener("input",renderCraftLinks);
 $("craftStation").addEventListener("change",renderCraftLinks);
 $("loadCrafts").addEventListener("click",loadCraftData);
 $("barterSearch").addEventListener("input",renderBarterLinks);
 $("barterTrader").addEventListener("change",renderBarterLinks);
 $("loadBarters").addEventListener("click",loadBarterData);
 $("questRows").addEventListener("change",event=>{const input=event.target.closest("[data-task-progress]");if(!input)return;setQuestProgress(input.dataset.taskProgress,input.checked);renderQuestLinks();if(tacticalMap)renderMap(active)});
 $("plus").onclick=()=>tacticalMap&&tacticalMap.zoomIn();$("minus").onclick=()=>tacticalMap&&tacticalMap.zoomOut();$("reset").onclick=()=>{if(tacticalMap)renderMap(active)};
 document.body.addEventListener("click",e=>{const b=e.target.closest("[data-jump='1']");if(b)jumpToMap(b.dataset.map,b.hasAttribute("data-x")?{x:Number(b.dataset.x),z:Number(b.dataset.z)}:null,b.dataset.label||"Selected location")});
}
async function jumpToMap(key,p,label){
 const index=maps.findIndex(m=>mapNameToKey[m.name]===key||m.name===key||m.normalizedName===key);if(index<0){alert("Map data is not available for this entry yet.");return}
 if(document.body.dataset.page!=="maps"){
  const target=new URL("maps.html",window.location.href);target.searchParams.set("map",mapNameToKey[maps[index].name]||key);
  if(p&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.z))){target.searchParams.set("x",String(p.x));target.searchParams.set("z",String(p.z))}
  if(label)target.searchParams.set("label",label);
  window.location.href=target.href;return;
 }
 await renderMap(index);if(!tacticalMap)return;if(currentFocusMarker)currentFocusMarker.remove();
 const ll=pointFor(p);if(ll){tacticalMap.flyTo(ll,Math.min((maps[index].config.maxZoom||6)+1,8),{duration:.8});currentFocusMarker=L.circleMarker(ll,{radius:16,color:"#fff",weight:3,fillColor:"#b8e36c",fillOpacity:.24}).addTo(tacticalMap);currentFocusMarker.bindPopup("<strong>"+esc(label||"Selected location")+"</strong><div>Selected database location</div>").openPopup()}else tacticalMap.fitBounds(boundsFor(maps[index].config.bounds));
 $("maps").scrollIntoView({behavior:"smooth",block:"start"});
}
async function init(){
 install();
 if(document.body.dataset.page!=="maps"){
  window.TarkovIntel={jumpToMap:jumpToMap,refreshMap:()=>{},getActiveMap:()=>null,loadBarters:loadBarterData,loadHideout:loadHideoutData,loadCrafts:loadCraftData};
  if(live.maps?.length)renderAll();
  return;
 }
 try{
  await Promise.all([waitLeaflet(),loadConfig()]);
  const params=new URLSearchParams(window.location.search),wanted=params.get("map");
  const selectedIndex=maps.findIndex(m=>mapNameToKey[m.name]===wanted||m.name===wanted||m.normalizedName===wanted);
  await renderMap(selectedIndex<0?0:selectedIndex);
  const focus=params.get("focus");
  const mapKey=selectedIndex>=0?mapNameToKey[maps[selectedIndex].name]:"";
  const requestedLayer=params.get("layer");
  if(requestedLayer&&currentFloorOverlayLayers[requestedLayer]){
   currentFloorOverlayLayers[requestedLayer].addTo(tacticalMap);
  }
  const rawArea=params.get("area");
  if(rawArea&&tacticalMap){
   const points=rawArea.split(";").map(pair=>pair.split(",").map(Number)).filter(pair=>pair.length===2&&pair.every(Number.isFinite));
   if(points.length>=3){
    if(currentFocusMarker)currentFocusMarker.remove();
    const polygon=L.polygon(points.map(pair=>[pair[1],pair[0]]),{color:"#b8e36c",weight:3,fillColor:"#b8e36c",fillOpacity:.22,dashArray:"7 5"}).addTo(tacticalMap);
    polygon.bindPopup("<strong>"+esc(params.get("label")||"Evidence search area")+"</strong><div>Verified story objective area — search within the highlighted boundary.</div>").openPopup();
    currentFocusMarker=polygon;
    tacticalMap.fitBounds(polygon.getBounds().pad(.45),{maxZoom:8});
   }
  }else if(params.has("x")&&params.has("z")&&mapKey){
   await jumpToMap(mapKey,{x:Number(params.get("x")),z:Number(params.get("z"))},params.get("label")||"Evidence location");
  }else if(focus&&mapKey){
   const labels=recordsOf(mapConfig?.maps?.[mapKey]?.labels);
   const normalized=value=>String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
   const target=normalized(focus);
   const match=labels.find(item=>normalized(item.text)===target)||labels.find(item=>normalized(item.text).includes(target)||target.includes(normalized(item.text)));
   if(match&&Array.isArray(match.position)&&match.position.length>=2){
    await jumpToMap(mapKey,{x:Number(match.position[0]),z:Number(match.position[1])},focus);
   }
  }
  window.TarkovIntel={jumpToMap:jumpToMap,refreshMap:()=>{
   const params=new URLSearchParams(window.location.search);
   if(params.has("x")&&params.has("z")){
    const requested=params.get("map")||mapNameToKey[maps[active]?.name];
    return jumpToMap(requested,{x:Number(params.get("x")),z:Number(params.get("z"))},params.get("label")||"Selected database location");
   }
   return renderMap(active);
  },getActiveMap:()=>maps[active]?.name,loadBarters:loadBarterData};
  if(live.maps?.length){renderAll();await renderMap(active);}
  if(params.has("x")&&params.has("z"))await jumpToMap(mapNameToKey[maps[active].name],{x:Number(params.get("x")),z:Number(params.get("z"))},params.get("label")||"Selected database location");
 }catch(error){console.error(error);message("MAP VIEWER ERROR",error.message||"Could not initialise interactive maps")}
}
init();
})();
