const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const parse = u => { try { return new URL(u); } catch { return null; } };
export const allowed = (u, re) => u && u.protocol === "https:" && re.test(u.hostname);

// Follow redirects by hand so every hop is checked against the allowed hosts.
export async function safeFetch(url, hosts, init = {}) {
  let u = parse(url);
  for (let i = 0; i < 6; i++) {
    if (!allowed(u, hosts)) throw new Error("That link isn't supported.");
    if (u.hostname === "consent.google.com") { u = parse(u.searchParams.get("continue")); continue; }
    const google = /(^|\.)(google\.(com|co\.in)|goo\.gl)$/.test(u.hostname);
    const res = await fetch(u, { ...init, redirect: "manual", headers: { "User-Agent": UA, ...(google && { Cookie: "CONSENT=YES+; SOCS=CAI" }), ...init.headers } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { u = new URL(next, u); continue; }
    return { res, url: u.href };
  }
  throw new Error("Too many redirects.");
}

export async function getJson(url, hosts, headers = {}) {
  const { res } = await safeFetch(url, hosts, { headers: { Accept: "application/json", ...headers } });
  if (!res.ok) throw new Error(`This post is private, deleted or temporarily unavailable. (${new URL(url).hostname} answered ${res.status})`);
  return res.json();
}

// Ask for one byte to learn whether a file exists, its type and its size.
export async function probe(label, url, hosts, headers = {}) {
  try {
    const { res } = await safeFetch(url, hosts, { headers: { ...headers, Range: "bytes=0-0" } });
    await res.body?.cancel();
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    const total = res.headers.get("content-range")?.split("/")[1] || (res.status === 200 && res.headers.get("content-length"));
    return { label, url, type, bytes: Number(total) || 0 };
  } catch { return null; }
}
