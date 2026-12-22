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
  const latestResult = await db.prepare(
    "SELECT p.item_id,p.price,p.observed_at FROM flea_price_snapshots p JOIN (SELECT item_id,MAX(observed_at) AS observed_at FROM flea_price_snapshots WHERE mode=? GROUP BY item_id) latest ON latest.item_id=p.item_id AND latest.observed_at=p.observed_at WHERE p.mode=?"
  ).bind(mode, mode).all();
  const latest = new Map((latestResult.results || []).map(row => [row.item_id, row]));
  const writes = [];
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
    // Store every changed price, plus an hourly heartbeat so unchanged prices still produce hour-by-hour history.
    if (previous && Number(previous.price) === price && now - Number(previous.observed_at) < 3600) continue;
    const fallback = safeText(item.normalizedName, 180).replace(/[-_]+/g, " ") || id;
    const name = translated(item.name, translations, fallback);
    const shortName = translated(item.shortName, translations, name);
    const icon = safeText(item.iconLink || item.img || item.icon || item.imageLink, 500);
    writes.push(db.prepare(
      "INSERT OR IGNORE INTO flea_price_snapshots (mode,item_id,item_name,short_name,icon_url,price,avg24h_price,change48h_percent,observed_at) VALUES (?,?,?,?,?,?,?,?,?)"
    ).bind(mode, id, name, shortName, icon || null, price,
      numberFrom(item, ["avg24hPrice", "avg24h", "avgPrice"]),
      changeFrom(item), now));
  }
  for (let i = 0; i < writes.length; i += 80) {
    await db.batch(writes.slice(i, i + 80));
    inserted += writes.slice(i, i + 80).length;
  }
  return { mode, items: items.length, priced, snapshotsAdded: inserted };
}
async function collect(db) {
  const now = Math.floor(Date.now() / 1000);
  const results = [];
  for (const mode of MODES) results.push(await collectMode(db, mode, now));
  await db.prepare("DELETE FROM flea_price_snapshots WHERE observed_at < ?").bind(now - 7 * 86400).run();
  return { ok: true, collectedAt: now, modes: results, retentionDays: 7 };
}
export async function onRequest({ request, env }) {
  if (!env.GAME_DB) return json({ error: "Flea history database is not connected. The site owner must apply the flea market migration and bind GAME_DB." }, 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  if (request.method === "GET" && path === "/api/flea/history") {
    const mode = url.searchParams.get("mode") || "";
    const itemId = safeText(url.searchParams.get("itemId"), 100);
    if (!MODES.has(mode) || !itemId) return json({ error: "A valid mode and itemId are required." }, 400);
    const result = await env.GAME_DB.prepare(
      "SELECT item_name,short_name,price,observed_at FROM flea_price_snapshots WHERE mode=? AND item_id=? AND observed_at>=? ORDER BY observed_at ASC LIMIT 2500"
    ).bind(mode, itemId, Math.floor(Date.now() / 1000) - 7 * 86400).all();
    return json({ ok: true, history: (result.results || []).map(row => ({ name: row.item_name, shortName: row.short_name, price: row.price, time: row.observed_at * 1000 })) });
  }
  if (request.method === "GET" && path === "/api/flea/analysis") {
    const mode = url.searchParams.get("mode") || "";
    if (!MODES.has(mode)) return json({ error: "A valid mode is required." }, 400);
    const now = Math.floor(Date.now() / 1000);
    const cutoff = now - 86400;
    const result = await env.GAME_DB.prepare(
      "SELECT current.item_id,current.item_name,current.short_name,current.icon_url,current.price AS current_price,current.observed_at AS current_time, COALESCE((SELECT prior.price FROM flea_price_snapshots prior WHERE prior.mode=current.mode AND prior.item_id=current.item_id AND prior.observed_at<=? ORDER BY prior.observed_at DESC LIMIT 1),(SELECT first.price FROM flea_price_snapshots first WHERE first.mode=current.mode AND first.item_id=current.item_id ORDER BY first.observed_at ASC LIMIT 1)) AS prior_price, COALESCE((SELECT prior.observed_at FROM flea_price_snapshots prior WHERE prior.mode=current.mode AND prior.item_id=current.item_id AND prior.observed_at<=? ORDER BY prior.observed_at DESC LIMIT 1),(SELECT first.observed_at FROM flea_price_snapshots first WHERE first.mode=current.mode AND first.item_id=current.item_id ORDER BY first.observed_at ASC LIMIT 1)) AS prior_time FROM flea_price_snapshots current JOIN (SELECT item_id,MAX(observed_at) AS observed_at FROM flea_price_snapshots WHERE mode=? GROUP BY item_id) latest ON latest.item_id=current.item_id AND latest.observed_at=current.observed_at WHERE current.mode=?"
    ).bind(cutoff, cutoff, mode, mode).all();
    const items = (result.results || []).filter(row => Number(row.current_price)>0 && Number(row.prior_price)>0 && Number(row.prior_time)>0 && Number(row.current_time)>Number(row.prior_time))
      .map(row => ({ id: row.item_id, name: row.item_name, shortName: row.short_name, iconUrl: row.icon_url, currentPrice: row.current_price, priorPrice: row.prior_price, change24hPercent: ((Number(row.current_price)-Number(row.prior_price))/Number(row.prior_price))*100, currentTime: row.current_time, priorTime: row.prior_time, comparisonHours: (Number(row.current_time)-Number(row.prior_time))/3600 }));
    const maxCoverageHours = items.reduce((max, item) => Math.max(max, item.comparisonHours), 0);
    return json({ ok: true, mode, items, compared: items.length, maxCoverageHours, fullDayAvailable: maxCoverageHours >= 23.5, cutoff, generatedAt: now });
  }
  if (request.method === "GET" && path === "/api/flea/status") {
    const row = await env.GAME_DB.prepare("SELECT MAX(observed_at) AS latest,COUNT(*) AS snapshots FROM flea_price_snapshots").first();
    return json({ ok: true, latestCollectedAt: row?.latest ? row.latest * 1000 : null, snapshots: row?.snapshots || 0, modes: [...MODES], retentionDays: 7 });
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
