import "dotenv/config";
import tmi from "tmi.js";

const required = ["TWITCH_BOT_USERNAME", "TWITCH_OAUTH_TOKEN", "TWITCH_CHANNEL"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing ${key}. Copy .env.example to .env and fill in your Twitch details.`);
    process.exit(1);
  }
}

const channel = process.env.TWITCH_CHANNEL.replace(/^#/, "").toLowerCase();
const apiBase = (process.env.TARKOVINFO_API_BASE || "https://tarkovinfo.pages.dev").replace(/\/$/, "");
const mode = (process.env.TARKOV_MODE || "pve").toLowerCase();
const priceCacheMs = Number(process.env.PRICE_CACHE_MS || 120000);
const commandCooldownMs = Number(process.env.COMMAND_COOLDOWN_MS || 5000);
const autoChatCooldownMs = Number(process.env.AUTO_CHAT_COOLDOWN_MS || 90000);
const autoChatEnabled = process.env.AUTO_CHAT_ENABLED !== "false";

let itemsCache = { at: 0, items: [] };
let mapsCache = { at: 0, maps: [], mobs: {} };
const lastCommandAt = new Map();
let lastAutoChatAt = 0;
let lastAutoChatKey = "";

const client = new tmi.Client({
  options: { debug: false },
  identity: {
    username: process.env.TWITCH_BOT_USERNAME,
    password: process.env.TWITCH_OAUTH_TOKEN
  },
  channels: [channel]
});

const clean = (value) => String(value ?? "").replace(/[\r\n\t]/g, " ").trim();
const rubles = (value) => Number.isFinite(Number(value)) && Number(value) > 0
  ? Math.round(Number(value)).toLocaleString("en-GB") + " ₽"
  : null;

function itemPrice(item) {
  // Tarkov.dev's translated item feed supplies live flea fields; support common
  // field names so a harmless upstream schema addition does not break chat.
  return item.lastLowPrice ?? item.lowestPrice ?? item.fleaPrice ??
    item.price ?? null;
}

function itemName(item) {
  return clean(item.name || item.shortName || item.id || "Unknown item");
}

async function loadItems(force = false) {
  if (!force && itemsCache.items.length && Date.now() - itemsCache.at < priceCacheMs) {
    return itemsCache.items;
  }
  const url = `${apiBase}/api/flea/items?mode=${encodeURIComponent(mode)}&language=en`;
  const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`TarkovInfo returned HTTP ${response.status}`);
  const payload = await response.json();
  const raw = Array.isArray(payload) ? payload : (payload.items || payload.data?.items || payload.data || payload.results || []);
  const items = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.values(raw) : []);
  if (!items.length) throw new Error("TarkovInfo returned an empty or unexpected item feed.");
  itemsCache = { at: Date.now(), items };
  return items;
}

function findItem(items, query) {
  const q = query.toLowerCase().trim();
  if (!q) return null;
  const usable = items.filter((item) => item && typeof item === "object");
  const exact = usable.find((item) =>
    [item.name, item.shortName, item.id].some((value) => clean(value).toLowerCase() === q)
  );
  if (exact) return exact;
  const starts = usable.find((item) =>
    [item.name, item.shortName].some((value) => clean(value).toLowerCase().startsWith(q))
  );
  if (starts) return starts;
  return usable.find((item) =>
    [item.name, item.shortName].some((value) => clean(value).toLowerCase().includes(q))
  ) || null;
}

function listValues(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.values(value);
  return [];
}

async function loadMaps(force = false) {
  if (!force && mapsCache.maps.length && Date.now() - mapsCache.at < priceCacheMs) return mapsCache;
  const response = await fetch(`${apiBase}/api/flea/maps?mode=${encodeURIComponent(mode)}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`TarkovInfo maps feed returned HTTP ${response.status}`);
  const payload = await response.json();
  const data = payload.data ?? payload;
  const rawMaps = Array.isArray(data) ? data : (data.maps ?? data.locations ?? []);
  const maps = Array.isArray(rawMaps)
    ? rawMaps
    : (rawMaps && typeof rawMaps === "object"
      ? Object.entries(rawMaps).map(([key, value]) => ({
          ...(value && typeof value === "object" ? value : {}),
          id: value?.id || key,
          name: value?.name || value?.Name || key
        }))
      : []);
  const validMaps = maps.filter(map => map && typeof map === "object" &&
    (map.id || map.name || map.normalizedName));
  if (!validMaps.length) {
    throw new Error("TarkovInfo map feed shape was not recognised. Top-level fields: " +
      Object.keys(data || {}).slice(0, 12).join(", "));
  }
  mapsCache = {
    at: Date.now(),
    maps: validMaps,
    mobs: data.mobs || data.MobInfo || data.mobInfo || data.mobInfos || {}
  };
  return mapsCache;
}

