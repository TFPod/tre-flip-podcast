(() => {
  const cfg = window.TRE_FLIP_CONFIG || {};
  const grid = document.getElementById("episode-grid");
  const status = document.getElementById("feed-status");
  const help = document.getElementById("feed-help");
  const featured = document.getElementById("featured-episode");
  document.getElementById("year").textContent = new Date().getFullYear();
  const emailLink = document.getElementById("contact-email");
  if (emailLink && cfg.contactEmail) emailLink.href = "mailto:" + cfg.contactEmail;
  const searchInput = document.getElementById("episode-search");
  const noMatch = document.getElementById("no-episodes-match");
  if (searchInput) searchInput.addEventListener("input", () => {
    const term = searchInput.value.trim().toLowerCase();
    let visible = 0;
    grid.querySelectorAll(".episode").forEach(card => {
      const match = card.textContent.toLowerCase().includes(term);
      card.hidden = !match;
      if (match) visible++;
    });
    if (noMatch) noMatch.hidden = visible !== 0 || !grid.children.length;
  });

  const platformLabels = {
    spotify: "LISTEN ON SPOTIFY ↗",
    apple: "LISTEN ON APPLE PODCASTS ↗",
    youtube: "WATCH ON YOUTUBE ↗",
    instagram: "FOLLOW THE SHOW ↗",
    tiktok: "FOLLOW THE CLIPS ↗"
  };
  document.querySelectorAll("[data-link]").forEach(a => {
    const platform = a.dataset.link;
    const url = cfg.links?.[platform];
    const label = a.querySelector("b");
    if (url) {
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.classList.remove("platform-disabled");
      if (label && platformLabels[platform]) label.textContent = platformLabels[platform];
    } else {
      a.href = "#";
      a.addEventListener("click", e => { e.preventDefault(); });
      a.classList.add("platform-disabled");
    }
  });
  // Publish the currently playing episode to the browser's media session.
  // iOS Safari can use this metadata for the Lock Screen / Control Center artwork.
  let activeAudio = null;
  function updateMediaSession(audio) {
    if (!("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
    const title = audio.dataset.episodeTitle || "The Tre Flip Podcast";
    const artwork = audio.dataset.episodeArtwork;
    const artworkUrl = artwork ? new URL(artwork, document.baseURI).href : "";
    const metadata = {
      title,
      artist: "The Tre Flip Podcast",
      album: "The Tre Flip Podcast",
      artwork: artworkUrl ? [
        { src: artworkUrl, sizes: "96x96" },
        { src: artworkUrl, sizes: "192x192" },
        { src: artworkUrl, sizes: "512x512" },
        { src: artworkUrl, sizes: "1024x1024" }
      ] : []
    };
    navigator.mediaSession.metadata = new MediaMetadata(metadata);
    activeAudio = audio;
    try { navigator.mediaSession.playbackState = "playing"; } catch (_) {}
  }
  document.addEventListener("play", event => {
    const audio = event.target;
    if (!(audio instanceof HTMLAudioElement)) return;
    document.querySelectorAll("audio").forEach(other => {
      if (other !== audio && !other.paused) other.pause();
    });
    updateMediaSession(audio);
  }, true);
  document.addEventListener("pause", event => {
    if (event.target !== activeAudio || !("mediaSession" in navigator)) return;
    try { navigator.mediaSession.playbackState = "paused"; } catch (_) {}
  }, true);
  document.addEventListener("ended", event => {
    if (event.target !== activeAudio || !("mediaSession" in navigator)) return;
    try { navigator.mediaSession.playbackState = "none"; } catch (_) {}
  }, true);
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => activeAudio?.play());
      navigator.mediaSession.setActionHandler("pause", () => activeAudio?.pause());
      navigator.mediaSession.setActionHandler("seekbackward", details => { if (activeAudio) activeAudio.currentTime = Math.max(0, activeAudio.currentTime - (details.seekOffset || 10)); });
      navigator.mediaSession.setActionHandler("seekforward", details => { if (activeAudio) activeAudio.currentTime = Math.min(activeAudio.duration || Infinity, activeAudio.currentTime + (details.seekOffset || 10)); });
    } catch (_) {}
  }


  // Notification signup is opt-in and stays inactive until a Worker URL is configured.
  const apiBase = String(cfg.notificationsApiUrl || "").replace(/\\/$/, "");
  const emailForm = document.getElementById("notification-email-form");
  const emailStatus = document.getElementById("email-notification-status");
  const pushStatus = document.getElementById("push-notification-status");
  const pushButton = document.getElementById("enable-browser-notifications");
  const disablePushButton = document.getElementById("disable-browser-notifications");
  async function notificationRequest(path, options = {}) {
    const response = await fetch(apiBase + path, { ...options, headers: { "content-type":"application/json", ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Notification request failed.");
    return data;
  }
  if (emailForm) {
    emailForm.addEventListener("submit", async event => {
      event.preventDefault();
      const episodes=document.getElementById("email-episodes").checked;
      const articles=document.getElementById("email-articles").checked;
      if(!episodes&&!articles){emailStatus.textContent="Choose at least one update type.";return;}
      if(!apiBase){emailStatus.textContent="Email signup is not configured yet.";return;}
      const submit=emailForm.querySelector("button");submit.disabled=true;
      try{
        const data=await notificationRequest("/api/notifications/subscribe",{method:"POST",body:JSON.stringify({email:document.getElementById("notification-email").value,episodes,articles})});
        emailStatus.textContent=data.message||"Check your inbox to confirm.";
      }catch(error){emailStatus.textContent=error.message;}
      finally{submit.disabled=false;}
    });
  }
  function base64UrlBytes(value){
    const padded=value.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-value.length%4)%4);
    return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
  }
  if (pushButton) {
    const supported="serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    pushButton.disabled=!apiBase||!supported;
    if(!supported)pushStatus.textContent="This browser does not support web push notifications.";
    else if(!apiBase)pushStatus.textContent="Browser alerts are not configured yet.";
    pushButton.addEventListener("click",async()=>{
      const episodes=document.getElementById("push-episodes").checked,articles=document.getElementById("push-articles").checked;
      if(!episodes&&!articles){pushStatus.textContent="Choose at least one update type.";return;}
      pushButton.disabled=true;
      try{
        const config=await notificationRequest("/api/notifications/push-config");
        if(!config.publicKey)throw new Error("Browser notifications are not configured yet.");
        const permission=await Notification.requestPermission();
        if(permission!=="granted")throw new Error("Notification permission was not granted.");
        const registration=await navigator.serviceWorker.register("/sw.js");
        const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(config.publicKey)});
        await notificationRequest("/api/notifications/push-subscribe",{method:"POST",body:JSON.stringify({subscription:subscription.toJSON(),episodes,articles})});
        pushStatus.textContent="Browser notifications are enabled.";
        disablePushButton.hidden=false;
      }catch(error){pushStatus.textContent=error.message;}
      finally{pushButton.disabled=false;}
    });
    disablePushButton.addEventListener("click",async()=>{
      try{
        const registration=await navigator.serviceWorker.getRegistration("/");
        const subscription=await registration?.pushManager.getSubscription();
        if(subscription){
          await notificationRequest("/api/notifications/push-unsubscribe",{method:"POST",body:JSON.stringify({endpoint:subscription.endpoint})});
          await subscription.unsubscribe();
        }
        pushStatus.textContent="Browser notifications are turned off.";
        disablePushButton.hidden=true;
      }catch(error){pushStatus.textContent=error.message;}
    });
  }
