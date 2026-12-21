export async function onRequestGet() {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const upstream = await fetch("https://json.tarkov.dev/regular/items", {
      headers: { "Accept": "application/json" },
      cf: { cacheTtl: 86400, cacheEverything: true }
    });
    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: "Tarkov item catalogue returned HTTP " + upstream.status }), { status: 502, headers });
    }
    const payload = await upstream.json();
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : Object.values(payload || {});
    const items = [];
    for (const item of rows) {
      if (!item || typeof item !== "object") continue;
      const id = item.id || item._id;
      const image = item.iconLink || item.iconLinkFallback || item.gridImageLink || item.baseImageLink || item.imageLink || (id ? "https://assets.tarkov.dev/" + id + "-icon.webp" : "");
      if (!image) continue;
      items.push({
        id: id || "",
        name: item.name || "",
        normalizedName: item.normalizedName || "",
        shortName: item.shortName || "",
        image
      });
    }
    return new Response(JSON.stringify({ count: items.length, items }), { status: 200, headers });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Unable to load Tarkov item catalogue", detail: String(error?.message || error) }), { status: 502, headers });
  }
}
