const SOURCE_URL = "https://www.trelvic.com/en/tarkov/cultist-circle/recipes";

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function cellText(html) {
  return decodeHtml(String(html || "")
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " "))
    .trim();
}

function cellItems(html) {
  const links = [...String(html || "").matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)]
    .map(match => cellText(match[1]))
    .filter(Boolean);
  const values = links.length ? links : [cellText(html)];
  return values.map(value => {
    const match = value.match(/^(.*?)\s*[×x]\s*(\d+)$/i);
    return match ? match[2] + "x " + match[1].trim() : value;
  }).filter(Boolean);
}

export async function onRequestGet() {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=900",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const upstream = await fetch(SOURCE_URL, {
      headers: { "Accept": "text/html", "User-Agent": "TarkovInfo recipe sync" },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!upstream.ok) {
      return new Response(JSON.stringify({ success: false, error: "Recipe source returned HTTP " + upstream.status }), { status: 502, headers });
    }
    const html = await upstream.text();
    const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    const recipes = [];
    for (const match of rows) {
      const cells = [...match[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x => x[1]);
      if (cells.length < 4) continue;
      const requiredItems = cellItems(cells[0]);
      const rewards = cellItems(cells[2]);
      const duration = cellText(cells[1]);
      const conditions = cellText(cells[3]);
      if (!requiredItems.length || !rewards.length || !duration) continue;
      recipes.push({
        requiredItems,
        rewards,
        outcomes: [],
        craftingTime: duration,
        modeRestriction: /season only/i.test(conditions) ? "season-only" : /\bpvp\b/i.test(conditions) ? "pvp-only" : "all-modes",
        isRepeatable: /repeatable/i.test(conditions),
        source: "Trelvic"
      });
    }
    if (!recipes.length) {
      return new Response(JSON.stringify({ success: false, error: "Could not parse recipe table from source" }), { status: 502, headers });
    }
    return new Response(JSON.stringify({
      success: true,
      source: "Trelvic",
      sourceUrl: SOURCE_URL,
      fetchedAt: new Date().toISOString(),
      total: recipes.length,
      recipes,
      expired: []
    }), { status: 200, headers });
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: "Recipe sync failed", detail: String(error?.message || error) }), { status: 502, headers });
  }
}
