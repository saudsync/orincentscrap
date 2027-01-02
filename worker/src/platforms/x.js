import { getJson, probe } from "../http.js";

const API = /^(api\.fxtwitter\.com|api\.vxtwitter\.com|cdn\.syndication\.twimg\.com)$/;
const MEDIA = /^(video|pbs)\.twimg\.com$/;
// FxTwitter asks API users to identify themselves.
const ID_UA = { "User-Agent": "Orincentscrap/1.0 (+https://orincentscrap.sbs)" };

const mp4 = list => (list || []).filter(f => f.url && /\.mp4/.test(f.url));
const video = m => ({ video: true, files: mp4(m.formats || m.variants).length ? mp4(m.formats || m.variants) : [{ url: m.url }] });

// X often refuses requests from Cloudflare, so try public mirrors first. Each returns the same simple list.
const SOURCES = [
  ["FxTwitter", async id => {
    const { status } = await getJson(`https://api.fxtwitter.com/2/status/${id}`, API, ID_UA);
    return [status?.media, status?.quote?.media].flatMap(m => [
      ...(m?.photos || []).map(p => ({ image: p.url })), ...(m?.videos || []).map(video)]);
  }],
  ["VxTwitter", async id => {
    const data = await getJson(`https://api.vxtwitter.com/Twitter/status/${id}`, API, ID_UA);
    return (data.media_extended || []).map(m => m.type === "image" ? { image: m.url } : { video: true, files: [{ url: m.url }] });
  }],
  ["X", async id => {
    const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
    const post = await getJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, API);
    return [...(post.mediaDetails || []), ...(post.quoted_tweet?.mediaDetails || [])]
      .map(m => m.type === "photo" ? { image: m.media_url_https } : video(m.video_info || {}));
  }],
];

async function describe(m) {
  if (m.image) {
    const base = m.image.split("?")[0];
    const v = (await Promise.all([["Original", "orig"], ["Large", "large"], ["Small", "small"]]
      .map(([l, n]) => probe(l, `${base}?name=${n}`, MEDIA)))).filter(Boolean);
    return v.length && { type: "photo", preview: `${base}?name=small`, versions: v };
  }
  const files = [...m.files].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  const v = (await Promise.all(files.map(f => {
    const size = f.url.match(/\/(\d+)x(\d+)\//);
    return probe(size ? `${Math.min(size[1], size[2])}p` : "Video", f.url, MEDIA);
  }))).filter(Boolean);
  return v.length && { type: "video", preview: v.at(-1).url, versions: v };
}

export async function x(target) {
  const id = new URL(target).pathname.match(/\/status(?:es)?\/(\d{1,20})/)?.[1];
  if (!id) throw new Error("Paste the link of one X post (it contains /status/).");
  const failures = [];
  for (const [name, source] of SOURCES) {
    try {
      const media = (await Promise.all((await source(id)).map(describe))).filter(Boolean);
      if (media.length) return media;
      failures.push(`${name}: no media`);
    } catch (err) { failures.push(`${name}: ${err.message.match(/answered (\d+)/)?.[1] || "failed"}`); }
  }
  throw new Error(`Couldn't read this X post (${failures.join(", ")}).`);
}
