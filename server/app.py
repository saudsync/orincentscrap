"""Optional yt-dlp server for platforms a Cloudflare Worker cannot handle."""
import base64, hashlib, hmac, json, os, re, shutil, tempfile, threading, time
from urllib.parse import urlsplit

import yt_dlp
from flask import Flask, after_this_request, jsonify, request, send_file

app = Flask(__name__)
KEY = os.environ.get("API_KEY", "")
PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")
MAX_BYTES = int(os.environ.get("MAX_MB", "300")) * 1024 * 1024
SLOTS = threading.Semaphore(int(os.environ.get("MAX_JOBS", "2")))
HOSTS = re.compile(r"(^|\.)(instagram\.com|facebook\.com|fb\.watch|reddit\.com|redd\.it|vimeo\.com|dailymotion\.com|dai\.ly|tiktok\.com|twitch\.tv|soundcloud\.com|tumblr\.com|linkedin\.com|snapchat\.com|rumble\.com)$")
BASE = {"quiet": True, "no_warnings": True, "noplaylist": True, "socket_timeout": 20,
        # Never fall back to the generic extractor: it would fetch arbitrary addresses.
        "allowed_extractors": ["default", "-generic"]}


def supported(url):
    p = urlsplit(url)
    return p.scheme == "https" and p.port is None and not p.username and bool(HOSTS.search(p.hostname or ""))


def sign(data):
    body = base64.urlsafe_b64encode(json.dumps(data).encode()).decode()
    mac = hmac.new(KEY.encode(), body.encode(), hashlib.sha256).hexdigest()
    return f"{body}.{mac}"


def unsign(token):
    body, _, mac = token.partition(".")
    good = hmac.new(KEY.encode(), body.encode(), hashlib.sha256).hexdigest()
    if not KEY or not hmac.compare_digest(good.encode(), mac.encode()):
        return None
    data = json.loads(base64.urlsafe_b64decode(body))
    return data if data["exp"] > time.time() else None


def options(info):
    heights = sorted({f["height"] for f in info.get("formats", []) if f.get("height") and f.get("vcodec") != "none"}, reverse=True)
    if heights:
        return [(f"{h}p", f"bv*[height<={h}]+ba/b[height<={h}]") for h in heights[:4]]
    if info.get("vcodec") == "none" or info.get("acodec") not in (None, "none"):
        if info.get("ext") in ("mp3", "m4a", "opus"):
            return [("Audio", "ba/b")]
    return [("Best quality", "bv*+ba/b")]


@app.get("/health")
def health():
    return jsonify(ok=True, yt_dlp=yt_dlp.version.__version__)


@app.get("/extract")
def extract():
    if not KEY or not hmac.compare_digest(request.headers.get("X-Api-Key", "").encode(), KEY.encode()):
        return jsonify(error="Not allowed."), 401
    url = request.args.get("url", "")
    if not supported(url):
        return jsonify(error="This link isn't from a supported site."), 400
    try:
        with yt_dlp.YoutubeDL(BASE) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as err:
        app.logger.warning("extract failed: %s", err)
        return jsonify(error="Couldn't read this post. It may be private, photo only, or blocked by the site."), 404
    entries = [e for e in info.get("entries", []) if e] if info.get("entries") is not None else [info]
    media = []
    for index, item in enumerate(entries[:10], 1):
        versions = [{"label": label, "bytes": 0, "url": f"{PUBLIC_URL}/file?t=" + sign(
            {"u": url, "f": fmt, "i": index if len(entries) > 1 else 0, "exp": int(time.time()) + 3600})}
            for label, fmt in options(item)]
        media.append({"type": "file", "preview": item.get("thumbnail"), "versions": versions})
    return jsonify(media=media)


@app.get("/file")
def file():
    data = unsign(request.args.get("t", ""))
    if not data or not supported(data["u"]):
        return jsonify(error="This download link has expired. Paste the post link again."), 403
    if not SLOTS.acquire(blocking=False):
        return jsonify(error="The server is busy. Try again in a minute."), 429
    folder = tempfile.mkdtemp()
    try:
        opts = {**BASE, "format": data["f"], "merge_output_format": "mp4", "max_filesize": MAX_BYTES,
                "outtmpl": os.path.join(folder, "%(autonumber)s.%(ext)s")}
        if data["i"]:
            opts.update(noplaylist=False, playlist_items=str(data["i"]))
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([data["u"]])
        done = [os.path.join(folder, n) for n in os.listdir(folder) if not n.endswith((".part", ".ytdl"))]
        if not done:
            raise RuntimeError("no file (possibly over the size limit)")
        path = max(done, key=os.path.getsize)

        @after_this_request
        def cleanup(response):
            response.call_on_close(lambda: shutil.rmtree(folder, ignore_errors=True))
            return response

        response = send_file(path, as_attachment=True, download_name=f"orincentscrap-{int(time.time())}{os.path.splitext(path)[1]}")
        response.direct_passthrough = False
        return response
    except Exception as err:
        shutil.rmtree(folder, ignore_errors=True)
        app.logger.warning("download failed: %s", err)
        return jsonify(error="Download failed. The file may be too large or the site blocked it."), 502
    finally:
        SLOTS.release()