function bossRows(mapData) {
  const knownBossNames = {
    bossBully: "Reshala",
    bossKilla: "Killa",
    bossTagilla: "Tagilla",
    bossGluhar: "Glukhar",
    bossSanitar: "Sanitar",
    bossKojaniy: "Shturman",
    bossZryachiy: "Zryachiy",
    bossKnight: "Knight",
    bossBoar: "Big Pipe",
    bossBoarSniper: "Birdeye",
    bossPartisan: "Partisan",
    bossKolontay: "Kolontay",
    bossBullyBlackDiv: "Black Division",
    bossScourgeEventLab: "Scourge Event Boss"
  };
  const rows = [];
  for (const map of mapData.maps) {
    const spawns = listValues(map.bosses ?? map.bossSpawns ?? map.BossLocationSpawn);
    for (const spawn of spawns) {
      const boss = spawn.boss || spawn.mobInfo || spawn.mob || null;
      const rawId = typeof boss === "string"
        ? boss
        : boss?.normalizedName || boss?.id || spawn.BossName || spawn.bossName || spawn.id;
      const identityText = [
        rawId, spawn.name, spawn.normalizedName,
        typeof boss === "object" ? boss?.name : boss,
        typeof boss === "object" ? boss?.normalizedName : ""
      ].filter(Boolean).join(" ");
      if (!rawId || /pmc(?:bear|usec)/i.test(identityText)) continue;
      const candidateName = (typeof boss === "object" ? boss?.name : null) ||
        knownBossNames[rawId] || spawn.name || spawn.normalizedName ||
        mapData.mobs?.[rawId]?.name ||
        String(rawId).replace(/^boss/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
      const name = String(candidateName).trim();
      if (!name || /pmc(?:bear|usec)/i.test(name)) continue;
      const rawZones = spawn.spawnLocations || spawn.locations || spawn.BossZone || spawn.bossZone || [];
      const zones = (Array.isArray(rawZones) ? rawZones : String(rawZones).split(","))
        .map(x => typeof x === "string" ? x.trim() : x?.name || x?.Name || x?.spawnName || x?.spawnKey || x?.zoneName)
        .filter(Boolean)
        .map(value => clean(value).replace(/^Zone/i, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\\d)/g, "$1 $2").replace(/[_-]+/g, " ").trim());
      rows.push({
        map: canonicalMapName(map.name || map.Name || map.normalizedName || map.id, map),
        name,
        chance: spawn.spawnChance ?? spawn.BossChance ?? spawn.chance,
        zones: [...new Set(zones)],
        trigger: spawn.spawnTrigger || spawn.TriggerName || ""
      });
    }
  }
  return [...new Map(rows.map(row => [
    [row.map, row.name, row.chance, row.zones.join(",")].join("|"), row
  ])).values()];
}

function itemById(items, id) {
  return items.find(item => item && String(item.id) === String(id)) || null;
}

function mapNameMatches(map, query) {
  const q = clean(query).toLowerCase().replace(/[^a-z0-9]/g, "");
  return [map.name, map.normalizedName, map.id, map.nameId]
    .filter(Boolean)
    .some(value => clean(value).toLowerCase().replace(/[^a-z0-9]/g, "").includes(q));
}

function pct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return (n <= 1 ? n * 100 : n).toFixed(n % 1 ? 1 : 0) + "%";
}

function ammoStats(item) {
  const p = item.properties || item.ammo || {};
  const read = (...keys) => {
    for (const key of keys) {
      const value = p[key] ?? item[key];
      if (value !== undefined && value !== null && value !== "") return value;
    }
    return null;
  };
  return {
    calibre: read("ammoCaliber", "caliber"),
    damage: Number(read("damage")),
    penetration: Number(read("penetrationPower", "penetration")),
    armour: read("armorDamage", "armourDamage")
  };
}

