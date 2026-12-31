# Tre Flip Podcast notifications

Review-only implementation. Nothing in this pull request deploys or changes the live Pages site.

## Architecture
A separate Cloudflare Worker handles the RSS Cron Trigger and notification API. The existing Pages site remains hosted separately. The Worker uses D1 for subscribers, push endpoints, event deduplication, and delivery records.

## Worker configuration
- D1 binding: `DB`; create the database and apply `migrations/0001_notifications.sql`.
- Set `PUBLIC_SITE_URL` to the exact HTTPS origin of the podcast website (CORS allowlist).\n- Set `NOTIFICATION_WORKER_URL` to the Worker HTTPS origin after deployment; confirmation and unsubscribe links must point to the Worker, not the Pages site.
- Secrets: `PODCAST_RSS_URL`, `NOTIFY_TOKEN_SECRET`, `NOTIFY_ADMIN_TOKEN`, `RESEND_API_KEY`, `NOTIFY_FROM`, `DISCORD_WEBHOOK_URL`, `VAPID_PRIVATE_KEY`.
- Variables: `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (a mailto: contact or HTTPS origin).
- The VAPID private key must stay in Worker secrets. Never put it in website JavaScript or GitHub.
- Cron: `*/15 * * * *`.

The Worker allows browser requests only from the exact origin in `PUBLIC_SITE_URL`. Update that variable if the site later moves to a custom domain. Resend requires a verified sending domain. Discord and email are skipped if their provider settings are absent.

## Browser push
The Worker uses `@portable/web-push` and Web Crypto. Browser subscriptions are independent of email subscriptions and carry separate episode/article preferences. The site registers `/sw.js`; permission is requested only after a visitor clicks the enable button. Expired push endpoints (HTTP 404/410) are deleted. iPhone/iPad web push generally requires adding the site to the Home Screen.

## Event behavior and limitations
- First RSS poll records a baseline and does not notify for old episodes.
- Later RSS items are deduplicated by GUID (or enclosure URL).
- Article notifications are explicit authenticated publish events; drafts and arbitrary Git pushes are not announced.
- Email uses double opt-in and signed unsubscribe links.
- Provider failures are logged and recorded as failed. This initial implementation does not yet run a durable retry queue; a transient provider failure can therefore miss a notification. Do not describe delivery as guaranteed.
- No Cloudflare resources, domain, webhook, provider account, or secrets have been configured by this code change.

## Rollout
Install dependencies, create D1, apply the migration, configure Worker variables/secrets, test privately, and deploy the Worker. Configure the public API URL in the Pages site's `config.js` only after the Worker has been deployed and its URL verified. Do not enable public signup until that configuration is complete.