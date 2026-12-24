(() => {
  const buildEl = document.getElementById("tarkov-current-build");
  const seasonEl = document.getElementById("tarkov-current-season");
  const targetEl = document.getElementById("tarkov-season-target");
  if (!buildEl || !seasonEl || !targetEl) return;

  async function refreshTarkovStatus() {
    try {
      const response = await fetch("/data/tarkov-status.json?ts=" + Date.now(), { cache: "no-store" });
      if (!response.ok) throw new Error("Status feed returned " + response.status);
      const data = await response.json();

      if (data.build) buildEl.textContent = data.build;
      if (data.season_name) seasonEl.textContent = data.season_name;

      if (data.season_state === "active") {
        targetEl.textContent = "CURRENTLY LIVE";
        targetEl.classList.add("is-live");
      } else if (data.season_target_date) {
        const date = new Date(data.season_target_date + "T12:00:00Z");
        const formatted = new Intl.DateTimeFormat("en-GB", {
          day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
        }).format(date);
        targetEl.textContent = "Targeted start: " + formatted + " · Tentative";
        targetEl.classList.remove("is-live");
      } else {
        targetEl.textContent = data.season_note || "Awaiting official season update";
        targetEl.classList.remove("is-live");
      }
    } catch (error) {
      console.warn("Could not refresh Tarkov homepage status; keeping cached display.", error);
    }
  }

  refreshTarkovStatus();
  window.setInterval(refreshTarkovStatus, 12 * 60 * 60 * 1000);
})();
