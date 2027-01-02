const $ = id => document.getElementById(id);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const size = b => !b ? "" : b < 1048576 ? ` (${Math.max(1, Math.round(b / 1024))} KB)` : ` (${(b / 1048576).toFixed(1)} MB)`;

$("paste").onclick = async () => {
  try { $("urls").value = await navigator.clipboard.readText(); }
  catch { $("status").textContent = "Couldn't read the clipboard. Long-press the box and paste."; }
};

$("form").onsubmit = async e => {
  e.preventDefault();
  const button = $("go");
  const links = $("urls").value.split(/\s+/).filter(u => u.startsWith("http")).slice(0, 5);
  if (!links.length) return $("status").textContent = "Paste a link that starts with https://";
  button.disabled = true;
  $("results").replaceChildren();
  let saved = 0;
  for (const [i, link] of links.entries()) {
    $("status").textContent = `Checking link ${i + 1} of ${links.length}...`;
    const card = el("article", { className: "item" });
    card.append(el("p", { textContent: link }));
    try {
      const res = await fetch(`${WORKER_URL}/api/extract?url=${encodeURIComponent(link)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      data.media.forEach(m => card.append(render(m)));
      saved++;
    } catch (err) {
      card.append(el("p", { textContent: err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : err.message }));
    }
    $("results").append(card);
  }
  $("status").textContent = saved ? "Ready. Tap a quality to save the file." : "Nothing to download. See the message below.";
  button.disabled = false;
};

function render(m) {
  const box = el("div");
  // "file" items come from the optional server and already carry a full download address.
  const fromServer = m.type === "file";
  if (m.preview) {
    const video = m.type === "video";
    const view = el(video ? "video" : "img", { src: m.preview, referrerPolicy: "no-referrer" });
    if (video) view.controls = true; else view.alt = "Preview";
    view.onerror = () => view.remove();
    box.append(view);
  }
  const row = el("p", { className: "versions" });
  m.versions.forEach(v => {
    const link = el("a", {
      className: "btn",
      textContent: v.label + size(v.bytes),
      href: fromServer || v.direct ? v.url : `${WORKER_URL}/api/download?url=${encodeURIComponent(v.url)}`
    });
    if (v.save) link.onclick = e => save(e, link, v.url);
    row.append(link);
  });
  box.append(row);
  return box;
}

// Download inside the browser, then save. Falls back to the normal link if that fails.
async function save(event, link, url) {
  event.preventDefault();
  const label = link.textContent;
  link.textContent = "Downloading...";
  link.onclick = e => e.preventDefault();
  try {
    const res = await fetch(url, { referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error();
    const file = URL.createObjectURL(new Blob([await res.blob()], { type: "video/mp4" }));
    el("a", { href: file, download: `orincentscrap-${Date.now()}.mp4` }).click();
    setTimeout(() => URL.revokeObjectURL(file), 60000);
  } catch {
    location.href = link.href;
  }
  link.textContent = label;
  link.onclick = e => save(e, link, url);
}
