import { readSession } from "../_shared/discord.js";

function lockedPage(path) {
  const next = encodeURIComponent(path);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0f0c12"><title>Premium Early Access | TARKOV INFO</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:radial-gradient(ellipse at 50% -20%,#392d43 0,#0d0a10 65%);color:#e9e3ee;font:15px/1.55 "Segoe UI",Arial,sans-serif}.card{width:min(560px,100%);padding:30px;background:#19131f;border:1px solid #59436d;border-radius:8px;text-align:center;box-shadow:0 18px 60px #0008}.crown{font-size:34px}.eyebrow{color:#bf8bed;font-size:11px;font-weight:850;letter-spacing:2px}.card h1{margin:9px 0 12px;font-size:30px}.card p{color:#b9afc2}.btn{display:inline-block;margin:12px 5px 0;padding:11px 16px;border:1px solid #8b62a8;border-radius:4px;background:#352342;color:#fff;text-decoration:none;font-weight:800}.back{color:#c7b6d3;text-decoration:none;font-size:12px}</style></head><body><main class="card"><div class="crown">♛</div><div class="eyebrow">TARKOV INFO · 12-HOUR EARLY ACCESS</div><h1>Premium member access</h1><p>This newly detected game change is currently available to <strong>Premium member</strong> subscribers in the Escape From Clowns Discord.</p><p>It will automatically become public 12 hours after it was detected.</p><a class="btn" href="/api/discord/login?next=${next}">CONTINUE WITH DISCORD</a><p><a class="back" href="/changes.html">← Back to public Game Changes</a></p></main></body></html>`;
}
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/game-changes\/(\d{9,})-/);
  if (!match) return context.next();
  const detectedAt = Number(match[1]);
  if (!Number.isFinite(detectedAt) || Date.now()/1000 - detectedAt >= 12*60*60) {
    const response = await context.next();
    if (!response || !response.headers.get("content-type")?.includes("text/html")) return response;
    let html = await response.text();
    const colours = {
      "#0f0c12":"#080d08","#392d43":"#172315","#0d0a10":"#080d08",
      "#e9e3ee":"#f5f7f3","#d5b0f5":"#d9ffd0","#59436d":"#28651c",
      "#bf8bed":"#65ff35","#1d1722":"#151d14","#141017":"#0b100b",
      "#3e3446":"#286b1d","#614b75":"#28651c","#100d14":"#080d08",
      "#332a3b":"#1c2b18","#9e94a6":"#aeb7aa"
    };
    for (const [from,to] of Object.entries(colours)) html = html.split(from).join(to);
    return new Response(html,{status:response.status,statusText:response.statusText,headers:response.headers});
  }
  const session = await readSession(request, env.DISCORD_SESSION_SECRET);
  if (session) return context.next();
  return new Response(lockedPage(url.pathname), { status: 401, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie" } });
}
