export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return response;
  return new HTMLRewriter()
    .on("head", {
      element(element) {
        element.append('<link rel="manifest" href="/manifest.webmanifest"><script src="/pwa.js?v=20261222-update-check-v3" defer></script><script src="/greeting-widget.js?v=20261224-v2" defer></script>', { html: true });
      }
    })
    .transform(response);
}
