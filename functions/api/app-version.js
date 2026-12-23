export async function onRequest({ env }) {
  const version = "tarkovinfo-green-release-2";
  return new Response(JSON.stringify({ version }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate"
    }
  });
}
