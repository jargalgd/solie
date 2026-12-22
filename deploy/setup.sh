#!/usr/bin/env bash
# First install of Solie on a fresh Ubuntu 24.04 server (PLAN §11). Run once as root:
#   REPO=<git url> bash setup.sh
# Then: fill /srv/solie/api/.env, run update.sh, run certbot (see deploy/README.md).
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
: "${REPO:?set REPO to the git address of the Solie repository}"

# --- packages: Node.js 24 LTS, PostgreSQL 18 + PostGIS (PGDG), nginx, certbot
apt-get update
apt-get install -y curl ca-certificates gnupg git rsync nginx certbot python3-certbot-nginx ufw
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
install -d /usr/share/postgresql-common/pgdg
curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" \
  > /etc/apt/sources.list.d/pgdg.list
apt-get update
apt-get install -y nodejs postgresql-18 postgresql-18-postgis-3

# --- firewall: ssh and web only; PostgreSQL listens on localhost (the package default)
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# --- the service user and folders
id solie >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/solie --shell /usr/sbin/nologin solie
install -d -o solie -g solie /srv/solie /var/lib/solie/files/public /var/lib/solie/files/private /var/backups/solie
[ -d /srv/solie/.git ] || sudo -u solie git clone "$REPO" /srv/solie

# --- database: owner solie_app with a new random password; extensions by postgres
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='solie_app'" | grep -q 1; then
  DB_PASS="$(openssl rand -base64 32 | tr -d '/+=')"
  sudo -u postgres psql -c "CREATE ROLE solie_app LOGIN PASSWORD '$DB_PASS'"
  sudo -u postgres createdb -O solie_app solie
  sudo -u postgres psql -d solie -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pg_trgm;"
  if [ ! -f /srv/solie/api/.env ]; then
    JWT="$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")"
    sed -e "s#^NODE_ENV=.*#NODE_ENV=production#" \
        -e "s#^DATABASE_URL=.*#DATABASE_URL=postgres://solie_app:$DB_PASS@localhost:5432/solie#" \
        -e "s#^JWT_SECRET=.*#JWT_SECRET=$JWT#" \
        -e "s#^APP_ORIGIN=.*#APP_ORIGIN=https://solie.mn#" \
        -e "s#^FILES_DIR=.*#FILES_DIR=/var/lib/solie/files#" \
        -e "s#^TRUST_PROXY=.*#TRUST_PROXY=1#" \
        /srv/solie/api/.env.example > /srv/solie/api/.env
    chown solie:solie /srv/solie/api/.env
    chmod 600 /srv/solie/api/.env
  fi
fi

# --- services and nginx
cp /srv/solie/deploy/systemd/*.service /srv/solie/deploy/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable solie-api solie-worker solie-web solie-backup.timer

echo
echo "Next: fill SMTP_* or SMS_* in /srv/solie/api/.env, then:"
echo "  certbot certonly --webroot -w /var/www/html -d solie.mn -d www.solie.mn   (DNS must point here first)"
echo "  bash /srv/solie/deploy/update.sh"
echo "  sudo -u solie bash -c 'cd /srv/solie/api && node scripts/make-admin.js --email <you> --role admin'"
