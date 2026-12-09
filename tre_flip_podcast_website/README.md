# The Tre Flip Podcast — Website v3

A responsive vintage skate-magazine-inspired podcast website for The Tre Flip Podcast.

## Features
- Homepage and show/about section
- Spotify/Anchor RSS episode archive (up to 30 recent episodes)
- Embedded audio players on episode cards
- Individual episode pages with artwork, metadata and audio
- Search/filter across loaded episode titles and descriptions
- Instagram, TikTok and YouTube links
- Contact email link
- Cloudflare Pages Functions RSS proxy and episode routes

## Cloudflare configuration
Keep the existing production environment variable:
- `PODCAST_RSS_URL` = your Spotify for Creators RSS URL

Pages settings:
- Framework preset: None
- Build command: blank
- Build output directory: `.`
- Root directory: `tre_flip_podcast_website` (if repository files remain inside this folder)

## Social links
Configured in `config.js`:
- Instagram: https://www.instagram.com/thetreflippodcast/
- TikTok: https://www.tiktok.com/@thetreflip.podcast
- YouTube: https://www.youtube.com/@TreFlipPodcast

Spotify and Apple Podcasts links can be added later in `config.js` when their public show URLs are available.

## Contact
The contact button uses `treflippodcast@gmail.com`.

## Deploy
Upload the contents of this project folder into the existing `tre_flip_podcast_website` folder in GitHub, preserving the `functions` directory structure. Commit to `main`; Cloudflare Pages should deploy automatically.


## Version 4 updates
- Adds a dynamic featured episode that automatically displays the newest RSS item.
- Expands the About section with a clearer description of the weekly solo show.
- Adds a more prominent RSS feed action and clearer social follow links.
- Leaves Spotify and Apple Podcasts visibly marked as coming soon until their actual show URLs are added.

Keep the existing Cloudflare Pages environment variable `PODCAST_RSS_URL` unchanged. Keep both Pages Functions files in the `functions` folder.


## Version 5
- Added the official Spotify and Apple Podcasts show URLs to `config.js`.
- Updated platform call-to-action labels for active listening destinations.
- Preserved the existing RSS proxy and episode detail Pages Functions.


## Version 6
- Corrected mobile episode archive artwork to square, fully visible thumbnails.
- Kept desktop layout unchanged.
- Limited mobile episode descriptions to four lines to keep cards compact.
