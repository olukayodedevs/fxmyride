# FxMyRide — Deployment Runbook (IN ORDER)

**Purpose:** Follow Part A, top to bottom, every time you change website code. Part B is for problems only. This guide assumes your GitHub repository, DigitalOcean server, `fxctl`, and Docker release override are **already configured**. It does not set them up again.

**Your setup:** `https://fxmyride.ca` · server `138.197.132.48` · Git repository `/opt/fxmyride-repo` · production configuration `/opt/fxmyride` · production data in the existing Docker volume. **Never overwrite the production database or `.env` with local copies.**

**STOP RULE:** If a command fails or gives an unexpected result, stop there. Do not continue to the next step until it is resolved.

---

# PART A — NORMAL DEPLOYMENT (RUN IN THIS ORDER)

## 1. WINDOWS — Open your FxMyRide project in VS Code

Use the VS Code terminal set to **PowerShell**. Make sure it is open in your local FxMyRide repository.

```powershell
git status
git branch --show-current
```

Confirm you are on `main` and know which files are modified. If you have unrelated uncommitted changes, sort those out first.

## 2. WINDOWS — Edit and test

Make the website changes in VS Code. Then run:

```powershell
npm.cmd test
```

**Only continue if the tests pass.** Check the affected pages locally in your browser, including mobile layout, buttons and forms. A passing test alone does not prove the layout is correct.

## 3. WINDOWS — Review, commit and push

```powershell
git status
git diff
```

Stage **only files you meant to change**. Example for common website edits:

```powershell
git add public/site.js public/style.css src/pages.mjs
```

If other files were intentionally changed, stage those exact paths too. Do **not** add `.env`, database files, private keys, uploads or backups.

```powershell
git diff --cached --stat
git diff --cached
git commit -m "Describe the changes"
git push origin main
git rev-parse HEAD
```

**Copy the full commit ID** printed by the last command. You will paste it on the server. If `git commit` says nothing to commit, investigate instead of pushing blindly.

## 4. WINDOWS — Connect to DigitalOcean

```powershell
ssh -i "$env:USERPROFILE\.ssh\fxmyride" root@138.197.132.48
```

Enter your SSH-key passphrase privately if asked. **From Step 5 onward, use the DIGITALOCEAN server terminal.**

## 5. DIGITALOCEAN — Fetch the new GitHub commit

```bash
cd /opt/fxmyride-repo
git status --short
git fetch origin
git log -1 --oneline origin/main
```

The `git status --short` output should be empty. **Do not deploy if unexpected server-side edits are present.** If GitHub authentication asks for the server's deploy-key passphrase, see Part B, section B3.

Set the exact **full commit ID from Step 3**, replacing the placeholder:

```bash
commit='PASTE_FULL_COMMIT_ID_HERE'
commit=$(git rev-parse --verify "${commit}^{commit}")
git merge-base --is-ancestor "$commit" origin/main && echo 'Commit is on origin/main'
```

You must see `Commit is on origin/main`. If not, **STOP**. This ensures the server has the commit you tested and pushed.

## 6. DIGITALOCEAN — Create the release snapshot and build the image

Run the following in the **same SSH session**:

```bash
release="${commit:0:12}"
release_dir="/opt/fxmyride/releases/$release"
release_image="fxmyride-app:$release"
mkdir -p "$release_dir"
git archive "$commit" | tar -x -C "$release_dir"
docker build -t "$release_image" "$release_dir"
docker image inspect "$release_image" --format '{{.Id}}'
```

The last command should print a `sha256:...` image ID. **The live website has not changed yet.** Do not reuse an existing release directory/image tag for different code; if this commit has already been built, verify it rather than overwriting it.

## 7. DIGITALOCEAN — Test the new image separately

This test uses disposable data; it **does not mount your live database**.

```bash
docker run -d \
  --name fxmyride-release-test \
  --network bridge \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  -e NODE_ENV=development \
  -e DATA_DIR=/tmp/fxmyride-test-data \
  -e SITE_URL=http://localhost:3000 \
  "$release_image"
```

```bash
docker logs --tail 40 fxmyride-release-test
docker inspect fxmyride-release-test --format '{{.State.Status}} {{.State.Health.Status}}'
```

Expected: `running healthy`. Then:

```bash
docker exec fxmyride-release-test node -e "fetch('http://127.0.0.1:3000/health').then(async r => { console.log(r.status, await r.text()); process.exit(r.ok ? 0 : 1) }).catch(e => { console.error(e.message); process.exit(1) })"
```

