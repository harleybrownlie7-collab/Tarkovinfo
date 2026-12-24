const KEY = "latest";
const LIMIT = 20;

// Normalise common number substitutions and punctuation so simple attempts to
// disguise profanity are still caught. Keep matching whole words to reduce
// accidental blocks of ordinary usernames.
const BLOCKED_WORDS = [
  "fuck", "shit", "bitch", "bastard", "asshole", "arsehole", "dickhead",
  "motherfucker", "cunt", "twat", "wanker", "prick", "piss off",
  "nigger", "nigga", "faggot", "retard", "whore", "slut"
];

function containsBlockedLanguage(value) {
  const normalised = value.toLowerCase()
    .normalize("NFKD")
    .replace(/[0-9]/g, digit => ({ "0":"o", "1":"i", "3":"e", "4":"a", "5":"s", "7":"t", "@":"a", "$":"s" })[digit] || digit)
    .replace(/[^a-z]+/g, " ")
    .replace(/(.)\\1{2,}/g, "$1$1")
    .trim();
  return BLOCKED_WORDS.some(word => {
    const target = word.replace(/[^a-z]+/g, " ");
    const escaped = target.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\const LIMIT = 20;
");
    return new RegExp("(^| )" + escaped + "( |$)").test(normalised);
  });
}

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
