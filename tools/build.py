"""Writes every HTML page and the sitemap. Edit this file, then run: python3 tools/build.py"""
import html, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, DATE = "https://orincentscrap.sbs", "2027-01-02"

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
NAV = [("/supported-sites.html", "Supported sites"), ("/how-to.html", "How to use"), ("/faq.html", "FAQ"), ("/about.html", "About"), ("/contact.html", "Contact")]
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


def svg(d, size=22):
    return f'<svg viewBox="0 0 24 24" width="{size}" height="{size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{d}"/></svg>'


I = {
    "home": "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z", "grid": "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    "book": "M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2zM4 19a2 2 0 0 1 2-2h14", "help": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01",
    "info": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01", "mail": "M3 5h18v14H3zM3 7l9 6 9-6",
    "cup": "M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3M12 2v3",
    "down": "M12 4v10M8 10l4 4 4-4M5 20h14", "moon": "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
    "bars": "M4 6h16M4 12h16M4 18h16", "x": "M6 6l12 12M18 6L6 18",
    "device": "M3 5h13v10H3zM2 19h14M18 9h4v11h-4z", "user": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
    "hd": "M3 5h18v14H3zM7 9v6M11 9v6M7 12h4M14 9v6h1a3 3 0 0 0 0-6z", "shield": "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
    "redo": "M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5", "list": "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
}
NAV_ICONS = ["grid", "book", "help", "info", "mail"]


def icon(slug, name, colour):
    if (ROOT / f"assets/img/icons/{slug}.webp").exists():
        return f'<img class="site-icon" src="/assets/img/icons/{slug}.webp" alt="" width="24" height="24">'
    return f'<i class="site-icon letter" style="background:{colour}" aria-hidden="true">{name[0]}</i>'


def chips():
    return '<div class="chips">' + "".join(
        f'<a href="/downloaders/{s}.html"' + (" data-server hidden" if server else "") + f">{icon(s, n, c)}{n}</a>"
        for s, n, c, server, *_ in PLATFORMS) + "</div>"


def form(placeholder):
    return f'''<form id="form">
<label for="urls">Post or video link</label>
<div class="box"><textarea id="urls" rows="2" placeholder="{html.escape(placeholder)}" required></textarea>
<button type="button" id="paste" class="ghost">Paste</button><button id="go" class="go round" aria-label="Download" title="Download">{svg(I["down"], 26)}</button></div>
</form>
<p id="status" role="status"></p>
<ul class="ticks"><li>Free</li><li>No sign-up</li><li>No added watermark</li></ul>
<p class="help"><a href="/contact.html">Link not working?</a></p>'''


def faq(items):
    return "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in items)


