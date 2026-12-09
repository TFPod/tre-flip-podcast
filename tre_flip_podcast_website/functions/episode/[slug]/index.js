export async function onRequest({ request, env, params }) {
  const rssUrl = env.PODCAST_RSS_URL;
  if (!rssUrl) return new Response("Podcast feed is not configured.", { status: 503 });
  const upstream = await fetch(rssUrl, { headers: { "User-Agent": "TreFlipPodcastSite/2.0" } });
  if (!upstream.ok) return new Response("Podcast feed unavailable.", { status: 502 });
  const xml = await upstream.text();
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const slugify = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);
  const items = [...doc.querySelectorAll("item")];
  const item = items.find(node => {
    const title = node.querySelector("title")?.textContent || "Untitled episode";
    const pubDate = node.querySelector("pubDate")?.textContent || "";
    const guid = node.querySelector("guid")?.textContent || "";
    const suffix = pubDate ? new Date(pubDate).toISOString().slice(0,10) : guid.slice(-8);
    return slugify(title + "-" + suffix) === params.slug;
  });
  if (!item) return new Response("Episode not found.", { status: 404 });
  const title = item.querySelector("title")?.textContent || "The Tre Flip Podcast";
  const rawDesc = item.querySelector("description")?.textContent || "";
  const description = rawDesc.replace(/<[^>]*>/g," ").replace(/\\s+/g," ").trim().slice(0,500);
  const enclosure = item.querySelector("enclosure")?.getAttribute("url") || "";
  const image = item.getElementsByTagName("itunes:image")[0]?.getAttribute("href") || "";
  const pubDate = item.querySelector("pubDate")?.textContent || "";
  const date = pubDate ? new Date(pubDate).toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric"}) : "";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(description)}"><title>${esc(title)} — The Tre Flip Podcast</title><link rel="stylesheet" href="/styles.css"></head><body><div class="ticker"><span>THE TRE FLIP PODCAST • KEEP ROLLING • THE TRE FLIP PODCAST • KEEP ROLLING •</span></div><main class="single-episode wrap"><a class="back-link" href="/#episodes">← BACK TO ALL EPISODES</a><p class="eyebrow">THE TRE FLIP PODCAST / EPISODE</p><h1>${esc(title)}</h1><p class="single-date">${esc(date)}</p>${image ? `<img class="single-art" src="${esc(image)}" alt="Episode artwork">` : ""}<p class="single-description">${esc(description)}</p>${enclosure ? `<audio class="single-player" controls preload="metadata" src="${esc(enclosure)}">Your browser does not support audio playback.</audio>` : "<p>Audio player unavailable for this episode.</p>"}<a class="button dark" href="/#episodes">MORE EPISODES ↗</a></main><footer><div class="wrap footer-inner"><a class="wordmark" href="/"><span class="mark">TF</span><span>TRE FLIP<br><small>PODCAST</small></span></a><span>MADE IN THE SPIRIT OF A GOOD SESSION.</span><span>© ${new Date().getFullYear()} TRE FLIP PODCAST</span></div></footer></body></html>`;
  return new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}