function humanizeId(value) {
  return clean(value)
    .replace(/^ex_/, "")
    .replace(/^boss/, "")
    .replace(/_/g, " ")
    .replace(/\\bpmc\\b/gi, "PMC")
    .replace(/\\busec\\b/gi, "USEC")
    .replace(/\\bbear\\b/gi, "BEAR")
    .replace(/\\b([a-z])/g, letter => letter.toUpperCase());
}

function bossDisplayName(spawn, mobs = {}) {
  const boss = spawn?.boss || spawn?.mobInfo || spawn?.mob || spawn;
  const id = typeof boss === "string"
    ? boss
    : boss?.normalizedName || boss?.id || spawn?.BossName || spawn?.bossName || spawn?.id;
  const known = {
    bossBully: "Reshala", bossKilla: "Killa", bossTagilla: "Tagilla",
    bossGluhar: "Glukhar", bossSanitar: "Sanitar", bossKojaniy: "Shturman",
    bossZryachiy: "Zryachiy", bossKnight: "Knight", bossBoar: "Big Pipe",
    bossBoarSniper: "Birdeye", bossPartisan: "Partisan", bossKolontay: "Kolontay",
    bossBullyBlackDiv: "Black Division", bossSectantPriest: "Cultist Priest"
  };
  if (id && known[id]) return known[id];
  const resolved = (typeof boss === "object" ? boss?.name : null) ||
    mobs?.[id]?.name || spawn?.name || spawn?.bossName;
  return resolved || (id ? humanizeId(id) : null);
}

function extractDisplayName(extract) {
  const candidate = extract?.name || extract?.Name || extract?.normalizedName ||
    extract?.exitName || extract?.description || extract?.id;
  return candidate ? humanizeId(candidate) : "Unnamed extract";
}

const SITE_MAP_NAMES = [
  "Customs", "Woods", "Factory", "Interchange", "Shoreline", "Reserve",
  "Lighthouse", "Streets of Tarkov", "Ground Zero", "The Lab",
  "Terminal", "Icebreaker", "The Labyrinth"
];

function canonicalMapName(query, fallback = null) {
  const ids = {
    "56f40101d2720b2a4d8b45d6": "Customs",
    "55f2d3fd4bdc2d5f408b4567": "Factory",
    "5704e3c2d2720bac5b8b4567": "Woods",
    "5704e554d2720bac5b8b456e": "Shoreline",
    "5714dbc024597771384a510d": "Interchange",
    "5b0fc42d86f7744a585f9105": "The Lab",
    "5704e5fad2720bc05b8b4567": "Reserve",
    "5704e4dad2720bb55b8b4567": "Lighthouse",
    "5714dc692459777137212e12": "Streets of Tarkov",
    "653e6760052c01c1c805532f": "Ground Zero"
  };
  const aliases = { labs: "The Lab", lab: "The Lab", streets: "Streets of Tarkov", streetsoftarkov: "Streets of Tarkov", labyrinth: "The Labyrinth" };
  const values = [query, fallback?.name, fallback?.Name, fallback?.normalizedName, fallback?.id, fallback?.tdevId].filter(Boolean);
  for (const value of values) {
    const key = clean(value).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ids[key]) return ids[key];
    if (aliases[key]) return aliases[key];
    const match = SITE_MAP_NAMES.find(name => name.toLowerCase().replace(/[^a-z0-9]/g, "") === key);
    if (match) return match;
  }
  const q = clean(query).toLowerCase().replace(/[^a-z0-9]/g, "");
  return SITE_MAP_NAMES.find(name => name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q)) || clean(query);
}
function mapPageUrl(mapName) {
  return "https://tarkovinfo.pages.dev/maps.html?map=" + encodeURIComponent(mapName);
}

async function mapReply(query) {
  if (!query) return "Try !map Customs, Woods, Factory, Streets, Labs, Terminal, Icebreaker or Labyrinth.";
  const mapName = canonicalMapName(query);
  if (!SITE_MAP_NAMES.includes(mapName)) {
    return `I couldn't match "${clean(query).slice(0, 40)}" to a TarkovInfo map. Try !map Customs or !map Woods.`;
  }
  return `${mapName} interactive map: ${mapPageUrl(mapName)} — TarkovInfo 🤡`;
}

