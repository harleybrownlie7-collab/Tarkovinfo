#!/usr/bin/env node
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("story-game.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
if (!match) throw new Error("Game script not found");
const script = match[1];
const progressionChecks = [
  ["chapter 1 deploys Customs", '1:["wake","Customs - Apartment Block"]'],
  ["chapter 2 deploys Dormitories", '2:["dorms","Customs - Dormitories"]'],
  ["chapter 3 deploys Interchange", '3:["interchange","Interchange - IDEA Entrance"]'],
  ["chapter 4 deploys Reserve", '4:["reserve","Reserve - Train Station"]'],
  ["chapter 5 deploys Lighthouse", '5:["lighthouse","Lighthouse - Shore Road"]'],
  ["chapter 6 deploys Labs", '6:["labs","TerraGroup Labs - Underground"]'],
  ["campaign completion unlocks free roam", 'g.chapter=7;g.scene="hideout"'],
  ["permanent escape blocks another story deployment", 'if(g.flags.permanentlyEscaped)'],
  ["story deployment requires carried compatible ammunition", 'if(carriedAmmoCount()<=0)'],
  ["free-roam raid deployment requires compatible ammunition", 'function startRaid(chosenMap){if(g.raidActive){log("You are already deployed. Extract before starting another raid.");render();return}if(carriedAmmoCount()<=0)'],
  ["story deployment activates raid state and consumes ammunition", 'g.raidActive=true;g.scene=mission[0];g.location=mission[1]'],
  ["raid deployment preserves existing injuries and health", 'g.health=Math.max(0,Math.min(g.maxHealth,Number(g.health)||0))'],
  ["chapter handoff returns loaded ammunition before storing gear", 'function secureChapter(){if(g.raidActive)returnRaidAmmo();'],
  ["destroying Reserve evidence clears carried and stashed copies", 'g.stash=g.stash.filter(x=>x.id!=="bunker_data"&&x.id!=="research_case");'],
  ["selling a stashed research case still pays and removes the case", 'if(has("research_case")||g.flags.researchCase){removeItem("research_case");g.stash=g.stash.filter(x=>x.id!=="research_case");'],
  ["Lighthouse archive evidence flag survives automatic stash storage", 'g.flags.archiveCopied||has("bunker_data")'],
  ["Labs security accepts a copied archive secured outside carried inventory", 'has("research_archive")||g.flags.archiveCopied||g.flags.scientistSaved'],
  ["chapter 2 handoff secures carried items", 'secureChapter();g.chapter=2'],
  ["chapter 2 ending advances to chapter 3", 'g.chapter=3;g.scene="hideout";g.location="Hideout"'],
  ["all Interchange exits secure carried loot", 'secureChapter();traderRep("peacekeeper",1);g.chapter=4'],
  ["Skier Interchange exit secures carried loot", 'traderRep("skier",3);traderRep("peacekeeper",-1);secureChapter();g.chapter=4'],
  ["private Interchange exit secures carried loot", 'secureChapter();g.chapter=4;g.scene="hideout"'],
  ["official escape ending is recorded", 'escapeEnding="EXPOSED"'],
  ["smuggler escape ending is recorded", 'escapeEnding="GHOST"'],
  ["underground escape ending is recorded", 'escapeEnding="VANISHED"'],
  ["chapter 4 handoff secures carried items", 'secureChapter();traderRep("peacekeeper",1);g.chapter=4'],
  ["chapter 5 handoff secures carried items", 'secureChapter();traderRep("mechanic",1);g.chapter=5'],
  ["chapter 6 handoff secures carried items", 'secureChapter();traderRep("lightkeeper",2);g.chapter=6']
];
const factoryEncounterChecks=[
 ["Factory has a dedicated moving forklift ambush", 'title:"Factory forklift ambush",maps:["Factory"]'],
 ["Factory has a generator repair and salvage encounter", 'title:"Generator room power surge",maps:["Factory"]'],
 ["Factory includes a Tagilla boss encounter with evade option", 'title:"Tagilla\'s presence",maps:["Factory"]'],
 ["Factory encounters use map-filtered encounter selection", '(!x.e.maps||x.e.maps.includes(raidMapName()))']
];
const factoryEncounterFailures=factoryEncounterChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(factoryEncounterFailures.length){console.error("Factory encounter checks failed:",factoryEncounterFailures.join(", "));process.exit(1)}
console.log("Factory encounter checks:",factoryEncounterChecks.length,"passed");
const mapEncounterChecks=[
 ["Woods has a sniper ridge encounter", 'title:"Woods sniper ridge contact",maps:["Woods"]'],
 ["Interchange has a power station encounter", 'title:"Interchange power station breach",maps:["Interchange"]'],
 ["Shoreline has a medical rescue encounter", 'title:"Shoreline resort medical distress",maps:["Shoreline"]'],
 ["Reserve has a bunker radio encounter", 'title:"Reserve bunker radio intercept",maps:["Reserve"]'],
 ["Lighthouse has a rogue checkpoint encounter", 'title:"Lighthouse rogue checkpoint",maps:["Lighthouse"]'],
 ["Labs has a containment lockdown encounter", 'title:"Labs containment lockdown",maps:["Labs"]']
];
const mapEncounterFailures=mapEncounterChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(mapEncounterFailures.length){console.error("Map encounter checks failed:",mapEncounterFailures.join(", "));process.exit(1)}
console.log("Additional map encounter checks:",mapEncounterChecks.length,"passed");
const weaponModificationChecks = [
  ["weapon attachments persist independently per weapon", 'g.weaponModsByWeapon[key]'],
  ["legacy attachment saves migrate to the equipped weapon", 'g.weaponMods&&Object.keys(g.weaponMods).length?{...g.weaponMods}:{}'],
  ["weapon-specific attachment state is normalised", 'x.weaponModsByWeapon=x.weaponModsByWeapon&&typeof x.weaponModsByWeapon==="object"?x.weaponModsByWeapon:{}']
];
const weaponModificationFailures = weaponModificationChecks.filter(([name, snippet]) => !script.includes(snippet)).map(([name]) => name);
if (weaponModificationFailures.length) {
  console.error("Weapon modification checks failed:", weaponModificationFailures.join(", "));
  process.exit(1);
}
const carriedMenuChecks=[
 ["carried item actions are grouped in the hidden floating menu", 'class="stash-item-actions"'],
 ["carried and stash items share click-to-open menu handling", 'querySelectorAll(".stash-item,.carried-item")'],
 ["item menu uses a dismissible page overlay", 'shade.className="stash-menu-shade"']
];
const carriedMenuFailures=carriedMenuChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(carriedMenuFailures.length){console.error("Carried item menu checks failed:",carriedMenuFailures.join(", "));process.exit(1)}
console.log("Carried item menu checks:",carriedMenuChecks.length,"passed");
const consumableChecks=[
 ["AFAK is available from carried inventory actions", '["bandage","army_bandage","esmarch","splint","salewa","painkillers","crackers","drink","ifak","afak"'],
 ["hideout AI-2 uses the correct healing value", 'ai2:()=>{if(g.health>=g.maxHealth)return false;g.health=Math.min(g.maxHealth,g.health+100)'],
 ["hideout CAR kit uses the correct healing value", 'car:()=>{if(g.health>=g.maxHealth)return false;g.health=Math.min(g.maxHealth,g.health+220)'],
 ["hideout IFAK and AFAK use distinct healing values", 'g.health+300);return true},afak:()=>{if(g.health>=g.maxHealth)return false;g.health=Math.min(g.maxHealth,g.health+400)'],
 ["hideout Grizzly is capped at maximum health", 'g.health+1800);return true'],
 ["unused consumables are not destroyed at full needs", 'if(g.energy>=100)return false']
];
const consumableFailures=consumableChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(consumableFailures.length){console.error("Hideout consumable checks failed:",consumableFailures.join(", "));process.exit(1)}
console.log("Hideout consumable checks:",consumableChecks.length,"passed");
const extraMedicalChecks=[
 ["army bandage and Esmarch treat bleeding in hideout", 'army_bandage:()=>{if(!g.injuries?.bleeding)return false;g.injuries.bleeding=false;return true},esmarch:()=>{if(!g.injuries?.bleeding)return false;g.injuries.bleeding=false;return true}'],
 ["splint and CMS treat fractures in hideout", 'splint:()=>{if(!g.injuries?.fracture)return false;g.injuries.fracture=false;return true},cms:()=>{if(!g.injuries?.fracture)return false;g.injuries.fracture=false;return true}'],
 ["Vaseline and Goldstar provide pain relief", 'vaseline:()=>{if(g.energy>=100&&!g.injuries?.pain)return false;'],
 ["all supported consumables are exposed as usable", '["bandage","army_bandage","esmarch","splint","salewa"']
];
const extraMedicalFailures=extraMedicalChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(extraMedicalFailures.length){console.error("Additional medical checks failed:",extraMedicalFailures.join(", "));process.exit(1)}
console.log("Additional medical checks:",extraMedicalChecks.length,"passed");
const traderRewardChecks=[
 ["trader rewards check available stash space before claiming", 'if(stashUsed+stashFootprint(rewardItem)>stashCapacity)'],
 ["a full stash does not mark a trader contract completed", 'if(stashUsed+stashFootprint(rewardItem)>stashCapacity){log('],
 ["trader reward item is built before claim is recorded", 'const rewardItem={id:itemId,name:itemName,qty:qty']
];
const traderRewardFailures=traderRewardChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderRewardFailures.length){console.error("Trader reward checks failed:",traderRewardFailures.join(", "));process.exit(1)}
console.log("Trader reward checks:",traderRewardChecks.length,"passed");
const traderPurchaseChecks=[
 ["trader purchase calculates delivered item before charging", 'let purchasedItem=null;if(type!=="secure_container")'],
 ["trader purchase checks stash capacity before charging", 'if(stashUsed+stashFootprint(purchasedItem)>stashCapacity)'],
 ["failed trader purchase does not deduct money", 'no money was taken.'],
 ["successful trader purchase charges only after capacity check", 'g.cash-=price;if(type==="secure_container")']
];
const traderPurchaseFailures=traderPurchaseChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderPurchaseFailures.length){console.error("Trader purchase checks failed:",traderPurchaseFailures.join(", "));process.exit(1)}
console.log("Trader purchase checks:",traderPurchaseChecks.length,"passed");
const traderRaidLockChecks=[
 ["trader rewards cannot be claimed during a raid", 'if(g.raidActive){log("Return to the hideout before claiming trader contracts."'],
 ["trader purchases cannot be made during a raid", 'Trader purchases are only available at the hideout.']
];
const traderRaidLockFailures=traderRaidLockChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderRaidLockFailures.length){console.error("Trader raid-lock checks failed:",traderRaidLockFailures.join(", "));process.exit(1)}
console.log("Trader raid-lock checks:",traderRaidLockChecks.length,"passed");
const craftingCapacityChecks=[
 ["crafting is blocked during active raids", 'if(g.raidActive){log("Crafting is only available at the hideout."'],
 ["craft output stash capacity is checked before materials are consumed", 'if(outputFootprint>stashRoom){log("Not enough stash space to craft "'],
 ["failed craft preserves materials and roubles", 'No materials or roubles were used.'],
 ["craft materials are revalidated before consumption", 'if(!r.needs.every(([id,n])=>[...g.inventory,...g.stash]'],
 ["successful craft deducts cost only after capacity and material checks", 'g.cash-=r.cost;g.stash.push({...r.gives})']
];
const craftingCapacityFailures=craftingCapacityChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(craftingCapacityFailures.length){console.error("Crafting capacity checks failed:",craftingCapacityFailures.join(", "));process.exit(1)}
console.log("Crafting capacity checks:",craftingCapacityChecks.length,"passed");
const deploymentQuestRows=[...html.matchAll(/^\["([^"]+)","([^"]+)","([^"]+)","([^"]*)",\s*"([^"]+)",(\d+)/gm)].map(x=>({id:x[1],name:x[3],description:x[4],goal:x[5]}));
const completedDeploymentQuests=deploymentQuestRows.filter(q=>/complete|survive|report back/i.test(q.description)&&q.description.toLowerCase().includes("deployment")||q.description.toLowerCase().includes("extraction"));
const invalidDeploymentQuestGoals=completedDeploymentQuests.filter(q=>q.description.toLowerCase().includes("deployment")&&q.goal!=="extractions");
if(invalidDeploymentQuestGoals.length){console.error("Deployment quests must require successful extractions:",invalidDeploymentQuestGoals);process.exit(1)}
const debutQuest=deploymentQuestRows.find(q=>q.id==="p_welcome");
if(!debutQuest||debutQuest.goal!=="extractions")throw new Error("Debut Contract must require returning from a deployment");
console.log("Deployment quest progress checks:",completedDeploymentQuests.length,"objectives require successful extraction");
const traderSecondaryChecks=[
["trader contracts validate extra conditions separately from headline progress", "function questSecondaryRequirementsMet(id)"],
["Prapor checkpoint contract requires the checkpoint report", "p_roadblock:()=>questHasItemMatch(/checkpoint_report/i,1)"],
["medical contracts require actual medical supplies", "t_fieldhospital:()=>questHasItemMatch(/salewa|ifak|afak|grizzly|bandage|splint|cms|surv12|med|surgical|ai2|car|army_bandage|esmarch/i,5)"],
["technical contract requires technical loot", "mechanic_optics:()=>questHasItemMatch(/wire|screw|bolt|capacitor|circuit|graphics|gpu|motor|hose|fuel|weapon_parts|scope|optic|sensor|relay|power/i,4)"],
["multi-part Triage contract requires two extractions and medical loot", "t_triage:()=>Number(g.stats?.extractions||0)>=2&&questHasItemMatch("],
["Chapter 2 is required for the relevant trader contracts", "light_signal:()=>Number(g.chapter||1)>=2"],
["contract claim requires all secondary requirements", "questProgress(q)>=Number(q[5]||0)&&questSecondaryRequirementsMet(q[0])"]
];
const traderSecondaryFailures=traderSecondaryChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderSecondaryFailures.length){console.error("Trader secondary requirement checks failed:",traderSecondaryFailures.join(", "));process.exit(1)}
console.log("Trader secondary requirement checks:",traderSecondaryChecks.length,"passed");
const traderQuestUiChecks=[
["trader contract list only offers rewards when all requirements are met", "ready=open&&!done&&prereq&&questDone(q)"],
["secondary objective status is visible to the player", "ADDITIONAL CONDITIONS REQUIRED"],
["trader detail page uses the same full readiness check", "ready=open&&!done&&questPrerequisitesMet(id)&&questDone(q)"],
["trader detail page explains prerequisite locks", "LOCKED · PREVIOUS CONTRACT"]
];
const traderQuestUiFailures=traderQuestUiChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderQuestUiFailures.length){console.error("Trader quest UI checks failed:",traderQuestUiFailures.join(", "));process.exit(1)}
console.log("Trader quest UI checks:",traderQuestUiChecks.length,"passed");
const traderBaselineChecks=[
["trader prerequisite graph is shared by unlock and baseline logic", "const TRADER_QUEST_PREREQUISITES="],
["dependent quest baselines are captured when prerequisite is completed", "captureDependentQuestBaselines(id)"],
["chained objectives subtract the progress recorded at unlock", "rawCurrent-baseline"],
["chapter objectives remain absolute chapter gates", "goal===\"chapter\"?0:Number(g.traderQuestBaselines"],
["all dependent quest baselines are saved by quest and objective", "g.traderQuestBaselines[questId][goal]=Number(g.stats?.[goal]||0)"]
];
const traderBaselineFailures=traderBaselineChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(traderBaselineFailures.length){console.error("Trader baseline checks failed:",traderBaselineFailures.join(", "));process.exit(1)}
console.log("Trader prerequisite baseline checks:",traderBaselineChecks.length,"passed");
const stashOverflowChecks=[
["overflow recovery is persisted in normalised saves", "x.stashOverflow=Array.isArray(x.stashOverflow)?x.stashOverflow:[]"],
["stash capacity is calculated consistently", "function stashCapacity(){return 72+[0,20,45,75][g.stashLevel||0]}"],
["recovered items are protected when normal stash is full", "else g.stashOverflow.push(copy)"],
["successful extraction routes loot through capacity-safe storage", "secureItemsToStash(g.inventory,\"Extraction recovery\")"],
["chapter recovery routes gear through capacity-safe storage", "secureItemsToStash(g.inventory,\"Chapter recovery\")"],
["overflow items can only be recovered when grid space exists", "stashUsed()+stashFootprint(it)>stashCapacity()"],
["stash page displays protected overflow recovery", "PROTECTED RECOVERY · "],
["manual storage cannot silently overfill the normal stash", "secureItemsToStash([it],\"Manual storage\")"]
];
const stashOverflowFailures=stashOverflowChecks.filter(([name,snippet])=>!script.includes(snippet)).map(([name])=>name);
if(stashOverflowFailures.length){console.error("Stash overflow checks failed:",stashOverflowFailures.join(", "));process.exit(1)}
console.log("Stash overflow checks:",stashOverflowChecks.length,"passed");