Expected: `200 {"ok":true}`. **If not healthy, STOP; do not deploy.** When testing succeeds:

```bash
docker rm -f fxmyride-release-test
```

If the test-container name is already in use, see **B2**; do not delete the production app container.

## 8. DIGITALOCEAN — Check production and save rollback information

```bash
fxctl ps
old_image=$(cat /opt/fxmyride/deployments/current-image)
echo "$old_image"
docker image inspect "$old_image" --format '{{.Id}}'
docker inspect fxmyride-app-1 --format '{{.Config.Image}} {{.Image}}'
```

**STOP unless the app is healthy and the running app's image ID matches the inspected old-image ID.** This prevents saving an incorrect rollback target.

Save the old image pointer:

```bash
cp /opt/fxmyride/deployments/current-image /opt/fxmyride/deployments/previous-image
```

Also save a record for this release (do not overwrite an existing record without reviewing it):

```bash
mkdir -p "/opt/fxmyride/deployments/$release"
printf '%s\n' "$commit" > "/opt/fxmyride/deployments/$release/commit"
printf '%s\n' "$old_image" > "/opt/fxmyride/deployments/$release/old-image"
printf '%s\n' "$release_image" > "/opt/fxmyride/deployments/$release/new-image"
```

## 9. DIGITALOCEAN — BACK UP BEFORE DEPLOYING

**This step is mandatory.**

```bash
fxctl exec -T app node scripts/backup.mjs
```

Look for: `Backup saved: /app/backups/fxmyride-...`

Copy the **exact folder name** printed, then paste it into the next command:

```bash
backup_name='PASTE_ACTUAL_BACKUP_FOLDER_NAME_HERE'
test -f "/opt/fxmyride/backups/$backup_name/fxmyride.sqlite" && echo 'Backup verified'
```

You must see `Backup verified`. Save the backup name in the release record:

```bash
printf '%s\n' "$backup_name" > "/opt/fxmyride/deployments/$release/backup-name"
```

Also protect the production configuration (do not print its contents):

```bash
cp -p /opt/fxmyride/.env "/opt/fxmyride/deployments/$release/.env"
chmod 600 "/opt/fxmyride/deployments/$release/.env"
```

**Strongly recommended before deploying:** Copy the backup off the server. Open a **SECOND WINDOWS PowerShell terminal** (leave the server SSH session open) and run, replacing the backup folder name with the real one:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\Documents\FxMyRide-Backups"
scp -r -i "$env:USERPROFILE\.ssh\fxmyride" root@138.197.132.48:/opt/fxmyride/backups/PASTE_ACTUAL_BACKUP_FOLDER_NAME_HERE "$env:USERPROFILE\Documents\FxMyRide-Backups\"
```

Keep this backup in secure, encrypted storage; it contains customer information. Store an additional copy off both the server and laptop when possible. **Never send `.env` to GitHub or paste its contents into chat.**

**IMPORTANT:** If the code changes the database schema, authentication storage or migrations, **STOP** and create a separate migration/rollback plan. The normal image rollback below may not be safe for those releases.

## 10. DIGITALOCEAN — Select and deploy the new image

Return to the **original server SSH terminal** (the one holding your `release` variables):

```bash
printf '%s\n' "$release_image" > /opt/fxmyride/deployments/current-image.next
mv /opt/fxmyride/deployments/current-image.next /opt/fxmyride/deployments/current-image
fxctl config --quiet
```

If configuration validation succeeds, run:

```bash
fxctl up -d --no-deps --no-build --pull never --wait --wait-timeout 60 app
```

This is the step that **actually updates the live website**. It replaces the app container, keeps the existing data volume and leaves Caddy running. A short interruption is possible. **If deployment fails, go to Part B; don't keep repeating the command blindly.**

## 11. DIGITALOCEAN — Verify the live site

```bash
fxctl ps
docker inspect fxmyride-app-1 --format '{{.Config.Image}} {{.State.Health.Status}}'
curl -fsS https://fxmyride.ca/health
fxctl logs --tail 60 app
```

Expected: `fxmyride-app:YOUR_RELEASE healthy` and `{"ok":true}`. Also open `https://fxmyride.ca` on your phone and desktop. Check the changed pages, buttons, forms, and admin dashboard. Confirm a clearly labelled test enquiry reaches the dashboard if relevant.

