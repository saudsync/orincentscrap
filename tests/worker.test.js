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

test("X falls back between sources", async () => {
  mock(u => {
    if (u.hostname === "api.fxtwitter.com") return new Response("no", { status: 403 });
    if (u.hostname === "api.vxtwitter.com") return Response.json({ media_extended: [{ type: "video", url: "https://video.twimg.com/a/vid/1280x720/a.mp4" }] });
    return file("video/mp4");
  });
  assert.equal((await extract("https://x.com/a/status/1234567890")).body.media[0].versions[0].label, "720p");
  mock(u => u.hostname === "api.fxtwitter.com"
    ? Response.json({ code: 200, status: { media: { photos: [{ url: "https://pbs.twimg.com/media/a.jpg?name=orig" }] } } })
    : file("image/jpeg"));
  assert.equal((await extract("https://x.com/a/status/1234567890")).body.media[0].versions[0].url, "https://pbs.twimg.com/media/a.jpg?name=orig");
});

// The exact addresses the two reported Maps links redirect to (cut after the file address).
test("Google Maps grass-cs links", async () => {
  for (const [kind, id] of [["2", "AL4_8WiUT_GwqvvYwKDaMerEJ1SdeWRSN_sYHHb"], ["5", "AL4_8WhWOJv-L-gmqvgO2YocEki1JjLjo2DU9g"]]) {
    const long = `https://www.google.com/maps/place/Great+Mosque+of+Xi'an/data=!3m4!1e${kind}!3m2!2e10!6shttps:%2F%2Flh3.googleusercontent.com%2Fgrass-cs%2F${id}=w640-h800-n-k-no!4m7`;
    mock(u => {
      if (u.hostname === "maps.app.goo.gl") return new Response(null, { status: 302, headers: { location: long } });
      if (u.hostname === "www.google.com") return new Response("ok");
      assert.ok(u.pathname.startsWith(`/grass-cs/${id}=`));
      return file(kind === "5" && /=(dv|m22)$/.test(u.pathname) ? "video/mp4" : "image/jpeg");
    });
    const { body } = await extract("https://maps.app.goo.gl/test");
    assert.equal(body.media[0].type, kind === "5" ? "video" : "photo");
  }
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
      : u.hostname === "widgets.pinterest.com" ? Response.json({ data: [data] })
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

test("Pinterest still works when both data sources are blocked", async () => {
  const run = html => {
    mock(u => u.pathname.startsWith("/resource/") || u.hostname === "widgets.pinterest.com" ? new Response("no", { status: 403 })
      : u.hostname.endsWith("pinterest.com") ? new Response(html)
      : file(u.pathname.endsWith(".mp4") ? "video/mp4" : "image/jpeg"));
    return extract("https://www.pinterest.com/pin/1/");
  };
  const photo = await run('<meta property="og:image" content="https://i.pinimg.com/736x/a/b.jpg">');
  assert.equal(photo.body.media[0].versions[0].url, "https://i.pinimg.com/originals/a/b.jpg");
  const clip = await run('<script>{"@type":"VideoObject","contentUrl":"https://v1.pinimg.com/videos/iht/hls/a.m3u8"}</script>');
  assert.equal(clip.body.media[0].type, "video");
});

test("Bluesky photos are requested as JPG", async () => {
  bsky({ embed: { images: [{ fullsize: "https://cdn.bsky.app/img/feed_fullsize/plain/did/cid", thumb: "https://cdn.bsky.app/t" }] } });
  assert.match((await extract("https://bsky.app/profile/a.bsky.social/post/xyz")).body.media[0].versions[0].url, /cid@jpeg$/);
});
