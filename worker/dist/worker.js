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
async function getJson(url, hosts, headers = {}) {
  const { res } = await safeFetch(url, hosts, { headers: { Accept: "application/json", ...headers } });
  if (!res.ok) throw new Error(`This post is private, deleted or temporarily unavailable. (${new URL(url).hostname} answered ${res.status})`);
  return res.json();
}
async function probe(label, url, hosts, headers = {}) {
  try {
    const { res } = await safeFetch(url, hosts, { headers: { ...headers, Range: "bytes=0-0" } });
    await res.body?.cancel();
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    const total = res.headers.get("content-range")?.split("/")[1] || res.status === 200 && res.headers.get("content-length");
    return { label, url, type, bytes: Number(total) || 0 };
  } catch {
    return null;
  }
}

// worker/src/platforms/googlemaps.js
var UA2 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
var PAGE_HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
var MEDIA_HOST = /(^|\.)(googleusercontent\.com|ggpht\.com|googlevideo\.com)$/;
var OPENED = /,3a,|!2e10|!6s/;
var VIDEO = [["Original", "dv"], ["1080p", "m37"], ["720p", "m22"], ["360p", "m18"]];
var PHOTO = [["Original", "s0"], ["1920px", "s1920"], ["1280px", "s1280"], ["640px", "s640"]];
var parse2 = (u) => {
  try {
    return new URL(u);
  } catch {
    return null;
  }
};
var allowed2 = (u, re) => u && u.protocol === "https:" && re.test(u.hostname);
async function safeFetch2(url, hosts, init = {}) {
  let u = parse2(url);
  for (let i = 0; i < 6; i++) {
    if (!allowed2(u, hosts)) throw new Error("That link isn't a supported Google Maps link.");
    if (u.hostname === "consent.google.com") {
      u = parse2(u.searchParams.get("continue"));
      continue;
    }
    const res = await fetch(u, { ...init, redirect: "manual", headers: { "User-Agent": UA2, Cookie: "CONSENT=YES+; SOCS=CAI", ...init.headers } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      u = new URL(next, u);
      continue;
    }
    return { res, url: u.href };
  }
  throw new Error("Too many redirects.");
}
function findMedia(text) {
  let s = text.replace(/\\+u003d/g, "=").replace(/\\+u0026/g, "&").replace(/\\+\//g, "/");
  for (let i = 0; i < 2; i++) s = s.replace(/%25/g, "%").replace(/%3A/gi, ":").replace(/%2F/gi, "/").replace(/%3D/gi, "=");
  const re = /https:\/\/(?:lh|gz)\d\.googleusercontent\.com\/(?:p|gps-proxy|[a-z]+(?:-[a-z]+)*-cs(?:-s)?)\/[\w\-\/]+/g;
  return [...new Set(s.match(re) || [])];
}
async function probe2(label, url) {
  try {
    const { res } = await safeFetch2(url, MEDIA_HOST, { headers: { Referer: "https://www.google.com/", Range: "bytes=0-0" } });
    await res.body?.cancel();
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    const total = res.headers.get("content-range")?.split("/")[1] || res.headers.get("content-length");
    return { label, url, type, bytes: Number(total) || 0 };
  } catch {
    return null;
  }
}
async function versions(base, list, wanted) {
  const found = await Promise.all(list.map(([l, s]) => probe2(l, `${base}=${s}`)));
  return found.filter((v) => v?.type.startsWith(wanted));
}
async function describe(base) {
  const videos = await versions(base, VIDEO, "video/");
  if (videos.length) return { type: "video", preview: videos.at(-1).url, versions: videos };
  const photos = await versions(base, PHOTO, "image/");
  return photos.length ? { type: "photo", preview: `${base}=s640`, versions: photos } : null;
}
var googlemaps_default = {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*" };
    const json = (body, status = 200) => Response.json(body, { status, headers: cors });
    const { pathname, searchParams } = new URL(request.url);
    const target = searchParams.get("url") || "";
    try {
      if (pathname === "/api/extract") {
        const { res, url } = await safeFetch2(target, PAGE_HOST);
        let bases = findMedia(url);
        if (!bases.length && OPENED.test(decodeURIComponent(url))) bases = findMedia(await res.text()).slice(0, 1);
        if (!bases.length) return json({ error: "This looks like a map or place link. Open one photo or video, tap Share, and paste that link." }, 404);
        const media = (await Promise.all(bases.slice(0, 1).map(describe))).filter(Boolean);
        return media.length ? json({ media }) : json({ error: "Google didn't return a file for this link." }, 404);
      }
      if (pathname === "/api/debug") {
        const { url } = await safeFetch2(target, PAGE_HOST);
        const results = [];
        for (const base of findMedia(url).slice(0, 1)) {
          for (const s of ["dv", "m37", "m22", "m18", "s0"]) {
            try {
              const { res, url: end } = await safeFetch2(`${base}=${s}`, MEDIA_HOST, { headers: { Referer: "https://www.google.com/" } });
              await res.body?.cancel();
              results.push({ s, status: res.status, type: res.headers.get("content-type"), host: new URL(end).hostname });
            } catch (e) {
              results.push({ s, error: e.message });
            }
          }
        }
        return json({ link: url, results });
      }
      if (pathname === "/api/download") {
        const { res } = await safeFetch2(target, MEDIA_HOST);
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

// worker/src/platforms/x.js
var API = /^(api\.fxtwitter\.com|api\.vxtwitter\.com|cdn\.syndication\.twimg\.com)$/;
var MEDIA = /^(video|pbs)\.twimg\.com$/;
var ID_UA = { "User-Agent": "Orincentscrap/1.0 (+https://orincentscrap.sbs)" };
var mp4 = (list) => (list || []).filter((f) => f.url && /\.mp4/.test(f.url));
var video = (m) => ({ video: true, files: mp4(m.formats || m.variants).length ? mp4(m.formats || m.variants) : [{ url: m.url }] });
var SOURCES = [
  ["FxTwitter", async (id) => {
    const { status } = await getJson(`https://api.fxtwitter.com/2/status/${id}`, API, ID_UA);
    return [status?.media, status?.quote?.media].flatMap((m) => [
      ...(m?.photos || []).map((p) => ({ image: p.url })),
      ...(m?.videos || []).map(video)
    ]);
  }],
  ["VxTwitter", async (id) => {
    const data = await getJson(`https://api.vxtwitter.com/Twitter/status/${id}`, API, ID_UA);
    return (data.media_extended || []).map((m) => m.type === "image" ? { image: m.url } : { video: true, files: [{ url: m.url }] });
  }],
  ["X", async (id) => {
    const token = (Number(id) / 1e15 * Math.PI).toString(36).replace(/(0+|\.)/g, "");
    const post = await getJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, API);
    return [...post.mediaDetails || [], ...post.quoted_tweet?.mediaDetails || []].map((m) => m.type === "photo" ? { image: m.media_url_https } : video(m.video_info || {}));
  }]
];
async function describe2(m) {
  if (m.image) {
    const base = m.image.split("?")[0];
    const v2 = (await Promise.all([["Original", "orig"], ["Large", "large"], ["Small", "small"]].map(([l, n]) => probe(l, `${base}?name=${n}`, MEDIA)))).filter(Boolean);
    return v2.length && { type: "photo", preview: `${base}?name=small`, versions: v2 };
  }
  const files = [...m.files].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  const v = (await Promise.all(files.map((f) => {
    const size = f.url.match(/\/(\d+)x(\d+)\//);
    return probe(size ? `${Math.min(size[1], size[2])}p` : "Video", f.url, MEDIA);
  }))).filter(Boolean);
  return v.length && { type: "video", preview: v.at(-1).url, versions: v };
}
async function x(target) {
  const id = new URL(target).pathname.match(/\/status(?:es)?\/(\d{1,20})/)?.[1];
  if (!id) throw new Error("Paste the link of one X post (it contains /status/).");
  const failures = [];
  for (const [name, source] of SOURCES) {
    try {
      const media = (await Promise.all((await source(id)).map(describe2))).filter(Boolean);
      if (media.length) return media;
      failures.push(`${name}: no media`);
    } catch (err) {
      failures.push(`${name}: ${err.message.match(/answered (\d+)/)?.[1] || "failed"}`);
    }
  }
  throw new Error(`Couldn't read this X post (${failures.join(", ")}).`);
}

// worker/src/platforms/bluesky.js
var API2 = /^(public\.api\.bsky\.app|plc\.directory)$/;
var BLUESKY_MEDIA = /^(cdn\.bsky\.app|bsky\.social|([a-z0-9-]+\.)+host\.bsky\.network)$/;
var XRPC = "https://public.api.bsky.app/xrpc";
async function dataServer(did) {
  try {
    const url = did.startsWith("did:web:") ? `https://${did.slice(8)}/.well-known/did.json` : `https://plc.directory/${did}`;
    const doc = await getJson(url, did.startsWith("did:web:") ? new RegExp(`^${did.slice(8).replace(/\./g, "\\.")}$`) : API2);
    return doc.service?.find((s) => s.type === "AtprotoPersonalDataServer")?.serviceEndpoint || "https://bsky.social";
  } catch {
    return "https://bsky.social";
  }
}
async function bluesky(target) {
  const m = new URL(target).pathname.match(/^\/profile\/([^/]+)\/post\/([\w]+)/);
  if (!m) throw new Error("Paste the link of one Bluesky post.");
  let [, actor, rkey] = m;
  if (!actor.startsWith("did:")) actor = (await getJson(`${XRPC}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`, API2)).did;
  const uri = `at://${actor}/app.bsky.feed.post/${rkey}`;
  const { thread } = await getJson(`${XRPC}/app.bsky.feed.getPostThread?depth=0&parentHeight=0&uri=${encodeURIComponent(uri)}`, API2);
  const post = thread?.post;
  let embed = post?.embed?.media || post?.embed;
  let record = post?.record?.embed?.media || post?.record?.embed;
  let did = post?.author?.did || actor;
  const quoted = post?.embed?.record;
  if (!embed?.images && !embed?.playlist && quoted?.embeds?.[0]) {
    embed = quoted.embeds[0].media || quoted.embeds[0];
    record = quoted.value?.embed?.media || quoted.value?.embed;
    did = quoted.author?.did;
  }
  if (embed?.images) {
    const found = await Promise.all(embed.images.map(async (i) => {
      const jpg = `${i.fullsize.replace(/@\w+$/, "")}@jpeg`;
      const v = await probe("Full size (JPG)", jpg, BLUESKY_MEDIA) || await probe("Full size", i.fullsize, BLUESKY_MEDIA);
      return v && { type: "photo", preview: i.thumb, versions: [v] };
    }));
    return found.filter(Boolean);
  }
  const cid = embed?.cid || record?.video?.ref?.$link;
  if (!cid || !did) return [];
  const url = `${(await dataServer(did)).replace(/\/$/, "")}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;
  const direct = !BLUESKY_MEDIA.test(new URL(url).hostname);
  return [{ type: "video", preview: url, versions: [{ label: "Original", url, bytes: record?.video?.size || 0, direct, save: true }] }];
}

// worker/src/platforms/pinterest.js
var PAGE = /^(pin\.it|api\.pinterest\.com|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/;
var API3 = /^(widgets|www|[a-z]{2})\.pinterest\.com$/;
var MEDIA2 = /^[a-z0-9-]+\.pinimg\.com$/;
function videoFiles(pin) {
  const lists = [
    pin.videos?.video_list,
    ...(pin.story_pin_data?.pages || []).flatMap((p) => (p.blocks || []).map((b) => b.video?.video_list)),
    ...(pin.carousel_data?.carousel_slots || []).map((s) => s.videos?.video_list)
  ];
  return lists.filter(Boolean).map((l) => Object.values(l).filter((f) => f?.url));
}
async function video2(files) {
  let mp42 = files.filter((f) => /\.mp4(\?|$)/.test(f.url)).sort((a, b) => (b.height || 0) - (a.height || 0)).map((f) => [f.height ? `${Math.min(f.height, f.width || f.height)}p` : "MP4", f.url]);
  if (!mp42.length) {
    mp42 = files.filter((f) => f.url.includes("/hls/")).slice(0, 1).flatMap((f) => ["720p", "expMp4"].map((q) => ["MP4", f.url.replace("/hls/", `/${q}/`).replace(/\.m3u8/, ".mp4")]));
  }
  const seen = /* @__PURE__ */ new Map();
  mp42.forEach(([label, url]) => seen.has(label + url) || seen.set(label + url, [label, url]));
  const found = (await Promise.all([...seen.values()].map(([l, u]) => probe(l, u, MEDIA2)))).filter((v) => v?.type.startsWith("video/"));
  const unique = found.filter((v, i) => found.findIndex((w) => w.label === v.label) === i);
  return unique.length ? { type: "video", preview: unique.at(-1).url, versions: unique } : null;
}
async function photo(original, standard) {
  const found = (await Promise.all([probe("Original", original, MEDIA2), standard && probe("Standard", standard, MEDIA2)])).filter((v) => v?.type.startsWith("image/"));
  return found.length ? { type: "photo", preview: standard || original, versions: found } : null;
}
async function readPage(target) {
  const { res, url } = await safeFetch(target, PAGE);
  const html = res.ok ? await res.text() : (await res.body?.cancel(), "");
  const id = new URL(url).pathname.match(/\/pin\/(?:[\w-]+--)?(\d+)/)?.[1];
  if (!id) throw new Error("Paste the link of one pin. Boards and profiles aren't supported.");
  return { id, status: res.status, html };
}
var meta = (html, name) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${name}"[^>]+content="([^"]+)"`))?.[1] ?? html.match(new RegExp(`<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${name}"`))?.[1];
function pageMedia(html) {
  const text = html.replace(/\\u002[Ff]/g, "/").replace(/\\\//g, "/");
  const declared = [text.match(/"contentUrl"\s*:\s*"([^"]+)"/)?.[1], meta(text, "og:video:secure_url"), meta(text, "og:video")].filter((u) => /^https:\/\/[a-z0-9-]+\.pinimg\.com\/.+\.(mp4|m3u8)/.test(u || ""));
  const isVideo = declared.length > 0 || /"@type"\s*:\s*"VideoObject"/.test(text) || /^video/.test(meta(text, "og:type") || "");
  return { isVideo, files: declared.map((url) => ({ url })), image: meta(text, "og:image") };
}
var SOURCES2 = [
  async (id) => {
    const data = JSON.stringify({ options: { field_set_key: "unauth_react_main_pin", id } });
    const body = await getJson(
      `https://www.pinterest.com/resource/PinResource/get/?data=${encodeURIComponent(data)}`,
      API3,
      { "X-Pinterest-PWS-Handler": "www/[username].js" }
    );
    return body.resource_response?.data;
  },
  async (id) => (await getJson(`https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${id}`, API3)).data?.[0]
];
async function lookups(id) {
  return Promise.all(SOURCES2.map(async (source) => {
    try {
      return { pin: await source(id) };
    } catch (err) {
      return { error: err.message };
    }
  }));
}
async function pinterest(target) {
  const { id, html } = await readPage(target);
  const pins = (await lookups(id)).map((f) => f.pin).filter(Boolean);
  const page = pageMedia(html);
  const groups = [...pins.flatMap(videoFiles), page.files].filter((g) => g.length);
  for (const group of groups) {
    const found = await video2(group);
    if (found) return [found];
  }
  if (groups.length || page.isVideo) throw new Error("This is a video pin, but no MP4 file could be fetched from Pinterest.");
  const images = pins.find((p) => p.images)?.images || {};
  const small = images["736x"]?.url || images["564x"]?.url;
  const candidates = [
    [images.orig?.url, small],
    [page.image?.replace(/\/\d+x\d*\//, "/originals/"), page.image],
    [small?.replace(/\/\d+x\d*\//, "/originals/"), small]
  ];
  for (const [original, standard] of candidates) {
    if (!original && !standard) continue;
    const found = await photo(original || standard, standard);
    if (found) return [found];
  }
  return [];
}
async function pinterestDebug(target) {
  const { id, status, html } = await readPage(target);
  const page = pageMedia(html);
  return {
    id,
    page: { status, length: html.length, isVideo: page.isVideo, image: page.image || null, videos: page.files.map((f) => f.url) },
    sources: (await lookups(id)).map((f) => f.error ? { error: f.error } : { found: Boolean(f.pin), images: Object.keys(f.pin?.images || {}), videos: videoFiles(f.pin || {}).flat().map((v) => v.url) })
  };
}

// worker/src/platforms/streamable.js
var API4 = /^api\.streamable\.com$/;
var STREAMABLE_MEDIA = /(^|\.)streamable\.com$/;
async function streamable(target) {
  const code = new URL(target).pathname.match(/^\/(?:[eos]\/)?([a-z0-9]+)/i)?.[1];
  if (!code) throw new Error("Paste the link of one Streamable video.");
  const data = await getJson(`https://api.streamable.com/videos/${code}`, API4);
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
  [/^((www|mobile)\.)?(x|twitter)\.com$/, x],
  [/^bsky\.app$/, bluesky],
  [/^(pin\.it|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/, pinterest],
  [/^(www\.)?streamable\.com$/, streamable],
  [SERVER_HOSTS, server]
];
var VERSION = "v6";
var GOOGLE_PAGE = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
var GOOGLE_MEDIA = /(^|\.)(googleusercontent\.com|ggpht\.com|googlevideo\.com)$/;
var DOWNLOAD_HOSTS = [/^(video|pbs)\.twimg\.com$/, /^[a-z0-9-]+\.pinimg\.com$/, BLUESKY_MEDIA, STREAMABLE_MEDIA];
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
      const google = pathname === "/api/download" ? GOOGLE_MEDIA : GOOGLE_PAGE;
      if (allowed(parse(target), google)) return await googlemaps_default.fetch(request, env);
      if (pathname === "/api/version") return json({ version: VERSION });
      if (pathname === "/api/debug" && route(target) === pinterest) return json(await pinterestDebug(target));
      if (pathname === "/api/platforms") return json({ server: Boolean(env.BACKEND_URL) });
      if (pathname === "/api/extract") {
        const handler = route(target);
        if (!handler) return json({ error: "This link isn't from a supported site." }, 400);
        const media = await handler(target, env);
        return media.length ? json({ media }) : json({ error: "No downloadable photo or video was found on this link." }, 404);
      }
      if (pathname === "/api/download") {
        const u = parse(target);
        const hosts = DOWNLOAD_HOSTS.find((re) => allowed(u, re));
        if (!hosts) return json({ error: "That file isn't available." }, 400);
        const { res } = await safeFetch(target, hosts);
        const type = res.headers.get("content-type") || "";
        if (!res.ok || !/^(video|image)\//.test(type)) return json({ error: `That file isn't available (${res.status} ${type}).` }, 404);
        const ext = type.split("/")[1].split(";")[0].replace("jpeg", "jpg").replace("quicktime", "mov");
        const length = res.headers.get("content-length");
        return new Response(res.body, { headers: { ...length && { "Content-Length": length }, ...cors, "Content-Type": type, "Content-Disposition": `attachment; filename="orincentscrap-${Date.now()}.${ext}"` } });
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