async function extractReply(query) {
  if (!query) return "Try !extract Customs, Woods, Factory, Streets, Labs, Terminal, Icebreaker or Labyrinth.";
  const mapName = canonicalMapName(query);
  if (SITE_MAP_NAMES.includes(mapName)) {
    return `${mapName} extracts and map locations: ${mapPageUrl(mapName)} — TarkovInfo 🤡`;
  }
  const data = await loadMaps();
  const q = clean(query).toLowerCase();
  for (const map of data.maps) {
    const found = listValues(map.extracts || []).find(extract => {
      const name = clean(extract.name || extract.Name || extract.normalizedName || extract.id || "");
      return name.toLowerCase().includes(q);
    });
    if (found) {
      const foundMap = canonicalMapName(map.name || map.normalizedName || map.id, map);
      return `${clean(found.name || found.Name || found.normalizedName || found.id)} — ${foundMap} map: ${mapPageUrl(foundMap)} — TarkovInfo 🤡`;
    }
  }
  return `No map or extract matched "${clean(query).slice(0, 40)}". Try !extract Customs.`;
}

async function bossReply(query) {
  if (!query) return "Try !boss Reshala or !boss Customs. 🤡";
  const data = await loadMaps();
  const rows = bossRows(data).filter(row =>
    canonicalMapName(row.map).toLowerCase() !== "terminal" &&
    (row.name + " " + row.map + " " + row.zones.join(" ")).toLowerCase().includes(query.toLowerCase())
  );
  if (!rows.length) {
    const mapName = canonicalMapName(query);
    if (SITE_MAP_NAMES.includes(mapName)) return `🤡 BOSS INTEL | ${mapName}: ${mapPageUrl(mapName)}`;
    return `🤡 BOSS INTEL | No boss records found for "${clean(query).slice(0, 40)}" in ${mode.toUpperCase()}.`;
  }

  const grouped = new Map();
  for (const row of rows) {
    const mapName = canonicalMapName(row.map);
    if (!grouped.has(row.name)) grouped.set(row.name, new Map());
    const maps = grouped.get(row.name);
    if (!maps.has(mapName)) maps.set(mapName, { zones: new Set(), chances: [] });
    const entry = maps.get(mapName);
    row.zones.forEach(zone => entry.zones.add(zone));
    const chance = pct(row.chance);
    if (chance && !entry.chances.includes(chance)) entry.chances.push(chance);
  }

  return [...grouped.entries()].slice(0, 2).map(([name, maps]) => {
    const entries = [...maps.entries()];
    const location = entries.map(([mapName, entry]) => {
      const areas = [...entry.zones];
      return mapName + (areas.length ? " (" + areas.join(", ") + ")" : "");
    }).join("; ");
    const chances = [...new Set(entries.flatMap(([, entry]) => entry.chances))];
    const links = entries.map(([mapName]) => mapPageUrl(mapName));
    return `🤡 BOSS INTEL | ${name.toUpperCase()} | Location: ${location} | Spawn chance: ${chances.length ? chances.join(" / ") : "Not available"} | Maps: ${links.join(", ")}`;
  }).join(" || ").slice(0, 480);
}
async function keyReply(query) {
  if (!query) return "Try !key dorms, !key marked or !key RB-PSP2.";
  const [data, items] = await Promise.all([loadMaps(), loadItems()]);
  const q = query.toLowerCase();
  const rows = [];
  for (const map of data.maps) {
    for (const lock of listValues(map.locks || [])) {
      const keyId = typeof lock.key === "string" ? lock.key : lock.key?.id;
      const item = itemById(items, keyId);
      const keyName = itemName(item || (typeof lock.key === "object" ? lock.key : { id: keyId }));
      const lockName = clean(lock.name || lock.description || lock.id || "");
      if ((keyName + " " + (map.name || "") + " " + lockName).toLowerCase().includes(q)) {
        rows.push({ keyName, map: map.name || map.id, lockName });
      }
    }
  }
  if (!rows.length) {
    const mapName = canonicalMapName(query);
    if (SITE_MAP_NAMES.includes(mapName)) return `Keys and locked doors on ${mapName}: ${mapPageUrl(mapName)} — TarkovInfo 🤡`;
    return `No mapped key locks matched "${clean(query).slice(0, 40)}". Try a map name or part of the key name.`;
  }
  const unique = [...new Map(rows.map(row => [row.keyName + "|" + row.map + "|" + row.lockName, row])).values()];
  return unique.slice(0, 3).map(row =>
    `${row.keyName} — ${row.map}${row.lockName ? " (" + row.lockName + ")" : ""} | map: ${mapPageUrl(canonicalMapName(row.map))}`
  ).join(" || ") + " — TarkovInfo";
}

