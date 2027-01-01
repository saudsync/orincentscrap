// Platforms handled by the optional yt-dlp server in /server.
export const SERVER_HOSTS = /(^|\.)(instagram\.com|facebook\.com|fb\.watch|reddit\.com|redd\.it|vimeo\.com|dailymotion\.com|dai\.ly|tiktok\.com|twitch\.tv|soundcloud\.com|tumblr\.com|linkedin\.com|snapchat\.com|rumble\.com)$/;

export async function server(target, env) {
  if (!env.BACKEND_URL) throw new Error("This platform isn't switched on yet.");
  const res = await fetch(`${env.BACKEND_URL.replace(/\/$/, "")}/extract?url=${encodeURIComponent(target)}`, { headers: { "X-Api-Key": env.BACKEND_KEY || "" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The download server is busy. Try again in a minute.");
  return data.media;
}
