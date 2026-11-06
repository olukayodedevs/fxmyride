# Version 2 — feedback from Notiiii.pdf (6 November 2026)

This work is committed **directly to `feature/phase4-9-platform-completion`** and preserves its prior CRM, accounting, events, administration and notifications work. No changes were merged into `main` or deployed to production by this development update.

## Delivered

- **Recurring technician hours (PDF pp. 2–3):** Select up to seven weekdays at once for one technician and specify separate start/end times per day. `save_weekly_batch` validates all entries, blocks conflicts and saves them in one SQLite savepoint: no partial schedules on failure. Existing single-day rules continue working. Mobile layout uses touch-sized controls.
- **Owner security (pp. 4–5):** The dangerous ownership transfer flow now sits inside a collapsed native details disclosure marked *Advanced security · Ownership transfer*. It retains authentication, typed confirmation, two-person approval and security checks.
- **Business controls (pp. 6–7):** The repeated motivational title and long description no longer precede each tool. Optional guidance stays under *About this tool*, after the task content; existing action controls and safety notices remain.
- **Invoice (pp. 8–9):** New draft and newly issued documents use the exact SVG from the website header as vector artwork, with *Mobile Tire & Auto Services* immediately below. New snapshots use schema v2; historical issued snapshots retain the legacy rendering to avoid retroactively altering their archived PDFs. If the public phone has not been explicitly validated/activated (`phoneLive=false`), no phone appears on new invoices rather than printing a demonstration or unverified number.
- **Admin notifications bell (p. 9):** Every all-record administrator with `leads.view` can see a dropdown bell in the top admin toolbar. New service/quote requests and customer profiles are represented by per-user unread badges and a time-sorted inbox. Polls the server every 45 seconds while the dashboard is visible; supports mark read, mark all read, and links into the relevant protected request/customer page. The existing privacy safeguards are preserved; notification inbox entries exclude phone/email/name.
- **iPhone alerts (pp. 10–11):** The existing Web Push enrollment screen, test button and request links remain in the Account tab. **System push cannot work on `http://192.168.x.x:3000`**: iOS requires a supported secure HTTPS context and an installed Home Screen web app. Greyed-out controls under the local-IP site are intentional. The in-dashboard bell can still be used on that local development site while signed in.

## Required owner configuration

1. Review and test the branch. Use the existing deployment and backup procedure to publish the desired version to your real `https://fxmyride.ca` origin. GitHub branch updates do not change the DigitalOcean site.
2. Privately generate and install the VAPID public/private keys, set `WEB_PUSH_VAPID_SUBJECT` and `PUSH_ALERTS_ENABLED=true` in the **production** server environment; do not enable unrelated external actions. See `docs/final16-notifications-setup.md`.
3. On iPhone, open the real HTTPS `https://fxmyride.ca/admin` in Safari and **Add to Home Screen** with **Open as Web App**, then open the installed icon and sign in. Choose *My account → Phone, email and SMS alerts → Enable push on this iPhone* and tap *Send test notification*.
4. Confirm the test arrives on the phone, then submit a test service request from another device and verify both the phone push and admin bell.
5. **Invoice phone requires the actual confirmed number.** Update the public business number in Admin → Settings and enable it only after verification. This feedback file identified the *printed* number as wrong but did not supply the correct replacement. Previously issued immutable invoice documents are not silently edited; issue authorized corrections where legally and operationally appropriate.

Never commit production secrets, export production customer data into a test environment, or overwrite the live database during deployment.
