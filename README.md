# FxMyRide — complete standalone website

**Release 3.0.0 · October 2026**

Your mobile auto service website, customer enquiry database, and private staff dashboard. You own the source files and data. **No ChatGPT login, AI subscription or external website builder is required to run or manage it.**

Start here: extract the ZIP, install **Node.js 24**, open the `fxmyride` folder, run `npm run setup`, then `npm start`. Visit **http://localhost:3000**. Staff sign-in is **http://localhost:3000/admin**, username **owner**, with the password you chose.

This README covers everyday use and recovery. Keep it with the website. Never upload `.env`, customer data, exports or backups to a public repository.

## Contents

1. What is included
2. Start on Windows, Mac or Linux
3. First-run settings
4. Forms and customer enquiries
5. Admin permissions and staff accounts
6. Blog editor, images and publishing
7. Calendar, reviews and reporting
8. Email notifications
9. Files and code changes
10. SEO and sitemap
11. Backups, restore and recovery
12. Deploy with Docker and HTTPS
13. Deploy on Linux without Docker
14. Other hosting and future maintenance
15. Troubleshooting
16. Before launch and verification
17. Environment reference and limitations

## 1. What is included

### Public website

- Shared responsive design with charcoal hero, large headline, distinct coloured service cards and neutral backgrounds.
- Orange, red and yellow palette choices in the footer. Visitors’ choice stays in their browser.
- A short rotating tire introduction, once per browser session, skipped when reduced motion is enabled.
- Roadside assistance strip, strategic phone links when a real number is configured, email and mobile contact bar.
- A two-step homepage callback form and separate Oil Change, Tire and Battery pages with matching forms.
- Oil packages starting at **CAD $69.99, $129.99 and $249.99**, with Complete Maintenance labelled **Recommended**.
- Service areas, About, Contact, FAQ, Reviews, Blog, Privacy, Terms, Booking & Cancellations, Accessibility and visitor sitemap pages.
- Four starter car-care articles. No stock photos are required. Add your own photos later.
- Search metadata, canonical URLs, structured business/article data, server-rendered article content, robots.txt and automatic sitemap.xml.

### Business management

- Durable SQLite lead inbox with all service details, status, private notes and follow-up reminders.
- Calendar-style chronological booking list with jobs, blocked time and conflict detection for one crew.
- Multi-user staff access with individual permission checkboxes enforced on the server.
- Article formatting, images, cover pictures, alt text, captions, categories, SEO title, drafts, review status, publishing, scheduling and revision recovery.
- Genuine customer review management. Clearly labelled demo reviews for development only.
- Business contact, colour and availability settings; service content and price editor.
- Password changes, optional authenticator-based two-step sign-in, one-use recovery codes and local account recovery.
- Staff activity history, private JSON and lead CSV exports, backup command and automatic daily backup while the server stays running.
- Optional email alert delivery through your own Resend account.

No customer accounts, payment gateway or customer self-booking checkout is required. Visitors request contact; you confirm quotes and appointments.

## 2. Start on Windows, Mac or Linux

### Windows — step by step

1. Right-click `FxMyRide_Complete.zip` and select **Extract All**. Do not run files inside the compressed ZIP viewer.
2. Install Node.js **24.x** from https://nodejs.org/. Leave npm enabled in the installer.
3. Close and reopen VS Code or your terminal after installation.
4. Open the extracted **fxmyride** folder in VS Code: File → Open Folder.
5. Select Terminal → New Terminal.
6. Confirm you can see `package.json` in this folder.
7. Run:

```powershell
node -v
npm.cmd -v
npm.cmd run setup
```

`node -v` must start with `v24.`. Setup asks you to choose and repeat a password of at least 12 characters. Typing is visible in that local terminal; do it privately. Setup creates `.env` with a salted password hash and random session secret.

Then run:

```powershell
npm.cmd start
```

Open http://localhost:3000 in Chrome, Edge, Firefox or Safari. Open http://localhost:3000/admin to manage the business. Username is `owner`.

Keep the terminal window open. Press **Ctrl+C** when you want to stop. Next time, just run `npm.cmd start`. You do not need to run setup every time.

Alternative: after Node is installed, double-click **START-WINDOWS.cmd**. It runs setup if needed and starts the server. If it fails, use the terminal steps so you can read the error.

### Mac or Linux

Install Node 24, open Terminal in the extracted folder and run:

```bash
node -v
npm run setup
npm start
```

The website addresses and owner username are the same.

### Important: you do not need npm install

There are **no third-party runtime npm dependencies**. Node includes the HTTP server, cryptography and SQLite driver used by this project. No build step or separate database service is necessary. Internet is only needed for optional email delivery or downloading Node and deployment software.

