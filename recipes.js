/* Community-confirmed Cultist Circle recipe reference. Source: Trelvic recipe database, checked 24 Dec 2026. */
(() => {
let R = [
["Icebreaker model kit ×1","Icebreaker model ×1","6h 6m","All modes","Repeatable"],
["Icebreaker model ×1","Icebreaker model kit ×1","16h 6m","All modes","Repeatable"],
["Black Division Operator figurine ×1","First Spear Siege-R Optimized M.A.S.S. Plate Carrier (Black Division) ×1","66 min","All modes"],
["Wedge figurine ×1","Model 8230 CS gas grenade ×1","66 min","All modes"],
["Black Division Team Leader figurine ×1","Spiritus Systems LV-119 Plate Carrier (Black Division V1) ×1","66 min","All modes"],
["Wedge figurine ×1 + Black Division Team Leader figurine ×1 + Black Division Operator figurine ×1","M18 smoke grenade (Green) ×4 + Sudak-Tudak marine repair kit ×1","66 min","All modes"],
["BD dogtag • Ferrum ×5","Briefcase with documents ×1","5h 55m","Season only"],
["Ref figurine ×5","A random item from the Arena Battlepass ×1","11h 6m","All modes","Repeatable"],
["PMC Origins figurine ×1","PMC Origins figurine ×1","66 min","All modes","Repeatable"],
["Christmas tree ornament (Silver) ×1 + Christmas tree ornament (Red) ×1 + Christmas tree ornament (Violet) ×1","Ded Moroz figurine ×2","66 min","All modes"],
["Jaeger figurine ×1","MTs-255-12 12ga shotgun ×1 + Salty Dog beef sausage ×1","66 min","All modes"],
["Lightkeeper figurine ×1","Sacred Amulet ×1","66 min","All modes"],
["Ragman figurine ×1","Shemagh (Green) + Round frame sunglasses + RayBench Hipster Reserve sunglasses + Ghost balaclava (4 items from pool)","66 min","All modes"],
["BTR figurine ×1","OFZ 30x165mm shell ×1","66 min","All modes"],
["Hideout Cat figurine ×1","Cat figurine ×1","66 min","All modes"],
["Duck figurine ×1","Can of duck pate ×5","66 min","PvP only"],
["Can of duck pate ×5","Duck figurine ×1","66 min","All modes"],
["Labrys research notes ×1","Labrys access keycard ×1","66 min","All modes"],
["Elvisvista figurine ×1","Elvisvista figurine ×1 + Baseball cap ×1","66 min","All modes"],
["Fence figurine ×1","Fence figurine ×3","66 min","All modes"],
["Mechanic figurine ×1","Screw nuts ×2 + Leatherman Multitool ×1","66 min","All modes"],
["Peacekeeper figurine ×1","MF-UNTAR body armor ×2 OR MF-UNTAR body armor ×1 + UNTAR helmet ×1","66 min","All modes"],
["Prapor figurine ×1","42 Signature Blend English Tea ×1","66 min","All modes"],
["Skier figurine ×1","Pompon hat ×1 + Broken GPhone smartphone ×1","66 min","All modes"],
["Therapist figurine ×1","Salewa first aid kit ×1","66 min","All modes"],
["Walking Tank figurine ×1","5 items from pool: BNTI Module-3M body armor, Mosin 7.62x54R bolt-action rifle (Infantry), Kalashnikov AK-74 5.45x39 assault rifle, WARTECH TV-109 + TV-106 chest rig (A-TACS FG), FORT Kiver-M bulletproof helmet","66 min","All modes"],
["Mastichin figurine ×1","Voron's hideout key ×1 + Note with code word Voron ×1 + Raven ×1","66 min","All modes"],
["6-STEN-140-M military battery ×1","Old house toilet key ×1","66 min","All modes"],
["Domontovich ushanka hat ×1","Supply department director's office key ×1 + ZiD SP-81 26x75 signal pistol ×1 + Bottle of Dan Jackiel whiskey ×1","66 min","All modes"],
["Nut sack ×1","SSh-68 steel helmet (Olive Drab) ×1 + BOSS cap ×1 + Ushanka ear flap hat ×2 + Bomber beanie ×1 OR SSh-68 steel helmet (Olive Drab) ×1 + BOSS cap ×1 + Ushanka ear flap hat ×1 + Kinda cowboy hat ×1 + Bomber beanie ×1","66 min","All modes"],
["Christmas tree ornament (Red) ×1","Christmas tree ornament (Silver) ×1","66 min","All modes"],
["Christmas tree ornament (Silver) ×1","Christmas tree ornament (Violet) ×1","66 min","All modes"],
["Christmas tree ornament (Violet) ×1","Christmas tree ornament (Red) ×1","66 min","All modes"],
["Tigzresq splint ×1","Golden egg ×1","66 min","All modes"],
["Mazoni golden dumbbell ×1","Mazoni golden dumbbell ×1","66 min","All modes"],
["Augmentin antibiotic pills ×1","xTG-12 antidote injector ×1","66 min","All modes"],
["Pumpkin with sweets ×1","Jack-o'-lantern tactical pumpkin helmet ×1","66 min","All modes"],
["Jack-o'-lantern tactical pumpkin helmet ×1","Random foods ×1 + random drinks ×1","66 min","All modes"],
["WD-40 (400ml) ×1","WD-40 (100ml) ×1","66 min","All modes"],
["Bottle of water (0.6L) ×1","Fleece fabric ×1","66 min","All modes"],
["Nailhead + Xenoalien + Pointy guy + Petya Crooker + Count Bloodsucker figurines ×1 each","Tagilla's welding mask ZABEY (Replica) ×1","66 min","All modes"],
["Nailhead figurine ×1","Pack of nails ×1","66 min","All modes"],
["Xenoalien figurine ×1","Xenomorph sealing foam ×1","66 min","All modes"],
["Pointy guy figurine ×1","Rusty bloody key ×1","66 min","All modes"],
["Petya Crooker figurine ×1","Video cassette with the Cyborg Killer movie ×1","66 min","All modes"],
["Count Bloodsucker figurine ×1","Medical bloodset ×1","66 min","All modes"],
["Secure container Gamma (The Unheard Edition) ×1","Secure container Gamma (Edge of Darkness Edition) ×1","6 min","All modes"],
["Secure container Kappa ×1","Secure container Kappa (Desecrated) ×1","66 min","All modes"],
["Cultist figurine ×1","Spooky skull mask ×1","66 min","All modes"],
["Cultist figurine ×5","Cultist knife ×1","11h 6m","All modes"],
["Killa figurine ×1","Maska-1SCh bulletproof helmet (Killa Edition) ×1 + Maska-1SCh face shield (Killa Edition) ×1","66 min","All modes"],
["Tagilla figurine ×1","Tagilla's welding mask Gorilla ×1 OR Tagilla's welding mask UBEY ×1 (random)","66 min","All modes"],
["Reshala figurine ×1","TT-33 7.62x25 TT pistol (Golden) ×1","66 min","All modes"],
["Den figurine ×1","Deadlyslob's beard oil + Baddie's red beard (2 items; duplicates possible)","66 min","All modes"],
["Politician Mutkevich figurine ×1","Bottle of Tarkovskaya vodka ×3","66 min","All modes"],
["Scav figurine ×1","Scav backpack + Scav vest (2 items; duplicates possible)","66 min","All modes"],
["Ryzhy figurine ×1","Obdolbos cocktail injector ×1 + Pack of sugar ×1","66 min","All modes"],
["BEAR operative figurine ×1","Grizzly medical kit ×1","66 min","All modes"],
["USEC operative figurine ×1","HighCom Trooper TFO body armor (MultiCam) ×1","66 min","All modes"],
["Mr Kerman's cat hologram ×1","Mr Kerman's cat hologram ×1 + TerraGroup Labs access keycard ×1","66 min","All modes"],
["Ded Moroz figurine ×1","Santa's bag ×1","66 min","All modes"],
["Relaxation room key ×1","Bottle of Fierce Hatchling moonshine ×1","66 min","All modes"],
["Dundukk sport sunglasses ×1","Axel parrot figurine ×1","66 min","All modes"],
["Soap ×1","Awl ×1","66 min","All modes"],
["Zarya stun grenade ×1","Light bulb ×2","66 min","All modes"],
["Physical Bitcoin ×1","GreenBat lithium battery ×2 + Tetriz portable game console ×2","11h 6m","All modes"],
["LEDX Skin Transilluminator ×1","TerraGroup Blue Folders materials ×1","11h 6m","All modes"],
["Left half of a Physical Bitcoin ×1","Right half of a Physical Bitcoin ×1","11m 6s","All modes","Repeatable"],
["Right half of a Physical Bitcoin ×1","Left half of a Physical Bitcoin ×1","11m 6s","All modes","Repeatable"],
["Left half of a Physical Bitcoin ×1 + Right half of a Physical Bitcoin ×1","Physical Bitcoin ×1","11m 6s","All modes","Repeatable"],
["Secure container Gamma (Loui Peeton) ×1","Secure container Gamma (Loui Peeton) ×1","66 min","All modes","Repeatable"]
];
const FALLBACK_R = R.slice();
const list=document.getElementById('recipes'),search=document.getElementById('search'),mode=document.getElementById('mode'),sort=document.getElementById('sort'),count=document.getElementById('count');
const clean=s=>s.replace(/×\s*\d+/g,'').replace(/\s+/g,' ').trim();
const norm=s=>clean(s).toLowerCase().normalize('NFKD').replace(/[’']/g,'').replace(/[^a-z0-9]/g,'');
// Prefer exact names; use a unique strongest catalogue-name match only as fallback.
const aliases={
 'nut sack':'nut sack balaclava',
 'secure container gamma (the unheard edition)':'secure container gamma',
 'secure container gamma (edge of darkness edition)':'secure container gamma',
 'tt-33 7.62x25 tt pistol (golden)':'tokarev tt-33 7.62x25 tt pistol (golden)'
};
const verifiedImageOverrides={
 'secure container gamma (the unheard edition)':'https://assets.tarkov.dev/5857a8bc2459772bad15db29-icon.webp',
 'secure container gamma (edge of darkness edition)':'https://assets.tarkov.dev/5857a8bc2459772bad15db29-icon.webp',
 'sacred amulet':'https://assets.tarkov.dev/64d0b40fbe2eed70e254e2d4-icon.webp',
 'pmc origins figurine':'https://assets.tarkov.dev/6841b6b674a3c16f5e03d653-icon.webp',
 'tt-33 7.62x25 tt pistol (golden)':'https://assets.tarkov.dev/5b3b713c5acfc4330140bd8d-icon.webp'
};
let imageRecords=[];
function itemChip(name){
 const n=clean(name), wanted=norm(aliases[n.toLowerCase()]||n);
 let url=verifiedImageOverrides[n.toLowerCase()]||'';
 let matchedRecord=null;
 if(!url){
  const exact=imageRecords.filter(x=>x.keys.includes(wanted));
  const ids=[...new Set(exact.map(x=>x.id))];
  if(ids.length===1){matchedRecord=exact.find(x=>x.id===ids[0]);url=matchedRecord.url;}
 }
 if(!url){
  const scored=imageRecords.map(x=>{
   let score=0;
   for(const key of x.keys){
    if(!key)continue;
    if(key===wanted)score=Math.max(score,1000);
    else if(wanted.length>=5&&key.includes(wanted))score=Math.max(score,850);
    else if(key.length>=5&&wanted.includes(key))score=Math.max(score,750);
    else{
     const wt=new Set(wanted.match(/[a-z0-9]+/g)||[]);
     const kt=new Set(key.match(/[a-z0-9]+/g)||[]);
     const overlap=[...wt].filter(token=>kt.has(token)).length;
     const extra=kt.size-wt.size;
     if(wt.size>=2&&overlap===wt.size&&extra>=0&&extra<=2)score=Math.max(score,650-extra*20);
    }
   }
   return {record:x,score};
  }).filter(x=>x.score>0);
  const best=scored.length?Math.max(...scored.map(x=>x.score)):0;
  const winners=scored.filter(x=>x.score===best);
  const ids=[...new Set(winners.map(x=>x.record.id))];
  if(best>=610&&ids.length===1){matchedRecord=winners[0].record;url=matchedRecord.url;}
 }
 const safe=n.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const fallback=matchedRecord?.fallbackUrl||'';
 const thumb=url?'<img loading="lazy" src="'+url+'" data-fallback="'+fallback+'" alt="'+safe+'" onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback;this.dataset.fallback=\'\';}else{this.onerror=null;this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'image-placeholder\',textContent:\'?\',ariaLabel:\'Image unavailable\'}));}">':'<span class="image-placeholder" aria-label="Image not matched">?</span>';
 return '<div class="item">'+thumb+'<span>'+safe+'</span></div>';
}
function splitRecipeGroups(value){
 let text=String(value||'').trim();
 text=text.replace(/\s*\(\d+\s+items?\s+from\s+pool\)\s*$/i,'')
          .replace(/\s*\(\d+\s+items?;\s*duplicates possible\)\s*$/i,'')
          .replace(/\s*\(random\)\s*$/i,'');
 const pool=text.match(/^\d+\s+items?\s+from\s+pool\s*:\s*(.+)$/i);
 if(pool)return [pool[1].split(',').map(x=>x.trim()).filter(Boolean)];
 return text.split(/\s+OR\s+/i).map(group=>group.split(/\s+\+\s+/).map(x=>x.trim()).filter(Boolean));
}
function renderRecipeItems(value){
 const groups=splitRecipeGroups(value);
 return groups.map((group,index)=>(index?'<span class="outcome-or">OR</span>':'')+group.map(renderRecipeItem).join('')).join('');
}
function renderRecipeItem(name){
 if(/^(random|any)\s+(foods?|drinks?|items?)$/i.test(name)||/^a random item from the Arena Battlepass$/i.test(name)){
  const safe=name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<div class="item item-random"><span class="random-mark">?</span><span>'+safe+'</span></div>';
 }
 return itemChip(name);
}
function formatSourceItem(value){
 const text=String(value||'').trim();
 const match=text.match(/^(\d+)\s*x\s+(.+)$/i);
 return match?match[2]+' ×'+match[1]:text;
}
function formatSourceOutcome(recipe){
 const fixed=(recipe.rewards||[]).map(formatSourceItem);
 const outcomes=Array.isArray(recipe.outcomes)?recipe.outcomes:[];
 const groups=outcomes.map(outcome=>(outcome.items||[]).map(formatSourceItem));
 let result='';
 if(groups.length===1){
  const explanation=outcomes[0].explanation||'';
  const poolCount=explanation.match(/always get\s+(\d+)\s+items?\s+from this pool/i);
  if(poolCount)result=poolCount[1]+' items from pool: '+groups[0].join(', ');
  else if(/random|either|one item/i.test(explanation)&&groups[0].length>1)result=groups[0].join(' OR ');
  else result=groups[0].join(' + ');
 }else if(groups.length>1){
  result=groups.map(group=>group.join(' + ')).join(' OR ');
 }
 if(fixed.length&&result)return fixed.join(' + ')+' + '+result;
 return fixed.join(' + ')||result||'Reward not confirmed';
}
function formatSourceTime(value){
 const text=String(value||'Unknown');
 const hms=text.match(/^(\d+):([0-5]\d):([0-5]\d)$/);
 if(hms){const h=Number(hms[1]),m=Number(hms[2]),sec=Number(hms[3]);return [h?h+'h':null,m?m+'m':null,sec?sec+'s':null].filter(Boolean).join(' ')||'0 min';}
 return text.replace(/\bmins?\b/i,'min');
}
async function loadLiveRecipes(){
 try{
  count.textContent='Loading recipes from Trelvic…';
  const response=await fetch('/api/recipes?check='+Date.now(),{cache:'no-store',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('Trelvic API returned HTTP '+response.status);
  const payload=await response.json();
  if(!payload.success||!Array.isArray(payload.recipes))throw new Error('Trelvic returned an unexpected recipe response');
  const active=payload.recipes.map(recipe=>{
   const sacrifice=(recipe.requiredItems||[]).map(formatSourceItem).join(' + ');
   const reward=formatSourceOutcome(recipe);
   const mode=recipe.modeRestriction==='season-only'?'Season only':recipe.modeRestriction==='pvp-only'?'PvP only':'All modes';
   const tags=[];
   if(recipe.isRepeatable===true)tags.push('Repeatable');
   if(recipe.isNew)tags.push('New');
   if(recipe.isUpdated)tags.push('Updated');
   return [sacrifice,reward,formatSourceTime(recipe.craftingTime),mode,...tags];
  });
  const expired=(payload.expired||[]).map(recipe=>{
   const sacrifice=(recipe.requiredItems||[]).map(formatSourceItem).join(' + ');
   const reward=formatSourceOutcome(recipe);
   const mode=recipe.modeRestriction==='season-only'?'Season only':recipe.modeRestriction==='pvp-only'?'PvP only':'All modes';
   return [sacrifice,reward,formatSourceTime(recipe.craftingTime),mode,'Expired'];
  });
  if(!active.length&&!expired.length)throw new Error('Trelvic returned an empty recipe list');
  R=active.concat(expired);
  render();
  count.textContent=R.length+' recipes loaded · Live from Trelvic · '+new Date().toLocaleTimeString();
  console.info('Recipes synced from Trelvic',{active:active.length,expired:expired.length,total:payload.total});
 }catch(error){
  console.error('Trelvic recipe sync failed; using saved list',error);
  R=FALLBACK_R.slice();
  render();
  count.textContent=R.length+' saved recipes · Trelvic sync unavailable';
 }
}
function render(){let rows=R.map((r,i)=>({r,i}));const q=search.value.trim().toLowerCase();if(q)rows=rows.filter(x=>x.r[0].toLowerCase().includes(q)||x.r[1].toLowerCase().includes(q));const m=mode.value;if(m==='pvp')rows=rows.filter(x=>x.r[3]==='All modes'||x.r[3].toLowerCase().includes('pvp'));else if(m==='pve')rows=rows.filter(x=>x.r[3]==='All modes'||x.r[3].toLowerCase().includes('pve'));else if(m==='repeatable')rows=rows.filter(x=>x.r[4]==='Repeatable');if(sort.value==='name')rows.sort((a,b)=>a.r[0].localeCompare(b.r[0]));if(sort.value==='timer')rows.sort((a,b)=>a.r[2].localeCompare(b.r[2]));count.textContent=rows.length+' recipes shown · '+R.length+' loaded';list.innerHTML=rows.length?rows.map(({r,i})=>'<article class="recipe"><div class="side"><span class="side-label">SACRIFICE</span><div class="items">'+renderRecipeItems(r[0])+'</div><div class="meta">'+r[2]+' sacrifice time <span class="tag">'+r[3]+'</span>'+(r[4]?'<span class="tag">'+r[4]+'</span>':'')+'</div></div><div class="arrow">→</div><div class="side"><span class="side-label">REWARD / OUTCOME</span><div class="items">'+renderRecipeItems(r[1])+'</div></div></article>').join(''):'<div class="empty">No recipes match this search.</div>'}
search.addEventListener('input',()=>{try{render();}catch(error){console.error('Recipe filter render failed:',error);}});
mode.addEventListener('change',()=>{try{render();}catch(error){console.error('Recipe mode render failed:',error);}});
sort.addEventListener('change',()=>{try{render();}catch(error){console.error('Recipe sort render failed:',error);}});
try{render();}catch(error){
 console.error('Recipe initial render failed:',error);
 list.innerHTML=R.map(r=>'<article class="recipe"><div class="side"><span class="side-label">SACRIFICE</span><div class="items">'+itemChip(clean(r[0]))+'</div><div class="meta">'+r[2]+' sacrifice time</div></div><div class="arrow">→</div><div class="side"><span class="side-label">REWARD / OUTCOME</span><div class="items">'+itemChip(clean(r[1]))+'</div></div></article>').join('');
 count.textContent=R.length+' recipes loaded · basic display mode';
}
async function loadImages(){
 const status=message=>{count.textContent=R.length+' recipes loaded · '+message;};
 try{
  status('loading the same catalogue as Items…');
  const response=await fetch('/api/item-images?mode=pve&recipes=1&imageVariant=inspect&catalogueFix=2',{cache:'no-store',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('TarkovInfo item catalogue HTTP '+response.status);
  const payload=await response.json();
  if(!Array.isArray(payload.items)||!payload.items.length)throw new Error(payload.error||payload.detail||'No item records returned');
  imageRecords=payload.items.map(item=>{
   const url=item.image||item.baseImageLink||item.gridImageLink||item.iconLink||item.iconLinkFallback||
    (item.id?'https://assets.tarkov.dev/'+item.id+'-icon.webp':'');
   return {id:item.id||'',url,fallbackUrl:item.id?'https://assets.tarkov.dev/'+item.id+'-icon.webp':'',keys:[item.name,item.normalizedName,item.shortName].map(norm).filter(Boolean)};
  }).filter(item=>item.url&&item.keys.length);
  // Index every label from the full recipe list, including ingredients inside alternatives and pools.
  const labels=new Set();
  for(const recipe of R)for(const side of [recipe[0],recipe[1]])for(const group of splitRecipeGroups(side))for(const label of group){
   if(!/^(random|any)\s+(foods?|drinks?|items?)$/i.test(label)&&!/^a random item from the Arena Battlepass$/i.test(label))labels.add(label);
  }
  let matched=0,missing=[];
  for(const label of labels){if(itemChip(label).includes('<img loading="lazy"'))matched++;else missing.push(label);}
  render();
  status(matched+'/'+labels.size+' item names matched · '+imageRecords.length+' catalogue items');
  console.info('Cultist Circle image audit',{source:'TarkovInfo /api/item-images',catalogueItems:imageRecords.length,uniqueRecipeNames:labels.size,matched,unmatched:missing});
 }catch(error){
  console.error('Recipes image loading failed:',error);
  status('IMAGE LOAD ERROR: '+error.message);
 }
}
loadLiveRecipes().then(()=>loadImages());
})();