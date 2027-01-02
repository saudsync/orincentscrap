import { parse, allowed, safeFetch } from "./http.js";
// googlemaps.js is the original working Worker, unchanged. Google links are handed straight to it.
import googlemaps from "./platforms/googlemaps.js";
import { x } from "./platforms/x.js";
import { bluesky, BLUESKY_MEDIA } from "./platforms/bluesky.js";
import { pinterest, pinterestDebug } from "./platforms/pinterest.js";
import { streamable, STREAMABLE_MEDIA } from "./platforms/streamable.js";
import { server, SERVER_HOSTS } from "./platforms/server.js";

const ROUTES = [
  [/^((www|mobile)\.)?(x|twitter)\.com$/, x],
  [/^bsky\.app$/, bluesky],
  [/^(pin\.it|([a-z]{2,3}\.|www\.)?pinterest\.(com|co\.uk|ca|de|fr|in|com\.au|com\.mx))$/, pinterest],
  [/^(www\.)?streamable\.com$/, streamable],
  [SERVER_HOSTS, server],
];
const VERSION = "v6";
const GOOGLE_PAGE = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|co\.in)|consent\.google\.com)$/;
const GOOGLE_MEDIA = /(^|\.)(googleusercontent\.com|ggpht\.com|googlevideo\.com)$/;
const DOWNLOAD_HOSTS = [/^(video|pbs)\.twimg\.com$/, /^[a-z0-9-]+\.pinimg\.com$/, BLUESKY_MEDIA, STREAMABLE_MEDIA];

export const route = target => { const u = parse(target); return ROUTES.find(([re]) => allowed(u, re))?.[1]; };

export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*" };
    const json = (body, status = 200) => Response.json(body, { status, headers: cors });
    const { pathname, searchParams } = new URL(request.url);
    const target = searchParams.get("url") || "";
    try {
      const google = pathname === "/api/download" ? GOOGLE_MEDIA : GOOGLE_PAGE;
      if (allowed(parse(target), google)) return await googlemaps.fetch(request, env);
      if (pathname === "/api/version") return json({ version: VERSION });
      if (pathname === "/api/debug" && route(target) === pinterest) return json(await pinterestDebug(target));
      if (pathname === "/api/platforms") return json({ server: Boolean(env.BACKEND_URL) });
      if (pathname === "/api/extract") {
        const handler = route(target);
        if (!handler) return json({ error: "This link isn't from a supported site." }, 400);
        const media = await handler(target, env);
        return media.length ? json({ media }) : json({ error: "No downloadable photo or video was found on this link." }, 404);
      }
      if (pathname === "/api/download") {
        const u = parse(target);
        const hosts = DOWNLOAD_HOSTS.find(re => allowed(u, re));
        if (!hosts) return json({ error: "That file isn't available." }, 400);
        const { res } = await safeFetch(target, hosts);
        const type = res.headers.get("content-type") || "";
        if (!res.ok || !/^(video|image)\//.test(type)) return json({ error: `That file isn't available (${res.status} ${type}).` }, 404);
        const ext = type.split("/")[1].split(";")[0].replace("jpeg", "jpg").replace("quicktime", "mov");
        const length = res.headers.get("content-length");
        return new Response(res.body, { headers: { ...(length && { "Content-Length": length }), ...cors, "Content-Type": type, "Content-Disposition": `attachment; filename="orincentscrap-${Date.now()}.${ext}"` } });
      }
      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: err.message }, err.status || 400);
    }
  }
};
