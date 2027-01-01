// worker/src/http.js
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
var parse = (u) => {
  try {
    return new URL(u);
  } catch {
    return null;
  }
};
var allowed = (u, re) => u && u.protocol === "https:" && re.test(u.hostname);
async function safeFetch(url, hosts, init = {}) {
  let u = parse(url);
  for (let i = 0; i < 6; i++) {
    if (!allowed(u, hosts)) throw new Error("That link isn't supported.");
    if (u.hostname === "consent.google.com") {
      u = parse(u.searchParams.get("continue"));
      continue;
    }
    const google = /(^|\.)(google\.(com|co\.in)|goo\.gl)$/.test(u.hostname);
    const res = await fetch(u, { ...init, redirect: "manual", headers: { "User-Agent": UA, ...google && { Cookie: "CONSENT=YES+; SOCS=CAI" }, ...init.headers } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      u = new URL(next, u);
      continue;
    }
    return { res, url: u.href };
  }
  throw new Error("Too many redirects.");
}
async function getJson(url, hosts) {
  const { res } = await safeFetch(url, hosts, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("This post is private, deleted or temporarily unavailable.");
  return res.json();
}
async function probe(label, url, hosts, headers = {}) {
  try {
    const { res } = await safeFetch(url, hosts, { headers: { ...headers, Range: "bytes=0-0" } });
    await res.body?.cancel();
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    const total = res.headers.get("content-range")?.split("/")[1] || res.headers.get("content-length");
    return { label, url, type, bytes: Number(total) || 0 };
  } catch {
    return null;
  }
}

// worker/src/platforms/googlemaps.js
var PAGE_HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
var MEDIA_HOST = /(^|\.)(googleusercontent\.com|ggpht\.com|googlevideo\.com)$/;
var OPENED = /,3a,|!2e10|!6s/;
var VIDEO = [["Original", "dv"], ["1080p", "m37"], ["720p", "m22"], ["360p", "m18"]];
var PHOTO = [["Original", "s0"], ["1920px", "s1920"], ["1280px", "s1280"], ["640px", "s640"]];
var REFERER = { Referer: "https://www.google.com/" };
function findMedia(text) {
  let s = text.replace(/\\+u003d/g, "=").replace(/\\+u0026/g, "&").replace(/\\+\//g, "/");
  for (let i = 0; i < 2; i++) s = s.replace(/%25/g, "%").replace(/%3A/gi, ":").replace(/%2F/gi, "/").replace(/%3D/gi, "=");
  const re = /https:\/\/(?:lh|gz)\d\.googleusercontent\.com\/(?:p|gps-cs-s|gps-cs|geougc-cs|gpms-cs-s|gps-proxy)\/[\w\-\/]+/g;
  return [...new Set(s.match(re) || [])];
}
async function versions(base, list, wanted) {
  const found = await Promise.all(list.map(([l, s]) => probe(l, `${base}=${s}`, MEDIA_HOST, REFERER)));
  return found.filter((v) => v?.type.startsWith(wanted));
}
async function describe(base) {
  const videos = await versions(base, VIDEO, "video/");
  if (videos.length) return { type: "video", preview: videos.at(-1).url, versions: videos };
  const photos = await versions(base, PHOTO, "image/");
  return photos.length ? { type: "photo", preview: `${base}=s640`, versions: photos } : null;
}
async function googlemaps(target) {
  const { res, url } = await safeFetch(target, PAGE_HOST);
  let bases = findMedia(url);
  if (!bases.length && OPENED.test(decodeURIComponent(url))) bases = findMedia(await res.text()).slice(0, 1);
  if (!bases.length) throw Object.assign(new Error("This looks like a map or place link. Open one photo or video, tap Share, and paste that link."), { status: 404 });
  return (await Promise.all(bases.slice(0, 1).map(describe))).filter(Boolean);
}

// worker/src/platforms/x.js
var API = /^cdn\.syndication\.twimg\.com$/;
var MEDIA = /^(video|pbs)\.twimg\.com$/;
async function x(target) {
  const id = new URL(target).pathname.match(/\/status(?:es)?\/(\d{1,20})/)?.[1];
  if (!id) throw new Error("Paste the link of one X post (it contains /status/).");
  const token = (Number(id) / 1e15 * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const post = await getJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, API);
  const media = await Promise.all((post.mediaDetails || []).map(async (m) => {
    if (m.type === "photo") {
      const v2 = (await Promise.all([["Original", "orig"], ["Large", "large"], ["Small", "small"]].map(([l, n]) => probe(l, `${m.media_url_https}?name=${n}`, MEDIA)))).filter(Boolean);
      return v2.length && { type: "photo", preview: `${m.media_url_https}?name=small`, versions: v2 };
    }
    const mp4 = (m.video_info?.variants || []).filter((v2) => v2.content_type === "video/mp4").sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    const v = (await Promise.all(mp4.map((f) => {
      const size = f.url.match(/\/(\d+)x(\d+)\//);
      return probe(size ? `${Math.min(size[1], size[2])}p` : "Video", f.url, MEDIA);
    }))).filter(Boolean);
    return v.length && { type: "video", preview: v.at(-1).url, versions: v };
  }));
  return media.filter(Boolean);
}

// worker/src/platforms/bluesky.js
var API2 = /^(public\.api\.bsky\.app|plc\.directory)$/;
var BLUESKY_MEDIA = /^(cdn\.bsky\.app|bsky\.social|[a-z0-9-]+\.[a-z-]+\.host\.bsky\.network)$/;
var XRPC = "https://public.api.bsky.app/xrpc";
async function bluesky(target) {
  const m = new URL(target).pathname.match(/^\/profile\/([^/]+)\/post\/([\w]+)/);
  if (!m) throw new Error("Paste the link of one Bluesky post.");
  let [, actor, rkey] = m;
  if (!actor.startsWith("did:")) actor = (await getJson(`${XRPC}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`, API2)).did;
  const uri = `at://${actor}/app.bsky.feed.post/${rkey}`;
  const { thread } = await getJson(`${XRPC}/app.bsky.feed.getPostThread?depth=0&parentHeight=0&uri=${encodeURIComponent(uri)}`, API2);
  let embed = thread?.post?.embed;
  if (embed?.media) embed = embed.media;
  if (embed?.images) {
    const found = await Promise.all(embed.images.map(async (i) => {
      const v = await probe("Full size", i.fullsize, BLUESKY_MEDIA);
      return v && { type: "photo", preview: i.thumb, versions: [v] };
    }));
    return found.filter(Boolean);
  }
  if (embed?.cid && actor.startsWith("did:plc:")) {
    const doc = await getJson(`https://plc.directory/${actor}`, API2);
    const pds = doc.service?.find((s) => s.type === "AtprotoPersonalDataServer")?.serviceEndpoint;
    const v = pds && await probe("Original", `${pds}/xrpc/com.atproto.sync.getBlob?did=${actor}&cid=${embed.cid}`, BLUESKY_MEDIA);
    if (v) return [{ type: "video", preview: v.url, versions: [v] }];
  }
  return [];
}

// worker/src/platforms/pinterest.js
var PAGE = /^(pin\.it|api\.pinterest\.com|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/;
var MEDIA2 = /^[a-z0-9-]+\.pinimg\.com$/;
var meta = (html, name) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${name}"[^>]+content="([^"]+)"`))?.[1] ?? html.match(new RegExp(`<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${name}"`))?.[1];
function pinMedia(html) {
  const video = html.match(/"contentUrl"\s*:\s*"(https:\/\/v\d*\.pinimg\.com\/[^"]+\.mp4)"/)?.[1] || meta(html, "og:video");
  const image = meta(html, "og:image");
  return { video: video?.endsWith(".mp4") ? video : null, image };
}
async function pinterest(target) {
  const { res } = await safeFetch(target, PAGE);
  const { video, image } = pinMedia(await res.text());
  if (video) {
    const v = await probe("MP4", video, MEDIA2);
    if (v) return [{ type: "video", preview: v.url, versions: [v] }];
  }
  if (!image) return [];
  const original = image.replace(/\/\d+x\d*\//, "/originals/");
  const found = [await probe("Original", original, MEDIA2), await probe("Standard", image, MEDIA2)].filter((v) => v?.type.startsWith("image/"));
  return found.length ? [{ type: "photo", preview: image, versions: found }] : [];
}

// worker/src/platforms/streamable.js
var API3 = /^api\.streamable\.com$/;
var STREAMABLE_MEDIA = /(^|\.)streamable\.com$/;
async function streamable(target) {
  const code = new URL(target).pathname.match(/^\/(?:[eos]\/)?([a-z0-9]+)/i)?.[1];
  if (!code) throw new Error("Paste the link of one Streamable video.");
  const data = await getJson(`https://api.streamable.com/videos/${code}`, API3);
  const files = Object.values(data.files || {}).filter((f) => f.url).sort((a, b) => (b.height || 0) - (a.height || 0));
  const v = (await Promise.all(files.map((f) => probe(f.height ? `${f.height}p` : "MP4", f.url.replace(/^\/\//, "https://"), STREAMABLE_MEDIA)))).filter(Boolean);
  return v.length ? [{ type: "video", preview: v.at(-1).url, versions: v }] : [];
}

// worker/src/platforms/server.js
var SERVER_HOSTS = /(^|\.)(instagram\.com|facebook\.com|fb\.watch|reddit\.com|redd\.it|vimeo\.com|dailymotion\.com|dai\.ly|tiktok\.com|twitch\.tv|soundcloud\.com|tumblr\.com|linkedin\.com|snapchat\.com|rumble\.com)$/;
async function server(target, env) {
  if (!env.BACKEND_URL) throw new Error("This platform isn't switched on yet.");
  const res = await fetch(`${env.BACKEND_URL.replace(/\/$/, "")}/extract?url=${encodeURIComponent(target)}`, { headers: { "X-Api-Key": env.BACKEND_KEY || "" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The download server is busy. Try again in a minute.");
  return data.media;
}

// worker/src/index.js
var ROUTES = [
  [PAGE_HOST, googlemaps],
  [/^((www|mobile)\.)?(x|twitter)\.com$/, x],
  [/^bsky\.app$/, bluesky],
  [/^(pin\.it|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/, pinterest],
  [/^(www\.)?streamable\.com$/, streamable],
  [SERVER_HOSTS, server]
];
var DOWNLOAD_HOSTS = [MEDIA_HOST, /^(video|pbs)\.twimg\.com$/, /^[a-z0-9-]+\.pinimg\.com$/, BLUESKY_MEDIA, STREAMABLE_MEDIA];
var route = (target) => {
  const u = parse(target);
  return ROUTES.find(([re]) => allowed(u, re))?.[1];
};
var index_default = {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*" };
    const json = (body, status = 200) => Response.json(body, { status, headers: cors });
    const { pathname, searchParams } = new URL(request.url);
    const target = searchParams.get("url") || "";
    try {
      if (pathname === "/api/platforms") return json({ server: Boolean(env.BACKEND_URL) });
      if (pathname === "/api/extract") {
        const handler = route(target);
        if (!handler) return json({ error: "This link isn't from a supported site." }, 400);
        const media = await handler(target, env);
        return media.length ? json({ media }) : json({ error: "No downloadable photo or video was found on this link." }, 404);
      }
      if (pathname === "/api/debug") {
        const { url } = await safeFetch(target, PAGE_HOST);
        return json({ link: url, media: findMedia(url) });
      }
      if (pathname === "/api/download") {
        const u = parse(target);
        const hosts = DOWNLOAD_HOSTS.find((re) => allowed(u, re));
        if (!hosts) return json({ error: "That file isn't available." }, 400);
        const { res } = await safeFetch(target, hosts);
        const type = res.headers.get("content-type") || "";
        if (!res.ok || !/^(video|image)\//.test(type)) return json({ error: "That file isn't available." }, 404);
        const ext = type.split("/")[1].split(";")[0].replace("jpeg", "jpg").replace("quicktime", "mov");
        return new Response(res.body, { headers: { ...cors, "Content-Type": type, "Content-Disposition": `attachment; filename="orincentscrap-${Date.now()}.${ext}"` } });
      }
      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: err.message }, err.status || 400);
    }
  }
};
export {
  index_default as default,
  route
};