Double-clicking an HTML file will not run the full website. Start the Node server so routes, forms and staff authentication work.

Localhost means your own computer. This does not make the website public and does not require a domain or hosting subscription.

## 3. First-run settings

After signing in as `owner`, open **Settings**.

- Email starts as `info@fxmyride.ca`. Confirm that mailbox exists and can receive mail.
- Phone starts as **519-555-0147**, a reserved fictional demonstration number. It is visibly labelled and cannot be dialled from the site. Enter your actual business number and tick **Enable click-to-call** before launch.
- Default palette is orange. Red and yellow remain visitor choices.
- Enter your actual availability or business-hours message. No 24/7 availability is assumed.
- Add your real Google review URL if available. Leave it empty otherwise.

Open **Services & prices** to review the starting prices and inclusions. Essential includes synthetic oil, oil filter, fluid-level check, tire pressure and visual inspection. Complete adds engine and cabin filters. Major adds spark plugs. Confirm this scope is practical for the vehicles you intend to service. The site explains that vehicle requirements and applicable taxes are confirmed in the final quote. It does not promise that all vehicles qualify at the starting price.

The service categories and package names stay stable in the editor so their forms and links remain consistent. A developer can rename or add categories by updating the files listed later.

Business settings apply immediately. `.env` changes need a server restart. An already-open browser page needs a refresh to see edited settings.

## 4. Forms and customer enquiries

### What customers see

Step 1 asks for service, name, phone and city. Step 2 asks questions relevant to that service:

| Service | Details |
| --- | --- |
| Oil Change | Package, vehicle, engine size, mileage and notes |
| Tire | Requested tire work, size, winter/summer/all-season/all-weather, mounted on rims, vehicle and notes |
| Battery | Symptoms, vehicle location, nearest intersection, vehicle and notes |

Optional technical fields can be left blank. Customers who do not know their tire size should still be able to ask for help. The oil package links preselect the chosen package.

The first step is not a saved lead. A request is saved only after the visitor presses **Request my callback** and receives a success message. A unique reference prevents accidental repeated submissions from creating duplicate records.

A form requests contact, not an immediate roadside dispatch or confirmed appointment. The site states that clearly. No payment is collected.

### Your daily workflow

1. Sign in to `/admin`.
2. Open **Callbacks** and search by name, phone, city or service.
3. Open the lead to see every submitted detail.
4. Call the customer, confirm requirements and the full quote.
5. Change status to contacted, booked, completed or closed.
6. Add private notes and a callback reminder if needed.
7. Add an agreed job in **Schedule**. Optionally copy the lead reference into the booking.

Follow-up reminders appear in the dashboard and its due filter. They are not push notifications, SMS messages or background email reminders. Check the dashboard routinely.

The inbox displays up to 3,000 newest leads. Exports include all records. The website does not automatically delete older leads. Decide and follow your business retention process; customer deletion requests require an owner/developer database operation after checking relevant record obligations.

### Spam and privacy

Public submissions are validated on the server, use a hidden honeypot and have a per-network rate limit. Cross-site form requests are rejected. Administrators use a separate authenticated session. No form information is sent to ChatGPT.

Lead data is stored under `data/` on the computer or server running the website. Anyone with filesystem access to that machine may be able to read it; protect the host and backups accordingly.

## 5. Admin permissions and staff accounts

The **owner** account retains all permissions. It cannot be demoted or disabled from the staff screen.

To hire a blogger:

1. Open **Staff access** → Add staff member.
2. Choose a unique lowercase username, their display name and an initial strong password.
3. Tick **Create blog drafts**, **Edit own articles** and **Upload blog images**.
4. Leave customer leads, exports, settings, users and publishing unticked.
5. Save. Give the person their username and initial password privately.
6. Ask them to change that password in **My account**.

They can write their own drafts and mark them for review. A publisher must publish them. A writer cannot edit somebody else’s article or silently modify an already published article. Unpublish an article if you want the author to revise it directly.

### Permission reference

| Checkbox | Authority |
| --- | --- |
| View customer leads | See lead contact details, service details and metrics |
| Edit leads, notes and callback reminders | Update leads; also grant View customer leads |
| Manage bookings and blocked time | Create/edit all schedule entries |
| Create blog drafts | Create articles and see own work |
| Edit own articles | Revise own unpublished articles |
| Edit all articles | Access all authors’ drafts; publication still needs publish permission |
| Approve, publish and schedule articles | Review and publish articles, including other authors’ work |
| Upload blog images | Upload images and access the media endpoint |
| Manage customer reviews | Add and publish genuine reviews |
| Edit services and prices | Change public service text and starting prices |
| Edit business settings | Change public contact information, theme and hours |
| Export customer and content data | Download ALL leads/content/bookings; this exposes private data |
| Manage non-owner staff | Create/edit non-owner accounts and grant only permissions they themselves hold |
| View activity history | See recorded staff changes |

