#!/usr/bin/env bash
# Release (PLAN §11): git pull → npm ci → build → migrate → restart → health check. Run as root on the server.
set -euo pipefail
cd /srv/solie
as() { sudo -u solie -H bash -c "$1"; }

as 'git pull --ff-only'
as 'cd api && npm ci --omit=dev'
as 'cd web && npm ci && NODE_ENV=production npm run build'
as 'cd api && NODE_ENV=production node scripts/migrate.js'

cp deploy/systemd/*.service deploy/systemd/*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl restart solie-api solie-worker
sleep 2
systemctl restart solie-web
if [ -f /etc/letsencrypt/live/solie.mn/fullchain.pem ]; then
  cp deploy/nginx-solie.conf /etc/nginx/sites-available/solie
  ln -sf /etc/nginx/sites-available/solie /etc/nginx/sites-enabled/solie
  rm -f /etc/nginx/sites-enabled/default
  nginx -t && systemctl reload nginx
else
  echo "no certificate yet: nginx left as it is (certbot certonly --webroot -w /var/www/html -d solie.mn -d www.solie.mn)"
fi

for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:4100/api/v1/health >/dev/null && curl -fsS -o /dev/null http://127.0.0.1:3100/; then
    echo "OK: api and web answer"; exit 0
  fi
  sleep 1
done
echo "FAILED: see journalctl -u solie-api -u solie-web -n 100"; exit 1
