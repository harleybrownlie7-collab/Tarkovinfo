const COOKIE = "__Host-tarkov_game_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(data, status = 200, headers = {}) {
  const responseHeaders = new Headers(JSON_HEADERS);
  if (headers instanceof Headers) {
    // Preserve Set-Cookie as separate headers; combining them can make browsers reject the session cookie.
    const cookies = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : null;
    if (cookies && cookies.length) {
      for (const cookie of cookies) responseHeaders.append("Set-Cookie", cookie);
      for (const [key, value] of headers.entries()) {
        if (key.toLowerCase() !== "set-cookie") responseHeaders.append(key, value);
      }
    } else {
      for (const [key, value] of headers.entries()) responseHeaders.append(key, value);
    }
  } else {
    for (const [key, value] of Object.entries(headers || {})) responseHeaders.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}
function fail(message, status = 400) { return json({ error: message }, status); }
function hex(bytes) { return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join(""); }
function randomHex(length = 32) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return hex(bytes);
}
async function digest(value) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt.match(/../g).map(x => parseInt(x, 16))), iterations: 100000 }, key, 256);
  return hex(bits);
}
function cookieValues(request) {
  const raw = request.headers.get("Cookie") || "";
  return raw.split(";").map(part => part.trim()).filter(part => part.startsWith(COOKIE + "="))
    .map(part => {
      try { return decodeURIComponent(part.slice(COOKIE.length + 1)); }
      catch { return ""; }
    }).filter(Boolean);
}
function sessionCookieHeaders(value, maxAge = SESSION_SECONDS) {
  const headers = new Headers();
  headers.append("Set-Cookie", cookieHeader(value, maxAge));
  return headers;
}
function cookieHeader(value, maxAge = SESSION_SECONDS) {
  return COOKIE + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Lax";
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
async function body(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(length) && length > 140000) throw Object.assign(new Error("Request is too large."), { status: 413 });
  // Content-Length is optional for streamed/chunked requests, so enforce the limit
  // against the actual UTF-8 body as well rather than trusting the header alone.
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 140000) throw Object.assign(new Error("Request is too large."), { status: 413 });
  try { return JSON.parse(raw); }
  catch { throw new Error("Request body must contain valid JSON."); }
}
async function currentUser(request, env) {
  const tokens = cookieValues(request);
  if (!tokens.length) return null;
  const now = Math.floor(Date.now() / 1000);
  for (const token of tokens) {
    const tokenHash = await digest(token);
    const row = await env.GAME_DB.prepare(
      "SELECT u.id, u.username FROM game_sessions s JOIN game_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? LIMIT 1"
    ).bind(tokenHash, now).first();
    if (row) return row;
  }
  return null;
}
async function newSession(userId, env) {
  const token = randomHex(32);
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  await env.GAME_DB.prepare("INSERT INTO game_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)")
    .bind(await digest(token), userId, expires, Math.floor(Date.now() / 1000)).run();
  return token;
}
async function rateLimited(request, env, username) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = await digest(String(username).toLowerCase() + "|" + ip);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.GAME_DB.prepare("SELECT attempts,window_start FROM game_auth_limits WHERE rate_key=?").bind(key).first();
  if (row && now - row.window_start < 900 && row.attempts >= 10) return true;
  if (row && now - row.window_start < 900) {
    await env.GAME_DB.prepare("UPDATE game_auth_limits SET attempts=attempts+1 WHERE rate_key=?").bind(key).run();
  } else {
    await env.GAME_DB.prepare("INSERT INTO game_auth_limits (rate_key,attempts,window_start) VALUES (?,1,?) ON CONFLICT(rate_key) DO UPDATE SET attempts=1,window_start=excluded.window_start").bind(key, now).run();
  }
  return false;
}
function validateState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  if (!Array.isArray(state.inventory) || !Array.isArray(state.stash) || !Array.isArray(state.quests) || !state.reputation || typeof state.scene !== "string") return false;
  if (state.inventory.length > 500 || state.stash.length > 3000 || state.quests.length > 500) return false;
  return true;
}
export async function onRequest(context) {
  const { request, env } = context;
  if (!env.GAME_DB) return fail("The game database is not connected yet. The site owner must add the GAME_DB D1 binding in Cloudflare Pages.", 503);
  const path = new URL(request.url).pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": new URL(request.url).origin, "Access-Control-Allow-Credentials": "true", "Vary": "Origin" } });
  if (["POST", "PUT", "DELETE"].includes(method) && !sameOrigin(request)) return fail("Cross-site requests are not allowed.", 403);

  try {
    if (path === "/api/game/register" && method === "POST") {
      const input = await body(request);
      const username = String(input.username || "").trim();
      const password = String(input.password || "");
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail("Username must be 3–20 characters using letters, numbers or underscores.");
      if (password.length < 12 || password.length > 128) return fail("Password must be at least 12 characters.");
      if (await rateLimited(request, env, username)) return fail("Too many account attempts. Try again in 15 minutes.", 429);
      const exists = await env.GAME_DB.prepare("SELECT id FROM game_users WHERE username=? COLLATE NOCASE").bind(username).first();
      if (exists) return fail("That username is already taken.", 409);
      const id = randomHex(16), salt = randomHex(16);
      const hash = await passwordHash(password, salt);
      await env.GAME_DB.prepare("INSERT INTO game_users (id,username,password_hash,password_salt,created_at) VALUES (?,?,?,?,?)")
        .bind(id, username, hash, salt, Math.floor(Date.now() / 1000)).run();
      const token = await newSession(id, env);
      return json({ ok: true, username }, 201, sessionCookieHeaders(token));
    }

    if (path === "/api/game/login" && method === "POST") {
      const input = await body(request);
      const username = String(input.username || "").trim();
      const password = String(input.password || "");
      if (username.length > 40 || password.length > 128) return fail("Invalid username or password.", 401);
      if (await rateLimited(request, env, username)) return fail("Too many sign-in attempts. Try again in 15 minutes.", 429);
      const row = await env.GAME_DB.prepare("SELECT id,username,password_hash,password_salt FROM game_users WHERE username=? COLLATE NOCASE").bind(username).first();
      if (!row || await passwordHash(password, row.password_salt) !== row.password_hash) return fail("Incorrect username or password.", 401);
      const token = await newSession(row.id, env);
      return json({ ok: true, username: row.username }, 200, sessionCookieHeaders(token));
    }

    if (path === "/api/game/logout" && method === "POST") {
      for (const token of cookieValues(request)) {
        await env.GAME_DB.prepare("DELETE FROM game_sessions WHERE token_hash=?").bind(await digest(token)).run();
      }
      return json({ ok: true }, 200, sessionCookieHeaders("", 0));
    }

    const user = await currentUser(request, env);
    if (!user) return fail("Please sign in to access your campaign.", 401);

    if (path === "/api/game/me" && method === "GET") return json({ ok: true, username: user.username });

    if (path === "/api/game/state" && method === "GET") {
      const row = await env.GAME_DB.prepare("SELECT state_json,updated_at FROM game_saves WHERE user_id=?").bind(user.id).first();
      if (!row) return json({ ok: true, exists: false, state: null });
      let state;
      try { state = JSON.parse(row.state_json); } catch { return fail("Your saved campaign could not be read.", 500); }
      return json({ ok: true, exists: true, state, updatedAt: row.updated_at });
    }

    if (path === "/api/game/state" && method === "DELETE") {
      await env.GAME_DB.prepare("DELETE FROM game_saves WHERE user_id=?").bind(user.id).run();
      return json({ ok: true, deleted: true });
    }

    if (path === "/api/game/state" && method === "PUT") {
      const input = await body(request);
      const state = input.state;
      if (!validateState(state)) return fail("The campaign save is not valid.");
      const serialized = JSON.stringify(state);
      if (serialized.length > 120000) return fail("Your campaign save is too large.");
      const now = Math.floor(Date.now() / 1000);
      await env.GAME_DB.prepare(
        "INSERT INTO game_saves (user_id,state_json,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
      ).bind(user.id, serialized, now).run();
      return json({ ok: true, updatedAt: now });
    }

    return fail("Game API route not found.", 404);
  } catch (error) {
    return fail("Game service error: " + (error && error.message ? error.message : "unknown error"), error && error.status ? error.status : 500);
  }
}