Permissions are checked on every protected server request. Hiding a button is not the security boundary. A staff manager cannot promote someone to owner. Treat users.manage and data.export as sensitive powers.

Changing a staff member’s permissions, password or active status signs them out immediately. Untick Account active to revoke access. Existing records and their authored posts remain.

### Password and two-step sign-in

In **My account**, supply the current password and choose the appropriate action:

- `password`: enter a new password of 12–256 characters. If two-step sign-in is enabled, also enter an authenticator or unused recovery code. You will sign in again.
- `prepare2fa`: get a secret to enter manually into an authenticator app as a time-based account.
- `enable2fa`: enter the current six-digit authenticator code to activate it. Save all eight recovery codes offline immediately; they appear only then. Sign in again afterward.
- `disable2fa`: enter the current authenticator or unused recovery code to disable it.

The sign-in form always has a code field. Leave it blank if two-step sign-in is not enabled. Recovery codes each work once. Codes cannot be reused within their time step; if you just enabled two-step sign-in, wait for the next authenticator code or use a recovery code.

There is no public email-based password reset. Use the local recovery procedure in section 11. Protect server access because a server administrator can reset website accounts.

## 6. Blog editor, images and publishing

### Write an article

1. Open Blog → Write an article.
2. Enter a title and lowercase hyphenated slug, for example `preparing-for-a-mobile-oil-change`.
3. Choose a descriptive category such as Tires, Oil Changes or Battery Care.
4. Write a useful summary/search description. Avoid lists of repeated keywords.
5. Add an optional SEO title, otherwise the article title is used.
6. Write the body using the visual editor.
7. Save as draft or review. If authorised, tick Publish and optionally set a future date.

The toolbar supports headings 2 and 3, paragraphs, bold, italic, numbered and unnumbered lists, quotes, links and a simple table. The page already has a heading 1, so article headings begin at heading 2.

Select text before applying a format or link. Paste inserts plain text so outside formatting does not overwhelm the page. Dragging files into the editor is disabled; use its upload controls. There is no autosave: **save before leaving a tab or page**. The toolbar uses native browser editing commands; check complex formatting in the saved preview.

### Pictures

Choose a JPEG, PNG or WebP file and enter descriptive alt text. A caption is optional. Click **Upload into article** or **Upload as cover**.

The browser resizes images to a maximum 1,600 pixels on the longest side and re-encodes them before uploading. Files up to 15 MB may be selected; the processed upload must be under 3 MB. The server verifies the supported file signature, generates a safe filename and rejects SVG/HTML uploads.

Images are stored locally in `data/uploads`, not in ChatGPT or an AI provider. Uploaded files have public URLs. Do not upload customer documents, private vehicle records, or anything that should remain confidential. Upload pictures you have permission to use. Uploaded images are retained even if you remove them from a post; unused-media cleanup is a manual administrator/developer task.

The cover path and alt text fields let you reuse an uploaded image from another article. Public images scale with the page. There is no third-party image editor or crop service.

### Preview, approval and schedule

Save first, then click **Preview saved article**. The preview requires staff authentication and is marked noindex. It shows the last saved version, not unsaved typing.

Draft/review articles do not appear in the public blog or sitemap. Scheduled articles become public when the configured publish time is reached and someone requests a page. No external scheduler is required. Times are entered in your device’s timezone and stored as timestamps. Use an accurately configured device clock.

Untick Publish and save to take an article offline. There is no permanent delete button; unpublishing keeps its history.

### Revision recovery and simultaneous editing

Each edit stores the previous saved version. Open **Revision history**, choose a version, inspect the restored fields, then save. The history screen shows the newest 30 revisions. Restoring into the editor does not immediately change the live article.

If someone else saved after you opened a post, the server refuses the stale save. Copy your unsaved text somewhere safe, reopen the latest post and merge your edits. This prevents silently overwriting another editor’s work.

### Starter articles

Four existing starter guides are included as editable posts. Review the wording against your actual service scope before launch. The files in `content/articles.json` seed a new database only. Changing that JSON later does not overwrite articles you already edited in the dashboard.

## 7. Calendar, reviews and reporting

### Schedule

Use Schedule to create a job or a block, with a start time, end time, title and private notes. The list is chronological and uses your device timezone. Overlapping active jobs and blocks are rejected. A cancelled slot becomes available again.

