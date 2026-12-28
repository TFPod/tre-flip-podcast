export async function onRequest({ env }) {
  const rssUrl = env.PODCAST_RSS_URL;
  if (!rssUrl) return new Response("PODCAST_RSS_URL is not configured.", { status: 503 });
  let url;
  try { url = new URL(rssUrl); } catch { return new Response("Invalid RSS URL.", { status: 400 }); }
  if (url.protocol !== "https:") return new Response("RSS URL must use HTTPS.", { status: 400 });
  const upstream = await fetch(url.toString(), { headers: { "User-Agent": "TreFlipPodcastSite/1.0" } });
  if (!upstream.ok) return new Response("Podcast feed provider returned " + upstream.status, { status: 502 });
  return new Response(await upstream.text(), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=900" }
  });
}