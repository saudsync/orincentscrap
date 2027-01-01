import { getJson, probe } from "../http.js";

const API = /^cdn\.syndication\.twimg\.com$/;
const MEDIA = /^(video|pbs)\.twimg\.com$/;

export async function x(target) {
  const id = new URL(target).pathname.match(/\/status(?:es)?\/(\d{1,20})/)?.[1];
  if (!id) throw new Error("Paste the link of one X post (it contains /status/).");
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const post = await getJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, API);
  const media = await Promise.all((post.mediaDetails || []).map(async m => {
    if (m.type === "photo") {
      const v = (await Promise.all([["Original", "orig"], ["Large", "large"], ["Small", "small"]]
        .map(([l, n]) => probe(l, `${m.media_url_https}?name=${n}`, MEDIA)))).filter(Boolean);
      return v.length && { type: "photo", preview: `${m.media_url_https}?name=small`, versions: v };
    }
    const mp4 = (m.video_info?.variants || []).filter(v => v.content_type === "video/mp4").sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    const v = (await Promise.all(mp4.map(f => {
      const size = f.url.match(/\/(\d+)x(\d+)\//);
      return probe(size ? `${Math.min(size[1], size[2])}p` : "Video", f.url, MEDIA);
    }))).filter(Boolean);
    return v.length && { type: "video", preview: v.at(-1).url, versions: v };
  }));
  return media.filter(Boolean);
}