async function bestAmmoReply(query) {
  if (!query) return "Try !bestammo 5.56x45 or !bestammo 7.62x39. I'll sort by penetration, not vibes.";
  const items = await loadItems();
  const q = query.toLowerCase();
  const candidates = items.filter(item => {
    const stats = ammoStats(item);
    const types = (item.types || []).join(" ").toLowerCase();
    return (stats.calibre && String(stats.calibre).toLowerCase().includes(q) ||
      itemName(item).toLowerCase().includes(q)) &&
      (types.includes("ammo") || types.includes("ammunition") || stats.calibre) &&
      Number.isFinite(stats.penetration) && Number.isFinite(stats.damage);
  }).sort((a, b) => {
    const aa = ammoStats(a), bb = ammoStats(b);
    return bb.penetration - aa.penetration || bb.damage - aa.damage;
  });
  if (!candidates.length) return `No ammunition stats matched "${clean(query).slice(0, 40)}" in the current feed.`;
  return candidates.slice(0, 3).map(item => {
    const s = ammoStats(item);
    return `${itemName(item)}: ${s.penetration} pen / ${s.damage} dmg`;
  }).join(" || ") + " — highest penetration entries in TarkovInfo, not a universal best-in-slot claim.";
}

async function weaponReply(query) {
  if (!query) return "Try !weapon M4A1 or !weapon AK-74N. I'll check its listed calibre and matching rounds.";
  const items = await loadItems();
  const weapon = findItem(items, query);
  if (!weapon) return `Couldn't find weapon "${clean(query).slice(0, 40)}" in the item catalogue.`;
  const properties = weapon.properties || {};
  const calibre = properties.ammoCaliber || properties.caliber || weapon.ammoCaliber || null;
  if (!calibre) return `${itemName(weapon)} is in the catalogue, but its compatible calibre isn't exposed in this feed.`;
  const rounds = items.filter(item => {
    const stats = ammoStats(item);
    return stats.calibre && String(stats.calibre).toLowerCase() === String(calibre).toLowerCase() &&
      Number.isFinite(stats.penetration) && Number.isFinite(stats.damage);
  }).sort((a, b) => {
    const aa = ammoStats(a), bb = ammoStats(b);
    return bb.penetration - aa.penetration || bb.damage - aa.damage;
  });
  if (!rounds.length) return `${itemName(weapon)} uses ${calibre}, but no matching ammo stats were found.`;
  return `${itemName(weapon)} (${calibre}) — highest-pen rounds: ` +
    rounds.slice(0, 3).map(item => {
      const stats = ammoStats(item);
      return `${itemName(item)} ${stats.penetration} pen / ${stats.damage} dmg`;
    }).join(" | ") + " — TarkovInfo feed.";
}

function limitedReply(user, key) {
  const now = Date.now();
  const previous = lastCommandAt.get(user) || 0;
  if (now - previous < commandCooldownMs) return false;
  lastCommandAt.set(user, now);
  return true;
}

function choose(list) {
  return list[Math.floor(Math.random() * list.length)];
}

async function priceReply(query) {
  if (!query) return "Try !price followed by an item name, e.g. !price LEDX. Even I can't price 'that thing I found'. 🤡";
  const items = await loadItems();
  const item = findItem(items, query);
  if (!item) return `Couldn't find "${clean(query).slice(0, 45)}". Try a shorter item name. The flea market has standards, apparently.`;
  const price = rubles(itemPrice(item));
  if (!price) return `${itemName(item)}: no usable flea price is currently listed in the TarkovInfo feed.`;
  const suffix = item.avg24hPrice && item.lastLowPrice
    ? ` | 24h avg ${rubles(item.avg24hPrice) || "unavailable"}`
    : "";
  return `${itemName(item)} flea: ${price}${suffix} [${mode.toUpperCase()}] — TarkovInfo`;
}

