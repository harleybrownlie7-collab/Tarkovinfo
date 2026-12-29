import { readSession } from "../_shared/discord.js";

function lockedPage(path) {
  const next = encodeURIComponent(path);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080d08"><title>Premium Early Access | TARKOV INFO</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:radial-gradient(ellipse at 50% -20%,#172315 0,#080d08 65%);color:#f5f7f3;font:15px/1.55 "Segoe UI",Arial,sans-serif}.card{width:min(560px,100%);padding:30px;background:#101810;border:1px solid #28651c;border-radius:8px;text-align:center;box-shadow:0 18px 60px #0008}.crown{font-size:34px}.eyebrow{color:#65ff35;font-size:11px;font-weight:850;letter-spacing:2px}.card h1{margin:9px 0 12px;font-size:30px}.card p{color:#c3c9c0}.btn{display:inline-block;margin:12px 5px 0;padding:11px 16px;border:1px solid #347d24;border-radius:4px;background:#172315;color:#fff;text-decoration:none;font-weight:800}.back{color:#d9ffd0;text-decoration:none;font-size:12px}</style></head><body><main class="card"><div class="crown">♛</div><div class="eyebrow">TARKOV INFO · 12-HOUR EARLY ACCESS</div><h1>Premium member access</h1><p>This newly detected game change is currently available to <strong>Premium member</strong> subscribers in the Escape From Clowns Discord.</p><p>It will automatically become public 12 hours after it was detected.</p><a class="btn" href="/api/discord/login?next=${next}">CONTINUE WITH DISCORD</a><p><a class="back" href="/changes.html">← Back to public Game Changes</a></p></main></body></html>`;
}
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const match = url.pathname.match(/^\\/game-changes\\/(?:batch-)?(\\d{9,})(?:-|\\.html)/);
  if (!match) return context.next();
  const detectedAt = Number(match[1]);
  if (!Number.isFinite(detectedAt) || Date.now()/1000 - detectedAt >= 12*60*60) {
    const response = await context.next();
    if (!response || !response.headers.get("content-type")?.includes("text/html")) return response;
    let html = await response.text();
    const colours = {
      "#080d08":"#080d08","#172315":"#172315","#080d08":"#080d08",
      "#f5f7f3":"#f5f7f3","#d9ffd0":"#d9ffd0","#28651c":"#28651c",
      "#65ff35":"#65ff35","#151d14":"#151d14","#0b100b":"#0b100b",
      "#286b1d":"#286b1d","#28651c":"#28651c","#080d08":"#080d08",
      "#1c2b18":"#1c2b18","#aeb7aa":"#aeb7aa"
    };
    for (const [from,to] of Object.entries(colours)) html = html.split(from).join(to);
    const headers = new Headers(response.headers);
    headers.delete("content-length"); headers.delete("content-encoding"); headers.delete("etag");
    return new Response(html,{status:response.status,statusText:response.statusText,headers});
  }
  const session = await readSession(request, env.DISCORD_SESSION_SECRET);
  if (session) return context.next();
  return new Response(lockedPage(url.pathname), { status: 401, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie" } });
}