console.log("Weapon modification checks:", weaponModificationChecks.length, "passed");
const dropZoneMarkup = script.indexOf('id="inventory-dropzone"');
const characterInventoryMarkup = script.indexOf("CHARACTER INVENTORY · LEVEL");
const stashMarkup = script.indexOf("PERSONAL STASH ·");
if (dropZoneMarkup < 0 || stashMarkup < 0 || characterInventoryMarkup < 0 || dropZoneMarkup < stashMarkup || dropZoneMarkup > characterInventoryMarkup) { console.error("Inventory transfer drop zone must appear on the stash page, not character inventory."); process.exit(1); }
console.log("Inventory transfer placement check: passed");
const weaponSwitchChecks = [
  ["switching weapons keeps attachments stored on their original weapon", "g.weapon=it.name;g.magSize=weaponMagazineCapacity(it.name,it.capacity)"],
  ["storing an equipped weapon does not duplicate its attached modifications", 'g.weapon="None";g.mag=0;g.magSize=0']
];
const weaponSwitchFailures = weaponSwitchChecks.filter(([name, snippet]) => !script.includes(snippet)).map(([name]) => name);
if (weaponSwitchFailures.length) { console.error("Weapon switch checks failed:", weaponSwitchFailures.join(", ")); process.exit(1); }
console.log("Weapon switch checks:", weaponSwitchChecks.length, "passed");
const secureContainerChecks = [
  ["secure container contents are part of new saves", "stashContainerItems:{}"],
  ["existing saves initialise secure container contents", 'x.stashContainerItems=x.stashContainerItems&&typeof x.stashContainerItems===\"object\"?x.stashContainerItems:{}'],
  ["ammo case accepts ammunition only", 'ammo_case:{name:"Ammo Case",capacity:196,accepts:it=>itemActionType(it)==="ammo"}'],
  ["medical case accepts medical supplies", 'med_case:{name:"Medical Case",capacity:49'],
  ["documents case accepts quest evidence and keys", 'docs_case:{name:"Documents Case",capacity:64'],
  ["stash items can be transferred into cases", 'data-store-case'],
  ["case items can be withdrawn to stash", 'data-withdraw-case'],
  ["case contents render in stash", "stashContainerItems[selectedContainer]||[]"],
  ["container transfers are blocked during raids", 'if(g.raidActive){log("Secure containers can only be managed at the hideout."']
];
const secureContainerFailures = secureContainerChecks.filter(([name, snippet]) => !script.includes(snippet)).map(([name]) => name);
if (secureContainerFailures.length) {
  console.error("Secure container checks failed:", secureContainerFailures.join(", "));
  process.exit(1);
}
console.log("Secure container checks:", secureContainerChecks.length, "passed");
const progressionFailures = progressionChecks.filter(([name, snippet]) => !script.includes(snippet)).map(([name]) => name);
if (progressionFailures.length) {
  console.error("Campaign progression checks failed:", progressionFailures.join(", "));
  process.exit(1);
}
console.log("Campaign progression checks:", progressionChecks.length, "passed");
const marker = "const scenes={", at = script.indexOf(marker);
if (at < 0) throw new Error("Story scene registry not found");
const open = script.indexOf("{", at);
let depth = 0, quote = null, escaped = false, close = -1;
for (let i = open; i < script.length; i++) {
  const ch = script[i];
  if (quote) {
    if (escaped) escaped = false;
    else if (ch === "\\") escaped = true;
    else if (ch === quote) quote = null;
    continue;
  }
  if (ch === '"' || ch === "'" || ch.charCodeAt(0) === 96) { quote = ch; continue; }
  if (ch === "{") depth++;
  else if (ch === "}" && --depth === 0) { close = i; break; }
}
if (close < 0) throw new Error("Could not isolate scene registry");
const scenes = vm.runInNewContext("(" + script.slice(open, close + 1) + ")", {g:{flags:{}}});
const keys = new Set(Object.keys(scenes));
let checked = 0, failed = [];
function makeState(scene) {
  return {scene,chapter:1,location:"Hideout",cash:500000,health:440,maxHealth:440,energy:100,water:100,armourDurability:100,armour:"PACA",inventory:[],stash:[],quests:[],flags:{},stats:{raids:0,scavKills:0,pmcKills:0,extractions:0,itemsFound:0},reputation:{},log:[],raidActive:false,dead:false,mag:30,ammoReserve:300,weapon:"M4A1",magSize:30,selectedMap:"Customs"};
}
function runChoice(sceneKey, choice) {
  const state = makeState(sceneKey);
  const sandbox = {
    g:state, view:"story", Math:Object.assign(Object.create(Math),{random:()=>0.1}),
    initial:()=>makeState("hideout"),
    startStoryMission:()=>{state.scene="wake";},
    log:(...a)=>state.log.push(a),
    addItem:item=>{state.inventory.push({...item});return true;},
    addStoryItem:item=>{state.inventory.push({...item});return true;},
    removeItem:id=>{const i=state.inventory.findIndex(x=>x.id===id);if(i>=0)state.inventory.splice(i,1);return i>=0;},
    has:id=>state.inventory.some(x=>x.id===id),
    traderRep:(id,n)=>{state.reputation[id]=(state.reputation[id]||0)+n;},
    damage:n=>{state.health=Math.max(0,state.health-n);if(!state.health){state.dead=true;state.scene="dead";}},
    fight:()=>true, weaponAmmoId:()=> "ammo9", ammoInfo:id=>({name:"9×18mm ammunition",price:20,calibre:"9×18mm"}), extract:()=>{state.raidActive=false;state.scene="hideout";},
    secureChapter:()=>{state.stash.push(...state.inventory);state.inventory=[];state.raidActive=false;state.location="Hideout";},
    turnInQuestItem:()=>true, awardXP:()=>{}, recordRaidVisit:()=>{}, recordRaidLoot:()=>{},
    raidMissionProgress:()=>0, fmt:x=>String(x), save:()=>{}, render:()=>{},
    alert:()=>{}, confirm:()=>true
  };
  vm.runInNewContext("(" + choice[2].toString() + ")()", sandbox, {timeout:1000});
  if (!keys.has(state.scene)) throw new Error("transitioned to unknown scene: " + state.scene);
}
for (const [key, scene] of Object.entries(scenes)) {
  if (!scene || !Array.isArray(scene.choices)) continue;
  if (!scene.choices.length) failed.push(key + ": no choices");
  for (const choice of scene.choices) {
    try { runChoice(key, choice); checked++; }
    catch (error) { failed.push(key + " / " + (choice[0] || "unnamed") + ": " + error.message); }
  }
}
const graph = new Map();
for (const [key, scene] of Object.entries(scenes)) {
  const edges = new Set();
  for (const choice of (scene && scene.choices) || []) {
    if (typeof choice[2] === "function") {
      for (const match of choice[2].toString().matchAll(/g\.scene\s*=\s*["']([a-z0-9]+)["']/g)) edges.add(match[1]);
    }
  }
  graph.set(key, edges);
}
const reachable = new Set(["hideout","wake","dorms","interchange","reserve","lighthouse","labs","factory","woods","shoreline","debrief","dead"]);
const queue = [...reachable];
while (queue.length) {
  for (const next of graph.get(queue.shift()) || []) {
    if (keys.has(next) && !reachable.has(next)) { reachable.add(next); queue.push(next); }
  }
}
const unreachable = [...keys].filter(key => !reachable.has(key));
console.log("Reachable scenes:",reachable.size,"| disconnected scenes:",unreachable.length);
if (unreachable.length) failed.push("unreachable story scenes: " + unreachable.join(", "));
console.log("Story scenes:",keys.size,"| choices executed:",checked);
function extractFunction(name) {
  const start = script.indexOf("function " + name + "(");
  if (start < 0) throw new Error("Missing function: " + name);
  const openBrace = script.indexOf("{", start);
  let depth = 0, quote = null, escaped = false;
  for (let i = openBrace; i < script.length; i++) {
    const ch = script[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch.charCodeAt(0) === 96) { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return script.slice(start, i + 1);
  }
  throw new Error("Could not isolate function: " + name);
}
const missionHistoryState = {flags:{missionHistory:[]}};
const recordMission = vm.runInNewContext("(" + extractFunction("recordCampaignMission") + ")", {g:missionHistoryState});
recordMission(1);recordMission(1);recordMission(2);recordMission(6,"ESCAPED");
if(missionHistoryState.flags.missionHistory.length!==3||missionHistoryState.flags.missionHistory[0].name!=="No Way Out"||missionHistoryState.flags.missionHistory[1].name!=="Dormitory Ghosts"||missionHistoryState.flags.missionHistory[2].status!=="ESCAPED")failed.push("mission history records chapter names, escape status and prevents duplicate chapter entries");
if(missionHistoryState.flags.missionHistory.some(x=>x.chapter===7))failed.push("free-roam chapter is not recorded as a campaign mission");
const fightState={raidActive:true,raidNode:2,raidCombatants:{},raidCover:false,raidWeather:["CLEAR"],raidEvent:null,mag:5,ammoReserve:0,magSize:30,stats:{},weapon:"Makarov PM",injuries:{},health:440};
let retaliation=0,xpAwarded=0,itemsAwarded=0;
const randomValues=[0,0.5,0,0.5];let randomIndex=0;
const fightSandbox={g:fightState,log:()=>{},damage:()=>{retaliation++},loadNextAmmoStack:()=>false,setWeaponCondition:()=>{},weaponCondition:()=>100,WEAPON_STATS:{"Makarov PM":{damage:26,accuracy:.68}},modBonus:()=>({damage:0,accuracy:0}),ammoInfo:()=>({damage:50,penetration:0,name:"9x18mm PM PST gzh"}),weaponAmmoId:()=>"ammo9",awardXP:()=>{xpAwarded++},BOSS_REWARDS:{},addItem:()=>{itemsAwarded++},Math:Object.assign(Object.create(Math),{random:()=>randomValues[randomIndex++]??0.99})};
const fight=vm.runInNewContext("(" + extractFunction("fight") + ")",fightSandbox);
const firstHit=fight("Scav",40);
const remaining=fightState.raidCombatants["2:scav"]?.health;
const secondHit=fight("Scav",40);
if(firstHit!==false||remaining<=0||remaining>=90||retaliation!==1||secondHit!==true||fightState.raidCombatants["2:scav"]||xpAwarded!==1||itemsAwarded!==0||fightState.stats.scavKills!==1)failed.push("raid enemies retain damage between shots and only award kill rewards when persistent health reaches zero");
const stashSizeFn = extractFunction("stashSize");
const sizeSandbox = {itemDisplayName:item=>item.name||"",itemImageKey:value=>String(value||"").toLowerCase().replace(/[^a-z0-9]/g,""),TARKOV_ITEM_DIMENSIONS:{}};
const stashSize = vm.runInNewContext("(" + stashSizeFn + ")", sizeSandbox);
for (const [item, expected] of [
  [{id:"ifak",name:"IFAK",type:"medical"},{w:1,h:1}],
  [{id:"salewa",name:"Salewa First Aid Kit",type:"medical"},{w:1,h:2}],
  [{id:"afak",name:"AFAK",type:"medical"},{w:1,h:2}],
  [{id:"grizzly",name:"Grizzly First Aid Kit",type:"medical"},{w:2,h:2}],
  [{id:"bandage",name:"Army Bandage",type:"medical"},{w:1,h:1}]
]) {
  const actual = stashSize(item);
  if (actual.w !== expected.w || actual.h !== expected.h) failed.push(item.name + ": expected stash size " + expected.w + "x" + expected.h + ", got " + actual.w + "x" + actual.h);
}
const missionFn = extractFunction("startStoryMission");
const secureFn = extractFunction("secureChapter");
const missionState = makeState("hideout");
missionState.chapter = 3;
let consumedAmmo = false;
const missionSandbox = {
  g: missionState, view: "home",
  carriedAmmoCount: () => 30, ammoInfo: () => ({calibre:"5.56×45mm"}), weaponAmmoId: () => "ammo556",
  consumeCarriedAmmo: () => { consumedAmmo = true; missionState.mag = 30; missionState.ammoReserve = 0; missionState.inventory = []; },
  log: (...args) => missionState.log.push(args), save: () => {}, render: () => {}
};
vm.runInNewContext("(" + missionFn + ")()", missionSandbox, {timeout:1000});
if (!missionState.raidActive || missionState.scene !== "interchange" || missionState.selectedMap !== "Interchange" || missionState.stats.raids !== 1 || !consumedAmmo) failed.push("story deployment starts a live, supplied raid");
const emptyAmmoState = makeState("hideout");
let emptyAmmoView = "home";
const emptyAmmoSandbox = {...missionSandbox, g:emptyAmmoState, view:emptyAmmoView, carriedAmmoCount:()=>0, consumeCarriedAmmo:()=>{throw new Error("must not consume ammo")}, render:()=>{emptyAmmoView="inventory"}};
vm.runInNewContext("(" + missionFn + ")()", emptyAmmoSandbox, {timeout:1000});
if (emptyAmmoState.raidActive || emptyAmmoView !== "inventory") failed.push("story deployment blocks when no compatible ammo is carried");
const handoffState = makeState("reserveend");
handoffState.raidActive = true;
handoffState.inventory = [{id:"research_case",name:"Sealed Research Case",qty:1}];
const handoffSandbox = {g:handoffState,returnRaidAmmo:()=>handoffState.inventory.push({id:"ammo556",name:"5.56 ammunition",qty:12}),stashFootprint:()=>1,stashCapacity:()=>72,stashUsed:()=>handoffState.stash.length,secureItemsToStash:items=>{for(const item of items){if(handoffState.stash.length<72)handoffState.stash.push({...item});else handoffState.stashOverflow.push({...item})}},log:()=>{},save:()=>{}};handoffState.stashOverflow=[];
vm.runInNewContext("(" + secureFn + ")()", handoffSandbox, {timeout:1000});
if (handoffState.raidActive || !handoffState.stash.some(x=>x.id==="ammo556") || !handoffState.stash.some(x=>x.id==="research_case")) failed.push("chapter handoff secures remaining ammunition and carried evidence");
const overflowState={stash:Array.from({length:72},(_,i)=>({id:"existing_"+i,name:"Existing item",qty:1})),stashOverflow:[],stashLevel:0};const overflowSandbox={g:overflowState,stashFootprint:()=>1,stashCapacity:()=>72,stashUsed:()=>overflowState.stash.length,log:()=>{}};const secureItemsFn=vm.runInNewContext("("+extractFunction("secureItemsToStash")+")",overflowSandbox);secureItemsFn([{id:"recovered",name:"Recovered loot",qty:1}],"Test recovery");if(overflowState.stash.length!==72||overflowState.stashOverflow.length!==1||overflowState.stashOverflow[0].id!=="recovered")failed.push("full stash routes recovered items into protected overflow without exceeding grid capacity");

if (!extractFunction("resolveFieldAction").includes("if(addItem({...item,qty:1}))")) failed.push("contact loot is only awarded when carry capacity allows it");
const addItemState = {inventory:[],stats:{itemsFound:0},raidMission:{type:"loot",loot:0}};
const addItemSandbox = {g:addItemState,carryUsed:()=>0,stashFootprint:()=>1,carryCapacity:()=>5,log:()=>{},recordRaidLoot:()=>{addItemState.raidMission.loot++}};
const addItemFn = vm.runInNewContext("(" + extractFunction("addItem") + ")", addItemSandbox);
if (!addItemFn({id:"test_loot",name:"Test Loot",qty:1}) || addItemState.raidMission.loot!==1 || addItemState.stats.itemsFound!==1) failed.push("successful loot recovery increments deployment objective exactly once");
if (!addItemFn({id:"test_loot",name:"Test Loot",qty:1}) || addItemState.raidMission.loot!==2 || addItemState.inventory[0].qty!==2) failed.push("stacked loot increments objective once per recovered item stack");
const fullCarryState = {inventory:[],stats:{itemsFound:0},raidMission:{type:"loot",loot:0}};
const fullCarrySandbox = {g:fullCarryState,carryUsed:()=>5,stashFootprint:()=>1,carryCapacity:()=>5,log:()=>{},recordRaidLoot:()=>{fullCarryState.raidMission.loot++}};
const addWhenFull = vm.runInNewContext("(" + extractFunction("addItem") + ")", fullCarrySandbox);
if (addWhenFull({id:"blocked",name:"Blocked Item",qty:1}) || fullCarryState.raidMission.loot!==0 || fullCarryState.stats.itemsFound!==0) failed.push("failed loot recovery does not progress objectives or item statistics");
const ammoState = {inventory:[{id:"ammo556",name:"5.56 ammunition",qty:45},{id:"ammo762",name:"7.62 ammunition",qty:30}],weapon:"M4A1",magSize:30,mag:0,ammoReserve:0,loadedAmmoId:null,raidActive:true,log:[]};
const ammoCatalog = {ammo556:{name:"5.56 ammunition",penetration:40,price:100,calibre:"5.56"},ammo762:{name:"7.62 ammunition",penetration:50,price:120,calibre:"7.62"}};
const ammoSandbox = {g:ammoState,ammoInfo:id=>ammoCatalog[id]||null,compatibleAmmo:(id)=>id==="ammo556",weaponAmmoId:()=> "ammo556",log:msg=>ammoState.log.push(msg)};
vm.runInNewContext("(" + extractFunction("consumeCarriedAmmo") + ")()", ammoSandbox, {timeout:1000});
if (ammoState.mag!==30 || ammoState.ammoReserve!==15 || ammoState.inventory.length!==1 || ammoState.inventory[0].id!=="ammo762") failed.push("raid deployment loads compatible ammunition and leaves other calibres untouched");
ammoState.mag=17;ammoState.ammoReserve=10;
vm.runInNewContext("(" + extractFunction("returnRaidAmmo") + ")()", ammoSandbox, {timeout:1000});
const returnedAmmo=ammoState.inventory.find(x=>x.id==="ammo556");
if (!returnedAmmo || returnedAmmo.qty!==27 || ammoState.mag!==0 || ammoState.ammoReserve!==0) failed.push("extraction returns only surviving magazine and reserve rounds to inventory");
const medState = {raidActive:true,injuries:{bleeding:true,fracture:true,pain:false},health:200,maxHealth:400,raidSeconds:40,painkillerUntil:0,inventory:[{id:"bandage",qty:1},{id:"splint",qty:1},{id:"painkillers",qty:1},{id:"salewa",qty:1}],log:[]};
const medSandbox = {g:medState,removeItem:(id,n=1)=>{const item=medState.inventory.find(x=>x.id===id);if(!item||item.qty<n)return false;item.qty-=n;if(!item.qty)medState.inventory=medState.inventory.filter(x=>x!==item);return true},log:(msg)=>medState.log.push(msg),save:()=>{},render:()=>{}};
const useMed = vm.runInNewContext("(" + extractFunction("useMedicalItem") + ")", medSandbox);
useMed("bandage");if(medState.injuries.bleeding||medState.inventory.some(x=>x.id==="bandage"))failed.push("bandage stops bleeding and consumes one bandage");
useMed("painkillers");if(!medState.injuries.pain||medState.painkillerUntil!==340)failed.push("painkillers suppress pain for five raid minutes");
useMed("splint");if(medState.injuries.fracture||medState.inventory.some(x=>x.id==="splint"))failed.push("splint treats fracture and consumes one splint");
useMed("salewa");if(medState.health!==400||medState.inventory.some(x=>x.id==="salewa"))failed.push("Salewa restores health up to the maximum and consumes one kit");
for(const [id,amount] of [["ai2",100],["car",220],["ifak",300],["afak",400],["salewa",400],["grizzly",1800]]){
 medState.health=100;medState.maxHealth=500;medState.inventory=[{id,qty:1}];medState.injuries={bleeding:false,fracture:false,pain:false};
 useMed(id);
 const expected=100+Math.min(amount,400);
 if(medState.health!==expected||medState.inventory.some(x=>x.id===id))failed.push(id+" heals the correct amount and consumes one kit");
}
medState.health=450;medState.maxHealth=500;medState.inventory=[{id:"grizzly",qty:1}];
useMed("grizzly");if(medState.health!==500||medState.inventory.length)failed.push("medical healing never exceeds maximum health");
medState.health=100;medState.maxHealth=500;medState.injuries={bleeding:true,fracture:false,pain:false};medState.inventory=[{id:"ifak",qty:1}];
useMed("ifak");if(medState.injuries.bleeding||medState.health!==400)failed.push("IFAK heals and stops bleeding");

const searchHandler = extractFunction("searchRaidArea");
if ((searchHandler.match(/recordRaidLoot\(\)/g)||[]).length !== 0) failed.push("search does not double-count loot after addItem already records it");
if (!searchHandler.includes("recovered=addItem")) failed.push("search only reports recovered loot when addItem succeeds");
if (!searchHandler.includes("if(recovered&&Math.random()<eventBonus)")) failed.push("bonus raid loot requires a successfully recovered primary item");

const deathHandler = extractFunction("die");
if (!deathHandler.includes("delete g.weaponConditionByWeapon[lostWeapon]")) failed.push("death removes condition state for the lost weapon");
if (!deathHandler.includes("delete g.weaponModsByWeapon[lostWeapon]")) failed.push("death removes attachments belonging to the lost equipped weapon");
if (!deathHandler.includes("g.inventory=[]")) failed.push("death discards carried raid inventory");
if (!deathHandler.includes('g.scene="dead"')) failed.push("death transitions to the death screen");

const deathState = {weapon:"M4A1",weaponModsByWeapon:{M4A1:{optic:{id:"scope"}},AKM:{optic:{id:"ak_scope"}}},weaponMods:{},dead:false,raidActive:true,scene:"raid",inventory:[{id:"loot"}],mag:12,ammoReserve:20,loadedAmmoId:"ammo556",armour:"PACA",armourDurability:80,backpack:"Day Pack",rig:"MK3 Chest Rig",location:"Customs",log:[]};
const deathSandbox = {g:deathState,log:(msg,kind)=>deathState.log.push({msg,kind}),weaponAmmoId:()=> "ammo9"};
vm.runInNewContext("(" + extractFunction("die") + ")()", deathSandbox, {timeout:1000});
if (!deathState.dead || deathState.raidActive || deathState.scene !== "dead" || deathState.inventory.length || deathState.weapon !== "Makarov PM" || deathState.weaponModsByWeapon.M4A1 || !deathState.weaponModsByWeapon.AKM) failed.push("death clears carried loot and only the lost weapon's attachments");
const extractionHandler = extractFunction("extractAt");
if (!extractionHandler.includes("if(!isExtractNearby(index))")) failed.push("extraction handler rejects exits outside the current area");
if (!extractionHandler.includes("if(!g.raidActive)return")) failed.push("extraction handler rejects calls outside an active raid");
if (!extractionHandler.includes("if(!canUseExit(exit))")) failed.push("extraction handler validates exit requirements before charging or consuming items");

const routeMatch = script.match(/const MAP_RAID_ROUTES=({[\s\S]*?\n});/);
const exitMatch = script.match(/const RAID_NODE_EXITS=({[\s\S]*?\n});/);
const extractionMatch = script.match(/const RAID_EXTRACTION_NODES=(\{[^;]*\});/);
if (!routeMatch || !exitMatch || !extractionMatch) throw new Error("Raid route or extraction registry not found");
const routes = vm.runInNewContext("(" + routeMatch[1].replace(/;\s*$/, "") + ")");
const exits = vm.runInNewContext("(" + exitMatch[1].replace(/;\s*$/, "") + ")");
const extractionNodes = vm.runInNewContext("(" + extractionMatch[1].replace(/;\\s*$/, "") + ")");
const exitOptionsSource = extractFunction("raidExitOptions");
for (const map of Object.keys(routes)) {
  const getExitOptions = vm.runInNewContext("(" + exitOptionsSource + ")", {raidMapName:()=>map});
  const options = getExitOptions();
  for (const [node, indices] of Object.entries(exits[map] || {})) {
    for (const index of indices) {
      if (Number.isInteger(index)) {
        if (index < 0 || index >= options.length) failed.push(map + ": node " + node + " references missing extraction option " + index + " (available: " + options.length + ")");
      } else if (!Array.isArray(index) || typeof index[0] !== "string" || typeof index[1] !== "string" || typeof index[2] !== "function") {
        failed.push(map + ": node " + node + " has an invalid special location action");
      }
    }
  }
  for (const node of (extractionNodes[map] || [])) {
    if (!Array.isArray(exits[map]?.[node]) || !exits[map][node].length) failed.push(map + ": designated extraction area " + node + " has no usable exit links");
  }
}
for (const [map, nodes] of Object.entries(routes)) {
  if (!Array.isArray(nodes) || nodes.length !== 10) { failed.push(map + ": expected ten connected raid areas"); continue; }
  const graph = nodes.map((node, index) => {
    const links = [node[2], node[3]];
    for (const target of links) if (!Number.isInteger(target) || target < 0 || target >= nodes.length) failed.push(map + ": invalid route link from node " + index + " to " + target);
    return links.filter(target => Number.isInteger(target) && target >= 0 && target < nodes.length);
  });
  const reached = new Set([0]), pending = [0];
  while (pending.length) for (const target of graph[pending.shift()]) if (!reached.has(target)) { reached.add(target); pending.push(target); }
  if (reached.size !== nodes.length) failed.push(map + ": only " + reached.size + "/" + nodes.length + " raid areas are reachable");
  for (const node of (extractionNodes[map] || [])) {
    if (!Array.isArray(exits[map]?.[node])) failed.push(map + ": extraction node " + node + " has no nearby exit definitions");
  }
  for (const node of Object.keys(exits[map] || {})) {
    if (!nodes[Number(node)]) failed.push(map + ": exit definitions reference missing node " + node);
  }
  const spawnNodes = map === "Customs" ? [0, 1, 5] : [0, 2, 4, 6, 8];
  const mapExitOptions = vm.runInNewContext("(" + exitOptionsSource + ")", {raidMapName:()=>map})();
  const usableExtractionNodes = (extractionNodes[map] || []).filter(node => (exits[map]?.[node] || []).some(index => Number.isInteger(index) && index >= 0 && index < mapExitOptions.length));
  for (const spawn of spawnNodes) {
    const seen = new Set([spawn]), queue = [spawn];
    while (queue.length) {
      const current = queue.shift();
      for (const target of graph[current] || []) if (!seen.has(target)) { seen.add(target); queue.push(target); }
    }
    if (!usableExtractionNodes.some(node => seen.has(node))) failed.push(map + ": spawn node " + spawn + " cannot reach an extraction with an available exit");
  }
}
console.log("Map route connectivity and extraction-node checks:", Object.keys(routes).length, "maps checked");

medState.raidActive=true;medState.raidSeconds=10;medState.inventory=[{id:"army_bandage",qty:1}];medState.injuries={bleeding:true,fracture:false,pain:false};useMed("army_bandage");if(medState.injuries.bleeding||medState.inventory.some(x=>x.id==="army_bandage"))failed.push("Army Bandage stops raid bleeding and is consumed");
medState.inventory=[{id:"esmarch",qty:1}];medState.injuries={bleeding:true,fracture:false,pain:false};useMed("esmarch");if(medState.injuries.bleeding||medState.inventory.some(x=>x.id==="esmarch"))failed.push("Esmarch stops raid bleeding and is consumed");
medState.inventory=[{id:"cms",qty:1}];medState.injuries={bleeding:false,fracture:true,pain:false};useMed("cms");if(medState.injuries.fracture||medState.inventory.some(x=>x.id==="cms"))failed.push("CMS kit treats raid fracture and is consumed");
medState.inventory=[{id:"ibuprofen",qty:1}];medState.injuries={bleeding:false,fracture:true,pain:false};useMed("ibuprofen");if(!medState.injuries.pain||medState.painkillerUntil!==310||medState.inventory.some(x=>x.id==="ibuprofen"))failed.push("Ibuprofen suppresses raid pain for five minutes and is consumed");
if (failed.length) { console.error("Choice simulation failures ("+failed.length+"):");for(const item of failed.slice(0,40))console.error(" - "+item);process.exit(1); }
console.log("All story choices executed without runtime errors or invalid scene transitions.");
