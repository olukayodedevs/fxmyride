# Release 3.0.0 — complete FxMyRide package

- Applied the approved dark hero, large headline, coloured cards and three footer palettes across public pages.
- Retained service-area, About, FAQ, blog and policy content; added booking/cancellation, accessibility and visitor sitemap pages.
- Added Oil Change / Tire / Battery homepage and category forms with relevant fields, persistent lead details and quoted starting package prices.
- Added staff accounts with server-enforced granular permissions, password recovery and optional authenticator-based two-step sign-in.
- Added a visual blog editor, image uploads, categories, SEO fields, draft/review/publish scheduling, private preview and revision recovery.
- Added service/settings editors, lead follow-up dates, one-crew booking/block list, overlap checks and activity history.
- Added anonymous phone-click totals, JSON/CSV exports and database-plus-image backups with a running-server daily schedule.
- Retained four starter articles. Demo reviews remain labelled and are suppressed in production.
- Kept the zero-dependency Node 24 / SQLite runtime, local owner sign-in, Windows launcher, Docker/Caddy and systemd deployment options.
- Rewrote README with setup, routine admin use, permissions, backups, restore, code changes, hosting, troubleshooting and verification limitations.

This archive contains source and seed content, not credentials or live customer data. It does not deploy or change the older hosted site. Existing standalone v2 SQLite data uses additive migrations; back up before upgrading. It does not automatically import an unrelated hosted React/Cloudflare database.
