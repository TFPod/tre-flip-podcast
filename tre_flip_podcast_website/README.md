# The Tre Flip Podcast — free website

A responsive skate-magazine-inspired podcast site. Designed to deploy on Cloudflare Pages' free tier.

## What's included
- Custom responsive homepage and show identity
- Episode archive that reads your Spotify for Creators RSS feed
- Latest episode headline and up to 12 recent episodes
- Spotify / Apple Podcasts / YouTube link slots
- RSS proxy as a Cloudflare Pages Function (avoids browser RSS/CORS restrictions)
- No paid themes, plugins, or build step

## 1. Get your RSS feed from Spotify for Creators
On desktop, sign in to Spotify for Creators and open your show:
**Settings → Availability → RSS distribution** (wording may vary).
Copy the RSS feed URL. Keep it private; it can expose your podcast distribution feed.

## 2. Deploy free with Cloudflare Pages
1. Create a free account at https://dash.cloudflare.com/
2. Put this project in a GitHub repository (or upload it using Cloudflare Pages' supported Git integration).
3. In Cloudflare, choose **Workers & Pages → Create → Pages → Connect to Git**.
4. Framework preset: **None**. Build command: leave blank. Build output directory: `/` (the repository root).
5. After deployment, open **Settings → Variables and Secrets** for the Pages project and add:
   - Variable name: `PODCAST_RSS_URL`
   - Value: your Spotify for Creators RSS URL
6. Redeploy the project so the Pages Function receives the variable.

Cloudflare Pages Functions in `functions/api/feed.js` provide the same-origin `/api/feed` endpoint used by the site.

## 3. Add your platform links
Edit `config.js` and add the public show URLs:
```js
links: {
  spotify: "https://open.spotify.com/show/YOUR_SHOW_ID",
  apple: "https://podcasts.apple.com/...",
  youtube: "https://www.youtube.com/@YOUR_CHANNEL"
}
```
The RSS feed URL is set as a Cloudflare environment variable, not in the public config file.

## 4. Customize
- Colors, layout, typography: `styles.css`
- Page content: `index.html`
- RSS rendering: `app.js`
- Public show links and text: `config.js`

## Cost
Cloudflare Pages has a free tier. A custom domain is optional and usually costs money annually; use the free `pages.dev` address to keep ongoing hosting cost at $0. Third-party platform accounts and podcast hosting remain separate.

## Notes
- The first version deliberately does not invent episode titles or artwork. It displays real episodes after the RSS URL is configured.
- The feed endpoint caches responses for 15 minutes.
- Before sharing the site publicly, verify all platform links and the feed endpoint.