\n  const esc = s => String(s || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const slugify = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);
  function featuredCard(item) {
    if (!featured) return;
    const detailUrl = "/episode/" + encodeURIComponent(item.slug);
    const image = item.image
      ? `<img class="featured-image" src="${esc(item.image)}" alt="${esc(item.title)} artwork">`
      : `<div class="featured-placeholder"><span>TF</span></div>`;
    const player = item.audio
      ? `<audio class="featured-player" controls preload="none" data-episode-title="${esc(item.title)}" data-episode-artwork="${esc(item.image)}" src="${esc(item.audio)}">Your browser does not support audio playback.</audio>`
      : `<p class="featured-unavailable">Audio player unavailable for this episode.</p>`;
    featured.innerHTML = `<a class="featured-image-wrap" href="${detailUrl}" aria-label="Open ${esc(item.title)} episode">${image}</a><div class="featured-content"><span class="featured-kicker">LATEST EPISODE${item.date ? " / " + esc(item.date) : ""}</span><h3><a href="${detailUrl}">${esc(item.title)}</a></h3><p>${esc(item.description || "A fresh episode of The Tre Flip Podcast. Press play and hang out.")}</p>${player}<a class="featured-detail-link" href="${detailUrl}">FULL EPISODE DETAILS ↗</a></div>`;
  }
  function card(item) {
    const article = document.createElement("article");
    article.className = "episode";
    const detailUrl = "/episode/" + encodeURIComponent(item.slug);
    const img = item.image ? `<a class="episode-image-link" href="${detailUrl}"><img src="${esc(item.image)}" alt="${esc(item.title)} artwork"></a>` : `<div class="episode-placeholder"></div>`;
    const player = item.audio ? `<audio class="episode-player" controls preload="none" data-episode-title="${esc(item.title)}" data-episode-artwork="${esc(item.image)}" src="${esc(item.audio)}">Your browser does not support audio playback.</audio>` : "";
    article.innerHTML = `${img}<div class="episode-body"><span class="episode-date">${esc(item.date)}</span><h3><a href="${detailUrl}">${esc(item.title)}</a></h3><p>${esc(item.description)}</p>${player}<a class="episode-detail-link" href="${detailUrl}">EPISODE DETAILS ↗</a></div>`;
    return article;
  }
  function parseFeed(xml) {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) throw new Error("The feed could not be read.");
    const channelImage = doc.getElementsByTagName("itunes:image")[0]?.getAttribute("href")
      || doc.querySelector("channel image url")?.textContent?.trim()
      || "";
    return [...doc.querySelectorAll("item")].slice(0, 30).map(item => {
      const enc = item.querySelector("enclosure");
      const itunes = item.getElementsByTagName("itunes:image")[0];
      const desc = item.querySelector("description")?.textContent || item.getElementsByTagName("content:encoded")[0]?.textContent || "";
      const tmp = document.createElement("div"); tmp.innerHTML = desc;
      const title = item.querySelector("title")?.textContent || "Untitled episode";
      const pubDate = item.querySelector("pubDate")?.textContent || "";
      const date = pubDate ? new Date(pubDate).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}) : "";
      const guid = item.querySelector("guid")?.textContent || "";
      const slug = slugify(title + "-" + (pubDate ? new Date(pubDate).toISOString().slice(0,10) : guid.slice(-8)));
      return {
        title, slug, date,
        description: (tmp.textContent || "").replace(/\s+/g," ").trim().slice(0,260),
        url: item.querySelector("link")?.textContent || "",
        audio: enc?.getAttribute("url") || "",
        image: itunes?.getAttribute("href") || item.querySelector("image url")?.textContent?.trim() || channelImage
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
      featuredCard(items[0]);
      items.forEach(item => grid.appendChild(card(item)));
      document.getElementById("latest-band-title").textContent = items[0].title.toUpperCase();
      status.textContent = `${items.length} RECENT EPISODES`;
      if (searchInput && searchInput.value.trim()) searchInput.dispatchEvent(new Event("input"));
    } catch (err) {
      status.textContent = "COULDN'T LOAD THE EPISODES YET.";
      if (featured) featured.innerHTML = `<div class="featured-placeholder"><span>TF</span></div><div class="featured-content"><span class="featured-kicker">LATEST EPISODE</span><h3>Episodes are temporarily unavailable.</h3><p>Try the archive again in a moment, or subscribe directly to the RSS feed.</p><a class="featured-detail-link" href="/api/feed">OPEN THE RSS FEED ↗</a></div>`;
      help.hidden = false;
      help.textContent = err.message + " Check the RSS URL in the Cloudflare environment variables.";
    }
  }
  load();
})();

