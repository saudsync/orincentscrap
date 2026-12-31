const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const PAGE_HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
const MEDIA_HOST = /(^|\.)(googleusercontent\.com|ggpht\.com)$/;
const VIDEO = [["Original", "dv"], ["1080p", "m37"], ["720p", "m22"], ["360p", "m18"]];
const PHOTO = [["Original", "s0"], ["1920px", "s1920"], ["1280px", "s1280"], ["640px", "s640"]];

const parse = u => { try { return new URL(u); } catch { return null; } };
const allowed = (u, re) => u && u.protocol === "https:" && re.test(u.hostname);

// Follow redirects by hand so every hop is checked against the allowed hosts.
async function safeFetch(url, hosts, init = {}) {
  let u = parse(url);
  for (let i = 0; i < 6; i++) {
    if (!allowed(u, hosts)) throw new Error("That link isn't a supported Google Maps link.");
    if (u.hostname === "consent.google.com") { u = parse(u.searchParams.get("continue")); continue; }
    const res = await fetch(u, { ...init, redirect: "manual", headers: { "User-Agent": UA, Cookie: "CONSENT=YES+; SOCS=CAI", ...init.headers } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { u = new URL(next, u); continue; }
    return { res, url: u.href };
  }
  throw new Error("Too many redirects.");
}

export function findMedia(text) {
  let s = text.replace(/\\+u003d/g, "=").replace(/\\+u0026/g, "&").replace(/\\+\//g, "/");
  for (let i = 0; i < 2; i++) s = s.replace(/%25/g, "%").replace(/%3A/gi, ":").replace(/%2F/gi, "/").replace(/%3D/gi, "=");
  const re = /https:\/\/(?:lh|gz)\d\.googleusercontent\.com\/(?:p|gps-cs-s|gps-cs|geougc-cs|gpms-cs-s)\/[\w\-\/]+/g;
  return [...new Set(s.match(re) || [])];
}

async function probe(label, url) {
  try {
    const { res } = await safeFetch(url, MEDIA_HOST, { headers: { Referer: "https://www.google.com/" } });
    await res.body?.cancel();
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    const total = res.headers.get("content-range")?.split("/")[1] || res.headers.get("content-length");
    return { label, url, type, bytes: Number(total) || 0 };
  } catch { return null; }
}

async function describe(base, want) {
  const video = want === "video";
  const wanted = video ? "video/" : "image/";
  const found = (await Promise.all((video ? VIDEO : PHOTO).map(([l, s]) => probe(l, `${base}=${s}`)))).filter(v => v?.type.startsWith(wanted));
  if (!found.length) return null;
  return { type: video ? "video" : "photo", preview: video ? found.at(-1).url : `${base}=s640`, versions: found };
}

export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*" };
    const json = (body, status = 200) => Response.json(body, { status, headers: cors });
    const { pathname, searchParams } = new URL(request.url);
    const target = searchParams.get("url") || "";
    try {
      if (pathname === "/api/extract") {
        const { res, url } = await safeFetch(target, PAGE_HOST);
        // The link itself names the opened photo; the page body is only a fallback.
        let bases = findMedia(url);
        if (!bases.length) bases = findMedia(await res.text()).slice(0, 1);
        const media = (await Promise.all(bases.slice(0, 3).map(b => describe(b, searchParams.get("type") === "photo" ? "photo" : "video")))).filter(Boolean);
        return media.length ? json({ media }) : json({ error: searchParams.get("type") === "photo" ? "No photo found for this link." : "No video found for this link. If it is a photo, tap Download photo." }, 404);
      }
      if (pathname === "/api/debug") {
        const { url } = await safeFetch(target, PAGE_HOST);
        const results = [];
        for (const base of findMedia(url).slice(0, 1)) {
          for (const s of ["dv", "m37", "m22", "m18", "s0"]) {
            try {
              const { res, url: end } = await safeFetch(`${base}=${s}`, MEDIA_HOST, { headers: { Referer: "https://www.google.com/" } });
              await res.body?.cancel();
              results.push({ s, status: res.status, type: res.headers.get("content-type"), host: new URL(end).hostname });
            } catch (e) { results.push({ s, error: e.message }); }
          }
        }
        return json({ link: url, results });
      }
      if (pathname === "/api/download") {
        const { res } = await safeFetch(target, MEDIA_HOST);
        const type = res.headers.get("content-type") || "";
        if (!res.ok || !/^(video|image)\//.test(type)) return json({ error: "That file isn't available." }, 404);
        const ext = type.split("/")[1].split(";")[0].replace("jpeg", "jpg").replace("quicktime", "mov");
        return new Response(res.body, { headers: { ...cors, "Content-Type": type, "Content-Disposition": `attachment; filename="orincentscrap-${Date.now()}.${ext}"` } });
      }
      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: err.message }, 400);
    }
  }
};
