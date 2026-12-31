# Orincentscrap

GitHub Pages serves the website. A free Cloudflare Worker reads the Maps links,
because browsers block a static site from doing that itself.

## 1. Deploy the Worker
1. Sign in at dash.cloudflare.com > Workers & Pages > Create a Worker.
2. Name it `orincentscrap`, deploy, then Edit code.
3. Replace the code with `orincentscrap-single.js` (supplied separately) and Deploy.
4. Copy the workers.dev address into `config.js`.

## 2. Deploy the website
1. Create a public GitHub repository named `orincentscrap`.
2. Upload the files from this folder (keep index.html at the top level).
3. Settings > Pages > Deploy from a branch > main, / (root).
4. Site: https://saudsync.github.io/orincentscrap/
5. Put your username in the link in `contact.html`.

## 3. Custom domain (later)
1. Settings > Pages > Custom domain, enter your domain and save.
2. For a subdomain, add a CNAME record pointing to saudsync.github.io.
   For a root domain, add the A records listed in GitHub's Pages docs.
3. Turn on Enforce HTTPS.
4. In the Worker, add the variable ALLOWED_ORIGIN = https://yourdomain.com
