const OWNER = "harleybrownlie7-collab";
const REPO = "Tarkovinfo";
const BRANCH = "main";
const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
  ["image/avif", ".avif"]
]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequestGet({ env }) {
  const hasUploadKey = typeof env?.TARKOVINFO_UPLOAD_KEY === "string" && env.TARKOVINFO_UPLOAD_KEY.length > 0;
  const hasGithubToken = typeof env?.TARKOVINFO_GITHUB_TOKEN === "string" && env.TARKOVINFO_GITHUB_TOKEN.length > 0;
  return json({
    service: "TarkovInfo image uploader",
    configured: hasUploadKey && hasGithubToken,
    secrets: {
      TARKOVINFO_UPLOAD_KEY: hasUploadKey ? "available" : "missing",
      TARKOVINFO_GITHUB_TOKEN: hasGithubToken ? "available" : "missing"
    }
  }, hasUploadKey && hasGithubToken ? 200 : 503);
}

export async function onRequestPost({ request, env }) {
  const uploadKey = env.TARKOVINFO_UPLOAD_KEY;
  const githubToken = env.TARKOVINFO_GITHUB_TOKEN;
  if (!uploadKey || !githubToken) {
    return json({ error: "Upload service is not configured. Add the two Cloudflare secrets and redeploy." }, 503);
  }

  const auth = request.headers.get("Authorization") || "";
  const suppliedKey = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!suppliedKey || suppliedKey.length !== uploadKey.length) {
    return json({ error: "Unauthorised." }, 401);
  }
  let difference = 0;
  for (let i = 0; i < uploadKey.length; i++) difference |= suppliedKey.charCodeAt(i) ^ uploadKey.charCodeAt(i);
  if (difference !== 0) return json({ error: "Unauthorised." }, 401);

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data")) {
    return json({ error: "Send the image as multipart form data." }, 415);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "The upload form could not be read." }, 400);
  }

  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    return json({ error: "Choose an image file first." }, 400);
  }
  const extension = TYPES.get(file.type);
  if (!extension) return json({ error: "Supported formats: PNG, JPG, WebP, GIF and AVIF." }, 415);
  if (!file.size || file.size > MAX_BYTES) {
    return json({ error: "Images must be between 1 byte and 8 MB." }, 413);
  }

  const requestedName = String(form.get("filename") || file.name || "image").trim();
  const stem = requestedName.replace(/\\.[^.]*$/, "").normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  if (!stem) return json({ error: "Enter a valid filename." }, 400);
  const filename = stem + extension;
  const path = "assets/uploads/" + filename;

  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const content = btoa(binary);

  const githubResponse = await fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + path, {
    method: "PUT",
    headers: {
      "Accept": "application/vnd.github+json",
      "User-Agent": "TarkovInfo-Image-Uploader",
      "Authorization": "Bearer " + githubToken,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: "Add uploaded image: " + filename,
      content,
      branch: BRANCH
    })
  });

  if (githubResponse.status === 409 || githubResponse.status === 422) {
    return json({ error: "That filename already exists. Choose a different filename; existing files are never overwritten." }, 409);
  }
  if (!githubResponse.ok) {
    let githubMessage = "GitHub returned no readable error message.";
    let responseText = "";
    try {
      responseText = await githubResponse.text();
      if (responseText) {
        try {
          const detail = JSON.parse(responseText);
          githubMessage = typeof detail?.message === "string"
            ? detail.message.slice(0, 500)
            : responseText.slice(0, 500);
        } catch {
          githubMessage = responseText.slice(0, 500);
        }
      }
    } catch {}
    return json({
      error: "GitHub rejected the upload (HTTP " + githubResponse.status + ").",
      detail: githubMessage,
      contentType: githubResponse.headers.get("Content-Type") || "",
      rateLimitRemaining: githubResponse.headers.get("X-RateLimit-Remaining") || "",
      requestId: githubResponse.headers.get("X-GitHub-Request-Id") || ""
    }, 502);
  }

  const result = await githubResponse.json();
  return json({
    success: true,
    filename,
    path,
    url: result.content?.html_url || "",
    rawUrl: "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + BRANCH + "/" + path
  }, 201);
}
