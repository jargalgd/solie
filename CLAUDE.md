# Solie (solie.mn)

Ойр хавийн хүмүүс бараагаа солих, зарах, үнэ санал болгох, үнэгүй өгөх вэб (дараа нь апп).
Бүрэн төлөвлөгөө: [Solie.mn PLAN.md](Solie.mn%20PLAN.md). Ажил эхлэхийн өмнө холбогдох хэсгийг унш.

## Дүрэм (PLAN §0)

1. **Тусдаа төсөл.** Бүх код энэ хавтсанд. Өөрийн git, сан, сервер.
2. **Технологи:** вэб Next.js (TypeScript), API Express.js (JavaScript), сан PostgreSQL + PostGIS + pg_trgm.
   **Docker-гүй. ORM, query builder-гүй** (Prisma, Sequelize, TypeORM, Drizzle, Knex …): зөвхөн `pg`, гараар бичсэн SQL, гараар бичсэн migration.
3. **Бизнесийн бүх дүрэм API-д.** Next.js дүрэм шалгахгүй, сантай шууд холбогдохгүй (мобайл апп дараа ижил API-г ашиглана).
4. **Webmix, Barter-т юу ч бүү өөрчил.** `` C:\`PROJECTS\Webmix ``, `` C:\`PROJECTS\Barter `` зөвхөн уншина. Кодыг хуулж тааруулна (§12); import, симлинк, npm link-ээр холбохгүй.
5. `.env`, нууц түлхүүр, хэрэглэгчийн өгөгдлийг хуулахгүй. Бүх нууцыг шинээр үүсгэнэ. `.env.example` л git-д.
6. §13-ын үе шатыг дарааллаар нь. «Дууссан гэх шалгуур» биелсний дараа дараагийнх руу.
7. §15-ын нээлттэй шийдвэрийг хэрэглэгчээс асуу; хариугүй бол түр утгыг ашигла.
8. Дэлгэцийн бичвэр монголоор, богино, энгийн. Код, коммент англиар.
9. Daangn / Karrot-ын лого, зураг, текст, дизайныг хуулахгүй. Зөвхөн санаа.
10. Кодын файл ~300 мөр, дээд тал нь 600.
11. Нэр **Solie**, домэйн **solie.mn**. Код, дэлгэц, санд `Solie` / `solie`.

## Кодын тогтсон хэлбэр

- API модуль: `routes.js` (хаяг, zod шалгалт) → `service.js` (дүрэм, transaction) → `repo.js` (зөвхөн SQL).
- SQL зөвхөн `repo.js`-д (мөн `core/` дотор), утга үргэлж `$1, $2`. Эрэмбэ, баганыг зөвшөөрөгдсөн жагсаалтаас.
- API-д id **мөр**, мөнгө **тоо**. Огноо ISO 8601 UTC; харуулахдаа Улаанбаатар.
- Хариу `{ data, next }`, алдаа `{ error: { code, message, fields } }`. Суурь хаяг `/api/v1`.
- Координат, утас, имэйл бусдад хэзээ ч гарахгүй; логт утас, код, token, координат, чатын бичвэр орохгүй.
- Migration: `api/migrations/NNNN_name.sql`; ажилласан файлыг засахгүй, шинийг нэмнэ.
- `api/openapi.yaml` үнэний эх; хаяг нэмэх, өөрчлөхдөө шинэчил.

## Ажиллуулах

```
cd api && npm run migrate && npm run dev      # :4100, PostgreSQL 18 + PostGIS 3.7 (localhost:5432, сан solie)
cd api && npm run worker                      # тусдаа процесс
cd api && npm test                            # PGlite дээр, PostgreSQL суулгалгүй
cd api && TEST_DATABASE_URL=postgres://…/solie_test node --test test/offers.test.js   # зэрэг хүсэлт: жинхэнэ PostgreSQL дээр
cd web && npm run dev                         # :3100, /api/* → :4100
cd web && npm test && npm run typecheck && npm run lint
cd api && node scripts/demo-listings.js --count 100000 --photos 300   # туршилтын зар (PIXABAY_API_KEY); --reset устгана
cd api && node scripts/bench-listings.js                              # N-01: p95 < 300 мс эсэхийг шалгана
cd api && node scripts/make-admin.js --email … --role admin           # эрх зөвхөн серверээс; --reset-2fa утсаа гээсэн бол
cd api && node scripts/load-test.js                                   # N-02, N-03, N-04 (worker ажиллаж байх); --reset цэвэрлэнэ
cd api && node scripts/backup.js [--verify]                           # N-06: өдөр бүр pg_dump, 14-ийг үлдээнэ
```

Серверт байршуулах: [deploy/README.md](deploy/README.md) (`setup.sh` нэг удаа, `update.sh` шинэчлэх бүрт).

`api/.env`-ийг `.env.example`-ээс хуулж, нууцыг шинээр үүсгэнэ. Сангууд: `solie` (хөгжүүлэлт), `solie_test`
(тест), эзэмшигч `solie_app`; extension-ийг `postgres` хэрэглэгч үүсгэсэн. `npm run devdb` (PGlite) нь PostgreSQL-гүй
компьютерт зориулсан нөөц: нэг холболттой (`DB_POOL_MAX=1`, `INLINE_WORKER=true`).
