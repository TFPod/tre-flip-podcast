// Cloudflare Pages Function: /episode/:slug
// Uses lightweight RSS XML extraction because Workers do not provide DOMParser.
function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function tagValue(xml, tag) {
  const safe = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("<" + safe + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + safe + "\\s*>", "i");
  const match = xml.match(re);
  return match ? decodeXml(match[1]).trim() : "";
}

function attrValue(xml, tag, attr) {
  const safeTag = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("<" + safeTag + "\\b([^>]*)>", "i");
  const match = xml.match(re);
  if (!match) return "";
  const safeAttr = attr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const attrMatch = match[1].match(new RegExp("\\b" + safeAttr + "\\s*=\\s*(['\"])(.*?)\\1", "i"));
  return attrMatch ? decodeXml(attrMatch[2]) : "";
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

export async function onRequest({ env, params }) {
  try {
    const rssUrl = env.PODCAST_RSS_URL;
    if (!rssUrl) return new Response("Podcast feed is not configured.", { status: 503 });

    const upstream = await fetch(rssUrl, {
      headers: { "User-Agent": "TreFlipPodcastSite/2.1" }
    });
    if (!upstream.ok) return new Response("Podcast feed unavailable.", { status: 502 });

    const xml = await upstream.text();
    const itemMatches = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)];
    const wantedSlug = String(params?.slug || "");

    let selected = null;
    for (const match of itemMatches) {
      const itemXml = match[1];
      const title = tagValue(itemXml, "title") || "Untitled episode";
      const pubDate = tagValue(itemXml, "pubDate");
      const guid = tagValue(itemXml, "guid");
      const parsedDate = pubDate ? new Date(pubDate) : null;
      const suffix = parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().slice(0, 10)
        : guid.slice(-8);
      if (slugify(title + "-" + suffix) === wantedSlug) {
        selected = { itemXml, title, pubDate, parsedDate };
        break;
      }
    }

    if (!selected) return new Response("Episode not found.", { status: 404 });

    const itemXml = selected.itemXml;
    const title = selected.title;
    const rawDescription = tagValue(itemXml, "description") || tagValue(itemXml, "content:encoded");
    const description = rawDescription
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 800);
    const enclosureMatch = itemXml.match(/<enclosure\b([^>]*)\/?>/i);
    const audio = enclosureMatch
      ? ((enclosureMatch[1].match(/\burl\s*=\s*(['"])(.*?)\1/i) || [])[2] || "")
      : "";
    const channelXml = (xml.match(/<channel\b[^>]*>([\s\S]*?)<\/channel\s*>/i) || [])[1] || "";
    const image = attrValue(itemXml, "itunes:image", "href")
      || attrValue(channelXml, "itunes:image", "href")
      || tagValue(channelXml, "url");
    const date = selected.parsedDate && !Number.isNaN(selected.parsedDate.getTime())
      ? selected.parsedDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
      : "";

    const safeTitle = escapeHtml(title);
    const safeDescription = escapeHtml(description);
    const safeDate = escapeHtml(date);
    const safeImage = escapeHtml(image);
    const safeAudio = escapeHtml(audio);
    const year = new Date().getFullYear();

    const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${safeDescription}">
${safeImage ? `<meta property="og:image" content="${safeImage}">` : ""}
<title>${safeTitle} — The Tre Flip Podcast</title>
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<div class="ticker"><span>THE TRE FLIP PODCAST • KEEP ROLLING • THE TRE FLIP PODCAST • KEEP ROLLING •</span></div>
<main class="single-episode wrap">
<a class="back-link" href="/#episodes">← BACK TO ALL EPISODES</a>
<p class="eyebrow">THE TRE FLIP PODCAST / EPISODE</p>
<h1>${safeTitle}</h1>
<p class="single-date">${safeDate}</p>
${safeImage ? `<img class="single-art" src="${safeImage}" alt="Episode artwork">` : ""}
<p class="single-description">${safeDescription}</p>
${safeAudio ? `<audio class="single-player" controls preload="metadata" data-episode-title="${safeTitle}" data-episode-artwork="${safeImage}" src="${safeAudio}">Your browser does not support audio playback.</audio>` : "<p>Audio player unavailable for this episode.</p>"}
<script>
(() => {
  const audio = document.querySelector("audio.single-player");
  if (!audio || !("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
  let active = audio;
  const publish = () => {
    const artwork = audio.dataset.episodeArtwork;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: audio.dataset.episodeTitle || document.title,
      artist: "The Tre Flip Podcast",
      album: "The Tre Flip Podcast",
      artwork: artwork ? [{ src: new URL(artwork, location.href).href }] : []
    });
    try { navigator.mediaSession.playbackState = "playing"; } catch (_) {}
  };
  audio.addEventListener("play", publish);
  audio.addEventListener("pause", () => { try { navigator.mediaSession.playbackState = "paused"; } catch (_) {} });
  audio.addEventListener("ended", () => { try { navigator.mediaSession.playbackState = "none"; } catch (_) {} });
  try {
    navigator.mediaSession.setActionHandler("play", () => active.play());
    navigator.mediaSession.setActionHandler("pause", () => active.pause());
  } catch (_) {}
})();
</script>
<a class="button dark" href="/#episodes">MORE EPISODES ↗</a>
</main>
<footer><div class="wrap footer-inner"><a class="wordmark" href="/"><span class="mark">TF</span><span>TRE FLIP<br><small>PODCAST</small></span></a><span>MADE IN THE SPIRIT OF A GOOD SESSION.</span><span>© ${year} TRE FLIP PODCAST</span></div></footer>
</body>
</html>`;

    return new Response(body, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=300"
      }
    });
  } catch (error) {
    return new Response("Episode page error. Please try again shortly.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}
