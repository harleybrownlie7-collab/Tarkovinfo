/* TarkovInfo all-time visitor counter.
   Counts one visit per browser profile, across all pages, using a shared public counter. */
(() => {
  const COUNTER_KEY = "tarkovinfo_all_time_unique_visitors_20261220";
  const STORAGE_KEY = "tarkovinfo_visit_counted_this_session_v1";
  const API = "https://countapi.mileshilliard.com/api/v1";
  const output = document.getElementById("visitor-count");

  const show = value => {
    if (!output) return;
    const count = Number(value);
    output.textContent = Number.isFinite(count) ? count.toLocaleString() : "—";
  };

  async function run() {
    let counted = false;
    try { counted = sessionStorage.getItem(STORAGE_KEY) === "1"; } catch (_) {}
    const endpoint = counted ? "get" : "hit";
    const response = await fetch(API + "/" + endpoint + "/" + COUNTER_KEY, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) throw new Error("Counter service HTTP " + response.status);
    const data = await response.json();
    const value = Number(data.value);
    if (!Number.isFinite(value)) throw new Error("Counter response did not contain a number");
    if (!counted) {
      try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch (_) {}
    }
    show(value);
  }

  run().catch(error => {
    console.warn("TarkovInfo visitor counter unavailable:", error);
    show("—");
  });
})();
