import { getJson, probe } from "../http.js";

const API = /^(public\.api\.bsky\.app|plc\.directory)$/;
export const BLUESKY_MEDIA = /^(cdn\.bsky\.app|bsky\.social|([a-z0-9-]+\.)+host\.bsky\.network)$/;
const XRPC = "https://public.api.bsky.app/xrpc";

// The video file lives on the author's own data server.
async function dataServer(did) {
  try {
    const url = did.startsWith("did:web:") ? `https://${did.slice(8)}/.well-known/did.json` : `https://plc.directory/${did}`;
    const doc = await getJson(url, did.startsWith("did:web:") ? new RegExp(`^${did.slice(8).replace(/\./g, "\\.")}$`) : API);
    return doc.service?.find(s => s.type === "AtprotoPersonalDataServer")?.serviceEndpoint || "https://bsky.social";
  } catch { return "https://bsky.social"; }
}

export async function bluesky(target) {
  const m = new URL(target).pathname.match(/^\/profile\/([^/]+)\/post\/([\w]+)/);
  if (!m) throw new Error("Paste the link of one Bluesky post.");
  let [, actor, rkey] = m;
  if (!actor.startsWith("did:")) actor = (await getJson(`${XRPC}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`, API)).did;
  const uri = `at://${actor}/app.bsky.feed.post/${rkey}`;
  const { thread } = await getJson(`${XRPC}/app.bsky.feed.getPostThread?depth=0&parentHeight=0&uri=${encodeURIComponent(uri)}`, API);
  const post = thread?.post;

  // Media can be on the post itself, beside a quote, or inside the quoted post.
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
    const found = await Promise.all(embed.images.map(async i => {
      // "@jpeg" asks Bluesky's image server for JPG. Without it the file can arrive as WebP.
      const jpg = `${i.fullsize.replace(/@\w+$/, "")}@jpeg`;
      const v = await probe("Full size (JPG)", jpg, BLUESKY_MEDIA) || await probe("Full size", i.fullsize, BLUESKY_MEDIA);
      return v && { type: "photo", preview: i.thumb, versions: [v] };
    }));
    return found.filter(Boolean);
  }

  const cid = embed?.cid || record?.video?.ref?.$link;
  if (!cid || !did) return [];
  // Built from the post's own data, so no trial request is needed.
  const url = `${(await dataServer(did)).replace(/\/$/, "")}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;
  const direct = !BLUESKY_MEDIA.test(new URL(url).hostname); // self-hosted servers: link to them directly
  return [{ type: "video", preview: url, versions: [{ label: "Original", url, bytes: record?.video?.size || 0, direct, save: true }] }];
}
