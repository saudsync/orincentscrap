import { safeFetch, probe } from "../http.js";

const PAGE = /^(pin\.it|api\.pinterest\.com|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/;
const MEDIA = /^[a-z0-9-]+\.pinimg\.com$/;

const meta = (html, name) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${name}"[^>]+content="([^"]+)"`))?.[1]
  ?? html.match(new RegExp(`<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${name}"`))?.[1];

// Only read the tags that describe this pin, so related pins are never picked up.
export function pinMedia(html) {
  const video = html.match(/"contentUrl"\s*:\s*"(https:\/\/v\d*\.pinimg\.com\/[^"]+\.mp4)"/)?.[1] || meta(html, "og:video");
  const image = meta(html, "og:image");
  return { video: video?.endsWith(".mp4") ? video : null, image };
}

export async function pinterest(target) {
  const { res } = await safeFetch(target, PAGE);
  const { video, image } = pinMedia(await res.text());
  if (video) {
    const v = await probe("MP4", video, MEDIA);
    if (v) return [{ type: "video", preview: v.url, versions: [v] }];
  }
  if (!image) return [];
  const original = image.replace(/\/\d+x\d*\//, "/originals/");
  const found = [await probe("Original", original, MEDIA), await probe("Standard", image, MEDIA)].filter(v => v?.type.startsWith("image/"));
  return found.length ? [{ type: "photo", preview: image, versions: found }] : [];
}
