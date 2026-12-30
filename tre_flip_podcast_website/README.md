# The Tre Flip Podcast website — Version 7

Version 7 restores a larger mobile episode-artwork treatment. On mobile, the supplied portrait is used as a full-height left-side panel with a soft fade into the episode details. Desktop episode artwork remains RSS-driven and unchanged.

Preserves the existing Cloudflare Pages Functions:
- `functions/api/feed.js`
- `functions/episode/[slug].js`

Preserves the Cloudflare `PODCAST_RSS_URL` environment variable requirement and existing platform links.

Deploy by replacing the contents of the existing `tre_flip_podcast_website` project folder in the GitHub repository with the contents of this folder. Do not create an extra nested project folder. Keep the existing Cloudflare Pages root directory and environment variable unchanged.

Version 7.1 adds Media Session metadata to episode audio players. When a listener presses play in a supported browser (including current iOS Safari versions), the browser receives the episode title and RSS artwork for Lock Screen / Control Center display, plus play/pause/seek media controls where supported.

## THE SPOT CHECK section

Version update adds a dedicated editorial landing page at `/spot-check/` and a `SPOT CHECK` navigation tab on the homepage. The page is a ready-to-publish weekly briefing shell; it intentionally contains no fabricated news stories. Replace the “First edition in production” feature block with each researched weekly issue and keep source links and verification labels with the published article.

## THE SPOT CHECK — Issue 001

The `/spot-check/` page now contains the S.C.R.T. founding edition, “The Community Deserves a Seat at the Table.” It introduces S.C.R.T., its independent positioning, the first Volume No. 01 roundtable, its three pillars, and the editorial formats. It does not claim official affiliation or that the roundtable represents all players.


## THE SPOT CHECK redesign
The `/spot-check/` page is now a permanent issue archive with a photocopied skate-zine visual system. Issue 001 has its own permanent URL at `/spot-check/issue-001/`. Add future editions as separate folders under `/spot-check/issue-002/`, etc., and add a new cover card to the archive without deleting prior cards.
