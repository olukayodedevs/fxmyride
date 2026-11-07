#!/usr/bin/env bash
set -euo pipefail
: "${BACKUP_REPO:?Set BACKUP_REPO repository variable}"
: "${GH_TOKEN:?Set BACKUP_REPO_TOKEN secret}"
command -v gh >/dev/null
umask 077
mkdir -p "$RUNNER_TEMP/fxmyride-backup"
cd "$RUNNER_TEMP/fxmyride-backup"
# Remote gateway returns encrypted archive on stdout; no customer plaintext on runner.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes root@138.197.132.48 backup > backup.age
[ "$(stat -c %s backup.age)" -gt 100 ]
head -c 40 backup.age | grep -aq 'age-encryption.org/v1'
sha256sum backup.age > backup.age.sha256
sha256sum -c backup.age.sha256
# The backup name is recorded by gateway, not parsed from untrusted SSH output.
name="fxmyride-$(date -u +%Y%m%dT%H%M%SZ)-${GITHUB_RUN_ID:-manual}"
gh release create "$name" backup.age backup.age.sha256 \
  --repo "$BACKUP_REPO" --title "$name" --notes 'Encrypted production backup; age private key required for recovery.'
# Confirm offsite asset metadata exists; fail closed before deployment.
gh release view "$name" --repo "$BACKUP_REPO" --json assets --jq '.assets[].name' | grep -Fx backup.age
gh release view "$name" --repo "$BACKUP_REPO" --json assets --jq '.assets[].name' | grep -Fx backup.age.sha256
# Server gateway remembers exact backup folder for this SSH session? No: retrieve the last successful backup marker.
backup_name="$(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes root@138.197.132.48 backup-name)"
[[ "$backup_name" =~ ^fxmyride-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z(-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$ ]]
echo "BACKUP_NAME=$backup_name" >> "$GITHUB_ENV"
echo "Encrypted backup uploaded as release $name to $BACKUP_REPO"
