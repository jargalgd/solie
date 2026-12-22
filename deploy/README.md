# Solie-г серверт байршуулах

Docker-гүй (PLAN §11): nginx + certbot, PostgreSQL 18 + PostGIS, `solie-api`, `solie-worker`, `solie-web` гэсэн гурван
systemd үйлчилгээ, мөн шөнө бүр нөөц авах `solie-backup.timer`.

## Юу хэрэгтэй

| | |
|---|---|
| Сервер | Ubuntu 24.04, 2 vCPU, 4 GB RAM, 60 GB SSD-ээс багагүй. Монголд байрласан нь хурдан |
| Домэйн | `solie.mn` болон `www.solie.mn`-ийн A бичлэг серверийн IP руу заасан байх |
| Нэвтрэх код | SMS үйлчилгээ (`SMS_API_URL`, `SMS_API_KEY`) эсвэл имэйл (`SMTP_*`). Аль нь ч байхгүй бол хэн ч нэвтэрч чадахгүй |
| Нөөцийн 2 дахь газар | Өөр сервер (rsync, SSH түлхүүрээр). Сонголттой боловч зөвлөж байна |
| Git repo | Кодыг серверт `git clone`-оор татна |

## Анх суулгах

```bash
# серверт root эрхээр
REPO=<git хаяг> bash setup.sh             # багц, сан, хэрэглэгч, үйлчилгээ; .env-ийг шинэ нууцтай үүсгэнэ
nano /srv/solie/api/.env                  # SMS_* эсвэл SMTP_* бөглөх
certbot certonly --webroot -w /var/www/html -d solie.mn -d www.solie.mn
bash /srv/solie/deploy/update.sh          # build, migrate, асаах, шалгах
sudo -u solie bash -c 'cd /srv/solie/api && node scripts/seed.js'
sudo -u solie bash -c 'cd /srv/solie/api && node scripts/make-admin.js --email <таны имэйл> --role admin'
```

Нөөцийг өөр сервер рүү хуулах бол `/etc/solie-backup.env` файлд `BACKUP_REMOTE=backup@<сервер>:/backups/solie` гэж бичнэ.

## Шинэчлэх

```bash
bash /srv/solie/deploy/update.sh          # git pull → npm ci → build → migrate → restart → /health
```

## Хянах

| Юу | Яаж |
|---|---|
| Ажиллаж байгаа эсэх (N-05) | Гадны uptime хяналтаар `https://solie.mn/api/v1/health` хаягийг 1 минут тутам шалгах |
| Алдаа | `journalctl -u solie-api -u solie-worker -u solie-web -f` |
| Амжилтгүй ажил | `sudo -u postgres psql solie -c "SELECT type, count(*) FROM jobs WHERE status='failed' GROUP BY 1"` |
| Нөөц | `systemctl list-timers solie-backup`, `ls /var/backups/solie` |
| Диск | `df -h /var/lib/solie /var/backups/solie` |
| Сэргээх дадлага | Улиралд нэг удаа, `api/scripts/backup.js` файлын төгсгөлд заасны дагуу |

Нээсний дараа N-01 (`scripts/bench-listings.js`) болон N-02–N-04 (`scripts/load-test.js`, дараа нь `--reset`)
хэмжилтийг сервер дээр дахин хийнэ.
