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
  { test: /\b(hello|hi|hey|hiya)\b/i, replies: ["Alright, who's brought the snacks and the spare magazines? 🤡", "Welcome in! Try not to donate your kit to the first Scav you meet."] },
  { test: /\b(customs|woods|interchange|reserve|shoreline|lighthouse|factory|streets|ground zero)\b/i, replies: ["Map choice noted. The insurance company is already rubbing its hands together.", "Remember: the best route is the one where you actually extract."] },
  { test: /\b(ledx|gpu|graphics card|bitcoin|marked key)\b/i, replies: ["That item has expensive taste. Use !price followed by the name and I'll check the feed."] },
  { test: /\b(scav|scavs)\b/i, replies: ["Scavs: proof that confidence and terrible aim can coexist.", "Keep your head on a swivel. That mumble wasn't a friendly hello."] },
  { test: /\b(extract|extracting|survived)\b/i, replies: ["An extraction? Look at you, making responsible life choices. 🥳", "Survived and kept the loot. Somebody frame this moment."] }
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
        const p = item.properties || {};
        const fields = [
          p.caliber ? String(p.caliber) : null,
          p.damage != null ? `${p.damage} damage` : null,
          p.penetrationPower != null ? `${p.penetrationPower} pen` : null,
          p.armorDamage != null ? `${p.armorDamage}% armour damage` : null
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

  if (/^!eft\s*$/i.test(text) || /^!help\s*$/i.test(text)) {
    if (limitedReply(user, "help")) {
      client.say(_channel, "Commands: !price <item> | !item <item> | !ammo <round> | !eft — powered by TarkovInfo. Don't blame me for your hideout spending. 🤡");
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
