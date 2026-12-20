import { clearStateCookie, cookie, makeSession, safeReturnPath, sessionCookie, STATE_COOKIE } from "../../_shared/discord.js";

const jsonError = (message, status = 403) => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  let saved;
  try { saved = JSON.parse(atob(cookie(request, STATE_COOKIE))); } catch { return jsonError("Discord sign-in expired. Please try again.", 400); }
  const clear = clearStateCookie();
  if (!code || !state || !saved || saved.state !== state) return new Response("Discord sign-in could not be verified. Please try again.", { status: 400, headers: { "Set-Cookie": clear } });
  const required = ["DISCORD_CLIENT_ID","DISCORD_CLIENT_SECRET","DISCORD_REDIRECT_URI","DISCORD_GUILD_ID","DISCORD_PREMIUM_ROLE_ID","DISCORD_SESSION_SECRET"];
  if (required.some(key => !env[key])) return new Response("Discord access is not fully configured. Please contact the site owner.", { status: 503, headers: { "Set-Cookie": clear } });
  try {
    const form = new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code, redirect_uri: env.DISCORD_REDIRECT_URI });
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
    if (!tokenResponse.ok) return new Response("Discord could not complete sign-in. Please try again.", { status: 401, headers: { "Set-Cookie": clear } });
    const tokenData = await tokenResponse.json();
    const headers = { Authorization: "Bearer " + tokenData.access_token };
    const [userResponse, memberResponse] = await Promise.all([
      fetch("https://discord.com/api/users/@me", { headers }),
      fetch("https://discord.com/api/users/@me/guilds/" + encodeURIComponent(env.DISCORD_GUILD_ID) + "/member", { headers })
    ]);
    if (!userResponse.ok) return new Response("Could not verify your Discord account.", { status: 401, headers: { "Set-Cookie": clear } });
    if (!memberResponse.ok) return new Response("You must join the Escape From Clowns Discord server before accessing early releases.", { status: 403, headers: { "Set-Cookie": clear } });
    const user = await userResponse.json();
    const member = await memberResponse.json();
    if (!Array.isArray(member.roles) || !member.roles.includes(env.DISCORD_PREMIUM_ROLE_ID)) return new Response("Premium member role required. Subscribe in the Escape From Clowns Discord server, then try again.", { status: 403, headers: { "Set-Cookie": clear } });
    const session = await makeSession(user, env.DISCORD_SESSION_SECRET);
    const next = safeReturnPath(saved.next);
    const responseHeaders = new Headers({ Location: next, "Cache-Control": "no-store" });
    responseHeaders.append("Set-Cookie", sessionCookie(session));
    responseHeaders.append("Set-Cookie", clear);
    return new Response(null, { status: 302, headers: responseHeaders });
  } catch {
    return new Response("Discord sign-in encountered an error. Please try again.", { status: 502, headers: { "Set-Cookie": clear } });
  }
}
