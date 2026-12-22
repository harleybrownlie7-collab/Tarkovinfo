export async function onRequest({ env }) {
  const version = env.CF_PAGES_COMMIT_SHA || "tarkovinfo-release-20261222-2329";
  return new Response(JSON.stringify({ version }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate"
    }
  });
}
