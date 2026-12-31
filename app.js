const $ = id => document.getElementById(id);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const size = b => b ? ` (${(b / 1048576).toFixed(1)} MB)` : "";

$("paste").onclick = async () => {
  try { $("urls").value = await navigator.clipboard.readText(); }
  catch { $("status").textContent = "Couldn't read the clipboard. Long-press the box and paste."; }
};

$("form").onsubmit = async e => {
  e.preventDefault();
  const type = e.submitter?.value || "video";
  const buttons = $("form").querySelectorAll("button[value]");
  const links = $("urls").value.split(/\s+/).filter(u => u.startsWith("http")).slice(0, 5);
  if (!links.length) return $("status").textContent = "Paste a link that starts with https://";
  buttons.forEach(b => b.disabled = true);
  $("results").replaceChildren();
  for (const [i, link] of links.entries()) {
    $("status").textContent = `Checking link ${i + 1} of ${links.length}...`;
    const card = el("article", { className: "item" });
    card.append(el("p", { textContent: link }));
    try {
      const res = await fetch(`${WORKER_URL}/api/extract?url=${encodeURIComponent(link)}&type=${type}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      data.media.forEach(m => card.append(render(m)));
    } catch (err) {
      card.append(el("p", { textContent: err instanceof TypeError ? "Couldn't reach the server. Check WORKER_URL in config.js." : err.message }));
    }
    $("results").append(card);
  }
  $("status").textContent = "Done. Tap a quality below to save the file.";
  buttons.forEach(b => b.disabled = false);
};

function render(m) {
  const box = el("div");
  const video = m.type === "video";
  const view = el(video ? "video" : "img", { src: m.preview, referrerPolicy: "no-referrer" });
  if (video) view.controls = true; else view.alt = "Preview of the photo";
  const row = el("p", { className: "versions" });
  m.versions.forEach(v => row.append(el("a", {
    className: "btn",
    textContent: v.label + size(v.bytes),
    href: `${WORKER_URL}/api/download?url=${encodeURIComponent(v.url)}`
  })));
  box.append(view, row);
  return box;
}