def page(path, title, desc, body, tool=False, noindex=False, schema=None):
    url = f"{SITE}/{'' if path == 'index.html' else path}"
    cur = "/" if path == "index.html" else "/" + path
    mark = lambda h: ' aria-current="page"' if h == cur else ""
    nav = "".join(f'<a href="{h}"{mark(h)}>{t}</a>' for h, t in NAV)
    drawer = "".join(f'<a href="{h}"{mark(h)}>{svg(I[k])}{t}</a>' for (h, t), k in zip([("/", "Home")] + NAV, ["home"] + NAV_ICONS))
    brand = '<a class="brand" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Orincentscrap</a>'
    share = "".join(f'<a href="{u}" target="_blank" rel="noopener" aria-label="Share on {n}" title="Share on {n}">{icon(k, n, "")}</a>' for k, n, u in [
        ("facebook", "Facebook", "https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Forincentscrap.sbs%2F"),
        ("x", "X", "https://twitter.com/intent/tweet?url=https%3A%2F%2Forincentscrap.sbs%2F&amp;text=Orincentscrap"),
        ("pinterest", "Pinterest", "https://www.pinterest.com/pin/create/button/?url=https%3A%2F%2Forincentscrap.sbs%2F&amp;media=https%3A%2F%2Forincentscrap.sbs%2Fog-image.png"),
        ("bluesky", "Bluesky", "https://bsky.app/intent/compose?text=https%3A%2F%2Forincentscrap.sbs%2F")])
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
<header><div class="wrap">{brand}<nav class="links" aria-label="Main">{nav}</nav>
<a class="coffee" href="https://buymeacoffee.com/Orincentscrap" target="_blank" rel="noopener">{svg(I["cup"], 20)}Buy me a coffee</a>
<button type="button" id="theme" class="icon-btn" aria-label="Switch light or dark theme">{svg(I["moon"], 20)}</button>
<button type="button" id="menu" class="icon-btn" aria-label="Open menu">{svg(I["bars"], 20)}</button></div></header>
<dialog id="drawer" aria-label="Menu"><div class="top">{brand}<button type="button" id="close" class="icon-btn" aria-label="Close menu">{svg(I["x"], 20)}</button></div><nav>{drawer}</nav></dialog>
<main id="main">
{body}
</main>
<footer><div class="wrap"><div class="grid">
<div><a class="foot-brand" href="/"><img src="/favicon.svg" alt="" width="36" height="36">Orincentscrap</a><p>A free browser tool that turns the link of a public post into a photo or video file you can keep.</p><h3>Share this site</h3><div class="share">{share}<button type="button" id="share">More</button></div></div>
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
DETAILS = {
    "google-maps": ("Photos and videos you open in Google Maps, including ones you uploaded and no longer have on your phone.", "Photos: original, 1920px, 1280px or 640px. Videos: original, 1080p, 720p or 360p. Only the versions Google returns are listed.", "A link to a place or map is not enough. It must open one photo or video."),
    "x": ("Photos, videos and GIFs from a public post. If a post has several, each one is listed.", "Videos and GIFs are saved as MP4 in the sizes X provides. Photos come in original, large or small.", "Posts from protected accounts and deleted posts can't be read."),
    "bluesky": ("Pictures and videos attached to a public post, including media on a quote post.", "Pictures are saved at the full size Bluesky displays. Videos are the file that was uploaded.", "Text-only posts and link cards have no file to save."),
    "pinterest": ("The image or video of a single pin.", "Images are offered in original and standard size where available. Video pins download as MP4 when Pinterest provides one.", "Whole boards and profiles are not supported."),
    "streamable": ("A public Streamable video.", "MP4 in the sizes Streamable has prepared for that video.", "Expired, private or password protected videos can't be saved."),
    "instagram": ("Videos from public reels and posts.", "Up to four video qualities, depending on the post.", "Photo-only posts, stories and private accounts are not supported."),
    "facebook": ("Public videos and reels.", "Up to four video qualities, depending on the video.", "Photos, private groups and friends-only videos are not supported."),
    "reddit": ("Videos from public posts, with the sound joined to the picture.", "Up to four video qualities.", "Private communities and removed posts can't be read."),
    "vimeo": ("Public Vimeo videos.", "Up to four video qualities.", "Password protected, private and paid videos are not supported."),
    "dailymotion": ("Public Dailymotion videos.", "Up to four video qualities.", "Private and region blocked videos may not work."),
}

FEATURES = [
    ("down", "Free to use", "There is no subscription, no paywall and no account. Paste a link, pick a quality and the file is yours to keep offline."),
    ("cup", "Keep it free", "If the tool saved something that matters to you, a coffee helps keep it running."),
    ("device", "Works on any device", "Use it in the browser on Android, iPhone, tablet or computer. There is no app or extension to install."),
    ("user", "No sign-up or social login", "You never type a password for Instagram, X, Google or any other site. A public link is all it needs."),
    ("grid", "Several sites, one box", "Google Maps, X, Bluesky, Pinterest and Streamable links all go into the same box. The site is recognised from the address."),
    ("hd", "You choose the quality", "Each result lists the versions the source site actually provides, with the file size when it is known, so you can save data or keep full detail."),
    ("list", "Up to five links together", "Put each link on its own line and they are checked one after another. A link that fails shows its own message and the rest still work."),
    ("redo", "Get your own uploads back", "Lost a photo or video you posted earlier? Open your post, copy its link and download a copy again."),
    ("shield", "Private by design", "No cookies and no account history. We do not build a list of what you download. See the privacy policy for what hosting providers may log."),
]


