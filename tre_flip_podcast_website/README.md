# The Tre Flip Podcast website — Version 7

Version 7 restores a larger mobile episode-artwork treatment. On mobile, the supplied portrait is used as a full-height left-side panel with a soft fade into the episode details. Desktop episode artwork remains RSS-driven and unchanged.

Preserves the existing Cloudflare Pages Functions:
- `functions/api/feed.js`
- `functions/episode/[slug].js`

Preserves the Cloudflare `PODCAST_RSS_URL` environment variable requirement and existing platform links.

Deploy by replacing the contents of the existing `tre_flip_podcast_website` project folder in the GitHub repository with the contents of this folder. Do not create an extra nested project folder. Keep the existing Cloudflare Pages root directory and environment variable unchanged.
