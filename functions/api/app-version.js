// Cloudflare Pages exposes the commit SHA for the deployed build.
// Using it as the release identifier means every successful deployment,
// including small fixes and content updates, triggers the in-app refresh notice.
export async function onRequest({ env }) {
  const version = String(env?.CF_PAGES_COMMIT_SHA || env?.CF_PAGES_URL || "tarkovinfo-release-unavailable");

  return new Response(JSON.stringify({ version }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"
    }
  });
}