def features():
    return '<div class="bento">' + "".join(f'<div class="card"><div class="ico">{svg(I[k])}</div><h3>{t}</h3><p>{d}</p></div>' for k, t, d in FEATURES) + "</div>"


def site_cards():
    return '<div class="sites">' + "".join(
        f'<a class="card" href="/downloaders/{s}.html"' + (" data-server hidden" if sv else "") + f'><h3>{icon(s, n, c)}{n}</h3><p>{DETAILS[s][0]} {DETAILS[s][1]}</p></a>'
        for s, n, c, sv, *_ in PLATFORMS) + "</div>"


RESULTS = '<div class="wrap"><div id="results" aria-live="polite"></div></div>'

home = f'''<div class="wrap hero"><div>
<p class="pill"><b>Free</b> social photo and video downloader</p>
<h1>Found it online? <mark>Save a copy.</mark></h1>
<p class="lead">Paste the link to a public photo or video from Google Maps, X, Bluesky, Pinterest or Streamable. Orincentscrap finds the file, shows a preview and lets you choose the quality to save. No account, and no watermark added by us.</p>
{form("Paste your link")}
{chips()}
</div><div class="phone" aria-hidden="true"><b>Saved</b><div class="tiles">{"<i></i>" * 9}</div></div></div>
{RESULTS}
<div class="wrap">
<div class="strip"><div><b>Free</b><span>No paywall</span></div><div><b>No sign-up</b><span>Just paste a link</span></div><div><b>Any device</b><span>Phone, tablet or PC</span></div><div><b>Up to 5</b><span>Links at a time</span></div></div>
<section class="block"><h2>Three steps. <mark>No account.</mark></h2>{STEPS}</section>
<section class="block"><h2>One box, <mark>many sites.</mark></h2><p class="intro">Each site shares its media differently. Here is what you can save from each one and the quality you can expect.</p>{site_cards()}</section>
<section class="block"><h2>Why choose Orincentscrap?</h2>{features()}</section>
<section class="block"><h2>Common questions</h2>{faq(FAQ[:5])}<p><a href="/faq.html">Read all questions</a></p></section>
</div>'''
page("index.html", "Free Social Downloader: Photos & Videos by Link | Orincentscrap",
     "Free social downloader for Google Maps, X (Twitter), Pinterest, Bluesky and Streamable. Paste a link to save public photos and videos. No sign-up.", home, tool=True,
     schema={"@context": "https://schema.org", "@type": "WebApplication", "name": "Orincentscrap", "url": SITE + "/", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}})

for slug, name, colour, server, example, what, copy in PLATFORMS:
    gets, quality, limits = DETAILS[slug]
    kind = "Video" if slug in ("streamable", "instagram", "facebook", "reddit", "vimeo", "dailymotion") else "Photo & Video"
    label = "Twitter / X" if slug == "x" else name
    notice = f'<p class="notice" data-server-off>{name} downloads aren\'t switched on yet. <a href="/supported-sites.html">See what works now</a>.</p>' if server else ""
    body = f'''<div class="wrap page"><p class="pill">{icon(slug, name, colour)}{name}</p><h1>{label} {kind.lower().replace("&", "and")} downloader</h1><p class="lead">Save {what} by pasting a link. {quality}</p>{notice}{form(example)}</div>
{RESULTS}
<div class="wrap page"><h2>What you can save</h2><p>{gets}</p><h2>Quality and format</h2><p>{quality}</p><h2>What is not supported</h2><p>{limits}</p><h2>How to get the link</h2><p>{copy}</p><h2>Steps</h2>{STEPS}
<h2>If it doesn't work</h2><p>Check that the link opens one public post. Private, deleted and login only posts can't be read.</p></div>'''
    page(f"downloaders/{slug}.html", f"{label} {kind} Downloader, Free | Orincentscrap", f"Free {label} {kind.lower()} downloader. Paste a link to save {what}. Works on phone and computer, no sign-up.", body, tool=True, noindex=server)


