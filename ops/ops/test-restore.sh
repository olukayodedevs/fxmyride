#!/usr/bin/env bash
# OFFLINE RECOVERY TEST ONLY. Does not touch production.
set -euo pipefail
archive="${1:?Usage: test-restore.sh backup.age age-recovery-key.txt}"
key="${2:?Usage: test-restore.sh backup.age age-recovery-key.txt}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
age -d -i "$key" "$archive" | tar -xz -C "$work" --no-same-owner --no-same-permissions
shopt -s nullglob
dbs=("$work"/fxmyride-*/fxmyride.sqlite)
[ "${#dbs[@]}" -eq 1 ]
python3 - "${dbs[0]}" <<'PY'
import sqlite3,sys
c=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
try:
  assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
  assert {'leads','posts','settings'}.issubset({r[0] for r in c.execute("select name from sqlite_master where type='table'")})
finally:
  c.close()
print('RESTORE TEST PASSED: database intact and expected tables present')
PY
