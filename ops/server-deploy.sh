#!/usr/bin/env bash
set -euo pipefail
umask 077
sha="${1:?commit sha required}"
backup="${2:?backup name required}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
[[ "$backup" =~ ^fxmyride-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z(-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$ ]]
exec 9>/run/lock/fxmyride-deploy.lock
flock -w 180 9
[ -s "/opt/fxmyride/backups/$backup/fxmyride.sqlite" ]
[ "$(cat /opt/fxmyride/deployments/last-ci-backup)" = "$backup" ]
# Freshness requirement: prevents deploying with a stale snapshot.
[ $(( $(date +%s) - $(stat -c %Y "/opt/fxmyride/backups/$backup/fxmyride.sqlite") )) -lt 3600 ]
cd /opt/fxmyride-repo
git fetch --quiet origin main
[ "$(git rev-parse origin/main)" = "$sha" ] || { echo 'Commit is no longer origin/main' >&2; exit 1; }
image="fxmyride-app:${sha:0:12}"
release="/opt/fxmyride/releases/${sha:0:12}"
record="/opt/fxmyride/deployments/${sha:0:12}"
pointer=/opt/fxmyride/deployments/current-image
old=$(cat "$pointer")
[ "$(docker inspect fxmyride-app-1 --format '{{.Config.Image}}')" = "$old" ]
# Idempotent for already-deployed commit.
if [ "$old" = "$image" ]; then
  echo "Already deployed: $image"
  curl -fsS https://fxmyride.ca/health
  exit 0
fi
if ! docker image inspect "$image" >/dev/null 2>&1; then
  [ ! -e "$release" ] || { echo 'Release dir exists but image absent: manual review' >&2; exit 1; }
  mkdir -p "$release"
  git archive "$sha" | tar -x -C "$release"
  docker build -t "$image" "$release"
fi
# Isolated smoke test: no production volume, no network.
container="fxmyride-smoke-${sha:0:12}"
docker rm -f "$container" >/dev/null 2>&1 || true
docker run -d --name "$container" --network none \
  -e NODE_ENV=development -e HOST=0.0.0.0 -e PORT=3000 \
  -e DATA_DIR=/tmp/fxmyride-smoke -e SITE_URL=http://localhost:3000 \
  --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m \
  "$image" >/dev/null
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
ok=0
for i in $(seq 1 20); do
  if docker exec "$container" node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
[ "$ok" -eq 1 ] || { docker logs "$container" >&2; echo 'Smoke test failed' >&2; exit 1; }
docker rm -f "$container" >/dev/null
trap - EXIT
mkdir -p "$record"
printf '%s\n' "$sha" > "$record/commit"
printf '%s\n' "$image" > "$record/new-image"
printf '%s\n' "$old" > "$record/old-image"
printf '%s\n' "$backup" > "$record/backup-name"
printf '%s\n' "$old" > /opt/fxmyride/deployments/previous-image
# Swap pointer only after build + smoke + backup success.
printf '%s\n' "$image" > "$pointer.next"
mv "$pointer.next" "$pointer"
# On config failure, restore pointer before app is touched.
if ! fxctl config --quiet; then
  printf '%s\n' "$old" > "$pointer"
  echo 'Compose validation failed; pointer restored; app unchanged' >&2
  exit 1
fi
# DB migrations may occur at startup. Do NOT automatically downgrade image or database.
if ! fxctl up -d --no-deps --no-build --pull never --wait --wait-timeout 90 app; then
  echo 'Deployment failed: preserve database; manual recovery required.' >&2
  exit 1
fi
running=$(docker inspect fxmyride-app-1 --format '{{.Config.Image}}')
[ "$running" = "$image" ] || { echo "Unexpected image: $running" >&2; exit 1; }
for i in $(seq 1 12); do
  if curl -fsS --max-time 10 https://fxmyride.ca/health | grep -q '"ok":true'; then
    echo "DEPLOYMENT COMPLETE: $image"
    fxctl ps
    exit 0
  fi
  sleep 5
done
echo 'Live health check failed; manual recovery required' >&2
exit 1