// Reveal the S.C.R.T. announcement at 11:00 PM Central on Dec. 27, 2026.
(function scheduledRoundtableReveal(){
  const target = new Date("2026-12-27T23:00:00-06:00").getTime();
  const countdown = document.getElementById("roundtable-countdown");
  const details = document.getElementById("roundtable-details");
  const ticker = document.getElementById("ticker-content");
  if (!countdown || !details) return;
  const parts = {
    days: document.getElementById("countdown-days"),
    hours: document.getElementById("countdown-hours"),
    minutes: document.getElementById("countdown-minutes"),
    seconds: document.getElementById("countdown-seconds")
  };
  const pad = n => String(n).padStart(2,"0");
  function reveal(){
    countdown.hidden = true;
    details.hidden = false;
    if (ticker) ticker.textContent = "NOW ANNOUNCING: SKATE. COMMUNITY ROUNDTABLE — VOLUME NO. 01 • FEATURING V (WINNER OF ’26 UGC DECK CONTEST) & DOLAN • RELEASED DECEMBER 27, 2026 AT 11 PM CENTRAL •";
  }
  function tick(){
    const remaining = target - Date.now();
    if (remaining <= 0){ reveal(); return false; }
    const total = Math.floor(remaining / 1000);
    parts.days.textContent = pad(Math.floor(total / 86400));
    parts.hours.textContent = pad(Math.floor((total % 86400) / 3600));
    parts.minutes.textContent = pad(Math.floor((total % 3600) / 60));
    parts.seconds.textContent = pad(total % 60);
    return true;
  }
  if (tick()) {
    const timer = setInterval(() => { if (!tick()) clearInterval(timer); }, 1000);
  }
})();
