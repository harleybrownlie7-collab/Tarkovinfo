export async function onRequest() {
  const upstream = "https://rsshub.app/twitter/user/tarkov";
  try {
    const response = await fetch(upstream, {
      headers: { "Accept": "application/rss+xml, application/xml, text/xml" },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) {
      return new Response("The public feed provider returned HTTP " + response.status, {
        status: 502,
        headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
      });
    }
    const xml = await response.text();
    if (!xml.includes("<rss") && !xml.includes("<feed")) {
      return new Response("The feed provider did not return a valid RSS or Atom feed.", {
        status: 502,
        headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
      });
    }
    return new Response(xml, {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300, s-maxage=300",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (error) {
    return new Response("Unable to retrieve the public X feed: " + error.message, {
      status: 502,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}
