/*
  Podcast RSS is configured securely in Cloudflare:
  Settings → Variables and Secrets → PODCAST_RSS_URL
*/
window.TRE_FLIP_CONFIG = {
  rssUrl: "configured-in-cloudflare",
  notificationsApiUrl: "https://tre-flip-notifications.treflippodcast.workers.dev", // Set after the separate Worker is deployed and its URL is verified.
  links: {
    spotify: "https://open.spotify.com/show/1WILePxkGx3Kn3sBruq7rj?si=3b3c2e6951c246a7",
    apple: "https://podcasts.apple.com/us/podcast/the-tre-flip-podcast/id6812949145",
    youtube: "https://www.youtube.com/@TreFlipPodcast",
    instagram: "https://www.instagram.com/thetreflippodcast/",
    tiktok: "https://www.tiktok.com/@thetreflip.podcast"
  },
  contactEmail: "treflippodcast@gmail.com",
  showName: "The Tre Flip Podcast",
  hostName: "Joxic the Kidd"
};