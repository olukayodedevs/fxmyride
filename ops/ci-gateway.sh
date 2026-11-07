#!/usr/bin/env bash
set -euo pipefail
# Forced command: no arbitrary shell access via CI key.
case "${SSH_ORIGINAL_COMMAND:-}" in
  backup) exec /usr/local/sbin/fxmyride-server-backup ;;
  backup-name)
    name=$(cat /opt/fxmyride/deployments/last-ci-backup)
    [[ "$name" =~ ^fxmyride-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z(-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$ ]] || exit 1
    printf '%s\n' "$name" ;;
  deploy\ [0-9a-f]*)
    read -r cmd sha backup extra <<< "$SSH_ORIGINAL_COMMAND"
    [ -z "${extra:-}" ] || exit 1
    [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 1
    [[ "$backup" =~ ^fxmyride-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z(-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$ ]] || exit 1
    exec /usr/local/sbin/fxmyride-server-deploy "$sha" "$backup" ;;
  *) echo 'Command denied' >&2; exit 1 ;;
esac
