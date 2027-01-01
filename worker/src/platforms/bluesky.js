import { getJson, probe } from "../http.js";

const API = /^(public\.api\.bsky\.app|plc\.directory)$/;
export const BLUESKY_MEDIA = /^(cdn\.bsky\.app|bsky\.social|[a-z0-9-]+\.[a-z-]+\.host\.bsky\.network)$/;
const XRPC = "https://public.api.bsky.app/xrpc";

export async function bluesky(target) {
  const m = new URL(target).pathname.match(/^\/profile\/([^/]+)\/post\/([\w]+)/);
  if (!m) throw new Error("Paste the link of one Bluesky post.");
  let [, actor, rkey] = m;
  if (!actor.startsWith("did:")) actor = (await getJson(`${XRPC}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`, API)).did;
  const uri = `at://${actor}/app.bsky.feed.post/${rkey}`;
  const { thread } = await getJson(`${XRPC}/app.bsky.feed.getPostThread?depth=0&parentHeight=0&uri=${encodeURIComponent(uri)}`, API);
  let embed = thread?.post?.embed;
  if (embed?.media) embed = embed.media; // quote post with attached media

  if (embed?.images) {
    const found = await Promise.all(embed.images.map(async i => {
      const v = await probe("Full size", i.fullsize, BLUESKY_MEDIA);
      return v && { type: "photo", preview: i.thumb, versions: [v] };
    }));
    return found.filter(Boolean);
  }
  if (embed?.cid && actor.startsWith("did:plc:")) {
    const doc = await getJson(`https://plc.directory/${actor}`, API);
    const pds = doc.service?.find(s => s.type === "AtprotoPersonalDataServer")?.serviceEndpoint;
    const v = pds && await probe("Original", `${pds}/xrpc/com.atproto.sync.getBlob?did=${actor}&cid=${embed.cid}`, BLUESKY_MEDIA);
    if (v) return [{ type: "video", preview: v.url, versions: [v] }];
  }
  return [];
}
