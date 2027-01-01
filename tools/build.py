"""Writes every HTML page and the sitemap. Edit this file, then run: python3 tools/build.py"""
import html, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, DATE = "https://orincentscrap.sbs", "2027-01-01"

# slug, name, dot colour, needs server, example link, what you get, how to copy the link
PLATFORMS = [
    ("google-maps", "Google Maps", "#34a853", False, "https://maps.app.goo.gl/...", "photos and videos", "Open one photo or video itself (not just the place), tap Share and copy the link."),
    ("x", "X (Twitter)", "#6b7a83", False, "https://x.com/name/status/...", "photos, videos and GIFs from public posts", "Open the post, tap Share, then Copy link."),
    ("bluesky", "Bluesky", "#1185fe", False, "https://bsky.app/profile/name/post/...", "photos and videos from public posts", "Open the post, tap Share, then Copy link to post."),
    ("pinterest", "Pinterest", "#e60023", False, "https://pin.it/...", "pin images and MP4 video pins", "Open the pin, tap Share, then Copy link."),
    ("streamable", "Streamable", "#0f90fa", False, "https://streamable.com/...", "public videos", "Open the video and copy its address."),
    ("instagram", "Instagram", "#d62976", True, "https://www.instagram.com/reel/...", "public reels and video posts", "Open the reel, tap Share, then Copy link."),
    ("facebook", "Facebook", "#1877f2", True, "https://www.facebook.com/watch/?v=...", "public videos and reels", "Open the video, tap Share, then Copy link."),
    ("reddit", "Reddit", "#ff4500", True, "https://www.reddit.com/r/.../comments/...", "public video posts, with sound", "Open the post, tap Share, then Copy link."),
    ("vimeo", "Vimeo", "#1ab7ea", True, "https://vimeo.com/...", "public videos", "Open the video and copy its address."),
    ("dailymotion", "Dailymotion", "#0066dc", True, "https://www.dailymotion.com/video/...", "public videos", "Open the video, tap Share and copy the link."),
]
NAV = [("/", "Download"), ("/supported-sites.html", "Supported sites"), ("/how-to.html", "How to use"), ("/faq.html", "FAQ"), ("/about.html", "About"), ("/contact.html", "Contact")]
FAQ = [
    ("Is Orincentscrap free?", "Yes. There is no charge and no account to create."),
    ("Which sites work?", "See the supported sites page. It lists what you can save from each one."),
    ("Do you add a watermark?", "No. We add nothing to your file. A mark already inside the original stays there."),
    ("Which qualities can I download?", "Only the versions the source site provides. A 720p upload has no 1080p version."),
    ("Why is my link not working?", "The link must open a single public post. Private, deleted, age restricted or login only posts can't be read. Sites also change their pages from time to time."),
    ("Does it work on a phone?", "Yes. It runs in the browser on Android, iPhone and computers."),
    ("Can I download several links?", "Yes, up to five at once, one per line."),
    ("Can I reuse what I download?", "Only if it is your own upload or the owner has given you permission."),
]


def chips():
    return '<div class="chips">' + "".join(
        f'<a href="/downloaders/{s}.html" style="--c:{c}"' + (" data-server hidden" if server else "") + f">{n}</a>"
        for s, n, c, server, *_ in PLATFORMS) + "</div>"


def form(placeholder):
    return f'''<form id="form">
<label for="urls">Post or video link</label>
<div class="box"><textarea id="urls" rows="2" placeholder="{html.escape(placeholder)}" required></textarea>
<button type="button" id="paste" class="ghost">Paste</button><button id="go" class="go">Download</button></div>
</form>
<p id="status" role="status"></p>
<ul class="ticks"><li>Free</li><li>No sign-up</li><li>No added watermark</li></ul>'''


def faq(items):
    return "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in items)