const banter = [
  { test: /\b(hello|hi|hey|hiya|evening|morning)\b/i, replies: [
    "Alright, who's brought the snacks and spare magazines? 🤡",
    "Welcome in! Try not to donate your kit to the first Scav you meet.",
    "Welcome to the circus. The raids are serious; the clown is questionable."
  ] },
  { test: /\b(customs|woods|interchange|reserve|shoreline|lighthouse|factory|streets|ground zero|labs|labyrinth|terminal|icebreaker)\b/i, replies: [
    "Map choice noted. The insurance company is already rubbing its hands together.",
    "Remember: the best route is the one where you actually extract.",
    "Need the map? Try !map followed by the map name."
  ] },
  { test: /\b(ledx|gpu|graphics card|bitcoin|marked key)\b/i, replies: [
    "That item has expensive taste. Use !price followed by the name and I'll check the feed.",
    "Careful with that loot. You're carrying more value than my entire wardrobe."
  ] },
  { test: /\b(scav|scavs)\b/i, replies: [
    "Scavs: proof that confidence and terrible aim can coexist.",
    "Keep your head on a swivel. That mumble wasn't a friendly hello."
  ] },
  { test: /\b(extract|extracting|survived|made it out)\b/i, replies: [
    "An extraction? Look at you, making responsible life choices. 🥳",
    "Survived and kept the loot. Somebody frame this moment."
  ] },
  { test: /\b(died|death|got killed|lost my kit|lost everything|one tapped)\b/i, replies: [
    "A tactical donation to the local population. Happens to the best of us. 🤡",
    "Unlucky raid. Rebuild the kit and go again."
  ] },
  { test: /\b(boss|reshala|killa|tagilla|glukhar|sanitar|shturman|zryachiy|partisan|knight|big pipe|birdeye|cultist)\b/i, replies: [
    "Boss hunting? Check !boss followed by a boss name or map. Try not to become the loot.",
    "If the boss music starts, I recommend a very professional tactical retreat."
  ] },
  { test: /\b(ammo|bullet|bullets|m995|m855a1|bp|7n40|ap sx)\b/i, replies: [
    "Ammo matters. Try !ammo followed by the round, or !bestammo and a calibre.",
    "A good round solves problems. A bad peek creates new ones."
  ] },
  { test: /\b(quest|questing|task|tasks|therapist|mechanic|peacekeeper|skier|prapor)\b/i, replies: [
    "Another trader task? They really should learn to do their own shopping.",
    "Quest tip: check your route before the raid. The clown accepts no responsibility for lost quest items."
  ] },
  { test: /\b(rat|extract camper|extract camping|camped)\b/i, replies: [
    "The bushes have claimed another victim. Nature is healing.",
    "Check your corners. Some players have made the bush their permanent residence."
  ] },
  { test: /\b(pve|pvp|hardcore)\b/i, replies: [
    "PvE, PvP or hardcore — the clown's advice remains questionable in every mode.",
    "Raid mode debate? Just remember to insure your kit."
  ] },
  { test: /\b(lurk|lurking|just watching)\b/i, replies: [
    "Lurkers are welcome. The clown sees you... respectfully. 🤡",
    "Enjoy the lurk. No pressure to chat — just don't let the Scavs hear you."
  ] }
];

function maybeBanter(message, user) {
  if (!autoChatEnabled || user.toLowerCase() === process.env.TWITCH_BOT_USERNAME.toLowerCase()) return null;
  const now = Date.now();
  if (now - lastAutoChatAt < autoChatCooldownMs) return null;
  const match = banter.find((entry) => entry.test.test(message));
  if (!match) return null;
  const key = match.test.toString();
  if (key === lastAutoChatKey && now - lastAutoChatAt < autoChatCooldownMs * 2) return null;
  lastAutoChatAt = now;
  lastAutoChatKey = key;
  return choose(match.replies);
}

client.on("connected", (address, port) => {
  console.log(`ClownPrinceBot connected to ${address}:${port} in #${channel} (mode: ${mode})`);
});

