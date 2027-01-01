import { getJson, probe } from "../http.js";

const API = /^api\.streamable\.com$/;
export const STREAMABLE_MEDIA = /(^|\.)streamable\.com$/;

export async function streamable(target) {
  const code = new URL(target).pathname.match(/^\/(?:[eos]\/)?([a-z0-9]+)/i)?.[1];
  if (!code) throw new Error("Paste the link of one Streamable video.");
  const data = await getJson(`https://api.streamable.com/videos/${code}`, API);
  const files = Object.values(data.files || {}).filter(f => f.url).sort((a, b) => (b.height || 0) - (a.height || 0));
  const v = (await Promise.all(files.map(f => probe(f.height ? `${f.height}p` : "MP4", f.url.replace(/^\/\//, "https://"), STREAMABLE_MEDIA)))).filter(Boolean);
  return v.length ? [{ type: "video", preview: v.at(-1).url, versions: v }] : [];
}
