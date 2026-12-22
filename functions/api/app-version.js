export async function onRequest({ env }) {
  const version = env.CF_PAGES_COMMIT_SHA || env.CF_PAGES_URL || "development";
  return new Response(JSON.stringify({ version }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate"
    }
  });
}
