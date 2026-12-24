export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const mode = requestUrl.searchParams.get('mode') === 'regular' ? 'regular' : 'pve';
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=600",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const [itemsResponse, translationsResponse] = await Promise.all([
      fetch("https://json.tarkov.dev/"+mode+"/items", {
        headers: { "Accept": "application/json" },
        cf: { cacheTtl: 1800, cacheEverything: true }
      }),
      fetch("https://json.tarkov.dev/"+mode+"/items_en", {
        headers: { "Accept": "application/json" },
        cf: { cacheTtl: 1800, cacheEverything: true }
      })
    ]);
    if (!itemsResponse.ok) {
      return new Response(JSON.stringify({ error: "Tarkov item catalogue returned HTTP " + itemsResponse.status }), { status: 502, headers });
    }
    const payload = await itemsResponse.json();
    const translationPayload = translationsResponse.ok ? await translationsResponse.json() : {};
    const translations = translationPayload?.data || translationPayload?.translations || translationPayload || {};
    // Tarkov.dev wraps the catalogue as { data: { items: {...}, itemCategories: {...} } }.
    // Select the actual items collection; iterating over data itself creates one bogus "items" record.
    const data = payload?.data || payload;
    const collection = data?.items || payload?.items || data;
    const entries = Array.isArray(collection)
      ? collection.map((item, index) => [String(index), item])
      : Object.entries(collection || {});
    const resolve = value => {
      if (typeof value !== "string") return "";
      return translations[value] || value;
    };
    const items = [];
    for (const [entryId, item] of entries) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const id = item.id || item._id || entryId;
      // Recipe cards need the complete inspect render (especially full weapons), not the cropped grid/icon tile.
      const image = item.inspectImageLink || item.imageLink || item.image512pxLink ||
        item.baseImageLink || item.gridImageLink || item.iconLink || item.iconLinkFallback ||
        (id ? "https://assets.tarkov.dev/" + id + "-icon.webp" : "");
      
      const name = resolve(item.name) || resolve(id + " Name") || item.normalizedName || "";
      const shortName = resolve(item.shortName) || resolve(id + " ShortName") || "";
      items.push({ id: id || "", name, normalizedName: item.normalizedName || "", shortName, image, width: Number(item.width) || 0, height: Number(item.height) || 0 });
    }
    if (!items.length) {
      return new Response(JSON.stringify({
        error: "Tarkov item catalogue contained no usable image records",
        detail: "The upstream response shape or image fields have changed."
      }), { status: 502, headers });
    }
    return new Response(JSON.stringify({ count: items.length, items }), { status: 200, headers });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Unable to load Tarkov item catalogue", detail: String(error?.message || error) }), { status: 502, headers });
  }
}
