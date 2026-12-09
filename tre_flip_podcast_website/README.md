# The Tre Flip Podcast — Website v2

Responsive skate-magazine-inspired podcast site hosted on Cloudflare Pages.

## Included
- Responsive vintage skate editorial homepage
- Spotify/Anchor RSS episode archive (up to 30 recent episodes)
- Embedded audio player on episode cards
- Individual episode URLs at `/episode/<slug>` (Cloudflare Pages Function) with artwork, metadata, and full audio player
- Dynamic episode pages served by Cloudflare Pages Functions
- Platform/social link slots in `config.js`
- RSS proxy at `/api/feed`

## Deployment
This repository uses Cloudflare Pages Functions. Keep the `functions` folder at the project root selected in Cloudflare Pages.

Cloudflare Pages project settings:
- Root directory: `tre_flip_podcast_website` if your repository keeps the project inside that folder
- Framework: None
- Build command: blank
- Build output directory: `.`

Production environment variable:
- `PODCAST_RSS_URL` = your Spotify for Creators RSS URL

After committing updates to GitHub, Cloudflare Pages automatically deploys the new version.

## Add platform links
Edit `config.js` and fill in the public URLs for Spotify, Apple Podcasts, YouTube, Instagram, and TikTok. The RSS URL is configured securely in Cloudflare, not in public JavaScript.

## Costs
Cloudflare Pages free tier can host this project at a `pages.dev` subdomain. A custom domain is optional and usually has a registration cost.
