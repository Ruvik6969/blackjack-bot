#!/usr/bin/env bash
#
# One-time preparation of a fresh Ubuntu/Debian server.
# Run as root on the server, once:
#
#   bash deploy/bootstrap-server.sh
#
# What it does, and nothing else:
#   1. installs Docker Engine and the compose plugin from Docker's own repository
#   2. creates an unprivileged `blackjack` user that owns the deployment
#   3. opens only SSH, HTTP and HTTPS in the firewall
#   4. turns on unattended security updates
#
# It does not touch your SSH keys, your DNS, or anything already installed.

set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run this as root: sudo bash deploy/bootstrap-server.sh" >&2
  exit 1
fi

DEPLOY_USER="${DEPLOY_USER:-blackjack}"

echo "==> Updating package lists"
apt-get update -qq

echo "==> Installing prerequisites"
apt-get install -y -qq ca-certificates curl gnupg git ufw unattended-upgrades >/dev/null

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Installing Docker Engine"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
else
  echo "==> Docker already installed, skipping"
fi

systemctl enable --now docker

if ! id -u "$DEPLOY_USER" >/dev/null 2>&1; then
  echo "==> Creating user $DEPLOY_USER"
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
fi
usermod -aG docker "$DEPLOY_USER"

# Let the new user log in with the same keys as root, so you are never locked out.
if [[ -f /root/.ssh/authorized_keys ]]; then
  install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
  install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /root/.ssh/authorized_keys "/home/$DEPLOY_USER/.ssh/authorized_keys"
  echo "==> Copied root's authorized_keys to $DEPLOY_USER"
fi

echo "==> Configuring the firewall"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

echo "==> Enabling unattended security updates"
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null 2>&1 || true

cat <<EOF

Done.

Next:
  1. Log in as the deployment user:   ssh $DEPLOY_USER@<server-ip>
  2. Clone the repository:            git clone <your-repo-url> blackjack-assistant
  3. cd blackjack-assistant
  4. cp .env.production.example .env  and fill it in
  5. bash deploy/deploy.sh

Docker version: $(docker --version)
Compose version: $(docker compose version --short 2>/dev/null || echo unknown)
EOF