This is a simple **one-crew schedule list**, not a drag-and-drop calendar or customer booking engine. It does not integrate Google Calendar, dispatch drivers, send reminders or automatically change lead status. You can add those later without changing the public site architecture.

### Reviews

Development can show clearly labelled sample reviews with `SHOW_DEMO_REVIEWS=true`. Production always hides these even if that setting is accidentally left true. Sample reviews cannot be relabelled as real reviews.

For a genuine review, open Reviews, enter display name, quote, rating and source. Confirm permission and choose whether to publish. Real reviews also appear on the homepage. If none exist, the public page explains that you are starting to collect feedback; it does not invent a rating.

The optional Google review link opens your real review page. Google reviews are **not automatically imported or synchronised**, and no fabricated review stars are added to search schema.

### Reporting and exports

Callbacks shows new leads, follow-ups due and recorded phone clicks. Phone counts are anonymous daily totals. They measure clicks, not completed calls, and may include repeated clicks or bots. This is not a claim that the website guarantees conversions.

Exports & help provides a complete private JSON export and lead CSV. CSV cells are protected against common spreadsheet formula injection. Store exports securely. An export is portable data, not a full website restore: it excludes images, passwords and environment secrets.

## 8. Email notifications

Leads save even when email is not configured or delivery fails. **The dashboard is the source of truth.**

To connect email:

1. Create your own account at https://resend.com/.
2. Verify a sending domain you control following its DNS instructions.
3. Create an API key.
4. Edit the private `.env` file:

```dotenv
RESEND_API_KEY=your_real_key
EMAIL_FROM=FxMyRide <notifications@fxmyride.ca>
NOTIFICATION_EMAIL=info@fxmyride.ca
```

5. Restart the server.
6. Submit a test enquiry and confirm both its dashboard entry and email arrival.

The alert includes the submitted service details and dashboard address. The lead records whether the alert was sent, failed, pending or not configured. API acceptance is not proof it reached your inbox; check your email provider’s delivery logs and spam folder. Failed alerts do not automatically retry. You can still call the customer from the dashboard.

Email provider costs, limits and DNS requirements depend on your account. Secrets never belong in public JavaScript or a repository. The website does not email or text customers automatically.

## 9. Files and code changes

| Location | Purpose |
| --- | --- |
| `server.mjs` | Starts the server and automatic backups |
| `src/app.mjs` | Public/API routing, login, response headers and lead saving |
| `src/admin-api.mjs` | Staff operations and permission checks |
| `src/pages.mjs` | Shared public shell, homepage sections, service/blog/admin pages |
| `src/content-pages.mjs` | Retained About, FAQ, area and policy page content used by the shared shell |
| `src/db.mjs` | Database tables, initial content and additive migrations |
| `src/security.mjs` | Password hashing, sessions, validation, rate limits, two-step sign-in |
| `src/content.mjs` | Article rendering and HTML allowlist |
| `src/permissions.mjs` | Permission names and enforcement helpers |
| `src/settings.mjs` | Default business/service/package settings |
| `src/backup.mjs` | Consistent database and upload backup |
| `public/style.css` | Approved public design, responsive rules and admin styling |
| `public/site.js` | Theme selection, tire intro and customer form |
| `public/admin.js` | Dashboard and visual article editor |
| `content/home.html` | Homepage wording and section placeholders |
| `content/form.html` | Service-specific customer fields |
| `content/services.json`, `content/packages.json` | Initial service and package defaults |
| `content/articles.json` | Articles seeded once into a new database |
| `scripts/` | Setup, backup, diagnostics and recovery commands |
| `tests/` | Automated server and security workflow checks |
| `data/` | Created at runtime: private SQLite database and public uploads |
| `backups/` | Created at runtime: timestamped backup folders |
| `.env` | Your private server configuration, created by setup |

### Make a small change safely

1. Make a backup and copy the source folder.
2. Edit the copy in VS Code.
3. For public style changes, edit `public/style.css`. For homepage wording, edit `content/home.html` or its dynamic sections in `src/pages.mjs`.
4. Run `npm run dev`. It restarts the server when files change.
5. Refresh your browser. Use Ctrl+F5 if old CSS remains cached.
6. Run `npm test` before deploying backend changes.
7. Deploy the edited source, preserving `.env`, `data/` and backups.

Admin service/settings edits override JSON defaults. To change current prices, use the dashboard. To change initial defaults for a fresh installation, edit the JSON files.

### Add a normal page

Add its route and content in `publicPage()` in `src/pages.mjs`, add the path to `publicPaths` so it reaches the sitemap, and add a navigation/footer link if appropriate. Use the existing `shell()` so colours, metadata and footer remain consistent. Escape user-supplied text with `esc`; never interpolate untrusted raw HTML.