def page(path, title, desc, body, tool=False, noindex=False, schema=None):
    url = f"{SITE}/{'' if path == 'index.html' else path}"
    cur = "/" if path == "index.html" else "/" + path
    nav = "".join(f'<a href="{h}"' + (' aria-current="page"' if h == cur else "") + f">{t}</a>" for h, t in NAV)
    links = "".join(f'<a href="/downloaders/{s}.html"' + (" data-server hidden" if sv else "") + f">{n} downloader</a>" for s, n, _, sv, *_ in PLATFORMS)
    ld = f'<script type="application/ld+json">{json.dumps(schema)}</script>\n' if schema else ""
    extra = '<meta name="robots" content="noindex">\n' if noindex else f'<link rel="canonical" href="{url}">\n'
    scripts = '<script src="/assets/js/config.js"></script>\n<script src="/assets/js/theme.js"></script>'
    out = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
{extra}<link rel="icon" href="/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Public+Sans:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/style.css">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Orincentscrap">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
{ld}{scripts}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap"><a class="brand" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Orincentscrap</a><nav aria-label="Main">{nav}<button type="button" id="theme">Theme</button></nav></div></header>
<main id="main">
{body}
</main>
<footer><div class="wrap"><div class="grid">
<div><h3>Orincentscrap</h3><p>Save your photos and videos from a link.</p></div>
<div><h3>Downloaders</h3>{links}</div>
<div><h3>Help</h3><a href="/how-to.html">How to use</a><a href="/faq.html">FAQ</a><a href="/about.html">About</a><a href="/contact.html">Contact</a></div>
<div><h3>Legal</h3><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/copyright.html">Copyright and removal</a></div>
</div><small>Orincentscrap is not affiliated with Google, X, Meta, Pinterest, Bluesky or any other site named here. Download only media you own or have permission to use.</small></div></footer>
{'<script src="/assets/js/app.js"></script>' if tool else ''}
</body>
</html>
'''
    target = ROOT / path
    target.parent.mkdir(exist_ok=True)
    target.write_text(out, encoding="utf-8")


STEPS = '''<ol class="steps grid"><li class="card"><h3>Copy the link</h3><p>In the app, tap Share on the post, then Copy link.</p></li>
<li class="card"><h3>Paste it here</h3><p>Drop the link into the box and tap Download.</p></li>
<li class="card"><h3>Save the file</h3><p>Pick a quality. The file goes to your Downloads folder.</p></li></ol>'''
COFFEE = '<p><a class="coffee" href="https://buymeacoffee.com/Orincentscrap" target="_blank" rel="noopener">Buy me a coffee</a> Support this free service.</p>'
RESULTS = '<div class="wrap"><div id="results" aria-live="polite"></div></div>'

home = f'''<div class="wrap hero"><div>
<h1>Found it online? <mark>Save a copy.</mark></h1>
<p class="lead">Paste the link to a public photo or video from Google Maps, X, Bluesky, Pinterest and more. No account needed.</p>
{form("https://maps.app.goo.gl/...")}
{chips()}
</div><div class="phone" aria-hidden="true"><b>Saved</b><div class="tiles">{"<i></i>" * 9}</div></div></div>
{RESULTS}
<div class="wrap">
<div class="strip"><div><b>Free</b><span>No paywall</span></div><div><b>No sign-up</b><span>Just paste a link</span></div><div><b>Any device</b><span>Phone, tablet or PC</span></div><div><b>Up to 5</b><span>Links at a time</span></div></div>
<section class="block"><h2>Three steps. <mark>No account.</mark></h2>{STEPS}</section>
<section class="block"><h2>Why use Orincentscrap</h2><div class="grid">
<div class="card"><h3>Original quality</h3><p>Choose from the versions the source site actually provides.</p></div>
<div class="card"><h3>Nothing to install</h3><p>It runs in your browser on Android, iPhone and computers.</p></div>
<div class="card"><h3>Your uploads, back again</h3><p>Recover photos and videos you posted but no longer have on your phone.</p></div>
<div class="card"><h3>No social login</h3><p>We never ask for a password to any site.</p></div></div></section>
<section class="block"><h2>Common questions</h2>{faq(FAQ[:5])}<p><a href="/faq.html">Read all questions</a></p>{COFFEE}</section>
</div>'''
page("index.html", "Photo & Video Downloader by Link | Orincentscrap",
     "Save public photos and videos from Google Maps, X, Bluesky, Pinterest and more by pasting a link. Free, no account.", home, tool=True,
     schema={"@context": "https://schema.org", "@type": "WebApplication", "name": "Orincentscrap", "url": SITE + "/", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}})

for slug, name, _, server, example, what, copy in PLATFORMS:
    notice = f'<p class="notice" data-server-off>{name} downloads aren\'t switched on yet. <a href="/supported-sites.html">See what works now</a>.</p>' if server else ""
    body = f'''<div class="wrap page"><h1>{name} downloader</h1><p class="lead">Save {what} by pasting a link.</p>{notice}{form(example)}</div>
{RESULTS}
<div class="wrap page"><h2>How to get the link</h2><p>{copy}</p><h2>Steps</h2>{STEPS}
<h2>If it doesn't work</h2><p>Check that the link opens one public post. Private, deleted and login only posts can't be read.</p></div>'''
    page(f"downloaders/{slug}.html", f"{name} Downloader | Orincentscrap", f"Save {what} from {name} by link. Free, no account.", body, tool=True, noindex=server)


def text(path, title, desc, inner, **kw):
    page(path, f"{title} | Orincentscrap", desc, f'<div class="wrap page"><h1>{title}</h1>{inner}</div>', **kw)


cards = "".join(f'<a class="card" href="/downloaders/{s}.html"' + (" data-server hidden" if sv else "") + f'><h3>{n}</h3><p>{w[0].upper() + w[1:]}</p></a>' for s, n, _, sv, _, w, _ in PLATFORMS)
text("supported-sites.html", "Supported sites", "Which sites Orincentscrap can download from, and what you can save.",
     f'<div class="grid">{cards}</div><p>Sites change often. If a public link fails, <a href="/contact.html">tell us</a>.</p>')
text("how-to.html", "How to use", "Step by step guide to saving photos and videos by link on Android, iPhone or computer.",
     "<p>You only need a link and a browser.</p>" + STEPS
     + "".join(("<div data-server hidden>" if sv else "<div>") + f"<h2>{n}</h2><p>{c}</p></div>" for _, n, _, sv, _, _, c in PLATFORMS)
     + "<h2>Where is my file?</h2><p>Look in your browser's downloads list or your Downloads folder. On iPhone, check the Files app.</p>")
text("faq.html", "Frequently asked questions", "Answers about links, quality, privacy and downloads.", faq(FAQ))
text("about.html", "About", "What Orincentscrap does and how to use it responsibly.",
     "<p>Orincentscrap is a small free tool for saving photos and videos by link, such as your own uploads you no longer have on your phone.</p><h2>Fair use of the tool</h2><p>Save your own uploads, or media you have permission to use. See the <a href=\"/terms.html\">terms</a>.</p>")
text("contact.html", "Contact", "Report a broken link, ask a question or send a removal concern.",
     '<p>Report a problem or ask a question by <a href="https://github.com/saudsync/orincentscrap/issues">opening an issue on GitHub</a>. Include the site name and the message you saw.</p>')
text("privacy.html", "Privacy policy", "How Orincentscrap handles the links you paste.",
     "<p>Links you paste are sent to our Cloudflare Worker so it can find the media. For some sites they are also sent to our download server, which holds a file only while sending it to you and then deletes it. That server may log errors that include the link.</p><p>We set no cookies. Your light or dark theme choice is kept in your browser.</p><p>GitHub (hosting), Cloudflare (processing), our server host, Google (fonts) and the sites you download from may log technical data such as your IP address under their own policies.</p>")
text("terms.html", "Terms of use", "Rules for using Orincentscrap.",
     "<p>Use this tool only for media you own or have permission to save. Photos and videos belong to their creators. Do not repost them without permission.</p><p>You are responsible for following each site's terms and the law where you live. Do not use the tool to get around private accounts, paywalls or copy protection.</p><p>The service is provided as is, with no guarantee that it will keep working.</p>")
text("copyright.html", "Copyright and removal", "How to report copyright concerns.",
     '<p>Orincentscrap does not keep a library of media. Files are fetched from the source site when a visitor asks.</p><p>To remove a post, report it to the site where it is published. For concerns about this site, <a href="/contact.html">contact us</a>.</p>')
text("404.html", "Page not found", "Page not found.", '<p>This address doesn\'t match any page. <a href="/">Go to the download page</a>.</p>', noindex=True)

urls = ["", "supported-sites.html", "how-to.html", "faq.html", "about.html", "contact.html", "privacy.html", "terms.html", "copyright.html"]
urls += [f"downloaders/{p[0]}.html" for p in PLATFORMS if not p[3]]
(ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{SITE}/{u}</loc><lastmod>{DATE}</lastmod></url>\n" for u in urls) + "</urlset>\n")
