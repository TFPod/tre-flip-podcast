# Tre Flip Podcast notifications

Review-only backend foundation. The existing Pages site is not modified by this change.

## Architecture
A separate Cloudflare Worker owns the scheduled RSS poll and notification API. This is intentional: Cron Triggers run on Workers through a scheduled() handler. The Pages site remains where it is.

The Worker expects:
- D1 binding: DB
- Secrets: PODCAST_RSS_URL, PUBLIC_SITE_URL, RESEND_API_KEY, NOTIFY_FROM, DISCORD_WEBHOOK_URL, NOTIFY_ADMIN_TOKEN

Resend requires a verified sending domain. Do not put any secret in website JavaScript or GitHub.

## First-time setup
1. Create a Cloudflare D1 database and apply migrations/0001_notifications.sql.
2. Create a separate Worker from worker/, bind D1 as DB.
3. Replace the D1 database placeholders in worker/wrangler.jsonc.
4. Add the secrets in Cloudflare Worker settings.
5. Set the Cron Trigger to */15 * * * *.
6. Deploy and test /health before adding any public signup UI.

No Cloudflare resources, domain, webhook, provider account, or secrets have been configured by this code change.

## Event behavior
- RSS episode events use the feed GUID (or enclosure URL) for deduplication.
- First scheduled run records the current feed as a baseline and does not send old episodes.
- Article notifications are explicit authenticated publish events; drafts and arbitrary Git pushes are not announced.
- Email subscriptions are double opt-in, with independent episode/article preferences and unsubscribe tokens.
- Discord webhooks are server-side only.
- Browser push is not implemented in this first backend pass. The schema reserves storage, but VAPID delivery, service-worker registration, permission UI, and endpoint cleanup must be implemented and tested before browser push is offered.

## Rollout order
Backend and database first; test with private recipients and a private Discord test channel; then add signup UI; then enable production delivery. Keep all providers disabled until their secrets are configured.