For a new service category you must update service defaults, the form options and field groups, validation in security.mjs, and the service switch in site.js. Simply adding a category name to a JSON file is not enough.

You can ask a developer or any coding assistant to make changes using this source. Future updates do not require the original AI provider. Keep your own source archive or private Git repository.

## 10. SEO and sitemap

The site uses readable server-rendered HTML, unique service descriptions, local service-area pages, canonical URLs, headings, image alt text, structured business/article data and a dynamic XML sitemap. Colour palette selection does not create duplicate URLs.

Main routes:

```text
/
/services
/services/mobile-oil-change
/services/mobile-tire-service
/services/roadside-battery-assistance
/service-areas
/service-areas/kitchener
/service-areas/waterloo
/service-areas/cambridge
/about
/contact
/faq
/reviews
/blog
/blog/<published-article-slug>
/privacy
/terms
/booking-cancellation
/accessibility
/sitemap
/sitemap.xml
/robots.txt
```

Admin and private previews are excluded from the sitemap and marked noindex. Draft and future-scheduled posts are excluded. `/sitemap` is the visitor page; `/sitemap.xml` is for search engines.

Set `SITE_URL=https://fxmyride.ca` before launch. The sitemap and canonical links derive from that setting. Choose one primary domain; the supplied Caddy configuration redirects www to the root domain.

Use natural phrases where they fit: mobile oil change Kitchener, tire service at home Waterloo, mobile tire change Cambridge, roadside battery assistance KWC. Do not repeat them unnaturally. Publish useful answers based on your real services, experience and photos. The starter content is a beginning, not proof of authority or a ranking guarantee.

After deployment, verify the domain in Google Search Console and submit the sitemap. Keep contact information consistent with your business listings. When changing an already indexed article slug, add a permanent redirect in app.mjs or keep the old slug; this version does not automatically create redirects.

## 11. Backups, restore and recovery

### Full backup

From the project folder:

```bash
npm run backup
```

Windows can use `npm.cmd run backup`.

A folder appears under `backups/fxmyride-<timestamp>/` containing:

- `fxmyride.sqlite` — leads, users, posts, permissions, schedules, settings and revisions.
- `uploads/` — all uploaded blog images, if any.
- `BACKUP.txt` — identifying note.

SQLite’s backup operation is used, so a live database is not simply copied mid-write. Uploaded files are immutable once created. Avoid editing content during a backup if you need a precisely coordinated content snapshot.

The running server creates a backup every 24 hours by default. Change `BACKUP_HOURS` to another positive interval or `0` to disable. The timer starts when the server starts; it does not run while the server is stopped and it does not immediately back up at startup. Manual and automatic backups keep the newest **14** timestamped folders in that backup root.

**Copy backup folders to a separate protected location.** Backups on the same disk do not protect against disk loss. Store `.env` securely and separately because it is deliberately excluded from backup folders. Keep the release ZIP/source too. Monitor available disk space.

### Restore on a normal Node installation

1. Stop the website with Ctrl+C or stop its system service.
2. Copy the current entire `data` folder somewhere safe. Do not overwrite your only copy.
3. Move the existing `data` folder aside and create an empty replacement. This avoids leaving old SQLite `-wal` or `-shm` files beside a restored database.
4. Copy `fxmyride.sqlite` from your chosen backup into the empty `data` folder.
5. Copy that backup’s `uploads` directory into the same `data` folder.
6. Keep/restore the matching private `.env`; ensure `DATA_DIR` points to this restored location.
7. Change `SESSION_SECRET` to a new random value to invalidate sessions restored from backup. To generate one:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

8. Start the website. Check a lead, article image, staff account and service setting.
9. If the restored password is unknown, use account recovery below.

Rehearse a restore into a separate copy and port before relying on the backup process. Never replace an open database.

### Forgot password or lost authenticator

With access to the server terminal:

```bash
# Stop the app first, then:
npm run recover-admin
```

Choose `owner` or a staff username, enter a new password and confirm RESET. This resets the password, disables that account’s two-step sign-in, invalidates its sessions and records a recovery event. Restart the website. Use it only on accounts you administer.

Running setup again changes the owner bootstrap password hash and session secret but does not clear an existing authenticator. Use recover-admin when two-step recovery is needed. Staff password changes made through My account remain in the database and are not overwritten on every restart.

If the app has never been started after setup, start it once first so the owner database record exists.

## 12. Deploy with Docker and HTTPS

