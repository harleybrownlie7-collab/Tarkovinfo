import { randomToken, safeReturnPath, stateCookie } from "../../_shared/discord.js";

export async function onRequestGet({ request, env }) {
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_REDIRECT_URI) return new Response("Discord sign-in is not configured yet. The site owner must add the Discord OAuth settings in Cloudflare Pages.", { status: 503 });
  const url = new URL(request.url);
  const state = randomToken();
  const next = safeReturnPath(url.searchParams.get("next"));
  const packed = btoa(JSON.stringify({ state, next }));
  const authorize = new URL("https://discord.com/oauth2/authorize");
  authorize.searchParams.set("client_id", env.DISCORD_CLIENT_ID);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("redirect_uri", env.DISCORD_REDIRECT_URI);
  authorize.searchParams.set("scope", "identify guilds.members.read");
  authorize.searchParams.set("state", state);
  return new Response(null, { status: 302, headers: { Location: authorize.toString(), "Set-Cookie": stateCookie(packed), "Cache-Control": "no-store" } });
}
