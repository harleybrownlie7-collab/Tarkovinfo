import { readSession } from "../_shared/discord.js";

const EARLY_ACCESS_SECONDS = 12 * 60 * 60;

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const protectedFeeds = new Set([
    "/data/tarkov-game-changes.json",
    "/data/local-game-file-changes.json"
  ]);
  if (!protectedFeeds.has(url.pathname)) return context.next();

  const response = await context.next();
  if (!response || !response.ok) return response;

  // Premium subscribers can see the complete feed immediately.
  const session = await readSession(request, env.DISCORD_SESSION_SECRET);
  if (session) return response;

  try {
    const feed = await response.json();
    const now = Date.now() / 1000;
    const changes = Array.isArray(feed.changes) ? feed.changes : [];
    const publicChanges = changes.filter(change => {
      const detectedAt = Number(change.time);
      return Number.isFinite(detectedAt) && detectedAt > 0 &&
        now - detectedAt >= EARLY_ACCESS_SECONDS;
    });
    const headers = new Headers(response.headers);
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "private, no-store, max-age=0");
    headers.delete("Content-Length");
    headers.delete("ETag");
    headers.set("Vary", "Cookie");
    return new Response(JSON.stringify({ ...feed, changes: publicChanges }), {
      status: 200,
      headers
    });
  } catch {
    // Fail closed: do not expose the unfiltered static feed if filtering fails.
    return new Response(JSON.stringify({ changes: [], error: "Change feed temporarily unavailable." }), {
      status: 503,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Cookie" }
    });
  }
}
