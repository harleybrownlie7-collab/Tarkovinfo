// Increment this value only when you want visitors to receive a release notice.
// Ordinary Cloudflare deployments and small fixes will not trigger update prompts.
const RELEASE_VERSION = "tarkovinfo-release-2026-12-25-4";

export async function onRequest() {
  return new Response(JSON.stringify({ version: RELEASE_VERSION }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate"
    }
  });
}
