import { safeFetch, getJson, probe } from "../http.js";

const PAGE = /^(pin\.it|api\.pinterest\.com|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/;
// The data address can redirect to a country site such as in.pinterest.com.
const API = /^(widgets|www|[a-z]{2})\.pinterest\.com$/;
const MEDIA = /^[a-z0-9-]+\.pinimg\.com$/;

function videoFiles(pin) {
  const lists = [pin.videos?.video_list,
    ...(pin.story_pin_data?.pages || []).flatMap(p => (p.blocks || []).map(b => b.video?.video_list)),
    ...(pin.carousel_data?.carousel_slots || []).map(s => s.videos?.video_list)];
  return lists.filter(Boolean).map(l => Object.values(l).filter(f => f?.url));
}

// Prefer the MP4 files listed. Some pins list only a stream, which usually has MP4 copies at these paths.
async function video(files) {
  let mp4 = files.filter(f => /\.mp4(\?|$)/.test(f.url)).sort((a, b) => (b.height || 0) - (a.height || 0))
    .map(f => [f.height ? `${Math.min(f.height, f.width || f.height)}p` : "MP4", f.url]);
  if (!mp4.length) {
    mp4 = files.filter(f => f.url.includes("/hls/")).slice(0, 1)
      .flatMap(f => ["720p", "expMp4"].map(q => ["MP4", f.url.replace("/hls/", `/${q}/`).replace(/\.m3u8/, ".mp4")]));
  }
  const seen = new Map();
  mp4.forEach(([label, url]) => seen.has(label + url) || seen.set(label + url, [label, url]));
  const found = (await Promise.all([...seen.values()].map(([l, u]) => probe(l, u, MEDIA)))).filter(v => v?.type.startsWith("video/"));
  const unique = found.filter((v, i) => found.findIndex(w => w.label === v.label) === i);
  return unique.length ? { type: "video", preview: unique.at(-1).url, versions: unique } : null;
}

async function photo(original, standard) {
  const found = (await Promise.all([probe("Original", original, MEDIA), standard && probe("Standard", standard, MEDIA)]))
    .filter(v => v?.type.startsWith("image/"));
  return found.length ? { type: "photo", preview: standard || original, versions: found } : null;
}

// The pin's public web page. Photo downloads relied on this and it needs no data service.
async function readPage(target) {
  const { res, url } = await safeFetch(target, PAGE);
  const html = res.ok ? await res.text() : (await res.body?.cancel(), "");
  const id = new URL(url).pathname.match(/\/pin\/(?:[\w-]+--)?(\d+)/)?.[1];
  if (!id) throw new Error("Paste the link of one pin. Boards and profiles aren't supported.");
  return { id, status: res.status, html };
}

const meta = (html, name) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${name}"[^>]+content="([^"]+)"`))?.[1]
  ?? html.match(new RegExp(`<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${name}"`))?.[1];

// Reads only the tags describing this pin. The wider page also holds related pins.
export function pageMedia(html) {
  const text = html.replace(/\\u002[Ff]/g, "/").replace(/\\\//g, "/");
  const declared = [text.match(/"contentUrl"\s*:\s*"([^"]+)"/)?.[1], meta(text, "og:video:secure_url"), meta(text, "og:video")]
    .filter(u => /^https:\/\/[a-z0-9-]+\.pinimg\.com\/.+\.(mp4|m3u8)/.test(u || ""));
  const isVideo = declared.length > 0 || /"@type"\s*:\s*"VideoObject"/.test(text) || /^video/.test(meta(text, "og:type") || "");
  return { isVideo, files: declared.map(url => ({ url })), image: meta(text, "og:image") };
}

// Two public data sources, tried alongside the page.
const SOURCES = [
  async id => {
    const data = JSON.stringify({ options: { field_set_key: "unauth_react_main_pin", id } });
    const body = await getJson(`https://www.pinterest.com/resource/PinResource/get/?data=${encodeURIComponent(data)}`, API,
      { "X-Pinterest-PWS-Handler": "www/[username].js" });
    return body.resource_response?.data;
  },
  async id => (await getJson(`https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${id}`, API)).data?.[0],
];

async function lookups(id) {
  return Promise.all(SOURCES.map(async source => {
    try { return { pin: await source(id) }; } catch (err) { return { error: err.message }; }
  }));
}

export async function pinterest(target) {
  const { id, html } = await readPage(target);
  const pins = (await lookups(id)).map(f => f.pin).filter(Boolean);
  const page = pageMedia(html);

  const groups = [...pins.flatMap(videoFiles), page.files].filter(g => g.length);
  for (const group of groups) {
    const found = await video(group);
    if (found) return [found];
  }
  // Never hand back just the cover picture for a video pin.
  if (groups.length || page.isVideo) throw new Error("This is a video pin, but no MP4 file could be fetched from Pinterest.");

  const images = pins.find(p => p.images)?.images || {};
  const small = images["736x"]?.url || images["564x"]?.url;
  const candidates = [
    [images.orig?.url, small],
    [page.image?.replace(/\/\d+x\d*\//, "/originals/"), page.image],
    [small?.replace(/\/\d+x\d*\//, "/originals/"), small],
  ];
  for (const [original, standard] of candidates) {
    if (!original && !standard) continue;
    const found = await photo(original || standard, standard);
    if (found) return [found];
  }
  return [];
}

// Shows what Pinterest returned, for troubleshooting.
export async function pinterestDebug(target) {
  const { id, status, html } = await readPage(target);
  const page = pageMedia(html);
  return {
    id,
    page: { status, length: html.length, isVideo: page.isVideo, image: page.image || null, videos: page.files.map(f => f.url) },
    sources: (await lookups(id)).map(f => f.error ? { error: f.error } : { found: Boolean(f.pin), images: Object.keys(f.pin?.images || {}), videos: videoFiles(f.pin || {}).flat().map(v => v.url) }),
  };
}
