const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const plain = (message, status = 200) => new Response(message, {
  status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
});
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
const digest = async value => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
const escapeHtml = value => String(value || "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);

function readTag(xml, tag) {
  const safe = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(new RegExp("<" + safe + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + safe + "\\s*>", "i"));
  return match ? match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim() : "";
}

function parseFeed(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)].map(match => {
    const block = match[1];
    const guid = readTag(block, "guid") ||
      (block.match(/<enclosure\b[^>]*\burl\s*=\s*(['"])(.*?)\1/i) || [])[2] || "";
    const link = readTag(block, "link");
    return {
      guid,
      title: readTag(block, "title") || "Untitled episode",
      url: link,
      summary: readTag(block, "description").slice(0, 500)
    };
  }).filter(item => item.guid);
}

async function sendDiscord(env, event) {
  if (!env.DISCORD_WEBHOOK_URL) return "skipped";
  const response = await fetch(env.DISCORD_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      content: "**" + event.type.toUpperCase() + " / THE TRE FLIP PODCAST**\n" +
        event.title + "\n" + event.url
    })
  });
  if (!response.ok) throw new Error("Discord webhook returned " + response.status);
  return "sent";
}

async function sendEmail(env, to, event, unsubscribeUrl) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM) return "skipped";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: "Bearer " + env.RESEND_API_KEY,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      from: env.NOTIFY_FROM,
      to: [to],
      subject: (event.type === "episode" ? "New episode: " : "New issue: ") + event.title,
      html: "<p>" + escapeHtml(event.summary || event.title) + "</p><p><a href=\"" +
        escapeHtml(event.url) + "\">Read / listen</a></p><p><a href=\"" +
        escapeHtml(unsubscribeUrl) + "\">Unsubscribe</a></p>",
      text: (event.summary || event.title) + "\n" + event.url + "\nUnsubscribe: " + unsubscribeUrl
    })
  });
  if (!response.ok) throw new Error("Email provider returned " + response.status);
  return "sent";
}

async function recordDelivery(env, eventKey, subscriberId, channel, status, errorCode = null) {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO notification_deliveries (id, event_key, subscriber_id, channel, status, error_code, sent_at) VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? = 'sent' THEN CURRENT_TIMESTAMP ELSE NULL END)"
  ).bind(crypto.randomUUID(), eventKey, subscriberId, channel, status, errorCode, status).run();
}

async function publishEvent(env, event) {
  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO notification_events (event_key, event_type, title, url, summary, source_guid) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(event.key, event.type, event.title, event.url, event.summary || "", event.guid || null).run();
  if (!inserted.meta?.changes) return false;

  try {
    const result = await sendDiscord(env, event);
    await recordDelivery(env, event.key, "system", "discord", result);
  } catch (error) {
    console.error("Discord delivery failed:", error.message);
    await recordDelivery(env, event.key, "system", "discord", "failed", "discord_failed");
  }

  const preference = event.type === "episode" ? "wants_episodes" : "wants_articles";
  const subscribers = await env.DB.prepare(
    "SELECT id, email FROM notification_subscribers WHERE status = 'active' AND " + preference + " = 1"
  ).all();

  for (const subscriber of subscribers.results || []) {
    // The unsubscribe URL uses an HMAC-derived token; no plaintext token is stored.
    const token = await makeUnsubscribeToken(env, subscriber.id);
    const unsubscribeUrl = new URL("/api/notifications/unsubscribe", env.PUBLIC_SITE_URL);
    unsubscribeUrl.searchParams.set("id", subscriber.id);
    unsubscribeUrl.searchParams.set("token", token);
    try {
      const result = await sendEmail(env, subscriber.email, event, unsubscribeUrl.toString());
      await recordDelivery(env, event.key, subscriber.id, "email", result);
    } catch (error) {
      console.error("Email delivery failed:", error.message);
      await recordDelivery(env, event.key, subscriber.id, "email", "failed", "email_failed");
    }
  }
  return true;
}

async function makeUnsubscribeToken(env, id) {
  if (!env.NOTIFY_TOKEN_SECRET) throw new Error("NOTIFY_TOKEN_SECRET is missing.");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.NOTIFY_TOKEN_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("unsubscribe:" + id)));
}

async function pollFeed(env) {
  if (!env.PODCAST_RSS_URL) throw new Error("PODCAST_RSS_URL is not configured.");
  const feedUrl = new URL(env.PODCAST_RSS_URL);
  if (feedUrl.protocol !== "https:") throw new Error("RSS URL must use HTTPS.");
  const response = await fetch(feedUrl.toString(), { headers: { "user-agent": "TreFlipNotifications/1.0" } });
  if (!response.ok) throw new Error("RSS provider returned " + response.status);
  const items = parseFeed(await response.text());
  if (!items.length) return;

  const baseline = await env.DB.prepare(
    "SELECT setting_value FROM notification_settings WHERE setting_key = 'rss_baseline_set'"
  ).first();

  if (!baseline) {
    const statements = items.map(item => env.DB.prepare(
      "INSERT OR IGNORE INTO notification_events (event_key, event_type, title, url, summary, source_guid) VALUES (?, 'episode', ?, ?, ?, ?)"
    ).bind("episode:" + await digest(item.guid), item.title, item.url || env.PUBLIC_SITE_URL + "/#episodes", item.summary, item.guid));
    statements.push(env.DB.prepare(
      "INSERT INTO notification_settings (setting_key, setting_value) VALUES ('rss_baseline_set', '1')"
    ));
    await env.DB.batch(statements);
    return;
  }

  // Oldest first when multiple episodes appeared between polling intervals.
  for (const item of items.reverse()) {
    await publishEvent(env, {
      key: "episode:" + await digest(item.guid),
      type: "episode",
      title: item.title,
      url: item.url || env.PUBLIC_SITE_URL + "/#episodes",
      summary: item.summary,
      guid: item.guid
    });
  }
}