Use a VPS or server with a persistent disk, a domain you control, and Docker Engine with Docker Compose. The supplied configuration runs Node and Caddy, which handles HTTPS. This is a deployment template; you still supply your server, domain, DNS and email credentials.

1. Point `fxmyride.ca` and optionally `www.fxmyride.ca` to your server’s public IP in DNS.
2. Copy the project folder to the server. Keep it private, for example `/opt/fxmyride`.
3. Create `.env` with `npm run setup` on a machine with Node 24, then transfer that file securely; or run the setup helper in a temporary Node 24 container with this directory mounted.
4. Set these production values in `.env`:

```dotenv
NODE_ENV=production
SITE_URL=https://fxmyride.ca
HOST=0.0.0.0
PORT=3000
SHOW_DEMO_REVIEWS=false
BACKUP_HOURS=24
```

Keep the generated `ADMIN_PASSWORD_HASH` and `SESSION_SECRET`. Do not copy placeholder values over them.

5. Edit `Caddyfile` if your actual domain differs. The two supplied blocks serve the root domain and redirect www. Remove the www block if you are not configuring that DNS name.
6. Prepare the backup directory for the container’s unprivileged user, then build and start:

```bash
mkdir -p backups
sudo chown 1000:1000 backups
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 app caddy
```

7. Permit inbound ports 80 and 443 through your firewall. Keep SSH access restricted appropriately. Port 3000 is internal to Docker and is not publicly published by the supplied compose file.
8. Visit your HTTPS domain, sign in, replace the demo phone number and send a test lead.

The Compose file overrides container host, port, data path and trusted proxy address. The configured private subnet may need changing if your server already uses `172.30.45.0/24`. Update both container addresses and TRUSTED_PROXY_IPS together.

### Docker updates

```bash
docker compose exec app node scripts/backup.mjs
# Copy changed source files, preserving .env and backups.
docker compose up -d --build
docker compose logs --tail=100 app
```

Database and uploaded pictures live in the `app_data` named volume. **Do not run `docker compose down -v`** during updates: `-v` deletes volumes. Ordinary rebuilds preserve data.

### Docker backup and account recovery

```bash
docker compose exec app node scripts/backup.mjs
docker compose exec -it app node scripts/recover-admin.mjs
```

The recovery command in a live container is safe for this account update because SQLite serialises writes, but staff should sign out first. Restart the app afterward. For a stopped app, use `docker compose run --rm app node scripts/recover-admin.mjs` instead.

### Docker restore

Choose a completed backup folder under the host `backups` directory. Replace the example timestamp below with the actual folder name. Back up the current data first, then:

```bash
docker compose stop app
docker compose run --rm --user root --entrypoint sh app
```

Inside that temporary container:

```sh
# First confirm that this backup exists and contains the expected files.
ls /app/backups/fxmyride-YOUR-TIMESTAMP
# Preserve current data before replacing it.
mkdir -p /app/backups/pre-restore
cp -a /app/data/. /app/backups/pre-restore/
rm -f /app/data/fxmyride.sqlite /app/data/fxmyride.sqlite-wal /app/data/fxmyride.sqlite-shm
cp /app/backups/fxmyride-YOUR-TIMESTAMP/fxmyride.sqlite /app/data/fxmyride.sqlite
# If the backup includes uploads, replace the upload directory from that backup.
# Move any existing uploads aside first so nothing is lost.
[ ! -d /app/data/uploads ] || mv /app/data/uploads /app/backups/pre-restore/uploads-current
[ ! -d /app/backups/fxmyride-YOUR-TIMESTAMP/uploads ] || cp -a /app/backups/fxmyride-YOUR-TIMESTAMP/uploads /app/data/uploads
chown -R node:node /app/data
exit
```

Change SESSION_SECRET in the host `.env`, then recreate the app with `docker compose up -d app`. Inspect articles and leads. Use a fresh pre-restore folder name on each rehearsal to avoid overwriting earlier safety copies.

## 13. Deploy on Linux without Docker

This option uses Node 24 plus a system service and Caddy reverse proxy. Install Node 24 and Caddy using their official installation instructions for your distribution. Confirm `which node` and `node -v`; edit the service file’s ExecStart if Node is not `/usr/bin/node`.

Example layout:

```bash
sudo useradd --system --home /opt/fxmyride --shell /usr/sbin/nologin fxmyride
sudo mkdir -p /opt/fxmyride/data /opt/fxmyride/backups
# Copy the extracted project contents into /opt/fxmyride first.
sudo chown -R fxmyride:fxmyride /opt/fxmyride
cd /opt/fxmyride
sudo -u fxmyride /usr/bin/node scripts/setup.mjs
```

