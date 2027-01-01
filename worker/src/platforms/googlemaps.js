// Same extraction logic as the original single-file Worker.
import { safeFetch, probe } from "../http.js";

export const PAGE_HOST = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
// Video files redirect from googleusercontent.com to googlevideo.com.
export const MEDIA_HOST = /(^|\.)(googleusercontent\.com|ggpht\.com|googlevideo\.com)$/;
// Addresses Maps uses when one particular photo or video is open.
const OPENED = /,3a,|!2e10|!6s/;
const VIDEO = [["Original", "dv"], ["1080p", "m37"], ["720p", "m22"], ["360p", "m18"]];
const PHOTO = [["Original", "s0"], ["1920px", "s1920"], ["1280px", "s1280"], ["640px", "s640"]];
const REFERER = { Referer: "https://www.google.com/" };

export function findMedia(text) {
  let s = text.replace(/\\+u003d/g, "=").replace(/\\+u0026/g, "&").replace(/\\+\//g, "/");
  for (let i = 0; i < 2; i++) s = s.replace(/%25/g, "%").replace(/%3A/gi, ":").replace(/%2F/gi, "/").replace(/%3D/gi, "=");
  const re = /https:\/\/(?:lh|gz)\d\.googleusercontent\.com\/(?:p|gps-cs-s|gps-cs|geougc-cs|gpms-cs-s|gps-proxy)\/[\w\-\/]+/g;
  return [...new Set(s.match(re) || [])];
}

async function versions(base, list, wanted) {
  const found = await Promise.all(list.map(([l, s]) => probe(l, `${base}=${s}`, MEDIA_HOST, REFERER)));
  return found.filter(v => v?.type.startsWith(wanted));
}

// Try video first: a video link also has a thumbnail image, so asking for photos first would mistake it for a photo.
async function describe(base) {
  const videos = await versions(base, VIDEO, "video/");
  if (videos.length) return { type: "video", preview: videos.at(-1).url, versions: videos };
  const photos = await versions(base, PHOTO, "image/");
  return photos.length ? { type: "photo", preview: `${base}=s640`, versions: photos } : null;
}

export async function googlemaps(target) {
  const { res, url } = await safeFetch(target, PAGE_HOST);
  // The link itself names the opened item. Read the page only if it is an item view without an address.
  let bases = findMedia(url);
  if (!bases.length && OPENED.test(decodeURIComponent(url))) bases = findMedia(await res.text()).slice(0, 1);
  if (!bases.length) throw Object.assign(new Error("This looks like a map or place link. Open one photo or video, tap Share, and paste that link."), { status: 404 });
  return (await Promise.all(bases.slice(0, 1).map(describe))).filter(Boolean);
}
