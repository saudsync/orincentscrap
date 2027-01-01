(() => {
  const root = document.documentElement;
  try { const saved = localStorage.getItem("theme"); if (saved) root.dataset.theme = saved; } catch {}
  addEventListener("DOMContentLoaded", () => {
    document.getElementById("theme").onclick = () => {
      const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
      root.dataset.theme = dark ? "light" : "dark";
      try { localStorage.setItem("theme", root.dataset.theme); } catch {}
    };
    // Show the extra platforms only when the Worker says its server is switched on.
    if (typeof WORKER_URL !== "undefined" && document.querySelector("[data-server],[data-server-off]")) {
      fetch(`${WORKER_URL}/api/platforms`).then(r => r.json()).then(d => {
        if (!d.server) return;
        document.querySelectorAll("[data-server]").forEach(e => e.hidden = false);
        document.querySelectorAll("[data-server-off]").forEach(e => e.hidden = true);
      }).catch(() => {});
    }
  });
})();
