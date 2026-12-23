const MODES = new Set(["pve", "regular", "pvp-season"]);
const UPSTREAM = "https://json.tarkov.dev/";
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const MAX_BODY = 2000;
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}
function safeText(value, max = 180) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}
function collection(payload) {
  const data = payload?.data ?? payload;
  return data?.items ?? data;
}
function dict(payload) {
  const data = payload?.data ?? payload;
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}
function translated(value, translations, fallback) {
  if (typeof value === "string" && translations[value]) return safeText(translations[value], 180);
  return safeText(value, 180) || fallback;
}
function numberFrom(item, keys) {
  for (const key of keys) {
    const n = Number(item?.[key]);
    if (Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return null;
}
function changeFrom(item) {
  for (const key of ["changeLast48hPercent", "diff48h"]) {
    const n = Number(item?.[key]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}
function isFleaBanned(item) {
  return Array.isArray(item?.types) && item.types.includes("noFlea");
}
async function upstreamJson(path) {
  const response = await fetch(UPSTREAM + path, { headers: { Accept: "application/json" }, cf: { cacheTtl: 120 } });
  if (!response.ok) throw new Error("Tarkov.dev returned HTTP " + response.status + " for " + path);
  return response.json();
}
async function collectMode(db, mode, now) {
  const [feed, english] = await Promise.all([
    upstreamJson(mode + "/items"),
    upstreamJson(mode + "/items_en")
  ]);
  const translations = dict(english);
  const raw = collection(feed);
  const items = (Array.isArray(raw) ? raw : Object.values(raw || {}))
    .filter(item => item && typeof item === "object");
  let latestResult;
  try {
    latestResult = await db.prepare(
      "SELECT item_id,price,observed_at FROM flea_latest_prices WHERE mode=?"
    ).bind(mode).all();
  } catch {
    // Backward-compatible fallback until migration 0004 is applied in D1.
    latestResult = await db.prepare(
      "SELECT p.item_id,p.price,p.observed_at FROM flea_price_snapshots p JOIN (SELECT item_id,MAX(observed_at) AS observed_at FROM flea_price_snapshots WHERE mode=? GROUP BY item_id) latest ON latest.item_id=p.item_id AND latest.observed_at=p.observed_at WHERE p.mode=?"
    ).bind(mode, mode).all();
  }
  const latest = new Map((latestResult.results || []).map(row => [row.item_id, row]));
  const writes = [];
  const latestWrites = [];
  let priced = 0, inserted = 0;
  for (const item of items) {
    const id = safeText(item.id || item.bsgId || item.normalizedName, 100);
    if (!id) continue;
    // Never record flea prices for items explicitly marked as unavailable on the flea.
    if (isFleaBanned(item)) continue;
    const price = numberFrom(item, ["lastLowPrice", "low24hPrice"]);
    if (!price) continue;
    priced++;
    const previous = latest.get(id);
        // Record price movements hourly, but checkpoint unchanged prices only every six hours.
    // This preserves useful chart history without writing identical rows every hour.
    if (previous) {
      const age = now - Number(previous.observed_at);
      if (age < 3600) continue;
      if (Number(previous.price) === price && age < 6 * 3600) continue;
    }
    const fallback = safeText(item.normalizedName, 180).replace(/[-_]+/g, " ") || id;
    const name = translated(item.name, translations, fallback);
    const shortName = translated(item.shortName, translations, name);
    const icon = safeText(item.iconLink || item.img || item.icon || item.imageLink, 500);
    const avg24h = numberFrom(item, ["avg24hPrice", "avg24h", "avgPrice"]);
    const change48h = changeFrom(item);
    writes.push(db.prepare(
      "INSERT OR IGNORE INTO flea_price_snapshots (mode,item_id,item_name,short_name,icon_url,price,avg24h_price,change48h_percent,observed_at) VALUES (?,?,?,?,?,?,?,?,?)"
    ).bind(mode, id, name, shortName, icon || null, price, avg24h, change48h, now));
    latestWrites.push(db.prepare(
      "INSERT INTO flea_latest_prices (mode,item_id,item_name,short_name,icon_url,price,avg24h_price,change48h_percent,observed_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(mode,item_id) DO UPDATE SET item_name=excluded.item_name,short_name=excluded.short_name,icon_url=excluded.icon_url,price=excluded.price,avg24h_price=excluded.avg24h_price,change48h_percent=excluded.change48h_percent,observed_at=excluded.observed_at WHERE excluded.observed_at > flea_latest_prices.observed_at"
    ).bind(mode, id, name, shortName, icon || null, price, avg24h, change48h, now));
  }
  for (let i = 0; i < writes.length; i += 80) {
    await db.batch(writes.slice(i, i + 80));
    inserted += writes.slice(i, i + 80).length;
  }
  // Keep the compact latest-price table current when its migration is installed.
  if (latestWrites.length) {
    try {
      for (let i = 0; i < latestWrites.length; i += 80) {
        await db.batch(latestWrites.slice(i, i + 80));
      }
    } catch (error) {
      // Do not fail collection before migration 0004 has been applied.
      if (!String(error?.message || error).includes("flea_latest_prices")) throw error;
    }
  }
  return { mode, items: items.length, priced, snapshotsAdded: inserted };
}
async function collect(db) {
  const now = Math.floor(Date.now() / 1000);
  const results = [];
  for (const mode of MODES) results.push(await collectMode(db, mode, now));
  // Retention cleanup is expensive on a large history table; run it once daily, not on every collection.
  const utcHour = new Date(now * 1000).getUTCHours();
  if (utcHour === 3) {
    // Delete expired history in bounded batches so a large cleanup does not
    // monopolise one D1 statement or risk timing out.
    const cutoff = now - 7 * 86400;
    for (let batch = 0; batch < 20; batch++) {
      const result = await db.prepare(
        "DELETE FROM flea_price_snapshots WHERE rowid IN (SELECT rowid FROM flea_price_snapshots WHERE observed_at < ? ORDER BY observed_at LIMIT 5000)"
      ).bind(cutoff).run();
      if (!result.meta?.changes || result.meta.changes < 5000) break;
    }
    // The latest table is intentionally compact, but must not keep prices for
    // items that have disappeared from the upstream feed indefinitely.
    try {
      await db.prepare("DELETE FROM flea_latest_prices WHERE observed_at < ?").bind(cutoff).run();
    } catch (error) {
      // Migration 0004 may not have been applied yet; history cleanup still proceeds.
      if (!String(error?.message || error).includes("flea_latest_prices")) throw error;
    }
  }
  return { ok: true, collectedAt: now, modes: results, retentionDays: 7 };
}
export async function onRequest({ request, env }) {
  if (!env.GAME_DB) return json({ error: "Flea history database is not connected. The site owner must apply the flea market migration and bind GAME_DB." }, 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  if (request.method === "GET" && path === "/api/flea/history") {
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (cache) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      } catch { /* Continue without cache if edge caching is unavailable. */ }
    }
    const mode = url.searchParams.get("mode") || "";
    const itemId = safeText(url.searchParams.get("itemId"), 100);
    if (!MODES.has(mode) || !itemId) return json({ error: "A valid mode and itemId are required." }, 400);
    const result = await env.GAME_DB.prepare(
      "SELECT item_name,short_name,price,observed_at FROM flea_price_snapshots WHERE mode=? AND item_id=? AND observed_at>=? ORDER BY observed_at ASC LIMIT 2500"
    ).bind(mode, itemId, Math.floor(Date.now() / 1000) - 7 * 86400).all();
    const response = new Response(JSON.stringify({ ok: true, history: (result.results || []).map(row => ({ name: row.item_name, shortName: row.short_name, price: row.price, time: row.observed_at * 1000 })) }), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" }
    });
    if (cache) {
      try { await cache.put(cacheKey, response.clone()); } catch { /* Cache is an optimisation, not a dependency. */ }
    }
    return response;
  }
  if (request.method === "GET" && path === "/api/flea/analysis") {
    const mode = url.searchParams.get("mode") || "";
    if (!MODES.has(mode)) return json({ error: "A valid mode is required." }, 400);
    // Cache public analysis for five minutes to avoid repeating the D1 scan
    // and historical upstream requests for every visitor.
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (cache) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      } catch { /* Continue without cache if edge caching is unavailable. */ }
    }
    const now = Math.floor(Date.now() / 1000);
    const target = now - 86400;
    let latestResult;
    try {
      latestResult = await env.GAME_DB.prepare(
        "SELECT item_id,item_name,short_name,icon_url,price,observed_at,change48h_percent FROM flea_latest_prices WHERE mode=?"
      ).bind(mode).all();
    } catch {
      // Backward-compatible fallback until migration 0004 is applied in D1.
      latestResult = await env.GAME_DB.prepare(
        "SELECT p.item_id,p.item_name,p.short_name,p.icon_url,p.price,p.observed_at,p.change48h_percent FROM flea_price_snapshots p JOIN (SELECT item_id,MAX(observed_at) AS observed_at FROM flea_price_snapshots WHERE mode=? GROUP BY item_id) latest ON latest.item_id=p.item_id AND latest.observed_at=p.observed_at WHERE p.mode=?"
      ).bind(mode, mode).all();
    }
    const latest = latestResult.results || [];
    const pricedWithMovement = latest.filter(row => Number(row.price)>0 && row.change48h_percent !== null && Number.isFinite(Number(row.change48h_percent)));
    const gainCandidates = [...pricedWithMovement].sort((a,b)=>Number(b.change48h_percent)-Number(a.change48h_percent)).slice(0,100);
    const fallCandidates = [...pricedWithMovement].sort((a,b)=>Number(a.change48h_percent)-Number(b.change48h_percent)).slice(0,100);
    const candidateMap = new Map([...gainCandidates,...fallCandidates].map(row=>[row.item_id,row]));
    const candidates = [...candidateMap.values()];
    const extractReadings = (payload) => {
      const root = payload?.data ?? payload;
      // Tarkov.dev wraps historical points in a data object keyed by item; each point has
      // timestamp (milliseconds), price (average), priceMin (lowest), and offerCount.
      const rows = Array.isArray(root) ? root
        : Array.isArray(root?.prices) ? root.prices
        : Array.isArray(root?.history) ? root.history
        : Array.isArray(root?.items) ? root.items
        : root && typeof root === "object" ? Object.values(root).find(Array.isArray) || [] : [];
      return rows.map(row => {
        const rawTime = row?.timestamp ?? row?.time ?? row?.date ?? row?.observedAt ?? row?.createdAt ?? row?.updated;
        let time = typeof rawTime === "string" && !/^\\d+(\\.\\d+)?$/.test(rawTime) ? Math.floor(Date.parse(rawTime)/1000) : Number(rawTime);
        if (time > 100000000000) time = Math.floor(time/1000);
        // Compare lowest listing to lowest listing, not historical average to current lowest.
        const price = Number(row?.priceMin ?? row?.lowPrice ?? row?.lowestPrice ?? row?.lastLowPrice ?? row?.low ?? row?.price ?? row?.avgPrice ?? row?.averagePrice);
        return { time, price };
      }).filter(point => Number.isFinite(point.time) && point.time>0 && Number.isFinite(point.price) && point.price>0);
    };
    const items = [];
    let historyFetched = 0;
    for (let i=0;i<candidates.length;i+=8) {
      const batch = candidates.slice(i,i+8);
      const results = await Promise.all(batch.map(async row => {
        try {
          const response = await fetch(UPSTREAM+mode+"/prices/"+encodeURIComponent(row.item_id), { headers:{Accept:"application/json"}, cf:{cacheTtl:300} });
          if (!response.ok) return null;
          const readings = extractReadings(await response.json()).sort((x,y)=>x.time-y.time);
          if (!readings.length) return null;
          const currentTime = Number(row.observed_at);
          const currentPrice = Number(row.price);
          const prior = readings.filter(point=>point.time<=target).at(-1);
          if (!prior || currentTime-prior.time<20*3600 || currentTime-prior.time>30*3600) return null;
          historyFetched++;
          return { id:row.item_id,name:row.item_name,shortName:row.short_name,iconUrl:row.icon_url,currentPrice,priorPrice:prior.price,change24hPercent:((currentPrice-prior.price)/prior.price)*100,currentTime,priorTime:prior.time,comparisonHours:(currentTime-prior.time)/3600 };
        } catch { return null; }
      }));
      items.push(...results.filter(Boolean));
    }
    items.sort((x,y)=>y.change24hPercent-x.change24hPercent);
    const payload = {ok:true,mode,items,compared:items.length,candidates:candidates.length,historyFetched,maxCoverageHours:items.reduce((max,item)=>Math.max(max,item.comparisonHours),0),fullDayAvailable:items.length>0,generatedAt:now,source:"Tarkov.dev historical price endpoint"};
    const response = new Response(JSON.stringify(payload), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" }
    });
    if (cache) {
      try { await cache.put(cacheKey, response.clone()); } catch { /* Cache is an optimisation, not a dependency. */ }
    }
    return response;
  }
  if (request.method === "GET" && path === "/api/flea/status") {
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheKey = new Request(url.toString(), { method: "GET" });
    if (cache) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      } catch { /* Continue without cache if edge caching is unavailable. */ }
    }
    const row = await env.GAME_DB.prepare("SELECT MAX(observed_at) AS latest,COUNT(*) AS snapshots FROM flea_price_snapshots").first();
    const response = new Response(JSON.stringify({ ok: true, latestCollectedAt: row?.latest ? row.latest * 1000 : null, snapshots: row?.snapshots || 0, modes: [...MODES], retentionDays: 7 }), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" }
    });
    if (cache) {
      try { await cache.put(cacheKey, response.clone()); } catch { /* Cache is an optimisation, not a dependency. */ }
    }
    return response;
  }
  if (request.method === "POST" && path === "/api/flea/collect") {
    const expected = env.FLEA_CRON_TOKEN;
    const supplied = request.headers.get("Authorization") || "";
    if (!expected || supplied !== "Bearer " + expected) return json({ error: "Unauthorized collector." }, 401);
    try { return json(await collect(env.GAME_DB)); }
    catch (error) { return json({ error: "Market collection failed: " + safeText(error.message, MAX_BODY) }, 502); }
  }
  return json({ error: "Flea API route not found." }, 404);
}
