#!/usr/bin/env bash
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo 'Run as root on Droplet' >&2; exit 1; }
command -v fxctl >/dev/null
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y age python3 openssh-client
install -d -m 700 /etc/fxmyride
# Generate key once. Move private key OFF SERVER and delete after verifying it was saved.
if [ ! -e /etc/fxmyride/age-recipient ]; then
  if [ -e /etc/fxmyride/age-recovery-key.txt ]; then echo 'Existing recovery key; stop' >&2; exit 1; fi
  age-keygen -o /etc/fxmyride/age-recovery-key.txt 2>/dev/null
  grep '^# public key:' /etc/fxmyride/age-recovery-key.txt | awk '{print $4}' > /etc/fxmyride/age-recipient
  chmod 600 /etc/fxmyride/age-recovery-key.txt /etc/fxmyride/age-recipient
fi
install -m 700 ops/server-backup.sh /usr/local/sbin/fxmyride-server-backup
install -m 700 ops/server-deploy.sh /usr/local/sbin/fxmyride-server-deploy
install -m 700 ops/ci-gateway.sh /usr/local/sbin/fxmyride-ci-gateway
# User must add dedicated public SSH key as forced command; do not replace existing keys.
echo 'SERVER SCRIPTS INSTALLED'
echo 'IMPORTANT: retrieve /etc/fxmyride/age-recovery-key.txt securely to offline storage, verify, then delete it from server.'
echo 'Add dedicated CI SSH public key to /root/.ssh/authorized_keys with forced-command restriction (README).'
