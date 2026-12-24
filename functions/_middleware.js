export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return response;

  const pathname = new URL(context.request.url).pathname;
  const isHomePage = pathname === "/" || pathname === "/index.html";
  return new HTMLRewriter()
    .on("head", {
      element(element) {
        const pwa = '<link rel="manifest" href="/manifest.webmanifest"><script src="/pwa.js?v=20261222-update-check-v3" defer></script>';
        const greeting = isHomePage ? '<script src="/greeting-widget.js?v=deterministic-layout-20261224" defer></script>' : '';
        element.append(pwa + greeting, { html: true });
      }
    })
    .transform(response);
}