async function handleSubscribe(request, env) {
  const data = await request.json().catch(() => null);
  if (!data || typeof data.email !== "string" ||
      data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return json({ error: "Enter a valid email address." }, 400);
  }
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM) {
    return json({ error: "Email signup is not enabled yet." }, 503);
  }
  const episodes = data.episodes === false ? 0 : 1;
  const articles = data.articles === false ? 0 : 1;
  if (!episodes && !articles) return json({ error: "Choose at least one update type." }, 400);

  const email = data.email.trim().toLowerCase();
  const id = crypto.randomUUID();
  const confirmationToken = hex(crypto.getRandomValues(new Uint8Array(32)));
  const confirmationHash = await digest(confirmationToken);
  const unsubscribeToken = await makeUnsubscribeToken(env, id);
  const unsubscribeHash = await digest(unsubscribeToken);

  await env.DB.prepare(
    "INSERT INTO notification_subscribers (id, email, status, wants_episodes, wants_articles, confirm_token_hash, unsubscribe_token_hash) VALUES (?, ?, 'pending', ?, ?, ?, ?) " +
    "ON CONFLICT(email) DO UPDATE SET id = excluded.id, status = 'pending', wants_episodes = excluded.wants_episodes, wants_articles = excluded.wants_articles, confirm_token_hash = excluded.confirm_token_hash, unsubscribe_token_hash = excluded.unsubscribe_token_hash"
  ).bind(id, email, episodes, articles, confirmationHash, unsubscribeHash).run();

  const confirmUrl = new URL("/api/notifications/confirm", env.PUBLIC_SITE_URL);
  confirmUrl.searchParams.set("token", confirmationToken);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.NOTIFY_FROM, to: [email], subject: "Confirm your Tre Flip Podcast updates",
      html: "<p>Confirm your email to receive the updates you selected.</p><p><a href=\"" + escapeHtml(confirmUrl.toString()) + "\">Confirm subscription</a></p>",
      text: "Confirm your subscription: " + confirmUrl.toString()
    })
  });
  if (!response.ok) return json({ error: "Confirmation email could not be sent. Please try again later." }, 503);
  return json({ message: "Check your inbox to confirm your subscription." });
}

async function handleConfirm(request, env) {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!token || token.length > 200) return plain("Invalid confirmation link.", 400);
  const result = await env.DB.prepare(
    "UPDATE notification_subscribers SET status = 'active', confirmed_at = CURRENT_TIMESTAMP, confirm_token_hash = NULL WHERE confirm_token_hash = ? AND status = 'pending'"
  ).bind(await digest(token)).run();
  return result.meta?.changes ? plain("You're subscribed. You can close this page.") : plain("This link is invalid or has already been used.", 400);
}

async function handleUnsubscribe(request, env) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const token = url.searchParams.get("token") || "";
  if (!id || !token || id.length > 80) return plain("Invalid unsubscribe link.", 400);
  const expected = await makeUnsubscribeToken(env, id);
  if (token.length !== expected.length || !crypto.subtle.timingSafeEqual) {
    // Workers Web Crypto has no timingSafeEqual; compare fixed-length token bytes without early exit.
    let mismatch = token.length ^ expected.length;
    for (let i = 0; i < Math.max(token.length, expected.length); i++) mismatch |= (token.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0);
    if (mismatch !== 0) return plain("Invalid unsubscribe link.", 400);
  } else if (token !== expected) {
    return plain("Invalid unsubscribe link.", 400);
  }
  const result = await env.DB.prepare(
    "UPDATE notification_subscribers SET status = 'unsubscribed', unsubscribed_at = CURRENT_TIMESTAMP WHERE id = ? AND unsubscribe_token_hash = ?"
  ).bind(id, await digest(token)).run();
  return result.meta?.changes ? plain("You have been unsubscribed.") : plain("Invalid unsubscribe link.", 400);
}

async function handlePublish(request, env) {
  const auth = request.headers.get("authorization") || "";
  if (!env.NOTIFY_ADMIN_TOKEN || auth !== "Bearer " + env.NOTIFY_ADMIN_TOKEN) return json({ error: "Unauthorized." }, 401);
  const data = await request.json().catch(() => null);
  if (!data || !["article", "episode"].includes(data.type) ||
      typeof data.title !== "string" || !data.title.trim() ||
      typeof data.url !== "string" || !data.url.startsWith("https://")) {
    return json({ error: "Provide type, title, and an HTTPS URL." }, 400);
  }
  const site = new URL(env.PUBLIC_SITE_URL);
  const target = new URL(data.url);
  if (target.origin !== site.origin) return json({ error: "Published links must point to this website." }, 400);
  const event = {
    key: data.type + ":manual:" + await digest(target.toString()),
    type: data.type,
    title: data.title.trim().slice(0, 180),
    url: target.toString(),
    summary: String(data.summary || "").slice(0, 500)
  };
  const created = await publishEvent(env, event);
  return json({ accepted: true, duplicate: !created });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") return json({ ok: true, service: "tre-flip-notifications" });
    if (request.method === "POST" && url.pathname === "/api/notifications/subscribe") return handleSubscribe(request, env);
    if (request.method === "GET" && url.pathname === "/api/notifications/confirm") return handleConfirm(request, env);
    if (request.method === "GET" && url.pathname === "/api/notifications/unsubscribe") return handleUnsubscribe(request, env);
    if (request.method === "POST" && url.pathname === "/api/notifications/publish") return handlePublish(request, env);
    return plain("Not found.", 404);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(pollFeed(env));
  }
};
