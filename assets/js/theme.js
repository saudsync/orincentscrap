(() => {
  const root = document.documentElement;
  // Light unless the visitor has chosen dark with the theme button.
  try { if (localStorage.getItem("theme") === "dark") root.dataset.theme = "dark"; } catch {}
  addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);
    $("theme").onclick = () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch {}
    };
    const drawer = $("drawer");
    $("menu").onclick = () => drawer.showModal();
    $("close").onclick = () => drawer.close();
    drawer.onclick = e => { if (e.target === drawer) drawer.close(); };
    matchMedia("(min-width: 961px)").addEventListener("change", e => { if (e.matches) drawer.close(); });
    $("share").onclick = async () => {
      const url = "https://orincentscrap.sbs/";
      try {
        if (navigator.share) await navigator.share({ title: "Orincentscrap", url });
        else { await navigator.clipboard.writeText(url); $("share").textContent = "Link copied"; }
      } catch {}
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
