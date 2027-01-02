// Site responses are simulated, so these check our code, not whether a site has changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/src/index.js";

const call = async (path, env = {}) => {
  const res = await worker.fetch(new Request("https://w.test" + path), env);
  return { status: res.status, headers: res.headers, body: res.headers.get("content-type")?.includes("json") ? await res.json() : null };
};
const extract = (url, env) => call(`/api/extract?url=${encodeURIComponent(url)}`, env);
const file = type => new Response("x", { status: 206, headers: { "content-type": type, "content-range": "bytes 0-0/2048" } });
const mock = fn => { globalThis.fetch = async (u, init) => fn(new URL(u), init); };
const pin = data => Response.json({ resource_response: { data } });

test("Google Maps video link still works", async () => {
  mock(u => {
    if (u.hostname === "maps.app.goo.gl") return new Response(null, { status: 302, headers: { location: "https://www.google.com/maps/@1,2,3a,75y/data=!6shttps:%2F%2Flh3.googleusercontent.com%2Fgps-cs-s%2FABC123%3Dw400" } });
    if (u.hostname === "www.google.com") return new Response("ok");
    return file(u.pathname.endsWith("=dv") || u.pathname.endsWith("=m22") ? "video/mp4" : "image/jpeg");
  });
  const { body } = await extract("https://maps.app.goo.gl/abc");
  assert.equal(body.media[0].type, "video");
  assert.deepEqual(body.media[0].versions.map(v => v.label), ["Original", "720p"]);
});

test("X video asks as Googlebot", async () => {
  mock((u, init) => {
    if (u.hostname !== "cdn.syndication.twimg.com") return file("video/mp4");
    assert.equal(init.headers["User-Agent"], "Googlebot");
    return Response.json({ mediaDetails: [{ type: "video", video_info: { variants: [{ content_type: "video/mp4", bitrate: 1, url: "https://video.twimg.com/a/vid/1280x720/a.mp4" }] } }] });
  });
  const { body } = await extract("https://x.com/a/status/1234567890");
  assert.equal(body.media[0].versions[0].label, "720p");
});

const bsky = embed => mock(u => {
  if (u.pathname.endsWith("resolveHandle")) return Response.json({ did: "did:plc:abc" });
  if (u.pathname.endsWith("getPostThread")) return Response.json({ thread: { post: { author: { did: "did:plc:abc" }, ...embed } } });
  if (u.hostname === "plc.directory") return Response.json({ service: [{ type: "AtprotoPersonalDataServer", serviceEndpoint: "https://morel.us-east.host.bsky.network" }] });
  return file("image/jpeg");
});

test("Bluesky photo and video", async () => {
  bsky({ embed: { images: [{ fullsize: "https://cdn.bsky.app/img/f", thumb: "https://cdn.bsky.app/img/t" }] } });
  assert.equal((await extract("https://bsky.app/profile/a.bsky.social/post/xyz")).body.media[0].type, "photo");
  bsky({ embed: { cid: "bafy", playlist: "https://video.bsky.app/p.m3u8" }, record: { embed: { video: { size: 500000 } } } });
  const v = (await extract("https://bsky.app/profile/a.bsky.social/post/xyz")).body.media[0].versions[0];
  assert.match(v.url, /getBlob\?did=did%3Aplc%3Aabc&cid=bafy/);
  assert.equal(v.bytes, 500000);
});

test("Pinterest photo, MP4 video and stream-only video", async () => {
  const run = data => {
    mock(u => u.pathname.startsWith("/resource/") ? pin(data)
      : u.hostname.endsWith("pinterest.com") ? new Response("ok")
      : file(u.pathname.endsWith(".mp4") ? "video/mp4" : "image/jpeg"));
    return extract("https://www.pinterest.com/pin/1/");
  };
  assert.equal((await run({ images: { orig: { url: "https://i.pinimg.com/originals/a.jpg" } } })).body.media[0].type, "photo");
  const mp4 = await run({ videos: { video_list: { V_720P: { url: "https://v1.pinimg.com/videos/mc/720p/a.mp4", height: 1280, width: 720 } } } });
  assert.equal(mp4.body.media[0].versions[0].label, "720p");
  const hls = await run({ story_pin_data: { pages: [{ blocks: [{ video: { video_list: { V_HLSV3: { url: "https://v1.pinimg.com/videos/iht/hls/a.m3u8" } } } }] }] } });
  assert.equal(hls.body.media[0].type, "video");
});

test("Streamable", async () => {
  mock(u => u.hostname === "api.streamable.com"
    ? Response.json({ files: { mp4: { url: "https://cdn-cf-east.streamable.com/v.mp4", height: 720 } } })
    : file("video/mp4"));
  assert.equal((await extract("https://streamable.com/abc12")).body.media[0].versions[0].label, "720p");
});

test("unsupported and look-alike addresses are refused", async () => {
  mock(() => assert.fail("must not fetch"));
  for (const u of ["https://example.com/", "http://x.com/a/status/1", "https://x.com.evil.com/a/status/1", "nonsense"]) {
    assert.equal((await extract(u)).status, 400, u);
  }
  assert.equal((await call("/api/download?url=https://example.com/a.mp4")).status, 400);
});

test("server platforms follow BACKEND_URL", async () => {
  assert.equal((await call("/api/platforms")).body.server, false);
  assert.match((await extract("https://www.instagram.com/reel/a/")).body.error, /switched on/);
  mock((u, init) => {
    assert.equal(init.headers["X-Api-Key"], "k");
    return Response.json({ media: [{ type: "file", versions: [] }] });
  });
  assert.equal((await extract("https://www.instagram.com/reel/a/", { BACKEND_URL: "https://b.test", BACKEND_KEY: "k" })).body.media[0].type, "file");
});

test("download sends an attachment", async () => {
  mock(() => new Response("x", { headers: { "content-type": "video/mp4" } }));
  assert.match((await call("/api/download?url=https://video.twimg.com/a.mp4")).headers.get("content-disposition"), /attachment/);
});
