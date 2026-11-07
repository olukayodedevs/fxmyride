#!/usr/bin/env bash
set -euo pipefail
umask 077
exec 9>/run/lock/fxmyride-backup.lock
flock -w 180 9
recipient_file=/etc/fxmyride/age-recipient
[ -s "$recipient_file" ] || { echo 'Missing age recipient' >&2; exit 1; }
command -v age >/dev/null
before=$(mktemp)
after=$(mktemp)
trap 'rm -f "$before" "$after"' EXIT
find /opt/fxmyride/backups -mindepth 1 -maxdepth 1 -type d -name 'fxmyride-*' -printf '%f\n' | sort > "$before"
fxctl exec -T app node scripts/backup.mjs >&2
find /opt/fxmyride/backups -mindepth 1 -maxdepth 1 -type d -name 'fxmyride-*' -printf '%f\n' | sort > "$after"
name=$(comm -13 "$before" "$after" | tail -1)
[[ "$name" =~ ^fxmyride-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z(-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$ ]] || { echo 'Fresh backup name did not match the expected format (check staging mount and generated name)' >&2; exit 1; }
folder="/opt/fxmyride/backups/$name"
[ -s "$folder/fxmyride.sqlite" ]
[ -s "$folder/BACKUP.txt" ]
# SQLite integrity verification on the actual backup; read-only.
python3 - "$folder/fxmyride.sqlite" <<'PY'
import sqlite3,sys
c=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
try:
    assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
finally:
    c.close()
PY
# Note: tar is plaintext only inside the pipe. age encrypts before bytes leave server.
printf '%s\n' "$name" > /opt/fxmyride/deployments/last-ci-backup.next
# Build encrypted output before marking backup complete.
tmp=$(mktemp /opt/fxmyride/backups/.ci-XXXXXX.age)
trap 'rm -f "$before" "$after" "$tmp"' EXIT
tar -C /opt/fxmyride/backups -czf - "$name" | age -r "$(cat "$recipient_file")" -o "$tmp"
[ -s "$tmp" ]
mv /opt/fxmyride/deployments/last-ci-backup.next /opt/fxmyride/deployments/last-ci-backup
cat "$tmp"