def text(path, title, desc, inner, **kw):
    page(path, f"{title} | Orincentscrap", desc, f'<div class="wrap page"><h1>{title}</h1>{inner}</div>', **kw)


text("supported-sites.html", "Supported sites", "Which sites Orincentscrap can download from, and what you can save.",
     f'<p>What you can save depends on the site. Private, deleted and login only posts are never supported.</p>{site_cards()}<p>Sites change often. If a public link fails, <a href="/contact.html">tell us</a>.</p>')
text("how-to.html", "How to use", "Step by step guide to saving photos and videos by link on Android, iPhone or computer.",
     "<p>You only need a link and a browser.</p>" + STEPS
     + "".join(("<div data-server hidden>" if sv else "<div>") + f"<h2>{n}</h2><p>{c}</p></div>" for _, n, _, sv, _, _, c in PLATFORMS)
     + "<h2>Where is my file?</h2><p>Look in your browser's downloads list or your Downloads folder. On iPhone, check the Files app.</p>")
text("faq.html", "Frequently asked questions", "Answers about links, quality, privacy and downloads.", faq(FAQ))
text("about.html", "About", "What Orincentscrap does and how to use it responsibly.",
     "<p>Orincentscrap is a small free tool for saving photos and videos by link. It began as a way to get Google Maps uploads back and now reads links from other sites too.</p><h2>How it works</h2><p>When you paste a link, our server reads that public post, finds the media files the site offers and shows them with a preview. You choose one and it downloads to your device. We do not keep a library of your files.</p><h2>Who it is for</h2><p>People who want an offline copy of their own posts, and anyone who has the owner's permission to save something.</p><h2>Fair use of the tool</h2><p>Save your own uploads, or media you have permission to use. See the <a href=\"/terms.html\">terms</a>.</p>")
text("contact.html", "Contact", "Report a broken link, ask a question or send a removal concern.",
     '<p>Report a problem or ask a question by <a href="https://github.com/saudsync/orincentscrap/issues">opening an issue on GitHub</a>. Include the site name and the message you saw.</p>')
text("privacy.html", "Privacy policy", "How Orincentscrap handles the links you paste.",
     "<p>Links you paste are sent to our Cloudflare Worker so it can find the media. For X posts, the post number may also be sent to the FxTwitter or VxTwitter services to look up the media. For some sites they are also sent to our download server, which holds a file only while sending it to you and then deletes it. That server may log errors that include the link.</p><p>We set no cookies. Your light or dark theme choice is kept in your browser.</p><p>GitHub (hosting), Cloudflare (processing), our server host, Google (fonts) and the sites you download from may log technical data such as your IP address under their own policies.</p>")
text("terms.html", "Terms of use", "Rules for using Orincentscrap.",
     "<p>Use this tool only for media you own or have permission to save. Photos and videos belong to their creators. Do not repost them without permission.</p><p>You are responsible for following each site's terms and the law where you live. Do not use the tool to get around private accounts, paywalls or copy protection.</p><p>The service is provided as is, with no guarantee that it will keep working.</p>")
text("copyright.html", "Copyright and removal", "How to report copyright concerns.",
     '<p>Orincentscrap does not keep a library of media. Files are fetched from the source site when a visitor asks.</p><p>To remove a post, report it to the site where it is published. For concerns about this site, <a href="/contact.html">contact us</a>.</p>')
text("404.html", "Page not found", "Page not found.", '<p>This address doesn\'t match any page. <a href="/">Go to the download page</a>.</p>', noindex=True)

urls = ["", "supported-sites.html", "how-to.html", "faq.html", "about.html", "contact.html", "privacy.html", "terms.html", "copyright.html"]
urls += [f"downloaders/{p[0]}.html" for p in PLATFORMS if not p[3]]
(ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{SITE}/{u}</loc><lastmod>{DATE}</lastmod></url>\n" for u in urls) + "</urlset>\n")
