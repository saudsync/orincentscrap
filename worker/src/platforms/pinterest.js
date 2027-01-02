import { safeFetch, getJson, probe } from "../http.js";

const PAGE = /^(pin\.it|api\.pinterest\.com|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/;
const API = /^(www|widgets)\.pinterest\.com$/;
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

async function pinId(target) {
  const { res, url } = await safeFetch(target, PAGE);
  await res.body?.cancel();
  const id = new URL(url).pathname.match(/\/pin\/(?:[\w-]+--)?(\d+)/)?.[1];
  if (!id) throw new Error("Paste the link of one pin. Boards and profiles aren't supported.");
  return id;
}

// Two public sources. If one is blocked or lacks the video, the other may have it.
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
  const found = await lookups(await pinId(target));
  const pins = found.map(f => f.pin).filter(Boolean);
  if (!pins.length) throw new Error(`Pinterest didn't return this pin. ${found.map(f => f.error).filter(Boolean).join(" ")}`);

  let isVideo = false;
  for (const pin of pins) {
    const videos = videoFiles(pin);
    if (!videos.length) continue;
    isVideo = true;
    const media = (await Promise.all(videos.map(video))).filter(Boolean);
    if (media.length) return media;
  }
  // Never hand back just the cover picture for a video pin.
  if (isVideo) throw new Error("This is a video pin, but no MP4 file could be fetched from Pinterest.");
  const images = pins[0].images || {};
  return [await photo(images.orig?.url || images["564x"]?.url.replace("/564x/", "/originals/"), images["736x"]?.url || images["564x"]?.url)].filter(Boolean);
}

// Shows what Pinterest returned, for troubleshooting.
export async function pinterestDebug(target) {
  const id = await pinId(target);
  return { id, sources: (await lookups(id)).map(f => f.error ? { error: f.error } : { found: Boolean(f.pin), videos: videoFiles(f.pin || {}).flat().map(v => v.url) }) };
}
