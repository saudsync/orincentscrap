# Orincentscrap

Download public photos and videos by link. https://orincentscrap.sbs

## Structure

    index.html, *.html     pages (generated, served by GitHub Pages)
    downloaders/           one page per platform (generated)
    assets/                design, icons and browser code (js/config.js holds the Worker address)
    tools/build.py         edit page text here, then run it
    worker/src/            Cloudflare Worker, one file per platform
    worker/dist/worker.js  the same Worker as a single file, for dashboard pasting
    server/                optional yt-dlp server
    tests/                 Worker tests (npm test)

## Platforms

| Needs only the Worker | Needs the server too |
|---|---|
| Google Maps, X, Bluesky, Pinterest, Streamable | Instagram, Facebook, Reddit, Vimeo, Dailymotion |

The server also accepts TikTok, Twitch, SoundCloud, Tumblr, LinkedIn, Snapchat
and Rumble links. These have no page yet and are untested.

## Deploy (in this order)

1. **Back up:** `git checkout -b backup && git push origin backup`, then `git checkout main`.
2. **Worker:** Cloudflare > Workers & Pages > orincentscrap > Edit code. Replace everything
   with `worker/dist/worker.js` and Deploy. The old website keeps working with it.
   (Or run `npx wrangler deploy` inside `worker/`.)
3. **Test one Google Maps link on the live site.**
4. **Website:** replace the repository contents with these files. Delete the old root
   `app.js`, `style.css` and `config.js`. Keep `CNAME`. Pages setting stays main, / (root).
5. **Test one link from each platform.**

To roll back, redeploy the previous Worker version in Cloudflare and point Pages at `backup`.

## Optional server

Needs a host that runs Docker with HTTPS (a small VPS, for example). Bandwidth and hosting may cost money.

    cd server
    cp .env.example .env      # fill in API_KEY and PUBLIC_URL
    docker build -t orincent-server .
    docker run -d --restart=always --env-file .env -p 8080:8080 orincent-server

Put HTTPS in front of port 8080, check `/health`, then add two Worker variables:
`BACKEND_URL` (the server address) and `BACKEND_KEY` (same as `API_KEY`, as a secret).
The extra platforms then appear on the site automatically. When you switch them on for
good, change their `True` to `False` in `tools/build.py` and rebuild so they are indexed.

Limits: photo-only Instagram and Facebook posts are not supported. Sites, Instagram
especially, often block server addresses or require login. Rebuild the image regularly
to get the latest yt-dlp. Put a rate limit in front before promoting the site.

## Development

    npm test
    npm run pages
    npm run bundle