Set production configuration in `/opt/fxmyride/.env`:

```dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
SITE_URL=https://fxmyride.ca
DATA_DIR=/opt/fxmyride/data
TRUST_PROXY=true
TRUSTED_PROXY_IPS=127.0.0.1,::1,::ffff:127.0.0.1
SHOW_DEMO_REVIEWS=false
BACKUP_HOURS=24
```

Keep your generated password hash/session secret and email settings. Restrict the environment file:

```bash
sudo chmod 600 /opt/fxmyride/.env
sudo cp docs/fxmyride.service /etc/systemd/system/fxmyride.service
sudo systemctl daemon-reload
sudo systemctl enable --now fxmyride
sudo systemctl status fxmyride
```

Use this Caddy configuration for a native installation (the Docker file uses `app:3000` instead):

```caddyfile
fxmyride.ca {
    reverse_proxy 127.0.0.1:3000
}
www.fxmyride.ca {
    redir https://fxmyride.ca{uri} permanent
}
```

Validate and reload Caddy according to its installation instructions. Allow ports 80/443. The app itself listens only on loopback. Useful commands:

```bash
sudo journalctl -u fxmyride -n 100 --no-pager
sudo systemctl restart fxmyride
sudo systemctl stop fxmyride
```

The systemd service permits writes only in the data and backup directories. If you move DATA_DIR, update ReadWritePaths in the service file too. Run diagnostics and backups as the same service user from the project folder to avoid file-ownership problems.

## 14. Other hosting and future maintenance

Choose a host that supports a **long-running Node 24 server with persistent writable storage**. Point DATA_DIR to its persistent disk and bind HOST/PORT as that host requires. Configure an HTTPS reverse proxy and set SITE_URL to the public URL. Only trust known proxy IPs; do not accept arbitrary forwarded client addresses.

Static-only hosting cannot run this backend. Ordinary PHP-only shared hosting is also unsuitable unless it explicitly offers Node 24 and persistent app processes. Ephemeral/serverless filesystems can lose SQLite data between restarts and should not be used without redesigning the storage layer.

This release is intended for one app instance on one persistent disk. Do not run multiple replicas across different disks: they would have separate databases and leads. A future developer can migrate to PostgreSQL or another managed database when you need multiple instances or a larger team.

### Long-term independence

Keep the source ZIP and backups somewhere you control. Register the domain and hosting in your own business account. The site does not call an AI API at runtime. If an AI provider disappears, the running website remains a normal Node application.

That independence does not remove maintenance: install supported Node security updates, monitor backups and disk space, renew your domain and review provider changes. This release deliberately supports Node 24 only. Before moving to a later major release, update the version checks and test SQLite/API compatibility. Do not assume a five-year-old runtime is safe indefinitely.

Use a private Git repository if useful. The included .gitignore excludes .env, data, backups and node_modules. Check `git status` before pushing. Keep a separate secure data backup because Git is not a customer database backup.

## 15. Troubleshooting

| Symptom | What to do |
| --- | --- |
| `node` is not recognised | Install Node 24, close and reopen the terminal, then check `node -v`. |
| PowerShell blocks `npm.ps1` | Use `npm.cmd` instead of changing system script security. |
| `package.json` not found | Open the inner fxmyride folder; run `dir` or `ls` to confirm files. |
| Wrong Node version | Install/select Node 24.x and restart the terminal. |
| `EADDRINUSE` | Stop another copy of the server or change PORT and SITE_URL together. |
| Browser cannot connect | Keep the start terminal open and read its errors. Visit the port printed there. |
| Form says submit from this website | Use exactly the SITE_URL origin. On localhost, PORT must match. Production requires the configured HTTPS origin. |
| Form does not progress | Complete name, Canadian phone and city; technical details on step 2 are optional. |
| Request saved but no email | Check notification status, Resend key, verified sender, logs and spam. The lead stays in the dashboard. |
| Admin cannot sign in | Username defaults to owner. Check case, password and optional code. After repeated failures wait 15 minutes. |
| Authenticator code rejected | Check phone/server clocks, wait for a fresh code, or use one unused recovery code. |
| Lost password/2FA | Stop the app and run `npm run recover-admin` on the server. |
| Permission denied for staff | Owner should review their permission checkboxes. Editing leads also needs lead view. |
| Blog article not public | Check Publish, future publish time and the saved slug. Drafts and review-only posts stay private. |
| Article save conflict | Copy unsaved text, reopen the latest version, merge and save. |
| Photo does not upload | Use JPG/PNG/WebP, provide alt text, reduce source size and check data folder write access. |
| Photo vanished after moving servers | Restore/copy `data/uploads` as well as the SQLite database. |
| Price edit has no effect | Change current prices in Services & prices; JSON is only a default when no override exists. |
| Colours do not match new default | Visitor’s saved footer choice overrides the business default. Choose a different footer palette or clear localStorage. |
| Intro does not replay | It runs once per session and is skipped for reduced motion. Open a fresh session to test. |
| Old styles remain | Hard refresh with Ctrl+F5; static assets can be cached for five minutes. |
| Database is read-only | Check DATA_DIR ownership and write permission for the process user. |
| Leads vanish after restart/deploy | Verify DATA_DIR and persistent disk/volume. Do not delete the Docker app_data volume. |
| Backup fails | Check disk space, permissions and the backup log. Run `npm run backup` manually. |
| HTTPS certificate fails | Check DNS, ports 80/443, Caddy logs and whether another service owns those ports. |

