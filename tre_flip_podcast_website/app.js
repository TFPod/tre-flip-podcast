(() => {
  const cfg = window.TRE_FLIP_CONFIG || {};
  const grid = document.getElementById("episode-grid");
  const status = document.getElementById("feed-status");
  const help = document.getElementById("feed-help");
  document.getElementById("year").textContent = new Date().getFullYear();
  document.querySelectorAll("[data-link]").forEach(a => {
    const url = cfg.links?.[a.dataset.link];
    if (url) a.href = url; else { a.href = "#"; a.addEventListener("click", e => { e.preventDefault(); alert("Add this platform URL in config.js."); }); }
  });
  const esc = s => String(s || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function card(item) {
    const article = document.createElement("article");
    article.className = "episode";
    const img = item.image ? `<img src="${esc(item.image)}" alt="">` : `<div class="episode-placeholder"></div>`;
    article.innerHTML = `${img}<div class="episode-body"><span class="episode-date">${esc(item.date)}</span><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><a href="${esc(item.url || "#")}" target="_blank" rel="noopener">PLAY EPISODE ↗</a></div>`;
    return article;
  }
  function parseFeed(xml) {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) throw new Error("The feed could not be read.");
    return [...doc.querySelectorAll("item")].slice(0, 12).map(item => {
      const enc = item.querySelector("enclosure");
      const itunes = item.getElementsByTagName("itunes:image")[0];
      const desc = item.querySelector("description")?.textContent || item.getElementsByTagName("content\\:encoded")[0]?.textContent || "";
      const tmp = document.createElement("div"); tmp.innerHTML = desc;
      return {
        title: item.querySelector("title")?.textContent || "Untitled episode",
        date: item.querySelector("pubDate")?.textContent ? new Date(item.querySelector("pubDate").textContent).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}) : "",
        description: (tmp.textContent || "").replace(/\s+/g," ").trim().slice(0,180),
        url: item.querySelector("link")?.textContent || enc?.getAttribute("url") || "",
        image: itunes?.getAttribute("href") || item.querySelector("image url")?.textContent || ""
      };
    });
  }
  async function load() {
    if (!cfg.rssUrl) { status.textContent = "THE EPISODE ARCHIVE IS READY."; help.hidden = false; return; }
    try {
      const response = await fetch("/api/feed");
      if (!response.ok) throw new Error("Feed request failed (" + response.status + ").");
      const items = parseFeed(await response.text());
      if (!items.length) throw new Error("No episodes were found in the feed.");
      items.forEach(item => grid.appendChild(card(item)));
      document.getElementById("latest-band-title").textContent = items[0].title.toUpperCase();
      status.textContent = `${items.length} RECENT EPISODES`;
    } catch (err) {
      status.textContent = "COULDN'T LOAD THE EPISODES YET.";
      help.hidden = false;
      help.textContent = err.message + " Check the RSS URL in config.js and the deployment setup.";
    }
  }
  load();
})();