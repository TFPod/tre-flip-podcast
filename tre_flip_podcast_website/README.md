# The Tre Flip Podcast website — Version 7

Version 7 restores a larger mobile episode-artwork treatment. On mobile, the supplied portrait is used as a full-height left-side panel with a soft fade into the episode details. Desktop episode artwork remains RSS-driven and unchanged.

Preserves the existing Cloudflare Pages Functions:
- `functions/api/feed.js`
- `functions/episode/[slug].js`

Preserves the Cloudflare `PODCAST_RSS_URL` environment variable requirement and existing platform links.

Deploy by replacing the contents of the existing `tre_flip_podcast_website` project folder in the GitHub repository with the contents of this folder. Do not create an extra nested project folder. Keep the existing Cloudflare Pages root directory and environment variable unchanged.

Version 7.1 adds Media Session metadata to episode audio players. When a listener presses play in a supported browser (including current iOS Safari versions), the browser receives the episode title and RSS artwork for Lock Screen / Control Center display, plus play/pause/seek media controls where supported.


S.C.R.T. Issue No. 01 release links: after the scheduled countdown expires, the release panel displays Watch on YouTube, Listen on Spotify, and Listen on Apple Podcasts together. The YouTube link points directly to the Issue No. 01 video.