**If everything works: deployment finished.** Keep the previous image and backups for rollback. You can disconnect:

```bash
exit
```

---

# PART B — PROBLEMS ONLY (DO NOT RUN DURING NORMAL DEPLOYMENT)

**Use these only when the corresponding problem happens.** They are **not extra steps** after Step 11.

## B1. New site is broken — ROLLBACK CODE (DIGITALOCEAN)

Use only for a code/image problem where the old version is compatible with the existing database. **Do not use blindly after database migrations.**

```bash
cat /opt/fxmyride/deployments/previous-image
docker image inspect "$(cat /opt/fxmyride/deployments/previous-image)" --format '{{.Id}}'
```

Confirm this is the known-good image. If the current app is healthy enough, make another data backup first:

```bash
fxctl exec -T app node scripts/backup.mjs
```

Switch back and restart:

```bash
cp /opt/fxmyride/deployments/previous-image /opt/fxmyride/deployments/current-image
fxctl up -d --no-deps --no-build --pull never --wait --wait-timeout 60 app
fxctl ps
curl -fsS https://fxmyride.ca/health
```

Then fix the code locally, commit and deploy the corrected version through **Part A**. Rollback does **not** undo the GitHub commit.

## B2. Docker says `container name already in use` (DIGITALOCEAN)

Check the **test container only**:

```bash
docker ps -a --filter name=fxmyride-release-test
docker logs --tail 40 fxmyride-release-test
```

If it is your old disposable test container, remove it:

```bash
docker rm -f fxmyride-release-test
```

Then retry **Step 7 only**. **Never substitute `fxmyride-app-1` in this removal command.**

## B3. `git fetch` fails with GitHub SSH permission / passphrase (DIGITALOCEAN)

```bash
eval "$(ssh-agent -s)"
ssh-add /root/.ssh/fxmyride_github
git -C /opt/fxmyride-repo fetch origin
```

Enter the deploy-key passphrase privately. If permission is still denied, check GitHub deploy-key authorization and repository access; do not make the repository public to fix it.

## B4. App unhealthy or deployment failed (DIGITALOCEAN)

**Read-only diagnosis first:**

```bash
fxctl ps
fxctl logs --tail 80 app
fxctl logs --tail 80 caddy
docker inspect fxmyride-app-1 --format '{{.Config.Image}} {{.State.Status}} {{.State.Health.Status}}'
df -h
docker system df
```

If it is a code-only failure and the old image is compatible, follow **B1**. Don't delete Docker volumes or blindly prune images.

## B5. Git push rejected or Git has conflicts (WINDOWS)

```powershell
git status
git fetch origin
git log --oneline --decorate -5
```

Stop and inspect the difference before merging/rebasing. **Do not use `git push --force` or `git reset --hard` as a quick fix.**

## B6. Accidentally staged an unwanted file (WINDOWS)

To unstage it **without deleting your edits**:

```powershell
git restore --staged PATH_TO_FILE
```

If a secret was already pushed, rotate/revoke it; unstaging afterward does not remove it from Git history.

## B7. SSH session disconnects during deployment (DIGITALOCEAN)

Reconnect from Windows using Step 4, then inspect the **actual state**:

```bash
cat /opt/fxmyride/deployments/current-image
fxctl ps
docker inspect fxmyride-app-1 --format '{{.Config.Image}} {{.Image}} {{.State.Health.Status}}'
```

Don't assume it completed or failed. The shell variables (`release`, `commit`, etc.) disappear on reconnect; inspect the release records under `/opt/fxmyride/deployments/` before continuing.

## B8. Important commands you must NOT run as routine fixes

```text
docker compose down -v
docker system prune -a --volumes
git clean -fdx
git reset --hard
git push --force
```

These can destroy persistent data, rollback images, local work, or shared Git history. Do not run them to fix an ordinary deployment problem.

---

## ONE-SCREEN ORDER CHECKLIST

**WINDOWS:** (1) Check Git → (2) Edit/test → (3) Review/commit/push → (4) SSH into server.

**DIGITALOCEAN:** (5) Fetch/verify exact commit → (6) Build image → (7) Test isolated image → (8) Save old image → (9) **BACK UP DATA and off-server copy** → (10) Deploy → (11) Verify live site.

**Only if something breaks:** Open **Part B** and choose the matching problem. Do not run Part B routinely.

**Remember:** Git push updates GitHub, **not** your live website. Step 10 is the actual live deployment.
