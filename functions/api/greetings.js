const KEY = "latest";
const LIMIT = 20;
const ALLOWED_EMOJIS = new Set(["😊","🫡","🎯","💀","🔥","🪖","🔫","🛡️","☢️","🚁","💚","😂"]);
const ALLOWED_PHRASES = new Set(["Say hello!","Salute!","Cheeki Breeki!","Hold your fire!","Friendly PMC here!","Another day, another raid!","Loot goblin reporting in!","Where is my Salewa?","Scav run time!","Kappa secured!","Rat attack!","Still alive!","Welcome to Tarkov!"]);

// Whole-word checks help avoid blocking harmless usernames accidentally.
const BLOCKED_WORDS = [
  "fuck", "shit", "bitch", "bastard", "asshole", "arsehole", "dickhead",
  "motherfucker", "cunt", "twat", "wanker", "prick", "piss off",
  "nigger", "nigga", "faggot", "retard", "whore", "slut"
];

function containsBlockedLanguage(value) {
  const normalised = value.toLowerCase()
    .normalize("NFKD")
    .replace(/[013457@$]/g, char => ({
      "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s"
    })[char])
    .replace(/[^a-z]+/g, " ")
    .replace(/([a-z])\\1{2,}/g, "$1$1")
    .trim();
  const padded = " " + normalised + " ";
  return BLOCKED_WORDS.some(word => padded.includes(" " + word + " "));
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
    ? body.username.replace(/[\\u0000-\\u001f\\u007f]/g, "").trim()
    : "";

  if (!username || [...username].length > 24) {
    return json({ error: "Enter a username between 1 and 24 characters." }, 400);
  }
  if (containsBlockedLanguage(username)) {
    return json({ error: "Please choose a different username. Profanity and abusive language are not allowed." }, 400);
  }

  const emoji = ALLOWED_EMOJIS.has(body?.emoji) ? body.emoji : "😊";
  const phrase = ALLOWED_PHRASES.has(body?.phrase) ? body.phrase : "Say hello!";

  const visitorId = request.headers.get("X-Greeting-Visitor") || "";
  if (!/^[a-f0-9-]{36}$/i.test(visitorId)) {
    return json({ error: "Please refresh the page and try again." }, 400);
  }

  try {
    const cooldownKey = "cooldown:" + visitorId;
    const lastSent = await env.GREETINGS.get(cooldownKey);
    if (lastSent) {
      const remaining = Math.max(1, 43200 - Math.floor((Date.now() - Number(lastSent)) / 1000));
      return json({
        error: "You've already said hello from this browser. Please try again in " + Math.ceil(remaining / 3600) + " hours.",
        retryAfterSeconds: remaining
      }, 429);
    }

    const existing = await env.GREETINGS.get(KEY, "json");
    const greetings = Array.isArray(existing) ? existing : [];
    greetings.unshift({ username, emoji, phrase, createdAt: new Date().toISOString() });
    const latest = greetings.slice(0, LIMIT);
    await env.GREETINGS.put(KEY, JSON.stringify(latest));
    await env.GREETINGS.put(cooldownKey, String(Date.now()), { expirationTtl: 43200 });
    return json({ greetings: latest });
  } catch {
    return json({ error: "Could not save your greeting. Please try again." }, 500);
  }
}
