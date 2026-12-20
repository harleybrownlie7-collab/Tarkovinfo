import { sessionCookie } from "../../_shared/discord.js";
export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next");
  const safe = typeof next === "string" && next.startsWith("/game-changes/") && !next.startsWith("//") ? next : "/changes.html";
  return new Response(null, { status: 302, headers: { Location: safe, "Set-Cookie": sessionCookie("", 0), "Cache-Control": "no-store" } });
}