For a quick setup report:

```bash
npm run doctor
```

This checks local configuration; it does not prove email delivery, DNS or backup restore success.

## 16. Before launch and verification

1. Configure the real phone, email and availability. Confirm the service scope and package prices.
2. Read the policy pages and adjust their wording to your actual booking, cancellation, privacy and retention practices. These are starter operational pages, not a legal review.
3. Set production mode, your real HTTPS SITE_URL and a strong owner password. Enable two-step sign-in if wanted.
4. Submit Oil Change, Tire and Battery requests from desktop and mobile. Confirm service-specific fields appear in the lead inbox.
5. Test contact links, all three footer palettes and keyboard navigation. Check Chrome/Edge, Safari and a small mobile viewport.
6. Create a restricted blogger. Confirm they can write drafts but cannot access leads, users, settings or exports.
7. Test an uploaded picture, saved preview, future-scheduled post, revision restore and actual publication.
8. Test a booking conflict and a cancelled slot. Confirm the device timezone.
9. Check the public sitemap and that no draft/demo content is indexed.
10. Run `npm test`, make a full backup and rehearse restoration in a separate copy.

### Checks performed for this release

Automated integration tests exercise the public routes, all listed service prices, persistent lead details, duplicate prevention, origin rejection, authenticated sessions, staff permission denials, own-versus-other-author access, scheduled/public article visibility, revision conflicts, unsafe HTML/image rejection, booking overlap, genuine-versus-demo reviews, deactivation and two-step recovery-code reuse prevention.

Browser installation was unavailable in the build environment, so this release has **not received a completed browser screenshot or cross-browser interaction test**. The server workflows were tested, and the responsive design follows the approved homepage styles. Perform the desktop/mobile checks above before production use. The included tests can be rerun without external dependencies.

## 17. Environment reference and limitations

| Variable | Meaning |
| --- | --- |
| NODE_ENV | development for localhost; production enables secure cookies and production safeguards |
| HOST | 127.0.0.1 locally; Docker overrides to 0.0.0.0 |
| PORT | Local HTTP port, default 3000 |
| SITE_URL | Exact public origin without trailing slash; canonical links, sitemap and form origin validation |
| DATA_DIR | Persistent database/upload directory; default ./data |
| ADMIN_PASSWORD_HASH | Generated owner bootstrap hash; never use plain text |
| SESSION_SECRET | Generated random secret; changing it invalidates all sessions |
| SHOW_DEMO_REVIEWS | true shows labelled samples in development only |
| BACKUP_HOURS | Running-server backup interval, default 24; 0 disables |
| RESEND_API_KEY | Optional private email delivery API key |
| EMAIL_FROM | Verified sending address |
| NOTIFICATION_EMAIL | Lead alert destination |
| TRUST_PROXY | Enable only behind a known reverse proxy |
| TRUSTED_PROXY_IPS | Explicit proxy addresses permitted to supply forwarded client IPs |

Included does not mean externally activated: hosting, domain DNS, your actual phone, mailbox, optional email account and Google review link still require your own details. No payment processing, SMS, automatic Google review sync, external calendar sync, drag-and-drop scheduling, customer portal, multi-crew routing, e-commerce or automatic search-ranking guarantee is included.

The HTML editor deliberately supports an allowlist of standard formatting, not arbitrary embeds, scripts or custom iframe widgets. Unknown markup is removed by the server. The site has no runtime AI dependency and no paid font/image dependency.

Useful official references:

- Node 24 documentation: https://nodejs.org/docs/latest-v24.x/api/
- SQLite module: https://nodejs.org/docs/latest-v24.x/api/sqlite.html
- Docker Compose: https://docs.docker.com/compose/
- Caddy: https://caddyserver.com/docs/
- Google sitemap guidance: https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview
- Resend: https://resend.com/docs