client.on("message", async (_channel, tags, message, self) => {
  if (self) return;
  const user = tags.username || "viewer";
  const text = clean(message);
  if (!text) return;

  const priceMatch = text.match(/^!price\s+(.+)$/i);
  if (/^!price\s*$/i.test(text)) {
    if (limitedReply(user, "price-help")) client.say(_channel, "Use !price followed by an item, e.g. !price LEDX.");
    return;
  }
  if (priceMatch) {
    if (!limitedReply(user, "price")) return;
    try {
      client.say(_channel, await priceReply(priceMatch[1]));
    } catch (error) {
      console.error("Price lookup failed:", error);
      client.say(_channel, "Flea terminal's having a wobble. Try again shortly. 🤡");
    }
    return;
  }

  const infoMatch = text.match(/^!item\s+(.+)$/i);
  const ammoMatch = text.match(/^!ammo\s+(.+)$/i);
  if (infoMatch || ammoMatch) {
    if (!limitedReply(user, infoMatch ? "item" : "ammo")) return;
    try {
      const items = await loadItems();
      const item = findItem(items, (infoMatch || ammoMatch)[1]);
      if (!item) {
        client.say(_channel, "Couldn't find that item in the TarkovInfo catalogue. Try a shorter name.");
      } else if (ammoMatch) {
        const stats = ammoStats(item);
        const fields = [
          stats.calibre ? String(stats.calibre) : null,
          Number.isFinite(stats.damage) ? `${stats.damage} damage` : null,
          Number.isFinite(stats.penetration) ? `${stats.penetration} pen` : null,
          stats.armour != null ? `${stats.armour}% armour damage` : null
        ].filter(Boolean);
        client.say(_channel, fields.length
          ? `${itemName(item)}: ${fields.join(" | ")} — TarkovInfo`
          : `${itemName(item)}: ammo stats aren't available in this feed.`);
      } else {
        const details = [
          item.category || item.types?.[0] || null,
          item.weight != null ? `${item.weight} kg` : null,
          item.basePrice ? `base ${rubles(item.basePrice)}` : null,
          itemPrice(item) ? `flea ${rubles(itemPrice(item))}` : null
        ].filter(Boolean);
        client.say(_channel, `${itemName(item)}: ${details.join(" | ") || "catalogue entry found"} — TarkovInfo`);
      }
    } catch (error) {
      console.error("Tarkov item lookup failed:", error);
      client.say(_channel, "TarkovInfo's item terminal is unavailable just now. Try again shortly.");
    }
    return;
  }

  const knowledgeMatch = text.match(/^!(boss|key|map|extract|bestammo|weapon)\s*(.*)$/i);
  if (knowledgeMatch) {
    const command = knowledgeMatch[1].toLowerCase();
    const query = knowledgeMatch[2].trim();
    // Keep !key silent: ClownPrinceBot must not answer key lookups in chat.
    if (command === "key") return;
    if (!limitedReply(user, command)) return;
    try {
      const handlers = {
        boss: bossReply,
        key: keyReply,
        map: mapReply,
        extract: extractReply,
        bestammo: bestAmmoReply,
        weapon: weaponReply
      };
      const reply = await handlers[command](query);
      client.say(_channel, reply.slice(0, 480));
    } catch (error) {
      console.error(`Tarkov ${command} lookup failed:`, error);
      client.say(_channel, "TarkovInfo intel is temporarily unavailable. Give it another go in a moment. 🤡");
    }
    return;
  }

  if (/^!eft\s*$/i.test(text) || /^!help\s*$/i.test(text)) {
    if (limitedReply(user, "help")) {
      client.say(_channel, "Commands: !price <item> | !item <item> | !ammo <round> | !bestammo <calibre> | !weapon <name> | !boss <name/map> | !map <name> | !extract <name/map> — TarkovInfo intel. 🤡");
    }
    return;
  }

  if (text.toLowerCase().includes("clownprincebot") && limitedReply(user, "mention")) {
    client.say(_channel, choose([
      `Yes, ${user}? Your favourite questionable source of Tarkov advice is listening. 🤡`,
      "I heard my name. Is it a compliment? I'll assume it was.",
      "At your service. I accept payment in LEDX and emotional support."
    ]));
    return;
  }

  const reply = maybeBanter(text, user);
  if (reply) client.say(_channel, reply);
});

client.on("notice", (_channel, msgid, message) => console.warn("Twitch notice:", msgid, message));
client.on("disconnected", (reason) => console.warn("Twitch disconnected:", reason));

process.on("SIGINT", async () => {
  console.log("ClownPrinceBot signing off.");
  await client.disconnect();
  process.exit(0);
});

try {
  await client.connect();
} catch (error) {
  console.error("Could not connect to Twitch:", error);
  process.exit(1);
}
