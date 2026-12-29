const SESSION_COOKIE = "tarkov_premium_session";
const STATE_COOKIE = "tarkov_discord_oauth_state";
const SESSION_TTL = 60 * 60;

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64url(value) {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
async function verify(value, signature, secret) {
  if (!secret || !value || !signature) return false;
  const expected = await sign(value, secret);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
function cookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const match = raw.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  try { return match ? decodeURIComponent(match[1]) : ""; } catch { return ""; }
}
function cookieHeader(name, value, maxAge, path = "/", sameSite = "Lax") {
  return name + "=" + encodeURIComponent(value) + "; Path=" + path + "; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=" + sameSite;
}
// OAuth state must survive the round-trip through the Discord app/browser on mobile.
// Use a root-scoped Secure cookie with SameSite=None so the callback can read it
// even when the OAuth hand-off crosses browser/app contexts.
export function clearStateCookie() { return cookieHeader(STATE_COOKIE, "", 0, "/", "None"); }
export function sessionCookie(value, maxAge = SESSION_TTL) { return cookieHeader(SESSION_COOKIE, value, maxAge, "/"); }
export function stateCookie(value) { return cookieHeader(STATE_COOKIE, value, 600, "/", "None"); }
export function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return base64url(data);
}
export function safeReturnPath(value) {
  return typeof value === "string" && value.startsWith("/game-changes/") && !value.startsWith("//") ? value : "/changes.html";
}
export async function makeSession(user, secret) {
  const payload = base64url(new TextEncoder().encode(JSON.stringify({ sub: user.id, username: user.username, exp: Math.floor(Date.now()/1000) + SESSION_TTL, role: "premium" })));
  return payload + "." + await sign(payload, secret);
}
export async function readSession(request, secret) {
  const token = cookie(request, SESSION_COOKIE);
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra || !await verify(payload, signature, secret)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
    if (!data.sub || data.role !== "premium" || !Number.isFinite(data.exp) || data.exp < Math.floor(Date.now()/1000)) return null;
    return data;
  } catch { return null; }
}
export { cookie, SESSION_COOKIE, STATE_COOKIE };
