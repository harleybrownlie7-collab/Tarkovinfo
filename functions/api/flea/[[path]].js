const MODES = new Set(["pve", "regular", "pvp-season"]);
const UPSTREAM = "https://json.tarkov.dev/";
const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600"
};

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...HEADERS, ...headers }
  });
}

function safeText(value, max = 100) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

async function upstreamJson(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort("Tarkov.dev request timed out"), 12000);
  try {
    const response = await fetch(UPSTREAM + path, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) {
      throw new Error("Tarkov.dev returned HTTP " + response.status + " for " + path);
    }
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Tarkov.dev request timed out after 12 seconds");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function historyRows(payload) {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.prices)) return data.prices;
  if (Array.isArray(data?.history)) return data.history;
  if (data && typeof data === "object") {
    return Object.values(data).filter(value => value && typeof value === "object");
  }
  return [];
}

function toMillis(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value < 100000000000 ? value * 1000 : value;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeHistory(payload) {
  const history = historyRows(payload).map(point => {
    const time = toMillis(point.timestamp ?? point.observedAt ?? point.time ?? point.date);
    const lowest = Number(point.priceMin ?? point.lowestPrice ?? point.minPrice);
    const average = Number(point.price ?? point.averagePrice ?? point.avgPrice);
    const price = Number.isFinite(lowest) && lowest > 0
      ? lowest
      : Number.isFinite(average) && average > 0 ? average : null;
    if (!time || !price) return null;
    return {
      price,
      averagePrice: Number.isFinite(average) && average > 0 ? average : null,
      offerCount: Number.isFinite(Number(point.offerCount)) ? Number(point.offerCount) : null,
      time
    };
  }).filter(Boolean).sort((a, b) => a.time - b.time);

  return history;
}

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (request.method === "GET" && path === "/api/flea/items") {
    const mode = url.searchParams.get("mode") || "";
    const language = url.searchParams.get("language") || "base";
    if (!MODES.has(mode) || !["base", "en"].includes(language)) {
      return json({ ok: false, error: "A valid game mode and language are required." }, 400, {
        "Cache-Control": "no-store"
      });
    }
    try {
      if (language === "en") {
        // Tarkov.dev's *_en endpoint is a translation dictionary, not an item
        // catalogue. Fetch both resources and resolve the item's display names.
        const [basePayload, dictionaryPayload] = await Promise.all([
          upstreamJson(mode + "/items"),
          upstreamJson(mode + "/items_en")
        ]);
        const baseData = basePayload?.data ?? basePayload;
        const dictionary = dictionaryPayload?.data ?? dictionaryPayload;
        const records = Array.isArray(baseData)
          ? baseData
          : Object.values(baseData?.items ?? baseData ?? {});
        const translations = dictionary && typeof dictionary === "object" ? dictionary : {};
        const items = records.filter(item => item && typeof item === "object").map(item => {
          const copy = { ...item };
          for (const field of ["name", "shortName", "description"]) {
            const value = copy[field];
            if (typeof value === "string" && translations[value]) copy[field] = translations[value];
          }
          return copy;
        });
        return json({ items, source: "tarkov.dev", mode, language: "en" }, 200);
      }
      const payload = await upstreamJson(mode + "/items");
      return json(payload, 200, {
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600"
      });
    } catch (error) {
      return json({
        ok: false,
        error: safeText(error?.message || error, 300)
      }, 502, { "Cache-Control": "public, max-age=30, s-maxage=30" });
    }
  }

  if (request.method === "GET" && path === "/api/flea/maps") {
    const mode = url.searchParams.get("mode") || "";
    if (!MODES.has(mode)) {
      return json({ ok: false, error: "A valid game mode is required." }, 400, {
        "Cache-Control": "no-store"
      });
    }
    try {
      const payload = await upstreamJson(mode + "/maps");
      return json(payload, 200, {
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600"
      });
    } catch (error) {
      return json({
        ok: false,
        error: safeText(error?.message || error, 300)
      }, 502, { "Cache-Control": "public, max-age=30, s-maxage=30" });
    }
  }

  if (request.method === "GET" && path === "/api/flea/history") {
    const mode = url.searchParams.get("mode") || "";
    const itemId = safeText(url.searchParams.get("itemId"), 100);

    if (!MODES.has(mode) || !/^[a-f0-9]{24}$/i.test(itemId)) {
      return json({ ok: false, error: "A valid game mode and 24-character itemId are required." }, 400, {
        "Cache-Control": "no-store"
      });
    }

    try {
      const payload = await upstreamJson(mode + "/prices/" + itemId);
      const history = normalizeHistory(payload);
      return json({
        ok: true,
        source: "tarkov.dev",
        mode,
        itemId,
        history
      });
    } catch (error) {
      return json({
        ok: false,
        source: "tarkov.dev",
        error: safeText(error?.message || error, 300)
      }, 502, { "Cache-Control": "public, max-age=30, s-maxage=30" });
    }
  }

  if (request.method === "GET" && path === "/api/flea/status") {
    return json({
      ok: true,
      source: "tarkov.dev JSON API",
      databaseRequired: false,
      historyProvider: "tarkov.dev",
      modes: [...MODES]
    });
  }

  if (request.method === "POST" && path === "/api/flea/collect") {
    return json({
      ok: false,
      error: "The scheduled D1 collector has been retired. Price history is now read from tarkov.dev."
    }, 410, { "Cache-Control": "no-store" });
  }

  return json({ ok: false, error: "Flea API route not found." }, 404, {
    "Cache-Control": "no-store"
  });
}
