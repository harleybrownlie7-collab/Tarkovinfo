const KEY = "latest";
const LIMIT = 20;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0"
    }
  });
}

export async function onRequestGet({ env }) {
  if (!env.GREETINGS) return json({ error: "Greetings storage is not configured yet." }, 503);
  try {
    const greetings = await env.GREETINGS.get(KEY, "json");
    return json({ greetings: Array.isArray(greetings) ? greetings.slice(0, LIMIT) : [] });
  } catch {
    return json({ error: "Could not load greetings." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.GREETINGS) return json({ error: "Greetings storage is not configured yet." }, 503);
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Send a username to say hello." }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const username = typeof body?.username === "string"
    ? body.username.replace(/[\u0000-\u001f\u007f]/g, "").trim()
    : "";

  if (!username || [...username].length > 24) {
    return json({ error: "Enter a username between 1 and 24 characters." }, 400);
  }

  try {
    const existing = await env.GREETINGS.get(KEY, "json");
    const greetings = Array.isArray(existing) ? existing : [];
    greetings.unshift({
      username,
      createdAt: new Date().toISOString()
    });
    const latest = greetings.slice(0, LIMIT);
    await env.GREETINGS.put(KEY, JSON.stringify(latest));
    return json({ greetings: latest });
  } catch {
    return json({ error: "Could not save your greeting. Please try again." }, 500);
  }
}
