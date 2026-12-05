# Stream One API deployment
1. Create a Cloudflare Workers account and a KV namespace named stream-one-catalog.
2. In this directory, add the KV namespace ID to wrangler.toml under [[kv_namespaces]], binding = "CATALOG_CACHE".
3. Enable YouTube Data API v3 in Google Cloud, create an API key restricted to that API. Run npx wrangler secret put YOUTUBE_API_KEY. Never commit the key.
4. Set APPROVED_CHANNEL_IDS to comma-separated verified rights-holder channel IDs after reviewing rights and ratings. Default is empty (fail closed).
5. Run npx wrangler deploy. Copy the HTTPS worker URL into Stream One > API Catalog > API address. Check /health.
Search uses explicit provider ratings and an approved channel allowlist; unrated uploads are excluded, so results may be sparse. It does not unlock Tubi or bypass restrictions. The KV daily counter is best-effort, not atomic; set Google Cloud quota and billing limits and Cloudflare rate limiting for production. No video files are proxied. Playback uses official YouTube embeds. Existing hand-curated entries are separate and are not certified by this API.