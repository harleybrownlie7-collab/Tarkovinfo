(() => {
  const keyInput = document.getElementById("upload-key");
  const fileInput = document.getElementById("upload-file");
  const button = document.getElementById("upload-button");
  const status = document.getElementById("upload-status");

  button.addEventListener("click", async () => {
    const key = keyInput.value.trim();
    const files = [...(fileInput.files || [])];
    if (!key) { status.textContent = "Enter the upload key."; return; }
    if (!files.length) { status.textContent = "Choose at least one image."; return; }

    button.disabled = true;
    status.textContent = "Uploading " + files.length + " image(s)…";
    const results = [];
    for (const file of files) {
      const data = new FormData();
      data.append("file", file);
      data.append("filename", file.name);
      try {
        const response = await fetch("/api/admin/upload", {
          method: "POST",
          headers: { "Authorization": "Bearer " + key },
          body: data
        });
        const result = await response.json();
        results.push(response.ok
          ? "✓ " + result.filename + " — " + result.rawUrl
          : "✕ " + file.name + " — " + (result.error || "Upload failed.") +
            (result.detail ? " Details: " + result.detail : ""));
      } catch {
        results.push("✕ " + file.name + " — Network error.");
      }
      status.textContent = results.join("\n");
      status.style.whiteSpace = "pre-wrap";
    }
    button.disabled = false;
    keyInput.value = "";
    status.textContent += "\nFinished. The key field has been cleared.";
  });
})();
